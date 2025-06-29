# TalkAI Widget

Embeddable voice chat widget for TalkAI applications.

## Installation

### CDN (Recommended)

```html
<!-- TalkAI Widget v1.0.0 -->
<script 
  src="https://cdn.talkai.io/widget/1.0.0/widget.js"
  integrity="sha384-2wryY7G2bx0KaqJcujRCKHo5bgr4ZZyDeLAQ96wR9UyDExNrVRM+mFZsy/LpwxgS"
  crossorigin="anonymous"
  data-agent-id="YOUR_AGENT_ID">
</script>
<!-- CSS is embedded in the JavaScript bundle -->
```

### NPM

```bash
npm install @talkai/widget
```

```javascript
import '@talkai/widget';
// CSS is embedded in the JavaScript bundle
```

## Configuration

### Script Tag Attributes

```html
<script 
  src="https://cdn.talkai.io/widget/1.0.0/widget.js"
  data-agent-id="your-agent-id"
  data-color="#007bff"
  data-position="bottom-right"
  data-theme="auto">
</script>
```

### JavaScript API

```javascript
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
```

## Supported Attributes

| Attribute | Description | Default |
|-----------|-------------|---------|
| `data-agent-id` | Your TalkAI agent ID (required) | - |
| `data-color` | Primary color for the widget | `#007bff` |
| `data-position` | Widget position: `bottom-right`, `bottom-left`, `top-right`, `top-left` | `bottom-right` |
| `data-theme` | Theme: `light`, `dark`, `auto` | `auto` |
| `data-keywords` | Speech activation keywords (comma-separated) | `hey assistant,voice chat` |

## Events

The widget emits the following events:

- `session_started` - Voice session begins
- `session_ended` - Voice session ends
- `widget_opened` - Widget modal opened
- `widget_closed` - Widget modal closed
- `min_spoken` - Minimum speech threshold reached

## Browser Support

- Chrome 60+
- Firefox 55+
- Safari 11+
- Edge 79+

## License

MIT
