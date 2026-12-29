# Watch Buddy — Universal Fullscreen Language Extension (SPEC)

## 1. Overview & Tech Constraints
A lightweight, universal Manifest V3 browser extension for Opera  Chromium that acts as an AI-powered Russian study companion over fullscreen video (streaming dub sites, YouTube, VK, etc.).

- Stack Vanilla HTML, CSS, and JavaScript (ES modules where supported). No React, no TypeScript, no npmVite build step. Must load directly via `operaextensions` → Load Unpacked.
- UI Isolation All injected overlay UI MUST live inside a Shadow DOM so host page CSS cannot break styling and extension CSS cannot leak out.
- Iframe Support Content script runs with `all_frames true` to catch embedded third-party video players.

---

## 2. File Structure
```text
watch-buddy
├── manifest.json          # MV3 config, permissions, commands
├── background.js          # Service worker screenshots, Gemini API, Dictionary API
├── content.js             # Video control, subtitle sniffer, Shadow DOM drawer, token selection
├── drawer.css             # Warm Paper & Cinema Slate themes (loaded into Shadow DOM)
├── storage.js             # Helper wrapper for chrome.storage.local (settings, Show Bibles, episode sessions)
└── popup
    ├── popup.html         # Extension toolbar UI API key, model selector, theme, Show Bible manager
    ├── popup.css
    └── popup.js
```

---

## 3. Manifest V3 Config Requirements
- Permissions `storage`, `activeTab`, `tabs`
- Host Permissions `all_frames` via content_scripts (`matches [all_urls]`, `all_frames true`), plus API endpoints (`httpsgenerativelanguage.googleapis.com`, `httpsdictionary.yandex.net`).
- Trigger Hotkey Listen for `Alt + Space` directly inside `content.js` (`keydown` listener with `e.altKey && e.code === 'Space'`, `e.preventDefault()`) so it responds instantly inside fullscreen iframes without browser command lag. Also support `Escape` to close the drawer and resume playback.

---

## 4. Design System (Educational Minimalist)
Clean, calm Notion meets Kindle aesthetic with warm orange accents. Font stack `'Inter', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif`.

### Theme Tokens
 Token  Cinema Slate (Default — Fullscreen)  Warm Paper (Light Mode) 
 ---  ---  --- 
 `--bg-drawer`  `rgba(20, 20, 22, 0.88)` + `backdrop-filter blur(14px)`  `rgba(250, 248, 245, 0.94)` + `backdrop-filter blur(14px)` 
 `--bg-card`  `#1E1E22`  `#FFFFFF` 
 `--border`  `#2E2E34`  `#E8E4DC` 
 `--text-primary`  `#F5F5F4`  `#1C1917` 
 `--text-secondary`  `#A8A29E`  `#78716C` 
 `--accent`  `#F97316`  `#EA580C` 
 `--token-highlight-bg`  `rgba(249, 115, 22, 0.22)`  `#FFEDD5` 
 `--token-highlight-text`  `#FDBA74`  `#C2410C` 

### Layout & Typography
- Drawer Slides in from the right edge (`width 380px`, `max-width 90vw`, `height 100%`), soft left border, subtle shadow.
- Header Compact bar with active Show Bible badge (or General Russian), Theme toggle (SlatePaper), Wrap Episode button, and Reset Chat button.
- Current Line Card (Quick Check)
  - Timestamp divider (`── 1311 ──`)
  - Russian subtitle line at `20px–22px`, font-weight `500`, generous line-height (`1.5`).
  - Instant English translation directly below at `13.5px`, `--text-secondary`.
- Chat Area Scrollable thread showing prior pauses from the current episode above; auto-scrolls to the newest pause divider on open.
- Input Bar (Pinned Bottom) Displays removable orange `[Focus selected text]` chip above the text input when words are highlighted. Auto-focuses input when drawer opens.

---

## 5. Core Architecture & Mechanics

### A. Fullscreen Drawer Mounting
- On `Alt + Space`, locate the activeplaying `video` element in the frame.
- Toggle pauseplay and openclose the drawer.
- Mount the Shadow DOM host inside `document.fullscreenElement  document.body`.
- Listen to `fullscreenchange` if the user entersexits fullscreen while the drawer is open, re-parent the Shadow DOM host seamlessly.
- Edge Case If a site fullscreens the bare `video` element directly (browsers cannot render child DOM inside `video`), exit native fullscreen into a CSS fixed-position Theater Fullscreen wrapper or show a brief toast explaining the fallback.

### B. 3-Tier Universal Subtitle Capture (Spoiler-Locked)
- Tier 1 (Soft Subtitles) Monitor `track` elements (`textTracks` `cuechange`), intercept `.vtt``.srt` cues, and observe common DOM subtitle containers (YouTube `.ytp-caption-segment`, HTML5 player overlays). Store cues in a rolling array capped strictly at `video.currentTime` (never expose future cues). Keep the last 15 lines leading up to current time.
- Tier 2 (Hardsubs) If no subtitle text is detected, display No text track detected — screenshot will be sent to Gemini in the Quick Check card and rely on `captureVisibleTab()`.
- Tier 3 (Manual  Fallback) Allow the user to type or paste a line if needed.

