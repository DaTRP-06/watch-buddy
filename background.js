'use strict';

importScripts('storage.js');

// Watch Buddy — Phase 4 Service Worker
// Handles fallback translation, English Wiktionary ru-en dictionary lookups,
// Gemini API calls with post-turn screenshot stripping, episode sessions, and Wrap Episode.

const Store = globalThis.WatchBuddyStorage;
const FETCH_TIMEOUT_MS = 4500;
const GEMINI_TIMEOUT_MS = 25000;
const GRAMMAR_KEYWORD_RE =
  /\b(?:nominative|genitive|dative|accusative|instrumental|prepositional|locative|vocative|partitive|singular|plural|dual|masculine|feminine|neuter|animate|inanimate|first|second|third|person|present|past|future|imperative|indicative|subjunctive|conditional|participle|adverbial|gerund|active|passive|short|long|comparative|superlative|diminutive|augmentative|inflection|form|spelling|variant|contraction|declension|conjugation|alternative|obsolete|archaic|dated|nonstandard|colloquial|misspelling|abbreviation|initialism|acronym|ellipsis|verbal)\b/i;

// In-memory caches (instant repeat clicks & shared base lemmas within service worker lifetime)
const wiktionaryRawCache = new Map(); // normalized word -> ruSections | null
const dictResultCache = new Map(); // normalized word -> resolved lookup result

const SYSTEM_INSTRUCTION_TEMPLATE = `You are a fast, spoiler-free Russian watch buddy sitting next to the user while they watch a video in fullscreen.

RULES
1. BREVITY (5-Second Rule) Keep default answers to 2–4 short lines (~40–70 words max) so the user can read at a glance and resume watching. Only go longer if they explicitly ask for more detail.
2. STRUCTURE Give the direct natural meaning or answer in line 1, followed by 1–2 concise bullets on the grammar quirk, register, or scene context that actually matters. Skip formal textbook lectures; use plain, real-world explanations and analogies.
3. STRICTLY SPOILER-FREE Never mention plot events, character fates, or twists beyond the current scene and transcript provided.
4. PARTIAL PHRASE AUTO-EXPAND You will receive both \`full_line\` and an optional \`focused_span\`. If \`focused_span\` is only part of a larger idiom, fixed expression, or verb+preposition frame in \`full_line\`, briefly state what the highlighted piece means literally, then flag the full chunk and its combined meaning.
5. CONTINUITY Reference earlier questions from this episode or the Saved Context's Friction Log briefly when a pattern repeats.

ACTIVE SAVED CONTEXT
{{SHOW_BIBLE_OR_GENERAL_MODE}}`;

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'GET',
      ...options,
      signal: controller.signal
    });

    if (!response.ok) {
      const err = new Error(`HTTP ${response.status}`);
      err.status = response.status;
      throw err;
    }

    return await response.json();
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error('Request timed out');
      timeoutErr.isTimeout = true;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

// ---------------------------------------------------------------------------
// Text / HTML helpers
// ---------------------------------------------------------------------------
function stripStressMarks(str) {
  return String(str || '').replace(/[\u0301\u0300]/g, '');
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&hellip;/gi, '…');
}

function stripHtml(html) {
  if (typeof html !== 'string') return '';
  const withoutBlocks = html
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ');
  const withoutTags = withoutBlocks.replace(/<[^>]+>/g, '');
  return decodeHtmlEntities(withoutTags).replace(/\s+/g, ' ').trim();
}

