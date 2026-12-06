# Lamp (lamp119.app) — Antigravity Project Instructions

> *"Your word is a lamp to my feet and a light to my path."* — Psalm 119:105

## Project Overview
- **Product Name:** Lamp (`lamp119.app` / `www.lamp119.app`)
- **Purpose:** 100% free (\$0/month), non-commercial, self-hosted Bible study, original-language (Hebrew & Greek) word study, and sermon-notes PWA.
- **Stack:** Next.js 15 App Router built with `vinext` (`vite build`) and deployed to **Cloudflare Workers + Cloudflare KV** using `cf` CLI (`cloudflare.config.ts`).
- **GitHub Repository:** `https://github.com/nickwengle-pa/lamp-bible` (branch `main`)
- **Cloudflare Account ID:** `d78c7bb112c3acb8e8567031af9e9ab8`
- **Cloudflare Worker Name:** `lamp-bible`
- **Cloudflare KV Namespace:** binding `VESSEL_NOTES` → ID `32984e81f3184120950bb08043a327c9`
- **Live Domains:** `https://lamp119.app`, `https://www.lamp119.app`
- **Google Cloud OAuth Project:** `pl-donations` (`pl-donations-351d6`), OAuth client `LAMP` (`10708041535-v3l1aj3d0d78mg64d1892jogid7gu34p.apps.googleusercontent.com`)

## Hard Constraints (Always Enforce)
1. **\$0/Month Free Tier:** Keep all infrastructure, Bible APIs, and AI usage on free tiers. Never introduce paid subscriptions or commercial tracking.
2. **Never Commit Secrets:** `.env.local` is gitignored and holds the 6 production Worker secrets (`GEMINI_API_KEY`, `ESV_API_KEY`, `API_BIBLE_KEY`, `SESSION_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`). Never commit `.env.local` or print secret values in responses.
3. **Always Preserve Worker Secrets on Deploy:** Always deploy using:
   ```powershell
   npm run build
   cf deploy --prebuilt --secrets-file .env.local
   ```
   Never run `cf deploy` without `--secrets-file .env.local`, or Cloudflare Worker secrets will be dropped.
4. **Preserve All Existing User KV Data:** Never break, wipe, or migrate destructively across KV keys (`lamp_user_rec_*`, `lamp_u_*_note_*`, `lamp_u_*_hl_*`, `lamp_theology_custom_v1`).
5. **Strict Owner-Only Isolation:** Regular members (`role !== "admin"`) must never see or modify API keys, Registered Members management, invite codes, or custom Church Statement of Faith / Theology instructions (enforce on both server routes and UI).
6. **Theological Guardrails (`src/lib/theology.ts`):**
   - Primary tradition: **Assemblies of God / Classical Pentecostal** + **Wesleyan-Arminian** (explicitly non-Calvinist: conditional election, universal atonement, resistible grace, genuine human responsibility) + **Historical-Grammatical Hermeneutics**.
   - Teach clearly from this primary stance while charitably noting other faithful evangelical views on secondary non-essential issues.
   - All AI routes must use `buildEffectiveTheologySystemInstruction()` so Owner Statement of Faith rules apply everywhere.
   - Verify any theology prompt changes with `npm run test:theology` (25-question suite).
7. **Security & Auth Gates:** Every `/api/ai/*`, `/api/notes*`, and `/api/highlights*` route must enforce `getSessionUser(request)` upfront and return `401` when unauthenticated.

## Architecture & Key Files
- `cloudflare.config.ts` — Cloudflare Workers config, KV binding, and `domains: ["lamp119.app", "www.lamp119.app"]`
- `src/lib/auth.ts` — PBKDF2-SHA256 auth, HMAC-SHA256 `HttpOnly` session cookies, Google OAuth user provisioning, member listing/removal
- `src/lib/storage.ts` — Per-record KV storage for notes & highlights, serialized write queues, default gold highlight seeding on `Psalms:119:105`
- `src/lib/theology.ts` — Theological charter + Owner-only KV-backed Church Statement of Faith
- `src/lib/lexicon-grounding.ts` — Fetches real BSB interlinear & Strong's/BDB/Thayer's lexicon data prior to Gemini calls
- `src/lib/verse-of-the-day.ts` — Curated daily rotating Verse of the Day (48 verses)
- `src/components/VesselApp.tsx` — Main app shell, auth bootstrap, mobile bottom nav & `☰` menu, persistent recorder banner
- `src/components/LibraryView.tsx` — Home greeting, Asymmetric Lantern Glow Bento launchpad (with daily Verse of the Day hero), collapsible Study Library & Series drawer with 7 category filters
- `src/components/BibleReaderView.tsx` — 9-translation Bible reader, inline highlights/margin notes, 4-tab Verse Study drawer with mobile swipe-down/up sheet & floating bottom tab
- `src/components/WordStudyView.tsx` — Original-language word cards, native Greek/Hebrew audio pronunciation (`/api/pronounce`), Strong's lexicon search, Guided Study Builder
- `src/components/SermonRecorderView.tsx` — Live 60+ min sermon recorder with Wake Lock, captions, and Gemini Files API summarization
- `src/components/sermon/` — Recorder parts: `PreRecordSheet` (Before You Record checklist; Do Not Disturb/Silent are reminders only, optional iPhone Shortcuts "Lamp Quiet On/Off"), `RecordingBubble` (draggable Pause/Save/Finalize), `DimScreen` (black battery-saver screen), `SermonNotesEditor` (formatted notes saved as `personalNotesHtml`), `Waveform`, `record-prefs.ts` (per-device choices in `lamp_record_prefs_v1`). The recorder's watchdog (`healRecording`) restarts captions/audio after the phone borrows the mic. Transcript prompt lives in `src/lib/sermon-transcript.ts`
- `src/components/AuthScreen.tsx` — Email/password (full password-manager autofill metadata) + Google OAuth 2.0 sign-in + `/privacy` link
- `src/components/SettingsModal.tsx` — User profile, Beginner's Guide trigger, and Owner-only API keys, AI Model for Everyone (stored in KV `lamp_app_ai_model_v1` via `src/lib/app-settings.ts`, set through `PUT /api/ai/models`; falls back to `GEMINI_MODEL`), Invite Code, Registered Members directory, and AI Theology / Statement of Faith editor
- `src/components/OnboardingGuideModal.tsx` — 7-screen interactive first-login walkthrough with a spoken narrator: recorded Kokoro voice in `public/guide/audio/` (rebuild with `scripts/build-guide-audio.py`), browser speech as fallback, on/off remembered per device
- `src/components/InstallAppSheet.tsx` + `src/lib/install-prompt.ts` — One-time "Add to Home Screen" sheet on phones after the first-login guide (real Install button via `beforeinstallprompt` on Android, Share > Add to Home Screen steps on iPhone/iPad); remembered per device in `lamp_install_prompt_v1`, reopenable from Settings
- `src/components/LaunchSplash.tsx` — Branded launch screen; iOS startup images in `public/splash/` are screenshots of it (rebuild with `node scripts/build-splash-images.mjs` while `npm run dev` runs)
- `src/app/privacy/page.tsx` — Public Privacy Policy page (`https://lamp119.app/privacy`)
- `src/components/VerseSearchModal.tsx` + `src/lib/verse-search.ts` — Offline "find a verse" search (header magnifier, `/` or Ctrl+K): fuzzy phrase search over public-domain BSB + KJV text in `public/search/*.json`, rebuilt with `node scripts/build-search-data.mjs`
- `scripts/theology-eval.mjs` — Automated 25-question theological evaluation harness (`npm run test:theology`)

