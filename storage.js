(() => {
  'use strict';

  const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
  const PRESET_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
  const CUSTOM_MODEL_SENTINEL = '__custom__';
  const MAX_EPISODE_SESSIONS = 20;
  const MAX_SESSION_TURNS = 40; // 20 user + model Q&A pairs

  const KEYS = {
    THEME: 'wb_theme',
    GEMINI_API_KEY: 'wb_gemini_api_key',
    GEMINI_MODEL: 'wb_gemini_model',
    GEMINI_CUSTOM_MODEL: 'wb_gemini_custom_model',
    SHOW_BIBLES: 'wb_show_bibles',
    ACTIVE_BIBLE_ID: 'wb_active_bible_id',
    EPISODE_SESSIONS: 'wb_episode_sessions'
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

  function sanitizeShowBibles(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter((item) => item && typeof item.id === 'string' && typeof item.name === 'string')
      .map((item) => ({
        id: item.id,
        name: item.name.trim() || 'Untitled Show',
        content: typeof item.content === 'string' ? item.content : '',
        updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now()
      }));
  }

  function normalizeTheme(value) {
    return value === 'paper' || value === 'paper-warm' ? 'paper' : 'slate';
  }

  async function getSettings() {
    const raw = await storageGet([
      KEYS.THEME,
      KEYS.GEMINI_API_KEY,
      KEYS.GEMINI_MODEL,
      KEYS.GEMINI_CUSTOM_MODEL,
      KEYS.SHOW_BIBLES,
      KEYS.ACTIVE_BIBLE_ID
    ]);

    const theme = normalizeTheme(raw[KEYS.THEME]);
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

  async function upsertShowBible({ id, name, content }) {
    const settings = await getSettings();
    const list = settings.showBibles.slice();
    const cleanName = String(name || '').trim() || 'Untitled Show';
    const cleanContent = typeof content === 'string' ? content : '';
    const now = Date.now();

    let savedId = id && typeof id === 'string' ? id : '';
    const existingIdx = savedId ? list.findIndex((b) => b.id === savedId) : -1;

    if (existingIdx >= 0) {
      list[existingIdx] = {
        ...list[existingIdx],
        name: cleanName,
        content: cleanContent,
        updatedAt: now
      };
    } else {
      savedId = savedId || makeBibleId();
      list.push({
        id: savedId,
        name: cleanName,
        content: cleanContent,
        updatedAt: now
      });
    }

    await storageSet({
      [KEYS.SHOW_BIBLES]: list,
      [KEYS.ACTIVE_BIBLE_ID]: savedId
    });

    return list.find((b) => b.id === savedId) || null;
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

  globalThis.WatchBuddyStorage = {
    DEFAULT_MODEL,
    PRESET_MODELS,
    CUSTOM_MODEL_SENTINEL,
    KEYS,
    normalizeEpisodeUrl,
    resolveEffectiveModel,
    getSettings,
    saveSettings,
    getActiveShowBible,
    upsertShowBible,
    deleteShowBible,
    getEpisodeSession,
    saveEpisodeSession,
    clearEpisodeSession
  };
})();
