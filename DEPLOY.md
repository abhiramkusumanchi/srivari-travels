# Deploying Srivari Travels

## Recommended: Railway (easiest, free tier available)

### Steps

1. **Create a GitHub repository**
   - Go to github.com → New repository → name it `srivari-travels`
   - In your project folder run:
     ```
     git init
     git add .
     git commit -m "Initial commit"
     git remote add origin https://github.com/YOUR_USERNAME/srivari-travels.git
     git push -u origin main
     ```
   - `.env` and `node_modules` are in `.gitignore` so they won't be uploaded

2. **Deploy on Railway**
   - Go to railway.app → New Project → Deploy from GitHub repo
   - Select your `srivari-travels` repo
   - Railway auto-detects Node.js and runs `npm start`

3. **Add environment variables on Railway**
   - In Railway dashboard → your project → Variables tab
   - Add each variable from `.env.example`:
     ```
     SESSION_SECRET=SrivariTravels@2026#SecureKey!xP9mQzRk7vNwBhJd
     ADMIN_USERNAME=admin
     ADMIN_PASSWORD=Srivari@2026!
     WHATSAPP_NUMBER=919391661915
     WEBSITE_URL=https://your-app-name.railway.app
     ```
   - Do NOT set PORT — Railway sets it automatically

4. **Add a Persistent Volume (IMPORTANT for database)**
   - Railway free tier restarts wipe the filesystem
   - In Railway → your service → Volumes → Add Volume
   - Mount path: `/app`
   - This keeps `srivari.db` intact across restarts

5. **Update WEBSITE_URL**
   - After deployment, copy your Railway URL (e.g. `https://srivari-travels.railway.app`)
   - Update the `WEBSITE_URL` variable in Railway dashboard

---

## After Deployment

- Visit `https://your-app.railway.app` → customer site
- Visit `https://your-app.railway.app/admin` → admin panel
- Login: `admin` / `Srivari@2026!`
- **First thing:** Change your admin password in Settings panel

## Credentials (your current .env)

| Key | Value |
|-----|-------|
| Admin username | admin |
| Admin password | Srivari@2026! |
| WhatsApp | 919391661915 |
| Support phone | 9391661915 |
| Support email | eeswararaokusumanchi@gmail.com |

---

## Alternative: Render.com

Same steps as Railway, but:
- Go to render.com → New Web Service → connect GitHub
- Under Settings → Disks → Add a disk mounted at `/opt/render/project/src`
  (adjust `DB_PATH` in server.js to use this path for production)
