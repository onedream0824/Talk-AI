---
title: Research Session
query: "OpenAI Assistant API integration for parsing website content into VAPI agent schema. How to use scraped website data to generate structured voice agent prompts and knowledge bases"
date: 6/25/2025
time: 8:43:27 PM
timestamp: 2025-06-25T10:43:27.911Z
exchanges: 1
---

# Research Session

## Initial Query

**Question:** OpenAI Assistant API integration for parsing website content into VAPI agent schema. How to use scraped website data to generate structured voice agent prompts and knowledge bases

**Response:**

## 1. End-to-End Pipeline Overview  

1. SiteScraperWorker (`/api/scrape`, already done in **Task 4**) streams the home page, strips boiler-plate, truncates to ≤ 8 k GPT-3.5 tokens and writes raw HTML (or plaintext) to KV under `siteHtml:<domain>`.
2. A new “SiteStructurerWorker” (suggested route: `/api/structure`)  
   • reads `siteHtml:<domain>` from KV  
   • calls the **OpenAI Assistant / ChatCompletion** API with function-calling to transform the content into a *structured agent spec* (prompt, knowledge-base, voice persona).  
   • stores the structured JSON in KV under `siteStruct:<hash|domain>`.  
3. **Task 12** “/api/vapi/provision” then:  
   • pulls the structured JSON;  
   • POSTs `/assistants` to Vapi with the prompt + brand voice;  
   • saves `assistantId`, encrypted `apiKey`, and `promptHash` in Supabase.  
4. **Task 17** “ThemeEditor” fetches & allows patching of the stored assistant (voice, style).  
5. Retrieval-augmented calls at runtime (Web SDK or Voice runtime) can optionally feed the knowledge-base as `{"tool":{"type":"knowledge","entries":[…]}}` in Vapi if you decide to keep KB client-side.

---

## 2. Aligning with Current Tasks  

• We already own a lean home-page snapshot (**Task 4**).  
• **Task 12** currently assumes “prompt” is already in KV. Replace that opaque blob with the structured object produced below.  
• Add a dependency `12 <- SiteStructurerWorker` so provisioning only occurs once the structurer finishes.  
• To avoid race conditions, store a `status` field in Supabase (e.g. `draft`, `ready`, `provisioned`, `error`). Provision runs only when `status=ready`.

---

## 3. Defining the Target Schema (minimal but extensible)  

```ts
// shared/vapiSchema.ts
export interface StructuredAgent {
  brand: {
    name: string;            // “Acme Widgets”
    tagline?: string;        // “Making widgets since 1974.”
    voice: {
      style: "professional" | "friendly" | "quirky" | "luxury" | string;
      temperature: number;   // 0-1, pass-through to Vapi `temperature`
      personaDescription: string; // 1-2 sentences e.g. “Cheerful expert…”
    };
  };
  prompt: {
    system: string;          // GPT system prompt
    greeting: string;        // First message Vapi speaks
    fallback: string;        // When unknown
  };
  knowledge: Array<{
    q: string;
    a: string;
    source: string;          // URL fragment
  }>;
  toneExamples?: Array<string>; // 1-3 sample sentences in brand tone
}
```

All of the above can be mapped 1-to-1 into the Vapi `/assistants` payload:

```json
{
  "name": "{{brand.name}}",
  "description": "{{brand.tagline}}",
  "firstMessage": "{{prompt.greeting}}",
  "voice": { "provider": "openai", "model": "gpt-4o", "temperature": {{brand.voice.temperature}} },
  "instructions": "{{prompt.system}}\n\nWhen unsure: {{prompt.fallback}}"
}
```

---

## 4. Crafting the OpenAI Function-Calling Prompt  

Use a single ChatCompletion with a *system* role that explains the desired JSON schema, then pass the full stripped site text in a *user* role. Example:

```ts
const system = `
You are a senior conversation designer.
Extract from the supplied website content a JSON object matching THIS Typescript type:
${codeBlock(StructuredAgentTs)}
Rules:
1) Follow JSON schema exactly. Do not add keys.
2) Derive brand voice adjectives from tone & word choice.
3) Knowledge base: 5-15 QA pairs. Use H1–H3 tags or semantic sections as topics.
4) Fallback text must apologise and offer email/phone if present.
Return ONLY valid JSON.`;
const user = `WEBSITE_CONTENT_START\n${plainText}\nWEBSITE_CONTENT_END`;
```

Add `functions:[{name:"create_structured_agent",parameters:StructuredAgentJSONSchema}]` and call with `"function_call":{"name":"create_structured_agent"}` to force JSON output.

Why **Assistant API** vs raw Chat?
• Assistants can persist and be reused for iterative refinement (e.g. user edits voice in ThemeEditor and triggers a follow-up `PATCH` run).  
• The function calling guarantees syntactically valid JSON (less post-processing).

---

## 5. Handling Token Limits & Chunking  

