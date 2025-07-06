# TalkAI Web - Voice AI Assistant Platform

A comprehensive platform for creating and deploying voice AI assistants on websites using Vapi.

## 🎯 Quick Start

### For Website Owners
1. Visit [TalkAI.com](https://talkai.com)
2. Enter your website URL
3. Get your custom voice widget code
4. Paste it into your website

### For Developers
```bash
# Clone and install
git clone https://github.com/your-org/talkaiweb-1
cd talkaiweb-1
npm install

# Start development
npm run dev
```

## 📦 Architecture

### Apps
- **`apps/web/`** - Next.js dashboard and onboarding flow
- **`workers/api/`** - Cloudflare Workers API for widget serving and agent management

### Packages  
- **`packages/widget/`** - ⚠️ **DEPRECATED** - Legacy custom widget (being replaced by official Vapi Web Widget)

## 🎤 Voice Widget Integration

**NEW: Official Vapi Web Widget (Recommended)**

We've migrated to the official [Vapi Web Widget](https://docs.vapi.ai/chat/web-widget) for better reliability and features:

```html
<!-- Generated widget code -->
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

**Benefits:**
- ✅ Zero maintenance overhead
- ✅ Official Vapi support and updates  
- ✅ Built-in consent management
- ✅ Professional UI components
- ✅ Better performance and reliability

**Legacy Custom Widget (Deprecated)**
The `packages/widget/` directory contains our previous custom implementation. This is being phased out in favor of the official Vapi widget.

## 🔧 Environment Setup

Required environment variables:

```bash
# Vapi Configuration
VAPI_PROD_KEY=your_vapi_production_key
VAPI_PUBLIC_KEY=your_vapi_public_key

# Supabase Configuration  
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_KEY=your_supabase_service_key

# Stripe (Optional)
STRIPE_SECRET_KEY=your_stripe_secret_key
STRIPE_WEBHOOK_SECRET=your_stripe_webhook_secret
```

## 🚀 Deployment

### Web App (Vercel)
```bash
cd apps/web
npm run build
npm run deploy
```

### API Workers (Cloudflare)
```bash
cd workers/api  
npm run deploy
```

## 📖 API Endpoints

### Widget Generation
- `POST /api/create-voice-agent` - Create new voice agent and get widget code
- `GET /api/snippet?siteId=<id>` - Get widget HTML snippet for existing agent

### Analytics & Management
- `POST /api/widget-analytics` - Track widget usage
- `GET /api/vapi/calls` - Get call analytics

## 🧪 Testing

### Web App
```bash
cd apps/web
npm run test
```

### Widget (Legacy)
```bash
cd packages/widget
npm run test
npm run test:e2e
```

## 📋 Migration Guide

If you're using the legacy custom widget, here's how to migrate:

1. **Update your widget code** - Replace existing widget script tags with the new Vapi Web Widget HTML
2. **Remove custom dependencies** - No more need for custom widget builds or deployments
3. **Update tests** - Widget tests now test the official Vapi widget integration

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details. 