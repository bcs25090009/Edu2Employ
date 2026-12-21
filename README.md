# Edu2Employ

**An AI-powered Employment Support Platform**

🌐 **[Visit Edu2Employ – Open Website](https://bcs25090009.github.io/Edu2Employ/)**

Edu2Employ helps autistic individuals prepare for employment through AI Job Coaching, Mock Interviews, Resume Building, and Workplace Support.

Accessible Education-to-Employment and Workplace Support web platform (Chinese, English, and Bahasa Melayu), featuring Resume Builder, Personalized Job Preparation, Mock Interview (Practice & Realistic modes), Workplace Support Hub, and accessibility settings.

## Deploy on GitHub Pages (All Devices Access)

This repository includes `.github/workflows/deploy-pages.yml` so anyone on desktop, tablet, or mobile can open your website directly via GitHub Pages.

1. Push this project to your GitHub repository (`main` branch).
   - Never commit `.env` files or real API keys (`.gitignore` already excludes `.env*` except `.env.example`).
2. In your GitHub repository, go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Wait 1–2 minutes for the **Deploy to GitHub Pages** workflow to finish under the **Actions** tab.
5. Open your live URL on any device:
   - Project repo: `https://<your-username>.github.io/<repo-name>/`
   - User site (`<your-username>.github.io`): `https://<your-username>.github.io/`

### Static Features vs. AI Backend Features

GitHub Pages hosts **static frontend files only** — it cannot run `server.ts` or store `GEMINI_API_KEY` securely.

- **Works directly on GitHub Pages (no backend required):** Home, Language & Accessibility settings, Resume Builder (templates, editing, preview, PDF download, autosave), Daily Workplace Checklist, baseline Communication Helper & Situation Simulator scenarios, and saved local progress/history.
- **Requires the Node.js backend (`server.ts`):** AI Mock Interview question/follow-up/evaluation/report generation, AI Job Description PDF/DOCX extraction & analysis, AI Resume suggestions, AI Job Coach chat, and AI Workplace personalization/breakdown.

### Optional: Connect Backend for AI Features (Keep API Key Hidden)

To keep AI features working on your GitHub Pages site **without exposing `GEMINI_API_KEY`**:

1. Deploy `server.ts` on a Node.js host (for example, Cloud Run, Render, or Railway):
   - Build command: `npm install && npm run build`
   - Start command: `npm start` (`node server.ts`, Node 22+)
   - Server environment variables:
     - `GEMINI_API_KEY=<your key>` (server-side only, never visible in browser)
     - `ALLOWED_ORIGINS=https://<your-username>.github.io`
2. In your GitHub repository, go to **Settings → Secrets and variables → Actions → Variables** and add:
   - `VITE_API_BASE_URL` = `https://<your-backend-url>` (public backend URL only, never a key)
3. Re-run the **Deploy to GitHub Pages** workflow under **Actions**.

## Local Development

```bash
npm install
cp .env.example .env
# Add your GEMINI_API_KEY to .env
npm run dev
```

For a standalone static GitHub Pages build test:

```bash
npm run build:pages
```
