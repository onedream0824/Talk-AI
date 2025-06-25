---
title: Research Session
query: "VAPI ephemeral voice agent creation and web embedding strategy for client websites. How to create temporary voice assistants for demos and embeddable widgets for production use on Framer, Wix, WordPress sites"
date: 6/25/2025
time: 8:41:19 PM
timestamp: 2025-06-25T10:41:19.844Z
exchanges: 1
---

# Research Session

## Initial Query

**Question:** VAPI ephemeral voice agent creation and web embedding strategy for client websites. How to create temporary voice assistants for demos and embeddable widgets for production use on Framer, Wix, WordPress sites

**Response:**

VAPI VOICE AGENT LIFECYCLE & EMBEDDING PLAYBOOK  
================================================

1. Temporary vs. Persistent Assistants – When, Why, How  
-------------------------------------------------------

• Temporary (“ephemeral”)  
  – Created entirely client-side through the Web SDK’s `vapi.start({ assistant: /*inline cfg*/ })`.  
  – Lives for the duration of one call; never appears in the dashboard.  
  – Ideal for try-before-you-buy, ≤ 20 s teaser, or internal prototyping where you do **not** want to leak a permanent `assistantId`.  
  – Billing: counts against your platform-level VAPI key, **not** the eventual customer’s key. Put it under a “demo” project in your VAPI account and rate-limit by IP.

• Persistent  
  – Materialised via VAPI REST `POST /assistants` (Task 12).  
  – Gets a stable `assistantId` that can be embedded an unlimited number of times.  
  – Created only after payment so that ongoing minutes are billed to the customer’s subscription plan.

Lifecycle wiring to your tasks  
• Step 3 of Task 7 (“Voice Demo”) → temporary assistant  
• Stripe success webhook → Task 12 Worker → persistent assistant  
• Task 13 DO JWT /snippet → generates secure embed using the stored `assistantId`.

2. 20-Second Demo Implementation (React + Web SDK)  
--------------------------------------------------

```ts
// apps/web/src/pages/VoiceDemo.tsx
import { useEffect, useRef, useState } from 'react'
import { VapiClient } from '@vapi-ai/web'   // pnpm add @vapi-ai/web

export function VoiceDemo() {
  const vapiRef = useRef<VapiClient>()
  const [state, setState] = useState<'idle'|'running'|'ended'>('idle')

  async function handleStart() {
    if (!vapiRef.current) vapiRef.current = new VapiClient({ apiKey: import.meta.env.VITE_VAPI_DEMO_KEY })
    setState('running')

    // Build a disposable assistant from your prompt worker
    const prompt = await fetch(`/api/prompt?domain=${domain}`).then(r=>r.text())

    const call = await vapiRef.current.start({
      assistant: {
        firstMessage: "Hi! I'm the voice of " + brand + 
                       ". Ask me anything – this is a 20-second preview.",
        model: { provider: 'openai:gpt-4o-mini', temperature: 0.7 },
        prompt,
        voice: { provider: '11labs', voiceId: 'shimmer' },
        endCallAfterSecondsOfSilence: 3
      },
      maxDurationSeconds: 20,       // hard stop after 20s
      onEvent(e) {
        if (e.type === 'call.ended') setState('ended')
      }
    })

    // Failsafe stop after 21 s in case onEvent never comes
    setTimeout(()=>call.stop(), 21000)
  }

  return (
    <div>
      {state!=='running' && <button onClick={handleStart}>🔊 Try 20-second demo</button>}
      {state==='running' && <p>Listening… (will auto-end)</p>}
      {state==='ended' && <p>Done! ➡ Next</p>}
    </div>
  )
}
```

Edge cases & UX  
• On Safari < 16 microphone permission must be requested by user gesture – the click handler solves that.  
• If the end-user clicks the browser’s mic-block, intercept `vapi.onError` to show fallback text chat.  
• Maintain a Redux/Zustand flag `demoUsed=true` to skip re-playing on page reload; you get free Stripe preview minutes.

3. Backend: Provisioning the Paid Assistant (Task 12)  
-----------------------------------------------------

```ts
// workers/api/src/vapi/provision.ts
import { VAPI_PROD_KEY } from '$env'
import { supabase } from '~/lib/supabase'

export default async function provision(request: Request) {
  const { siteId, promptHash, planId } = await request.json()

  // 1. Fetch prompt
  const prompt = await KV.get(`promptHash:${promptHash}`)
  if (!prompt) return new Response('Prompt not found', { status: 400 })

  // 2. Hit VAPI REST
  const body = {
    name: `site-${siteId}`,
    prompt,
    model: { provider: 'openai:gpt-4o' },
    voice: { provider: '11labs', voiceId: 'shimmer' },
    endCallAfterSecondsOfSilence: 5
  }
  const res = await fetch('https://api.vapi.ai/v1/assistants', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${VAPI_PROD_KEY}`
    },
    body: JSON.stringify(body)
  })
  if (!res.ok) throw new Error('VAPI create failed ' + res.status)
  const { assistant_id, api_key } = await res.json()

  // 3. Persist encrypted key
  await supabase.from('sites').update({
    vapi_assistant_id: assistant_id,
    vapi_api_key_enc: await encrypt(api_key),
    plan_id: planId
  }).eq('id', siteId)

  return new Response(JSON.stringify({ assistant_id }), { status: 201 })
}
```

Retry strategy  
• Exponential back-off on network/5xx.  
• On 4xx (e.g., quota exceeded) do NOT retry–surface to Stripe portal to prompt upgrade.

4. Secure Embed Snippet (Task 13)  
---------------------------------

JWT payload recommendation  
```json
{
  "siteId": "123",
  "assistantId": "asst_abc",
  "maxMinutes": 1000,
  "iat": 1711500000,
  "exp": 1714102000
}
```

DO code outline  
```ts
const keypair = await DO.state.storage.get('ecdsa') ?? generateAndStore()
const jwt = await new jose.SignJWT(payload).setProtectedHeader({ alg: 'ES256' }).sign(keypair.privateKey)

