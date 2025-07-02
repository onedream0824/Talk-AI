# TalkAI Widget Cross-Platform Testing Plan

## Overview
This document outlines our comprehensive testing strategy for ensuring TalkAI widgets work seamlessly across all major website builders and hosting platforms.

## Testing Matrix

### Phase 1: Core Platform Testing
| Platform | Status | Test URL | Integration Method | Notes |
|----------|--------|----------|-------------------|-------|
| Static HTML | ✅ Ready | `/test.html` | Direct script tag | Baseline test |
| Framer | 🔄 Testing | TBD | Custom Code Component | High priority |
| Wix | 🔄 Testing | TBD | HTML Embed | Business critical |
| Squarespace | 🔄 Testing | TBD | Code Injection | Creative market |
| WordPress.org | 🔄 Testing | TBD | Plugin/Custom Code | Self-hosted |
| Webflow | 🔄 Testing | TBD | Custom Code | Designer focus |

### Phase 2: E-commerce & CMS Testing  
| Platform | Status | Test URL | Integration Method | Notes |
|----------|--------|----------|-------------------|-------|
| Shopify | ⏳ Planned | TBD | Liquid template | E-commerce |
| WordPress.com | ⏳ Planned | TBD | Business plan req | Hosted |
| Ghost | ⏳ Planned | TBD | Code injection | Content focus |
| Carrd | ⏳ Planned | TBD | Embed widget | Landing pages |

## Test Cases Per Platform

### Universal Test Cases
1. **Widget Load Test**
   - Script loads without errors
   - Widget button appears in correct position
   - No console errors

2. **Basic Functionality**
   - Widget opens/closes correctly
   - VAPI connection established
   - Voice session starts/stops
   - Audio permissions handled

3. **Configuration Test**
   - Custom colors applied
   - Position changes work
   - Theme switching works
   - Agent ID validation

4. **Responsive Test**
   - Mobile device compatibility
   - Tablet view compatibility
   - Desktop compatibility
   - Orientation changes

5. **Performance Test**
   - Page load impact < 100ms
   - Memory usage reasonable
   - No layout shift issues

### Platform-Specific Test Cases

#### Framer
- [ ] Custom Code component integration
- [ ] Framer motion compatibility
- [ ] Preview vs published differences
- [ ] Mobile app preview

#### Wix
- [ ] HTML Embed widget placement
- [ ] Wix ADI compatibility  
- [ ] Editor X compatibility
- [ ] Mobile editor differences

#### Squarespace
- [ ] Code injection in footer/header
- [ ] Template compatibility
- [ ] Commerce integration
- [ ] Member areas compatibility

## Testing Infrastructure

### Automated Testing Setup
```bash
# Install testing dependencies
npm install --save-dev playwright @playwright/test

# Run cross-platform tests
npm run test:platforms
```

### Manual Testing Protocol
1. Create test account on platform
2. Set up minimal test site
3. Add widget with test agent ID
4. Run through test checklist
5. Document findings and screenshots
6. Test on multiple devices/browsers

### Test Agent Configuration
```javascript
// Dedicated test agent for platform testing
const testAgentConfig = {
  agentId: "test-agent-platforms-123",
  features: {
    speechDetection: true,
    offlineMode: true,
    debugMode: true
  }
};
```

## Integration Documentation

### Quick Start Guide Template
```html
<!-- Platform: {PLATFORM_NAME} -->
<!-- Method: {INTEGRATION_METHOD} -->

<!-- Step 1: Copy this code -->
<script src="https://api.talkai.com/widget.js" 
        data-agent="YOUR_AGENT_ID"
        data-color="#007bff"
        data-position="bottom-right">
</script>

<!-- Step 2: Platform-specific instructions -->
{PLATFORM_SPECIFIC_INSTRUCTIONS}

<!-- Step 3: Test your integration -->
{TESTING_INSTRUCTIONS}
```

### Platform-Specific Integration Guides

#### Framer Integration
```typescript
// Create Custom Code Component in Framer
// Name: TalkAI Widget
// Properties: agentId (string), color (string)

export default function TalkAIWidget({ agentId, color }) {
  useEffect(() => {
    const script = document.createElement('script');
    script.src = 'https://api.talkai.com/widget.js';
    script.setAttribute('data-agent', agentId);
    script.setAttribute('data-color', color);
    document.body.appendChild(script);
    
    return () => {
      script.remove();
    };
  }, [agentId, color]);
  
  return null;
}
```

#### Wix Integration
```html
<!-- In Wix: Add > Embed Code > HTML iFrame -->
<!-- Use "Custom Element" or "HTML Settings" > Add Code to Head -->

<script>
  // Wix-specific loading approach
  window.addEventListener('load', function() {
    const script = document.createElement('script');
    script.src = 'https://api.talkai.com/widget.js';
    script.setAttribute('data-agent', 'YOUR_AGENT_ID');
    script.setAttribute('data-position', 'bottom-right');
    document.body.appendChild(script);
  });
</script>
```

## Troubleshooting Guide

### Common Issues by Platform

#### Framer
- **Issue**: Widget not loading in preview
- **Solution**: Ensure code component has proper useEffect cleanup

#### Wix  
- **Issue**: Script blocked by Wix security
- **Solution**: Use HTML Settings instead of HTML component

#### Squarespace
- **Issue**: Widget appears behind navbar
- **Solution**: Add custom CSS z-index override

### Browser-Specific Issues
- **Safari**: Autoplay restrictions
- **Chrome**: HTTPS requirement for microphone
- **Firefox**: getUserMedia permissions

## Success Metrics

### Technical Metrics
- [ ] 100% widget load success rate
- [ ] < 2% error rate across platforms
- [ ] < 100ms additional page load time
- [ ] 95%+ browser compatibility

### Business Metrics  
- [ ] Customer support tickets < 5% for integration
- [ ] Platform documentation complete
- [ ] Integration guides tested by non-technical users

## Rollout Plan

### Week 1: Infrastructure
- [ ] Set up automated testing framework
- [ ] Create test accounts on priority platforms
- [ ] Build baseline test suite

### Week 2: Priority Platform Testing
- [ ] Framer integration and testing
- [ ] Wix integration and testing  
- [ ] Squarespace integration and testing
- [ ] WordPress.org integration and testing

### Week 3: Documentation & Guides
- [ ] Create platform-specific documentation
- [ ] Build troubleshooting guides
- [ ] Set up customer support knowledge base

### Week 4: Validation & Launch
- [ ] External user testing
- [ ] Performance optimization
- [ ] Launch cross-platform widget support

## Maintenance Plan

### Monthly Reviews
- [ ] Test widget on new platform updates
- [ ] Monitor error rates and support tickets
- [ ] Update documentation as needed

### Quarterly Assessments
- [ ] Add new platform support based on demand
- [ ] Performance optimization reviews
- [ ] Competitive analysis updates 