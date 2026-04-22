# Deploy Codenames Game Online

## Quick Deploy to Railway (Free)

1. **Create a GitHub account** (if you don't have one) at https://github.com

2. **Create a new repository:**
   - Go to https://github.com/new
   - Name: `codenames-game`
   - Make it Public
   - Click "Create repository"

3. **Upload files to GitHub:**
   - In your new repo, click "Upload files"
   - Drag and drop these files:
     - `server.js`
     - `index.html`
     - `package.json`
     - `Procfile`
   - Click "Commit changes"

4. **Deploy to Railway:**
   - Go to https://railway.app
   - Click "New Project"
   - Select "Deploy from GitHub"
   - Connect your GitHub account
   - Select your `codenames-game` repo
   - Wait for deployment (takes ~2 minutes)
   - Copy the generated URL

5. **Share the URL** with your partner!

## Alternative: Render.com (Also Free)

1. Push code to GitHub (same as above)
2. Go to https://render.com
3. Click "New +" → "Web Service"
4. Connect GitHub repo
5. Set build command: `npm install`
6. Set start command: `node server.js`
7. Deploy!

## Alternative: Heroku (Limited Free Tier)

If Heroku still has free tier available:
1. Push to GitHub
2. Go to https://dashboard.heroku.com
3. Click "New" → "Create new app"
4. Connect to GitHub
5. Deploy!

## Run Locally (Before Deploying)

```bash
npm install
npm start
```

Then visit `http://localhost:3000` and test with multiple devices on the same WiFi network.
