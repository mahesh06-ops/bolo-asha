# Bolo Asha

**A voice-first antenatal home-visit note prototype for ASHA workers.** Speak or type in the language a mother uses, review the translation and extracted notes, then save the visit to a simple local register and download it as Excel.

## Start it

Requirements: Docker Desktop **or** Node.js 22 or newer.

### Docker (one command)

```sh
docker compose up --build
```

Open [http://localhost:4173](http://localhost:4173). The first build needs an internet connection to fetch the Node container. Patient and visit records persist in the `bolo_data` Docker volume.

### Run with Node

```sh
npm start
```

Open the URL printed in the terminal. If port 4173 is already in use, the local server tries the next port. The server uses Node's built-in SQLite support and does not need `npm install`.

## Translation setup (optional)

Without a key, the main screen, microphone where supported, manual English notes, local SQLite saving and Excel export work. Translation reports **AI key not set** and never fabricates a live result.

To enable Gemini translation, create an API key in [Google AI Studio](https://aistudio.google.com/apikey), copy `.env.example` to `.env`, replace `your-gemini-api-key` with your key on the `AI_API_KEY=` line, then restart the app. The example placeholder is treated as unset, so the app still starts without a key:

```dotenv
AI_API_KEY=your-gemini-key
AI_MODEL=gemini-3.5-flash-lite
AI_API_URL=https://generativelanguage.googleapis.com/v1beta/openai/chat/completions
```

The server also recognizes `GEMINI_API_KEY` and legacy `OPENAI_API_KEY` names. Keep `.env` in the same folder as `server.js`. Restart `npm start` after changing it; refreshing only the browser page does not reload server settings.

In Docker, Compose reads `.env` for variable substitution. Recreate the service after editing it:

```sh
docker compose up --build -d
```

Translation is an explicit action. The ASHA worker must check the patient-consent box before the original transcript is sent to the configured AI API. With a key configured, also enable **Translate live while speaking** to translate after short pauses; otherwise use the manual translate button. The key stays on the server and is not sent to the browser. Google AI Studio's free tier may use prompts to improve Google products, so use fictional demo data only. If the service is unavailable, keep the transcript and fill the short form manually. Review every generated detail before saving. This is a record-taking aid, not a diagnostic tool.

## Three-minute demo path

1. Open **New visit**, select Kannada, and show that name and age may stay blank.
2. Click **Load sample** and point out that this fictional translation is clearly marked simulated.
3. Show the local draft status and the short antenatal fields: date, pregnancy duration, LMP/EDD, ANC, MCP, IFA, Td, concerns and follow-up.
4. Either show a configured AI translation after consent, or explain that it displays **AI key not set** and use the prepared sample. Never imply that the sample was generated live.
5. Save the visit, open **Visit history**, then download the Excel workbook. Show the three tabs.
6. Mention that microphone recognition depends on browser support and that text entry is the fallback.

## Hackathon checklist

- [x] App starts without a secret key.
- [x] `docker-compose.yml` maps port 4173 to the application.
- [x] `.env.example` documents optional settings.
- [x] Locally persisted patient profiles, visit dates, drafts and visit history.
- [x] Downloadable `.xlsx` workbook with three focused registers.
- [x] Voice capture where the browser provides Web Speech Recognition; typed fallback.
- [x] Consent-gated optional translation and short field extraction.
- [ ] Public GitHub URL: publish this folder to a public repository before submission.
- [ ] Public or unlisted demo video (3 minutes or less): record and upload using `DEMO_SCRIPT.md`.
- [x] Pitch deck PDF: `output/pdf/pitch-deck.pdf`.

## Scope and constraints

- Prototype language choices: Kannada, Hindi, Telugu, Tamil, Malayalam, Marathi, Bengali and English.
- Browser speech recognition is not uniform. Chrome/Edge support varies by locale and may use a browser provider; check its current terms before recording real patient conversations. For a live field pilot, use an approved speech service and district/state data-protection process.
- The database is local to the computer or Docker volume. It is not encrypted or multi-user, and the prototype has no authentication, role control, backup workflow, or production privacy review. Do not use identifiable patient records in the hackathon demo.
- No automatic medical advice or diagnosis is produced. Blank means “not recorded”; it does not mean “no”.

## Project files

- `server.js` — local HTTP API, SQLite persistence, optional AI call and Excel workbook generation.
- `index.html`, `style.css`, `app.js` — the accessible, responsive prototype.
- `Dockerfile`, `docker-compose.yml` — one-command container start.
- `output/pdf/pitch-deck.pdf`, `DEMO_SCRIPT.md` — submission support material.
