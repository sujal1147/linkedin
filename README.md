# Sujal's LinkedIn AI Agent (Mobile-First Web App)

A zero-backend, mobile-first web app pre-loaded with Sujal's **Personal Writing Profile** (learned from his 14 LinkedIn posts) and powered by the Google Gemini API (`gemini-2.5-flash`).

## Features
- **Post Writer**: Drafts posts in Sujal's voice with 1-tap Copy, Save to Calendar, and **Save Edit & Learn**.
- **Comment Generator**: Generates 1 sharp, non-generic comment on any post (with optional alternatives).
- **Reply Generator**: Crafts natural replies to comments on your posts.
- **Content Calendar**: Tracks `Draft` -> `Approved` -> `Scheduled` -> `Published` + **Suggest 5 Topics**.
- **Profile & Settings**: API key stored only in your browser's `localStorage` (never hardcoded), **Test Key** button, style training, and JSON export.

## How to Use on Mobile & PC
1. **Host it free in 30 seconds** (so you can open it on your phone anywhere):
   - Drag and drop the `linkedin-web-app` folder onto [Netlify Drop](https://app.netlify.com/drop) (or push to GitHub Pages / Vercel).
   - Open the URL on your phone -> tap **Add to Home Screen** to use it like a native app.
2. Open the **Profile** tab, paste your Gemini API key, and tap **Test Key** -> **Save Settings**.
