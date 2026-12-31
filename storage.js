(() => {
  'use strict';

  const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
  const PRESET_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
  const CUSTOM_MODEL_SENTINEL = '__custom__';
  const MAX_EPISODE_SESSIONS = 20;
  const MAX_SESSION_TURNS = 40; // 20 user + model Q&A pairs
  const MAX_TRASH_ITEMS = 100;
  const MAX_WRAPPED_URLS = 50;

  const DEFAULT_ANKI_SETTINGS = {
    url: 'http://127.0.0.1:8765',
    deckName: '',
    subdeckName: 'WatchBuddy',
    splitSubdeckByContext: false,
    modelName: 'WatchBuddy',
    showSentenceOnFront: true,
    enableTts: true
  };

  const KEYS = {
    THEME: 'wb_theme',
    SHOW_EDGE_TAB: 'wb_show_edge_tab',
    EDGE_TAB_TOP_PCT: 'wb_edge_tab_top_pct',
    SEEK_ON_STEP: 'wb_seek_on_step',
    GEMINI_API_KEY: 'wb_gemini_api_key',
    GEMINI_MODEL: 'wb_gemini_model',
    GEMINI_CUSTOM_MODEL: 'wb_gemini_custom_model',
    SHOW_BIBLES: 'wb_show_bibles',
    ACTIVE_BIBLE_ID: 'wb_active_bible_id',
    EPISODE_SESSIONS: 'wb_episode_sessions',
    SAVED_ITEMS: 'savedItems',
    TRASH_ITEMS: 'deletedItems',
    ANKI_SETTINGS: 'ankiSettings'
  };

  function getArea() {
    return chrome?.storage?.local || null;
  }

  function storageGet(keys) {
    return new Promise((resolve) => {
      const area = getArea();
      if (!area) {
        resolve({});
        return;
      }
      try {
        area.get(keys, (result) => {
          if (chrome.runtime?.lastError) {
            resolve({});
            return;
          }
          resolve(result || {});
        });
      } catch {
        resolve({});
      }
    });
  }

  function storageSet(items) {
    return new Promise((resolve, reject) => {
      const area = getArea();
      if (!area) {
        reject(new Error('chrome.storage.local unavailable'));
        return;
      }
      try {
        area.set(items, () => {
          if (chrome.runtime?.lastError) {
            reject(new Error(chrome.runtime.lastError.message || 'Storage write failed'));
            return;
          }
          resolve();
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  function normalizeEpisodeUrl(rawUrl) {
    const raw = String(rawUrl || '').trim();
    if (!raw) return 'unknown-episode';

    try {
      const url = new URL(raw);
      const host = url.hostname.replace(/^www\./i, '').toLowerCase();

      // YouTube: keep only origin + pathname + ?v=...
      if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
        const videoId =
          host === 'youtu.be'
            ? url.pathname.replace(/^\/+/, '').split('/')[0]
            : url.searchParams.get('v');
        if (videoId) {
          return `${url.origin}${url.pathname}?v=${videoId}`;
        }
      }

      // Strip noisy playback/tracking parameters and hash
      const noisyParams = new Set(['t', 'time', 'list', 'index', 'pp', 'start', 'fbclid', 'gclid']);
      const cleanParams = new URLSearchParams();
      for (const [k, v] of url.searchParams.entries()) {
        const lk = k.toLowerCase();
        if (noisyParams.has(lk) || lk.startsWith('utm_')) continue;
        cleanParams.append(k, v);
      }
      cleanParams.sort();
      const qs = cleanParams.toString();
      return `${url.origin}${url.pathname}${qs ? `?${qs}` : ''}`;
    } catch {
      return raw.split('#')[0];
    }
  }

  function resolveEffectiveModel(modelPreset, customModel) {
    if (modelPreset === CUSTOM_MODEL_SENTINEL) {
      const trimmed = String(customModel || '').trim();
      return trimmed || DEFAULT_MODEL;
    }
    const preset = String(modelPreset || '').trim();
    return preset || DEFAULT_MODEL;
  }

  function hashSubtitleTextFNV1a(normalized) {
    const FNV_OFFSET = 0xcbf29ce484222325n;
    const FNV_PRIME = 0x100000001b3n;
    const FNV_MASK = 0xffffffffffffffffn;
    let hash = FNV_OFFSET;
    for (let i = 0; i < normalized.length; i += 1) {
      hash ^= BigInt(normalized.charCodeAt(i));
      hash = (hash * FNV_PRIME) & FNV_MASK;
    }
    return hash.toString(16).padStart(16, '0');
  }

  function computeSubtitleFingerprint(cues) {
    if (!Array.isArray(cues) || cues.length === 0) return '';
    const parts = [];
    for (let i = 0; i < cues.length; i += 1) {
      const raw = typeof cues[i] === 'string' ? cues[i] : cues[i]?.text;
      if (typeof raw !== 'string' || !raw) continue;
      const cleaned = stripStressMarks(raw)
        .replace(/\{[^}]*\}/g, ' ')
        .replace(/<[^>]+>/g, ' ')
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned) parts.push(cleaned);
    }
    if (parts.length === 0) return '';
    return `sub:${hashSubtitleTextFNV1a(parts.join(' '))}`;
  }

  function normalizeWrappedKey(rawKey) {
    if (typeof rawKey !== 'string') return '';
    const trimmed = rawKey.trim();
    if (!trimmed) return '';
    if (/^sub:/i.test(trimmed)) {
      const hex = trimmed.slice(4).trim().toLowerCase();
      return hex ? `sub:${hex}` : '';
    }
    if (/^url:/i.test(trimmed)) {
      const rest = trimmed.slice(4).trim();
      if (!rest) return '';
      const norm = normalizeEpisodeUrl(rest);
      return norm ? `url:${norm}` : '';
    }
    return normalizeEpisodeUrl(trimmed);
  }

  function sanitizeWrappedUrls(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const cleaned = [];
    for (const rawKey of list) {
      const norm = normalizeWrappedKey(rawKey);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      cleaned.push(norm);
    }
    return cleaned.slice(-MAX_WRAPPED_URLS);
  }

  function isEpisodeWrapped(bible, { episodeKey = '', pageUrl = '' } = {}) {
    const list = Array.isArray(bible?.wrappedUrls) ? bible.wrappedUrls : [];
    if (list.length === 0) return false;

    const cleanKey = normalizeWrappedKey(episodeKey);
    if (cleanKey.startsWith('sub:')) {
      return list.includes(cleanKey);
    }
    if (cleanKey.startsWith('url:')) {
      const rawUrl = cleanKey.slice(4);
      return list.includes(cleanKey) || Boolean(rawUrl && list.includes(rawUrl));
    }

    const normUrl = normalizeEpisodeUrl(pageUrl || cleanKey);
    if (!normUrl) return false;
    return list.includes(normUrl) || list.includes(`url:${normUrl}`);
  }

  function incrementEpisodeLabel(label) {
    const trimmed = String(label || '').trim();
    if (!trimmed) return '';
    const match = trimmed.match(/^(.*?)(\d+)$/);
    if (!match) return trimmed;
    const prefix = match[1];
    const digits = match[2];
    const nextNum = String(Number(digits) + 1);
    const padded =
      digits.length > 1 && digits.startsWith('0')
        ? nextNum.padStart(digits.length, '0')
        : nextNum;
    return `${prefix}${padded}`;
  }

  function sanitizeShowBibles(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter((item) => item && typeof item.id === 'string' && typeof item.name === 'string')
      .map((item) => ({
        id: item.id,
        name: item.name.trim() || 'Untitled Show',
        content: typeof item.content === 'string' ? item.content : '',
        currentEpisode: typeof item.currentEpisode === 'string' ? item.currentEpisode.trim() : '',
        wrappedUrls: sanitizeWrappedUrls(item.wrappedUrls),
        lastWrappedEpisodeKey:
          typeof item.lastWrappedEpisodeKey === 'string'
            ? normalizeWrappedKey(item.lastWrappedEpisodeKey)
            : '',
        previousContent: typeof item.previousContent === 'string' ? item.previousContent : '',
        previousEpisode: typeof item.previousEpisode === 'string' ? item.previousEpisode.trim() : '',
        updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now()
      }));
  }

  function normalizeTheme(value) {
    return value === 'paper' || value === 'paper-warm' ? 'paper' : 'slate';
  }

  function clampEdgeTabTopPct(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 50;
    return Math.min(92, Math.max(8, num));
  }

  async function getSettings() {
    const raw = await storageGet([
      KEYS.THEME,
      KEYS.SHOW_EDGE_TAB,
      KEYS.EDGE_TAB_TOP_PCT,
      KEYS.SEEK_ON_STEP,
      KEYS.GEMINI_API_KEY,
      KEYS.GEMINI_MODEL,
      KEYS.GEMINI_CUSTOM_MODEL,
      KEYS.SHOW_BIBLES,
      KEYS.ACTIVE_BIBLE_ID
    ]);

    const theme = normalizeTheme(raw[KEYS.THEME]);
    const showEdgeTab = raw[KEYS.SHOW_EDGE_TAB] !== false;
    const edgeTabTopPct = clampEdgeTabTopPct(raw[KEYS.EDGE_TAB_TOP_PCT]);
    const seekOnStep = raw[KEYS.SEEK_ON_STEP] === true;
    const apiKey = String(raw[KEYS.GEMINI_API_KEY] || '').trim();
    const modelPreset = String(raw[KEYS.GEMINI_MODEL] || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
    const customModel = String(raw[KEYS.GEMINI_CUSTOM_MODEL] || '').trim();
    const showBibles = sanitizeShowBibles(raw[KEYS.SHOW_BIBLES]);
    let activeBibleId = String(raw[KEYS.ACTIVE_BIBLE_ID] || '').trim();

    if (activeBibleId && !showBibles.some((b) => b.id === activeBibleId)) {
      activeBibleId = '';
    }

    return {
      theme,
      showEdgeTab,
      edgeTabTopPct,
      seekOnStep,
      apiKey,
      modelPreset,
      customModel,
      effectiveModel: resolveEffectiveModel(modelPreset, customModel),
      showBibles,
      activeBibleId
    };
  }

  async function saveSettings(partial = {}) {
    const payload = {};
    if (partial.theme !== undefined) {
      payload[KEYS.THEME] = normalizeTheme(partial.theme);
    }
    if (partial.showEdgeTab !== undefined) {
      payload[KEYS.SHOW_EDGE_TAB] = Boolean(partial.showEdgeTab);
    }
    if (partial.edgeTabTopPct !== undefined) {
      payload[KEYS.EDGE_TAB_TOP_PCT] = clampEdgeTabTopPct(partial.edgeTabTopPct);
    }
    if (partial.seekOnStep !== undefined) {
      payload[KEYS.SEEK_ON_STEP] = Boolean(partial.seekOnStep);
    }
    if (partial.apiKey !== undefined) {
      payload[KEYS.GEMINI_API_KEY] = String(partial.apiKey || '').trim();
    }
    if (partial.modelPreset !== undefined) {
      payload[KEYS.GEMINI_MODEL] = String(partial.modelPreset || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
    }
    if (partial.customModel !== undefined) {
      payload[KEYS.GEMINI_CUSTOM_MODEL] = String(partial.customModel || '').trim();
    }
    if (partial.showBibles !== undefined) {
      payload[KEYS.SHOW_BIBLES] = sanitizeShowBibles(partial.showBibles);
    }
    if (partial.activeBibleId !== undefined) {
      payload[KEYS.ACTIVE_BIBLE_ID] = String(partial.activeBibleId || '').trim();
    }
    if (Object.keys(payload).length > 0) {
      await storageSet(payload);
    }
  }

  async function getActiveShowBible() {
    const settings = await getSettings();
    if (!settings.activeBibleId) return null;
    return settings.showBibles.find((b) => b.id === settings.activeBibleId) || null;
  }

  function makeBibleId() {
    return `sb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  async function upsertShowBible({
    id,
    name,
    content,
    currentEpisode,
    wrappedUrls,
    lastWrappedEpisodeKey,
    previousContent,
    previousEpisode
  }) {
    const settings = await getSettings();
    const list = settings.showBibles.slice();
    const cleanName = String(name || '').trim() || 'Untitled Show';
    const cleanContent = typeof content === 'string' ? content : '';
    const now = Date.now();

    let savedId = id && typeof id === 'string' ? id : '';
    const existingIdx = savedId ? list.findIndex((b) => b.id === savedId) : -1;

    if (existingIdx >= 0) {
      const existing = list[existingIdx];
      list[existingIdx] = {
        ...existing,
        name: cleanName,
        content: cleanContent,
        currentEpisode:
          currentEpisode !== undefined
            ? String(currentEpisode || '').trim()
            : existing.currentEpisode || '',
        wrappedUrls:
          wrappedUrls !== undefined
            ? sanitizeWrappedUrls(wrappedUrls)
            : sanitizeWrappedUrls(existing.wrappedUrls),
        lastWrappedEpisodeKey:
          lastWrappedEpisodeKey !== undefined
            ? normalizeWrappedKey(lastWrappedEpisodeKey)
            : existing.lastWrappedEpisodeKey || '',
        previousContent:
          previousContent !== undefined
            ? typeof previousContent === 'string'
              ? previousContent
              : ''
            : existing.previousContent || '',
        previousEpisode:
          previousEpisode !== undefined
            ? String(previousEpisode || '').trim()
            : existing.previousEpisode || '',
        updatedAt: now
      };
    } else {
      savedId = savedId || makeBibleId();
      list.push({
        id: savedId,
        name: cleanName,
        content: cleanContent,
        currentEpisode: currentEpisode !== undefined ? String(currentEpisode || '').trim() : '',
        wrappedUrls: wrappedUrls !== undefined ? sanitizeWrappedUrls(wrappedUrls) : [],
        lastWrappedEpisodeKey:
          lastWrappedEpisodeKey !== undefined ? normalizeWrappedKey(lastWrappedEpisodeKey) : '',
        previousContent:
          previousContent !== undefined && typeof previousContent === 'string'
            ? previousContent
            : '',
        previousEpisode: previousEpisode !== undefined ? String(previousEpisode || '').trim() : '',
        updatedAt: now
      });
    }

    await storageSet({
      [KEYS.SHOW_BIBLES]: list,
      [KEYS.ACTIVE_BIBLE_ID]: savedId
    });

    return list.find((b) => b.id === savedId) || null;
  }

  async function undoLastWrap(id) {
    if (!id) return { restored: false, bible: null };
    const settings = await getSettings();
    const list = settings.showBibles.slice();
    const idx = list.findIndex((b) => b.id === id);
    if (idx < 0) return { restored: false, bible: null };

    const target = list[idx];
    if (!target.previousContent) {
      return { restored: false, bible: target };
    }

    const undoKey = normalizeWrappedKey(target.lastWrappedEpisodeKey || '');
    const nextWrappedUrls = undoKey
      ? sanitizeWrappedUrls(target.wrappedUrls).filter((entry) => {
          if (entry === undoKey) return false;
          if (undoKey.startsWith('url:') && entry === undoKey.slice(4)) return false;
          return true;
        })
      : sanitizeWrappedUrls(target.wrappedUrls);

    const updated = {
      ...target,
      content: target.previousContent,
      currentEpisode: target.previousEpisode,
      wrappedUrls: nextWrappedUrls,
      lastWrappedEpisodeKey: '',
      previousContent: '',
      previousEpisode: '',
      updatedAt: Date.now()
    };
    list[idx] = updated;
    await storageSet({ [KEYS.SHOW_BIBLES]: list });
    return { restored: true, bible: updated };
  }

  async function deleteShowBible(id) {
    if (!id) return;
    const settings = await getSettings();
    const nextList = settings.showBibles.filter((b) => b.id !== id);
    const nextActiveId = settings.activeBibleId === id ? '' : settings.activeBibleId;
    await storageSet({
      [KEYS.SHOW_BIBLES]: nextList,
      [KEYS.ACTIVE_BIBLE_ID]: nextActiveId
    });
  }

  async function getEpisodeSession(normalizedUrl) {
    const key = normalizedUrl || 'unknown-episode';
    const raw = await storageGet([KEYS.EPISODE_SESSIONS]);
    const sessions = raw[KEYS.EPISODE_SESSIONS];
    if (!sessions || typeof sessions !== 'object' || !sessions[key]) {
      return { turns: [], updatedAt: 0 };
    }
    const entry = sessions[key];
    const turns = Array.isArray(entry.turns) ? entry.turns : [];
    return {
      turns,
      updatedAt: Number.isFinite(entry.updatedAt) ? entry.updatedAt : 0
    };
  }

  async function saveEpisodeSession(normalizedUrl, session) {
    const key = normalizedUrl || 'unknown-episode';
    const raw = await storageGet([KEYS.EPISODE_SESSIONS]);
    const sessions =
      raw[KEYS.EPISODE_SESSIONS] && typeof raw[KEYS.EPISODE_SESSIONS] === 'object'
        ? { ...raw[KEYS.EPISODE_SESSIONS] }
        : {};

    // Strictly keep text-only turns capped at MAX_SESSION_TURNS
    const rawTurns = Array.isArray(session?.turns) ? session.turns : [];
    const turns = rawTurns
      .filter((t) => t && (t.role === 'user' || t.role === 'model') && typeof t.text === 'string')
      .map((t) => ({
        role: t.role,
        text: t.text,
        displayQuestion: typeof t.displayQuestion === 'string' ? t.displayQuestion : undefined,
        focusedSpan: typeof t.focusedSpan === 'string' ? t.focusedSpan : undefined,
        fullLine: typeof t.fullLine === 'string' ? t.fullLine : undefined,
        sentenceTranslation:
          typeof t.sentenceTranslation === 'string' ? t.sentenceTranslation : undefined,
        source: typeof t.source === 'string' ? t.source : undefined,
        timestamp: typeof t.timestamp === 'string' ? t.timestamp : undefined
      }))
      .slice(-MAX_SESSION_TURNS);

    sessions[key] = {
      turns,
      updatedAt: Date.now()
    };

    // Cap stored episodes at MAX_EPISODE_SESSIONS (LRU by updatedAt)
    const keys = Object.keys(sessions);
    if (keys.length > MAX_EPISODE_SESSIONS) {
      keys
        .sort((a, b) => (sessions[a]?.updatedAt || 0) - (sessions[b]?.updatedAt || 0))
        .slice(0, keys.length - MAX_EPISODE_SESSIONS)
        .forEach((oldKey) => {
          delete sessions[oldKey];
        });
    }

    await storageSet({ [KEYS.EPISODE_SESSIONS]: sessions });
    return sessions[key];
  }

  async function clearEpisodeSession(normalizedUrl) {
    const key = normalizedUrl || 'unknown-episode';
    const raw = await storageGet([KEYS.EPISODE_SESSIONS]);
    const sessions =
      raw[KEYS.EPISODE_SESSIONS] && typeof raw[KEYS.EPISODE_SESSIONS] === 'object'
        ? { ...raw[KEYS.EPISODE_SESSIONS] }
        : {};
    if (key in sessions) {
      delete sessions[key];
      await storageSet({ [KEYS.EPISODE_SESSIONS]: sessions });
    }
  }

  // ---------------------------------------------------------------------------
  // Universal Saved Words & Phrases Vault (Anki-ready for v0.2.1)
  // ---------------------------------------------------------------------------
  function stripStressMarks(str) {
    return String(str || '').replace(/[\u0301\u0300\u0341]/g, '');
  }

  function normalizeMatchText(str) {
    return stripStressMarks(str).trim().replace(/\s+/g, ' ').toLowerCase();
  }

  function normalizeWordMatchKey(str) {
    return stripStressMarks(str)
      .replace(/^[\s"'«»„“()\[\].,!?;:—–\-…]+|[\s"'«»„“()\[\].,!?;:—–\-…]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
      .replace(/ё/g, 'е');
  }

  function normalizeSentenceMatchKey(str) {
    return stripStressMarks(str)
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function makeSavedItemId() {
    return `sv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function sanitizeSavedItem(raw) {
    const item = {
      id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : makeSavedItemId(),
      type: raw?.type === 'word' ? 'word' : 'phrase',
      target: String(raw?.target || '').trim(),
      baseForm: String(raw?.baseForm || '').trim(),
      pos: String(raw?.pos || '').trim().toLowerCase(),
      formNote: String(raw?.formNote || '').trim(),
      definition: String(raw?.definition || '').trim(),
      aiNote: String(raw?.aiNote || '').trim(),
      sentence: String(raw?.sentence || '').trim(),
      sentenceTranslation: String(raw?.sentenceTranslation || '').trim(),
      phraseTranslation: String(raw?.phraseTranslation || '').trim(),
      source: String(raw?.source || '').trim() || 'General Russian',
      timestamp: String(raw?.timestamp || '').trim(),
      savedAt: Number.isFinite(raw?.savedAt) ? raw.savedAt : Date.now(),
      syncedToAnki: Boolean(raw?.syncedToAnki)
    };
    if (Number.isFinite(raw?.ankiNoteId)) {
      item.ankiNoteId = raw.ankiNoteId;
    } else if (typeof raw?.ankiNoteId === 'string' && raw.ankiNoteId.trim()) {
      item.ankiNoteId = raw.ankiNoteId.trim();
    } else if (raw?.ankiNoteId === null) {
      item.ankiNoteId = null;
    }
    if (Number.isFinite(raw?.matchedAnkiNoteId)) {
      item.matchedAnkiNoteId = raw.matchedAnkiNoteId;
    } else if (typeof raw?.matchedAnkiNoteId === 'string' && raw.matchedAnkiNoteId.trim()) {
      item.matchedAnkiNoteId = raw.matchedAnkiNoteId.trim();
    } else if (raw?.matchedAnkiNoteId === null) {
      item.matchedAnkiNoteId = null;
    }
    if (
      raw?.ankiStatus === 'exists' ||
      raw?.ankiStatus === 'synced' ||
      raw?.ankiStatus === 'unsynced'
    ) {
      item.ankiStatus = raw.ankiStatus;
    }
    return item;
  }

  // ---------------------------------------------------------------------------
  // v0.2.2: AnkiConnect Settings & Sync State
  // ---------------------------------------------------------------------------
  function sanitizeAnkiDeckSegment(raw, fallback = 'General Russian') {
    const cleaned = String(raw || '')
      .replace(/::+/g, ' ')
      .replace(/["']/g, '')
      .replace(/\s+/g, ' ')
      .replace(/^:+|:+$/g, '')
      .trim();
    return cleaned || fallback;
  }

  function resolveAnkiBaseDeck(ankiSettings) {
    const parent = String(ankiSettings?.deckName || '').trim();
    if (!parent) return '';
    const sub = sanitizeAnkiDeckSegment(ankiSettings?.subdeckName || '', '');
    if (!sub || parent === sub || parent.endsWith(`::${sub}`)) {
      return parent;
    }
    return `${parent}::${sub}`;
  }

  function resolveAnkiTargetDeck(ankiSettings, source = '') {
    const baseDeck = resolveAnkiBaseDeck(ankiSettings);
    if (!baseDeck) return '';
    if (!ankiSettings?.splitSubdeckByContext) {
      return baseDeck;
    }
    const ctx = sanitizeAnkiDeckSegment(source, 'General Russian');
    return baseDeck.endsWith(`::${ctx}`) ? baseDeck : `${baseDeck}::${ctx}`;
  }

  function sanitizeAnkiSettings(raw) {
    const rawUrl = String(raw?.url || '').trim().replace(/\/+$/, '');
    const deckName = String(raw?.deckName || '').trim();
    const subdeckName =
      typeof raw?.subdeckName === 'string'
        ? sanitizeAnkiDeckSegment(raw.subdeckName, '')
        : DEFAULT_ANKI_SETTINGS.subdeckName;
    const splitSubdeckByContext =
      typeof raw?.splitSubdeckByContext === 'boolean'
        ? raw.splitSubdeckByContext
        : DEFAULT_ANKI_SETTINGS.splitSubdeckByContext;
    const modelName = String(raw?.modelName || '').trim() || DEFAULT_ANKI_SETTINGS.modelName;
    const showSentenceOnFront =
      typeof raw?.showSentenceOnFront === 'boolean'
        ? raw.showSentenceOnFront
        : DEFAULT_ANKI_SETTINGS.showSentenceOnFront;
    const enableTts =
      typeof raw?.enableTts === 'boolean'
        ? raw.enableTts
        : DEFAULT_ANKI_SETTINGS.enableTts;

    return {
      url: rawUrl || DEFAULT_ANKI_SETTINGS.url,
      deckName,
      subdeckName,
      splitSubdeckByContext,
      modelName,
      showSentenceOnFront,
      enableTts
    };
  }

  async function getAnkiSettings() {
    const raw = await storageGet([KEYS.ANKI_SETTINGS]);
    return sanitizeAnkiSettings(raw[KEYS.ANKI_SETTINGS]);
  }

  async function saveAnkiSettings(partial = {}) {
    const current = await getAnkiSettings();
    const next = sanitizeAnkiSettings({
      ...current,
      ...(partial && typeof partial === 'object' ? partial : {})
    });
    await storageSet({ [KEYS.ANKI_SETTINGS]: next });
    return next;
  }

  async function markItemsSynced(results) {
    const list = Array.isArray(results) ? results : [];
    const lookup = new Map();
    for (const entry of list) {
      if (typeof entry === 'string') {
        const id = entry.trim();
        if (id) lookup.set(id, {});
      } else if (entry && typeof entry === 'object' && typeof entry.id === 'string') {
        const id = entry.id.trim();
        if (id) lookup.set(id, entry);
      }
    }
    if (lookup.size === 0) {
      return getSavedItems();
    }

    const items = await getSavedItems();
    let changed = false;
    const nextItems = items.map((item) => {
      if (!lookup.has(item.id)) return item;
      const info = lookup.get(item.id);
      const nextStatus = info?.ankiStatus === 'exists' ? 'exists' : 'synced';
      const updated = { ...item, syncedToAnki: true, ankiStatus: nextStatus };
      if (Number.isFinite(info?.ankiNoteId)) {
        updated.ankiNoteId = info.ankiNoteId;
      } else if (typeof info?.ankiNoteId === 'string' && info.ankiNoteId.trim()) {
        updated.ankiNoteId = info.ankiNoteId.trim();
      } else if (info?.ankiNoteId === null) {
        updated.ankiNoteId = null;
      }
      if (Number.isFinite(info?.matchedAnkiNoteId)) {
        updated.matchedAnkiNoteId = info.matchedAnkiNoteId;
      } else if (typeof info?.matchedAnkiNoteId === 'string' && info.matchedAnkiNoteId.trim()) {
        updated.matchedAnkiNoteId = info.matchedAnkiNoteId.trim();
      } else if (info?.matchedAnkiNoteId === null) {
        updated.matchedAnkiNoteId = null;
      }
      if (
        !item.syncedToAnki ||
        item.ankiStatus !== updated.ankiStatus ||
        updated.ankiNoteId !== item.ankiNoteId ||
        updated.matchedAnkiNoteId !== item.matchedAnkiNoteId
      ) {
        changed = true;
      }
      return updated;
    });

    if (changed) {
      await storageSet({ [KEYS.SAVED_ITEMS]: nextItems });
    }
    return nextItems;
  }

  async function markItemsUnsynced(ids) {
    const idSet = new Set(
      (Array.isArray(ids) ? ids : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    );
    const items = await getSavedItems();
    if (idSet.size === 0) {
      return { resetCount: 0, items };
    }

    let resetCount = 0;
    const nextItems = items.map((item) => {
      if (!idSet.has(item.id)) return item;
      if (
        item.syncedToAnki ||
        item.ankiNoteId !== null ||
        item.matchedAnkiNoteId != null ||
        item.ankiStatus !== 'unsynced'
      ) {
        resetCount += 1;
        return {
          ...item,
          syncedToAnki: false,
          ankiNoteId: null,
          matchedAnkiNoteId: null,
          ankiStatus: 'unsynced'
        };
      }
      return item;
    });

    if (resetCount > 0) {
      await storageSet({ [KEYS.SAVED_ITEMS]: nextItems });
    }
    return { resetCount, items: nextItems };
  }

  function findSavedItemMatch(items, candidate) {
    if (!Array.isArray(items) || !candidate) return null;
    const candType = candidate?.type === 'word' ? 'word' : 'phrase';
    const candPrimary = normalizeMatchText(candidate?.baseForm || candidate?.target);
    const candTarget = normalizeMatchText(candidate?.target);
    const candSentence = normalizeMatchText(candidate?.sentence);
    const candAi = normalizeMatchText(candidate?.aiNote);

    if (!candPrimary && !candTarget) return null;

    return (
      items.find((item) => {
        if (!item || typeof item !== 'object') return false;
        if (item.type !== candType) return false;
        if (normalizeMatchText(item.sentence) !== candSentence) return false;

        const itemPrimary = normalizeMatchText(item.baseForm || item.target);
        const itemTarget = normalizeMatchText(item.target);
        const textMatches =
          (candPrimary && itemPrimary === candPrimary) ||
          (candTarget && itemTarget === candTarget);
        if (!textMatches) return false;

        const itemAi = normalizeMatchText(item.aiNote);
        if (candAi) {
          return itemAi === candAi;
        }
        return !itemAi;
      }) || null
    );
  }

  async function getSavedItems() {
    const raw = await storageGet([KEYS.SAVED_ITEMS]);
    const list = Array.isArray(raw[KEYS.SAVED_ITEMS]) ? raw[KEYS.SAVED_ITEMS] : [];
    return list
      .filter((item) => {
        if (!item || typeof item !== 'object') return false;
        const target = String(item.target || '').trim();
        const baseForm = String(item.baseForm || '').trim();
        return Boolean(target || baseForm);
      })
      .map(sanitizeSavedItem)
      .sort((a, b) => b.savedAt - a.savedAt);
  }

  async function saveItem(rawItem) {
    const items = await getSavedItems();
    const sanitized = sanitizeSavedItem(rawItem);
    if (!sanitized.target && !sanitized.baseForm) {
      return { saved: false, item: null, duplicate: false };
    }

    const existing = findSavedItemMatch(items, sanitized);
    if (existing) {
      return { saved: true, item: existing, duplicate: true };
    }

    const nextItems = [sanitized, ...items];
    await storageSet({ [KEYS.SAVED_ITEMS]: nextItems });
    return { saved: true, item: sanitized, duplicate: false };
  }

  async function enrichUnsyncedSavedItem({ focusSpan = '', lemma = '', aiNote, sentence = '' } = {}) {
    const cleanNote = String(aiNote || '').trim();
    if (!cleanNote) return { updated: false, item: null };

    const keys = new Set();
    const focusKey = normalizeWordMatchKey(focusSpan);
    const lemmaKey = normalizeWordMatchKey(lemma);
    if (focusKey) keys.add(focusKey);
    if (lemmaKey) keys.add(lemmaKey);

    const items = await getSavedItems();

    // Whole-line enrichment path when no Focus chip is set
    if (keys.size === 0) {
      const sentenceKey = normalizeSentenceMatchKey(sentence);
      if (!sentenceKey) return { updated: false, item: null };

      const matches = items.filter((item) => {
        if (!item || item.syncedToAnki || item.type !== 'phrase') return false;
        return (
          normalizeSentenceMatchKey(item.target) === sentenceKey &&
          normalizeSentenceMatchKey(item.sentence) === sentenceKey
        );
      });
      if (matches.length === 0) return { updated: false, item: null };

      const chosen = matches[0];
      const existingNote = String(chosen.aiNote || '').trim();
      const existingNorm = normalizeMatchText(existingNote);
      const incomingNorm = normalizeMatchText(cleanNote);
      if (existingNorm && (existingNorm === incomingNorm || existingNorm.includes(incomingNorm))) {
        return { updated: false, item: chosen };
      }

      const nextNote = existingNote ? `${existingNote}\n\n${cleanNote}` : cleanNote;
      const updatedItem = { ...chosen, aiNote: nextNote };
      const nextItems = items.map((item) => (item.id === chosen.id ? updatedItem : item));
      await storageSet({ [KEYS.SAVED_ITEMS]: nextItems });
      return { updated: true, item: updatedItem };
    }

    const matches = items.filter((item) => {
      if (!item || item.syncedToAnki) return false;
      const targetKey = normalizeWordMatchKey(item.target);
      const baseKey = normalizeWordMatchKey(item.baseForm);
      return (targetKey && keys.has(targetKey)) || (baseKey && keys.has(baseKey));
    });
    if (matches.length === 0) return { updated: false, item: null };

    const cleanSentence = normalizeMatchText(sentence);
    const chosen =
      (cleanSentence &&
        matches.find((item) => normalizeMatchText(item.sentence) === cleanSentence)) ||
      matches[0];

    if (String(chosen.aiNote || '').trim() === cleanNote) {
      return { updated: false, item: chosen };
    }

    const updatedItem = { ...chosen, aiNote: cleanNote };
    const nextItems = items.map((item) => (item.id === chosen.id ? updatedItem : item));
    await storageSet({ [KEYS.SAVED_ITEMS]: nextItems });
    return { updated: true, item: updatedItem };
  }

  function sanitizeDeletedItem(raw) {
    return {
      ...sanitizeSavedItem(raw),
      deletedAt: Number.isFinite(raw?.deletedAt) ? raw.deletedAt : Date.now()
    };
  }

  async function getDeletedItems() {
    const raw = await storageGet([KEYS.TRASH_ITEMS]);
    const list = Array.isArray(raw[KEYS.TRASH_ITEMS]) ? raw[KEYS.TRASH_ITEMS] : [];
    return list
      .filter((item) => {
        if (!item || typeof item !== 'object') return false;
        const target = String(item.target || '').trim();
        const baseForm = String(item.baseForm || '').trim();
        return Boolean(target || baseForm);
      })
      .map(sanitizeDeletedItem)
      .sort((a, b) => b.deletedAt - a.deletedAt);
  }

  async function removeSavedItem(id, { moveToTrash = true } = {}) {
    const cleanId = String(id || '').trim();
    if (!cleanId) return false;
    const items = await getSavedItems();
    const removed = items.find((item) => item.id === cleanId);
    if (!removed) {
      return false;
    }
    const nextItems = items.filter((item) => item.id !== cleanId);
    if (moveToTrash) {
      const deleted = await getDeletedItems();
      const trashed = { ...removed, deletedAt: Date.now() };
      const nextDeleted = [trashed, ...deleted.filter((item) => item.id !== cleanId)].slice(
        0,
        MAX_TRASH_ITEMS
      );
      await storageSet({
        [KEYS.SAVED_ITEMS]: nextItems,
        [KEYS.TRASH_ITEMS]: nextDeleted
      });
    } else {
      await storageSet({ [KEYS.SAVED_ITEMS]: nextItems });
    }
    return true;
  }

  async function removeSavedItems(ids, { moveToTrash = true } = {}) {
    const idSet = new Set(
      (Array.isArray(ids) ? ids : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    );
    if (idSet.size === 0) return { removedCount: 0 };

    const items = await getSavedItems();
    const removed = items.filter((item) => idSet.has(item.id));
    if (removed.length === 0) {
      return { removedCount: 0 };
    }

    const nextItems = items.filter((item) => !idSet.has(item.id));
    if (moveToTrash) {
      const deleted = await getDeletedItems();
      const now = Date.now();
      const trashed = removed.map((item) => ({ ...item, deletedAt: now }));
      const nextDeleted = [
        ...trashed,
        ...deleted.filter((item) => !idSet.has(item.id))
      ].slice(0, MAX_TRASH_ITEMS);
      await storageSet({
        [KEYS.SAVED_ITEMS]: nextItems,
        [KEYS.TRASH_ITEMS]: nextDeleted
      });
    } else {
      await storageSet({ [KEYS.SAVED_ITEMS]: nextItems });
    }
    return { removedCount: removed.length };
  }

  async function restoreDeletedItem(id) {
    const cleanId = String(id || '').trim();
    if (!cleanId) return { restored: false, item: null };
    const deleted = await getDeletedItems();
    const found = deleted.find((item) => item.id === cleanId);
    if (!found) {
      return { restored: false, item: null };
    }
    const nextDeleted = deleted.filter((item) => item.id !== cleanId);
    const restoredItem = sanitizeSavedItem(found);
    const saved = await getSavedItems();
    const nextSaved = findSavedItemMatch(saved, restoredItem) ? saved : [restoredItem, ...saved];
    await storageSet({
      [KEYS.SAVED_ITEMS]: nextSaved,
      [KEYS.TRASH_ITEMS]: nextDeleted
    });
    return { restored: true, item: restoredItem };
  }

  async function permanentlyDeleteItem(id) {
    const cleanId = String(id || '').trim();
    if (!cleanId) return false;
    const deleted = await getDeletedItems();
    const nextDeleted = deleted.filter((item) => item.id !== cleanId);
    if (nextDeleted.length === deleted.length) {
      return false;
    }
    await storageSet({ [KEYS.TRASH_ITEMS]: nextDeleted });
    return true;
  }

  async function clearDeletedItems() {
    await storageSet({ [KEYS.TRASH_ITEMS]: [] });
  }

  async function toggleSavedItem(rawItem) {
    const items = await getSavedItems();
    const existing = findSavedItemMatch(items, rawItem);
    if (existing) {
      await removeSavedItem(existing.id);
      return { saved: false, removedId: existing.id, item: existing };
    }
    const result = await saveItem(rawItem);
    return { saved: Boolean(result.saved), item: result.item };
  }

  function getSavedItemSources(items) {
    const list = Array.isArray(items) ? items : [];
    const counts = new Map();
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const name = String(item.source || '').trim() || 'General Russian';
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => {
        if (a.name === 'General Russian') return -1;
        if (b.name === 'General Russian') return 1;
        return a.name.localeCompare(b.name);
      });
  }

  function filterSavedItems(items, { filterType = 'all', source = '', query = '' } = {}) {
    const list = Array.isArray(items) ? items : [];
    const cleanSource = String(source || '').trim();
    const q = normalizeMatchText(query);

    return list.filter((item) => {
      if (!item || typeof item !== 'object') return false;
      if (filterType === 'word' && item.type !== 'word') return false;
      if (filterType === 'phrase' && item.type !== 'phrase') return false;
      if (cleanSource) {
        const itemSource = String(item.source || '').trim() || 'General Russian';
        if (itemSource !== cleanSource) return false;
      }
      if (!q) return true;

      const haystack = [
        item.target,
        item.baseForm,
        item.definition,
        item.sentence,
        item.sentenceTranslation,
        item.phraseTranslation,
        item.aiNote,
        item.source,
        item.pos,
        item.formNote
      ];
      return haystack.some((field) => normalizeMatchText(field).includes(q));
    });
  }

  globalThis.WatchBuddyStorage = {
    DEFAULT_MODEL,
    PRESET_MODELS,
    CUSTOM_MODEL_SENTINEL,
    DEFAULT_ANKI_SETTINGS,
    KEYS,
    normalizeEpisodeUrl,
    computeSubtitleFingerprint,
    normalizeWrappedKey,
    isEpisodeWrapped,
    resolveEffectiveModel,
    getSettings,
    saveSettings,
    getActiveShowBible,
    upsertShowBible,
    undoLastWrap,
    deleteShowBible,
    incrementEpisodeLabel,
    getEpisodeSession,
    saveEpisodeSession,
    clearEpisodeSession,
    stripStressMarks,
    normalizeWordMatchKey,
    normalizeSentenceMatchKey,
    getSavedItems,
    saveItem,
    enrichUnsyncedSavedItem,
    removeSavedItem,
    removeSavedItems,
    getDeletedItems,
    restoreDeletedItem,
    permanentlyDeleteItem,
    clearDeletedItems,
    findSavedItemMatch,
    toggleSavedItem,
    getSavedItemSources,
    filterSavedItems,
    getAnkiSettings,
    saveAnkiSettings,
    sanitizeAnkiDeckSegment,
    resolveAnkiBaseDeck,
    resolveAnkiTargetDeck,
    markItemsSynced,
    markItemsUnsynced
  };
})();
