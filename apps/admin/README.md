# TalkAI Admin Panel

A secure, separate admin panel for managing the TalkAI platform.

## 🔒 Security Features

- **Complete Separation**: Runs on a separate domain from the main platform
- **Key-Based Authentication**: No OAuth dependency, uses secure admin keys
- **Restricted CORS**: Admin API only accepts requests from admin domain
- **Session Isolation**: Admin sessions stored separately from user sessions
- **Audit Logging**: All admin actions are logged (coming soon)

## 🚀 Setup Instructions

### 1. Environment Configuration

Copy the example environment file and add your credentials:

```bash
cp env.example .env
```

Edit `.env` with your values:
```env
VITE_SUPABASE_URL=your_supabase_url_here
VITE_SUPABASE_SERVICE_KEY=your_supabase_service_key_here
VITE_ADMIN_API_URL=http://localhost:8788
VITE_ADMIN_KEY=admin-dev-key-2024
VITE_VAPI_API_KEY=your_vapi_api_key_here
```

### 2. Admin API Setup

Navigate to the admin API directory:
```bash
cd ../../workers/admin-api
```

Set up the admin key (for development):
```bash
# The default dev key is: admin-dev-key-2024
# For production, set a secure key via wrangler:
wrangler secret put ADMIN_KEY
wrangler secret put SUPABASE_SERVICE_KEY
```

Start the admin API:
```bash
npm run dev
```

### 3. Start Admin Panel

In a new terminal, navigate back to the admin app:
```bash
cd apps/admin
npm install
npm run dev
```

The admin panel will be available at: http://localhost:5174

### 4. Default Admin Key

For development, the default admin key is:
```
admin-dev-key-2024
```

⚠️ **IMPORTANT**: Change this key in production!

## 📁 Project Structure

```
apps/admin/
├── src/
│   ├── components/
│   │   ├── AdminLogin.tsx       # Login screen
│   │   ├── AdminDashboard.tsx   # Main dashboard shell
│   │   └── sections/            # Dashboard sections
│   │       ├── OverviewSection.tsx
│   │       ├── UsersSection.tsx
│   │       ├── AgentsSection.tsx
│   │       ├── AnalyticsSection.tsx
│   │       └── SettingsSection.tsx
│   ├── contexts/
│   │   └── AdminContext.tsx     # Admin authentication context
│   ├── App.tsx                  # Main app component
│   └── main.tsx                 # Entry point
├── package.json
├── vite.config.ts
└── README.md
```

## 🛠️ Available Features

### Overview Dashboard
- Total users, organizations, agents
- Call statistics
- Usage metrics
- Active user tracking
- Current month usage breakdown

### Organization Management
- **List View**: All organizations with usage bars, member/agent counts
- **Detail View**: 
  - Edit organization settings (name, billing email, subscription)
  - Manage limits (minutes, members, agents)
  - Reset usage minutes (by month or all)
  - View detailed usage history
  - Member management
  - Payment/billing control

### User Management
- View all users and organizations
- Create demo accounts
- Reset user usage
- Delete users
- Search and filter

### Voice Agent Management
- **List View**: All agents with stats, quick enable/disable
- **Detail View**:
  - **Settings Tab**: Edit company, domain, status, plan
  - **VAPI Config Tab**: 
    - Fetch live assistant schema from VAPI
    - Edit complete JSON configuration
    - Direct PATCH updates to VAPI
    - Format/copy/reload tools
  - **Content Tab**: View/edit scraped content
  - **Calls Tab**: Recent call history with details
  - Webhook configuration

### Analytics
- Total calls and minutes
- Average call duration
- Total platform cost
- Call activity charts

### Settings (Coming Soon)
- Security configuration
- Database management
- API key management
- Platform settings

## 🚢 Production Deployment

### 1. Deploy Admin API

```bash
cd workers/admin-api
wrangler deploy --env production
```

### 2. Deploy Admin Panel

Build the admin panel:
```bash
cd apps/admin
npm run build
```

Deploy to your admin domain (e.g., admin.talkai.com):
- Upload the `dist` folder to your hosting provider
- Ensure it's on a separate domain from the main platform
- Configure environment variables on your hosting platform

### 3. Configure CORS

Update the admin API CORS settings to only allow your admin domain:
```typescript
// workers/admin-api/src/index.ts
const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://admin.talkai.com',
  // ...
};
```

## 🔐 Security Best Practices

1. **Use Strong Admin Keys**: Generate cryptographically secure admin keys
2. **Separate Domains**: Always deploy on a separate domain from main platform
3. **HTTPS Only**: Ensure both admin panel and API use HTTPS in production
4. **IP Whitelisting**: Consider restricting admin access by IP
5. **2FA**: Implement two-factor authentication (roadmap)
6. **Audit Logs**: Monitor all admin actions
7. **Regular Key Rotation**: Rotate admin keys periodically

## 🐛 Troubleshooting

### "Invalid admin key" error
- Ensure you're using the correct admin key
- Check that the admin API is running
- Verify CORS settings if in production

### Cannot connect to Supabase
- Verify SUPABASE_URL and SUPABASE_SERVICE_KEY are correct
- Ensure service key has admin privileges
- Check network connectivity

### Admin API not responding
- Ensure the worker is running on port 8788
- Check wrangler logs for errors
- Verify environment variables are set

## 📝 License

Private - TalkAI Internal Use Only