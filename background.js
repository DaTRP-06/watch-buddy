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
  if (!activeBible) {
    return SYSTEM_INSTRUCTION_TEMPLATE.replace(
      '{{SHOW_BIBLE_OR_GENERAL_MODE}}',
      'General Russian — casual/general mode'
    );
  }

  const episodeLabel = String(activeBible.currentEpisode || '').trim() || 'this episode';
  const spoilerCeiling = `SPOILER CEILING: The user is currently watching ${episodeLabel}. You may use your knowledge of the series ONLY up through this point. NEVER reveal, hint at, or foreshadow plot twists, character deaths, betrayals, or backstories revealed in later episodes.`;
  const bibleBlock = `# ${activeBible.name}\n\n${activeBible.content || '(No notes yet.)'}`;
  return `${spoilerCeiling}\n\n${SYSTEM_INSTRUCTION_TEMPLATE.replace('{{SHOW_BIBLE_OR_GENERAL_MODE}}', bibleBlock)}`;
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

function stripOuterMarkdownFences(raw) {
  const trimmed = String(raw || '').trim();
  const fenced = trimmed.match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

async function handleGeminiWrapEpisode(message, sender) {
  const settings = await Store.getSettings();
  if (!settings.apiKey) {
    return {
      ok: false,
      error: 'Add your API key in Watch Buddy Settings first.'
    };
  }

  const targetBibleId = String(message?.bibleId || settings.activeBibleId || '').trim();
  const activeBible = targetBibleId
    ? settings.showBibles.find((b) => b.id === targetBibleId) || null
    : null;

  if (!activeBible) {
    return {
      ok: false,
      error: 'Select or create a Saved Context in Settings to wrap an episode.'
    };
  }

  const episodeUrl = Store.normalizeEpisodeUrl(
    message?.pageUrl || sender?.tab?.url || message?.tabUrl || ''
  );
  const episodeKey = Store.normalizeWrappedKey(
    message?.episodeKey || (episodeUrl ? `url:${episodeUrl}` : '')
  );
  const isAlreadyWrapped = Store.isEpisodeWrapped(activeBible, {
    episodeKey,
    pageUrl: episodeUrl
  });
  const isRewrap = Boolean(message?.isRewrap || isAlreadyWrapped);
  const isRedoOfLastWrap = Boolean(
    isRewrap &&
      episodeKey &&
      activeBible.lastWrappedEpisodeKey &&
      episodeKey === activeBible.lastWrappedEpisodeKey &&
      (Boolean(activeBible.previousContent) || Boolean(activeBible.previousEpisode))
  );
  const rawTurns = Array.isArray(message?.chatHistory)
    ? message.chatHistory
    : (await Store.getEpisodeSession(episodeUrl)).turns;
  const rawTranscript =
    typeof message?.transcript === 'string' && message.transcript.trim()
      ? message.transcript.trim().slice(0, 60000)
      : formatRecentSubtitles(message?.recentSubtitles);

  if (rawTurns.length === 0 && (!rawTranscript || rawTranscript === '(none captured)')) {
    return {
      ok: false,
      error: 'No episode Q&A or subtitles captured yet.'
    };
  }

  const baseBibleContent = isRedoOfLastWrap
    ? activeBible.previousContent || ''
    : activeBible.content || '';
  const wrappedEpisode = isRedoOfLastWrap
    ? activeBible.previousEpisode || activeBible.currentEpisode || ''
    : typeof message?.currentEpisode === 'string'
      ? message.currentEpisode.trim()
      : String(activeBible.currentEpisode || '').trim();

  const qaLog = rawTurns.length
    ? rawTurns
        .map((t) => {
          const who = t?.role === 'user' ? 'User' : 'Assistant';
          const body = typeof t?.text === 'string' ? t.text : String(t?.content || '');
          return body ? `${who}: ${body}` : '';
        })
        .filter(Boolean)
        .join('\n')
    : '(No questions asked in this episode.)';

  const forceWrap = Boolean(message?.forceWrap);
  const isFullTranscript = Boolean(message?.fullTranscript);
  const episodeContextLabel = wrappedEpisode || 'this episode';
  const mismatchGuardBlock = forceWrap
    ? ''
    : `MISMATCH PRE-CHECK (run BEFORE rewriting):
First check whether the episode transcript plausibly belongs to the active Show Bible ("${activeBible.name}").
- BE PERMISSIVE: episodes focused entirely on side characters, flashbacks, perspective shifts, dream sequences, or missing the main protagonist are COMPLETELY VALID — do NOT flag them.
- ONLY abort on glaring, unmistakable mismatches (for example: a completely different franchise or genre, or a real-world YouTube vlog/podcast/tutorial when the Show Bible is a fictional series).
- If glaringly mismatched, do NOT rewrite the Show Bible; instead respond STRICTLY with a single line:
MISMATCH: <short 1-sentence reason>

`;

  const wrapSystem = `${mismatchGuardBlock}You maintain concise, strictly spoiler-free Markdown Show Bibles for a Russian language learner.
SPOILER CEILING: Consolidate ONLY events revealed up through ${episodeContextLabel} using the provided Show Bible, transcript, and Q&A log. NEVER invent, reveal, hint at, or foreshadow future plot twists, character deaths, betrayals, or later backstories.

Return ONLY the updated Show Bible Markdown (no surrounding code fences, no preamble).
CONSOLIDATE IN PLACE — do NOT blindly append paragraphs. Keep the entire Show Bible compact (under ~1,200 words) with these exact sections:
## Premise & Setting
(1–2 sentences; keep unchanged unless a major world shift occurred.)
## Cast
(Migrate any existing \`## Characters & Factions\` heading into \`## Cast\`. Update returning characters in place as their roles, backstories, or allegiances evolve; preserve Russian dub transliterations alongside English names; add newly introduced important characters; and fold or drop one-off extras so the file stays concise.
- Small casts (< 10 recurring characters): keep as a clean, flat bullet list — do not force artificial groups.
- Larger casts (10+ recurring characters, or shows with distinct sides): group characters under concise \`###\` sub-headings that naturally fit the show's genre (e.g., factions/military units for war or fantasy, clubs/family/friend groups for romance or slice-of-life, investigators/suspects for mysteries).)
## Episode Log
(Add 2–3 tight bullet points for ${episodeContextLabel}; compress older episode summaries if the file grows long.)
## Dub Glossary & Recurring Terms
(Add notable Russian names, military/world terms, or recurring vocab/idioms from the episode or Q&As without duplicates.)`;

  const wrapPrompt = [
    `EXISTING SHOW BIBLE (${activeBible.name}${wrappedEpisode ? ` · ${wrappedEpisode}` : ''}):\n${baseBibleContent || '(empty)'}`,
    `EPISODE TRANSCRIPT (${episodeContextLabel}${isFullTranscript ? ' — full episode transcript' : ''}):\n${rawTranscript}`,
    `EPISODE Q&A LOG:\n${qaLog}`,
    `Consolidate and update the Show Bible Markdown in place for after ${episodeContextLabel}.`
  ].join('\n\n');

  const updatedMarkdown = await callGeminiGenerateContent({
    apiKey: settings.apiKey,
    model: settings.effectiveModel,
    systemText: wrapSystem,
    contents: [{ role: 'user', parts: [{ text: wrapPrompt }] }]
  });

  const cleanMarkdown = stripOuterMarkdownFences(updatedMarkdown);
  if (!forceWrap) {
    const mismatchMatch = cleanMarkdown.match(/^MISMATCH\s*:\s*(.+)$/im);
    if (mismatchMatch && /^MISMATCH\s*:/i.test(cleanMarkdown.trim())) {
      const reason = mismatchMatch[1].trim() || 'Transcript does not seem to match this Show Bible.';
      return {
        ok: true,
        status: 'mismatch',
        bibleName: activeBible.name,
        reason
      };
    }
  }

  const nextEpisode = isRewrap
    ? String(activeBible.currentEpisode || '').trim()
    : Store.incrementEpisodeLabel(wrappedEpisode);
  const nextPreviousContent = isRedoOfLastWrap
    ? activeBible.previousContent || ''
    : activeBible.content || '';
  const nextPreviousEpisode = isRedoOfLastWrap
    ? activeBible.previousEpisode || ''
    : isRewrap
      ? String(activeBible.currentEpisode || '').trim()
      : wrappedEpisode;
  const nextLastWrappedEpisodeKey = isRedoOfLastWrap
    ? activeBible.lastWrappedEpisodeKey
    : episodeKey;
  const keyToRecord = episodeKey || (episodeUrl ? `url:${episodeUrl}` : '');
  const nextWrappedUrls = (Array.isArray(activeBible.wrappedUrls) ? activeBible.wrappedUrls : [])
    .concat(keyToRecord ? [keyToRecord] : []);

  const saved = await Store.upsertShowBible({
    id: activeBible.id,
    name: activeBible.name,
    content: cleanMarkdown,
    previousContent: nextPreviousContent,
    previousEpisode: nextPreviousEpisode,
    lastWrappedEpisodeKey: nextLastWrappedEpisodeKey,
    currentEpisode: nextEpisode,
    wrappedUrls: nextWrappedUrls
  });

  return {
    ok: true,
    bibleName: saved?.name || activeBible.name,
    wrappedEpisode,
    nextEpisode,
    isRewrap,
    episodeKey,
    episodeUrl
  };
}

// ---------------------------------------------------------------------------
// v0.2.2: AnkiConnect Client, WatchBuddy Note Type & Sync Engine
// ---------------------------------------------------------------------------
const ANKI_TIMEOUT_MS = 8000;
const ANKI_MODEL_FIELDS = [
  'Target',
  'TtsText',
  'Sentence',
  'ShortDef',
  'Translation',
  'Definition',
  'AINote',
  'Source',
  'Timestamp',
  'ItemType'
];

const WATCH_BUDDY_ANKI_CSS = `.card {
  font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', system-ui, sans-serif;
  font-size: 16px;
  line-height: 1.5;
  text-align: center;
  color: inherit;
  padding: 28px 20px;
}

.wb-card {
  max-width: 620px;
  margin: 0 auto;
}

.wb-target {
  font-size: 32px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.3;
  margin-bottom: 10px;
  word-break: break-word;
  color: inherit;
}

.wb-tts {
  margin-top: 8px;
  line-height: 1;
  min-height: 0;
}

.wb-tts .replay-button {
  width: 28px;
  height: 28px;
  margin: 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  opacity: 0.72;
}

.wb-tts .replay-button:hover {
  opacity: 1;
}

.wb-sentence {
  font-size: 16px;
  line-height: 1.55;
  opacity: 0.72;
  margin-top: 6px;
}

.wb-sentence-back {
  max-width: 560px;
  margin: 14px auto 4px;
}

hr#answer {
  border: 0;
  border-top: 1px solid rgba(128, 128, 128, 0.22);
  margin: 22px auto;
  max-width: 520px;
}

.wb-answer-primary {
  font-size: 21px;
  font-weight: 600;
  line-height: 1.4;
  margin: 0 auto;
  color: inherit;
}

.wb-answer-secondary {
  font-size: 14.5px;
  line-height: 1.45;
  opacity: 0.72;
  margin: 6px auto 0;
  max-width: 560px;
}

.wb-details {
  text-align: left;
  max-width: 560px;
  margin: 18px auto 0;
  padding: 10px 14px;
  border: 1px solid rgba(128, 128, 128, 0.2);
  border-left: 3px solid #EA580C;
  border-radius: 10px;
  background: rgba(128, 128, 128, 0.08);
}

.nightMode .wb-details,
.night_mode .wb-details {
  border-left-color: #F97316;
}

.wb-details summary {
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #EA580C;
  user-select: none;
  outline: none;
}

.nightMode .wb-details summary,
.night_mode .wb-details summary {
  color: #F97316;
}

.wb-details[open] summary {
  margin-bottom: 10px;
}

.wb-section {
  margin-top: 10px;
  font-size: 14.5px;
  line-height: 1.55;
}

.wb-section:first-of-type {
  margin-top: 0;
}

.wb-label {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #EA580C;
  margin-bottom: 3px;
}

.nightMode .wb-label,
.night_mode .wb-label {
  color: #F97316;
}

.wb-def-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 5px;
  font-size: 12.5px;
  opacity: 0.72;
}

.wb-pos {
  display: inline-block;
  font-size: 11px;
  font-weight: 600;
  padding: 1px 7px;
  border-radius: 999px;
  color: #C2410C;
  background: rgba(234, 88, 12, 0.14);
  text-transform: lowercase;
  opacity: 1;
}

.nightMode .wb-pos,
.night_mode .wb-pos {
  color: #FDBA74;
  background: rgba(249, 115, 22, 0.22);
}

.wb-ai-note p,
.wb-ai-note ul {
  margin: 0 0 6px;
}

.wb-ai-note ul {
  padding-left: 18px;
}

.wb-ai-note p:last-child,
.wb-ai-note ul:last-child {
  margin-bottom: 0;
}

.wb-ai-note code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  padding: 1px 4px;
  border-radius: 4px;
  background: rgba(128, 128, 128, 0.14);
}

.wb-footer {
  margin-top: 22px;
  font-size: 11.5px;
  opacity: 0.58;
  letter-spacing: 0.02em;
}`;

function buildAnkiCardTemplates(showSentenceOnFront = true, enableTts = true) {
  const answerBlock =
    `{{#ShortDef}}` +
    `<div class="wb-answer-primary">{{ShortDef}}</div>` +
    `{{#Translation}}<div class="wb-answer-secondary">{{Translation}}</div>{{/Translation}}` +
    `{{/ShortDef}}` +
    `{{^ShortDef}}` +
    `{{#Translation}}<div class="wb-answer-primary">{{Translation}}</div>{{/Translation}}` +
    `{{/ShortDef}}`;

  const detailsInner =
    `{{#AINote}}<div class="wb-section"><div class="wb-label">Watch Buddy Note</div><div class="wb-ai-note">{{AINote}}</div></div>{{/AINote}}` +
    `{{#Definition}}<div class="wb-section"><div class="wb-label">Definition</div><div class="wb-def">{{Definition}}</div></div>{{/Definition}}`;

  const backDetails =
    `{{#Definition}}<details class="wb-details"><summary>Breakdown &amp; Grammar</summary>${detailsInner}</details>{{/Definition}}` +
    `{{^Definition}}{{#AINote}}<details class="wb-details"><summary>Breakdown &amp; Grammar</summary>${detailsInner}</details>{{/AINote}}{{/Definition}}`;

  const footer =
    `<div class="wb-footer">{{Source}}{{#Timestamp}} · {{Timestamp}}{{/Timestamp}}</div>`;

  const ttsBlock = enableTts
    ? `<div class="wb-tts">{{#TtsText}}{{tts ru_RU:TtsText}}{{/TtsText}}{{^TtsText}}{{tts ru_RU:Target}}{{/TtsText}}</div>`
    : '';

  if (showSentenceOnFront) {
    const front =
      `<div class="wb-card">` +
      `<div class="wb-target">{{Target}}</div>` +
      `{{#Sentence}}<div class="wb-sentence">{{Sentence}}</div>{{/Sentence}}` +
      `</div>`;

    const back =
      `{{FrontSide}}` +
      `<div class="wb-card">` +
      `<hr id="answer">` +
      answerBlock +
      ttsBlock +
      backDetails +
      footer +
      `</div>`;

    return [{ Name: 'Card 1', Front: front, Back: back }];
  }

  const front = `<div class="wb-card"><div class="wb-target">{{Target}}</div></div>`;
  const back =
    `<div class="wb-card">` +
    `<div class="wb-target">{{Target}}</div>` +
    `<hr id="answer">` +
    answerBlock +
    ttsBlock +
    `{{#Sentence}}<div class="wb-sentence wb-sentence-back">{{Sentence}}</div>{{/Sentence}}` +
    backDetails +
    footer +
    `</div>`;

  return [{ Name: 'Card 1', Front: front, Back: back }];
}

function extractShortDef(item) {
  if (!item || item.type !== 'word' || !item.definition) return '';
  const rawLines = String(item.definition)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n');

  const meanings = [];
  const seen = new Set();

  for (const rawLine of rawLines) {
    let cleaned = rawLine
      .replace(/^\s*\d+[.)]\s*/, '')
      .replace(/\s*\([^)]{14,}\)/g, '')
      .replace(/\s+/g, ' ')
      .replace(/[;,\s]+$/, '')
      .trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    meanings.push(cleaned);
    if (meanings.length >= 2) break;
  }

  if (meanings.length === 0) return '';
  let result = meanings[0];
  if (meanings.length === 2 && `${meanings[0]}; ${meanings[1]}`.length <= 78) {
    result = `${meanings[0]}; ${meanings[1]}`;
  }
  if (result.length > 95) {
    result = `${result.slice(0, 94).trim()}…`;
  }
  return result;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatPlainToHtml(str) {
  const clean = String(str || '').trim();
  if (!clean) return '';
  return escapeHtml(clean).replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n/g, '<br>');
}