// ---------------------------------------------------------------------------
// Phase 2: Local fallback translation
// ---------------------------------------------------------------------------
async function fetchFallbackTranslation(text, source = 'ru', target = 'en') {
  const query = String(text || '').trim();
  if (!query) {
    return { ok: false, error: 'Empty text' };
  }

  const sl = encodeURIComponent(source || 'ru');
  const tl = encodeURIComponent(target || 'en');
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&q=${encodeURIComponent(query)}`;

  try {
    const data = await fetchJsonWithTimeout(url);
    const segments = Array.isArray(data?.[0]) ? data[0] : [];
    const translation = segments
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('')
      .trim();

    if (!translation) {
      return { ok: false, error: 'Empty translation response' };
    }

    return {
      ok: true,
      translation,
      provider: 'fallback'
    };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

// ---------------------------------------------------------------------------
// Phase 3: English Wiktionary REST API (no API key needed)
// ---------------------------------------------------------------------------
function extractInflectionPointer(plainText) {
  const text = String(plainText || '').replace(/\s+/g, ' ').trim();
  const match = text.match(
    /^([^:.;()]{3,95}?)\s+of\s+([\p{Script=Cyrillic}\u0301\u0300]+(?:['’\-–][\p{Script=Cyrillic}\u0301\u0300]+)*)/iu
  );
  if (!match) return null;

  const formDesc = match[1]
    .replace(/\s+of\s*$/i, '')
    .replace(/^[,;:\s]+|[,;:\s]+$/g, '')
    .trim();
  const baseLemma = match[2].trim();

  if (formDesc && baseLemma && GRAMMAR_KEYWORD_RE.test(formDesc)) {
    return { formDesc, baseLemma };
  }

  return null;
}

async function fetchWiktionaryRu(rawWord) {
  const cleanWord = stripStressMarks(rawWord).trim();
  if (!cleanWord) return null;

  const cacheKey = cleanWord.toLowerCase();
  if (wiktionaryRawCache.has(cacheKey)) {
    return wiktionaryRawCache.get(cacheKey);
  }

  const tryFetch = async (term) => {
    const url = `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(term)}`;
    try {
      const data = await fetchJsonWithTimeout(url, {
        headers: { Accept: 'application/json' }
      });
      return Array.isArray(data?.ru) && data.ru.length > 0 ? data.ru : null;
    } catch (err) {
      if (err?.status === 404) return null;
      throw err;
    }
  };

  let ruSections = await tryFetch(cleanWord);
  if (!ruSections) {
    const lowered = cleanWord.toLowerCase();
    if (lowered !== cleanWord) {
      ruSections = await tryFetch(lowered);
    }
  }

  wiktionaryRawCache.set(cacheKey, ruSections);
  return ruSections;
}

function extractCleanDefinitions(section, maxCount = 3, skipPointers = false) {
  const rawDefs = Array.isArray(section?.definitions) ? section.definitions : [];
  const defs = [];
  for (const item of rawDefs) {
    const html = typeof item?.definition === 'string' ? item.definition : '';
    const plain = stripHtml(html);
    if (!plain) continue;
    if (skipPointers && extractInflectionPointer(plain)) continue;
    defs.push({ text: plain, synonyms: [] });
    if (defs.length >= maxCount) break;
  }
  return defs;
}

function pickBestBaseSection(baseSections, preferredPos) {
  if (!Array.isArray(baseSections) || baseSections.length === 0) return null;
  const targetPos = String(preferredPos || '').trim().toLowerCase();
  if (targetPos) {
    const match = baseSections.find(
      (s) =>
        String(s?.partOfSpeech || '').trim().toLowerCase() === targetPos &&
        extractCleanDefinitions(s, 3, true).length > 0
    );
    if (match) return match;
  }
  return (
    baseSections.find((s) => extractCleanDefinitions(s, 3, true).length > 0) ||
    baseSections[0]
  );
}

async function lookupWiktionaryDictionary(clickedWord) {
  const ruSections = await fetchWiktionaryRu(clickedWord);
  if (!ruSections || ruSections.length === 0) {
    return null;
  }

  const entries = [];
  const seenKeys = new Set();
  const normalizedClicked = stripStressMarks(clickedWord).toLowerCase();

  for (const section of ruSections) {
    if (entries.length >= 2) break;
    const pos = String(section?.partOfSpeech || '').trim();
    const rawDefs = Array.isArray(section?.definitions) ? section.definitions : [];
    if (rawDefs.length === 0) continue;

    // Strip all HTML tags first before extracting form description and base lemma
    const firstHtml = typeof rawDefs[0]?.definition === 'string' ? rawDefs[0].definition : '';
    const firstPlain = stripHtml(firstHtml);
    const pointer = extractInflectionPointer(firstPlain);

    if (
      pointer &&
      stripStressMarks(pointer.baseLemma).toLowerCase() !== normalizedClicked
    ) {
      let baseSections = null;
      try {
        baseSections = await fetchWiktionaryRu(pointer.baseLemma);
      } catch {
        baseSections = null;
      }

      const baseSection = pickBestBaseSection(baseSections, pos);
      const baseDefs = baseSection
        ? extractCleanDefinitions(baseSection, 3, true)
        : [];
      const fallbackBaseDefs =
        baseDefs.length === 0 && baseSection
          ? extractCleanDefinitions(baseSection, 3, false)
          : [];
      const resolvedDefs = baseDefs.length > 0 ? baseDefs : fallbackBaseDefs;

      const resolvedPos = String(baseSection?.partOfSpeech || pos || '').trim();
      const dedupeKey = `${pointer.baseLemma}|${resolvedPos}|${pointer.formDesc}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      entries.push({
        lemma: pointer.baseLemma,
        pos: resolvedPos,
        formInfo: {
          formDesc: pointer.formDesc,
          clickedWord
        },
        definitions:
          resolvedDefs.length > 0 ? resolvedDefs : [{ text: firstPlain, synonyms: [] }]
      });
      continue;
    }

    // Direct entry (not an inflection pointer)
    const directDefs = extractCleanDefinitions(section, 3, false);
    if (directDefs.length === 0) continue;

    const dedupeKey = `${clickedWord}|${pos}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    entries.push({
      lemma: clickedWord,
      pos,
      formInfo: null,
      definitions: directDefs
    });
  }

  if (entries.length === 0) {
    return null;
  }

  return {
    ok: true,
    provider: 'wiktionary',
    word: clickedWord,
    entries
  };
}

// ---------------------------------------------------------------------------
// Fallback lookup (used only when Wiktionary returns 404 or is unavailable)
// ---------------------------------------------------------------------------
async function lookupFallbackDictionary(word) {
  const url =
    `https://translate.googleapis.com/translate_a/single` +
    `?client=gtx&sl=ru&tl=en&dt=t&dt=bd&q=${encodeURIComponent(word)}`;

  const data = await fetchJsonWithTimeout(url);
  const entries = [];

  if (Array.isArray(data?.[1])) {
    for (const group of data[1].slice(0, 2)) {
      const pos = String(group?.[0] || '').trim();
      const terms = Array.isArray(group?.[1])
        ? group[1].map((t) => String(t || '').trim()).filter(Boolean)
        : [];
      if (terms.length > 0) {
        entries.push({
          lemma: word,
          pos,
          formInfo: null,
          definitions: [
            {
              text: terms.slice(0, 4).join(', '),
              synonyms: []
            }
          ]
        });
      }
    }
  }

  if (entries.length === 0 && Array.isArray(data?.[0])) {
    const direct = data[0]
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('')
      .trim();
    if (direct) {
      entries.push({
        lemma: word,
        pos: '',
        formInfo: null,
        definitions: [{ text: direct, synonyms: [] }]
      });
    }
  }

  if (entries.length === 0) {
    return { ok: false, error: `No entry found for «${word}»` };
  }

  return {
    ok: true,
    provider: 'fallback',
    word,
    entries
  };
}

