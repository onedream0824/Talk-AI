# TalkAI Web App

The frontend React application for TalkAI - a platform for creating AI voice assistants for websites using VAPI.

## Features

- **Website Scraping**: Analyze any website to understand its content and purpose
- **AI Voice Assistant Generation**: Automatically create VAPI-compatible voice assistants tailored to website content
- **Voice Selection & Testing**: Choose from multiple voice options and test them with your content
- **Authentication**: Secure login with Google OAuth and magic links via Supabase
- **Onboarding Flow**: Step-by-step process to create and configure voice assistants

## Development Setup

### Prerequisites

- Node.js 18+ and pnpm
- Supabase account for authentication
- OpenAI API key for AI content analysis

### Environment Variables

Create a `.env` file in the web app directory:

```bash
# Supabase Configuration
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key

# VAPI SDK Configuration
VITE_VAPI_OFFLINE=false  # Set to 'true' for offline development
```

### Installation & Running

```bash
# Install dependencies
pnpm install

# Start development server
pnpm dev

# Build for production
pnpm build
```

## VAPI Offline Mode

For development without requiring VAPI API access, you can enable offline mode:

### Activating Offline Mode

**Option 1: Environment Variable**
```bash
VITE_VAPI_OFFLINE=true pnpm dev
```

**Option 2: Build with Offline Mode**
```bash
VITE_VAPI_OFFLINE=true pnpm build
```

### What Offline Mode Does

- **Mock VAPI Client**: Replaces the real VAPI SDK with a mock client that simulates voice call behavior
- **No Network Calls**: All VAPI interactions are simulated locally
- **Development Testing**: Allows testing of voice assistant UI/UX without requiring VAPI API keys
- **Visual Indicators**: Shows "OFFLINE MODE" badge when active

### Mock Client Behavior

The mock client simulates:
- `start()`: Initiates a mock voice call with 1-second connection delay
- `stop()`: Terminates the mock call
- State management for call active/inactive status
- Console logging for debugging

### Testing Offline Mode

1. Set `VITE_VAPI_OFFLINE=true`
2. Start the development server
3. Navigate to the voice demo step in the onboarding flow
4. Select a voice and click "Test Voice"
5. Verify the "OFFLINE MODE" indicator appears
6. Check browser console for mock client logs

## Architecture

### Components

- **AuthProvider**: Handles Supabase authentication and session management
- **AuthGate**: Protects routes requiring authentication
- **AgentDemoPanel**: Voice assistant testing interface with offline support
- **Onboarding Steps**: Multi-step flow for creating voice assistants

### API Integration

- **Scraping**: `/api/scrape?domain=example.com` - Scrapes website content
- **AI Generation**: `/api/generate-agent` - Creates VAPI assistant schemas from scraped content

## Build & Deployment

The app builds to static files that can be deployed to any hosting service:

```bash
pnpm build
# Output: dist/ directory
```

## Troubleshooting

### Offline Mode Not Working

1. Verify `VITE_VAPI_OFFLINE=true` is set
2. Check browser console for `__VAPI_OFFLINE__` global variable
3. Ensure you're testing in the voice demo step of onboarding
4. Look for "OFFLINE MODE" visual indicator

### Authentication Issues

1. Verify Supabase environment variables are set correctly
2. Check Supabase dashboard for proper OAuth configuration
3. Ensure redirect URLs match your development/production domains

### API Connection Issues

1. Verify the API worker is running on `http://localhost:8787`
2. Check Vite proxy configuration in `vite.config.ts`
3. Ensure CORS is properly configured on the API worker
