# Watch Buddy

A lightweight, vanilla HTML/CSS/JS **Manifest V3** browser extension for learning Russian while watching videos in Chromium / Opera — in both windowed and fullscreen modes. Zero build step, Shadow DOM isolated.

It captures subtitles as you watch, keeps them strictly spoiler-locked, lets you click words or ask Gemini about whole lines with rolling Show Bible context, and syncs bookmarked cards straight to AnkiConnect with native Russian TTS.

---

## Key Features

- **3-tier spoiler-locked subtitle capture** — Intercepts YouTube `timedtext`, `.vtt` / `.srt`, HTML5 `<track>`, and live DOM overlays, with **DOM-first `±5s` sync** and a strict no-future `-0.5s` reaction buffer so lines never jump ahead before appearing on screen.
- **1-click & keyboard line stepping** — Step through loaded track lines with `‹` / `›` or smart `←` / `→` keybinds, plus an optional **debounced timeline-sync toggle** (chain-link icon / **Settings → General**) that seeks the video to each line's start while staying paused.
- **Token-snapping word & phrase selection** — Click any word for an instant **English Wiktionary** card (base lemma, stress marks, POS, definitions) and zero-cost local translation, or drag across words to focus a phrase for Gemini Q&A.
- **Bookmarks & AI breakdown auto-attach** — Bookmark words, phrases, or full subtitle lines. Watch Buddy AI replies auto-attach (and reverse-enrich) for both focused terms and whole-line questions, with calendar date dividers, context filtering, and a Recycle Bin.
- **Show Bible & Wrap Episode** — Maintain spoiler-free Markdown notes per show (premise, cast, episode log, dub glossary). Click **Wrap Episode** at the credits via an inline confirmation popover with **full-track subtitle fingerprinting** (handles single-page players that swap episodes without changing URL), clean **Wrap Again** redo, and **Undo Last Wrap**.
- **1-click AnkiConnect sync** — Auto-creates and upgrades a `WatchBuddy` note type with stress-stripped Russian TTS (`tts ru_RU:`), optional context subdecks, cross-deck duplicate checks, and single or batch sync/delete.
- **Two polished themes & mouse pull-tab** — Switch between **Cinema Slate** (dark) and **Warm Alabaster** (light), with an optional draggable right-edge pull-tab and seamless fullscreen mounting (plus a Theater Fullscreen fallback for bare `<video>` elements).

---

## Quick Setup

1. **Load the extension**
   - Clone or download this repository.
   - Open `chrome://extensions` (or `opera://extensions`) in your Chromium browser.
   - Enable **Developer mode**, click **Load unpacked**, and select the repo root folder (no `npm install` or build step required).
2. **Add your Gemini API key**
   - Open any video, press `Ctrl + Shift + A` (or `Ctrl + Space`), click **`⚙` → AI**, paste your Gemini API key, and click **Save**.
   - Choose a model preset (`gemini-3.5-flash-lite` default, `gemini-3.8-flash`, or a custom model ID).
3. **(Optional) Set up AnkiConnect**
   - Install the **AnkiConnect** add-on in Anki using code **`2055492159`**.
   - Keep Anki running locally at `http://127.0.0.1:8765`.
   - Open **Settings → Anki** (or the toolbar popup), click **Test / Refresh**, pick your parent deck, optional subdeck, note type, and TTS / front-sentence toggles.
   - *CORS note:* Requests are made from the MV3 service worker using `host_permissions` for `http://127.0.0.1:8765/*`. If your browser or setup returns a CORS error, add `"chrome-extension://<your-extension-id>"` (or `"*"`) to `webCorsOriginList` in AnkiConnect's add-on configuration and restart Anki.

---

## Controls & Workflow