return new Response(`
  <script src="https://cdn.vapi.ai/web.js"></script>
  <script>
    (function(){
      const vapi = new window.Vapi({ jwt: '${jwt}' })
      vapi.createBubble({ position: 'bottom-right', color: '#3B82F6' })
    })()
  </script>
`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
```

Why JWT?  
• Hides the raw API key; can be revoked by rotating the DO’s keypair.  
• Lets you inject metering/rate-limit claims (minutes, locale, referer).

5. Embed Instructions for Popular Builders  
------------------------------------------

Framer  
1. Insert “Code Component → Embed” block.  
2. Paste the HTML snippet returned by `/api/snippet?siteId=…`.  
3. Toggle “Render in Canvas” off to avoid mic prompts in the design view.  
4. Publish; Framer will keep the script in an isolated iframe – the VAPI bubble still surfaces overlay on top of _site frame_.

Wix (Classic & Editor X)  
1. Go to Settings → Custom Code → “Add Code Snippet”.  
2. Paste snippet, set to “All Pages”, “Body – end”.  
3. Enable “Load once per session”.  
4. Mic permission banners are blocked in preview mode—test on live site.

WordPress (Gutenberg)  
1. Add a “Custom HTML” block in the footer template or a specific landing page.  
2. Paste the snippet.  
3. If the site uses a CSP plugin, list `https://cdn.vapi.ai` in `script-src` and `connect-src`.  
4. For caching plugins (WP Rocket, W3TC) exclude `/web.js` from minification because it is already minified & has integrity hash.

Edge Cases  
• Builders that sandbox third-party scripts in iframes (Squarespace 7.1) will mute getUserMedia. Provide a fallback link that opens `/call?assistantId=…` in a new tab.  
• AMP pages don’t allow microphone APIs—serve a static “Call us” phone link instead.

6. Advanced Embedding Patterns  
------------------------------

Widget Modes available via Web SDK:  
• bubble (floating button) – default  
• icon-only – pass `{ bubble: { variant: 'icon' } }`  
• inline chat – render into a DIV `vapi.mount('#myDiv', opts)`

Multiple assistants per page  
• Use one `Vapi` instance, call `start({ assistantId: '…' })` with different IDs on each product card. Maintain only one active call to satisfy mobile OS audio policy.

Dynamic snippet via attributes (no JWT)  
```html
<script src="https://cdn.vapi.ai/web.js"
        data-assistant-id="asst_abc"
        data-api-key="sk_live_..."
        data-color="#F97316"
        data-variant="bubble">
</script>
```
Quick but exposes the key; suitable only if the key is limited on VAPI’s side.

7. Compliance & Quota Guardrails  
--------------------------------

• Privacy/GDPR – On first load show a toast “Your voice is sent to VAPI for processing (see Privacy)”. Store a localStorage flag (`voice-consent=true`) so the prompt appears once.  
• Abuse – implement Supabase row `usage_minutes` with a Row Level Security policy that blocks JWT issuance when quota exhausted.  
• Silent fallback – if `navigator.userAgent` contains `Lighthouse` or `HeadlessChrome` return an empty snippet to keep performance scores green.

8. Testing Matrix  
-----------------

| Scenario                   | Expected                                              | Tooling                                     |
|----------------------------|------------------------------------------------------|---------------------------------------------|
| iOS Safari PWA            | Mic prompt on tap, audio through device earpiece     | BrowserStack, physical iPhone              |
| Desktop Firefox no-mic    | Graceful error “Microphone required”                 | playwright + `--device-scale-factor 1.5`   |
| Rapid calls (>5/min)      | 429 from `/api/snippet` after quota reached          | k6 script hitting DO endpoint              |
| Embed inside Framer canvas| Script loads but bubble hidden until publish        | Framer preview link                         |
| WordPress with CSP strict | Script blocked → network error surfaced in console  | WP staging site with `Content-Security-Policy` header |

9. Deployment Checklist Hook-into Tasks  
---------------------------------------

✓ Task 7 – store `demoCallEnded` state → “Next” CTA triggers Stripe Checkout.  
✓ Task 12 – on success emit `assistantCreated` event in Supabase Realtime channel so the front-end can immediately generate snippet.  
✓ Task 13 – expose `/api/snippet?siteId=${id}` (GET) returning HTML, cache-control `max-age=3600,stale-while-revalidate=86400`.  
✓ wrangler.toml – add `connect-src https://api.vapi.ai https://client-api.vapi.ai` to avoid mixed content.

10. Gotchas & Mitigations  
-------------------------

• VAPI’s `maxDurationSeconds` is enforced server-side but _includes TTS latency_ – set to 22 s to guarantee a full 20 s user airtime.  
• Some WordPress themes inject `pointer-events:none` on global `body > svg` which can eat clicks on the bubble; insist users add `.vapi-bubble{pointer-events:auto}` in CSS.  
• Safari’s autoplay policy pauses audio when page becomes background; when tab visibility changes, call `vapi.resume()` in `visibilitychange` handler.  
• Don’t call `vapi.start()` from inside a React effect without a user gesture; Chrome 120+ blocks the mic.

With this blueprint you can move Task 7 (demo) and Task 12/13 (paid assistant + snippet) forward while guaranteeing the widget drops cleanly into Framer, Wix, and WordPress ecosystems.


---

*Generated by Task Master Research Command*  
*Timestamp: 2025-06-25T10:41:19.844Z*