function formatInlineMarkdownHtml(raw) {
  const escaped = escapeHtml(raw);
  return escaped
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    .replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,!?;:])/g, '$1<em>$2</em>');
}

function formatMarkdownToHtml(raw) {
  const text = String(raw || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!text) return '';

  const lines = text.split('\n');
  const htmlParts = [];
  let inList = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) {
        htmlParts.push('</ul>');
        inList = false;
      }
      continue;
    }

    const bulletMatch = line.match(/^(?:[-*•])\s+(.*)$/);
    if (bulletMatch) {
      if (!inList) {
        htmlParts.push('<ul>');
        inList = true;
      }
      htmlParts.push(`<li>${formatInlineMarkdownHtml(bulletMatch[1])}</li>`);
    } else {
      if (inList) {
        htmlParts.push('</ul>');
        inList = false;
      }
      htmlParts.push(`<p>${formatInlineMarkdownHtml(line)}</p>`);
    }
  }

  if (inList) {
    htmlParts.push('</ul>');
  }

  return htmlParts.join('');
}

function sanitizeAnkiTag(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/["'`\\<>]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'general';
}

function toCleanTtsText(str) {
  return stripHtml(decodeHtmlEntities(str))
    .replace(/[\u0301\u0300\u0341]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function shouldIncludeDefinitionBreakdown(item, shortDefText) {
  if (!item) return false;
  const rawDef = String(item.definition || '').trim();
  const rawForm = String(item.formNote || '').trim();
  if (item.type !== 'word') {
    return Boolean(rawDef || rawForm);
  }
  if (rawForm) return true;
  const defLines = rawDef
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (defLines.length >= 2) return true;
  if (defLines.length === 1 && !String(shortDefText || '').trim()) return true;
  return false;
}

function buildAnkiNotePayload(item, ankiSettings, targetDeck, forceAdd = false) {
  const targetText = String(item.baseForm || item.target || '').trim();
  const rawSentence = String(item.sentence || '').trim();
  const sentenceField = rawSentence && rawSentence !== targetText ? formatPlainToHtml(rawSentence) : '';
  const shortDefText =
    item.type === 'word'
      ? extractShortDef(item)
      : item.type === 'phrase' && item.phraseTranslation && sentenceField
        ? String(item.phraseTranslation).trim()
        : '';
  const shortDefField = escapeHtml(shortDefText);
  const translationField = formatPlainToHtml(item.sentenceTranslation || '');

  const defParts = [];
  if (shouldIncludeDefinitionBreakdown(item, shortDefText)) {
    if (item.pos || item.formNote) {
      const metaBits = [];
      if (item.pos) {
        metaBits.push(`<span class="wb-pos">${escapeHtml(item.pos)}</span>`);
      }
      if (item.formNote) {
        let formText = `Form here: ${escapeHtml(item.formNote)}`;
        if (item.target && item.baseForm && item.target !== item.baseForm) {
          formText += ` (<strong>${escapeHtml(item.target)}</strong>)`;
        }
        metaBits.push(`<span><em>${formText}</em></span>`);
      }
      defParts.push(`<div class="wb-def-meta">${metaBits.join(' ')}</div>`);
    }
    if (item.definition) {
      defParts.push(formatPlainToHtml(item.definition));
    }
  }
  const defField = defParts.join('');

  const aiField = item.aiNote ? formatMarkdownToHtml(item.aiNote) : '';
  const sourceText = String(item.source || '').trim() || 'General Russian';
  const itemType = item.type === 'word' ? 'word' : 'phrase';

  const tags = [
    'watch-buddy',
    `type::${sanitizeAnkiTag(itemType)}`,
    `source::${sanitizeAnkiTag(sourceText)}`
  ];

  return {
    deckName: targetDeck || Store.resolveAnkiTargetDeck(ankiSettings, sourceText),
    modelName: ankiSettings.modelName || 'WatchBuddy',
    fields: {
      Target: escapeHtml(targetText),
      TtsText: escapeHtml(toCleanTtsText(targetText)),
      Sentence: sentenceField,
      ShortDef: shortDefField,
      Translation: translationField,
      Definition: defField,
      AINote: aiField,
      Source: escapeHtml(sourceText),
      Timestamp: escapeHtml(item.timestamp || ''),
      ItemType: escapeHtml(itemType)
    },
    options: {
      allowDuplicate: Boolean(forceAdd),
      duplicateScope: 'deck'
    },
    tags
  };
}

async function ankiInvoke(action, params = {}, overrideUrl = '') {
  const settings = await Store.getAnkiSettings();
  const baseUrl = String(overrideUrl || settings.url || 'http://127.0.0.1:8765')
    .trim()
    .replace(/\/+$/, '');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), ANKI_TIMEOUT_MS);

  try {
    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, version: 6, params }),
      signal: controller.signal
    });

    if (response.status === 403) {
      throw new Error(
        'AnkiConnect rejected the request (CORS). In Anki -> Tools -> Add-ons -> AnkiConnect -> Config, add "*" or your extension origin to webCorsOriginList and restart Anki.'
      );
    }

    if (!response.ok) {
      throw new Error(`AnkiConnect returned HTTP ${response.status}.`);
    }

    const data = await response.json().catch(() => null);
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid response from AnkiConnect.');
    }

    if (data.error) {
      const err = new Error(String(data.error));
      err.ankiError = String(data.error);
      throw err;
    }

    return data.result;
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('AnkiConnect timed out. Make sure Anki Desktop is open and responsive.');
    }
    if (err?.ankiError) {
      throw err;
    }
    if (err?.name === 'TypeError' || /failed to fetch|networkerror/i.test(String(err?.message || ''))) {
      throw new Error(
        `Anki not reachable at ${baseUrl}. Open Anki Desktop with AnkiConnect installed.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function handleAnkiCheck(message) {
  const settings = await Store.getAnkiSettings();
  const url = String(message?.url || settings.url || '').trim().replace(/\/+$/, '');
  const version = await ankiInvoke('version', {}, url);
  const [decks, models] = await Promise.all([
    ankiInvoke('deckNames', {}, url),
    ankiInvoke('modelNames', {}, url)
  ]);

  const modelName = String(settings?.modelName || 'WatchBuddy').trim() || 'WatchBuddy';
  if (Array.isArray(models) && models.includes(modelName)) {
    try {
      await ensureAnkiModel({ ...settings, url });
    } catch {
      // Keep connectivity check green even if template refresh fails.
    }
  }

  return {
    ok: true,
    version,
    decks: Array.isArray(decks) ? decks.slice().sort((a, b) => a.localeCompare(b)) : [],
    models: Array.isArray(models) ? models : []
  };
}

async function ensureAnkiModel(ankiSettings) {
  const modelName = String(ankiSettings?.modelName || 'WatchBuddy').trim() || 'WatchBuddy';
  const showSentenceOnFront =
    typeof ankiSettings?.showSentenceOnFront === 'boolean'
      ? ankiSettings.showSentenceOnFront
      : true;
  const enableTts =
    typeof ankiSettings?.enableTts === 'boolean'
      ? ankiSettings.enableTts
      : true;

  const models = await ankiInvoke('modelNames', {}, ankiSettings.url);
  const exists = Array.isArray(models) && models.includes(modelName);
  const cardTemplates = buildAnkiCardTemplates(showSentenceOnFront, enableTts);

  if (!exists) {
    await ankiInvoke(
      'createModel',
      {
        modelName,
        inOrderFields: ANKI_MODEL_FIELDS,
        css: WATCH_BUDDY_ANKI_CSS,
        isCloze: false,
        cardTemplates
      },
      ankiSettings.url
    );
    return { modelName, created: true };
  }

  let backfilled = 0;

  // Non-destructively upgrade existing WatchBuddy model (add ShortDef/TtsText if missing + refresh template, native CSS & TtsText backfill)
  if (modelName === 'WatchBuddy') {
    const fieldNames = await ankiInvoke('modelFieldNames', { modelName }, ankiSettings.url);
    const currentFields = Array.isArray(fieldNames) ? fieldNames.slice() : [];
    for (const requiredField of ['ShortDef', 'TtsText']) {
      if (!currentFields.includes(requiredField)) {
        try {
          await ankiInvoke(
            'modelFieldAdd',
            { modelName, fieldName: requiredField, index: currentFields.length },
            ankiSettings.url
          );
          currentFields.push(requiredField);
        } catch (err) {
          const msg = String(err?.ankiError || err?.message || err);
          if (!/already exists/i.test(msg)) {
            throw err;
          }
          currentFields.push(requiredField);
        }
      }
    }

    let templateName = 'Card 1';
    try {
      const existingTemplates = await ankiInvoke('modelTemplates', { modelName }, ankiSettings.url);
      const keys =
        existingTemplates && typeof existingTemplates === 'object'
          ? Object.keys(existingTemplates)
          : [];
      if (keys.length > 0) {
        templateName = keys[0];
      }
    } catch {
      templateName = 'Card 1';
    }

    await ankiInvoke(
      'updateModelTemplates',
      {
        model: {
          name: modelName,
          templates: {
            [templateName]: {
              Front: cardTemplates[0].Front,
              Back: cardTemplates[0].Back
            }
          }
        }
      },
      ankiSettings.url
    );

    await ankiInvoke(
      'updateModelStyling',
      {
        model: {
          name: modelName,
          css: WATCH_BUDDY_ANKI_CSS
        }
      },
      ankiSettings.url
    );

    // One-time backfill: populate empty TtsText on existing WatchBuddy notes so TTS skips stress marks
    try {
      const existingIds = await ankiInvoke(
        'findNotes',
        { query: `note:"${escapeAnkiQuery(modelName)}"` },
        ankiSettings.url
      );
      if (Array.isArray(existingIds) && existingIds.length > 0) {
        const infos = await ankiInvoke(
          'notesInfo',
          { notes: existingIds },
          ankiSettings.url
        );
        for (const note of Array.isArray(infos) ? infos : []) {
          if (!note || !Number.isFinite(note.noteId)) continue;
          const currentTts = String(note?.fields?.TtsText?.value || '').trim();
          const rawTargetVal = String(note?.fields?.Target?.value || '').trim();
          if (currentTts || !rawTargetVal) continue;
          const cleanTts = toCleanTtsText(rawTargetVal);
          if (!cleanTts) continue;
          await ankiInvoke(
            'updateNoteFields',
            { note: { id: note.noteId, fields: { TtsText: cleanTts } } },
            ankiSettings.url
          );
          backfilled += 1;
        }
      }
    } catch {
      // Non-fatal: template/styling updates already succeeded.
    }
  }

  return { modelName, created: false, backfilled };
}

function escapeAnkiQuery(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

async function handleAnkiReorganizeDecks() {
  const ankiSettings = await Store.getAnkiSettings();
  const parentDeck = String(ankiSettings.deckName || '').trim();
  const baseDeck = Store.resolveAnkiBaseDeck(ankiSettings);
  if (!parentDeck || !baseDeck) {
    return {
      ok: false,
      error: 'Select an Anki deck in Settings first.'
    };
  }

  const modelName = String(ankiSettings.modelName || 'WatchBuddy').trim() || 'WatchBuddy';
  const query = `deck:"${escapeAnkiQuery(parentDeck)}" note:"${escapeAnkiQuery(modelName)}" tag:watch-buddy`;
  const noteIds = await ankiInvoke('findNotes', { query }, ankiSettings.url);
  const notes =
    Array.isArray(noteIds) && noteIds.length > 0
      ? await ankiInvoke('notesInfo', { notes: noteIds }, ankiSettings.url)
      : [];

  if (ankiSettings.splitSubdeckByContext) {
    const cardsByDeck = new Map();
    let movedCards = 0;

    for (const note of Array.isArray(notes) ? notes : []) {
      const cardIds = Array.isArray(note?.cards) ? note.cards.filter(Number.isFinite) : [];
      if (cardIds.length === 0) continue;
      const rawSource = stripHtml(String(note?.fields?.Source?.value || ''));
      const targetDeck = Store.resolveAnkiTargetDeck(ankiSettings, rawSource);
      if (!cardsByDeck.has(targetDeck)) {
        cardsByDeck.set(targetDeck, []);
      }
      cardsByDeck.get(targetDeck).push(...cardIds);
    }

    for (const [deck, cardIds] of cardsByDeck.entries()) {
      await ankiInvoke('createDeck', { deck }, ankiSettings.url);
      await ankiInvoke('changeDeck', { cards: cardIds, deck }, ankiSettings.url);
      movedCards += cardIds.length;
    }

    return {
      ok: true,
      mode: 'split',
      movedCards,
      deckCount: cardsByDeck.size,
      baseDeck,
      removedEmptyDecks: 0
    };
  }

  // Merge all WatchBuddy cards back into baseDeck
  const allCardIds = [];
  for (const note of Array.isArray(notes) ? notes : []) {
    if (Array.isArray(note?.cards)) {
      for (const cid of note.cards) {
        if (Number.isFinite(cid)) allCardIds.push(cid);
      }
    }
  }

  if (allCardIds.length > 0) {
    await ankiInvoke('createDeck', { deck: baseDeck }, ankiSettings.url);
    await ankiInvoke('changeDeck', { cards: allCardIds, deck: baseDeck }, ankiSettings.url);
  }

  // Remove ONLY strictly empty child subdecks under baseDeck::
  let removedEmptyDecks = 0;
  const allDecks = await ankiInvoke('deckNames', {}, ankiSettings.url);
  const prefix = `${baseDeck}::`;
  const childDecks = (Array.isArray(allDecks) ? allDecks : [])
    .filter((name) => typeof name === 'string' && name.startsWith(prefix))
    .sort((a, b) => b.length - a.length); // deepest-first

  for (const childDeck of childDecks) {
    const cardsInDeck = await ankiInvoke(
      'findCards',
      { query: `deck:"${escapeAnkiQuery(childDeck)}"` },
      ankiSettings.url
    );
    if (Array.isArray(cardsInDeck) && cardsInDeck.length === 0) {
      await ankiInvoke(
        'deleteDecks',
        { decks: [childDeck], cardsToo: true },
        ankiSettings.url
      );
      removedEmptyDecks += 1;
    }
  }

  return {
    ok: true,
    mode: 'merge',
    movedCards: allCardIds.length,
    deckCount: 1,
    baseDeck,
    removedEmptyDecks
  };
}

function normalizeAnkiText(str) {
  let unwrapped = String(str || '');
  let prev = '';
  while (unwrapped !== prev) {
    prev = unwrapped;
    unwrapped = unwrapped.replace(/\{\{c\d+::(.*?)(?:::.*?)?\}\}/gi, '$1');
  }
  const withoutSound = unwrapped.replace(/\[sound:[^\]]*\]/gi, ' ');
  const plain = stripHtml(withoutSound);
  return stripStressMarks(plain)
    .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е');
}

function getNoteFirstFieldValue(note) {
  const fieldsObj = note?.fields;
  if (!fieldsObj || typeof fieldsObj !== 'object') return '';
  const entries = Object.values(fieldsObj);
  if (entries.length === 0) return '';
  const first = entries.find((f) => f && f.order === 0) || entries[0];
  return typeof first?.value === 'string' ? first.value : '';
}

async function findExistingNoteInParentDeck(item, ankiSettings) {
  const parentDeck = String(ankiSettings?.deckName || '').trim();
  const rawTarget = String(item?.baseForm || item?.target || '').trim();
  const normTarget = normalizeAnkiText(rawTarget);
  if (!parentDeck || !normTarget) return null;

  const searchTerm = stripStressMarks(rawTarget)
    .replace(/ё/gi, (ch) => (ch === 'Ё' ? 'Е' : 'е'))
    .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!searchTerm) return null;

  const escapedDeck = escapeAnkiQuery(parentDeck);
  const escapedTerm = escapeAnkiQuery(searchTerm);

  let noteIds = [];
  try {
    noteIds = await ankiInvoke(
      'findNotes',
      { query: `deck:"${escapedDeck}" nc:"${escapedTerm}"` },
      ankiSettings.url
    );
  } catch {
    try {
      noteIds = await ankiInvoke(
        'findNotes',
        { query: `deck:"${escapedDeck}" "${escapedTerm}"` },
        ankiSettings.url
      );
    } catch {
      return null;
    }
  }

  if (!Array.isArray(noteIds) || noteIds.length === 0) return null;

  const infos = await ankiInvoke(
    'notesInfo',
    { notes: noteIds.slice(0, 50) },
    ankiSettings.url
  ).catch(() => []);

  for (const note of Array.isArray(infos) ? infos : []) {
    if (!note || !Number.isFinite(note.noteId)) continue;
    if (normalizeAnkiText(getNoteFirstFieldValue(note)) === normTarget) {
      return { noteId: note.noteId };
    }
  }
  return null;
}

function getTrackedAnkiNoteId(item) {
  if (Number.isFinite(item?.ankiNoteId)) return item.ankiNoteId;
  if (Number.isFinite(item?.matchedAnkiNoteId)) return item.matchedAnkiNoteId;
  return null;
}

async function handleAnkiVerifySynced() {
  const ankiSettings = await Store.getAnkiSettings();
  const items = await Store.getSavedItems();
  const tracked = items.filter(
    (item) => item.syncedToAnki === true && getTrackedAnkiNoteId(item) !== null
  );
  const unsynced = ankiSettings.deckName
    ? items.filter((item) => !item.syncedToAnki || item.ankiStatus === 'unsynced')
    : [];

  if (tracked.length === 0 && unsynced.length === 0) {
    return { ok: true, checked: 0, resetCount: 0, scannedUnsynced: 0, matchedCount: 0 };
  }

  let missingItemIds = [];
  if (tracked.length > 0) {
    const noteIds = Array.from(new Set(tracked.map((item) => getTrackedAnkiNoteId(item))));
    const infos = await ankiInvoke('notesInfo', { notes: noteIds }, ankiSettings.url);
    const existingIds = new Set();
    for (const info of Array.isArray(infos) ? infos : []) {
      if (info && Number.isFinite(info.noteId)) {
        existingIds.add(info.noteId);
      }
    }

    missingItemIds = tracked
      .filter((item) => !existingIds.has(getTrackedAnkiNoteId(item)))
      .map((item) => item.id);

    if (missingItemIds.length > 0) {
      await Store.markItemsUnsynced(missingItemIds);
    }
  } else if (unsynced.length > 0) {
    // Fast single reachability check before scanning unsynced items.
    await ankiInvoke('version', {}, ankiSettings.url);
  }

  // Strictly read-only duplicate scan on unsynced bookmarks (never calls addNote).
  const matchedResults = [];
  if (unsynced.length > 0) {
    const checkedTargets = new Map();
    for (const item of unsynced) {
      const normTarget = normalizeAnkiText(item.baseForm || item.target);
      if (!normTarget) continue;

      let match;
      if (checkedTargets.has(normTarget)) {
        match = checkedTargets.get(normTarget);
      } else {
        match = await findExistingNoteInParentDeck(item, ankiSettings);
        checkedTargets.set(normTarget, match);
      }

      if (match) {
        matchedResults.push({
          id: item.id,
          ankiStatus: 'exists',
          ankiNoteId: null,
          matchedAnkiNoteId: match.noteId
        });
      }
    }

    if (matchedResults.length > 0) {
      await Store.markItemsSynced(matchedResults);
    }
  }

  return {
    ok: true,
    checked: tracked.length,
    resetCount: missingItemIds.length,
    scannedUnsynced: unsynced.length,
    matchedCount: matchedResults.length
  };
}

async function handleAnkiSyncItems(message) {
  const ankiSettings = await Store.getAnkiSettings();
  if (!ankiSettings.deckName) {
    return {
      ok: false,
      error: 'Select an Anki deck in Settings first.'
    };
  }

  const allItems = await Store.getSavedItems();
  const targetId = String(message?.itemId || '').trim();
  const targetIds = Array.isArray(message?.itemIds)
    ? new Set(message.itemIds.map((id) => String(id || '').trim()).filter(Boolean))
    : null;
  const forceAdd = Boolean(message?.forceAdd);
  const queue = targetId
    ? allItems.filter((item) => item.id === targetId)
    : targetIds && targetIds.size > 0
      ? allItems.filter((item) => targetIds.has(item.id) && (forceAdd || !item.syncedToAnki))
      : allItems.filter((item) => !item.syncedToAnki);

  if (queue.length === 0) {
    return {
      ok: true,
      added: 0,
      skippedDuplicates: 0,
      failed: 0,
      errors: []
    };
  }

  const decks = await ankiInvoke('deckNames', {}, ankiSettings.url);
  if (Array.isArray(decks) && !decks.includes(ankiSettings.deckName)) {
    return {
      ok: false,
      error: `Deck "${ankiSettings.deckName}" was not found in Anki. Refresh decks in Settings.`
    };
  }

  await ensureAnkiModel(ankiSettings);

  let added = 0;
  let skippedDuplicates = 0;
  let failed = 0;
  const errors = [];
  const syncedResults = [];
  const ensuredDecks = new Set();
  const batchAddedTargets = new Map();

  for (const item of queue) {
    const targetDeck = Store.resolveAnkiTargetDeck(ankiSettings, item.source);
    let itemForPayload = item;
    if (
      item.type === 'phrase' &&
      !item.phraseTranslation &&
      item.sentence &&
      normalizeAnkiText(item.target) !== normalizeAnkiText(item.sentence)
    ) {
      try {
        const phraseRes = await fetchFallbackTranslation(item.target, 'ru', 'en');
        if (phraseRes?.ok && phraseRes.translation) {
          itemForPayload = { ...item, phraseTranslation: phraseRes.translation };
        }
      } catch {
        // Leave phraseTranslation empty if fallback translation fails.
      }
    }
    const note = buildAnkiNotePayload(itemForPayload, ankiSettings, targetDeck, forceAdd);
    const normTarget = normalizeAnkiText(item.baseForm || item.target);

    try {
      if (!forceAdd) {
        if (normTarget && batchAddedTargets.has(normTarget)) {
          skippedDuplicates += 1;
          syncedResults.push({
            id: item.id,
            ankiStatus: 'exists',
            ankiNoteId: null,
            matchedAnkiNoteId: batchAddedTargets.get(normTarget)
          });
          continue;
        }

        const existingMatch = await findExistingNoteInParentDeck(item, ankiSettings);
        if (existingMatch) {
          skippedDuplicates += 1;
          syncedResults.push({
            id: item.id,
            ankiStatus: 'exists',
            ankiNoteId: null,
            matchedAnkiNoteId: existingMatch.noteId
          });
          continue;
        }
      }

      if (!ensuredDecks.has(targetDeck)) {
        await ankiInvoke('createDeck', { deck: targetDeck }, ankiSettings.url);
        ensuredDecks.add(targetDeck);
      }
      const noteId = await ankiInvoke('addNote', { note }, ankiSettings.url);
      if (normTarget) {
        batchAddedTargets.set(normTarget, noteId);
      }
      added += 1;
      syncedResults.push({
        id: item.id,
        ankiNoteId: noteId,
        matchedAnkiNoteId: null,
        ankiStatus: 'synced'
      });
    } catch (err) {
      const msg = String(err?.ankiError || err?.message || err);
      if (/duplicate/i.test(msg)) {
        skippedDuplicates += 1;
        syncedResults.push({ id: item.id, ankiStatus: 'exists', ankiNoteId: null });
      } else {
        failed += 1;
        errors.push(`${item.baseForm || item.target}: ${msg}`);
      }
    }
  }

  if (syncedResults.length > 0) {
    await Store.markItemsSynced(syncedResults);
  }

  return {
    ok: true,
    added,
    skippedDuplicates,
    failed,
    errors
  };
}

async function handleAnkiDeleteNote(message) {
  const ankiSettings = await Store.getAnkiSettings();
  const targetId = String(message?.itemId || '').trim();
  const targetIds = Array.isArray(message?.itemIds)
    ? new Set(message.itemIds.map((id) => String(id || '').trim()).filter(Boolean))
    : null;
  const allItems = await Store.getSavedItems();
  const matchedItems = targetId
    ? allItems.filter((entry) => entry.id === targetId)
    : targetIds && targetIds.size > 0
      ? allItems.filter((entry) => targetIds.has(entry.id))
      : [];

  if (matchedItems.length === 0) {
    return {
      ok: false,
      error: targetIds ? 'No matching bookmarks found.' : 'Bookmark not found.'
    };
  }

  const noteIdsToDelete = [];
  const seenNoteIds = new Set();
  for (const item of matchedItems) {
    let noteId = getTrackedAnkiNoteId(item);
    if (noteId === null && ankiSettings.deckName) {
      const match = await findExistingNoteInParentDeck(item, ankiSettings);
      if (match && Number.isFinite(match.noteId)) {
        noteId = match.noteId;
      }
    }
    if (noteId !== null && !seenNoteIds.has(noteId)) {
      seenNoteIds.add(noteId);
      noteIdsToDelete.push(noteId);
    }
  }

  if (noteIdsToDelete.length > 0) {
    await ankiInvoke('deleteNotes', { notes: noteIdsToDelete }, ankiSettings.url);
  }

  await Store.markItemsUnsynced(matchedItems.map((entry) => entry.id));
  const verify = await handleAnkiVerifySynced().catch(() => null);

  return {
    ok: true,
    deletedCount: noteIdsToDelete.length,
    deletedNoteId: noteIdsToDelete.length > 0 ? noteIdsToDelete[0] : null,
    verify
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

  if (message.type === 'WRAP_EPISODE' || message.type === 'GEMINI_WRAP_EPISODE') {
    handleGeminiWrapEpisode(message, sender)
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (message.type === 'ANKI_CHECK') {
    handleAnkiCheck(message)
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (message.type === 'ANKI_ENSURE_MODEL') {
    Store.getAnkiSettings()
      .then((ankiSettings) => ensureAnkiModel(ankiSettings))
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (message.type === 'ANKI_SYNC_ITEMS') {
    handleAnkiSyncItems(message)
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (message.type === 'ANKI_REORGANIZE_DECKS') {
    handleAnkiReorganizeDecks()
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (message.type === 'ANKI_VERIFY_SYNCED') {
    handleAnkiVerifySynced()
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  if (message.type === 'ANKI_DELETE_NOTE') {
    handleAnkiDeleteNote(message)
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }

  return false;
});

chrome.runtime?.onInstalled?.addListener(() => {
  (async () => {
    try {
      const settings = await Store.getAnkiSettings();
      const modelName = String(settings?.modelName || 'WatchBuddy').trim() || 'WatchBuddy';
      const models = await ankiInvoke('modelNames', {}, settings.url);
      if (Array.isArray(models) && models.includes(modelName)) {
        await ensureAnkiModel(settings);
      }
    } catch {
      // Silently ignore if Anki Desktop is closed during install/reload.
    }
  })();
});
