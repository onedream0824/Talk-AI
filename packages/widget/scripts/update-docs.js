import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function updateReadme() {
  const readmePath = join(__dirname, '../README.md');
  const version = process.env.npm_package_version || '1.0.0';
  const cdnBase = process.env.CDN_BASE_URL || 'https://cdn.talkai.io/widget';
  
  // Load SRI data if available
  const sriPath = join(__dirname, '../dist/sri.json');
  let sriData = {};
  if (existsSync(sriPath)) {
    sriData = JSON.parse(readFileSync(sriPath, 'utf8'));
  }
  
  const readmeContent = `# TalkAI Widget

Embeddable voice chat widget for TalkAI applications.

## Installation

### CDN (Recommended)

\`\`\`html
<!-- TalkAI Widget v${version} -->
<script 
  src="${cdnBase}/${version}/widget.js"${sriData['widget.js'] ? `\n  integrity="${sriData['widget.js']}"` : ''}
  crossorigin="anonymous"
  data-agent-id="YOUR_AGENT_ID">
</script>
<!-- CSS is embedded in the JavaScript bundle -->
\`\`\`

### NPM

\`\`\`bash
npm install @talkai/widget
\`\`\`

\`\`\`javascript
import '@talkai/widget';
// CSS is embedded in the JavaScript bundle
\`\`\`

## Configuration

### Script Tag Attributes

\`\`\`html
<script 
  src="${cdnBase}/${version}/widget.js"
  data-agent-id="your-agent-id"
  data-color="#007bff"
  data-position="bottom-right"
  data-theme="auto">
</script>
\`\`\`

### JavaScript API

\`\`\`javascript
// Open the widget
window.TalkAIWidget.open();

// Close the widget
window.TalkAIWidget.close();

// Listen to events
window.TalkAIWidget.on('session_started', (event) => {
  console.log('Voice session started:', event);
});

// Get configuration
const config = window.TalkAIWidget.getConfig();
\`\`\`

## Supported Attributes

| Attribute | Description | Default |
|-----------|-------------|---------|
| \`data-agent-id\` | Your TalkAI agent ID (required) | - |
| \`data-color\` | Primary color for the widget | \`#007bff\` |
| \`data-position\` | Widget position: \`bottom-right\`, \`bottom-left\`, \`top-right\`, \`top-left\` | \`bottom-right\` |
| \`data-theme\` | Theme: \`light\`, \`dark\`, \`auto\` | \`auto\` |
| \`data-keywords\` | Speech activation keywords (comma-separated) | \`hey assistant,voice chat\` |

## Events

The widget emits the following events:

- \`session_started\` - Voice session begins
- \`session_ended\` - Voice session ends
- \`widget_opened\` - Widget modal opened
- \`widget_closed\` - Widget modal closed
- \`min_spoken\` - Minimum speech threshold reached

## Browser Support

- Chrome 60+
- Firefox 55+
- Safari 11+
- Edge 79+

## License

MIT
`;

  writeFileSync(readmePath, readmeContent);
  console.log(`📚 README.md updated with version ${version}`);
}

async function generatePlatformSnippets() {
  const version = process.env.npm_package_version || '1.0.0';
  const cdnBase = process.env.CDN_BASE_URL || 'https://cdn.talkai.io/widget';
  
  // Load SRI data
  const sriPath = join(__dirname, '../dist/sri.json');
  let sriData = {};
  if (existsSync(sriPath)) {
    sriData = JSON.parse(readFileSync(sriPath, 'utf8'));
  }
  
  const snippetsDir = join(__dirname, '../dist/platform-snippets');
  
  // Create directory if it doesn't exist
  const fs = await import('fs');
  if (!fs.existsSync(snippetsDir)) {
    fs.mkdirSync(snippetsDir, { recursive: true });
  }
  
  // WordPress snippet
  const wpSnippet = `<?php
/**
 * TalkAI Widget for WordPress
 * Version: ${version}
 */

function talkai_widget_enqueue_scripts() {
    $agent_id = get_option('talkai_agent_id');
    if (!$agent_id) return;
    
    wp_enqueue_script(
        'talkai-widget',
        '${cdnBase}/${version}/widget.js',
        array(),
        '${version}',
        true
    );
    
    // CSS is embedded in the JavaScript bundle
    
    // Add configuration attributes
    wp_add_inline_script('talkai-widget', "
        document.addEventListener('DOMContentLoaded', function() {
            const script = document.querySelector('script[src*=\"talkai-widget\"]');
            if (script) {
                script.setAttribute('data-agent-id', '{$agent_id}');
                script.setAttribute('data-color', '" . get_option('talkai_color', '#007bff') . "');
                script.setAttribute('data-position', '" . get_option('talkai_position', 'bottom-right') . "');
            }
        });
    ", 'before');
}
add_action('wp_enqueue_scripts', 'talkai_widget_enqueue_scripts');
?>`;
  
  // Framer snippet
  const framerSnippet = `import React, { useEffect } from 'react';

interface TalkAIWidgetProps {
  agentId: string;
  color?: string;
  position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  theme?: 'light' | 'dark' | 'auto';
}

export function TalkAIWidget({ 
  agentId, 
  color = '#007bff', 
  position = 'bottom-right',
  theme = 'auto'
}: TalkAIWidgetProps) {
  useEffect(() => {
    // Load widget script
    const script = document.createElement('script');
    script.src = '${cdnBase}/${version}/widget.js';
    script.setAttribute('data-agent-id', agentId);
    script.setAttribute('data-color', color);
    script.setAttribute('data-position', position);
    script.setAttribute('data-theme', theme);
    script.crossOrigin = 'anonymous';
    ${sriData['widget.js'] ? `script.integrity = '${sriData['widget.js']}';` : ''}
    document.head.appendChild(script);
    
    // CSS is embedded in the JavaScript bundle
    
    return () => {
      script.remove();
    };
  }, [agentId, color, position, theme]);
  
  return null; // Widget renders itself
}`;
  
  // Webflow snippet
  const webflowSnippet = `<!-- Add this to your Webflow site's <head> section -->
<script>
window.talkaiConfig = {
  agentId: 'YOUR_AGENT_ID', // Replace with your agent ID
  color: '#007bff',
  position: 'bottom-right',
  theme: 'auto'
};
</script>
<script 
  src="${cdnBase}/${version}/widget.js"${sriData['widget.js'] ? `\n  integrity="${sriData['widget.js']}"` : ''}
  crossorigin="anonymous">
</script>
<!-- CSS is embedded in the JavaScript bundle -->`;
  
  // Write snippets
  writeFileSync(join(snippetsDir, 'wordpress.php'), wpSnippet);
  writeFileSync(join(snippetsDir, 'framer.tsx'), framerSnippet);
  writeFileSync(join(snippetsDir, 'webflow.html'), webflowSnippet);
  
  console.log('📦 Platform snippets generated:');
  console.log('  - WordPress: wordpress.php');
  console.log('  - Framer: framer.tsx');
  console.log('  - Webflow: webflow.html');
}

async function main() {
  console.log('📝 Updating documentation...');
  updateReadme();
  await generatePlatformSnippets();
  console.log('✨ Documentation update complete!');
}

main().catch(console.error); 