Even with the 8 k-token cap, GPT-4o + function-calling requires room for output. Strategy:

1. Reserve ~1.5 k tokens for output and system instructions.  
2. If `plainText.lengthTokens > 6500`, chunk by heading and iterate:  
   • First pass: ask model to *summarise each section in ≤200 words* → `sectionSummaries`.  
   • Second pass: feed summaries only to the structurer prompt.  

Pseudo-code:

```ts
if (tkn(plainText) > 6500) {
  const summaries = await summarizeSections(plainText);
  contentForStructuring = summaries.join("\n\n");
}
```

---

## 6. Implementation in Cloudflare Worker  

```ts
// workers/api/structure.ts
import OpenAI from "openai";
import { StructuredAgent } from "shared/vapiSchema";
import { env } from "worker-env";

export default async function handleStructure(req: Request, env: Env) {
  const { siteId } = await req.json();
  const html = await env.KV.get(`siteHtml:${siteId}`);
  if (!html) return new Response("Not scraped", { status: 404 });

  const plain = stripHtml(html);              // reuse Task 4 pipeline
  const content = await ensureTokenBudget(plain);

  const openai = new OpenAI({ apiKey: env.OPENAI_KEY });
  const res = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0.2,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: `WEBSITE_CONTENT_START\n${content}\nWEBSITE_CONTENT_END` }
    ],
    functions: [StructuredAgentFunctionSchema],
    function_call: { name: "create_structured_agent" }
  });

  const structured = JSON.parse(
    res.choices[0].message.function_call.arguments
  ) as StructuredAgent;

  const hash = sha256(JSON.stringify(structured));
  await env.KV.put(`siteStruct:${hash}`, JSON.stringify(structured));
  await env.SUPABASE
    .from("sites")
    .update({ prompt_hash: hash, status: "ready" })
    .eq("id", siteId);

  return new Response(JSON.stringify({ hash }), { headers: cors });
}
```

Edge-case guards:  
• schema validation with `zod` before persisting.  
• if function-call missing → retry w/ higher temperature 0.3 then 0.4 (exponential).

---

## 7. Provisioning to Vapi (Task 12 hook-ups)  

In `/api/vapi/provision`:

1. Fetch `siteStruct:${promptHash}`.  
2. Build Vapi payload:

```ts
const payload = {
  name: agent.brand.name,
  description: agent.brand.tagline,
  firstMessage: agent.prompt.greeting,
  voice: {
    provider: "openai",
    model: "gpt-4o",
    temperature: agent.brand.voice.temperature,
    style: agent.brand.voice.style
  },
  instructions: `${agent.prompt.system}\n\nIf unsure: ${agent.prompt.fallback}`
};
```

3. POST to `https://api.vapi.ai/v1/assistants`.  
4. Store `{vapiAssistantId, promptHash, apiKeyEncrypted}`.

Knowledge-base integration options:  
A. **Embed into prompt**: Append an “FAQ” section directly to `instructions`.  
B. **Use Vapi knowledge tool** (if enabled): supply as `tools:[{type:"knowledge",entries:agent.knowledge}]`.

---

## 8. Brand Voice Extraction – Techniques & Validation  

1. Compute TF-IDF of adjectives and adverbs; cross-check with LIWC or IBM Tone Analyzer to validate “friendly” vs “formal”.  
2. Use OpenAI *insights* API (exp: “What is the overall sentiment?”) as back-up.  
3. Keep a manual override in ThemeEditor; store `voice.style` separately to allow user adjustments.

---

## 9. Edge Cases  

• Multi-language sites: detect with `franc`; pass `language` to model and add `"Respond in XX"` rule.  
• E-commerce pages with repetitive product listings: summarise only first 3.  
• Legal/Privacy pages inadvertently scraped: filter via keyword list.  
• Profanity / adult content: run OpenAI moderation before provisioning; mark `unsafe` status if flagged.

---

## 10. Testing & Observability  

Unit:  
• Mock OpenAI with recorded fixtures (Vitest + `msw`).  
• Validate output against `zod` schema and snapshot.

Integration (Miniflare):  
• Seed sample HTML; call `/api/structure`; assert KV keys set and Supabase row updated.  
• Call `/api/vapi/provision` with mock Vapi REST; assert payload structure matches spec.

E2E:  
• Onboard flow (**Task 7**) -> Domain input -> Scrape -> Structure -> Pay -> Provision -> Voice demo.  
• Use Playwright w/ intercepts to ensure the agent speaks brand greeting within <10 s.

---

### TL;DR (quick reference)

1. strip HTML → 8 k tokens → pass to OpenAI function `create_structured_agent` → get JSON.  
2. Save JSON in KV, status=ready.  
3. Provision Vapi assistant with mapped fields.  
4. Allow edits via ThemeEditor.


---

*Generated by Task Master Research Command*  
*Timestamp: 2025-06-25T10:43:27.911Z*