async function handleDictLookup(rawWord) {
  const word = String(rawWord || '').trim();
  if (!word) {
    return { ok: false, error: 'Empty word' };
  }

  const cacheKey = stripStressMarks(word).toLowerCase();
  if (dictResultCache.has(cacheKey)) {
    return dictResultCache.get(cacheKey);
  }

  try {
    const wikiResult = await lookupWiktionaryDictionary(word);
    if (wikiResult) {
      dictResultCache.set(cacheKey, wikiResult);
      return wikiResult;
    }
  } catch {
    // Wiktionary unavailable; degrade gracefully to quick translation fallback.
  }

  try {
    const fallbackResult = await lookupFallbackDictionary(word);
    if (fallbackResult?.ok) {
      dictResultCache.set(cacheKey, fallbackResult);
    }
    return fallbackResult;
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

// ---------------------------------------------------------------------------
// Phase 4: Gemini API, Screenshot Stripping, Episode Sessions & Wrap Episode
// ---------------------------------------------------------------------------
function buildSystemInstruction(activeBible) {
  const bibleBlock = activeBible
    ? `# ${activeBible.name}\n\n${activeBible.content || '(No notes yet.)'}`
    : 'General Russian — casual/general mode';
  return SYSTEM_INSTRUCTION_TEMPLATE.replace('{{SHOW_BIBLE_OR_GENERAL_MODE}}', bibleBlock);
}

function captureTabScreenshot(sender) {
  return new Promise((resolve) => {
    const windowId = sender?.tab?.windowId;
    if (windowId === undefined || windowId === null || !chrome?.tabs?.captureVisibleTab) {
      resolve(null);
      return;
    }
    try {
      chrome.tabs.captureVisibleTab(windowId, { format: 'jpeg', quality: 75 }, (dataUrl) => {
        if (chrome.runtime?.lastError || typeof dataUrl !== 'string') {
          resolve(null);
          return;
        }
        const match = dataUrl.match(/^data:image\/jpeg;base64,(.+)$/);
        resolve(match ? match[1] : null);
      });
    } catch {
      resolve(null);
    }
  });
}

async function callGeminiGenerateContent({ apiKey, model, systemText, contents }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: systemText }]
        },
        contents
      }),
      signal: controller.signal
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const apiMsg = data?.error?.message || `HTTP ${response.status}`;
      throw new Error(`API error: ${apiMsg}`);
    }

    const parts = data?.candidates?.[0]?.content?.parts;
    const replyText = Array.isArray(parts)
      ? parts
          .map((p) => (typeof p?.text === 'string' ? p.text : ''))
          .join('\n')
          .trim()
      : '';

    if (!replyText) {
      throw new Error('Your buddy returned an empty reply.');
    }

    return replyText;
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('Request to your buddy timed out.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

function formatRecentSubtitles(list) {
  if (!Array.isArray(list) || list.length === 0) {
    return '(none captured)';
  }
  return list
    .slice(-15)
    .map((item) => `[${item.timeLabel || '00:00'}] ${item.text || ''}`.trim())
    .filter(Boolean)
    .join('\n');
}

async function handleGeminiAsk(message, sender) {
  const settings = await Store.getSettings();
  if (!settings.apiKey) {
    return {
      ok: false,
      error: 'Add your API key in Watch Buddy Settings first.'
    };
  }

  const activeBible = settings.activeBibleId
    ? settings.showBibles.find((b) => b.id === settings.activeBibleId) || null
    : null;

  const episodeKey = Store.normalizeEpisodeUrl(sender?.tab?.url || message.tabUrl || '');
  const session = await Store.getEpisodeSession(episodeKey);

  const timestamp = String(message.timestamp || '00:00').trim();
  const fullLine = String(message.fullLine || '').trim();
  const sentenceTranslation = String(message.sentenceTranslation || '').trim();
  const sourceName = activeBible ? activeBible.name : 'General Russian';
  const focusedSpan = String(message.focusedSpan || '').trim();
  const question = String(message.question || '').trim();

  if (!question) {
    return { ok: false, error: 'Empty question.' };
  }

  const screenshotBase64 = await captureTabScreenshot(sender);
  const recentBlock = formatRecentSubtitles(message.recentSubtitles);

  // Full prompt sent on the current turn (image attached only for this live request)
  const promptLines = [
    `Timestamp: ${timestamp}`,
    `full_line: ${fullLine || '(No text track detected — rely on attached video frame screenshot)'}`,
    `focused_span: ${focusedSpan || '(none)'}`,
    `recent_subtitles (spoiler-locked, up to current time):\n${recentBlock}`,
    `User question: ${question}`
  ];
  const currentUserText = promptLines.join('\n\n');

  const currentParts = [];
  if (screenshotBase64) {
    currentParts.push({
      inline_data: {
        mime_type: 'image/jpeg',
        data: screenshotBase64
      }
    });
  }
  currentParts.push({ text: currentUserText });

  const contents = session.turns.map((turn) => ({
    role: turn.role,
    parts: [{ text: turn.text }]
  }));
  contents.push({ role: 'user', parts: currentParts });

  const reply = await callGeminiGenerateContent({
    apiKey: settings.apiKey,
    model: settings.effectiveModel,
    systemText: buildSystemInstruction(activeBible),
    contents
  });

  // CRITICAL — Screenshot Stripping: store ONLY text in episode history (drop base64 image data)
  const compactUserHistoryText = [
    `[${timestamp}]`,
    `Subtitle: ${fullLine || '(no text track)'}`,
    focusedSpan ? `Focus: ${focusedSpan}` : null,
    `User Q: ${question}`
  ]
    .filter(Boolean)
    .join(' | ');

  const nextTurns = session.turns.concat([
    {
      role: 'user',
      text: compactUserHistoryText,
      displayQuestion: question,
      focusedSpan: focusedSpan || undefined,
      fullLine: fullLine || undefined,
      sentenceTranslation: sentenceTranslation || undefined,
      source: sourceName,
      timestamp
    },
    {
      role: 'model',
      text: reply,
      fullLine: fullLine || undefined,
      sentenceTranslation: sentenceTranslation || undefined,
      source: sourceName,
      timestamp
    }
  ]);

  await Store.saveEpisodeSession(episodeKey, { turns: nextTurns });

  return {
    ok: true,
    reply,
    hadScreenshot: Boolean(screenshotBase64),
    model: settings.effectiveModel
  };
}

async function handleGeminiWrapEpisode(message, sender) {
  const settings = await Store.getSettings();
  if (!settings.apiKey) {
    return {
      ok: false,
      error: 'Add your API key in Watch Buddy Settings first.'
    };
  }

  const activeBible = settings.activeBibleId
    ? settings.showBibles.find((b) => b.id === settings.activeBibleId) || null
    : null;

  if (!activeBible) {
    return {
      ok: false,
      error: 'Select or create a Saved Context in Settings to wrap an episode.'
    };
  }

  const episodeKey = Store.normalizeEpisodeUrl(sender?.tab?.url || message.tabUrl || '');
  const session = await Store.getEpisodeSession(episodeKey);
  const recentBlock = formatRecentSubtitles(message.recentSubtitles);

  if (session.turns.length === 0 && recentBlock === '(none captured)') {
    return {
      ok: false,
      error: 'No episode Q&A or subtitles captured yet.'
    };
  }

  const qaLog = session.turns.length
    ? session.turns
        .map((t) => `${t.role === 'user' ? 'User' : 'Assistant'}: ${t.text}`)
        .join('\n')
    : '(No questions asked in this episode.)';

  const wrapSystem = `You maintain concise, strictly spoiler-free Markdown Saved Context notes for a Russian language learner.
Return ONLY the updated Saved Context Markdown (no surrounding code fences, no preamble).
Keep these sections:
## Premise, Factions & Glossary
## Current Plot State
## Friction Log
Preserve existing facts, update Current Plot State concisely with only what appeared in the provided episode log/subtitles (never invent or spoil future events), and add newly asked grammar/idioms/vocab patterns to Friction Log without duplicates.`;

  const wrapPrompt = [
    `EXISTING SAVED CONTEXT (${activeBible.name}):\n${activeBible.content || '(empty)'}`,
    `EPISODE Q&A LOG:\n${qaLog}`,
    `RECENT CAPTURED SUBTITLES:\n${recentBlock}`,
    'Update the Saved Context Markdown for the next episode.'
  ].join('\n\n');

  const updatedMarkdown = await callGeminiGenerateContent({
    apiKey: settings.apiKey,
    model: settings.effectiveModel,
    systemText: wrapSystem,
    contents: [{ role: 'user', parts: [{ text: wrapPrompt }] }]
  });

  const saved = await Store.upsertShowBible({
    id: activeBible.id,
    name: activeBible.name,
    content: updatedMarkdown.trim()
  });

  return {
    ok: true,
    bibleName: saved?.name || activeBible.name
  };
}

// ---------------------------------------------------------------------------
// Message router
// ---------------------------------------------------------------------------
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) {
    return false;
  }

  if (message.type === 'WB_TRANSLATE_LOCAL') {
    fetchFallbackTranslation(message.text, message.source, message.target)
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (message.type === 'WB_DICT_LOOKUP') {
    handleDictLookup(message.word)
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (message.type === 'GEMINI_ASK') {
    handleGeminiAsk(message, sender)
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (message.type === 'GEMINI_GET_SESSION') {
    const key = Store.normalizeEpisodeUrl(sender?.tab?.url || message.tabUrl || '');
    Store.getEpisodeSession(key)
      .then((session) => sendResponse({ ok: true, turns: session.turns }))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (message.type === 'GEMINI_RESET_SESSION') {
    const key = Store.normalizeEpisodeUrl(sender?.tab?.url || message.tabUrl || '');
    Store.clearEpisodeSession(key)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (message.type === 'GEMINI_WRAP_EPISODE') {
    handleGeminiWrapEpisode(message, sender)
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  return false;
});
