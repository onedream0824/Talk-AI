import { createHash } from 'crypto';
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function generateSRI(filePath) {
  const fileContent = readFileSync(filePath);
  const hash = createHash('sha384').update(fileContent).digest('base64');
  return `sha384-${hash}`;
}

function main() {
  const distDir = join(__dirname, '../dist');
  const sriData = {};
  
  // Generate SRI for main widget files
  const files = [
    'widget.js',
    'widget.umd.js'
  ];
  
  // Check if CSS file exists and add it
  const cssPath = join(distDir, 'style.css');
  try {
    if (readFileSync(cssPath)) {
      files.push('style.css');
    }
  } catch (error) {
    console.log('ℹ️  No style.css found (CSS is embedded in JS)');
  }
  
  console.log('🔐 Generating SRI hashes...');
  
  for (const file of files) {
    const filePath = join(distDir, file);
    try {
      const sri = generateSRI(filePath);
      sriData[file] = sri;
      console.log(`✅ ${file}: ${sri}`);
    } catch (error) {
      console.error(`❌ Failed to generate SRI for ${file}:`, error.message);
    }
  }
  
  // Write SRI data to JSON file
  const sriFilePath = join(distDir, 'sri.json');
  writeFileSync(sriFilePath, JSON.stringify(sriData, null, 2));
  console.log(`📄 SRI hashes written to ${sriFilePath}`);
  
  // Generate HTML snippet with SRI
  const version = process.env.npm_package_version || '1.0.0';
  const cdnBase = process.env.CDN_BASE_URL || 'https://cdn.talkai.io/widget';
  
  let htmlSnippet = `<!-- TalkAI Widget v${version} -->
<script 
  src="${cdnBase}/${version}/widget.js"
  integrity="${sriData['widget.js']}"
  crossorigin="anonymous"
  data-agent-id="YOUR_AGENT_ID">
</script>`;

  // Add CSS link only if CSS file exists
  if (sriData['style.css']) {
    htmlSnippet += `
<link 
  rel="stylesheet" 
  href="${cdnBase}/${version}/style.css"
  integrity="${sriData['style.css']}"
  crossorigin="anonymous">`;
  }
  
  const snippetFilePath = join(distDir, 'embed-snippet.html');
  writeFileSync(snippetFilePath, htmlSnippet);
  console.log(`📋 Embed snippet written to ${snippetFilePath}`);
  
  console.log('✨ SRI generation complete!');
}

main(); 