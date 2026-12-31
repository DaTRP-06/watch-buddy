# Watch Buddy — Universal Fullscreen Language Extension (SPEC)

## 1. Overview & Tech Constraints
A lightweight, universal Manifest V3 browser extension for Opera / Chromium that acts as an AI-powered Russian study companion over video (streaming dub sites, YouTube, VK, etc.) in both windowed and fullscreen modes.

- **Stack**: Vanilla HTML, CSS, and JavaScript (no React, no TypeScript, no npm/Vite build step). Loads directly via `opera://extensions` → Load Unpacked.
- **UI Isolation**: All injected overlay UI MUST live inside a Shadow DOM (`#watch-buddy-host`) so host page CSS cannot break styling and extension CSS cannot leak out. All drawer measurements use `px` (never `rem`, to stay immune to YouTube's `html { font-size: 10px }`).
- **Iframe Support**: Content scripts run with `all_frames: true` and `match_about_blank: true` to catch embedded third-party video players, with `postMessage` toggle forwarding from parent frames into child iframes.

---

## 2. File Structure
```text
watch-buddy/
├── manifest.json          # MV3 config, permissions, content scripts (MAIN + isolated)
├── subtitle_hook.js       # MAIN-world hook (document_start) capturing timedtext / .vtt / .srt
├── background.js          # Service worker: screenshots, Gemini API, Wiktionary lookup, fallback translation
├── storage.js             # Shared WatchBuddyStorage wrapper for chrome.storage.local (settings, sessions, savedItems vault)
├── content.js             # Video control, 3-tier subtitle buffer, Shadow DOM drawer, bookmarks & Vault view, Settings sheet
├── drawer.css             # Cinema Slate & Warm Alabaster themes + floating card & Vault layout (loaded into Shadow DOM)
└── popup/
    ├── popup.html         # Extension toolbar UI: Settings & Saved Vault tabs, theme, API key, model, Saved Context manager
    ├── popup.css
    └── popup.js
```

---

## 3. Manifest V3 Config Requirements
- **Permissions**: `storage`, `activeTab`, `tabs`
- **Host Permissions**:
  - `https://generativelanguage.googleapis.com/*` (Gemini API)
  - `https://en.wiktionary.org/*` (Primary free Russian dictionary lookup)
  - `https://translate.googleapis.com/*` (Zero-cost fallback translation & dictionary fallback)
  - `http://127.0.0.1:8765/*` (Local AnkiConnect sync)
- **Content Scripts**:
  - `subtitle_hook.js` (`world: "MAIN"`, `run_at: "document_start"`, `all_frames: true`, `match_about_blank: true`)
  - `storage.js`, `content.js` (isolated world, `run_at: "document_idle"`, `all_frames: true`, `match_about_blank: true`)
- **Web Accessible Resources**: `drawer.css` (`matches: ["<all_urls>"]`)
- **Trigger Hotkeys**: Listen for **`Ctrl + Space`** (`e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey && e.code === 'Space'`) and **`Ctrl + Shift + A`** (`e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && e.code === 'KeyA'`) directly inside `content.js` (capture-phase `keydown`/`keyup`, `!e.repeat`, `e.preventDefault()`) — `Ctrl + Space` is ideal in fullscreen, while `Ctrl + Shift + A` always works in windowed mode (e.g., Opera binds `Ctrl + Space` to tab search outside fullscreen) and avoids Windows PowerToys Run (`Alt + Space`) while working identically on English and Russian keyboard layouts. Also support `Escape` (layered dismiss: closes open dropdowns/confirmations, Settings/Notebook/Vault overlays, or manual edit box first, then closes drawer and resumes playback).

---

## 4. Design System (Educational Minimalist)
Clean, calm Notion-meets-Kindle aesthetic with warm orange accents. Font stack: `'Inter', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif`.

### Theme Tokens
| Token | Cinema Slate (Default) | Warm Alabaster (Light Mode) |
| --- | --- | --- |
| `--bg-drawer` | `rgba(20, 20, 22, 0.88)` + `backdrop-filter: blur(14px)` | `rgba(245, 242, 235, 0.82)` + `backdrop-filter: blur(14px)` |
| `--bg-chrome` | `#1F1F24` (opaque header/footer) | `#EBE6DC` (opaque header/footer) |
| `--bg-card` | `#1E1E22` | `#FFFFFF` |
| `--border` | `#2E2E34` | `#DCD5C9` |
| `--text-primary` | `#F5F5F4` | `#1C1917` |
| `--text-secondary` | `#A8A29E` | `#78716C` |
| `--accent` | `#F97316` | `#EA580C` |
| `--token-highlight-bg` | `rgba(249, 115, 22, 0.22)` | `#FFEDD5` |
| `--token-highlight-text` | `#FDBA74` | `#C2410C` |

### Layout & Typography
- **Drawer (Floating Card in Both Windowed & Fullscreen Modes)**: Slides in from the right edge as a rounded floating card (`top: clamp(12px, 6vh, 52px); right: 14px; bottom: 54px; width: 380px; max-width: calc(100vw - 28px); border-radius: 14px; border: 1px solid var(--border);`) with soft elevation shadow so the video player's timeline and corner controls remain clickable in both fullscreen and windowed modes.
- **Header (Pinned Top)**: Compact bar with minimal orange dot when `General Russian` is active (or full orange pill + title when a **Saved Context** is selected), and icon buttons on the right: **Bookmarks**, **Settings (`⚙`)**, **Wrap Episode**, **Reset Chat**, and **Close (`×`)**.
- **Pull-Down Settings Sheet**: Clicking `⚙` pulls down a compact overlay sheet (`max-height: 82%`, rounded bottom corners) right beneath the pinned header over a dimmed backdrop — containing **Theme** (`Cinema Slate` / `Warm Alabaster`), **Gemini API Key** (save confirmation auto-hides after ~2.8s), **Model** selector (with custom model input), and **Saved Context** dropdown + `?` help tooltip + Add/Edit/Delete Markdown editor. Mirrored in the toolbar popup (`popup/popup.html`) and synced via `chrome.storage.local`.
- **Current Line Card (Quick Check)**:
  - Timestamp divider (`── 13:11 ──`)
  - Russian subtitle line at `21px`, font-weight `500`, generous line-height (`1.5`).
  - Instant English translation directly below at `13.5px`, `--text-secondary`.
  - Optional dictionary card directly below translation when a single word is clicked.
  - Metadata row showing capture source & count (`Full track · X/Y`, `Track · X/Y` when a track is loaded, or `Overlay · N/15`, `Manual · N/15`, `No track · 0/15`), inline **`‹` / `›`** line-step buttons beside the track counter (disabled at the first/last cue), plus **Recent** collapsible buffer panel and **Edit** inline manual input.
- **Chat Area**: Scrollable thread showing prior pauses from the current episode; auto-scrolls to the newest message on send/open. Safely renders bold, italics, inline code, and bullet lists.
- **Input Bar (Pinned Bottom)**: Displays removable orange `[Focus: <selected text>]` chip above the auto-growing textarea when words are highlighted. Pressing `Enter` with an empty input while a word/phrase is focused defaults the prompt to `"Explain the focused phrase in this sentence."`. Auto-focuses input when drawer opens.

---

## 5. Core Architecture & Mechanics

### A. Fullscreen Drawer Mounting
- On `Ctrl + Space` or `Ctrl + Shift + A` (or clicking the optional right-edge pull-tab), locate the active/playing `<video>` element in the frame (or forward via `postMessage` to child `<iframe>`s if the parent frame has no video).
- Toggle pause/play (only resumes on close if Watch Buddy paused it) and open/close the drawer.
- Mount the Shadow DOM host inside `document.fullscreenElement || document.body`.
- Listen to `fullscreenchange` / `webkitfullscreenchange`: if the user enters/exits fullscreen while the drawer is open, re-parent the Shadow DOM host seamlessly (preserving scroll position and focus).
- **Edge Case**: If a site fullscreens the bare `<video>` element directly (browsers cannot render child DOM inside `<video>`), exit native fullscreen into a CSS fixed-position Theater Fullscreen wrapper with a brief toast explaining the fallback, and restore original inline styles on close.

### B. 3-Tier Universal Subtitle Capture (Spoiler-Locked)
- **Tier 1 — Primary (Full-Track Slicing)**:
  - `subtitle_hook.js` (MAIN world, `document_start`) non-invasively wraps `fetch` and `XMLHttpRequest` to capture YouTube `/api/timedtext` (JSON3 & XML/`srv3`), `.vtt`, and `.srt` files (merging small non-overlapping HLS `.vtt` chunks).
  - Also extracts populated `video.textTracks[].cues` when exposed by HTML5 players.
  - On drawer open, uses DOM-first sync against the loaded track (normalizes whitespace/punctuation and matches any visible on-screen subtitle within `±5s` of `video.currentTime`), locking directly onto that cue's index. When falling back to timestamp matching, applies a `-0.5s` reaction buffer (`effectiveTime = Math.max(0, video.currentTime - 0.5)`) with strict no-future selection (preferring active cues, or the most recently finished cue during silent gaps) and slices up to 15 preceding lines with zero forward lookahead.
- **Tier 1 — Fallback (Scrub-Safe Live DOM Observer)**:
  - Observes `.ytp-caption-segment`, `textTracks` `activeCues` (`cuechange`), and common DOM overlay selectors when no full track is available.
  - Merges progressive caption expansions in place (prevents flooding the 15-line buffer).
  - Clears the stale DOM buffer whenever `video.currentTime` jumps forward or backward by `> 20` seconds (small rewinds `≤ 20s` prune future cues).
- **Tier 2 (Hardsubs)**: If no subtitle text is detected, display `No text track detected — screenshot will be sent to Gemini` in the Quick Check card and rely on `captureVisibleTab()`.
- **Tier 3 (Manual / Fallback)**: Inline **Edit** input lets the user type or paste a Russian line and immediately translates/buffers it.
- Resets subtitle buffers, full tracks, and translation caches on SPA navigation (`yt-navigate-finish`, `popstate`, or URL change).

### C. Zero-Cost Local Translation
- When the drawer opens with a captured Russian line, translate it immediately without calling Gemini (cached in memory per line).
- **Primary**: Browser built-in on-device `Translator` API (`self.Translator.create({ sourceLanguage: 'ru', targetLanguage: 'en' })`) if supported.
- **Fallback**: Lightweight free translation fetch via `background.js` (`translate.googleapis.com`), or graceful `Local translator unavailable` note.

### D. Token-Snapping Word & Phrase Selection & Wiktionary Card
- Disable native text selection (`user-select: none`) on the Russian subtitle line.
- Split the line into Unicode word tokens wrapped in `<span class="wb-token" data-idx="N">` (keeping hyphenated words intact and punctuation outside tokens).
- **Single Click** (`mousedown` + `mouseup` on same token):
  1. Highlight the token in orange.
  2. Set `[Focus: word]` chip above the chat input.
  3. Trigger `background.js` (`WB_DICT_LOOKUP`) to fetch the **free English Wiktionary REST API** (`https://en.wiktionary.org/api/rest_v1/page/definition/<word>`, no API key needed; retries lowercased on 404).
     - Strips all HTML tags **first** before parsing inflection pointers (`<form desc> of <base lemma>`), removes trailing `" of"`, preserves stress marks (`\u0301`) for display while stripping them in fetch URLs, and automatically fetches the base lemma's definitions.
     - Renders: header (`[Base Form with stress mark]` + POS pill), optional sub-line (*Form here: `<form>` (**`<clicked word>`**)*), and top 2–3 numbered English definitions.
     - Uses in-memory `Map` caches in both `background.js` and `content.js` for instant repeat clicks.
     - Falls back to quick translation (`translate.googleapis.com`) only if Wiktionary returns 404 or fails.
- **Click & Drag Across Multiple Tokens** (`mousedown` on A → `mouseenter` B..C → `mouseup`):
  1. Highlight all tokens from `min(A, C)` to `max(A, C)` cleanly (no half-word clipping).
  2. Skip the single-word dictionary card.
  3. Set `[Focus: selected phrase]` chip above the chat input (preserving internal punctuation) and focus the input box.
- **Dismiss / Clear**: Clicking `×` on the dictionary card closes only the card; clicking `×` on the focus chip or empty space in the drawer clears highlight, dictionary card, and focus chip.

### E. Session Memory & Screenshot Stripping
- **Per-Episode Session**: Keyed by normalized tab URL (keeping `?v=` on YouTube and stripping noisy params/hashes) in `chrome.storage.local` (capped at 20 episodes × 40 text turns). Every `Ctrl + Space` / `Ctrl + Shift + A` pause appends to the same episode conversation so Gemini remembers earlier questions from the same episode. Resettable via header **Reset Chat**.
- **Screenshot Stripping (Critical for Cost)**: On each user message, `background.js` calls `chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'jpeg', quality: 75 })` and sends it with the current turn only. Immediately after receiving Gemini's reply, only text turns (`[Timestamp] | Subtitle | Focus | User Q` + reply) are persisted via `storage.js` (zero base64 image data stored or re-sent).
- **Saved Contexts**: Stored as named Markdown entries in `chrome.storage.local` (e.g., `Youjo Senki`; internal key `wb_show_bibles` retained for backwards compatibility). Each Saved Context includes Premise/Factions/Glossary, Current Plot State, and a Friction Log (recent grammar/idioms asked).
- **Wrap Episode**: Clicking **Wrap Episode** sends the episode's Q&A log + spoiler-locked recent subtitles + active Saved Context to Gemini and saves the updated Markdown back to `chrome.storage.local`.

### F. Universal Saved Words & Phrases Vault (Anki-Ready)
- **Shared Storage (`savedItems` in `chrome.storage.local`)**: Accessible from every site/tab and the toolbar popup via `storage.js` (`getSavedItems()`, `saveItem()`, `removeSavedItem()`, `findSavedItemMatch()`, `toggleSavedItem()`, `filterSavedItems()`).
- **Unified Schema**: `{ id, type ("word"|"phrase"), target, baseForm, pos, formNote, definition, aiNote, sentence, sentenceTranslation, source, timestamp, savedAt, syncedToAnki }`.
- **Three Zero-Friction Bookmark Entry Points** (outline when unsaved, solid orange `--accent` when saved; re-clicking toggles off via stress-mark-insensitive duplicate matching):
  1. **Wiktionary Card**: Bookmark icon next to `×` saves `type: "word"` with stressed `baseForm`, `pos`, `formNote`, cleaned definitions, and active line context.
  2. **Quick Check Card / Multi-Word Focus Bar**: Subtle bookmark icon on the subtitle line (and beside the `[Focus: ...]` chip on multi-word drag) saves `type: "phrase"` with either the highlighted phrase or the full subtitle line plus its translation.
  3. **WATCH BUDDY Reply Card**: Bookmark icon in the top-right corner saves `type: "word"` (single-word focus) or `"phrase"` with the exact Gemini explanation in `aiNote` and turn metadata (`fullLine`, `sentenceTranslation`, `source`, `timestamp`).
- **Drawer & Popup Bookmarks UI**: Full-height pull-down **Bookmarks** overlay sheet toggled from the drawer header bookmark button (matching the Settings pull-down animation) and a dedicated **Bookmarks** tab in the popup. Features `All` · `Words` · `Phrases` filter pills, a context/show filter dropdown listing only shows/contexts that currently have bookmarks, live search (Russian text, base form, meaning, or source), scannable expandable cards showing full context/`aiNote`, and inline trashcan delete buttons that move items to a **Recycle Bin** (`deletedItems` in `chrome.storage.local`, capped at 100 items). A right-aligned trashcan button beside the filter pills opens the Recycle Bin pop-up modal to restore items, permanently remove individual entries, or **Clear Bin** via an in-UI confirmation banner.

### G. AnkiConnect Sync & Custom `WatchBuddy` Note Type (v0.2.2)
- **Settings (`ankiSettings` in `chrome.storage.local`)**: `{ url: "http://127.0.0.1:8765", deckName: "", subdeckName: "WatchBuddy", splitSubdeckByContext: false, modelName: "WatchBuddy", showSentenceOnFront: true, enableTts: true }`, configurable in both the popup **Settings** tab and the in-drawer `⚙` Settings sheet with **Test / Refresh**, deck picker, optional **Subdeck** input, **Split subdeck by context** toggle + live target path preview, editable note type name, **Show sentence context on Front** toggle, and **Russian audio playback (Anki TTS)** toggle.
- **Auto-Created & Upgraded Note Type (`WatchBuddy`)**: Created via AnkiConnect `createModel` with 10 fields (`Target`, `TtsText`, `Sentence`, `ShortDef`, `Translation`, `Definition`, `AINote`, `Source`, `Timestamp`, `ItemType`). Existing `WatchBuddy` models are non-destructively upgraded via `modelFieldAdd` (adding `ShortDef` / `TtsText` if missing), `updateModelTemplates`, `updateModelStyling`, and a one-time backfill populating empty `TtsText` fields with stress-stripped `Target` text via `updateNoteFields`. Cards inherit Anki's native default background (`color: inherit;` with translucent `rgba(128,128,128,0.08)` breakdown box and warm orange accents) across light mode, dark mode, and mobile.
  - **Single-word cards (`type === "word"`)**: Populates concise 1-line `ShortDef` as the bold primary answer at the top of Back, with muted `Translation` underneath.
  - **Phrase / full-sentence cards**: Leaves `ShortDef` empty so `Translation` stays the bold primary answer (and leaves `Sentence` empty when `target === sentence`).
  - **Live Front/Back Sentence & TTS Toggles**: Flipping *"Show sentence context on Front"* or *"Russian audio playback (Anki TTS)"* immediately calls `ANKI_ENSURE_MODEL` to update `Card 1` (`{{FrontSide}}` when sentence is ON, `{{Target}}`-only Front with `wb-sentence-back` on Back when OFF; compact `<div class="wb-tts">{{#TtsText}}{{tts ru_RU:TtsText}}{{/TtsText}}{{^TtsText}}{{tts ru_RU:Target}}{{/TtsText}}</div>` on Front when TTS is ON, using stress-stripped `TtsText` so Russian TTS pronounces cleanly while keeping stress marks in `Target`, and omitted completely when OFF).
- **Subdeck Routing & Live Reorganization (`ANKI_REORGANIZE_DECKS`)**: Routes notes to `<deckName>::<subdeckName>` (or `<deckName>` when subdeck is cleared; deduplicates if `deckName` already ends with `::<subdeckName>`), optionally appending `::<sanitizedSource>` when `splitSubdeckByContext` is enabled (`createDeck` called before `addNote`). Flipping `splitSubdeckByContext` queries strictly within `deck:"<parentDeck>" note:"<modelName>" tag:watch-buddy` (query-escaped) and live-moves existing WatchBuddy cards via `notesInfo` → `changeDeck` without resetting scheduling; when merging back, deletes only strictly empty (`findCards.length === 0`) child subdecks.
- **Sync Flow (`ANKI_CHECK`, `ANKI_ENSURE_MODEL`, `ANKI_SYNC_ITEMS`, `ANKI_REORGANIZE_DECKS`, `ANKI_VERIFY_SYNCED`, `ANKI_DELETE_NOTE`)**: Escapes HTML safely, converts basic `AINote` Markdown (`**bold**`, `*italic*`, `` `code` ``, `- ` bullets, line breaks) into clean HTML, tags notes with `watch-buddy`, `type::<word|phrase>`, and `source::<sanitized_source>`, processes batch syncs sequentially with in-batch normalized target deduplication, escapes `\` and `"` in all Anki search queries via `escapeAnkiQuery`, runs a cross-deck duplicate pre-check across the entire parent deck (`deck:"<parentDeck>" nc:"<strippedTarget>"`, unwrapping Cloze syntax, stripping HTML/`[sound:...]`/stress marks/punctuation, and normalizing `ё`→`е`) marking matches as `ankiStatus: "exists"` with read-only `matchedAnkiNoteId` (`ankiNoteId: null`) and an **Add anyway** `forceAdd: true` override (`allowDuplicate: true`), uses `allowDuplicate: false` scoped to the deck for normal syncs, marks added notes `syncedToAnki: true` / `ankiStatus: "synced"` (storing `ankiNoteId`), leaves genuine failures unsynced, silently runs `ANKI_VERIFY_SYNCED` when opening Bookmarks (checking both `ankiNoteId` and read-only `matchedAnkiNoteId` via `notesInfo` to reset deleted Anki cards back to unsynced, plus performing a strictly read-only duplicate scan of unsynced bookmarks so pre-existing Anki cards immediately show the `[★ In Anki]` badge without ever calling `addNote`), and supports deleting a card/note from Anki (`deleteNotes`, whether new or learned) via `ANKI_DELETE_NOTE` followed immediately by `ANKI_VERIFY_SYNCED` so the badge updates accurately.
- **Popup & Drawer Controls**: Both views feature a **Sync** button with an in-UI confirmation pop-up (showing word/phrase count + target deck path), theme-matched Anki badges (`assets/anki-badge-light.png` / `assets/anki-badge-dark.png`) on synced/in-Anki cards (with a subtle orange ring when pre-existing), instant single-click **Send to Anki** for unsynced cards, **Add anyway** for pre-existing duplicates, **Delete from Anki** (with a confirmation pop-up) beside the Recycle Bin button on synced/in-Anki cards, and a bottom-right sliding Anki batch drawer (framed in Anki blue `#179CDE`, header-matched surface, `assets/anki-icon.png` icon) that appears whenever 2+ visible bookmarks are expanded to batch-send unsynced items (`→`) and/or batch-delete synced items (trashcan) with confirmation.

---

## 6. Gemini API & System Prompt
- **Default Model**: `gemini-3.5-flash-lite` (user-configurable via dropdown: `gemini-3.5-flash-lite`, `gemini-3.8-flash`, or custom model input).
- **Endpoint**: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent` (authenticated via `x-goog-api-key` header).
- **Spoiler Ceiling (v0.2.3)**: Whenever a Show Bible is active (not `"General Russian"`), `buildSystemInstruction()` prepends a strict `SPOILER CEILING` directive referencing the Show Bible's `currentEpisode` field (editable in both the popup and drawer Show Bible editors) so Gemini never reveals, hints at, or foreshadows later episodes.
- **Smart Wrap Episode (`WRAP_EPISODE`, v0.2.3)**: Hidden completely in `"General Russian"` mode. For Show Bibles, requires a two-click confirmation (4s armed accent state), runs a permissive mismatch pre-check (aborting only on glaring franchise/genre mismatches with `{ status: "mismatch", reason }` and a non-blocking **Wrap anyway** `forceWrap: true` banner), gathers the full parsed subtitle track (past 85% playback, or up to `currentTime` earlier; falling back to accumulated buffer + episode Q&A), and consolidates the Show Bible in place into 4 compact sections (`Premise & Setting`, `Characters & Factions`, `Episode Log`, `Dub Glossary & Recurring Terms`) under ~1,200 words. Stores the previous version in `previousContent` / `previousEpisode` for one-click **Undo Last Wrap**, records the normalized `pageUrl` in `wrappedUrls` (capped at 50), and auto-increments `currentEpisode` (e.g., `S2E1` → `S2E2`). While watching a video >5 minutes with an active unwrapped Show Bible, crossing 90% triggers a subtle orange dot nudge on the **Wrap Episode** header button.
- **System Instruction Template**:
```text
You are a fast, spoiler-free Russian watch buddy sitting next to the user while they watch a video in fullscreen.

RULES
1. BREVITY (5-Second Rule) Keep default answers to 2–4 short lines (~40–70 words max) so the user can read at a glance and resume watching. Only go longer if they explicitly ask for more detail.
2. STRUCTURE Give the direct natural meaning or answer in line 1, followed by 1–2 concise bullets on the grammar quirk, register, or scene context that actually matters. Skip formal textbook lectures; use plain, real-world explanations and analogies.
3. STRICTLY SPOILER-FREE Never mention plot events, character fates, or twists beyond the current scene and transcript provided.
4. PARTIAL PHRASE AUTO-EXPAND You will receive both `full_line` and an optional `focused_span`. If `focused_span` is only part of a larger idiom, fixed expression, or verb+preposition frame in `full_line`, briefly state what the highlighted piece means literally, then flag the full chunk and its combined meaning.
5. CONTINUITY Reference earlier questions from this episode or the Saved Context's Friction Log briefly when a pattern repeats.

ACTIVE SAVED CONTEXT
{{SHOW_BIBLE_OR_GENERAL_MODE}}
```

---

## 7. Phased Build Status
- **Phase 1 — Shell & Fullscreen Drawer UI** *(Done)*: `manifest.json`, `content.js`, `drawer.css`, `popup` skeleton, `Ctrl + Shift + A` / `Esc`, Shadow DOM fullscreen mounting + Theater fallback, Cinema Slate & Warm Paper themes.
- **Phase 2 — Universal Subtitle Buffer & Local Translation** *(Done + Upgraded)*: `subtitle_hook.js` full-track slicing (`timedtext`, `.vtt`, `.srt`, `textTracks.cues`), scrub-safe DOM fallback (>20s jump clearing), clickable `Recent` panel, Tier 2/3 fallbacks, zero-cost local `Translator` API + fallback.
- **Phase 3 — Token-Snapping Selection & Dictionary Card** *(Done + Upgraded)*: Click/drag whole-word highlighting, `[Focus: ...]` chip, free English Wiktionary REST API with HTML-first inflection parsing, stress marks, base-lemma auto-fetch, and `Map` caching.
- **Phase 4 — Gemini API Brain, Screenshots, Saved Context & UI Polish** *(Done)*: `storage.js`, `captureVisibleTab()` with doubly-enforced screenshot stripping, per-episode continuous chat, Wrap Episode auto-updater, floating rounded card layout in **both** windowed and fullscreen modes, and pull-down **Settings (`⚙`)** overlay sheet in the drawer header.
- **v0.2.0 — Universal Saved Words & Phrases Vault (Anki-Ready)** *(Done)*: Unified `savedItems` schema in `chrome.storage.local`, stress-mark-insensitive duplicate-toggling helpers, 3 bookmark entry points (Wiktionary card, Quick Check line / multi-word focus bar, WATCH BUDDY reply card), searchable/filterable Vault views in both the drawer and toolbar popup, and a Recycle Bin (`deletedItems`) with one-click restore and confirmed **Clear Bin**.
- **v0.2.2 — AnkiConnect Sync & Custom `WatchBuddy` Note Type** *(Done)*: `http://127.0.0.1:8765/*` host permission, `ankiSettings` (`url`, `deckName`, `subdeckName`, `splitSubdeckByContext`, `modelName`, `showSentenceOnFront`, `enableTts`) & `markItemsSynced()` / `markItemsUnsynced()` in `storage.js`, AnkiConnect client + auto-created/upgraded `WatchBuddy` note type (`ShortDef`, stress-stripped `TtsText` with native Russian TTS, live Front/Back sentence toggle, native background) + hardened cross-deck duplicate guard & read-only Bookmarks-open verification + `ANKI_DELETE_NOTE` + batch `itemIds` support in `background.js`, and **AnkiConnect** Settings (custom checkboxes), theme-matched light/dark Anki badges, single/batch **Delete from Anki** with confirmation, and a full-width sliding bottom Anki batch bar in both popup and drawer.
- **v0.2.3 — Smart Wrap Episode** *(Done)*: Show Bible `currentEpisode` spoiler ceiling, `wrappedUrls` (capped at 50), `previousContent` / `previousEpisode` backup with one-click **Undo Last Wrap**, full-transcript in-place Markdown consolidation (`WRAP_EPISODE`), two-click wrap confirmation (4s armed state), permissive mismatch guard with **Wrap anyway** override (`forceWrap: true`), episode auto-increment (`S2E1` → `S2E2`), a throttled 90% episode progress nudge dot on the **Wrap Episode** button (hidden completely in **General Russian** mode), a unified top-left split pill with independent hover/active highlights (bear half toggles Context Switcher with original pull-in/out animation; Show Title half toggles **Show Notebook**), and a pull-down **Show Notebook** dropdown sheet (rendered safe Markdown, **Edit / Done**, **Copy MD**, and **Undo Wrap** over a blurred backdrop).