| Control | Action |
| --- | --- |
| `Ctrl + Shift + A` | Toggle drawer & pause/resume (works reliably in windowed mode and fullscreen) |
| `Ctrl + Space` | Toggle drawer & pause/resume (ideal in fullscreen players) |
| Right-edge pull-tab | Mouse toggle when drawer is closed (drag vertically to reposition; toggle in **Settings → General**) |
| `←` / `→` or `‹` / `›` | Step previous / next subtitle line (active on the main view when not typing text) |
| Chain-link icon (`🔗`) | Toggle **Seek video timeline when stepping lines** (250ms debounced; mirrored in **Settings → General**) |
| Click word / drag phrase | Look up word in Wiktionary / set `[Focus: ...]` chip for Gemini |
| Ask with no Focus chip | Whole-line question — reply auto-attaches to the full-line bookmark |
| `Esc` | Layered dismiss: closes open dropdowns, popovers, Settings/Notebook/Bookmarks, or edit box first; then closes drawer and resumes playback if Watch Buddy paused it |

**Typical episode flow:**
1. Open a video and (optionally) create/select a **Saved Context (Show Bible)** in **Settings → General** (or via the top-left bear pill).
2. Pause anytime to inspect the line, look up words, ask quick spoiler-free questions, or bookmark terms.
3. Click **Wrap Episode** in the header when you reach the credits to fold the episode's plot, cast, and dub terms into your Show Bible (or wrap early with **Wrap Full** to backfill an already-watched episode).
4. Open **Bookmarks** (or the extension popup) to review saved cards and click **Sync** to send them to Anki.

---

## Forking for Another Language (e.g., Japanese)

Watch Buddy is currently tuned for **Russian → English**, and adapting it to another target language only requires updating a few focused spots:

- **Word tokenization & text normalization**
  - [`content.js`](content.js): `TOKEN_REGEX` and `renderTokenizedLine()` split words by Unicode letter/number boundaries. For non-spaced scripts like Japanese or Chinese, replace regex tokenization with `new Intl.Segmenter('ja', { granularity: 'word' })`.
  - [`content.js`](content.js) & [`popup/popup.js`](popup/popup.js): update `lang = 'ru'` attributes and the manual input placeholder.
  - [`storage.js`](storage.js): adjust `stripStressMarks()` and `.replace(/ё/g, 'е')` rules in `normalizeWordMatchKey()`, `normalizeSentenceMatchKey()`, and `computeSubtitleFingerprint()` if not needed for your language.
- **Local translation**
  - [`content.js`](content.js): `sourceLanguage: 'ru'` in `getOnDeviceTranslator()` and `source: 'ru'` in `sendBackgroundTranslate()`.
  - [`background.js`](background.js): default `source = 'ru'` in `fetchFallbackTranslation()`.
- **Dictionary lookup**
  - [`background.js`](background.js): `fetchWiktionaryRu()` and `lookupWiktionaryDictionary()` read the `ru` section from `https://en.wiktionary.org/api/rest_v1/page/definition/...`. Change the language key (e.g. `ja`) or swap in a dedicated dictionary API (e.g. Jisho/JMdict) and update `host_permissions` in [`manifest.json`](manifest.json).
- **Subtitle track language preference**
  - [`content.js`](content.js): `ingestRawSubtitleTrack()` keeps `lang.startsWith('ru')` tracks when multiple YouTube `timedtext` responses arrive.
- **Gemini system prompts & default context label**
  - [`background.js`](background.js): `SYSTEM_INSTRUCTION_TEMPLATE`, `buildSystemInstruction()`, and `handleGeminiWrapEpisode()`.
  - [`content.js`](content.js), [`storage.js`](storage.js), [`popup/popup.html`](popup/popup.html), [`popup/popup.js`](popup/popup.js): `'General Russian'` default label and [`manifest.json`](manifest.json) description.
- **Anki TTS locale**
  - [`background.js`](background.js): `buildAnkiCardTemplates()` embeds `{{tts ru_RU:TtsText}}` / `{{tts ru_RU:Target}}` — change `ru_RU` to your target locale (e.g. `ja_JP`, `ko_KR`, `es_ES`).

---

## License

MIT License — see [LICENSE](LICENSE).
