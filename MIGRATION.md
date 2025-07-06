# 🚀 Migration Guide: Custom Widget → Official Vapi Web Widget

This guide covers migrating from our custom widget implementation to the official [Vapi Web Widget](https://docs.vapi.ai/chat/web-widget).

## 📋 Migration Overview

### ✅ **COMPLETED**
- Widget generation endpoints updated
- All new widgets use official Vapi Web Widget
- Backward compatibility maintained

### 🔄 **IN PROGRESS** 
- Legacy widget deprecation
- Test suite updates
- Documentation updates

### 📅 **PLANNED**
- Remove legacy widget code
- Simplify deployment pipeline
- Performance optimizations

## 🎯 Benefits of Migration

| Feature | Custom Widget | Official Vapi Widget |
|---------|---------------|---------------------|
| **Maintenance** | High (2000+ lines) | Zero (maintained by Vapi) |
| **Updates** | Manual releases | Automatic via CDN |
| **Features** | Limited | Professional UI, consent, transcripts |
| **Performance** | Variable | Optimized by Vapi team |
| **Support** | Internal only | Official Vapi support |
| **Security** | Manual patches | Automatic security updates |

## 🔄 What Changed

### Before (Custom Widget)
```html
<script src="https://yourdomain.com/widget.js" data-agent="agent_123"></script>
```

### After (Official Vapi Widget)
```html
<vapi-widget 
  mode="voice" 
  theme="light" 
  base-color="#ffffff" 
  accent-color="#667eea" 
  button-base-color="#667eea" 
  button-accent-color="#ffffff" 
  radius="large" 
  size="compact" 
  position="bottom-right" 
  main-label="Talk with AI" 
  start-button-text="Start" 
  end-button-text="End Call" 
  require-consent="true" 
  local-storage-key="talkai_widget_consent" 
  show-transcript="true" 
  public-key="your-vapi-public-key" 
  assistant-id="your-assistant-id">
</vapi-widget>

<script src="https://unpkg.com/@vapi-ai/client-sdk-react/dist/embed/widget.umd.js" async type="text/javascript"></script>
```

## 🛠️ Technical Changes

### 1. Widget Generation
**Files Updated:**
- `workers/api/src/handlers/createVoiceAgent.ts`
- `workers/api/src/handlers/createAgent.ts` 
- `workers/api/src/handlers/snippet.ts`

**Changes:**
- `generateWidgetCode()` now produces Vapi Web Widget HTML
- Uses `VAPI_PUBLIC_KEY` instead of JWT tokens
- Direct assistant ID instead of custom agent ID mapping

### 2. API Endpoints
**Still Functional:**
- `POST /api/create-voice-agent` ✅
- `GET /api/snippet?siteId=<id>` ✅
- `POST /api/widget-analytics` ✅

**Deprecated Endpoints:**
- `GET /widget.js` ⚠️ (legacy widget serving)
- `GET /api/agent-config` ⚠️ (custom widget config)

## 📝 Migration Steps for Existing Users

### For Website Owners
1. **Get Updated Widget Code**
   - Visit your TalkAI dashboard
   - Copy the new widget code (automatically updated)
   - Replace old script tag with new HTML

2. **Test Integration**
   - Verify widget appears in correct position
   - Test voice functionality
   - Check consent flow (new feature!)

### For Developers

#### 1. Update Environment Variables
```bash
# Add to your .env file
VAPI_PUBLIC_KEY=your_vapi_public_key  # New requirement
```

#### 2. Update Widget Generation (If Custom)
```typescript
// OLD
function generateWidget(agentId: string) {
  return `<script src="/widget.js" data-agent="${agentId}"></script>`;
}

// NEW  
function generateWidget(assistantId: string, publicKey: string) {
  return `<vapi-widget assistant-id="${assistantId}" public-key="${publicKey}"></vapi-widget>
<script src="https://unpkg.com/@vapi-ai/client-sdk-react/dist/embed/widget.umd.js" async></script>`;
}
```

#### 3. Update Tests
```typescript
// OLD - Testing custom widget API
expect(window.TalkAIWidget).toBeDefined();
await window.TalkAIWidget.open();

// NEW - Testing official Vapi widget
expect(document.querySelector('vapi-widget')).toBeTruthy();
// Widget behavior is handled by Vapi's implementation
```

## 🧪 Testing Migration

### 1. Automated Tests
```bash
# Test widget generation
cd workers/api
npm test

# Test web app integration  
cd apps/web
npm test
```

### 2. Manual Testing
1. Create a test agent via API
2. Get widget code from `/api/snippet?siteId=<agent_id>`
3. Add to a test HTML page
4. Verify:
   - Widget appears correctly
   - Voice calls work
   - Consent flow functions
   - Analytics are tracked

### 3. E2E Testing
```bash
# Legacy widget tests (will be updated)
cd packages/widget
npm run test:e2e
```

## 🚨 Breaking Changes

### Removed Features
- **Custom styling beyond Vapi's options** - Use Vapi's theming attributes
- **Custom widget positioning** - Use `position` attribute values
- **Direct VAPI SDK access** - Use Vapi Web Widget events instead

### Changed Behavior
- **Widget initialization** - Now handled by Vapi's script
- **Event handling** - Use Vapi Web Widget event system
- **Configuration** - Via HTML attributes instead of JavaScript

## 🔧 Troubleshooting

### Common Issues

#### 1. Widget Not Appearing
```html
<!-- Check public key is correct -->
<vapi-widget public-key="YOUR_ACTUAL_PUBLIC_KEY" ...>
```

#### 2. Assistant Not Found
```html
<!-- Verify assistant ID exists in Vapi -->
<vapi-widget assistant-id="YOUR_ACTUAL_ASSISTANT_ID" ...>
```

#### 3. Console Errors
- Ensure script loads from CDN: `https://unpkg.com/@vapi-ai/client-sdk-react/dist/embed/widget.umd.js`
- Check network connectivity to Vapi services
- Verify public key has correct permissions

### Debug Mode
```html
<!-- Add debug attribute for troubleshooting -->
<vapi-widget debug="true" ...>
```

## 📚 Resources

- **[Official Vapi Web Widget Docs](https://docs.vapi.ai/chat/web-widget)**
- **[Vapi Client SDK](https://github.com/VapiAI/client-sdk-web)**
- **[Widget Configuration Options](https://docs.vapi.ai/chat/web-widget#configuration)**

## 🗓️ Timeline

### Phase 1: ✅ **COMPLETED** (Current)
- Updated widget generation
- Backward compatibility maintained
- Documentation updated

### Phase 2: 🔄 **IN PROGRESS** (Next 2 weeks)
- Update test suites
- Remove legacy widget serving endpoints
- Performance testing

### Phase 3: 📅 **PLANNED** (Next month)
- Remove `packages/widget/` directory
- Simplify deployment pipeline
- Final cleanup and optimization

## 💬 Support

If you encounter issues during migration:

1. **Check this guide** for common solutions
2. **Test with a simple HTML page** to isolate issues
3. **Review Vapi's official documentation**
4. **Contact support** with specific error messages

---

**🎉 The migration significantly simplifies our codebase while providing a better experience for end users!** 