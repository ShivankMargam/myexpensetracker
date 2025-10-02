# Deploying Finance Tracker to GitHub Pages

This guide explains how to deploy your Finance Tracker app to GitHub Pages for daily use.

## Prerequisites

- Your code is pushed to a GitHub repository
- You have access to the repository settings

## Option A: GitHub Actions (Recommended - Auto-deploy on push)

### 1. Create the workflow file

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [ main ]  # Change to 'master' if that's your default branch
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: "pages"
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4
        
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
          
      - name: Install dependencies
        run: npm ci
        
      - name: Build
        run: npm run build
        
      - name: Setup Pages
        uses: actions/configure-pages@v4
        
      - name: Upload artifact
        uses: actions/upload-pages-artifact@v3
        with:
          path: './dist'
          
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
```

### 2. Configure GitHub Pages

1. Go to your repository on GitHub
2. Click **Settings** → **Pages**
3. Under "Build and deployment":
   - Source: Select **GitHub Actions**
4. Save

### 3. Update Vite config (if needed)

If your repository name is NOT `<username>.github.io`, update `vite.config.ts`:

```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/<repository-name>/',  // Replace with your repo name
  plugins: [react()],
})
```

### 4. Push to trigger deploy

```bash
git add .
git commit -m "Add GitHub Pages deployment"
git push origin main
```

### 5. Access your app

After the workflow completes (check Actions tab):
- **https://`<username>`.github.io/`<repository-name>`/**

---

## Option B: Manual deploy with gh-pages package

### 1. Install gh-pages

```bash
npm install -D gh-pages
```

### 2. Update package.json

Add these fields:

```json
{
  "homepage": "https://<username>.github.io/<repository-name>/",
  "scripts": {
    "predeploy": "npm run build",
    "deploy": "gh-pages -d dist"
  }
}
```

### 3. Update Vite config

Same as Option A step 3 above.

### 4. Deploy

```bash
npm run deploy
```

This will:
- Build your app
- Push the `dist` folder to a `gh-pages` branch
- Automatically configure GitHub Pages (if not already set)

### 5. Verify GitHub Pages settings

1. Go to **Settings** → **Pages**
2. Ensure:
   - Source: **Deploy from a branch**
   - Branch: **gh-pages** / **/ (root)**
3. Save if changed

### 6. Access your app

After ~1 minute:
- **https://`<username>`.github.io/`<repository-name>`/**

---

## Option C: Manual branch deploy (No extra tools)

### 1. Build the app

```bash
npm run build
```

### 2. Create and deploy gh-pages branch

```bash
# Create an orphan branch
git checkout --orphan gh-pages
git reset --hard

# Add the built files
cp -R dist/* .
git add .
git commit -m "Deploy to GitHub Pages"

# Push
git push --force origin gh-pages

# Return to main branch
git checkout main
```

### 3. Configure GitHub Pages

1. **Settings** → **Pages**
2. Source: **Deploy from a branch**
3. Branch: **gh-pages** / **/ (root)**
4. Save

### 4. Access your app

- **https://`<username>`.github.io/`<repository-name>`/**

---

## Important Notes

### Base path for subpath deployments

If your app is at `username.github.io/repo-name/` (not root), you MUST set the base in `vite.config.ts`:

```typescript
base: '/repo-name/'
```

Without this, assets won't load correctly.

### Custom domain (optional)

To use a custom domain like `finance.yourdomain.com`:

1. Create a `CNAME` file in the `public` folder with your domain
2. Configure DNS with your domain provider (add a CNAME record pointing to `<username>.github.io`)
3. In GitHub Pages settings, add your custom domain

### Troubleshooting

**Issue**: Blank page after deploy
- **Solution**: Check browser console. Usually a base path issue. Add `base: '/repo-name/'` to vite.config.ts

**Issue**: 404 errors for assets
- **Solution**: Same as above - incorrect base path

**Issue**: Old version showing
- **Solution**: Hard refresh (Ctrl+Shift+R / Cmd+Shift+R) or clear browser cache

---

## Daily Usage

Once deployed:

1. Bookmark your GitHub Pages URL
2. Access from any device with a browser
3. Data is stored in your browser (localStorage coming soon)
4. To update the app:
   - **Option A (Actions)**: Just push code changes to main
   - **Option B/C**: Run `npm run deploy` or repeat manual steps

---

## Recommended Workflow

For the best experience:

1. Use **Option A (GitHub Actions)** for automatic deployments
2. Add the `base` path to vite.config.ts
3. Commit and push
4. Bookmark the deployed URL
5. Any future commits to main will auto-deploy

Enjoy tracking your finances! 💰