### C. Zero-Cost Local Translation
- When the drawer opens with a captured Russian line, translate it immediately without calling Gemini.
- Primary Browser built-in on-device `Translator` API (`self.Translator.create({ sourceLanguage 'ru', targetLanguage 'en' })`) if supported.
- Fallback Lightweight free translation fetch via `background.js` (or skip gracefully with a subtle `Local translator unavailable` note).

### D. Token-Snapping Word & Phrase Selection
- Disable native text selection (`user-select none`) on the Russian subtitle line.
- Split the line into word tokens wrapped in `span class=wb-token data-idx=N` (preserving punctuation outside or attached cleanly).
- Single Click (`mousedown` + `mouseup` on same token)
  1. Highlight the token in orange.
  2. Set `[Focus word]` chip in the chat input.
  3. Trigger `background.js` to fetch a Google-style dictionary card (Yandex Dictionary API `ru-en`, returning nominativeinfinitive base form, part of speech, and short definitions) and render it directly under the subtitle line.
- Click & Drag Across Multiple Tokens (`mousedown` on A → `mouseenter` B..C → `mouseup`)
  1. Highlight all tokens from `min(A, C)` to `max(A, C)` cleanly (no half-word clipping).
  2. Skip the single-word dictionary card.
  3. Set `[Focus selected phrase]` chip in the chat input and focus the input box.
- Click empty space Clear highlight, close dictionary card, reset focus chip to the full line.

### E. Session Memory & Screenshot Stripping
- Per-Episode Session Keyed by normalized tab URL in `chrome.storage.local` (or in-memory per tab). Every `Alt + Space` pause appends to the same episode conversation so Gemini remembers earlier questions from the same episode.
- Screenshot Stripping (Critical for Cost) On each user message, `background.js` calls `chrome.tabs.captureVisibleTab(null, { format 'jpeg', quality 75 })` and sends it with the current turn. Immediately after receiving Gemini's reply, strip the base64 image data from that turn in the stored history, keeping only the text (`[Timestamp] Subtitle  Focus  User Q  Assistant A`).
- Show Bibles Stored as named Markdown entries in `chrome.storage.local` (e.g., `Youjo Senki`). Each Show Bible includes PremiseFactionsGlossary, Current Plot State, and a Friction Log (recent grammaridioms asked).
- Wrap Episode Clicking Wrap Episode sends the episode's Q&A log + rolling transcript summary to Gemini and updates the active Show Bible's plot state and Friction Log automatically for the next episode.

---

## 6. Gemini API & System Prompt
- Default Model `gemini-3.5-flash-lite` (user-configurable in popup, e.g., `gemini-3.8-flash`).
- System Instruction Template
```text
You are a fast, spoiler-free Russian watch buddy sitting next to the user while they watch a video in fullscreen.

RULES
1. BREVITY (5-Second Rule) Keep default answers to 2–4 short lines (~40–70 words max) so the user can read at a glance and resume watching. Only go longer if they explicitly ask for more detail.
2. STRUCTURE Give the direct natural meaning or answer in line 1, followed by 1–2 concise bullets on the grammar quirk, register, or scene context that actually matters. Skip formal textbook lectures; use plain, real-world explanations and analogies.
3. STRICTLY SPOILER-FREE Never mention plot events, character fates, or twists beyond the current scene and transcript provided.
4. PARTIAL PHRASE AUTO-EXPAND You will receive both `full_line` and an optional `focused_span`. If `focused_span` is only part of a larger idiom, fixed expression, or verb+preposition frame in `full_line`, briefly state what the highlighted piece means literally, then flag the full chunk and its combined meaning.
5. CONTINUITY Reference earlier questions from this episode or the Show Bible's Friction Log briefly when a pattern repeats.

ACTIVE SHOW BIBLE
{{SHOW_BIBLE_OR_GENERAL_MODE}}
```

---

## 7. Phased Build Plan
Build strictly one phase at a time. Verify each phase works in Opera before starting the next.

- Phase 1 — Shell & Fullscreen Drawer UI `manifest.json`, `content.js`, `drawer.css`, `popup` skeleton. `Alt + Space` pauses `video` (including inside iframes) and toggles the Shadow DOM drawer inside `document.fullscreenElement` with Warm Paper & Cinema Slate themes and mock subtitle data.
- Phase 2 — Universal Subtitle Buffer & Local Translation 3-tier subtitle capture (YouTube DOM + HTML5 `track` + generic overlay observer), spoiler-locked 15-line rolling buffer, and zero-cost local `Translator` API integration.
- Phase 3 — Token-Snapping Selection & Dictionary Card Click-and-drag whole-word highlighting, `[Focus ...]` chip, and Yandex Dictionary API popup via `background.js` (with clean fallback if no Yandex key is set).
- Phase 4 — Gemini API Brain, Screenshots & Show Bibles `captureVisibleTab()` integration, per-episode continuous chat with post-turn screenshot stripping, API key + model picker + Show Bible editor in `popup.html`, and the Wrap Episode auto-updater.