## Standard Verification & Release Workflow
1. Run `npm run typecheck` (must pass with `0` errors).
2. Run `npm run build` (`vite build` for Cloudflare Workers).
3. Commit cleanly to `main` (never stage `.env.local`).
4. Deploy live: `cf deploy --prebuilt --secrets-file .env.local` and verify all 6 hidden secrets + `lamp119.app` / `www.lamp119.app` custom domains are attached.
5. Push to GitHub: `git push origin main`.

<!-- ASTRYX:START -->
Astryx v0.7.17 · 174 components
CLI: run every command as `npx astryx <cmd>` (shown below as `astryx ...`).

SETUP (once, in app entry e.g. main.tsx) — without these, components render unstyled:
  import "@astryxdesign/core/reset.css";
  import "@astryxdesign/core/astryx.css";

WORKFLOW — start every page from a template, never from scratch:
1. `astryx build "<idea>"` — names the template to scaffold from and the parts it lacks.
2. `astryx template <name> <path>` — scaffold it; keep its frame, gap and padding; replace the content.
3. `astryx component <Name>` to read props before using one; `astryx template <Block>` prints a block example to read for a part it lacks. Astryx names differ from other libraries: buttons, badges, tokens and tabs take their text in `label` (Text, Heading and Link take children), booleans start with `is` or `has` (`isOpen`, `isDisabled`), and every input takes `value` and `onChange`.
Changing an existing page? Keep it: skip step 2 and add components inside its sections; read a block example when it helps.
Before you deliver a build, run `astryx doctor --built <dir>`; don't deliver it if it fails.

RULES:
- No <div> — components handle all layout and spacing.
- Read `astryx docs layout` before changing a template's frame.
- Dense data = rows (Table, List/Item), not Card-wrapped lists. Badge = counts only.
- Style with component props first, then Tailwind utilities backed by tokens. No raw hex/px.
- THEMES: palettes and custom colors go through the theme, never :root overrides; so does a denser or roomier app (`editor set <name> spacing tight`), never gap and padding changes page by page. A change to one kind of part (the sidebar, its selected item, the gaps in a form) is a theme change too, not props on one page: `editor how "<ask>"` names the `set … --on <part>` line. No app yet: `astryx experimental theme preview app <dir>` makes a starter app that shows the theme. To make or change a theme (colors, fonts, corners, spacing, a look from a picture), prefer the experimental theme editor over hand-written theme files: `astryx experimental theme editor new <name> --like neutral`, then `editor set <name> <thing> <value>` or `editor how "<what you want>"`; wire it with `astryx theme add <name>`; after each change look at it with `astryx experimental theme editor show <name> --png` (takes pictures of real components) and open the PNGs it writes; a theme change is not done until you have looked at the pictures. In code, extend an imported theme to customize it; `theme eject <slug>` only forks source. See `astryx docs theme`.
- SELF-CHECK: re-read the file; replace any style={{…}}, raw <div>/<span>, imported .css/@apply, or hardcoded/arbitrary value (bg-[#fff], p-[13px]) with the component or a token-backed utility.

`astryx help` lists every command. Key ones beyond the workflow:
  search "<query>"   find any component / hook / doc / template
  discover <words>   integrations you could add
  docs <topic>       getting-started, principles, tokens, theme … (`astryx docs` lists all)
  docs cli           commands and API reference
  docs authoring     build an integration package, and every field it holds
  upgrade --from <old version> --apply   run after a dependency bump
To remove this block, run `astryx init --remove-agents`, which removes it from the agent files at the project root and in the folder you run it in; from any other file it leaves, delete everything from ASTRYX:START to ASTRYX:END.
<!-- ASTRYX:END -->
