(() => {
  'use strict';

  if (window.__watchBuddyLoaded) return;
  window.__watchBuddyLoaded = true;

  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------
  const STORAGE_KEY_THEME = 'wb_theme';
  const STORAGE_KEY_SHOW_EDGE_TAB = 'wb_show_edge_tab';
  const STORAGE_KEY_EDGE_TAB_TOP_PCT = 'wb_edge_tab_top_pct';
  const STORAGE_KEY_SEEK_ON_STEP = 'wb_seek_on_step';
  const STEP_SEEK_DEBOUNCE_MS = 250;
  const STORAGE_KEY_SHOW_BIBLES = 'wb_show_bibles';
  const STORAGE_KEY_ACTIVE_BIBLE = 'wb_active_bible_id';
  const EDGE_TAB_IDLE_MS = 2500;
  const DEFAULT_THEME = 'slate';
  const DEFAULT_FOCUSED_PROMPT = 'Explain the focused phrase in this sentence.';
  const MAX_BUFFER_LINES = 15;
  const REACTION_BUFFER_SEC = 0.5;
  const DOM_SYNC_WINDOW_SEC = 5;
  const REWIND_THRESHOLD_SEC = 2;
  const SCRUB_JUMP_THRESHOLD_SEC = 20;
  const PROGRESSIVE_MERGE_SEC = 8;
  const CAPTURE_THROTTLE_MS = 80;
  const TOKEN_REGEX = /([\p{L}\p{N}]+(?:['’\-–][\p{L}\p{N}]+)*)/gu;

  const NO_TRACK_MESSAGE = 'No text track detected — screenshot will be sent to your buddy';
  const TRANSLATING_MESSAGE = 'Translating…';
  const TRANSLATOR_UNAVAILABLE_MESSAGE = 'Local translator unavailable';

  const SOURCE_LABELS = {
    timedtext: 'Full track',
    vtt: 'Full track',
    youtube: 'YouTube',
    track: 'Track',
    dom: 'Overlay',
    manual: 'Manual'
  };

  const GENERIC_CAPTION_SELECTORS = [
    '.vjs-text-track-cue',
    '.vjs-text-track-display',
    '.plyr__caption',
    '.plyr__captions',
    '.jw-text-track-cue',
    '.jw-text-track-container',
    '.shaka-text-container',
    '.bmpui-ui-subtitle-overlay',
    '.art-subtitle',
    '.dplayer-subtitle',
    '.mejs__captions-text',
    '.fluid_subtitles_container',
    '.fp-captions',
    '[data-testid*="subtitle"]',
    '[data-testid*="caption"]',
    '[class*="subtitle-text"]',
    '[class*="caption-text"]',
    '[class*="subtitle-cue"]',
    '[class*="caption-cue"]',
    '[class*="subtitle-overlay"]',
    '[class*="caption-overlay"]',
    '[class*="subtitles-container"]',
    '[class*="subtitle-container"]'
  ];

  // ---------------------------------------------------------------------------
  // SVG Icons
  // ---------------------------------------------------------------------------
  const ICONS = {
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    wrap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="m9 10 2 2 4-4"/></svg>',
    reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7z"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>',
    chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>',
    restore: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/></svg>',
    rightArrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>',
    removeFromBox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 4h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2"/><path d="M14 14 4 4"/><path d="M12 4H4v8"/></svg>',
    chevronLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
    chevronRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>'
  };

  const Store = globalThis.WatchBuddyStorage;
  const STARTER_BIBLE_TEMPLATE = `## Premise & Setting\n- \n\n## Cast\n- \n\n## Episode Log\n- \n\n## Dub Glossary & Recurring Terms\n- `;

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  let currentTheme = DEFAULT_THEME;
  let isOpen = false;
  let activeVideo = null;
  let pausedByExtension = false;
  let theaterState = null; // { video, styleAttr }
  let hostEl = null;
  let shadow = null;
  let refs = null;
  let toastTimer = null;
  let activeBibleName = 'General Russian';
  let activeBibleRecord = null;
  let lastNudgeCheckAt = 0;
  let isGeminiLoading = false;
  let isWrappingEpisode = false;
  let isWrapPopoverOpen = false;
  let isWrapHelpPinned = false;
  let wrapPopoverMode = 'normal'; // 'normal' | 'early' | 'already-wrapped' | 'mismatch' | 'no-context'
  let wrapPendingFullTranscript = false;
  let lastWrapFullTranscript = false;
  let currentEpisodeKey = '';
  let wrapPendingIsRewrap = false;
  let lastWrapIsRewrap = false;
  let apiStatusTimer = null;
  let sessionLoadedForUrl = '';
  let isSettingsOpen = false;
  let activeSettingsTab = 'general';
  let isNotebookOpen = false;
  let isNotebookEditing = false;
  let notebookCopyTimer = null;
  let isContextMenuOpen = false;
  let hasPlayedIntro = false;
  let introTimer = null;
  let stylesheetReady = false;
  let stylesheetCallbacks = [];
  let editingBibleId = null;
  let isBibleDeleteConfirmOpen = false;
  const styledSelectControllers = [];
  let settingsState = {
    theme: DEFAULT_THEME,
    showEdgeTab: true,
    edgeTabTopPct: 50,
    seekOnStep: false,
    apiKey: '',
    modelPreset: Store?.DEFAULT_MODEL || 'gemini-3.5-flash-lite',
    customModel: '',
    showBibles: [],
    activeBibleId: ''
  };
  let edgeTabIdleTimer = null;
  let lastEdgeMouseWakeAt = 0;
  let openedViaEdgeTab = false;
  let suppressOutsideClickUntil = 0;
  let isDraggingEdgeTab = false;
  let edgeTabDidDrag = false;
  let suppressEdgeTabClick = false;
  let edgeTabDragStartY = 0;
  let edgeTabDragStartCenterY = 0;
  let ankiSettingsState = {
    ...(Store?.DEFAULT_ANKI_SETTINGS || {
      url: 'http://127.0.0.1:8765',
      deckName: '',
      modelName: 'WatchBuddy',
      showSentenceOnFront: true,
      enableTts: true
    })
  };
  let drawerAnkiDecks = [];
  let isCheckingDrawerAnki = false;

  // Phase 2: Subtitle buffer & SPA state
  let lastUrl = location.href;
  let fullTrackCues = null; // { cues: [{ text, time, endTime, source }], source, url, lang }
  let manualEntries = []; // [{ text, time, source: 'manual' }]
  let subtitleBuffer = []; // live DOM fallback buffer: [{ text, time, source }]
  let displayedLine = null; // { text, time, source } | null
  let activeTrackCueIndex = -1;
  let stepSeekTimer = null;
  let pendingStepSeekTarget = null;
  let pendingSeekWaitPromise = null;
  let holdPausedUntil = 0;
  let suppressNextSpaceKeyUp = false;
  let suppressSpaceKeyUpTimer = null;
  let manualOverride = false;
  let isManualOpen = false;
  let isBufferOpen = false;
  let isSubtitleCollapsed = false;
  let lastObservedTime = 0;
  let captureTimer = null;
  let mutationObserver = null;
  const observedVideos = new WeakSet();
  const observedTracks = new WeakSet();

  // Phase 2: Local translation state
  const translationCache = new Map(); // normalizedText -> { text, provider }
  let translationReqId = 0;
  let onDeviceTranslatorPromise = null;

  // Phase 3: Token selection & dictionary card state
  let currentRawLine = '';
  let currentTokens = []; // [{ idx, text, startOffset, endOffset, el }]
  let isDraggingTokens = false;
  let dragStartIdx = -1;
  let dragEndIdx = -1;
  let selectionRange = null; // { start, end } | null
  let focusedSpan = '';
  let suppressNextClearClick = false;
  const dictCache = new Map(); // word.toLowerCase() -> response
  let dictReqId = 0;
  let activeDictResult = null;

  // v0.2.0: Universal Saved Vault state (Anki-ready)
  let savedItemsCache = [];
  let deletedItemsCache = [];
  let isVaultOpen = false;
  let isTrashModalOpen = false;
  let isConfirmingClearTrash = false;
  let isSyncConfirmOpen = false;
  let isSyncConfirmAnchored = false;
  let activeSyncTriggerEl = null;
  let syncCloseTimer = null;
  let pendingSyncItemIds = null; // null = sync all unsynced, array = selected batch
  let pendingAnkiDeleteItemIds = [];
  let isAnkiDeleteAnchored = false;
  let activeAnkiDeleteTriggerEl = null;
  let suppressVaultScrollClose = false;
  let ankiDeleteCloseTimer = null;
  let selectedBatchIds = [];
  let selectedBatchUnsyncedIds = [];
  let selectedBatchSyncedIds = [];
  let vaultFilterType = 'all'; // 'all' | 'word' | 'phrase'
  let vaultSourceFilter = ''; // '' = all contexts
  let isVaultSourceMenuOpen = false;
  let isAnkiSyncing = false;
  let vaultSearchQuery = '';
  const expandedVaultIds = new Set();
  let episodeAssistantReplies = []; // [{ focus, focusSpan, fullLine, subtitleText, normalizedSubtitle, timestamp, replyText }]

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------
  function truncate(text, maxLen) {
    const clean = text.trim().replace(/\s+/g, ' ');
    return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
  }

  function formatTimestamp(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) {
      return '00:00';
    }
    const total = Math.floor(seconds);
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const mm = String(mins).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function normalizeTheme(value) {
    return value === 'paper' || value === 'paper-warm' ? 'paper' : 'slate';
  }

  function getFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function isInsideHost(node) {
    if (!hostEl || !node) return false;
    const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    return Boolean(el && hostEl.contains(el));
  }

  // ---------------------------------------------------------------------------
  // Theme persistence & sync
  // ---------------------------------------------------------------------------
  function saveTheme(theme) {
    try {
      if (!chrome?.storage?.local) return;
      chrome.storage.local.set({ [STORAGE_KEY_THEME]: theme }, () => {
        void chrome.runtime?.lastError;
      });
    } catch {
      // Ignore storage errors in restricted frames.
    }
  }

  function applyTheme(theme, persist = false) {
    currentTheme = normalizeTheme(theme);
    settingsState.theme = currentTheme;
    if (refs?.root) {
      refs.root.dataset.theme = currentTheme;
    }
    if (refs?.themeButtons) {
      for (const [themeId, btn] of Object.entries(refs.themeButtons)) {
        const isActive = currentTheme === themeId;
        btn.classList.toggle('wb-active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
      }
    }
    if (persist) {
      saveTheme(currentTheme);
    }
  }

  let badgeClearTimer = null;
  let badgeRevealTimer = null;
  let suppressBadgeSyncUntil = 0;

  function applyBadgeName(name) {
    const clean = String(name || '').trim();
    const isGeneral = !clean || clean === 'General Russian';
    activeBibleName = isGeneral ? 'General Russian' : clean;
    if (refs?.bearBtn) {
      refs.bearBtn.title = isGeneral
        ? 'Switch context (General Russian)'
        : `Switch context (Active: ${activeBibleName})`;
    }
    if (refs?.badge && refs?.badgeText) {
      if (badgeClearTimer) {
        clearTimeout(badgeClearTimer);
        badgeClearTimer = null;
      }
      if (isGeneral) {
        refs.badge.classList.add('wb-badge-minimal');
        if (isNotebookOpen) {
          setNotebookOpen(false);
        }
        badgeClearTimer = setTimeout(() => {
          badgeClearTimer = null;
          if (activeBibleName === 'General Russian' && refs?.badgeText) {
            refs.badgeText.textContent = '';
          }
        }, 210);
      } else {
        refs.badgeText.textContent = activeBibleName;
        if (refs.notebookBtn) {
          refs.notebookBtn.title = `Open Show Notebook: ${activeBibleName}`;
        }
        // Let layout register text before expanding so left-to-right pull animates smoothly
        requestAnimationFrame(() => {
          if (activeBibleName !== 'General Russian' && refs?.badge) {
            refs.badge.classList.remove('wb-badge-minimal');
          }
        });
      }
    }
  }

  function resolveActiveBibleRecordFromStorage(showBibles, activeId) {
    if (!activeId || !Array.isArray(showBibles)) return null;
    return showBibles.find((b) => b && b.id === activeId) || null;
  }

  function resolveActiveBibleFromStorage(showBibles, activeId) {
    return resolveActiveBibleRecordFromStorage(showBibles, activeId)?.name || 'General Russian';
  }

  function getCurrentEpisodeKey() {
    if (fullTrackCues && !fullTrackCues.isChunked && fullTrackCues.fingerprint) {
      return fullTrackCues.fingerprint;
    }
    const normalizedUrl = Store?.normalizeEpisodeUrl
      ? Store.normalizeEpisodeUrl(location.href)
      : location.href;
    return normalizedUrl ? `url:${normalizedUrl}` : '';
  }

  function isCurrentEpisodeWrapped(bible = activeBibleRecord) {
    if (!bible) return false;
    const episodeKey = getCurrentEpisodeKey();
    if (Store?.isEpisodeWrapped) {
      return Store.isEpisodeWrapped(bible, { episodeKey, pageUrl: location.href });
    }
    const list = Array.isArray(bible.wrappedUrls) ? bible.wrappedUrls : [];
    return Boolean(episodeKey && list.includes(episodeKey));
  }

  function computeTrackFingerprint(cues) {
    if (!Store?.computeSubtitleFingerprint || !Array.isArray(cues) || cues.length === 0) {
      return '';
    }
    return Store.computeSubtitleFingerprint(cues);
  }

  function handleTrackEpisodeChange(video = activeVideo) {
    const nextKey = getCurrentEpisodeKey();
    if (!nextKey || nextKey === currentEpisodeKey) return;
    const switched = Boolean(currentEpisodeKey);
    currentEpisodeKey = nextKey;
    lastNudgeCheckAt = 0;
    if (switched) {
      if (isWrapPopoverOpen) {
        setWrapPopoverOpen(false);
      }
      if (refs?.wrapBtn) {
        refs.wrapBtn.classList.remove('wb-wrap-nudge');
      }
    }
    updateWrapNudge(video || activeVideo);
  }

  function updateWrapNudge(video = activeVideo) {
    if (!refs?.wrapBtn) return;
    const hasShowBible = Boolean(activeBibleRecord);
    refs.wrapBtn.hidden = !hasShowBible;
    if (!hasShowBible) {
      refs.wrapBtn.classList.remove('wb-wrap-nudge');
      refs.wrapBtn.title = 'Wrap Episode (Update Show Bible)';
      refs.wrapBtn.setAttribute('aria-label', refs.wrapBtn.title);
      return;
    }

    if (isWrapPopoverOpen) {
      return;
    }

    const alreadyWrapped = isCurrentEpisodeWrapped(activeBibleRecord);
    const duration = Number(video?.duration);
    const currentTime = Number(video?.currentTime);
    const shouldNudge = Boolean(
      !alreadyWrapped &&
        Number.isFinite(duration) &&
        duration > 300 &&
        Number.isFinite(currentTime) &&
        currentTime / duration >= 0.9
    );

    refs.wrapBtn.classList.toggle('wb-wrap-nudge', shouldNudge);
    const tip = shouldNudge
      ? 'Episode almost done — click to wrap & update Show Bible'
      : 'Wrap Episode (Update Show Bible)';
    refs.wrapBtn.title = tip;
    refs.wrapBtn.setAttribute('aria-label', tip);
  }

  function loadInitialSettings() {
    try {
      if (!chrome?.storage?.local) return;
      chrome.storage.local.get(
        [
          STORAGE_KEY_THEME,
          STORAGE_KEY_SHOW_EDGE_TAB,
          STORAGE_KEY_EDGE_TAB_TOP_PCT,
          STORAGE_KEY_SEEK_ON_STEP,
          STORAGE_KEY_SHOW_BIBLES,
          STORAGE_KEY_ACTIVE_BIBLE
        ],
        (result) => {
          if (chrome.runtime?.lastError) return;
          applyTheme(normalizeTheme(result?.[STORAGE_KEY_THEME]), false);
          settingsState.showEdgeTab = result?.[STORAGE_KEY_SHOW_EDGE_TAB] !== false;
          if (refs?.edgeTabToggle) {
            refs.edgeTabToggle.checked = settingsState.showEdgeTab;
          }
          settingsState.edgeTabTopPct = clampEdgeTabTopPct(result?.[STORAGE_KEY_EDGE_TAB_TOP_PCT]);
          applyEdgeTabPosition(settingsState.edgeTabTopPct);
          settingsState.seekOnStep = result?.[STORAGE_KEY_SEEK_ON_STEP] === true;
          applySeekOnStepUI();
          activeBibleRecord = resolveActiveBibleRecordFromStorage(
            result?.[STORAGE_KEY_SHOW_BIBLES],
            result?.[STORAGE_KEY_ACTIVE_BIBLE]
          );
          applyBadgeName(activeBibleRecord?.name || 'General Russian');
          updateWrapNudge(activeVideo);
          syncEdgeTabVisibility();
        }
      );
      refreshSavedItemsCache();
    } catch {
      // Restricted iframe context; keep defaults.
    }
  }

  function refreshActiveBibleBadge() {
    try {
      if (!chrome?.storage?.local) return;
      chrome.storage.local.get([STORAGE_KEY_SHOW_BIBLES, STORAGE_KEY_ACTIVE_BIBLE], (result) => {
        if (chrome.runtime?.lastError) return;
        activeBibleRecord = resolveActiveBibleRecordFromStorage(
          result?.[STORAGE_KEY_SHOW_BIBLES],
          result?.[STORAGE_KEY_ACTIVE_BIBLE]
        );
        applyBadgeName(activeBibleRecord?.name || 'General Russian');
        updateWrapNudge(activeVideo);
        if (isNotebookOpen && !isNotebookEditing) {
          renderNotebookSheet();
        }
      });
    } catch {
      // Ignore restricted context.
    }
  }

  try {
    chrome?.storage?.onChanged?.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      if (changes[STORAGE_KEY_THEME]) {
        applyTheme(changes[STORAGE_KEY_THEME].newValue, false);
      }
      if (changes[STORAGE_KEY_SHOW_EDGE_TAB]) {
        settingsState.showEdgeTab = changes[STORAGE_KEY_SHOW_EDGE_TAB].newValue !== false;
        if (refs?.edgeTabToggle) {
          refs.edgeTabToggle.checked = settingsState.showEdgeTab;
        }
        syncEdgeTabVisibility();
      }
      if (changes[STORAGE_KEY_EDGE_TAB_TOP_PCT]) {
        settingsState.edgeTabTopPct = clampEdgeTabTopPct(
          changes[STORAGE_KEY_EDGE_TAB_TOP_PCT].newValue
        );
        applyEdgeTabPosition(settingsState.edgeTabTopPct);
      }
      if (changes[STORAGE_KEY_SEEK_ON_STEP]) {
        setSeekOnStep(changes[STORAGE_KEY_SEEK_ON_STEP].newValue === true, false);
      }
      if (changes[STORAGE_KEY_SHOW_BIBLES] || changes[STORAGE_KEY_ACTIVE_BIBLE]) {
        if (!isContextMenuOpen && Date.now() >= suppressBadgeSyncUntil) {
          refreshActiveBibleBadge();
        }
        if (isSettingsOpen) {
          refreshSettingsSheet();
        }
      }
      if (Store?.KEYS?.ANKI_SETTINGS && changes[Store.KEYS.ANKI_SETTINGS] && isSettingsOpen) {
        refreshSettingsSheet();
      }
      if (
        (Store?.KEYS?.SAVED_ITEMS && changes[Store.KEYS.SAVED_ITEMS]) ||
        (Store?.KEYS?.TRASH_ITEMS && changes[Store.KEYS.TRASH_ITEMS])
      ) {
        refreshSavedItemsCache();
      }
    });
  } catch {
    // Ignore if storage API is unavailable.
  }

  // ---------------------------------------------------------------------------
  // Video discovery
  // ---------------------------------------------------------------------------
  function isVisibleVideo(video) {
    return isElementVisible(video);
  }

  function findActiveVideo() {
    const videos = Array.from(document.querySelectorAll('video'));
    if (videos.length === 0) return null;

    // 1. Currently playing video
    const playing = videos.filter((v) => !v.paused && !v.ended && v.readyState >= 2);
    if (playing.length === 1) return playing[0];
    if (playing.length > 1) {
      return playing.sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return rb.width * rb.height - ra.width * ra.height;
      })[0];
    }

    // 2. Previously tracked video if still connected
    if (activeVideo && activeVideo.isConnected) {
      return activeVideo;
    }

    // 3. Largest visible video element
    const visible = videos.filter(isVisibleVideo);
    if (visible.length > 0) {
      return visible.sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return rb.width * rb.height - ra.width * ra.height;
      })[0];
    }

    return videos[0];
  }

  // ---------------------------------------------------------------------------
  // Phase 2: 3-Tier Spoiler-Locked Subtitle Capture
  // ---------------------------------------------------------------------------
  function normalizeSubtitleText(raw) {
    if (typeof raw !== 'string') return '';
    return raw
      .replace(/\{[^}]*\}/g, ' ') // strip SSA/ASS override tags
      .replace(/<[^>]+>/g, ' ') // strip HTML / VTT inline tags
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function normalizeSubtitleForMatch(raw) {
    const base = normalizeSubtitleText(raw);
    if (!base) return '';
    return base
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isInteractiveControl(el) {
    if (!(el instanceof Element)) return false;
    return Boolean(
      el.closest(
        'button, a, input, select, textarea, label, [role="button"], [role="menuitem"], [role="option"], [role="menu"], [role="listbox"]'
      )
    );
  }

  function isCaptionNodeVisible(el) {
    if (!isElementVisible(el)) return false;
    try {
      const style = window.getComputedStyle(el);
      if (!style) return true;
      if (style.display === 'none') return false;
      if (style.visibility === 'hidden' || style.visibility === 'collapse') return false;
      const opacity = parseFloat(style.opacity);
      if (Number.isFinite(opacity) && opacity <= 0.05) return false;
    } catch {
      return true;
    }
    return true;
  }

  function resetSubtitleStateForNavigation() {
    fullTrackCues = null;
    manualEntries = [];
    subtitleBuffer = [];
    displayedLine = null;
    activeTrackCueIndex = -1;
    holdPausedUntil = 0;
    cancelPendingStepSeek();
    manualOverride = false;
    lastObservedTime = 0;
    translationCache.clear();
    translationReqId += 1;
    clearTokenSelection();
    if (refs && isOpen) {
      renderCurrentLine(null);
      updateMetaAndBufferUI();
    }
    sessionLoadedForUrl = '';
    episodeAssistantReplies = [];
    currentEpisodeKey = '';
    lastNudgeCheckAt = 0;
    setWrapPopoverOpen(false);
    hideMismatchBanner();
    updateWrapNudge(activeVideo);
    if (refs?.messages) {
      refs.messages.replaceChildren();
    }
  }

  function checkSpaNavigation() {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      resetSubtitleStateForNavigation();
    }
  }

  // ---------------------------------------------------------------------------
  // Phase 2 Upgrade: Full-Track Parsers & Dynamic Spoiler-Locked Slicing
  // ---------------------------------------------------------------------------
  function parseTimecode(raw) {
    if (typeof raw !== 'string') return NaN;
    const cleaned = raw.trim().replace(',', '.');
    const parts = cleaned.split(':').map(Number);
    if (parts.some((n) => !Number.isFinite(n))) return NaN;
    if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    }
    return NaN;
  }

  function dedupeAndSortCues(rawCues) {
    const sorted = rawCues
      .filter((c) => c && c.text && Number.isFinite(c.time) && c.time >= 0)
      .sort((a, b) => a.time - b.time || (a.endTime || 0) - (b.endTime || 0));

    const result = [];
    for (const cue of sorted) {
      const prev = result[result.length - 1];
      if (prev) {
        if (prev.text === cue.text && Math.abs(cue.time - prev.time) <= 2) {
          if ((cue.endTime || 0) > (prev.endTime || 0)) {
            prev.endTime = cue.endTime;
          }
          continue;
        }
        if (
          Math.abs(cue.time - prev.time) <= 1.2 &&
          cue.text.startsWith(prev.text)
        ) {
          prev.text = cue.text;
          if ((cue.endTime || 0) > (prev.endTime || 0)) {
            prev.endTime = cue.endTime;
          }
          continue;
        }
      }
      result.push(cue);
    }
    return result;
  }

  function parseYouTubeJson3(body) {
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      return [];
    }
    const events = Array.isArray(data?.events) ? data.events : [];
    const cues = [];
    for (const ev of events) {
      if (!Array.isArray(ev?.segs)) continue;
      const joined = ev.segs.map((s) => (typeof s?.utf8 === 'string' ? s.utf8 : '')).join('');
      const text = normalizeSubtitleText(joined);
      if (!text) continue;
      const startMs = Number(ev.tStartMs);
      if (!Number.isFinite(startMs) || startMs < 0) continue;
      const durMs = Number(ev.dDurationMs);
      const time = startMs / 1000;
      const endTime = Number.isFinite(durMs) && durMs > 0 ? (startMs + durMs) / 1000 : time;
      cues.push({ text, time, endTime, source: 'timedtext' });
    }
    return dedupeAndSortCues(cues);
  }

  function parseYouTubeXml(body) {
    let doc;
    try {
      doc = new DOMParser().parseFromString(body, 'text/xml');
    } catch {
      return [];
    }
    const cues = [];

    // Classic <text start="sec" dur="sec">
    const textNodes = doc.getElementsByTagName('text');
    for (let i = 0; i < textNodes.length; i += 1) {
      const node = textNodes[i];
      const text = normalizeSubtitleText(node.textContent || '');
      const start = parseFloat(node.getAttribute('start') || '');
      const dur = parseFloat(node.getAttribute('dur') || '0');
      if (!text || !Number.isFinite(start) || start < 0) continue;
      const endTime = Number.isFinite(dur) && dur > 0 ? start + dur : start;
      cues.push({ text, time: start, endTime, source: 'timedtext' });
    }

    // Modern timedtext srv3 <p t="ms" d="ms">
    if (cues.length === 0) {
      const pNodes = doc.getElementsByTagName('p');
      for (let i = 0; i < pNodes.length; i += 1) {
        const node = pNodes[i];
        const text = normalizeSubtitleText(node.textContent || '');
        const tMs = parseFloat(node.getAttribute('t') || '');
        const dMs = parseFloat(node.getAttribute('d') || '0');
        if (!text || !Number.isFinite(tMs) || tMs < 0) continue;
        const time = tMs / 1000;
        const endTime = Number.isFinite(dMs) && dMs > 0 ? (tMs + dMs) / 1000 : time;
        cues.push({ text, time, endTime, source: 'timedtext' });
      }
    }

    return dedupeAndSortCues(cues);
  }

  function parseVttOrSrt(body, source = 'vtt') {
    const blocks = String(body || '')
      .replace(/^\uFEFF/, '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split(/\n{2,}/);

    const cues = [];
    for (const block of blocks) {
      const lines = block
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length === 0) continue;
      if (/^(WEBVTT|NOTE|STYLE|REGION)\b/i.test(lines[0])) continue;

      const arrowIdx = lines.findIndex((l) => l.includes('-->'));
      if (arrowIdx === -1) continue;

      const [startRaw, endAndSettings] = lines[arrowIdx].split('-->');
      const endRaw = (endAndSettings || '').trim().split(/\s+/)[0];
      const time = parseTimecode(startRaw);
      const endTime = parseTimecode(endRaw);
      if (!Number.isFinite(time) || time < 0) continue;

      const text = normalizeSubtitleText(lines.slice(arrowIdx + 1).join(' '));
      if (!text) continue;

      cues.push({
        text,
        time,
        endTime: Number.isFinite(endTime) && endTime >= time ? endTime : time,
        source
      });
    }

    return dedupeAndSortCues(cues);
  }

  function extractLangParam(url) {
    try {
      const u = new URL(url, location.href);
      return (u.searchParams.get('tlang') || u.searchParams.get('lang') || '').toLowerCase();
    } catch {
      return '';
    }
  }

  function cuesOverlap(existingCues, newCues) {
    if (!existingCues?.length || !newCues?.length) return false;
    const oldMin = existingCues[0].time;
    const oldMax = existingCues[existingCues.length - 1].time;
    const newMin = newCues[0].time;
    const newMax = newCues[newCues.length - 1].time;
    return Math.min(oldMax, newMax) >= Math.max(oldMin, newMin);
  }

  function ingestRawSubtitleTrack(url, body) {
    checkSpaNavigation();
    if (!body || typeof body !== 'string') return;

    const isTimedText = /\/api\/timedtext\b/i.test(String(url || ''));
    const trimmed = body.trim();
    if (!trimmed) return;

    let parsed = [];
    let source = isTimedText ? 'timedtext' : 'vtt';

    if (trimmed.startsWith('{')) {
      parsed = parseYouTubeJson3(trimmed);
    } else if (trimmed.startsWith('<')) {
      parsed = parseYouTubeXml(trimmed);
    } else {
      parsed = parseVttOrSrt(trimmed, source);
    }

    if (parsed.length === 0) return;

    const lang = extractLangParam(url);
    if (isTimedText) {
      // Keep Russian track if an extra non-Russian timedtext request arrives afterward
      if (
        fullTrackCues?.source === 'timedtext' &&
        fullTrackCues.lang.startsWith('ru') &&
        lang &&
        !lang.startsWith('ru')
      ) {
        return;
      }
      fullTrackCues = {
        cues: parsed,
        source: 'timedtext',
        url,
        lang,
        isChunked: false,
        fingerprint: computeTrackFingerprint(parsed)
      };
    } else if (
      fullTrackCues?.source === 'vtt' &&
      parsed.length < 20 &&
      !cuesOverlap(fullTrackCues.cues, parsed)
    ) {
      // Merge small non-overlapping HLS .vtt segments into the full track
      fullTrackCues = {
        cues: dedupeAndSortCues(fullTrackCues.cues.concat(parsed)),
        source: 'vtt',
        url,
        lang,
        isChunked: true,
        fingerprint: ''
      };
    } else {
      fullTrackCues = {
        cues: parsed,
        source: 'vtt',
        url,
        lang,
        isChunked: false,
        fingerprint: computeTrackFingerprint(parsed)
      };
    }

    handleTrackEpisodeChange(activeVideo);

    if (refs) {
      resyncActiveTrackCueIndex();
      updateMetaAndBufferUI();
      if (isOpen && !manualOverride) {
        refreshOpenCardFromBuffer(activeVideo);
      }
    }
  }

  function syncFullTrackFromVideo(video) {
    if (!video) return false;
    let tracks;
    try {
      tracks = video.textTracks;
    } catch {
      return false;
    }
    if (!tracks || tracks.length === 0) return false;

    let bestCues = [];
    for (let i = 0; i < tracks.length; i += 1) {
      const track = tracks[i];
      if (!track || track.mode === 'disabled') continue;
      if (track.kind && track.kind !== 'subtitles' && track.kind !== 'captions') continue;

      const cues = track.cues;
      if (!cues || cues.length === 0) continue;

      const extracted = [];
      for (let j = 0; j < cues.length; j += 1) {
        const c = cues[j];
        const text = normalizeSubtitleText(c?.text || '');
        const time = Number(c?.startTime);
        const endTime = Number(c?.endTime);
        if (!text || !Number.isFinite(time) || time < 0) continue;
        extracted.push({
          text,
          time,
          endTime: Number.isFinite(endTime) && endTime >= time ? endTime : time,
          source: 'track'
        });
      }

      if (extracted.length > bestCues.length) {
        bestCues = extracted;
      }
    }

    if (bestCues.length === 0) return false;

    const deduped = dedupeAndSortCues(bestCues);
    const nextFingerprint = computeTrackFingerprint(deduped);
    const shouldReplace =
      !fullTrackCues ||
      fullTrackCues.source === 'track' ||
      deduped.length > fullTrackCues.cues.length ||
      (fullTrackCues.source !== 'timedtext' &&
        deduped.length >= 20 &&
        Boolean(nextFingerprint) &&
        nextFingerprint !== fullTrackCues.fingerprint);

    if (shouldReplace) {
      fullTrackCues = {
        cues: deduped,
        source: 'track',
        url: '',
        lang: '',
        isChunked: false,
        fingerprint: nextFingerprint
      };
      handleTrackEpisodeChange(video);
      resyncActiveTrackCueIndex();
      if (refs) {
        updateMetaAndBufferUI();
      }
      return true;
    }
    return false;
  }

  function getCueEndTime(cue) {
    return Number.isFinite(cue?.endTime) && cue.endTime >= cue.time ? cue.endTime : cue?.time ?? 0;
  }

  function getCueDistanceToTime(cue, t) {
    const end = getCueEndTime(cue);
    if (t < cue.time) return cue.time - t;
    if (t > end) return t - end;
    return 0;
  }

  function findTrackCueByDomText(cues, domText, currentTime, windowSec = DOM_SYNC_WINDOW_SEC) {
    const targetNorm = normalizeSubtitleForMatch(domText);
    if (
      !targetNorm ||
      !Array.isArray(cues) ||
      cues.length === 0 ||
      !Number.isFinite(currentTime)
    ) {
      return -1;
    }

    const minTime = currentTime - windowSec;
    const maxTime = currentTime + windowSec;
    const candidates = [];

    for (let i = 0; i < cues.length; i += 1) {
      const cue = cues[i];
      if (!cue || !Number.isFinite(cue.time)) continue;
      const end = getCueEndTime(cue);
      if (end >= minTime && cue.time <= maxTime) {
        const cueNorm = normalizeSubtitleForMatch(cue.text);
        if (cueNorm) {
          candidates.push({ idx: i, cue, cueNorm });
        }
      }
    }

    if (candidates.length === 0) return -1;

    // Pass 1: exact normalized match
    const exactMatches = candidates.filter((c) => c.cueNorm === targetNorm);
    if (exactMatches.length > 0) {
      exactMatches.sort((a, b) => {
        const distDiff = getCueDistanceToTime(a.cue, currentTime) - getCueDistanceToTime(b.cue, currentTime);
        if (Math.abs(distDiff) > 1e-6) return distDiff;
        const aFuture = a.cue.time > currentTime ? 1 : 0;
        const bFuture = b.cue.time > currentTime ? 1 : 0;
        if (aFuture !== bFuture) return aFuture - bFuture;
        return Math.abs(a.cue.time - currentTime) - Math.abs(b.cue.time - currentTime);
      });
      return exactMatches[0].idx;
    }

    // Pass 2: safe containment fallback for stacked/multi-line DOM captions
    if (targetNorm.length >= 4) {
      const partialMatches = [];
      for (const c of candidates) {
        if (c.cueNorm.length < 4) continue;
        const targetHasCue = targetNorm.includes(c.cueNorm);
        const cueHasTarget = c.cueNorm.includes(targetNorm);
        if (!targetHasCue && !cueHasTarget) continue;
        const ratio =
          Math.min(targetNorm.length, c.cueNorm.length) /
          Math.max(targetNorm.length, c.cueNorm.length);
        if (ratio >= 0.55 || (targetHasCue && c.cueNorm.length >= 8)) {
          partialMatches.push({ ...c, ratio });
        }
      }
      if (partialMatches.length > 0) {
        partialMatches.sort((a, b) => {
          const ratioDiff = b.ratio - a.ratio;
          if (Math.abs(ratioDiff) > 1e-6) return ratioDiff;
          const distDiff = getCueDistanceToTime(a.cue, currentTime) - getCueDistanceToTime(b.cue, currentTime);
          if (Math.abs(distDiff) > 1e-6) return distDiff;
          const aFuture = a.cue.time > currentTime ? 1 : 0;
          const bFuture = b.cue.time > currentTime ? 1 : 0;
          if (aFuture !== bFuture) return aFuture - bFuture;
          return Math.abs(a.cue.time - currentTime) - Math.abs(b.cue.time - currentTime);
        });
        return partialMatches[0].idx;
      }
    }

    return -1;
  }

  function findTrackCueIndexByTime(cues, effectiveTime) {
    if (!Array.isArray(cues) || cues.length === 0) return -1;
    if (!Number.isFinite(effectiveTime)) return cues.length - 1;

    let activeIdx = -1;
    let latestFinishedIdx = -1;
    let latestFinishedEnd = -Infinity;

    for (let i = 0; i < cues.length; i += 1) {
      const cue = cues[i];
      if (!cue || !Number.isFinite(cue.time) || cue.time > effectiveTime) continue;
      const endTime = getCueEndTime(cue);
      if (effectiveTime <= endTime) {
        activeIdx = i;
      } else if (endTime <= effectiveTime && endTime >= latestFinishedEnd) {
        latestFinishedEnd = endTime;
        latestFinishedIdx = i;
      }
    }

    return activeIdx !== -1 ? activeIdx : latestFinishedIdx;
  }

  function resyncActiveTrackCueIndex() {
    if (!fullTrackCues?.cues?.length || !displayedLine || displayedLine.source === 'manual') {
      activeTrackCueIndex = -1;
      return;
    }
    const cues = fullTrackCues.cues;
    const idx = cues.findIndex(
      (c) => c === displayedLine || (c.text === displayedLine.text && c.time === displayedLine.time)
    );
    activeTrackCueIndex = idx;
  }

  function getSpoilerLockedBuffer(video = activeVideo) {
    const currentTime =
      video && Number.isFinite(video.currentTime)
        ? video.currentTime
        : Infinity;

    if (fullTrackCues && fullTrackCues.cues.length > 0) {
      const effectiveTime = Number.isFinite(currentTime)
        ? Math.max(0, currentTime - REACTION_BUFFER_SEC)
        : Infinity;
      const timeIdx = findTrackCueIndexByTime(fullTrackCues.cues, effectiveTime);
      const anchorIdx =
        isOpen && activeTrackCueIndex >= 0 && activeTrackCueIndex < fullTrackCues.cues.length
          ? Math.max(timeIdx, activeTrackCueIndex)
          : timeIdx;
      const sliced =
        anchorIdx >= 0
          ? fullTrackCues.cues.slice(Math.max(0, anchorIdx - MAX_BUFFER_LINES + 1), anchorIdx + 1)
          : [];

      if (manualEntries.length === 0) {
        return sliced;
      }

      const relevantManual = manualEntries.filter((entry) => entry.time <= currentTime);
      if (relevantManual.length === 0) {
        return sliced;
      }

      return sliced
        .concat(relevantManual)
        .sort((a, b) => a.time - b.time)
        .slice(-MAX_BUFFER_LINES);
    }

    return subtitleBuffer.filter((entry) => entry.time <= currentTime);
  }

  function clearDomBufferIfJumped(newTime) {
    if (!Number.isFinite(newTime) || !Number.isFinite(lastObservedTime)) return false;
    if (Math.abs(newTime - lastObservedTime) <= SCRUB_JUMP_THRESHOLD_SEC) return false;
    if (subtitleBuffer.length > 0) {
      subtitleBuffer = [];
      if (refs) {
        updateMetaAndBufferUI();
      }
    }
    return true;
  }

  function pruneFutureSubtitles(currentTime) {
    if (!Number.isFinite(currentTime)) return;
    const cap = currentTime;
    const next = subtitleBuffer.filter((entry) => entry.time <= cap);
    if (next.length !== subtitleBuffer.length) {
      subtitleBuffer = next;
      if (refs) {
        updateMetaAndBufferUI();
      }
    }
  }

  function recordSubtitle(rawText, rawTime, source, video = activeVideo) {
    const text = normalizeSubtitleText(rawText);
    if (!text) return false;

    const videoTime = video && Number.isFinite(video.currentTime) ? video.currentTime : null;
    let entryTime = Number.isFinite(rawTime) && rawTime >= 0 ? rawTime : videoTime ?? 0;
    if (videoTime !== null && entryTime > videoTime) {
      entryTime = videoTime;
    }

    const last = subtitleBuffer[subtitleBuffer.length - 1];
    if (last) {
      // Clear stale DOM fallback lines when the video jumped > 20s forward or backward
      if (
        source !== 'manual' &&
        Math.abs(entryTime - last.time) > SCRUB_JUMP_THRESHOLD_SEC
      ) {
        subtitleBuffer = [];
      } else {
        if (last.text === text) {
          return false;
        }

        // Progressive caption merge (prevents YouTube live captions from flooding the 15-line buffer)
        if (
          source !== 'manual' &&
          last.source === source &&
          Math.abs(entryTime - last.time) <= PROGRESSIVE_MERGE_SEC
        ) {
          if (text.startsWith(last.text)) {
            last.text = text;
            last.time = Math.min(last.time, entryTime);
            if (refs) updateMetaAndBufferUI();
            return true;
          }
          if (last.text.startsWith(text)) {
            return false;
          }
        }
      }
    }

    subtitleBuffer.push({ text, time: entryTime, source });
    while (subtitleBuffer.length > MAX_BUFFER_LINES) {
      subtitleBuffer.shift();
    }

    if (refs) {
      updateMetaAndBufferUI();
    }
    return true;
  }

  // Tier 1A: YouTube DOM captions
  function readYouTubeCaption() {
    const segments = document.querySelectorAll('.ytp-caption-segment');
    if (segments.length === 0) return '';
    const parts = [];
    for (const seg of segments) {
      if (isInsideHost(seg) || !isCaptionNodeVisible(seg)) continue;
      const text = seg.textContent?.trim();
      if (text) parts.push(text);
    }
    return normalizeSubtitleText(parts.join(' '));
  }

  // Tier 1B: HTML5 <track> / video.textTracks (ONLY activeCues — never future cues)
  function readActiveTrackCue(video) {
    if (!video) return null;
    let tracks;
    try {
      tracks = video.textTracks;
    } catch {
      return null;
    }
    if (!tracks || tracks.length === 0) return null;

    const currentTime = Number.isFinite(video.currentTime) ? video.currentTime : 0;
    for (let i = 0; i < tracks.length; i += 1) {
      const track = tracks[i];
      if (!track || track.mode === 'disabled') continue;
      if (track.kind && track.kind !== 'subtitles' && track.kind !== 'captions') continue;

      const cues = track.activeCues;
      if (!cues || cues.length === 0) continue;

      const texts = [];
      let earliestStart = currentTime;
      for (let j = 0; j < cues.length; j += 1) {
        const cue = cues[j];
        const cueText = normalizeSubtitleText(cue?.text || '');
        if (cueText) {
          texts.push(cueText);
          if (Number.isFinite(cue.startTime) && cue.startTime < earliestStart) {
            earliestStart = cue.startTime;
          }
        }
      }

      if (texts.length > 0) {
        return {
          text: normalizeSubtitleText(texts.join(' ')),
          time: Math.max(0, Math.min(earliestStart, currentTime))
        };
      }
    }
    return null;
  }

  // Tier 1C: Generic overlay DOM captions
  function readGenericDomCaption() {
    for (const selector of GENERIC_CAPTION_SELECTORS) {
      let nodes;
      try {
        nodes = document.querySelectorAll(selector);
      } catch {
        continue;
      }
      const visibleNodes = [];
      for (const node of nodes) {
        if (isInsideHost(node) || isInteractiveControl(node) || !isCaptionNodeVisible(node)) {
          continue;
        }
        visibleNodes.push(node);
      }
      if (visibleNodes.length === 0) continue;

      const leafNodes = visibleNodes.filter(
        (node) => !visibleNodes.some((other) => other !== node && node.contains(other))
      );
      const parts = [];
      for (const node of leafNodes) {
        const text = normalizeSubtitleText(node.innerText || node.textContent || '');
        if (text) parts.push(text);
      }
      const combined = normalizeSubtitleText(parts.join(' '));
      if (combined) return combined;
    }
    return '';
  }

  function rectsOverlap(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }

  function collectVisibleDomSubtitleCandidates(video = activeVideo) {
    const seen = new Set();
    const candidates = [];
    const addCandidate = (raw) => {
      const clean = normalizeSubtitleText(raw);
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      candidates.push(clean);
    };

    addCandidate(readYouTubeCaption());
    addCandidate(readGenericDomCaption());

    // Video-overlay fallback scan (used ONLY for DOM-first matching against loaded track cues ±5s)
    if (video && isElementVisible(video)) {
      const container = getFullscreenElement() || video.parentElement?.parentElement || video.parentElement;
      if (container && container.querySelectorAll) {
        const videoRect = video.getBoundingClientRect();
        let nodes;
        try {
          nodes = container.querySelectorAll('[id*="subtitle"], [id*="caption"], pjsdiv, div, span, p');
        } catch {
          nodes = [];
        }
        for (const node of nodes) {
          if (isInsideHost(node) || isInteractiveControl(node) || !isCaptionNodeVisible(node)) {
            continue;
          }
          const rect = node.getBoundingClientRect();
          if (!rectsOverlap(rect, videoRect)) continue;
          let hasVisibleTextChild = false;
          for (const child of node.children) {
            if (isCaptionNodeVisible(child) && (child.textContent || '').trim().length > 0) {
              hasVisibleTextChild = true;
              break;
            }
          }
          if (hasVisibleTextChild) continue;
          const text = normalizeSubtitleText(node.innerText || node.textContent || '');
          if (text && text.length <= 400) {
            addCandidate(text);
          }
        }
      }
    }

    return candidates;
  }

  function captureCurrentSubtitleSnapshot(video = findActiveVideo()) {
    if (!video) return null;
    attachVideoListeners(video);

    const currentTime = Number.isFinite(video.currentTime) ? video.currentTime : 0;

    // Tier 1A: YouTube
    const ytText = readYouTubeCaption();
    if (ytText) {
      recordSubtitle(ytText, currentTime, 'youtube', video);
      return { text: ytText, time: currentTime, source: 'youtube' };
    }

    // Tier 1B: Generic overlay DOM (preferred over activeCues so visible on-screen text wins)
    const domText = readGenericDomCaption();
    if (domText) {
      recordSubtitle(domText, currentTime, 'dom', video);
      return { text: domText, time: currentTime, source: 'dom' };
    }

    // Tier 1C: HTML5 <track> activeCues
    const trackCue = readActiveTrackCue(video);
    if (trackCue?.text) {
      recordSubtitle(trackCue.text, trackCue.time, 'track', video);
      return { text: trackCue.text, time: trackCue.time, source: 'track' };
    }

    return null;
  }

  function enforceStepSeekPauseIfNeeded(video) {
    if (Date.now() < holdPausedUntil && video && !video.paused) {
      try {
        video.pause();
      } catch {
        // Ignore pause errors.
      }
      return true;
    }
    return false;
  }

  function attachTrackListeners(video, track) {
    if (!track || observedTracks.has(track)) return;
    if (track.kind && track.kind !== 'subtitles' && track.kind !== 'captions') return;
    observedTracks.add(track);

    track.addEventListener('cuechange', () => {
      if (track.mode === 'disabled') return;
      syncFullTrackFromVideo(video);
      const cueData = readActiveTrackCue(video);
      if (cueData?.text) {
        recordSubtitle(cueData.text, cueData.time, 'track', video);
      }
    });
  }

  function attachVideoListeners(video) {
    if (!video || observedVideos.has(video)) return;
    observedVideos.add(video);

    video.addEventListener('seeked', () => {
      const t = Number.isFinite(video.currentTime) ? video.currentTime : 0;
      if (!clearDomBufferIfJumped(t)) {
        pruneFutureSubtitles(t);
      }
      lastObservedTime = t;
      syncFullTrackFromVideo(video);
      captureCurrentSubtitleSnapshot(video);
      updateWrapNudge(video);
      if (isOpen && !manualOverride) {
        activeTrackCueIndex = -1;
        refreshOpenCardFromBuffer(video);
      } else if (!isOpen) {
        activeTrackCueIndex = -1;
      }
    });

    video.addEventListener('timeupdate', () => {
      const t = Number.isFinite(video.currentTime) ? video.currentTime : 0;
      if (!clearDomBufferIfJumped(t) && t + REWIND_THRESHOLD_SEC < lastObservedTime) {
        pruneFutureSubtitles(t);
      }
      lastObservedTime = t;
      const now = Date.now();
      if (now - lastNudgeCheckAt >= 3000) {
        lastNudgeCheckAt = now;
        updateWrapNudge(video);
      }
    });

    video.addEventListener('play', () => {
      if (enforceStepSeekPauseIfNeeded(video)) return;
      scheduleEdgeTabIdleFade();
    });

    video.addEventListener('playing', () => {
      enforceStepSeekPauseIfNeeded(video);
    });

    video.addEventListener('pause', () => {
      wakeEdgeTab();
    });

    video.addEventListener('loadedmetadata', () => {
      try {
        const tracks = video.textTracks;
        if (!tracks) return;
        for (let i = 0; i < tracks.length; i += 1) {
          attachTrackListeners(video, tracks[i]);
        }
        syncFullTrackFromVideo(video);
        updateWrapNudge(video);
      } catch {
        // Ignore restricted textTracks.
      }
    });

    try {
      const tracks = video.textTracks;
      if (tracks) {
        for (let i = 0; i < tracks.length; i += 1) {
          attachTrackListeners(video, tracks[i]);
        }
        syncFullTrackFromVideo(video);
        tracks.addEventListener('addtrack', (event) => {
          attachTrackListeners(video, event.track);
          syncFullTrackFromVideo(video);
        });
      }
    } catch {
      // Ignore restricted textTracks.
    }
  }

  function scheduleSubtitleScan() {
    if (captureTimer !== null) return;
    captureTimer = setTimeout(() => {
      captureTimer = null;
      checkSpaNavigation();
      const video = findActiveVideo();
      if (!video) {
        syncEdgeTabVisibility();
        return;
      }
      attachVideoListeners(video);
      syncEdgeTabVisibility();
      // Avoid overwriting paused state redundantly while drawer is open and video is paused
      if (isOpen && video.paused) return;
      captureCurrentSubtitleSnapshot(video);
    }, CAPTURE_THROTTLE_MS);
  }

  function startSubtitleObservers() {
    if (mutationObserver) return;
    const root = document.body || document.documentElement;
    if (!root) return;

    mutationObserver = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (!isInsideHost(mutation.target)) {
          scheduleSubtitleScan();
          break;
        }
      }
    });

    mutationObserver.observe(root, {
      childList: true,
      subtree: true,
      characterData: true
    });

    // Attach to any videos already present
    const existingVideo = findActiveVideo();
    if (existingVideo) {
      attachVideoListeners(existingVideo);
      captureCurrentSubtitleSnapshot(existingVideo);
    }
    syncEdgeTabVisibility();
  }

  // ---------------------------------------------------------------------------
  // Phase 2: Zero-Cost Local Translation
  // ---------------------------------------------------------------------------
  async function getOnDeviceTranslator() {
    if (typeof self.Translator?.create !== 'function') {
      return null;
    }

    if (typeof self.Translator.availability === 'function') {
      const availability = await self.Translator.availability({
        sourceLanguage: 'ru',
        targetLanguage: 'en'
      });
      if (availability === 'unavailable') {
        return null;
      }
    }

    if (!onDeviceTranslatorPromise) {
      onDeviceTranslatorPromise = self.Translator.create({
        sourceLanguage: 'ru',
        targetLanguage: 'en'
      }).catch(() => {
        onDeviceTranslatorPromise = null;
        return null;
      });
    }

    return onDeviceTranslatorPromise;
  }

  function sendBackgroundTranslate(text) {
    return new Promise((resolve) => {
      try {
        if (!chrome?.runtime?.sendMessage) {
          resolve(null);
          return;
        }
        chrome.runtime.sendMessage(
          { type: 'WB_TRANSLATE_LOCAL', text, source: 'ru', target: 'en' },
          (response) => {
            if (chrome.runtime?.lastError || !response?.ok || !response.translation) {
              resolve(null);
              return;
            }
            resolve({ text: response.translation, provider: response.provider || 'fallback' });
          }
        );
      } catch {
        resolve(null);
      }
    });
  }

  async function translateLocally(text) {
    const clean = normalizeSubtitleText(text);
    if (!clean) return null;

    if (translationCache.has(clean)) {
      return translationCache.get(clean);
    }

    // Primary: browser built-in on-device Translator API
    try {
      const translator = await getOnDeviceTranslator();
      if (translator && typeof translator.translate === 'function') {
        const translated = await translator.translate(clean);
        if (typeof translated === 'string' && translated.trim()) {
          const result = { text: translated.trim(), provider: 'on-device' };
          translationCache.set(clean, result);
          return result;
        }
      }
    } catch {
      onDeviceTranslatorPromise = null;
    }

    // Fallback: background.js lightweight no-key translation
    const fallbackResult = await sendBackgroundTranslate(clean);
    if (fallbackResult) {
      translationCache.set(clean, fallbackResult);
      return fallbackResult;
    }

    return null;
  }

  function setTranslationDisplay(text, stateClass = '') {
    if (!refs?.enLine) return;
    refs.enLine.className = 'wb-en-line';
    if (stateClass) refs.enLine.classList.add(stateClass);
    refs.enLine.textContent = text;
    syncAllBookmarkButtons();
  }

  function translateDisplayedLine(text) {
    const reqId = ++translationReqId;
    const clean = normalizeSubtitleText(text);
    if (!clean) {
      setTranslationDisplay('');
      return;
    }

    if (translationCache.has(clean)) {
      setTranslationDisplay(translationCache.get(clean).text);
      return;
    }

    setTranslationDisplay(TRANSLATING_MESSAGE, 'wb-translating');

    translateLocally(clean).then((result) => {
      if (reqId !== translationReqId || !isOpen) return;
      if (result?.text) {
        setTranslationDisplay(result.text);
      } else {
        setTranslationDisplay(TRANSLATOR_UNAVAILABLE_MESSAGE, 'wb-unavailable');
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Bare <video> Theater Fullscreen fallback (SPEC §5A)
  // ---------------------------------------------------------------------------
  function enterTheaterFallback(video) {
    if (!theaterState) {
      theaterState = {
        video,
        styleAttr: video.getAttribute('style')
      };
    }

    const exitPromise = document.exitFullscreen?.() || document.webkitExitFullscreen?.();
    if (exitPromise && typeof exitPromise.catch === 'function') {
      exitPromise.catch(() => {});
    }

    video.style.position = 'fixed';
    video.style.inset = '0';
    video.style.width = '100vw';
    video.style.height = '100vh';
    video.style.maxWidth = 'none';
    video.style.maxHeight = 'none';
    video.style.margin = '0';
    video.style.zIndex = '2147483646';
    video.style.background = '#000';
    video.style.objectFit = 'contain';

    showToast('Switched to Theater Fullscreen so Watch Buddy can overlay this player.');
  }

  function exitTheaterFallback(tryRestoreFullscreen) {
    if (!theaterState) return;
    const { video, styleAttr } = theaterState;
    theaterState = null;

    if (!video || !video.isConnected) return;

    if (styleAttr === null) {
      video.removeAttribute('style');
    } else {
      video.setAttribute('style', styleAttr);
    }

    if (tryRestoreFullscreen) {
      try {
        const req = video.requestFullscreen?.() || video.webkitRequestFullscreen?.();
        if (req && typeof req.catch === 'function') {
          req.catch(() => {});
        }
      } catch {
        // User gesture may have been consumed or denied by browser policy.
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Shadow DOM construction & mounting
  // ---------------------------------------------------------------------------
  function stopBubble(event) {
    event.stopPropagation();
  }

  function createIconButton({ className, icon, title, onClick }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.innerHTML = icon;
    btn.title = title;
    btn.setAttribute('aria-label', title);
    btn.addEventListener('click', onClick);
    return btn;
  }

  // ---------------------------------------------------------------------------
  // v0.2.0: Universal Saved Vault & Bookmark Helpers (Anki-ready)
  // ---------------------------------------------------------------------------
  function getCurrentSentenceTranslation() {
    const clean = normalizeSubtitleText(displayedLine?.text || '');
    if (!clean) return '';
    return translationCache.get(clean)?.text || '';
  }

  function getCurrentTimestampLabel() {
    return refs?.divider?.textContent?.trim() || formatTimestamp(activeVideo?.currentTime);
  }

  function isSingleWordText(str) {
    const clean = String(str || '').trim();
    if (!clean || /\s/.test(clean)) return false;
    TOKEN_REGEX.lastIndex = 0;
    const match = TOKEN_REGEX.exec(clean);
    return Boolean(match && match[0] === clean);
  }

  function isMultiWordSelection() {
    return Boolean(selectionRange && selectionRange.start !== selectionRange.end && focusedSpan);
  }

  function getWordMatchKey(str) {
    if (Store?.normalizeWordMatchKey) {
      return Store.normalizeWordMatchKey(str);
    }
    return String(str || '')
      .replace(/[\u0301\u0300\u0341]/g, '')
      .replace(/^[\s"'«»„“()\[\].,!?;:—–\-…]+|[\s"'«»„“()\[\].,!?;:—–\-…]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
      .replace(/ё/g, 'е');
  }

  function isPartialPhraseCandidate(candidate) {
    if (!candidate || candidate.type !== 'phrase') return false;
    const targetKey = getWordMatchKey(candidate.target);
    const sentenceKey = getWordMatchKey(candidate.sentence);
    return Boolean(targetKey && sentenceKey && targetKey !== sentenceKey);
  }

  function getCachedPhraseTranslation(target, sentence) {
    const targetKey = getWordMatchKey(target);
    const sentenceKey = getWordMatchKey(sentence);
    if (!targetKey || !sentenceKey || targetKey === sentenceKey) return '';
    const clean = normalizeSubtitleText(target);
    return clean ? translationCache.get(clean)?.text || '' : '';
  }

  function findMatchingAssistantReply(target, baseForm = '') {
    if (episodeAssistantReplies.length === 0) return '';
    const candKeys = new Set();
    const tKey = getWordMatchKey(target);
    const bKey = getWordMatchKey(baseForm);
    if (tKey) candKeys.add(tKey);
    if (bKey) candKeys.add(bKey);
    if (candKeys.size === 0) return '';

    for (let i = episodeAssistantReplies.length - 1; i >= 0; i -= 1) {
      const entry = episodeAssistantReplies[i];
      if (!entry?.focusSpan || !entry.replyText) continue;
      const focusKey = getWordMatchKey(entry.focusSpan);
      if (focusKey && candKeys.has(focusKey)) {
        return entry.replyText;
      }
      if (isSingleWordText(entry.focusSpan)) {
        const cachedLemma = dictCache.get(entry.focusSpan.toLowerCase())?.entries?.[0]?.lemma || '';
        const lemmaKey = getWordMatchKey(cachedLemma);
        if (lemmaKey && candKeys.has(lemmaKey)) {
          return entry.replyText;
        }
      }
    }
    return '';
  }

  function getSentenceMatchKey(str) {
    if (Store?.normalizeSentenceMatchKey) {
      return Store.normalizeSentenceMatchKey(str);
    }
    return normalizeSubtitleForMatch(str);
  }

  function findMatchingWholeLineReplies(lineText) {
    if (episodeAssistantReplies.length === 0) return '';
    const lineKey = getSentenceMatchKey(lineText);
    if (!lineKey) return '';

    const matched = [];
    const seen = new Set();
    for (let i = 0; i < episodeAssistantReplies.length; i += 1) {
      const entry = episodeAssistantReplies[i];
      const reply = String(entry?.replyText || '').trim();
      if (!reply) continue;

      const entryFocus = String(entry.focus ?? entry.focusSpan ?? '').trim();
      const entryLineKey =
        entry.normalizedSubtitle || getSentenceMatchKey(entry.subtitleText || entry.fullLine);
      const isNoFocusLineMatch = !entryFocus && entryLineKey === lineKey;
      const isFocusFullLineFallback = Boolean(entryFocus && getSentenceMatchKey(entryFocus) === lineKey);
      if (!isNoFocusLineMatch && !isFocusFullLineFallback) continue;

      const dedupeKey = reply.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      matched.push(reply);
    }
    return matched.join('\n\n');
  }

  function buildWiktionaryCandidate(result) {
    const entries = Array.isArray(result?.entries) ? result.entries : [];
    const primary = entries[0];
    if (!primary) return null;

    let formattedDefs = '';
    if (entries.length > 1) {
      const blocks = [];
      for (const entry of entries) {
        const defs = Array.isArray(entry?.definitions) ? entry.definitions : [];
        const lines = defs
          .map((d, idx) => `${idx + 1}. ${String(d?.text || '').trim()}`)
          .filter((line) => line.length > 3);
        if (lines.length === 0) continue;
        const headLemma = String(entry?.lemma || '').trim();
        const headPos = String(entry?.pos || '').trim().toLowerCase();
        const header = headLemma ? `${headLemma}${headPos ? ` (${headPos})` : ''}` : '';
        blocks.push(header ? `${header}\n${lines.join('\n')}` : lines.join('\n'));
      }
      formattedDefs = blocks.join('\n');
    } else {
      const definitions = Array.isArray(primary.definitions) ? primary.definitions : [];
      formattedDefs = definitions
        .map((d, idx) => `${idx + 1}. ${String(d?.text || '').trim()}`)
        .filter((line) => line.length > 3)
        .join('\n');
    }

    const target = String(result.word || primary.lemma || '').trim();
    const baseForm = String(primary.lemma || result.word || '').trim();

    return {
      type: 'word',
      target,
      baseForm,
      pos: String(primary.pos || '').trim().toLowerCase(),
      formNote: primary.formInfo?.formDesc ? String(primary.formInfo.formDesc).trim() : '',
      definition: formattedDefs,
      aiNote: findMatchingAssistantReply(target, baseForm),
      sentence: displayedLine?.text || '',
      sentenceTranslation: getCurrentSentenceTranslation(),
      phraseTranslation: '',
      source: activeBibleName || 'General Russian',
      timestamp: getCurrentTimestampLabel()
    };
  }

  function buildQuickCheckCandidate() {
    const lineText = String(displayedLine?.text || '').trim();
    if (!lineText) return null;
    const isPhrase = isMultiWordSelection();
    const target = isPhrase ? focusedSpan : lineText;
    const lineKey = getSentenceMatchKey(lineText);
    const isWholeLine = !isPhrase || (Boolean(lineKey) && getSentenceMatchKey(target) === lineKey);
    return {
      type: 'phrase',
      target,
      baseForm: '',
      pos: '',
      formNote: '',
      definition: '',
      aiNote: isWholeLine
        ? findMatchingWholeLineReplies(lineText)
        : findMatchingAssistantReply(target, ''),
      sentence: lineText,
      sentenceTranslation: getCurrentSentenceTranslation(),
      phraseTranslation: isPhrase ? getCachedPhraseTranslation(target, lineText) : '',
      source: activeBibleName || 'General Russian',
      timestamp: getCurrentTimestampLabel()
    };
  }

  function buildAssistantReplyCandidate(replyText, meta = {}) {
    const focus = String(meta.focusSpan || '').trim();
    const sentence = String(meta.fullLine || '').trim();
    const cleanSentence = normalizeSubtitleText(sentence);
    const sentenceTranslation =
      String(meta.sentenceTranslation || '').trim() ||
      (cleanSentence ? translationCache.get(cleanSentence)?.text || '' : '');
    const source = String(meta.source || activeBibleName || 'General Russian').trim();
    const timestamp = String(meta.timestamp || '').trim();

    let type = 'phrase';
    let target = '';
    let baseForm = '';
    let pos = '';
    let formNote = '';

    if (focus) {
      const single = isSingleWordText(focus);
      type = single ? 'word' : 'phrase';
      target = focus;
      if (single) {
        const cached = dictCache.get(focus.toLowerCase())?.entries?.[0];
        if (cached) {
          baseForm = String(cached.lemma || '').trim();
          pos = String(cached.pos || '').trim().toLowerCase();
          formNote = cached.formInfo?.formDesc ? String(cached.formInfo.formDesc).trim() : '';
        }
      }
    } else {
      type = 'phrase';
      target = sentence || truncate(String(meta.displayQuestion || replyText || ''), 80);
    }

    return {
      type,
      target,
      baseForm,
      pos,
      formNote,
      definition: '',
      aiNote: String(replyText || '').trim(),
      sentence,
      sentenceTranslation,
      phraseTranslation: type === 'phrase' ? getCachedPhraseTranslation(target, sentence) : '',
      source,
      timestamp
    };
  }

  function applyBookmarkButtonState(btn, isSaved, saveTitle, removeTitle) {
    if (!btn) return;
    const saved = Boolean(isSaved);
    const label = saved ? removeTitle : saveTitle;
    btn.classList.toggle('wb-saved', saved);
    btn.setAttribute('aria-pressed', String(saved));
    btn.title = label;
    btn.setAttribute('aria-label', label);
  }

  async function handleBookmarkToggle(event, getCandidate) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (!Store || typeof getCandidate !== 'function') return;
    const candidate = getCandidate();
    if (!candidate || (!candidate.target && !candidate.baseForm)) return;
    try {
      const existing = Store.findSavedItemMatch(savedItemsCache, candidate);
      if (!existing && isPartialPhraseCandidate(candidate) && !candidate.phraseTranslation) {
        const phraseRes = await translateLocally(candidate.target);
        if (phraseRes?.text) {
          candidate.phraseTranslation = phraseRes.text;
        }
      }
      await Store.toggleSavedItem(candidate);
      await refreshSavedItemsCache();
    } catch {
      showToast('Could not update bookmarks.');
    }
  }

  function syncAllBookmarkButtons() {
    if (!Store || !refs) return;

    // 1. Quick Check card bookmark button
    if (refs.lineBookmarkBtn) {
      const hasLine = Boolean(displayedLine?.text);
      refs.lineBookmarkBtn.hidden = !hasLine;
      if (hasLine) {
        const isPhrase = isMultiWordSelection();
        const cand = buildQuickCheckCandidate();
        const isSaved = Boolean(cand && Store.findSavedItemMatch(savedItemsCache, cand));
        applyBookmarkButtonState(
          refs.lineBookmarkBtn,
          isSaved,
          isPhrase ? 'Save highlighted phrase' : 'Save line',
          isPhrase ? 'Remove saved phrase' : 'Remove saved line'
        );
      }
    }

    // 2. Focus bar bookmark button (shown when multiple words are selected)
    if (refs.focusBookmarkBtn) {
      const showFocusSave = isMultiWordSelection();
      refs.focusBookmarkBtn.hidden = !showFocusSave;
      if (showFocusSave) {
        const cand = buildQuickCheckCandidate();
        const isSaved = Boolean(cand && Store.findSavedItemMatch(savedItemsCache, cand));
        applyBookmarkButtonState(
          refs.focusBookmarkBtn,
          isSaved,
          'Save focused phrase',
          'Remove saved phrase'
        );
      }
    }

    // 3. Wiktionary card bookmark button
    if (refs.dictBookmarkBtn && activeDictResult && refs.dictCard && !refs.dictCard.hidden) {
      const cand = buildWiktionaryCandidate(activeDictResult);
      const isSaved = Boolean(cand && Store.findSavedItemMatch(savedItemsCache, cand));
      applyBookmarkButtonState(
        refs.dictBookmarkBtn,
        isSaved,
        'Save word to bookmarks',
        'Remove bookmark'
      );
    }

    // 4. Watch Buddy reply card bookmark buttons
    if (refs.messages) {
      const buttons = refs.messages.querySelectorAll('.wb-msg-bookmark');
      for (const btn of buttons) {
        if (typeof btn.__wbGetCandidate !== 'function') continue;
        const cand = btn.__wbGetCandidate();
        const isSaved = Boolean(cand && Store.findSavedItemMatch(savedItemsCache, cand));
        applyBookmarkButtonState(
          btn,
          isSaved,
          'Save note to bookmarks',
          'Remove bookmark'
        );
      }
    }
  }

  async function refreshSavedItemsCache() {
    if (!Store?.getSavedItems) return;
    try {
      const [saved, deleted] = await Promise.all([
        Store.getSavedItems(),
        Store.getDeletedItems ? Store.getDeletedItems() : Promise.resolve([])
      ]);
      savedItemsCache = saved;
      deletedItemsCache = deleted;
    } catch {
      savedItemsCache = [];
      deletedItemsCache = [];
    }
    syncAllBookmarkButtons();
    if (refs?.savedBtn) {
      const count = savedItemsCache.length;
      refs.savedBtn.title = count > 0 ? `Bookmarks (${count})` : 'Bookmarks';
      refs.savedBtn.setAttribute('aria-label', refs.savedBtn.title);
    }
    if (refs?.vaultTrashCount) {
      const trashCount = deletedItemsCache.length;
      refs.vaultTrashCount.textContent = String(trashCount);
      refs.vaultTrashCount.hidden = trashCount === 0;
    }
    if (refs?.vaultTrashBtn) {
      const trashCount = deletedItemsCache.length;
      refs.vaultTrashBtn.title = trashCount > 0 ? `Recycle Bin (${trashCount})` : 'Recycle Bin';
      refs.vaultTrashBtn.setAttribute('aria-label', refs.vaultTrashBtn.title);
    }
    if (isVaultOpen) {
      renderDrawerVault();
    } else {
      updateDrawerSyncButton();
    }
    if (isTrashModalOpen) {
      renderTrashModal();
    }
  }

  function formatSavedDate(ts) {
    if (!Number.isFinite(ts) || ts <= 0) return '';
    try {
      return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    } catch {
      return '';
    }
  }

  function extractPlainPreview(text) {
    return String(text || '')
      .replace(/\r\n/g, '\n')
      .replace(/[*_`>#]/g, '')
      .replace(/^\s*[-•]\s+/gm, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // ---------------------------------------------------------------------------
  // Phase 3: Token-Snapping Selection & Dictionary Card
  // ---------------------------------------------------------------------------
  function applyTokenHighlightRange(start, end) {
    const minIdx = Math.min(start, end);
    const maxIdx = Math.max(start, end);
    for (const token of currentTokens) {
      const selected = minIdx >= 0 && token.idx >= minIdx && token.idx <= maxIdx;
      token.el.classList.toggle('wb-token-selected', selected);
    }
  }

  function hideDictCard() {
    dictReqId += 1;
    activeDictResult = null;
    if (refs) {
      refs.dictBookmarkBtn = null;
    }
    if (refs?.dictCard) {
      refs.dictCard.hidden = true;
      refs.dictCard.replaceChildren();
    }
  }

  function setFocusChip(text) {
    focusedSpan = String(text || '').trim();
    if (!refs?.focusBar || !refs?.focusChipText) return;
    if (!focusedSpan) {
      refs.focusBar.hidden = true;
      refs.focusChipText.textContent = '';
      syncAllBookmarkButtons();
      return;
    }
    refs.focusChipText.textContent = `Focus: ${truncate(focusedSpan, 44)}`;
    refs.focusChip.title = focusedSpan;
    refs.focusBar.hidden = false;
    syncAllBookmarkButtons();
  }

  function clearTokenSelection() {
    isDraggingTokens = false;
    dragStartIdx = -1;
    dragEndIdx = -1;
    selectionRange = null;
    applyTokenHighlightRange(-1, -1);
    setFocusChip('');
    hideDictCard();
    syncAllBookmarkButtons();
  }

  function renderDictLoading(word) {
    if (!refs?.dictCard) return;
    refs.dictCard.hidden = false;
    refs.dictCard.replaceChildren();

    const top = document.createElement('div');
    top.className = 'wb-dict-top';

    const status = document.createElement('div');
    status.className = 'wb-dict-status';
    status.textContent = `Looking up «${word}»…`;

    const closeBtn = createIconButton({
      className: 'wb-dict-close',
      icon: ICONS.close,
      title: 'Close dictionary card',
      onClick: hideDictCard
    });

    top.append(status, closeBtn);
    refs.dictCard.appendChild(top);
  }

  function renderDictError(message) {
    if (!refs?.dictCard) return;
    refs.dictCard.hidden = false;
    refs.dictCard.replaceChildren();

    const top = document.createElement('div');
    top.className = 'wb-dict-top';

    const status = document.createElement('div');
    status.className = 'wb-dict-status';
    status.textContent = message || 'Dictionary lookup unavailable.';

    const closeBtn = createIconButton({
      className: 'wb-dict-close',
      icon: ICONS.close,
      title: 'Close dictionary card',
      onClick: hideDictCard
    });

    top.append(status, closeBtn);
    refs.dictCard.appendChild(top);
  }

  function renderDictResult(result) {
    if (!refs?.dictCard) return;
    activeDictResult = result;
    refs.dictCard.hidden = false;
    refs.dictCard.replaceChildren();

    const top = document.createElement('div');
    top.className = 'wb-dict-top';

    const entriesWrap = document.createElement('div');
    entriesWrap.className = 'wb-dict-entries';

    for (const entry of result.entries) {
      const entryEl = document.createElement('div');
      entryEl.className = 'wb-dict-entry';

      const head = document.createElement('div');
      head.className = 'wb-dict-head';

      const lemma = document.createElement('span');
      lemma.className = 'wb-dict-lemma';
      lemma.lang = 'ru';
      lemma.textContent = entry.lemma;
      head.appendChild(lemma);

      if (entry.pos) {
        const pos = document.createElement('span');
        pos.className = 'wb-dict-pos';
        pos.textContent = entry.pos;
        head.appendChild(pos);
      }

      entryEl.appendChild(head);

      // Sub-line (only shown when clicked word is an inflected form)
      if (entry.formInfo?.formDesc) {
        const formLine = document.createElement('div');
        formLine.className = 'wb-dict-form';
        formLine.appendChild(
          document.createTextNode(`Form here: ${entry.formInfo.formDesc} (`)
        );
        const strongWord = document.createElement('strong');
        strongWord.lang = 'ru';
        strongWord.textContent = entry.formInfo.clickedWord || result.word;
        formLine.appendChild(strongWord);
        formLine.appendChild(document.createTextNode(')'));
        entryEl.appendChild(formLine);
      }

      const list = document.createElement('ol');
      list.className = 'wb-dict-defs';

      for (const def of entry.definitions) {
        const li = document.createElement('li');
        const mainText = document.createElement('span');
        mainText.textContent = def.text;
        li.appendChild(mainText);

        if (Array.isArray(def.synonyms) && def.synonyms.length > 0) {
          const syn = document.createElement('span');
          syn.className = 'wb-dict-syn';
          syn.textContent = ` · ${def.synonyms.join(', ')}`;
          li.appendChild(syn);
        }
        list.appendChild(li);
      }

      entryEl.appendChild(list);
      entriesWrap.appendChild(entryEl);
    }

    const dictActions = document.createElement('div');
    dictActions.className = 'wb-dict-actions';

    const dictBookmarkBtn = createIconButton({
      className: 'wb-bookmark-btn wb-dict-bookmark',
      icon: ICONS.bookmark,
      title: 'Save word to bookmarks',
      onClick: (e) => handleBookmarkToggle(e, () => buildWiktionaryCandidate(result))
    });
    refs.dictBookmarkBtn = dictBookmarkBtn;

    const closeBtn = createIconButton({
      className: 'wb-dict-close',
      icon: ICONS.close,
      title: 'Close dictionary card',
      onClick: hideDictCard
    });

    dictActions.append(dictBookmarkBtn, closeBtn);
    top.append(entriesWrap, dictActions);
    refs.dictCard.appendChild(top);
    syncAllBookmarkButtons();

    const footer = document.createElement('div');
    footer.className = 'wb-dict-footer';
    footer.textContent =
      result.provider === 'wiktionary'
        ? 'Wiktionary'
        : 'Quick translation fallback';
    refs.dictCard.appendChild(footer);
  }

  function sendDictLookup(word) {
    return new Promise((resolve) => {
      try {
        if (!chrome?.runtime?.sendMessage) {
          resolve({ ok: false, error: 'Extension messaging unavailable.' });
          return;
        }
        chrome.runtime.sendMessage({ type: 'WB_DICT_LOOKUP', word }, (response) => {
          if (chrome.runtime?.lastError) {
            resolve({ ok: false, error: 'Dictionary lookup unavailable.' });
            return;
          }
          resolve(response || { ok: false, error: 'Empty dictionary response.' });
        });
      } catch {
        resolve({ ok: false, error: 'Dictionary lookup unavailable.' });
      }
    });
  }

  function lookupWordDictionary(rawWord) {
    const word = String(rawWord || '').trim();
    if (!word) return;

    const reqId = ++dictReqId;
    const cacheKey = word.toLowerCase();

    if (dictCache.has(cacheKey)) {
      renderDictResult(dictCache.get(cacheKey));
      return;
    }

    renderDictLoading(word);

    sendDictLookup(word).then((result) => {
      if (reqId !== dictReqId || !isOpen) return;
      if (result?.ok && Array.isArray(result.entries) && result.entries.length > 0) {
        dictCache.set(cacheKey, result);
        renderDictResult(result);
      } else {
        renderDictError(result?.error || `No entry found for «${word}».`);
      }
    });
  }

  function setSubtitleCollapsed(collapsed) {
    isSubtitleCollapsed = Boolean(collapsed);
    if (refs?.lineCard) {
      refs.lineCard.classList.toggle('wb-collapsed', isSubtitleCollapsed);
    }
    if (refs?.lineCollapseBtn) {
      refs.lineCollapseBtn.setAttribute('aria-expanded', String(!isSubtitleCollapsed));
      const label = isSubtitleCollapsed ? 'Expand subtitle card' : 'Collapse subtitle card';
      refs.lineCollapseBtn.title = label;
      refs.lineCollapseBtn.setAttribute('aria-label', label);
    }
  }

  function handleTokenMouseDown(idx, event) {
    if (event.button !== 0) return;
    if (isSubtitleCollapsed) {
      setSubtitleCollapsed(false);
    }
    event.preventDefault();
    isDraggingTokens = true;
    dragStartIdx = idx;
    dragEndIdx = idx;
    applyTokenHighlightRange(idx, idx);
  }

  function handleTokenMouseEnter(idx) {
    if (!isDraggingTokens) return;
    dragEndIdx = idx;
    applyTokenHighlightRange(dragStartIdx, dragEndIdx);
  }

  function handleTokenMouseUp() {
    if (!isDraggingTokens) return;
    isDraggingTokens = false;

    const start = Math.min(dragStartIdx, dragEndIdx);
    const end = Math.max(dragStartIdx, dragEndIdx);
    if (start < 0 || end < 0 || !currentTokens[start] || !currentTokens[end]) {
      clearTokenSelection();
      return;
    }

    selectionRange = { start, end };
    suppressNextClearClick = true;
    setTimeout(() => {
      suppressNextClearClick = false;
    }, 0);

    applyTokenHighlightRange(start, end);

    if (start === end) {
      const word = currentTokens[start].text;
      setFocusChip(word);
      lookupWordDictionary(word);
    } else {
      const phrase = currentRawLine
        .slice(currentTokens[start].startOffset, currentTokens[end].endOffset)
        .trim();
      hideDictCard();
      setFocusChip(phrase);
      focusInput();
    }
  }

  function renderTokenizedLine(text) {
    currentRawLine = text;
    currentTokens = [];
    refs.ruLine.replaceChildren();

    TOKEN_REGEX.lastIndex = 0;
    let lastIndex = 0;
    let idx = 0;
    let match;

    while ((match = TOKEN_REGEX.exec(text)) !== null) {
      if (match.index > lastIndex) {
        refs.ruLine.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }

      const tokenText = match[0];
      const tokenIdx = idx;
      const span = document.createElement('span');
      span.className = 'wb-token';
      span.dataset.idx = String(tokenIdx);
      span.textContent = tokenText;
      span.addEventListener('mousedown', (e) => handleTokenMouseDown(tokenIdx, e));
      span.addEventListener('mouseenter', () => handleTokenMouseEnter(tokenIdx));

      refs.ruLine.appendChild(span);
      currentTokens.push({
        idx: tokenIdx,
        text: tokenText,
        startOffset: match.index,
        endOffset: match.index + tokenText.length,
        el: span
      });

      idx += 1;
      lastIndex = match.index + tokenText.length;
    }

    if (lastIndex < text.length) {
      refs.ruLine.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  function renderCurrentLine(entry) {
    if (!refs) return;
    const prevText = displayedLine?.text || '';
    const nextText = entry?.text || '';
    displayedLine = entry || null;

    if (!entry || !nextText) {
      clearTokenSelection();
      currentRawLine = '';
      currentTokens = [];
      refs.ruLine.className = 'wb-ru-line wb-empty';
      refs.ruLine.replaceChildren();
      refs.ruLine.textContent = NO_TRACK_MESSAGE;
      translationReqId += 1;
      setTranslationDisplay('');
      updateMetaAndBufferUI();
      syncAllBookmarkButtons();
      return;
    }

    if (prevText !== nextText) {
      clearTokenSelection();
      setSubtitleCollapsed(false);
    }

    refs.ruLine.className = 'wb-ru-line';
    renderTokenizedLine(nextText);
    if (selectionRange && prevText === nextText) {
      applyTokenHighlightRange(selectionRange.start, selectionRange.end);
    }
    translateDisplayedLine(nextText);
    updateMetaAndBufferUI();
    syncAllBookmarkButtons();
  }

  function refreshOpenCardFromBuffer(video = activeVideo) {
    if (fullTrackCues && fullTrackCues.cues.length > 0) {
      const cues = fullTrackCues.cues;
      const currentTime = video && Number.isFinite(video.currentTime) ? video.currentTime : null;
      let matchedIdx = -1;

      // 1. DOM-first sync against loaded track within ±5s
      if (currentTime !== null) {
        const candidates = collectVisibleDomSubtitleCandidates(video);
        for (const cand of candidates) {
          const idx = findTrackCueByDomText(cues, cand, currentTime, DOM_SYNC_WINDOW_SEC);
          if (idx >= 0) {
            matchedIdx = idx;
            break;
          }
        }
      }

      // 2. Strict no-future fallback + -0.5s reaction buffer
      if (matchedIdx === -1) {
        const effectiveTime =
          currentTime !== null ? Math.max(0, currentTime - REACTION_BUFFER_SEC) : Infinity;
        matchedIdx = findTrackCueIndexByTime(cues, effectiveTime);
      }

      activeTrackCueIndex = matchedIdx;
      const entry = matchedIdx >= 0 ? cues[matchedIdx] : null;
      if (refs?.divider) {
        refs.divider.textContent = formatTimestamp(entry ? entry.time : video?.currentTime);
      }
      renderCurrentLine(entry);
      return;
    }

    activeTrackCueIndex = -1;
    const locked = getSpoilerLockedBuffer(video);
    const latest = locked.length > 0 ? locked[locked.length - 1] : null;
    if (refs?.divider) {
      refs.divider.textContent = formatTimestamp(latest ? latest.time : video?.currentTime);
    }
    renderCurrentLine(latest);
  }

  function applySeekOnStepUI() {
    const enabled = Boolean(settingsState.seekOnStep);
    if (refs?.seekOnStepToggle) {
      refs.seekOnStepToggle.checked = enabled;
    }
    if (refs?.stepSeekBtn) {
      refs.stepSeekBtn.classList.toggle('wb-active', enabled);
      refs.stepSeekBtn.setAttribute('aria-pressed', String(enabled));
      const tip = enabled
        ? 'Seek video on step: On — stepping moves video to line start'
        : 'Seek video on step: Off — click to sync timeline with ‹ ›';
      refs.stepSeekBtn.title = tip;
      refs.stepSeekBtn.setAttribute('aria-label', tip);
    }
  }

  async function setSeekOnStep(enabled, persist = true) {
    const nextVal = Boolean(enabled);
    settingsState.seekOnStep = nextVal;
    if (!nextVal) {
      cancelPendingStepSeek();
    }
    applySeekOnStepUI();
    if (persist && Store?.saveSettings) {
      try {
        await Store.saveSettings({ seekOnStep: nextVal });
      } catch {
        // Ignore storage write errors in restricted frames.
      }
    }
  }

  function cancelPendingStepSeek() {
    if (stepSeekTimer !== null) {
      clearTimeout(stepSeekTimer);
      stepSeekTimer = null;
    }
    pendingStepSeekTarget = null;
  }

  function waitForSeekedFrame(video) {
    return new Promise((resolve) => {
      if (!video || !video.isConnected) {
        resolve();
        return;
      }
      let done = false;
      let timer = null;
      const finish = () => {
        if (done) return;
        done = true;
        if (timer !== null) clearTimeout(timer);
        video.removeEventListener('seeked', onSeeked);
        requestAnimationFrame(() => resolve());
      };
      const onSeeked = () => {
        if ((isOpen || Date.now() < holdPausedUntil) && !video.paused) {
          try {
            video.pause();
          } catch {
            // Ignore pause errors.
          }
        }
        finish();
      };
      video.addEventListener('seeked', onSeeked, { once: true });
      timer = setTimeout(finish, 900);
    });
  }

  function executeVideoSeek(video, targetTime) {
    if (!video || !video.isConnected || !Number.isFinite(targetTime)) {
      return Promise.resolve();
    }
    const duration = Number(video.duration);
    const maxTime = Number.isFinite(duration) && duration > 0 ? duration : Infinity;
    const clamped = Math.min(maxTime, Math.max(0, targetTime));
    if (!video.paused) {
      try {
        video.pause();
      } catch {
        // Ignore pause errors.
      }
    }
    if (Math.abs((Number(video.currentTime) || 0) - clamped) < 0.02) {
      return Promise.resolve();
    }
    const waitPromise = waitForSeekedFrame(video).finally(() => {
      if (pendingSeekWaitPromise === waitPromise) {
        pendingSeekWaitPromise = null;
      }
    });
    pendingSeekWaitPromise = waitPromise;
    holdPausedUntil = Math.max(holdPausedUntil, Date.now() + 1200);
    try {
      video.currentTime = clamped;
    } catch {
      pendingSeekWaitPromise = null;
      return Promise.resolve();
    }
    return waitPromise;
  }

  function scheduleStepVideoSeek(cue) {
    if (!settingsState.seekOnStep || !activeVideo || !activeVideo.isConnected) return;
    const rawStart = Number.isFinite(cue?.startTime) ? cue.startTime : cue?.time;
    if (!Number.isFinite(rawStart)) return;
    const target = Math.max(0, rawStart);
    pendingStepSeekTarget = target;
    if (stepSeekTimer !== null) {
      clearTimeout(stepSeekTimer);
    }
    stepSeekTimer = setTimeout(() => {
      stepSeekTimer = null;
      const nextTarget = pendingStepSeekTarget;
      pendingStepSeekTarget = null;
      if (settingsState.seekOnStep && activeVideo && Number.isFinite(nextTarget)) {
        executeVideoSeek(activeVideo, nextTarget);
      }
    }, STEP_SEEK_DEBOUNCE_MS);
  }

  async function waitForPendingStepSeek() {
    if (stepSeekTimer !== null && pendingStepSeekTarget !== null) {
      const target = pendingStepSeekTarget;
      cancelPendingStepSeek();
      await executeVideoSeek(activeVideo, target);
      return;
    }
    if (pendingSeekWaitPromise) {
      await pendingSeekWaitPromise;
      return;
    }
    if (activeVideo?.seeking) {
      await waitForSeekedFrame(activeVideo);
    }
  }

  function stepTrackCue(delta) {
    if (!fullTrackCues?.cues?.length || displayedLine?.source === 'manual') return;
    const cues = fullTrackCues.cues;
    let targetIdx = -1;
    if (activeTrackCueIndex < 0) {
      if (delta > 0) {
        targetIdx = 0;
      } else {
        return;
      }
    } else {
      targetIdx = activeTrackCueIndex + delta;
    }
    if (targetIdx < 0 || targetIdx >= cues.length) return;

    const nextCue = cues[targetIdx];
    activeTrackCueIndex = targetIdx;
    manualOverride = true;
    clearTokenSelection();
    if (refs?.divider) {
      refs.divider.textContent = formatTimestamp(nextCue.time);
    }
    renderCurrentLine(nextCue);
    scheduleStepVideoSeek(nextCue);
  }

  function updateMetaAndBufferUI() {
    if (!refs) return;
    const locked = getSpoilerLockedBuffer(activeVideo);
    const count = locked.length;
    const cues = fullTrackCues?.cues || [];
    const totalTrackCues = cues.length;
    const hasFullTrack = totalTrackCues > 0;
    const isManualLine = displayedLine?.source === 'manual';

    if (hasFullTrack && !isManualLine) {
      const srcLabel = SOURCE_LABELS[displayedLine?.source || fullTrackCues.source] || 'Track';
      const currentNum =
        activeTrackCueIndex >= 0 && activeTrackCueIndex < totalTrackCues
          ? activeTrackCueIndex + 1
          : 0;
      refs.metaInfo.textContent = `${srcLabel} · ${currentNum}/${totalTrackCues}`;
    } else {
      const srcLabel = displayedLine ? SOURCE_LABELS[displayedLine.source] || 'Track' : 'No track';
      refs.metaInfo.textContent = `${srcLabel} · ${count}/${MAX_BUFFER_LINES}`;
    }

    if (refs.stepGroup) {
      refs.stepGroup.hidden = !hasFullTrack;
    }
    if (refs.prevCueBtn) {
      refs.prevCueBtn.disabled = isManualLine || activeTrackCueIndex <= 0;
    }
    if (refs.nextCueBtn) {
      refs.nextCueBtn.disabled =
        isManualLine ||
        (activeTrackCueIndex === -1
          ? totalTrackCues === 0
          : activeTrackCueIndex >= totalTrackCues - 1);
    }
    if (refs.stepSeekBtn) {
      refs.stepSeekBtn.disabled = isManualLine;
    }
    applySeekOnStepUI();

    refs.recentBtn.textContent = 'Recent';
    refs.recentBtn.classList.toggle('wb-active', isBufferOpen);
    refs.manualToggleBtn.classList.toggle('wb-active', isManualOpen);

    if (!isBufferOpen) return;
    refs.bufferPanel.replaceChildren();

    if (locked.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'wb-buffer-empty';
      empty.textContent = 'No lines captured yet before the current timestamp.';
      refs.bufferPanel.appendChild(empty);
      return;
    }

    // Show newest first for quick glance inside the drawer
    for (let i = locked.length - 1; i >= 0; i -= 1) {
      const entry = locked[i];
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'wb-buffer-item';
      if (
        displayedLine &&
        displayedLine.text === entry.text &&
        displayedLine.time === entry.time
      ) {
        item.classList.add('wb-selected');
      }

      const timeEl = document.createElement('span');
      timeEl.className = 'wb-buffer-time';
      timeEl.textContent = formatTimestamp(entry.time);

      const textEl = document.createElement('span');
      textEl.className = 'wb-buffer-text';
      textEl.textContent = entry.text;

      item.append(timeEl, textEl);
      item.addEventListener('click', () => {
        manualOverride = true;
        if (hasFullTrack && entry.source !== 'manual') {
          activeTrackCueIndex = cues.findIndex(
            (c) => c === entry || (c.text === entry.text && c.time === entry.time)
          );
        } else {
          activeTrackCueIndex = -1;
        }
        clearTokenSelection();
        if (refs?.divider) {
          refs.divider.textContent = formatTimestamp(entry.time);
        }
        renderCurrentLine(entry);
      });

      refs.bufferPanel.appendChild(item);
    }
  }

  function toggleBufferPanel() {
    isBufferOpen = !isBufferOpen;
    if (refs?.bufferPanel) {
      refs.bufferPanel.hidden = !isBufferOpen;
    }
    updateMetaAndBufferUI();
  }

  function setManualBoxOpen(open) {
    isManualOpen = Boolean(open);
    if (!refs?.manualBox) return;
    refs.manualBox.hidden = !isManualOpen;
    if (isManualOpen) {
      refs.manualInput.value = displayedLine?.text || '';
      requestAnimationFrame(() => {
        refs.manualInput.focus({ preventScroll: true });
        refs.manualInput.select();
      });
    } else {
      focusInput();
    }
    updateMetaAndBufferUI();
  }

  function applyManualLine() {
    if (!refs?.manualInput) return;
    const text = normalizeSubtitleText(refs.manualInput.value);
    if (!text) return;

    const currentTime =
      activeVideo && Number.isFinite(activeVideo.currentTime) ? activeVideo.currentTime : 0;
    const entry = { text, time: currentTime, source: 'manual' };
    manualEntries.push(entry);
    while (manualEntries.length > MAX_BUFFER_LINES) {
      manualEntries.shift();
    }
    recordSubtitle(text, currentTime, 'manual', activeVideo);
    activeTrackCueIndex = -1;
    manualOverride = true;
    isManualOpen = false;
    refs.manualBox.hidden = true;
    if (refs.divider) {
      refs.divider.textContent = formatTimestamp(currentTime);
    }
    renderCurrentLine(entry);
    focusInput();
  }

  function ensureDrawerBuilt() {
    if (hostEl && shadow && refs) return;

    hostEl = document.createElement('div');
    hostEl.id = 'watch-buddy-host';
    hostEl.style.cssText =
      'position:fixed;inset:0;z-index:2147483647;pointer-events:none;margin:0;padding:0;border:0;background:transparent;visibility:hidden;';

    shadow = hostEl.attachShadow({ mode: 'open' });

    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = chrome.runtime.getURL('drawer.css');
    let revealed = false;
    const revealHost = () => {
      if (revealed) return;
      revealed = true;
      stylesheetReady = true;
      hostEl.style.visibility = '';
      const cbs = stylesheetCallbacks.splice(0, stylesheetCallbacks.length);
      for (const cb of cbs) cb();
    };
    stylesheet.addEventListener('load', revealHost, { once: true });
    stylesheet.addEventListener('error', revealHost, { once: true });
    setTimeout(revealHost, 150);

    const root = document.createElement('div');
    root.className = 'wb-root';
    root.dataset.theme = currentTheme;

    // Drawer container
    const drawer = document.createElement('aside');
    drawer.className = 'wb-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-label', 'Watch Buddy study drawer');

    // Isolate drawer events from YouTube and third-party video shortcuts
    const isolatedEvents = [
      'keydown',
      'keyup',
      'keypress',
      'mousedown',
      'mouseup',
      'click',
      'dblclick',
      'wheel'
    ];
    for (const evtName of isolatedEvents) {
      drawer.addEventListener(evtName, stopBubble);
    }

    // Header
    const header = document.createElement('header');
    header.className = 'wb-header';

    const contextWrap = document.createElement('div');
    contextWrap.className = 'wb-context-wrap';

    const isInitialGeneral = !activeBibleName || activeBibleName === 'General Russian';
    const badge = document.createElement('div');
    badge.className = isInitialGeneral ? 'wb-bible-badge wb-badge-minimal' : 'wb-bible-badge';

    const bearBtn = document.createElement('button');
    bearBtn.type = 'button';
    bearBtn.className = 'wb-bear-half';
    bearBtn.title = isInitialGeneral
      ? 'Switch context (General Russian)'
      : `Switch context (Active: ${activeBibleName})`;
    bearBtn.setAttribute('aria-haspopup', 'listbox');
    bearBtn.setAttribute('aria-expanded', 'false');
    bearBtn.setAttribute('aria-label', 'Switch Show Context');
    bearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setContextMenuOpen(!isContextMenuOpen);
    });
    const logoImg = document.createElement('img');
    logoImg.className = 'wb-badge-logo';
    logoImg.src = chrome.runtime.getURL('assets/logo.png');
    logoImg.alt = 'Watch Buddy';
    bearBtn.appendChild(logoImg);

    const notebookBtn = document.createElement('button');
    notebookBtn.type = 'button';
    notebookBtn.className = 'wb-title-half';
    notebookBtn.title = isInitialGeneral ? '' : `Open Show Notebook: ${activeBibleName}`;
    notebookBtn.setAttribute('aria-expanded', 'false');
    notebookBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!activeBibleRecord) return;
      setNotebookOpen(!isNotebookOpen);
    });
    const badgeText = document.createElement('span');
    badgeText.className = 'wb-title-half-text';
    badgeText.textContent = isInitialGeneral ? '' : activeBibleName;
    notebookBtn.appendChild(badgeText);

    badge.append(bearBtn, notebookBtn);

    const contextMenu = document.createElement('div');
    contextMenu.className = 'wb-context-menu';
    contextMenu.setAttribute('role', 'listbox');
    contextMenu.setAttribute('aria-label', 'Switch Saved Context');

    const contextLogoBtn = document.createElement('button');
    contextLogoBtn.type = 'button';
    contextLogoBtn.className = 'wb-context-logo-btn';
    contextLogoBtn.title = 'Close context switcher';
    contextLogoBtn.setAttribute('aria-label', 'Close context switcher');
    const menuLogoImg = document.createElement('img');
    menuLogoImg.src = chrome.runtime.getURL('assets/logo.png');
    menuLogoImg.alt = 'Watch Buddy';
    contextLogoBtn.appendChild(menuLogoImg);
    contextLogoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setContextMenuOpen(false);
    });

    const contextList = document.createElement('div');
    contextList.className = 'wb-context-list';

    contextMenu.append(contextLogoBtn, contextList);
    contextWrap.append(badge, contextMenu);

    // Close dropdowns/popovers when clicking anywhere else inside the drawer
    drawer.addEventListener('click', (e) => {
      const target = e.target;
      if (isContextMenuOpen) {
        if (!(target instanceof Element && target.closest('.wb-context-wrap'))) {
          setContextMenuOpen(false);
        }
      }
      if (isWrapPopoverOpen) {
        if (!(target instanceof Element && target.closest('.wb-wrap-popover, .wb-wrap-btn'))) {
          setWrapPopoverOpen(false);
        } else if (
          isWrapHelpPinned &&
          !(target instanceof Element && target.closest('.wb-wrap-help-wrap'))
        ) {
          setWrapHelpPinned(false);
        }
      }
      if (isVaultSourceMenuOpen) {
        if (!(target instanceof Element && target.closest('.wb-vault-source-wrap'))) {
          setVaultSourceMenuOpen(false);
        }
      }
    });

    const actions = document.createElement('div');
    actions.className = 'wb-header-actions';

    const savedBtn = createIconButton({
      className: 'wb-icon-btn',
      icon: ICONS.bookmark,
      title: 'Bookmarks',
      onClick: () => setVaultOpen(!isVaultOpen)
    });
    savedBtn.setAttribute('aria-pressed', 'false');

    const settingsBtn = createIconButton({
      className: 'wb-icon-btn',
      icon: ICONS.settings,
      title: 'Settings',
      onClick: () => setSettingsOpen(!isSettingsOpen)
    });

    const wrapBtn = createIconButton({
      className: 'wb-icon-btn wb-wrap-btn',
      icon: ICONS.wrap,
      title: 'Wrap Episode (Update Show Bible)',
      onClick: handleWrapButtonClick
    });
    wrapBtn.setAttribute('aria-expanded', 'false');
    wrapBtn.setAttribute('aria-haspopup', 'dialog');
    wrapBtn.hidden = !activeBibleRecord;

    // Inline Wrap Episode confirmation popover (anchored below header Wrap icon)
    const wrapPopover = document.createElement('div');
    wrapPopover.className = 'wb-wrap-popover';
    wrapPopover.setAttribute('role', 'dialog');
    wrapPopover.setAttribute('aria-label', 'Confirm Wrap Episode');
    wrapPopover.setAttribute('aria-hidden', 'true');

    const wrapPopoverCaret = document.createElement('span');
    wrapPopoverCaret.className = 'wb-wrap-popover-caret';
    wrapPopoverCaret.setAttribute('aria-hidden', 'true');

    const wrapPopoverHead = document.createElement('div');
    wrapPopoverHead.className = 'wb-wrap-popover-head';

    const wrapPopoverTitleRow = document.createElement('div');
    wrapPopoverTitleRow.className = 'wb-wrap-popover-title-row';

    const wrapPopoverTitle = document.createElement('span');
    wrapPopoverTitle.className = 'wb-wrap-popover-title';
    wrapPopoverTitle.textContent = 'Wrap Episode';

    const wrapHelpWrap = document.createElement('span');
    wrapHelpWrap.className = 'wb-wrap-help-wrap';

    const wrapHelpBtn = document.createElement('button');
    wrapHelpBtn.type = 'button';
    wrapHelpBtn.className = 'wb-help-icon wb-wrap-help-btn';
    wrapHelpBtn.textContent = '?';
    wrapHelpBtn.setAttribute('aria-label', 'About Wrap Episode');
    wrapHelpBtn.setAttribute('aria-expanded', 'false');
    wrapHelpBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setWrapHelpPinned(!isWrapHelpPinned);
    });

    const wrapHelpTooltip = document.createElement('div');
    wrapHelpTooltip.className = 'wb-wrap-help-tooltip';
    wrapHelpTooltip.setAttribute('role', 'tooltip');

    const wrapHelpItems = [
      {
        lead: 'What it does:',
        text: "Saves this episode's plot, characters, and dub terms into your Show Bible for future episodes."
      },
      {
        lead: 'When to use it:',
        text: 'Click at the credits when you finish an episode—live Q&A already reads the current episode up to your pause point.'
      },
      {
        lead: 'Why not early:',
        text: "Wrapping a fresh episode early can spoil you in the Show Notebook and leak later scenes into chat. Only wrap early to log an episode or movie you've already watched."
      }
    ];
    for (const info of wrapHelpItems) {
      const row = document.createElement('div');
      row.className = 'wb-wrap-help-item';
      const strong = document.createElement('strong');
      strong.textContent = info.lead;
      row.append(strong, document.createTextNode(` ${info.text}`));
      wrapHelpTooltip.appendChild(row);
    }

    wrapHelpWrap.append(wrapHelpBtn, wrapHelpTooltip);
    wrapPopoverTitleRow.append(wrapPopoverTitle, wrapHelpWrap);
    wrapPopoverHead.appendChild(wrapPopoverTitleRow);

    const wrapPopoverMsg = document.createElement('p');
    wrapPopoverMsg.className = 'wb-wrap-popover-msg';

    const wrapPopoverActions = document.createElement('div');
    wrapPopoverActions.className = 'wb-wrap-popover-actions';

    const wrapPopoverCancelBtn = document.createElement('button');
    wrapPopoverCancelBtn.type = 'button';
    wrapPopoverCancelBtn.className = 'wb-wrap-cancel-btn';
    wrapPopoverCancelBtn.textContent = 'Cancel';
    wrapPopoverCancelBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setWrapPopoverOpen(false);
    });

    const wrapPopoverConfirmBtn = document.createElement('button');
    wrapPopoverConfirmBtn.type = 'button';
    wrapPopoverConfirmBtn.className = 'wb-wrap-confirm-btn';
    wrapPopoverConfirmBtn.textContent = 'Wrap';
    wrapPopoverConfirmBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      confirmWrapFromPopover();
    });

    wrapPopoverActions.append(wrapPopoverCancelBtn, wrapPopoverConfirmBtn);
    wrapPopover.append(wrapPopoverCaret, wrapPopoverHead, wrapPopoverMsg, wrapPopoverActions);

    const resetBtn = createIconButton({
      className: 'wb-icon-btn',
      icon: ICONS.reset,
      title: 'Reset Chat',
      onClick: resetChat
    });

    const closeBtn = createIconButton({
      className: 'wb-icon-btn',
      icon: ICONS.close,
      title: 'Close & Resume (Esc)',
      onClick: () => closeDrawer()
    });

    actions.append(savedBtn, settingsBtn, wrapBtn, resetBtn, closeBtn);
    header.append(contextWrap, actions, wrapPopover);

    // Content wrap below the pinned header (anchors the pull-down Settings sheet)
    const contentWrap = document.createElement('div');
    contentWrap.className = 'wb-content-wrap';

    // Body container (height-based container query wrapper for split/unified scroll)
    const bodyContainer = document.createElement('div');
    bodyContainer.className = 'wb-body-container';

    // Body (holds pinned subtitle zone + independent chat zone)
    const body = document.createElement('div');
    body.className = 'wb-body';
    body.addEventListener('click', (e) => {
      if (suppressNextClearClick) return;
      const target = e.target;
      if (
        target instanceof Element &&
        target.closest(
          '.wb-token, .wb-dict-card, .wb-meta-btn, .wb-step-group, .wb-manual-box, .wb-buffer-panel, .wb-msg, .wb-bookmark-btn, .wb-line-collapse-btn'
        )
      ) {
        return;
      }
      if (selectionRange || focusedSpan || (refs?.dictCard && !refs.dictCard.hidden)) {
        clearTokenSelection();
      }
    });

    const subtitleZone = document.createElement('div');
    subtitleZone.className = 'wb-subtitle-zone';

    const divider = document.createElement('div');
    divider.className = 'wb-timestamp-divider';
    divider.textContent = '00:00';

    const lineCard = document.createElement('section');
    lineCard.className = 'wb-line-card';
    lineCard.setAttribute('aria-label', 'Current subtitle line');

    const lineHead = document.createElement('div');
    lineHead.className = 'wb-line-head';

    const ruLine = document.createElement('p');
    ruLine.className = 'wb-ru-line wb-empty';
    ruLine.lang = 'ru';
    ruLine.textContent = NO_TRACK_MESSAGE;
    ruLine.addEventListener('click', () => {
      if (isSubtitleCollapsed) {
        setSubtitleCollapsed(false);
      }
    });

    const lineHeadActions = document.createElement('div');
    lineHeadActions.className = 'wb-line-head-actions';

    const lineBookmarkBtn = createIconButton({
      className: 'wb-bookmark-btn wb-line-bookmark',
      icon: ICONS.bookmark,
      title: 'Save line',
      onClick: (e) => handleBookmarkToggle(e, buildQuickCheckCandidate)
    });
    lineBookmarkBtn.hidden = true;
    lineBookmarkBtn.setAttribute('aria-pressed', 'false');

    const lineCollapseBtn = createIconButton({
      className: 'wb-icon-btn wb-line-collapse-btn',
      icon: ICONS.chevron,
      title: 'Collapse subtitle card',
      onClick: (e) => {
        e.stopPropagation();
        setSubtitleCollapsed(!isSubtitleCollapsed);
      }
    });
    lineCollapseBtn.setAttribute('aria-expanded', 'true');

    lineHeadActions.append(lineBookmarkBtn, lineCollapseBtn);
    lineHead.append(ruLine, lineHeadActions);

    const enLine = document.createElement('p');
    enLine.className = 'wb-en-line';

    // Phase 3: Google-style Dictionary Card (directly under subtitle/translation)
    const dictCard = document.createElement('div');
    dictCard.className = 'wb-dict-card';
    dictCard.hidden = true;
    dictCard.setAttribute('role', 'region');
    dictCard.setAttribute('aria-label', 'Word dictionary lookup');

    const cardMeta = document.createElement('div');
    cardMeta.className = 'wb-card-meta';

    const metaLeft = document.createElement('div');
    metaLeft.className = 'wb-meta-left';

    const metaInfo = document.createElement('span');
    metaInfo.className = 'wb-meta-info';
    metaInfo.textContent = `No track · 0/${MAX_BUFFER_LINES}`;

    const stepGroup = document.createElement('div');
    stepGroup.className = 'wb-step-group';
    stepGroup.hidden = true;
    stepGroup.setAttribute('role', 'group');
    stepGroup.setAttribute('aria-label', 'Step subtitle line');

    const prevCueBtn = createIconButton({
      className: 'wb-meta-btn wb-step-btn',
      icon: ICONS.chevronLeft,
      title: 'Previous subtitle line',
      onClick: (e) => {
        e.stopPropagation();
        e.currentTarget?.blur?.();
        stepTrackCue(-1);
      }
    });
    prevCueBtn.disabled = true;

    const nextCueBtn = createIconButton({
      className: 'wb-meta-btn wb-step-btn',
      icon: ICONS.chevronRight,
      title: 'Next subtitle line',
      onClick: (e) => {
        e.stopPropagation();
        e.currentTarget?.blur?.();
        stepTrackCue(1);
      }
    });
    nextCueBtn.disabled = true;

    const stepSeekBtn = createIconButton({
      className: 'wb-meta-btn wb-step-btn wb-step-seek-btn',
      icon: ICONS.link,
      title: 'Seek video on step: Off — click to sync timeline with ‹ ›',
      onClick: (e) => {
        e.stopPropagation();
        e.currentTarget?.blur?.();
        setSeekOnStep(!settingsState.seekOnStep, true);
      }
    });
    stepSeekBtn.setAttribute('aria-pressed', String(Boolean(settingsState.seekOnStep)));

    stepGroup.append(prevCueBtn, nextCueBtn, stepSeekBtn);
    metaLeft.append(metaInfo, stepGroup);

    const metaActions = document.createElement('div');
    metaActions.className = 'wb-meta-actions';

    const recentBtn = document.createElement('button');
    recentBtn.type = 'button';
    recentBtn.className = 'wb-meta-btn';
    recentBtn.textContent = 'Recent';
    recentBtn.addEventListener('click', toggleBufferPanel);

    const manualToggleBtn = document.createElement('button');
    manualToggleBtn.type = 'button';
    manualToggleBtn.className = 'wb-meta-btn';
    manualToggleBtn.textContent = 'Edit';
    manualToggleBtn.addEventListener('click', () => setManualBoxOpen(!isManualOpen));

    metaActions.append(recentBtn, manualToggleBtn);
    cardMeta.append(metaLeft, metaActions);

    // Tier 3 Manual input box
    const manualBox = document.createElement('div');
    manualBox.className = 'wb-manual-box';
    manualBox.hidden = true;

    const manualInput = document.createElement('input');
    manualInput.type = 'text';
    manualInput.className = 'wb-manual-input';
    manualInput.placeholder = 'Paste or type Russian subtitle line…';
    manualInput.setAttribute('aria-label', 'Manual subtitle line');
    manualInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyManualLine();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setManualBoxOpen(false);
      }
    });

    const manualActions = document.createElement('div');
    manualActions.className = 'wb-manual-actions';

    const cancelManualBtn = document.createElement('button');
    cancelManualBtn.type = 'button';
    cancelManualBtn.className = 'wb-manual-btn';
    cancelManualBtn.textContent = 'Cancel';
    cancelManualBtn.addEventListener('click', () => setManualBoxOpen(false));

    const applyManualBtn = document.createElement('button');
    applyManualBtn.type = 'button';
    applyManualBtn.className = 'wb-manual-btn wb-manual-btn-primary';
    applyManualBtn.textContent = 'Apply';
    applyManualBtn.addEventListener('click', applyManualLine);

    manualActions.append(cancelManualBtn, applyManualBtn);
    manualBox.append(manualInput, manualActions);

    // Collapsible rolling buffer panel
    const bufferPanel = document.createElement('div');
    bufferPanel.className = 'wb-buffer-panel';
    bufferPanel.hidden = true;
    bufferPanel.setAttribute('aria-label', 'Recent captured subtitles');

    lineCard.append(lineHead, enLine, dictCard, cardMeta, manualBox, bufferPanel);

    subtitleZone.append(divider, lineCard);

    const chatZone = document.createElement('div');
    chatZone.className = 'wb-chat-zone';

    const messages = document.createElement('div');
    messages.className = 'wb-messages';
    messages.setAttribute('aria-live', 'polite');

    chatZone.appendChild(messages);
    body.append(subtitleZone, chatZone);
    bodyContainer.appendChild(body);

    // Pinned Footer Input Bar
    const footer = document.createElement('footer');
    footer.className = 'wb-footer';

    // Phase 3: Removable [Focus: ...] chip
    const focusBar = document.createElement('div');
    focusBar.className = 'wb-focus-bar';
    focusBar.hidden = true;

    const focusChip = document.createElement('div');
    focusChip.className = 'wb-focus-chip';

    const focusChipText = document.createElement('span');
    focusChipText.className = 'wb-focus-chip-text';

    const focusChipClear = createIconButton({
      className: 'wb-focus-chip-clear',
      icon: ICONS.close,
      title: 'Clear focused selection',
      onClick: () => {
        clearTokenSelection();
        focusInput();
      }
    });

    const focusBookmarkBtn = createIconButton({
      className: 'wb-bookmark-btn wb-focus-bookmark',
      icon: ICONS.bookmark,
      title: 'Save focused phrase',
      onClick: (e) => handleBookmarkToggle(e, buildQuickCheckCandidate)
    });
    focusBookmarkBtn.hidden = true;
    focusBookmarkBtn.setAttribute('aria-pressed', 'false');

    focusChip.append(focusChipText, focusChipClear);
    focusBar.append(focusChip, focusBookmarkBtn);

    const inputRow = document.createElement('div');
    inputRow.className = 'wb-input-row';

    const input = document.createElement('textarea');
    input.className = 'wb-input';
    input.rows = 1;
    input.placeholder = 'Ask about this line…';
    input.setAttribute('aria-label', 'Ask Watch Buddy about this line');
    input.addEventListener('input', autoResizeInput);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitMessage();
      }
    });

    const sendBtn = createIconButton({
      className: 'wb-send-btn',
      icon: ICONS.send,
      title: 'Send message',
      onClick: submitMessage
    });

    inputRow.append(input, sendBtn);

    const hint = document.createElement('div');
    hint.className = 'wb-hint';
    hint.innerHTML =
      '<span><kbd>Ctrl</kbd>+<kbd>Space</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd></span><span><kbd>Esc</kbd> close &amp; resume</span>';

    footer.append(focusBar, inputRow, hint);

    // Pull-down Settings overlay sheet (slides down beneath the pinned header)
    const settingsBackdrop = document.createElement('div');
    settingsBackdrop.className = 'wb-settings-backdrop';
    settingsBackdrop.addEventListener('click', () => setSettingsOpen(false));

    const settingsSheet = document.createElement('div');
    settingsSheet.className = 'wb-settings-sheet';
    settingsSheet.setAttribute('role', 'region');
    settingsSheet.setAttribute('aria-label', 'Watch Buddy settings');
    settingsSheet.addEventListener('click', (e) => {
      const target = e.target;
      if (styledSelectControllers.some((c) => c.isOpen())) {
        if (!(target instanceof Element && target.closest('.wb-select-wrap'))) {
          closeAllStyledSelects();
        }
      }
      if (!isBibleDeleteConfirmOpen) return;
      if (
        refs?.bibleDeleteWrap &&
        target instanceof Element &&
        refs.bibleDeleteWrap.contains(target)
      ) {
        return;
      }
      setBibleDeleteConfirmOpen(false);
    });

    // Pinned 3-tab segmented control bar
    const settingsTabsBar = document.createElement('div');
    settingsTabsBar.className = 'wb-settings-tabs-bar';
    const settingsTabs = document.createElement('div');
    settingsTabs.className = 'wb-settings-tabs';
    settingsTabs.setAttribute('role', 'tablist');
    settingsTabs.setAttribute('aria-label', 'Settings sections');

    const settingsTabButtons = {};
    const settingsTabDefs = [
      { id: 'general', label: 'General' },
      { id: 'ai', label: 'AI' },
      { id: 'anki', label: 'Anki' }
    ];
    for (const tab of settingsTabDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wb-settings-tab-btn';
      btn.textContent = tab.label;
      btn.setAttribute('role', 'tab');
      btn.dataset.tab = tab.id;
      const isInitial = tab.id === activeSettingsTab;
      btn.classList.toggle('wb-active', isInitial);
      btn.setAttribute('aria-selected', String(isInitial));
      btn.addEventListener('click', () => setActiveSettingsTab(tab.id));
      settingsTabButtons[tab.id] = btn;
      settingsTabs.appendChild(btn);
    }
    settingsTabsBar.appendChild(settingsTabs);

    const settingsScroll = document.createElement('div');
    settingsScroll.className = 'wb-settings-scroll';

    const generalPanel = document.createElement('div');
    generalPanel.className = 'wb-settings-panel';
    generalPanel.setAttribute('role', 'tabpanel');
    generalPanel.dataset.tab = 'general';
    generalPanel.hidden = activeSettingsTab !== 'general';

    const aiPanel = document.createElement('div');
    aiPanel.className = 'wb-settings-panel';
    aiPanel.setAttribute('role', 'tabpanel');
    aiPanel.dataset.tab = 'ai';
    aiPanel.hidden = activeSettingsTab !== 'ai';

    const ankiPanel = document.createElement('div');
    ankiPanel.className = 'wb-settings-panel';
    ankiPanel.setAttribute('role', 'tabpanel');
    ankiPanel.dataset.tab = 'anki';
    ankiPanel.hidden = activeSettingsTab !== 'anki';

    const settingsPanels = {
      general: generalPanel,
      ai: aiPanel,
      anki: ankiPanel
    };

    const createSettingsField = (labelText, controlEl) => {
      const field = document.createElement('div');
      field.className = 'wb-settings-field';
      const microLabel = document.createElement('div');
      microLabel.className = 'wb-settings-micro-label';
      microLabel.textContent = labelText;
      field.append(microLabel, controlEl);
      return field;
    };

    // Theme section (General tab)
    const themeSection = document.createElement('div');
    themeSection.className = 'wb-settings-section';
    const themeLabel = document.createElement('div');
    themeLabel.className = 'wb-settings-label';
    themeLabel.textContent = 'Theme';
    const themeGrid = document.createElement('div');
    themeGrid.className = 'wb-settings-theme-grid';

    const themeOptions = [
      { id: 'slate', label: 'Cinema Slate', icon: ICONS.moon },
      { id: 'paper', label: 'Warm Alabaster', icon: ICONS.sun }
    ];
    const themeButtons = {};
    for (const opt of themeOptions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wb-settings-theme-btn';
      btn.innerHTML = `${opt.icon}<span>${opt.label}</span>`;
      btn.addEventListener('click', () => applyTheme(opt.id, true));
      themeButtons[opt.id] = btn;
      themeGrid.appendChild(btn);
    }
    const edgeTabToggleRow = document.createElement('label');
    edgeTabToggleRow.className = 'wb-anki-toggle wb-edge-tab-toggle-row';
    const edgeTabToggle = document.createElement('input');
    edgeTabToggle.type = 'checkbox';
    edgeTabToggle.checked = settingsState.showEdgeTab !== false;
    edgeTabToggle.addEventListener('change', async () => {
      const nextVal = Boolean(edgeTabToggle.checked);
      settingsState.showEdgeTab = nextVal;
      syncEdgeTabVisibility();
      if (Store?.saveSettings) {
        await Store.saveSettings({ showEdgeTab: nextVal });
      }
    });
    const edgeTabToggleText = document.createElement('span');
    edgeTabToggleText.textContent = 'Show edge pull-tab (mouse toggle)';
    edgeTabToggleRow.append(edgeTabToggle, edgeTabToggleText);

    const seekOnStepToggleRow = document.createElement('label');
    seekOnStepToggleRow.className = 'wb-anki-toggle';
    const seekOnStepToggle = document.createElement('input');
    seekOnStepToggle.type = 'checkbox';
    seekOnStepToggle.checked = Boolean(settingsState.seekOnStep);
    seekOnStepToggle.addEventListener('change', () => {
      setSeekOnStep(seekOnStepToggle.checked, true);
    });
    const seekOnStepToggleText = document.createElement('span');
    seekOnStepToggleText.textContent = 'Seek video timeline when stepping lines';
    seekOnStepToggleRow.append(seekOnStepToggle, seekOnStepToggleText);

    themeSection.append(themeLabel, themeGrid, edgeTabToggleRow, seekOnStepToggleRow);

    // API Key section
    const apiSection = document.createElement('div');
    apiSection.className = 'wb-settings-section';
    const apiLabel = document.createElement('div');
    apiLabel.className = 'wb-settings-label';
    apiLabel.textContent = 'Gemini API Key';
    const apiRow = document.createElement('div');
    apiRow.className = 'wb-settings-row';
    const apiKeyInput = document.createElement('input');
    apiKeyInput.type = 'text';
    apiKeyInput.className = 'wb-settings-input wb-secret-input';
    apiKeyInput.placeholder = 'AIza…';
    apiKeyInput.autocomplete = 'off';
    apiKeyInput.spellcheck = false;
    apiKeyInput.setAttribute('data-lpignore', 'true');
    apiKeyInput.setAttribute('data-1p-ignore', 'true');
    apiKeyInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveSettingsApiKey();
      }
    });
    const apiKeySaveBtn = document.createElement('button');
    apiKeySaveBtn.type = 'button';
    apiKeySaveBtn.className = 'wb-settings-btn wb-settings-btn-primary';
    apiKeySaveBtn.textContent = 'Save';
    apiKeySaveBtn.addEventListener('click', saveSettingsApiKey);
    apiRow.append(apiKeyInput, apiKeySaveBtn);
    const apiKeyStatus = document.createElement('div');
    apiKeyStatus.className = 'wb-settings-status';
    apiKeyStatus.textContent = '';
    apiSection.append(apiLabel, apiRow, apiKeyStatus);

    // Model section
    const modelSection = document.createElement('div');
    modelSection.className = 'wb-settings-section';
    const modelLabel = document.createElement('div');
    modelLabel.className = 'wb-settings-label';
    modelLabel.textContent = 'Model';
    const modelSelect = document.createElement('select');
    modelSelect.className = 'wb-settings-select';
    modelSelect.setAttribute('aria-label', 'Buddy model');
    const optLite = new Option('gemini-3.5-flash-lite (default)', 'gemini-3.5-flash-lite');
    const optFlash = new Option('gemini-3.8-flash', 'gemini-3.8-flash');
    const optCustom = new Option('Custom model…', Store?.CUSTOM_MODEL_SENTINEL || '__custom__');
    modelSelect.append(optLite, optFlash, optCustom);
    modelSelect.addEventListener('change', async () => {
      settingsState.modelPreset = modelSelect.value;
      renderSettingsModelUI();
      await Store?.saveSettings({ modelPreset: settingsState.modelPreset });
      if (settingsState.modelPreset === (Store?.CUSTOM_MODEL_SENTINEL || '__custom__')) {
        customModelInput.focus({ preventScroll: true });
      }
    });

    const customModelRow = document.createElement('div');
    customModelRow.className = 'wb-settings-row';
    customModelRow.hidden = true;
    const customModelInput = document.createElement('input');
    customModelInput.type = 'text';
    customModelInput.className = 'wb-settings-input';
    customModelInput.placeholder = 'e.g. gemini-2.5-flash';
    customModelInput.autocomplete = 'off';
    customModelInput.spellcheck = false;
    customModelInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveSettingsCustomModel();
      }
    });
    const customModelSaveBtn = document.createElement('button');
    customModelSaveBtn.type = 'button';
    customModelSaveBtn.className = 'wb-settings-btn';
    customModelSaveBtn.textContent = 'Apply';
    customModelSaveBtn.addEventListener('click', saveSettingsCustomModel);
    customModelRow.append(customModelInput, customModelSaveBtn);
    const modelSelectCtrl = createStyledSelectWrapper(modelSelect, 'Buddy model');
    modelSection.append(modelLabel, modelSelectCtrl.wrap, customModelRow);

    // Saved Context section
    const bibleSection = document.createElement('div');
    bibleSection.className = 'wb-settings-section';
    const bibleLabelRow = document.createElement('div');
    bibleLabelRow.className = 'wb-settings-label-row';
    const bibleLabel = document.createElement('div');
    bibleLabel.className = 'wb-settings-label';
    bibleLabel.textContent = 'Saved Contexts';

    const helpWrap = document.createElement('span');
    helpWrap.className = 'wb-help-wrap';
    const helpBtn = document.createElement('button');
    helpBtn.type = 'button';
    helpBtn.className = 'wb-help-icon';
    helpBtn.textContent = '?';
    helpBtn.setAttribute('aria-label', 'What is Saved Context?');
    const helpTooltip = document.createElement('span');
    helpTooltip.className = 'wb-help-tooltip';
    helpTooltip.setAttribute('role', 'tooltip');
    helpTooltip.textContent =
      'Spoiler-free Markdown notes (premise, characters, plot state, and recurring grammar) sent to your buddy so it remembers your show across episodes. Click Wrap Episode in the header to auto-update it.';
    helpWrap.append(helpBtn, helpTooltip);
    bibleLabelRow.append(bibleLabel, helpWrap);

    const bibleSelect = document.createElement('select');
    bibleSelect.className = 'wb-settings-select';
    bibleSelect.setAttribute('aria-label', 'Active Saved Context');
    bibleSelect.addEventListener('change', async () => {
      const nextId = bibleSelect.value;
      settingsState.activeBibleId = nextId;
      setBibleDeleteConfirmOpen(false);
      setWrapPopoverOpen(false);
      hideMismatchBanner();
      closeSettingsBibleEditor();
      await Store?.saveSettings({ activeBibleId: nextId });
      renderSettingsBibleUI();
      refreshActiveBibleBadge();
    });

    const bibleBtnRow = document.createElement('div');
    bibleBtnRow.className = 'wb-settings-row';
    const bibleNewBtn = document.createElement('button');
    bibleNewBtn.type = 'button';
    bibleNewBtn.className = 'wb-settings-btn';
    bibleNewBtn.textContent = '+ New';
    bibleNewBtn.addEventListener('click', () => {
      setBibleDeleteConfirmOpen(false);
      openSettingsBibleEditor(null);
    });
    const bibleEditBtn = document.createElement('button');
    bibleEditBtn.type = 'button';
    bibleEditBtn.className = 'wb-settings-btn';
    bibleEditBtn.textContent = 'Edit';
    bibleEditBtn.disabled = true;
    bibleEditBtn.addEventListener('click', () => {
      setBibleDeleteConfirmOpen(false);
      const active = settingsState.showBibles.find((b) => b.id === settingsState.activeBibleId);
      if (active) openSettingsBibleEditor(active);
    });
    const bibleDeleteWrap = document.createElement('div');
    bibleDeleteWrap.className = 'wb-bible-delete-wrap';

    const bibleDeleteBtn = document.createElement('button');
    bibleDeleteBtn.type = 'button';
    bibleDeleteBtn.className = 'wb-settings-btn wb-settings-btn-danger';
    bibleDeleteBtn.textContent = 'Delete';
    bibleDeleteBtn.disabled = true;
    bibleDeleteBtn.setAttribute('aria-expanded', 'false');
    bibleDeleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const active = settingsState.showBibles.find((b) => b.id === settingsState.activeBibleId);
      if (!active) return;
      setBibleDeleteConfirmOpen(!isBibleDeleteConfirmOpen);
    });

    const bibleDeleteConfirm = document.createElement('div');
    bibleDeleteConfirm.className = 'wb-bible-delete-confirm';
    bibleDeleteConfirm.setAttribute('role', 'group');
    bibleDeleteConfirm.setAttribute('aria-label', 'Confirm delete saved context');
    bibleDeleteConfirm.setAttribute('aria-hidden', 'true');

    const bibleDeleteCancelBtn = document.createElement('button');
    bibleDeleteCancelBtn.type = 'button';
    bibleDeleteCancelBtn.className = 'wb-bible-delete-cancel';
    bibleDeleteCancelBtn.textContent = 'Cancel';
    bibleDeleteCancelBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setBibleDeleteConfirmOpen(false);
    });

    const bibleDeleteYesBtn = document.createElement('button');
    bibleDeleteYesBtn.type = 'button';
    bibleDeleteYesBtn.className = 'wb-bible-delete-yes';
    bibleDeleteYesBtn.textContent = 'Delete';
    bibleDeleteYesBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const active = settingsState.showBibles.find((b) => b.id === settingsState.activeBibleId);
      setBibleDeleteConfirmOpen(false);
      if (!active) return;
      await Store?.deleteShowBible(active.id);
      closeSettingsBibleEditor();
      await refreshSettingsSheet();
      refreshActiveBibleBadge();
      setSettingsStatus(bibleStatus, `Deleted "${active.name}".`);
    });

    bibleDeleteConfirm.append(bibleDeleteCancelBtn, bibleDeleteYesBtn);
    bibleDeleteWrap.append(bibleDeleteBtn, bibleDeleteConfirm);
    bibleBtnRow.append(bibleNewBtn, bibleEditBtn, bibleDeleteWrap);

    const bibleEditor = document.createElement('div');
    bibleEditor.className = 'wb-settings-editor';
    bibleEditor.hidden = true;
    const bibleNameInput = document.createElement('input');
    bibleNameInput.type = 'text';
    bibleNameInput.className = 'wb-settings-input';
    bibleNameInput.placeholder = 'Show title (e.g. Youjo Senki)';
    const bibleEpisodeInput = document.createElement('input');
    bibleEpisodeInput.type = 'text';
    bibleEpisodeInput.className = 'wb-settings-input';
    bibleEpisodeInput.placeholder = 'e.g., S2E1 — tells Gemini where to stop';
    bibleEpisodeInput.setAttribute('aria-label', 'Current Episode / Spoiler Ceiling');
    const bibleContentInput = document.createElement('textarea');
    bibleContentInput.className = 'wb-settings-textarea';
    bibleContentInput.placeholder =
      'Markdown notes: premise, characters, episode log, dub glossary…';
    const bibleEditorActions = document.createElement('div');
    bibleEditorActions.className = 'wb-settings-editor-actions';
    const bibleUndoWrapBtn = document.createElement('button');
    bibleUndoWrapBtn.type = 'button';
    bibleUndoWrapBtn.className = 'wb-settings-btn wb-undo-wrap-btn';
    bibleUndoWrapBtn.textContent = 'Undo Last Wrap';
    bibleUndoWrapBtn.hidden = true;
    bibleUndoWrapBtn.addEventListener('click', handleSettingsUndoWrap);
    const bibleCancelBtn = document.createElement('button');
    bibleCancelBtn.type = 'button';
    bibleCancelBtn.className = 'wb-settings-btn';
    bibleCancelBtn.textContent = 'Cancel';
    bibleCancelBtn.addEventListener('click', closeSettingsBibleEditor);
    const bibleSaveBtn = document.createElement('button');
    bibleSaveBtn.type = 'button';
    bibleSaveBtn.className = 'wb-settings-btn wb-settings-btn-primary';
    bibleSaveBtn.textContent = 'Save Context';
    bibleSaveBtn.addEventListener('click', saveSettingsBible);
    bibleEditorActions.append(bibleUndoWrapBtn, bibleCancelBtn, bibleSaveBtn);
    bibleEditor.append(bibleNameInput, bibleEpisodeInput, bibleContentInput, bibleEditorActions);

    const bibleStatus = document.createElement('div');
    bibleStatus.className = 'wb-settings-status';
    bibleStatus.textContent = 'Using General Russian mode.';

    const bibleSelectCtrl = createStyledSelectWrapper(bibleSelect, 'Active Saved Context');
    bibleSection.append(bibleLabelRow, bibleSelectCtrl.wrap, bibleBtnRow, bibleEditor, bibleStatus);

    // AnkiConnect section — 3 labeled sub-blocks (Anki tab)
    const ankiConnSection = document.createElement('div');
    ankiConnSection.className = 'wb-settings-section';
    const ankiHead = document.createElement('div');
    ankiHead.className = 'wb-anki-head';
    const ankiLabel = document.createElement('div');
    ankiLabel.className = 'wb-settings-label';
    ankiLabel.textContent = 'Connection';
    const ankiStatusPill = document.createElement('span');
    ankiStatusPill.className = 'wb-anki-status-pill';
    ankiStatusPill.textContent = 'Not tested';
    ankiHead.append(ankiLabel, ankiStatusPill);

    const ankiUrlRow = document.createElement('div');
    ankiUrlRow.className = 'wb-settings-row';
    const ankiUrlInput = document.createElement('input');
    ankiUrlInput.type = 'text';
    ankiUrlInput.className = 'wb-settings-input';
    ankiUrlInput.placeholder = 'http://127.0.0.1:8765';
    ankiUrlInput.autocomplete = 'off';
    ankiUrlInput.spellcheck = false;
    ankiUrlInput.setAttribute('aria-label', 'AnkiConnect endpoint URL');
    ankiUrlInput.addEventListener('change', async () => {
      const url =
        ankiUrlInput.value.trim().replace(/\/+$/, '') ||
        Store?.DEFAULT_ANKI_SETTINGS?.url ||
        'http://127.0.0.1:8765';
      if (Store?.saveAnkiSettings) {
        ankiSettingsState = await Store.saveAnkiSettings({ url });
      }
    });
    ankiUrlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        checkDrawerAnki();
      }
    });
    const ankiTestBtn = document.createElement('button');
    ankiTestBtn.type = 'button';
    ankiTestBtn.className = 'wb-settings-btn';
    ankiTestBtn.textContent = 'Test / Refresh';
    ankiTestBtn.addEventListener('click', checkDrawerAnki);
    ankiUrlRow.append(ankiUrlInput, ankiTestBtn);

    const ankiDeckSelect = document.createElement('select');
    ankiDeckSelect.className = 'wb-settings-select';
    ankiDeckSelect.setAttribute('aria-label', 'Anki target deck');
    ankiDeckSelect.appendChild(new Option('Select Anki deck…', ''));
    ankiDeckSelect.addEventListener('change', async () => {
      if (Store?.saveAnkiSettings) {
        ankiSettingsState = await Store.saveAnkiSettings({ deckName: ankiDeckSelect.value });
        renderDrawerAnkiDeckPreview();
        if (ankiSettingsState.deckName) {
          setSettingsStatus(
            ankiStatusText,
            `Target deck: ${formatDrawerAnkiDeckPreview(ankiSettingsState)}`,
            'ok'
          );
        } else {
          setSettingsStatus(ankiStatusText, '');
        }
      }
    });

    const ankiSubdeckInput = document.createElement('input');
    ankiSubdeckInput.type = 'text';
    ankiSubdeckInput.className = 'wb-settings-input';
    ankiSubdeckInput.placeholder = 'Subdeck (optional, e.g. WatchBuddy)';
    ankiSubdeckInput.autocomplete = 'off';
    ankiSubdeckInput.spellcheck = false;
    ankiSubdeckInput.setAttribute('aria-label', 'Anki subdeck name');
    ankiSubdeckInput.addEventListener('input', renderDrawerAnkiDeckPreview);
    ankiSubdeckInput.addEventListener('change', async () => {
      if (Store?.saveAnkiSettings) {
        const subdeckName = Store.sanitizeAnkiDeckSegment(ankiSubdeckInput.value, '');
        ankiSettingsState = await Store.saveAnkiSettings({ subdeckName });
        ankiSubdeckInput.value = ankiSettingsState.subdeckName;
        renderDrawerAnkiDeckPreview();
      }
    });

    const ankiSplitToggle = document.createElement('label');
    ankiSplitToggle.className = 'wb-anki-toggle';
    const ankiSplitContext = document.createElement('input');
    ankiSplitContext.type = 'checkbox';
    ankiSplitContext.checked = false;
    ankiSplitContext.addEventListener('change', handleDrawerSplitContextToggle);
    const ankiSplitText = document.createElement('span');
    ankiSplitText.textContent = 'Split subdeck by context';
    ankiSplitToggle.append(ankiSplitContext, ankiSplitText);

    const ankiDeckPreview = document.createElement('div');
    ankiDeckPreview.className = 'wb-anki-deck-preview';
    ankiDeckPreview.hidden = true;

    const ankiModelInput = document.createElement('input');
    ankiModelInput.type = 'text';
    ankiModelInput.className = 'wb-settings-input';
    ankiModelInput.placeholder = 'Note type (e.g. WatchBuddy)';
    ankiModelInput.autocomplete = 'off';
    ankiModelInput.spellcheck = false;
    ankiModelInput.setAttribute('aria-label', 'Anki note type');
    ankiModelInput.addEventListener('change', async () => {
      const modelName =
        ankiModelInput.value.trim() || Store?.DEFAULT_ANKI_SETTINGS?.modelName || 'WatchBuddy';
      if (Store?.saveAnkiSettings) {
        ankiSettingsState = await Store.saveAnkiSettings({ modelName });
        ankiModelInput.value = ankiSettingsState.modelName;
      }
    });

    const ankiToggle = document.createElement('label');
    ankiToggle.className = 'wb-anki-toggle';
    const ankiFrontSentence = document.createElement('input');
    ankiFrontSentence.type = 'checkbox';
    ankiFrontSentence.checked = true;
    ankiFrontSentence.addEventListener('change', handleDrawerFrontSentenceToggle);
    const ankiToggleText = document.createElement('span');
    ankiToggleText.textContent = 'Show sentence context on Front';
    ankiToggle.append(ankiFrontSentence, ankiToggleText);

    const ankiTtsToggle = document.createElement('label');
    ankiTtsToggle.className = 'wb-anki-toggle';
    const ankiEnableTts = document.createElement('input');
    ankiEnableTts.type = 'checkbox';
    ankiEnableTts.checked = true;
    ankiEnableTts.addEventListener('change', handleDrawerTtsToggle);
    const ankiTtsToggleText = document.createElement('span');
    ankiTtsToggleText.textContent = 'Russian audio playback (Anki TTS)';
    ankiTtsToggle.append(ankiEnableTts, ankiTtsToggleText);

    const ankiStatusText = document.createElement('div');
    ankiStatusText.className = 'wb-settings-status';

    const ankiDeckSelectCtrl = createStyledSelectWrapper(ankiDeckSelect, 'Anki target deck');

    ankiConnSection.append(ankiHead, createSettingsField('AnkiConnect URL', ankiUrlRow));

    const ankiDeckSection = document.createElement('div');
    ankiDeckSection.className = 'wb-settings-section';
    const ankiDeckLabel = document.createElement('div');
    ankiDeckLabel.className = 'wb-settings-label';
    ankiDeckLabel.textContent = 'Deck Routing';
    ankiDeckSection.append(
      ankiDeckLabel,
      createSettingsField('Parent Deck', ankiDeckSelectCtrl.wrap),
      createSettingsField('Subdeck Name', ankiSubdeckInput),
      ankiSplitToggle,
      ankiDeckPreview
    );

    const ankiCardSection = document.createElement('div');
    ankiCardSection.className = 'wb-settings-section';
    const ankiCardLabel = document.createElement('div');
    ankiCardLabel.className = 'wb-settings-label';
    ankiCardLabel.textContent = 'Card Options';
    ankiCardSection.append(
      ankiCardLabel,
      createSettingsField('Note Type', ankiModelInput),
      ankiToggle,
      ankiTtsToggle,
      ankiStatusText
    );

    generalPanel.append(themeSection, bibleSection);
    aiPanel.append(apiSection, modelSection);
    ankiPanel.append(ankiConnSection, ankiDeckSection, ankiCardSection);
    settingsScroll.append(generalPanel, aiPanel, ankiPanel);
    settingsSheet.append(settingsTabsBar, settingsScroll);

    // v0.2.0: Bookmarks overlay sheet (toggled via header Bookmark icon)
    const vaultView = document.createElement('div');
    vaultView.className = 'wb-vault-view';
    vaultView.setAttribute('aria-hidden', 'true');
    vaultView.setAttribute('role', 'region');
    vaultView.setAttribute('aria-label', 'Bookmarks');
    vaultView.addEventListener('click', (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (
        pendingAnkiDeleteItemIds.length > 0 &&
        isAnkiDeleteAnchored &&
        !target.closest('.wb-anki-delete-modal, .wb-vault-delete-anki-btn, .wb-batch-delete-btn')
      ) {
        setDrawerAnkiDeleteOpen(null);
      }
      if (
        isSyncConfirmOpen &&
        isSyncConfirmAnchored &&
        !target.closest('.wb-sync-modal, .wb-batch-send-btn')
      ) {
        setSyncConfirmOpen(false);
      }
    });

    const vaultHeader = document.createElement('div');
    vaultHeader.className = 'wb-vault-header';
    const vaultTitleRow = document.createElement('div');
    vaultTitleRow.className = 'wb-vault-title-row';
    const vaultTitle = document.createElement('h2');
    vaultTitle.className = 'wb-vault-title';
    vaultTitle.textContent = 'Bookmarks';
    const vaultCount = document.createElement('span');
    vaultCount.className = 'wb-vault-count';
    vaultCount.textContent = '0';
    vaultTitleRow.append(vaultTitle, vaultCount);
    const vaultHeaderActions = document.createElement('div');
    vaultHeaderActions.className = 'wb-vault-header-actions';

    const vaultSyncBtn = document.createElement('button');
    vaultSyncBtn.type = 'button';
    vaultSyncBtn.className = 'wb-vault-sync-btn';
    vaultSyncBtn.textContent = 'Sync (0)';
    vaultSyncBtn.disabled = true;
    vaultSyncBtn.title = 'Sync new bookmarks to Anki';
    vaultSyncBtn.addEventListener('click', () => setSyncConfirmOpen(true));

    const vaultBackBtn = createIconButton({
      className: 'wb-icon-btn',
      icon: ICONS.close,
      title: 'Back to study view',
      onClick: () => setVaultOpen(false)
    });
    vaultHeaderActions.append(vaultSyncBtn, vaultBackBtn);
    vaultHeader.append(vaultTitleRow, vaultHeaderActions);

    const vaultControls = document.createElement('div');
    vaultControls.className = 'wb-vault-controls';

    const vaultSearchWrap = document.createElement('div');
    vaultSearchWrap.className = 'wb-vault-search-wrap';
    const vaultSearchIcon = document.createElement('span');
    vaultSearchIcon.className = 'wb-vault-search-icon';
    vaultSearchIcon.innerHTML = ICONS.search;
    const vaultSearchInput = document.createElement('input');
    vaultSearchInput.type = 'search';
    vaultSearchInput.className = 'wb-vault-search';
    vaultSearchInput.placeholder = 'Search words, meanings, shows…';
    vaultSearchInput.setAttribute('aria-label', 'Search saved items');
    vaultSearchInput.addEventListener('input', () => {
      vaultSearchQuery = vaultSearchInput.value;
      renderDrawerVault();
    });
    vaultSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && vaultSearchInput.value) {
        e.preventDefault();
        e.stopPropagation();
        vaultSearchInput.value = '';
        vaultSearchQuery = '';
        renderDrawerVault();
      }
    });
    vaultSearchWrap.append(vaultSearchIcon, vaultSearchInput);

    const vaultFilters = document.createElement('div');
    vaultFilters.className = 'wb-vault-filters';
    vaultFilters.setAttribute('role', 'tablist');
    vaultFilters.setAttribute('aria-label', 'Filter saved items');
    const vaultFilterBtns = {};
    const filterDefs = [
      { id: 'all', label: 'All' },
      { id: 'word', label: 'Words' },
      { id: 'phrase', label: 'Phrases' }
    ];
    for (const def of filterDefs) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'wb-vault-pill';
      pill.dataset.filterType = def.id;
      pill.setAttribute('role', 'tab');
      pill.textContent = def.label;
      pill.addEventListener('click', () => {
        vaultFilterType = def.id;
        renderDrawerVault();
      });
      vaultFilterBtns[def.id] = pill;
      vaultFilters.appendChild(pill);
    }

    const vaultFilterRight = document.createElement('div');
    vaultFilterRight.className = 'wb-vault-filter-right';

    const vaultBatchBinBtn = document.createElement('button');
    vaultBatchBinBtn.type = 'button';
    vaultBatchBinBtn.className = 'wb-vault-bin-btn';
    vaultBatchBinBtn.textContent = 'Send to bin';
    vaultBatchBinBtn.hidden = true;
    vaultBatchBinBtn.title = 'Send selected to Recycle Bin';
    vaultBatchBinBtn.setAttribute('aria-label', 'Send selected to Recycle Bin');
    vaultBatchBinBtn.addEventListener('click', async () => {
      if (selectedBatchIds.length === 0 || !Store?.removeSavedItems) return;
      const ids = selectedBatchIds.slice();
      setDrawerAnkiDeleteOpen(null);
      const res = await Store.removeSavedItems(ids, { moveToTrash: true });
      for (const id of ids) {
        expandedVaultIds.delete(id);
      }
      await refreshSavedItemsCache();
      if (res?.removedCount > 0) {
        const noun = res.removedCount === 1 ? 'item' : 'items';
        showToast(`Moved ${res.removedCount} ${noun} to Recycle Bin.`);
      }
    });

    const vaultTrashBtn = document.createElement('button');
    vaultTrashBtn.type = 'button';
    vaultTrashBtn.className = 'wb-vault-trash-btn';
    vaultTrashBtn.title = 'Recycle Bin';
    vaultTrashBtn.setAttribute('aria-label', 'Recycle Bin');
    vaultTrashBtn.setAttribute('aria-haspopup', 'dialog');
    const vaultTrashIcon = document.createElement('span');
    vaultTrashIcon.className = 'wb-vault-trash-icon';
    vaultTrashIcon.innerHTML = ICONS.trash;
    const vaultTrashCount = document.createElement('span');
    vaultTrashCount.className = 'wb-vault-trash-count';
    vaultTrashCount.hidden = true;
    vaultTrashCount.textContent = '0';
    vaultTrashBtn.append(vaultTrashIcon, vaultTrashCount);
    vaultTrashBtn.addEventListener('click', () => setTrashModalOpen(true));
    vaultFilterRight.append(vaultBatchBinBtn, vaultTrashBtn);
    vaultFilters.appendChild(vaultFilterRight);

    const vaultSourceWrap = document.createElement('div');
    vaultSourceWrap.className = 'wb-vault-source-wrap';
    vaultSourceWrap.hidden = true;

    const vaultSourceBox = document.createElement('div');
    vaultSourceBox.className = 'wb-vault-source-box';

    const vaultSourceTrigger = document.createElement('button');
    vaultSourceTrigger.type = 'button';
    vaultSourceTrigger.className = 'wb-vault-source-trigger';
    vaultSourceTrigger.setAttribute('aria-haspopup', 'listbox');
    vaultSourceTrigger.setAttribute('aria-expanded', 'false');
    vaultSourceTrigger.setAttribute('aria-label', 'Filter bookmarks by context');
    vaultSourceTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      setVaultSourceMenuOpen(!isVaultSourceMenuOpen);
    });

    const vaultSourceTriggerDot = document.createElement('span');
    vaultSourceTriggerDot.className = 'wb-context-item-dot';
    const vaultSourceTriggerLabel = document.createElement('span');
    vaultSourceTriggerLabel.className = 'wb-vault-source-trigger-label';
    vaultSourceTriggerLabel.textContent = 'All contexts';
    const vaultSourceTriggerCount = document.createElement('span');
    vaultSourceTriggerCount.className = 'wb-vault-source-option-count';
    vaultSourceTriggerCount.textContent = '0';
    const vaultSourceChevron = document.createElement('span');
    vaultSourceChevron.className = 'wb-vault-chevron';
    vaultSourceChevron.innerHTML = ICONS.chevron;
    vaultSourceTrigger.append(
      vaultSourceTriggerDot,
      vaultSourceTriggerLabel,
      vaultSourceTriggerCount,
      vaultSourceChevron
    );

    const vaultSourceList = document.createElement('div');
    vaultSourceList.className = 'wb-vault-source-list';
    vaultSourceList.setAttribute('role', 'listbox');
    vaultSourceList.setAttribute('aria-label', 'Filter bookmarks by context');

    vaultSourceBox.append(vaultSourceTrigger, vaultSourceList);
    vaultSourceWrap.appendChild(vaultSourceBox);

    vaultControls.append(vaultSearchWrap, vaultSourceWrap, vaultFilters);

    const vaultList = document.createElement('div');
    vaultList.className = 'wb-vault-list';
    vaultList.addEventListener('scroll', () => {
      if (
        !suppressVaultScrollClose &&
        pendingAnkiDeleteItemIds.length > 0 &&
        isAnkiDeleteAnchored &&
        activeAnkiDeleteTriggerEl &&
        activeAnkiDeleteTriggerEl !== refs?.batchDeleteBtn
      ) {
        setDrawerAnkiDeleteOpen(null);
      }
    });

    // Recycle Bin pop-up modal inside the Saved Vault view
    const trashBackdrop = document.createElement('div');
    trashBackdrop.className = 'wb-trash-backdrop';
    trashBackdrop.hidden = true;
    trashBackdrop.addEventListener('click', () => setTrashModalOpen(false));

    const trashModal = document.createElement('div');
    trashModal.className = 'wb-trash-modal';
    trashModal.hidden = true;
    trashModal.setAttribute('role', 'dialog');
    trashModal.setAttribute('aria-modal', 'true');
    trashModal.setAttribute('aria-label', 'Recycle Bin');

    const trashHeader = document.createElement('div');
    trashHeader.className = 'wb-trash-header';
    const trashTitleRow = document.createElement('div');
    trashTitleRow.className = 'wb-trash-title-row';
    const trashHeaderIcon = document.createElement('span');
    trashHeaderIcon.className = 'wb-trash-header-icon';
    trashHeaderIcon.innerHTML = ICONS.trash;
    const trashTitle = document.createElement('h3');
    trashTitle.className = 'wb-trash-title';
    trashTitle.textContent = 'Recycle Bin';
    const trashModalCount = document.createElement('span');
    trashModalCount.className = 'wb-vault-count';
    trashModalCount.textContent = '0';
    trashTitleRow.append(trashHeaderIcon, trashTitle, trashModalCount);
    const trashCloseBtn = createIconButton({
      className: 'wb-icon-btn',
      icon: ICONS.close,
      title: 'Close Recycle Bin',
      onClick: () => setTrashModalOpen(false)
    });
    trashHeader.append(trashTitleRow, trashCloseBtn);

    const trashList = document.createElement('div');
    trashList.className = 'wb-trash-list';

    const trashFooter = document.createElement('div');
    trashFooter.className = 'wb-trash-footer';
    trashFooter.hidden = true;

    const trashClearBtn = document.createElement('button');
    trashClearBtn.type = 'button';
    trashClearBtn.className = 'wb-trash-clear-btn';
    trashClearBtn.textContent = 'Clear Bin';
    trashClearBtn.addEventListener('click', () => {
      isConfirmingClearTrash = true;
      renderTrashModal();
    });

    const trashConfirm = document.createElement('div');
    trashConfirm.className = 'wb-trash-confirm';
    trashConfirm.hidden = true;
    const trashConfirmMsg = document.createElement('p');
    trashConfirmMsg.className = 'wb-trash-confirm-msg';
    const trashConfirmActions = document.createElement('div');
    trashConfirmActions.className = 'wb-trash-confirm-actions';
    const trashConfirmCancel = document.createElement('button');
    trashConfirmCancel.type = 'button';
    trashConfirmCancel.className = 'wb-settings-btn';
    trashConfirmCancel.textContent = 'Cancel';
    trashConfirmCancel.addEventListener('click', () => {
      isConfirmingClearTrash = false;
      renderTrashModal();
    });
    const trashConfirmYes = document.createElement('button');
    trashConfirmYes.type = 'button';
    trashConfirmYes.className = 'wb-trash-confirm-yes';
    trashConfirmYes.textContent = 'Yes, Clear';
    trashConfirmYes.addEventListener('click', async () => {
      isConfirmingClearTrash = false;
      await Store?.clearDeletedItems?.();
      await refreshSavedItemsCache();
      showToast('Recycle bin cleared.');
    });
    trashConfirmActions.append(trashConfirmCancel, trashConfirmYes);
    trashConfirm.append(trashConfirmMsg, trashConfirmActions);

    trashFooter.append(trashClearBtn, trashConfirm);
    trashModal.append(trashHeader, trashList, trashFooter);

    // Bulk Anki Sync Confirmation pop-up modal inside Bookmarks view
    const syncBackdrop = document.createElement('div');
    syncBackdrop.className = 'wb-sync-backdrop';
    syncBackdrop.hidden = true;
    syncBackdrop.addEventListener('click', () => setSyncConfirmOpen(false));

    const syncModal = document.createElement('div');
    syncModal.className = 'wb-sync-modal';
    syncModal.hidden = true;
    syncModal.setAttribute('role', 'dialog');
    syncModal.setAttribute('aria-modal', 'true');
    syncModal.setAttribute('aria-label', 'Confirm Anki Sync');

    const syncHeader = document.createElement('div');
    syncHeader.className = 'wb-trash-header';
    const syncTitle = document.createElement('h3');
    syncTitle.className = 'wb-trash-title';
    syncTitle.textContent = 'Sync to Anki';
    const syncCloseBtn = createIconButton({
      className: 'wb-icon-btn',
      icon: ICONS.close,
      title: 'Close',
      onClick: () => setSyncConfirmOpen(false)
    });
    syncHeader.append(syncTitle, syncCloseBtn);

    const syncBody = document.createElement('div');
    syncBody.className = 'wb-sync-body';
    const syncConfirmMsg = document.createElement('p');
    syncConfirmMsg.className = 'wb-sync-msg';
    const syncConfirmMeta = document.createElement('p');
    syncConfirmMeta.className = 'wb-sync-meta';
    syncBody.append(syncConfirmMsg, syncConfirmMeta);

    const syncFooter = document.createElement('div');
    syncFooter.className = 'wb-sync-footer';
    const syncConfirmCancel = document.createElement('button');
    syncConfirmCancel.type = 'button';
    syncConfirmCancel.className = 'wb-settings-btn';
    syncConfirmCancel.textContent = 'Cancel';
    syncConfirmCancel.addEventListener('click', () => setSyncConfirmOpen(false));
    const syncConfirmYes = document.createElement('button');
    syncConfirmYes.type = 'button';
    syncConfirmYes.className = 'wb-sync-confirm-btn';
    syncConfirmYes.textContent = 'Sync Now';
    syncConfirmYes.addEventListener('click', () => {
      const ids = Array.isArray(pendingSyncItemIds) ? pendingSyncItemIds.slice() : null;
      setSyncConfirmOpen(false);
      triggerDrawerAnkiSync('', false, ids);
    });
    syncFooter.append(syncConfirmCancel, syncConfirmYes);
    const syncInner = document.createElement('div');
    syncInner.className = 'wb-sync-inner';
    syncInner.append(syncHeader, syncBody, syncFooter);
    syncModal.appendChild(syncInner);

    const syncSeam = document.createElement('div');
    syncSeam.className = 'wb-sync-seam';
    syncSeam.hidden = true;

    const ankiDeleteBackdrop = document.createElement('div');
    ankiDeleteBackdrop.className = 'wb-sync-backdrop wb-anki-delete-backdrop';
    ankiDeleteBackdrop.hidden = true;
    ankiDeleteBackdrop.addEventListener('click', () => setDrawerAnkiDeleteOpen(null));

    const ankiDeleteModal = document.createElement('div');
    ankiDeleteModal.className = 'wb-sync-modal wb-anki-delete-modal';
    ankiDeleteModal.hidden = true;
    ankiDeleteModal.setAttribute('role', 'dialog');
    ankiDeleteModal.setAttribute('aria-modal', 'true');
    ankiDeleteModal.setAttribute('aria-label', 'Confirm Delete from Anki');

    const ankiDeleteHeader = document.createElement('div');
    ankiDeleteHeader.className = 'wb-trash-header';
    const ankiDeleteTitle = document.createElement('h3');
    ankiDeleteTitle.className = 'wb-trash-title';
    ankiDeleteTitle.textContent = 'Delete from Anki';
    const ankiDeleteCloseBtn = createIconButton({
      className: 'wb-icon-btn',
      icon: ICONS.close,
      title: 'Close',
      onClick: () => setDrawerAnkiDeleteOpen(null)
    });
    ankiDeleteHeader.append(ankiDeleteTitle, ankiDeleteCloseBtn);

    const ankiDeleteBody = document.createElement('div');
    ankiDeleteBody.className = 'wb-sync-body';
    const ankiDeleteMsg = document.createElement('p');
    ankiDeleteMsg.className = 'wb-sync-msg';
    const ankiDeleteMeta = document.createElement('p');
    ankiDeleteMeta.className = 'wb-sync-meta';
    ankiDeleteMeta.textContent =
      'This deletes the card and its review history (whether new or learned) from Anki. Your Watch Buddy bookmark will remain saved.';
    ankiDeleteBody.append(ankiDeleteMsg, ankiDeleteMeta);

    const ankiDeleteFooter = document.createElement('div');
    ankiDeleteFooter.className = 'wb-sync-footer';
    const ankiDeleteCancel = document.createElement('button');
    ankiDeleteCancel.type = 'button';
    ankiDeleteCancel.className = 'wb-settings-btn';
    ankiDeleteCancel.textContent = 'Cancel';
    ankiDeleteCancel.addEventListener('click', () => setDrawerAnkiDeleteOpen(null));
    const ankiDeleteYes = document.createElement('button');
    ankiDeleteYes.type = 'button';
    ankiDeleteYes.className = 'wb-danger-confirm-btn';
    ankiDeleteYes.textContent = 'Delete from Anki';
    ankiDeleteYes.addEventListener('click', () => {
      const ids = pendingAnkiDeleteItemIds.slice();
      setDrawerAnkiDeleteOpen(null);
      if (ids.length > 0) triggerDrawerAnkiDelete(ids);
    });
    ankiDeleteFooter.append(ankiDeleteCancel, ankiDeleteYes);
    const ankiDeleteInner = document.createElement('div');
    ankiDeleteInner.className = 'wb-anki-delete-inner';
    ankiDeleteInner.append(ankiDeleteHeader, ankiDeleteBody, ankiDeleteFooter);
    ankiDeleteModal.appendChild(ankiDeleteInner);

    const ankiDeleteSeam = document.createElement('div');
    ankiDeleteSeam.className = 'wb-anki-delete-seam';
    ankiDeleteSeam.hidden = true;

    const ankiBatchDrawer = document.createElement('div');
    ankiBatchDrawer.className = 'wb-anki-batch-drawer';
    ankiBatchDrawer.setAttribute('aria-hidden', 'true');
    ankiBatchDrawer.setAttribute('aria-label', 'Selected Anki actions');

    const batchDeleteBtn = createIconButton({
      className: 'wb-batch-btn wb-batch-delete-btn',
      icon: ICONS.removeFromBox,
      title: 'Delete selected from Anki',
      onClick: (e) => {
        e.stopPropagation();
        if (
          pendingAnkiDeleteItemIds.length > 0 &&
          isAnkiDeleteAnchored &&
          activeAnkiDeleteTriggerEl === batchDeleteBtn
        ) {
          setDrawerAnkiDeleteOpen(null);
          return;
        }
        if (selectedBatchSyncedIds.length === 0) return;
        const selected = savedItemsCache.filter((i) => selectedBatchSyncedIds.includes(i.id));
        if (selected.length > 0) {
          setDrawerAnkiDeleteOpen(selected, { anchored: true, triggerEl: batchDeleteBtn });
        }
      }
    });
    batchDeleteBtn.hidden = true;

    const batchSendBtn = createIconButton({
      className: 'wb-batch-btn wb-batch-send-btn',
      icon: ICONS.rightArrow,
      title: 'Send selected to Anki',
      onClick: (e) => {
        e.stopPropagation();
        if (
          isSyncConfirmOpen &&
          isSyncConfirmAnchored &&
          activeSyncTriggerEl === batchSendBtn
        ) {
          setSyncConfirmOpen(false);
          return;
        }
        if (selectedBatchUnsyncedIds.length === 0) return;
        setSyncConfirmOpen(true, selectedBatchUnsyncedIds.slice(), {
          anchored: true,
          triggerEl: batchSendBtn
        });
      }
    });
    batchSendBtn.hidden = true;

    const batchBrand = document.createElement('div');
    batchBrand.className = 'wb-batch-brand';
    const batchWordmarkLight = document.createElement('img');
    batchWordmarkLight.className = 'wb-batch-wordmark wb-anki-badge-light';
    batchWordmarkLight.src = chrome.runtime.getURL('assets/anki-wordmark-light.png');
    batchWordmarkLight.alt = 'Anki';
    const batchWordmarkDark = document.createElement('img');
    batchWordmarkDark.className = 'wb-batch-wordmark wb-anki-badge-dark';
    batchWordmarkDark.src = chrome.runtime.getURL('assets/anki-wordmark-dark.png');
    batchWordmarkDark.alt = 'Anki';
    batchBrand.append(batchWordmarkLight, batchWordmarkDark);

    const batchActions = document.createElement('div');
    batchActions.className = 'wb-batch-actions';

    const batchAnkiLogo = document.createElement('img');
    batchAnkiLogo.className = 'wb-batch-anki-logo';
    batchAnkiLogo.src = chrome.runtime.getURL('assets/anki-icon.png');
    batchAnkiLogo.alt = 'Anki';

    batchActions.append(batchDeleteBtn, batchSendBtn, batchAnkiLogo);
    ankiBatchDrawer.append(batchBrand, batchActions);

    vaultView.append(
      vaultHeader,
      vaultControls,
      vaultList,
      ankiBatchDrawer,
      trashBackdrop,
      trashModal,
      syncBackdrop,
      syncModal,
      syncSeam,
      ankiDeleteBackdrop,
      ankiDeleteModal,
      ankiDeleteSeam
    );

    // Show Notebook dropdown sheet (matches Settings overlay backdrop & slide animation)
    const notebookBackdrop = document.createElement('div');
    notebookBackdrop.className = 'wb-notebook-backdrop';
    notebookBackdrop.addEventListener('click', () => setNotebookOpen(false));

    const notebookSheet = document.createElement('div');
    notebookSheet.className = 'wb-notebook-sheet';
    notebookSheet.setAttribute('role', 'dialog');
    notebookSheet.setAttribute('aria-modal', 'false');
    notebookSheet.setAttribute('aria-label', 'Show Notebook');

    const notebookHead = document.createElement('div');
    notebookHead.className = 'wb-notebook-head';

    const notebookTitleWrap = document.createElement('div');
    notebookTitleWrap.className = 'wb-notebook-title-wrap';
    const notebookTitle = document.createElement('h3');
    notebookTitle.className = 'wb-notebook-title';
    const notebookEpisodePill = document.createElement('span');
    notebookEpisodePill.className = 'wb-notebook-ep-pill';
    notebookEpisodePill.hidden = true;
    notebookTitleWrap.append(notebookTitle, notebookEpisodePill);

    const notebookActions = document.createElement('div');
    notebookActions.className = 'wb-notebook-actions';

    const notebookUndoBtn = document.createElement('button');
    notebookUndoBtn.type = 'button';
    notebookUndoBtn.className = 'wb-notebook-action-btn';
    notebookUndoBtn.textContent = 'Undo Wrap';
    notebookUndoBtn.hidden = true;
    notebookUndoBtn.addEventListener('click', handleNotebookUndoWrap);

    const notebookCopyBtn = document.createElement('button');
    notebookCopyBtn.type = 'button';
    notebookCopyBtn.className = 'wb-notebook-action-btn';
    notebookCopyBtn.textContent = 'Copy MD';
    notebookCopyBtn.addEventListener('click', handleNotebookCopyMd);

    const notebookEditToggleBtn = document.createElement('button');
    notebookEditToggleBtn.type = 'button';
    notebookEditToggleBtn.className = 'wb-notebook-action-btn wb-notebook-edit-toggle';
    notebookEditToggleBtn.textContent = 'Edit';
    notebookEditToggleBtn.addEventListener('click', () => {
      if (isNotebookEditing) {
        setNotebookEditing(false);
      } else {
        setNotebookEditing(true);
      }
    });

    notebookActions.append(notebookUndoBtn, notebookCopyBtn, notebookEditToggleBtn);
    notebookHead.append(notebookTitleWrap, notebookActions);

    const notebookView = document.createElement('div');
    notebookView.className = 'wb-notebook-view';

    const notebookEditWrap = document.createElement('div');
    notebookEditWrap.className = 'wb-notebook-edit';
    notebookEditWrap.hidden = true;

    const notebookEpisodeLabel = document.createElement('label');
    notebookEpisodeLabel.className = 'wb-settings-label';
    notebookEpisodeLabel.textContent = 'Current Episode / Spoiler Ceiling';
    const notebookEpisodeInput = document.createElement('input');
    notebookEpisodeInput.type = 'text';
    notebookEpisodeInput.className = 'wb-settings-input';
    notebookEpisodeInput.placeholder = 'e.g., S2E1 — tells Gemini where to stop';
    const notebookTextarea = document.createElement('textarea');
    notebookTextarea.className = 'wb-settings-textarea wb-notebook-textarea';
    notebookTextarea.placeholder = 'Markdown notes: premise, characters, episode log, dub glossary…';

    const notebookEditFooter = document.createElement('div');
    notebookEditFooter.className = 'wb-settings-editor-actions';
    const notebookCancelBtn = document.createElement('button');
    notebookCancelBtn.type = 'button';
    notebookCancelBtn.className = 'wb-settings-btn';
    notebookCancelBtn.textContent = 'Cancel';
    notebookCancelBtn.addEventListener('click', () => setNotebookEditing(false));
    const notebookSaveBtn = document.createElement('button');
    notebookSaveBtn.type = 'button';
    notebookSaveBtn.className = 'wb-settings-btn wb-settings-btn-primary';
    notebookSaveBtn.textContent = 'Save';
    notebookSaveBtn.addEventListener('click', handleNotebookSave);
    notebookEditFooter.append(notebookCancelBtn, notebookSaveBtn);

    notebookEditWrap.append(
      notebookEpisodeLabel,
      notebookEpisodeInput,
      notebookTextarea,
      notebookEditFooter
    );

    const notebookStatus = document.createElement('div');
    notebookStatus.className = 'wb-settings-status';
    notebookStatus.hidden = true;

    notebookSheet.append(notebookHead, notebookView, notebookEditWrap, notebookStatus);

    contentWrap.append(
      bodyContainer,
      footer,
      vaultView,
      notebookBackdrop,
      notebookSheet,
      settingsBackdrop,
      settingsSheet
    );

    // Toast notification
    const toast = document.createElement('div');
    toast.className = 'wb-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');

    const blockEdgeEvent = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    };
    const edgeTab = document.createElement('button');
    edgeTab.type = 'button';
    edgeTab.className = 'wb-edge-tab';
    edgeTab.hidden = true;
    edgeTab.title = 'Open WatchBuddy (Ctrl+Space / Ctrl+Shift+A)';
    edgeTab.setAttribute('aria-label', 'Open WatchBuddy (Ctrl+Space / Ctrl+Shift+A)');
    edgeTab.innerHTML = ICONS.chevronLeft;
    edgeTab.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      blockEdgeEvent(e);
      isDraggingEdgeTab = true;
      edgeTabDidDrag = false;
      edgeTabDragStartY = e.clientY;
      const rect = edgeTab.getBoundingClientRect();
      edgeTabDragStartCenterY = rect.top + rect.height / 2;
      edgeTab.classList.remove('wb-edge-tab-idle');
      clearEdgeTabIdleTimer();
      try {
        edgeTab.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore if pointer capture isn't supported.
      }
    });
    edgeTab.addEventListener('pointermove', (e) => {
      if (!isDraggingEdgeTab) return;
      blockEdgeEvent(e);
      const deltaY = e.clientY - edgeTabDragStartY;
      if (!edgeTabDidDrag && Math.abs(deltaY) < 5) return;
      edgeTabDidDrag = true;
      edgeTab.classList.add('wb-edge-tab-dragging');
      const vh = window.innerHeight || document.documentElement?.clientHeight || 1;
      const nextPct = clampEdgeTabTopPct(((edgeTabDragStartCenterY + deltaY) / vh) * 100);
      settingsState.edgeTabTopPct = nextPct;
      applyEdgeTabPosition(nextPct);
    });
    const finishEdgeTabDrag = (e) => {
      if (!isDraggingEdgeTab) return;
      isDraggingEdgeTab = false;
      edgeTab.classList.remove('wb-edge-tab-dragging');
      try {
        if (edgeTab.hasPointerCapture?.(e.pointerId)) {
          edgeTab.releasePointerCapture?.(e.pointerId);
        }
      } catch {
        // Ignore if pointer capture release fails.
      }
      if (edgeTabDidDrag) {
        edgeTabDidDrag = false;
        suppressEdgeTabClick = true;
        setTimeout(() => {
          suppressEdgeTabClick = false;
        }, 0);
        if (Store?.saveSettings) {
          Store.saveSettings({ edgeTabTopPct: settingsState.edgeTabTopPct }).catch(() => {});
        }
      }
      scheduleEdgeTabIdleFade();
    };
    edgeTab.addEventListener('pointerup', finishEdgeTabDrag);
    edgeTab.addEventListener('pointercancel', finishEdgeTabDrag);
    edgeTab.addEventListener('mousedown', blockEdgeEvent);
    edgeTab.addEventListener('click', (e) => {
      blockEdgeEvent(e);
      if (suppressEdgeTabClick) return;
      if (isOpen) {
        closeDrawer();
      } else {
        openDrawer({ fromEdgeTab: true });
      }
    });

    drawer.append(header, contentWrap);
    root.append(edgeTab, drawer, toast);
    shadow.append(stylesheet, root);

    refs = {
      root,
      edgeTab,
      drawer,
      badge,
      badgeText,
      bearBtn,
      notebookBtn,
      notebookBackdrop,
      notebookSheet,
      notebookTitle,
      notebookEpisodePill,
      notebookUndoBtn,
      notebookCopyBtn,
      notebookEditToggleBtn,
      notebookView,
      notebookEditWrap,
      notebookEpisodeInput,
      notebookTextarea,
      notebookStatus,
      contextMenu,
      contextList,
      savedBtn,
      settingsBtn,
      settingsBackdrop,
      settingsSheet,
      vaultView,
      vaultCount,
      vaultSyncBtn,
      vaultSearchInput,
      vaultSourceWrap,
      vaultSourceBox,
      vaultSourceTrigger,
      vaultSourceTriggerLabel,
      vaultSourceTriggerCount,
      vaultSourceList,
      vaultFilterBtns,
      vaultBatchBinBtn,
      vaultTrashBtn,
      vaultTrashCount,
      vaultList,
      trashBackdrop,
      trashModal,
      trashModalCount,
      trashList,
      trashFooter,
      trashClearBtn,
      trashConfirm,
      trashConfirmMsg,
      syncBackdrop,
      syncModal,
      syncInner,
      syncSeam,
      syncConfirmMsg,
      syncConfirmMeta,
      syncConfirmYes,
      ankiDeleteBackdrop,
      ankiDeleteModal,
      ankiDeleteInner,
      ankiDeleteSeam,
      ankiDeleteMsg,
      ankiDeleteYes,
      ankiBatchDrawer,
      batchDeleteBtn,
      batchSendBtn,
      settingsScroll,
      settingsTabButtons,
      settingsPanels,
      themeButtons,
      edgeTabToggle,
      seekOnStepToggle,
      apiKeyInput,
      apiKeyStatus,
      modelSelect,
      modelSelectCtrl,
      customModelRow,
      customModelInput,
      bibleSelect,
      bibleSelectCtrl,
      bibleEditBtn,
      bibleDeleteWrap,
      bibleDeleteBtn,
      bibleDeleteConfirm,
      bibleEditor,
      bibleNameInput,
      bibleEpisodeInput,
      bibleContentInput,
      bibleUndoWrapBtn,
      bibleStatus,
      ankiStatusPill,
      ankiUrlInput,
      ankiTestBtn,
      ankiDeckSelect,
      ankiDeckSelectCtrl,
      ankiSubdeckInput,
      ankiSplitContext,
      ankiDeckPreview,
      ankiModelInput,
      ankiFrontSentence,
      ankiEnableTts,
      ankiStatusText,
      wrapBtn,
      wrapPopover,
      wrapPopoverTitle,
      wrapPopoverMsg,
      wrapPopoverCancelBtn,
      wrapPopoverConfirmBtn,
      wrapHelpWrap,
      wrapHelpBtn,
      bodyContainer,
      body,
      subtitleZone,
      chatZone,
      footer,
      divider,
      lineCard,
      ruLine,
      lineBookmarkBtn,
      lineCollapseBtn,
      enLine,
      dictCard,
      dictBookmarkBtn: null,
      focusBar,
      focusChip,
      focusChipText,
      focusBookmarkBtn,
      metaInfo,
      stepGroup,
      prevCueBtn,
      nextCueBtn,
      stepSeekBtn,
      recentBtn,
      manualToggleBtn,
      manualBox,
      manualInput,
      bufferPanel,
      messages,
      input,
      sendBtn,
      toast
    };

    applyTheme(currentTheme, false);
    applyBadgeName(activeBibleName);
    applySeekOnStepUI();
    syncAllBookmarkButtons();
  }

  // ---------------------------------------------------------------------------
  // v0.2.0: Drawer Saved Vault View
  // ---------------------------------------------------------------------------
  function setVaultSourceMenuOpen(open) {
    isVaultSourceMenuOpen = Boolean(open);
    if (!refs?.vaultSourceBox || !refs?.vaultSourceTrigger) return;
    refs.vaultSourceBox.classList.toggle('wb-open', isVaultSourceMenuOpen);
    refs.vaultSourceTrigger.setAttribute('aria-expanded', String(isVaultSourceMenuOpen));
  }

  function clearAnkiDeleteTriggerState() {
    if (activeAnkiDeleteTriggerEl) {
      activeAnkiDeleteTriggerEl.classList.remove('wb-anki-delete-active');
      activeAnkiDeleteTriggerEl = null;
    }
    refs?.batchDeleteBtn?.classList.remove('wb-anki-delete-active');
    if (refs?.ankiDeleteSeam) {
      refs.ankiDeleteSeam.hidden = true;
    }
  }

  function setDrawerAnkiDeleteOpen(itemOrItems = null, { anchored = false, triggerEl = null } = {}) {
    const items = Array.isArray(itemOrItems)
      ? itemOrItems.filter((entry) => entry && entry.id)
      : itemOrItems && itemOrItems.id
        ? [itemOrItems]
        : [];
    pendingAnkiDeleteItemIds = items.map((entry) => entry.id);
    const isOpenNow = pendingAnkiDeleteItemIds.length > 0;
    if (!refs?.ankiDeleteModal || !refs?.ankiDeleteBackdrop) return;

    if (ankiDeleteCloseTimer) {
      clearTimeout(ankiDeleteCloseTimer);
      ankiDeleteCloseTimer = null;
    }

    if (isOpenNow) {
      clearAnkiDeleteTriggerState();
      setVaultSourceMenuOpen(false);
      setTrashModalOpen(false);
      setSyncConfirmOpen(false);
      if (refs.ankiDeleteMsg) {
        if (items.length === 1) {
          const label = items[0].baseForm || items[0].target || 'this note';
          refs.ankiDeleteMsg.textContent = `Permanently delete “${label}” from Anki?`;
        } else {
          refs.ankiDeleteMsg.textContent = `Permanently delete ${items.length} selected notes from Anki?`;
        }
      }
      if (refs.ankiDeleteYes) {
        refs.ankiDeleteYes.disabled = isAnkiSyncing;
      }

      isAnkiDeleteAnchored = Boolean(anchored);
      refs.ankiDeleteBackdrop.hidden = false;
      refs.ankiDeleteModal.hidden = false;

      if (isAnkiDeleteAnchored) {
        const isBatchTrigger = !triggerEl || triggerEl === refs.batchDeleteBtn;
        activeAnkiDeleteTriggerEl = isBatchTrigger ? refs.batchDeleteBtn : triggerEl;
        refs.ankiDeleteModal.classList.add('wb-anchored');
        refs.ankiDeleteModal.classList.remove('wb-anchored-open');
        refs.ankiDeleteModal.style.maxHeight = '0px';

        // Measure exact content height so the easing curve runs across the real modal height
        const targetHeight = (refs.ankiDeleteInner?.scrollHeight || 190) + 4;

        if (refs.vaultView) {
          let vaultRect = refs.vaultView.getBoundingClientRect();
          let triggerRect = triggerEl.getBoundingClientRect();
          if (!isBatchTrigger && refs.vaultList) {
            const availableAbove = triggerRect.top - vaultRect.top;
            if (availableAbove < targetHeight + 16) {
              suppressVaultScrollClose = true;
              refs.vaultList.scrollTop -= targetHeight + 16 - availableAbove;
              setTimeout(() => {
                suppressVaultScrollClose = false;
              }, 100);
              vaultRect = refs.vaultView.getBoundingClientRect();
              triggerRect = triggerEl.getBoundingClientRect();
            }
          }
          const bottomPx = Math.round(vaultRect.bottom - triggerRect.top);
          refs.ankiDeleteModal.style.bottom = `${bottomPx}px`;
          activeAnkiDeleteTriggerEl.classList.add('wb-anki-delete-active');
          if (refs.ankiDeleteSeam) {
            refs.ankiDeleteSeam.style.bottom = `${bottomPx}px`;
            refs.ankiDeleteSeam.style.left = `${Math.round(triggerRect.left - vaultRect.left + 2)}px`;
            refs.ankiDeleteSeam.style.width = `${Math.max(0, Math.round(triggerRect.width - 4))}px`;
            refs.ankiDeleteSeam.hidden = false;
          }
        }

        // Force reflow so the bottom-up reveal transitions smoothly from 0px to targetHeight
        void refs.ankiDeleteModal.offsetHeight;
        refs.ankiDeleteModal.style.maxHeight = `${targetHeight}px`;
        refs.ankiDeleteModal.classList.add('wb-anchored-open');
      } else {
        refs.ankiDeleteModal.style.bottom = '';
        refs.ankiDeleteModal.style.maxHeight = '';
        refs.ankiDeleteModal.classList.remove('wb-anchored', 'wb-anchored-open');
      }
      return;
    }

    refs.ankiDeleteBackdrop.hidden = true;
    if (isAnkiDeleteAnchored) {
      refs.ankiDeleteModal.style.maxHeight = '0px';
      refs.ankiDeleteModal.classList.remove('wb-anchored-open');
      ankiDeleteCloseTimer = setTimeout(() => {
        ankiDeleteCloseTimer = null;
        isAnkiDeleteAnchored = false;
        refs?.ankiDeleteModal?.classList.remove('wb-anchored');
        if (refs?.ankiDeleteModal) {
          refs.ankiDeleteModal.hidden = true;
          refs.ankiDeleteModal.style.bottom = '';
          refs.ankiDeleteModal.style.maxHeight = '';
        }
        clearAnkiDeleteTriggerState();
      }, 300);
    } else {
      refs.ankiDeleteModal.classList.remove('wb-anchored', 'wb-anchored-open');
      refs.ankiDeleteModal.style.bottom = '';
      refs.ankiDeleteModal.style.maxHeight = '';
      refs.ankiDeleteModal.hidden = true;
      clearAnkiDeleteTriggerState();
    }
  }

  function clearSyncTriggerState() {
    if (activeSyncTriggerEl) {
      activeSyncTriggerEl.classList.remove('wb-anki-send-active');
      activeSyncTriggerEl = null;
    }
    refs?.batchSendBtn?.classList.remove('wb-anki-send-active');
    refs?.syncBackdrop?.classList.remove('wb-sync-backdrop-transparent');
    if (refs?.syncSeam) {
      refs.syncSeam.hidden = true;
    }
  }

  async function setSyncConfirmOpen(open, itemIds = null, { anchored = false, triggerEl = null } = {}) {
    isSyncConfirmOpen = Boolean(open);
    pendingSyncItemIds =
      isSyncConfirmOpen && Array.isArray(itemIds) && itemIds.length > 0
        ? itemIds.slice()
        : null;
    if (!refs?.syncModal || !refs?.syncBackdrop) return;

    if (syncCloseTimer) {
      clearTimeout(syncCloseTimer);
      syncCloseTimer = null;
    }

    if (isSyncConfirmOpen) {
      clearSyncTriggerState();
      setVaultSourceMenuOpen(false);
      setTrashModalOpen(false);
      setDrawerAnkiDeleteOpen(null);
      if (Store?.getAnkiSettings) {
        ankiSettingsState = await Store.getAnkiSettings();
      }
      if (!isSyncConfirmOpen) return;

      const idSet = pendingSyncItemIds ? new Set(pendingSyncItemIds) : null;
      const unsynced = idSet
        ? savedItemsCache.filter((i) => idSet.has(i.id) && !i.syncedToAnki)
        : savedItemsCache.filter((i) => !i.syncedToAnki);
      const total = unsynced.length;
      const wordCount = unsynced.filter((i) => i.type === 'word').length;
      const phraseCount = total - wordCount;
      const noun = idSet
        ? total === 1
          ? 'selected bookmark'
          : 'selected bookmarks'
        : total === 1
          ? 'new bookmark'
          : 'new bookmarks';
      const deckName = String(ankiSettingsState?.deckName || '').trim();

      if (refs.syncConfirmMsg) {
        refs.syncConfirmMsg.textContent =
          total > 0
            ? `Sync ${total} ${noun} to Anki?`
            : 'All bookmarks are already synced.';
      }
      if (refs.syncConfirmMeta) {
        refs.syncConfirmMeta.className = 'wb-sync-meta';
        if (!deckName) {
          refs.syncConfirmMeta.textContent =
            'No target deck selected yet. Pick a deck in Settings -> AnkiConnect first.';
          refs.syncConfirmMeta.classList.add('wb-warn');
        } else {
          const breakdown = [];
          if (wordCount > 0) breakdown.push(`${wordCount} ${wordCount === 1 ? 'word' : 'words'}`);
          if (phraseCount > 0) {
            breakdown.push(`${phraseCount} ${phraseCount === 1 ? 'phrase' : 'phrases'}`);
          }
          breakdown.push(
            `Deck: ${formatDrawerAnkiDeckPreview(ankiSettingsState) || deckName}`
          );
          refs.syncConfirmMeta.textContent = breakdown.join(' · ');
        }
      }
      if (refs.syncConfirmYes) {
        refs.syncConfirmYes.disabled = !deckName || total === 0 || isAnkiSyncing;
      }

      isSyncConfirmAnchored = Boolean(anchored);
      refs.syncBackdrop.hidden = false;
      refs.syncModal.hidden = false;

      if (isSyncConfirmAnchored) {
        activeSyncTriggerEl = triggerEl || refs.batchSendBtn;
        refs.syncBackdrop.classList.add('wb-sync-backdrop-transparent');
        refs.syncModal.classList.add('wb-sync-anchored');
        refs.syncModal.classList.remove('wb-anchored-open');
        refs.syncModal.style.maxHeight = '0px';

        const targetHeight = (refs.syncInner?.scrollHeight || 170) + 4;
        if (refs.vaultView && activeSyncTriggerEl) {
          const vaultRect = refs.vaultView.getBoundingClientRect();
          const triggerRect = activeSyncTriggerEl.getBoundingClientRect();
          const bottomPx = Math.round(vaultRect.bottom - triggerRect.top);
          refs.syncModal.style.bottom = `${bottomPx}px`;
          activeSyncTriggerEl.classList.add('wb-anki-send-active');
          if (refs.syncSeam) {
            refs.syncSeam.style.bottom = `${bottomPx}px`;
            refs.syncSeam.style.left = `${Math.round(triggerRect.left - vaultRect.left + 2)}px`;
            refs.syncSeam.style.width = `${Math.max(0, Math.round(triggerRect.width - 4))}px`;
            refs.syncSeam.hidden = false;
          }
        }

        void refs.syncModal.offsetHeight;
        refs.syncModal.style.maxHeight = `${targetHeight}px`;
        refs.syncModal.classList.add('wb-anchored-open');
      } else {
        refs.syncBackdrop.classList.remove('wb-sync-backdrop-transparent');
        refs.syncModal.style.bottom = '';
        refs.syncModal.style.maxHeight = '';
        refs.syncModal.classList.remove('wb-sync-anchored', 'wb-anchored-open');
      }
      return;
    }

    refs.syncBackdrop.hidden = true;
    refs.syncBackdrop.classList.remove('wb-sync-backdrop-transparent');
    if (isSyncConfirmAnchored) {
      refs.syncModal.style.maxHeight = '0px';
      refs.syncModal.classList.remove('wb-anchored-open');
      syncCloseTimer = setTimeout(() => {
        syncCloseTimer = null;
        isSyncConfirmAnchored = false;
        refs?.syncModal?.classList.remove('wb-sync-anchored');
        if (refs?.syncModal) {
          refs.syncModal.hidden = true;
          refs.syncModal.style.bottom = '';
          refs.syncModal.style.maxHeight = '';
        }
        clearSyncTriggerState();
      }, 300);
    } else {
      refs.syncModal.classList.remove('wb-sync-anchored', 'wb-anchored-open');
      refs.syncModal.style.bottom = '';
      refs.syncModal.style.maxHeight = '';
      refs.syncModal.hidden = true;
      clearSyncTriggerState();
    }
  }

  function setTrashModalOpen(open) {
    isTrashModalOpen = Boolean(open);
    isConfirmingClearTrash = false;
    if (isTrashModalOpen) {
      setVaultSourceMenuOpen(false);
      setSyncConfirmOpen(false);
      setDrawerAnkiDeleteOpen(null);
    }
    if (!refs?.trashModal || !refs?.trashBackdrop) return;
    refs.trashBackdrop.hidden = !isTrashModalOpen;
    refs.trashModal.hidden = !isTrashModalOpen;
    if (isTrashModalOpen) {
      renderTrashModal();
    }
  }

  function renderTrashModal() {
    if (!refs?.trashList) return;
    const count = deletedItemsCache.length;
    if (refs.trashModalCount) {
      refs.trashModalCount.textContent = String(count);
    }

    refs.trashList.replaceChildren();
    if (count === 0) {
      const empty = document.createElement('div');
      empty.className = 'wb-vault-empty';
      empty.textContent = 'Recycle bin is empty.';
      refs.trashList.appendChild(empty);
      if (refs.trashFooter) refs.trashFooter.hidden = true;
      isConfirmingClearTrash = false;
      return;
    }

    for (const item of deletedItemsCache) {
      const row = document.createElement('article');
      row.className = 'wb-trash-item';

      const info = document.createElement('div');
      info.className = 'wb-trash-item-info';

      const termWrap = document.createElement('div');
      termWrap.className = 'wb-vault-term-wrap';

      const term = document.createElement('span');
      term.className = 'wb-vault-term';
      term.lang = 'ru';
      term.textContent = item.baseForm || item.target;
      termWrap.appendChild(term);

      const posPill = document.createElement('span');
      posPill.className = 'wb-vault-pos';
      posPill.textContent = item.pos || item.type;
      termWrap.appendChild(posPill);

      if (item.aiNote) {
        const aiBadge = document.createElement('span');
        aiBadge.className = 'wb-vault-ai-badge';
        aiBadge.textContent = 'AI';
        termWrap.appendChild(aiBadge);
      }

      if (item.syncedToAnki) {
        const ankiBadge = createDrawerAnkiBadge(item);
        if (ankiBadge) termWrap.appendChild(ankiBadge);
      }

      info.appendChild(termWrap);

      const previewText =
        (item.definition ? item.definition.split('\n')[0] : '') ||
        (item.aiNote ? extractPlainPreview(item.aiNote) : '') ||
        item.phraseTranslation ||
        item.sentenceTranslation ||
        '';
      if (previewText) {
        const preview = document.createElement('p');
        preview.className = 'wb-vault-preview';
        preview.textContent = previewText;
        info.appendChild(preview);
      }

      const meta = document.createElement('div');
      meta.className = 'wb-vault-meta';
      const sourceTag = document.createElement('span');
      sourceTag.className = 'wb-vault-source';
      sourceTag.textContent = item.source || 'General Russian';
      meta.appendChild(sourceTag);
      const deletedLabel = formatSavedDate(item.deletedAt);
      if (deletedLabel) {
        const dateTag = document.createElement('span');
        dateTag.className = 'wb-vault-time';
        dateTag.textContent = `Deleted ${deletedLabel}`;
        meta.appendChild(dateTag);
      }
      info.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'wb-trash-item-actions';

      const restoreBtn = createIconButton({
        className: 'wb-trash-restore-btn',
        icon: ICONS.restore,
        title: 'Restore to Bookmarks',
        onClick: async (e) => {
          e.stopPropagation();
          await Store?.restoreDeletedItem?.(item.id);
          await refreshSavedItemsCache();
          showToast('Restored to Bookmarks.');
        }
      });

      const permBtn = createIconButton({
        className: 'wb-trash-perm-btn',
        icon: ICONS.close,
        title: 'Delete permanently',
        onClick: async (e) => {
          e.stopPropagation();
          await Store?.permanentlyDeleteItem?.(item.id);
          await refreshSavedItemsCache();
        }
      });

      actions.append(restoreBtn, permBtn);
      row.append(info, actions);
      refs.trashList.appendChild(row);
    }

    if (refs.trashFooter) {
      refs.trashFooter.hidden = false;
    }
    if (refs.trashClearBtn) {
      refs.trashClearBtn.hidden = isConfirmingClearTrash;
    }
    if (refs.trashConfirm) {
      refs.trashConfirm.hidden = !isConfirmingClearTrash;
    }
    if (refs.trashConfirmMsg && isConfirmingClearTrash) {
      const noun = count === 1 ? 'deleted item' : 'deleted items';
      refs.trashConfirmMsg.textContent = `Permanently clear ${count} ${noun}? This cannot be undone.`;
    }
  }

  function setVaultOpen(open) {
    isVaultOpen = Boolean(open);
    if (!refs?.vaultView || !refs?.savedBtn) return;
    if (isVaultOpen) {
      setContextMenuOpen(false);
      setWrapPopoverOpen(false);
      setSettingsOpen(false);
      setNotebookOpen(false);
    } else {
      setVaultSourceMenuOpen(false);
      setTrashModalOpen(false);
      setSyncConfirmOpen(false);
      setDrawerAnkiDeleteOpen(null);
    }
    refs.savedBtn.classList.toggle('wb-active', isVaultOpen);
    refs.savedBtn.setAttribute('aria-pressed', String(isVaultOpen));
    refs.vaultView.classList.toggle('wb-vault-open', isVaultOpen);
    refs.vaultView.setAttribute('aria-hidden', String(!isVaultOpen));
    if (isVaultOpen) {
      refreshSavedItemsCache();
      renderDrawerVault();
      verifyDrawerAnkiSyncedSilently();
    } else if (isOpen) {
      syncAllBookmarkButtons();
      focusInput();
    }
  }

  function createDrawerAnkiBadge(item) {
    if (!item?.syncedToAnki) return null;
    const isExists = item.ankiStatus === 'exists';
    const badge = document.createElement('span');
    badge.className = isExists ? 'wb-vault-anki-badge wb-anki-exists' : 'wb-vault-anki-badge';
    badge.title = isExists ? 'Already exists in your Anki deck' : 'Synced to Anki';
    const altText = isExists ? 'In Anki' : 'Synced to Anki';
    const lightImg = document.createElement('img');
    lightImg.className = 'wb-anki-badge-img wb-anki-badge-light';
    lightImg.src = chrome.runtime.getURL('assets/anki-badge-light.png');
    lightImg.alt = altText;
    const darkImg = document.createElement('img');
    darkImg.className = 'wb-anki-badge-img wb-anki-badge-dark';
    darkImg.src = chrome.runtime.getURL('assets/anki-badge-dark.png');
    darkImg.alt = altText;
    badge.appendChild(lightImg);
    badge.appendChild(darkImg);
    return badge;
  }

  function verifyDrawerAnkiSyncedSilently() {
    try {
      if (!chrome?.runtime?.sendMessage) return;
      chrome.runtime.sendMessage({ type: 'ANKI_VERIFY_SYNCED' }, (res) => {
        if (chrome.runtime?.lastError || !res?.ok) return;
        if (res.resetCount > 0 || res.matchedCount > 0) {
          refreshSavedItemsCache();
        }
      });
    } catch {
      // Fail silently when offline or Anki is closed.
    }
  }

  function updateDrawerSyncButton() {
    if (!refs?.vaultSyncBtn) return;
    const unsyncedCount = savedItemsCache.filter((i) => !i.syncedToAnki).length;
    refs.vaultSyncBtn.textContent = isAnkiSyncing ? 'Syncing…' : `Sync (${unsyncedCount})`;
    refs.vaultSyncBtn.disabled = isAnkiSyncing || unsyncedCount === 0;
  }

  function formatAnkiSyncToast(res) {
    const parts = [];
    if (res.added > 0) parts.push(`Added ${res.added}`);
    if (res.skippedDuplicates > 0) parts.push(`${res.skippedDuplicates} already in Anki`);
    if (res.failed > 0) parts.push(`${res.failed} failed`);
    return parts.length > 0 ? `Anki: ${parts.join(' · ')}` : 'Anki: Everything is synced.';
  }

  function updateDrawerBatchBar(filteredItems = []) {
    if (!refs?.ankiBatchDrawer || !refs?.batchDeleteBtn || !refs?.batchSendBtn) return;
    const selected = filteredItems.filter((item) => expandedVaultIds.has(item.id));
    selectedBatchIds = selected.map((i) => i.id);
    selectedBatchSyncedIds = selected.filter((i) => i.syncedToAnki).map((i) => i.id);
    selectedBatchUnsyncedIds = selected.filter((i) => !i.syncedToAnki).map((i) => i.id);

    if (refs.vaultBatchBinBtn) {
      const showBinBtn = selected.length >= 2;
      refs.vaultBatchBinBtn.hidden = !showBinBtn;
      if (showBinBtn) {
        refs.vaultBatchBinBtn.title = `Send ${selected.length} selected to Recycle Bin`;
        refs.vaultBatchBinBtn.setAttribute('aria-label', refs.vaultBatchBinBtn.title);
      }
    }

    const showBar =
      selected.length >= 2 &&
      (selectedBatchSyncedIds.length > 0 || selectedBatchUnsyncedIds.length > 0);

    if (
      !showBar &&
      isAnkiDeleteAnchored &&
      pendingAnkiDeleteItemIds.length > 0 &&
      activeAnkiDeleteTriggerEl === refs.batchDeleteBtn
    ) {
      setDrawerAnkiDeleteOpen(null);
    }
    if (
      !showBar &&
      isSyncConfirmAnchored &&
      isSyncConfirmOpen &&
      activeSyncTriggerEl === refs.batchSendBtn
    ) {
      setSyncConfirmOpen(false);
    }

    refs.batchDeleteBtn.hidden = selectedBatchSyncedIds.length === 0;
    refs.batchDeleteBtn.disabled = isAnkiSyncing;
    refs.batchDeleteBtn.title = `Delete ${selectedBatchSyncedIds.length} from Anki`;
    refs.batchDeleteBtn.setAttribute('aria-label', refs.batchDeleteBtn.title);

    refs.batchSendBtn.hidden = selectedBatchUnsyncedIds.length === 0;
    refs.batchSendBtn.disabled = isAnkiSyncing;
    refs.batchSendBtn.title = `Send ${selectedBatchUnsyncedIds.length} to Anki`;
    refs.batchSendBtn.setAttribute('aria-label', refs.batchSendBtn.title);

    refs.ankiBatchDrawer.classList.toggle('wb-batch-open', showBar);
    refs.ankiBatchDrawer.setAttribute('aria-hidden', String(!showBar));
    if (refs.vaultList) {
      refs.vaultList.classList.toggle('wb-has-batch-drawer', showBar);
    }
  }

  function triggerDrawerAnkiSync(itemId = '', forceAdd = false, itemIds = null) {
    if (isAnkiSyncing) return;
    const batchIds = Array.isArray(itemIds) && itemIds.length > 0 ? itemIds.slice() : null;
    isAnkiSyncing = true;
    updateDrawerSyncButton();
    if (isVaultOpen && (itemId || batchIds)) {
      renderDrawerVault();
    }

    try {
      if (!chrome?.runtime?.sendMessage) {
        isAnkiSyncing = false;
        updateDrawerSyncButton();
        showToast('Extension messaging unavailable.');
        return;
      }
      chrome.runtime.sendMessage(
        {
          type: 'ANKI_SYNC_ITEMS',
          ...(itemId ? { itemId } : {}),
          ...(batchIds ? { itemIds: batchIds } : {}),
          ...(forceAdd ? { forceAdd: true } : {})
        },
        async (res) => {
          isAnkiSyncing = false;
          if (chrome.runtime?.lastError) {
            updateDrawerSyncButton();
            if (isVaultOpen) renderDrawerVault();
            showToast('Could not reach background worker.');
            return;
          }
          if (!res?.ok) {
            updateDrawerSyncButton();
            if (isVaultOpen) renderDrawerVault();
            showToast(res?.error || 'Anki sync failed.');
            return;
          }
          await refreshSavedItemsCache();
          showToast(formatAnkiSyncToast(res));
        }
      );
    } catch {
      isAnkiSyncing = false;
      updateDrawerSyncButton();
      showToast('Extension messaging unavailable.');
    }
  }

  function triggerDrawerAnkiDelete(itemIdOrIds) {
    const ids = Array.isArray(itemIdOrIds)
      ? itemIdOrIds.map((id) => String(id || '').trim()).filter(Boolean)
      : itemIdOrIds
        ? [String(itemIdOrIds).trim()]
        : [];
    if (isAnkiSyncing || ids.length === 0) return;
    isAnkiSyncing = true;
    updateDrawerSyncButton();
    if (isVaultOpen) {
      renderDrawerVault();
    }

    try {
      if (!chrome?.runtime?.sendMessage) {
        isAnkiSyncing = false;
        updateDrawerSyncButton();
        showToast('Extension messaging unavailable.');
        return;
      }
      chrome.runtime.sendMessage(
        ids.length === 1
          ? { type: 'ANKI_DELETE_NOTE', itemId: ids[0] }
          : { type: 'ANKI_DELETE_NOTE', itemIds: ids },
        async (res) => {
          isAnkiSyncing = false;
          if (chrome.runtime?.lastError) {
            updateDrawerSyncButton();
            if (isVaultOpen) renderDrawerVault();
            showToast('Could not reach background worker.');
            return;
          }
          if (!res?.ok) {
            updateDrawerSyncButton();
            if (isVaultOpen) renderDrawerVault();
            showToast(res?.error || 'Could not delete from Anki.');
            return;
          }
          await refreshSavedItemsCache();
          const deletedCount = Number.isFinite(res.deletedCount)
            ? res.deletedCount
            : res.deletedNoteId !== null
              ? 1
              : 0;
          if (deletedCount > 1) {
            showToast(`Deleted ${deletedCount} notes from Anki.`);
          } else if (deletedCount === 1) {
            showToast('Deleted from Anki.');
          } else {
            showToast('Removed Anki link (note already gone).');
          }
        }
      );
    } catch {
      isAnkiSyncing = false;
      updateDrawerSyncButton();
      showToast('Extension messaging unavailable.');
    }
  }

  function getLocalCalendarDayKey(ts) {
    const d = new Date(Number.isFinite(ts) ? ts : Date.now());
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatBookmarkDateDivider(ts) {
    const d = new Date(Number.isFinite(ts) ? ts : Date.now());
    const now = new Date();
    const itemMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const diffDays = Math.round((todayMidnight - itemMidnight) / 86400000);
    const shortDate = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    if (diffDays === 0) return `Today · ${shortDate}`;
    if (diffDays === 1) return `Yesterday · ${shortDate}`;
    if (d.getFullYear() === now.getFullYear()) return shortDate;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function renderDrawerVault() {
    if (!refs?.vaultList || !Store?.filterSavedItems) return;

    updateDrawerSyncButton();
    const total = savedItemsCache.length;
    const sources = Store.getSavedItemSources
      ? Store.getSavedItemSources(savedItemsCache)
      : [];
    if (vaultSourceFilter && !sources.some((s) => s.name === vaultSourceFilter)) {
      vaultSourceFilter = '';
    }
    if (refs.vaultSourceWrap && refs.vaultSourceBox && refs.vaultSourceList) {
      if (sources.length === 0) {
        refs.vaultSourceWrap.hidden = true;
        setVaultSourceMenuOpen(false);
      } else {
        refs.vaultSourceWrap.hidden = false;
        const activeSourceObj = sources.find((s) => s.name === vaultSourceFilter) || null;
        refs.vaultSourceBox.classList.toggle('wb-has-filter', Boolean(activeSourceObj));
        if (refs.vaultSourceTriggerLabel) {
          refs.vaultSourceTriggerLabel.textContent = activeSourceObj
            ? activeSourceObj.name
            : 'All contexts';
        }
        if (refs.vaultSourceTriggerCount) {
          refs.vaultSourceTriggerCount.textContent = String(
            activeSourceObj ? activeSourceObj.count : total
          );
        }

        refs.vaultSourceList.replaceChildren();
        const options = [{ name: '', label: 'All contexts', count: total }].concat(
          sources.map((s) => ({ name: s.name, label: s.name, count: s.count }))
        );
        for (const opt of options) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'wb-vault-source-option';
          btn.setAttribute('role', 'option');
          const isSelected = opt.name === vaultSourceFilter;
          btn.classList.toggle('wb-selected', isSelected);
          btn.setAttribute('aria-selected', String(isSelected));

          const dotEl = document.createElement('span');
          dotEl.className = 'wb-context-item-dot';
          const nameEl = document.createElement('span');
          nameEl.className = 'wb-context-item-name';
          nameEl.textContent = opt.label;
          const countEl = document.createElement('span');
          countEl.className = 'wb-vault-source-option-count';
          countEl.textContent = String(opt.count);

          btn.append(dotEl, nameEl, countEl);
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            vaultSourceFilter = opt.name;
            setVaultSourceMenuOpen(false);
            renderDrawerVault();
          });
          refs.vaultSourceList.appendChild(btn);
        }
      }
    }

    const filtered = Store.filterSavedItems(savedItemsCache, {
      filterType: vaultFilterType,
      source: vaultSourceFilter,
      query: vaultSearchQuery
    });

    if (refs.vaultCount) {
      refs.vaultCount.textContent =
        filtered.length === total ? String(total) : `${filtered.length}/${total}`;
    }

    if (refs.vaultFilterBtns) {
      for (const [id, btn] of Object.entries(refs.vaultFilterBtns)) {
        const active = id === vaultFilterType;
        btn.classList.toggle('wb-active', active);
        btn.setAttribute('aria-selected', String(active));
      }
    }

    refs.vaultList.replaceChildren();

    if (filtered.length === 0) {
      updateDrawerBatchBar([]);
      const empty = document.createElement('div');
      empty.className = 'wb-vault-empty';
      empty.textContent =
        total === 0
          ? 'No bookmarks yet. Click the bookmark icon on any word card, line, or Watch Buddy note.'
          : 'No bookmarks match your current filter.';
      refs.vaultList.appendChild(empty);
      return;
    }

    updateDrawerBatchBar(filtered);

    let lastDayKey = '';
    for (const item of filtered) {
      const dayKey = getLocalCalendarDayKey(item.savedAt);
      if (dayKey !== lastDayKey) {
        lastDayKey = dayKey;
        const dateDivider = document.createElement('div');
        dateDivider.className = 'wb-vault-date-divider';
        dateDivider.setAttribute('role', 'separator');
        dateDivider.textContent = formatBookmarkDateDivider(item.savedAt);
        refs.vaultList.appendChild(dateDivider);
      }

      const isExpanded = expandedVaultIds.has(item.id);
      const card = document.createElement('article');
      card.className = isExpanded ? 'wb-vault-card wb-expanded' : 'wb-vault-card';

      const summary = document.createElement('button');
      summary.type = 'button';
      summary.className = 'wb-vault-card-summary';
      summary.setAttribute('aria-expanded', String(isExpanded));
      summary.addEventListener('click', () => {
        if (expandedVaultIds.has(item.id)) {
          expandedVaultIds.delete(item.id);
        } else {
          expandedVaultIds.add(item.id);
        }
        renderDrawerVault();
      });

      const topRow = document.createElement('div');
      topRow.className = 'wb-vault-card-top';

      const termWrap = document.createElement('div');
      termWrap.className = 'wb-vault-term-wrap';

      const term = document.createElement('span');
      term.className = 'wb-vault-term';
      term.lang = 'ru';
      term.textContent = item.baseForm || item.target;
      termWrap.appendChild(term);

      const posPill = document.createElement('span');
      posPill.className = 'wb-vault-pos';
      posPill.textContent = item.pos || item.type;
      termWrap.appendChild(posPill);

      if (item.aiNote) {
        const aiBadge = document.createElement('span');
        aiBadge.className = 'wb-vault-ai-badge';
        aiBadge.textContent = 'AI';
        termWrap.appendChild(aiBadge);
      }

      if (item.syncedToAnki) {
        const ankiBadge = createDrawerAnkiBadge(item);
        if (ankiBadge) termWrap.appendChild(ankiBadge);
      }

      const chevron = document.createElement('span');
      chevron.className = 'wb-vault-chevron';
      chevron.innerHTML = ICONS.chevron;

      topRow.append(termWrap, chevron);
      summary.appendChild(topRow);

      const previewText =
        (item.definition ? item.definition.split('\n')[0] : '') ||
        (item.aiNote ? extractPlainPreview(item.aiNote) : '') ||
        item.phraseTranslation ||
        item.sentenceTranslation ||
        '';
      if (previewText) {
        const preview = document.createElement('p');
        preview.className = 'wb-vault-preview';
        preview.textContent = previewText;
        summary.appendChild(preview);
      }

      const showSourcePill = !vaultSourceFilter;
      if (showSourcePill || item.timestamp) {
        const metaRow = document.createElement('div');
        metaRow.className = 'wb-vault-meta';
        if (showSourcePill) {
          const sourceTag = document.createElement('span');
          sourceTag.className = 'wb-vault-source';
          sourceTag.textContent = item.source || 'General Russian';
          metaRow.appendChild(sourceTag);
        }
        if (item.timestamp) {
          const tsTag = document.createElement('span');
          tsTag.className = 'wb-vault-time';
          tsTag.textContent = item.timestamp;
          metaRow.appendChild(tsTag);
        }
        summary.appendChild(metaRow);
      }

      const details = document.createElement('div');
      details.className = 'wb-vault-details';
      details.hidden = !isExpanded;

      if (item.formNote) {
        const formEl = document.createElement('div');
        formEl.className = 'wb-vault-form-note';
        formEl.appendChild(document.createTextNode(`Form here: ${item.formNote}`));
        if (item.target && item.baseForm && item.target !== item.baseForm) {
          formEl.appendChild(document.createTextNode(' ('));
          const strong = document.createElement('strong');
          strong.lang = 'ru';
          strong.textContent = item.target;
          formEl.appendChild(strong);
          formEl.appendChild(document.createTextNode(')'));
        }
        details.appendChild(formEl);
      }

      if (item.definition) {
        const defBlock = document.createElement('div');
        defBlock.className = 'wb-vault-detail-block';
        const defLabel = document.createElement('div');
        defLabel.className = 'wb-vault-detail-label';
        defLabel.textContent = 'Definition';
        const defText = document.createElement('div');
        defText.className = 'wb-vault-def-text';
        for (const line of item.definition.split('\n')) {
          const p = document.createElement('p');
          p.textContent = line;
          defText.appendChild(p);
        }
        defBlock.append(defLabel, defText);
        details.appendChild(defBlock);
      }

      if (item.sentence || item.sentenceTranslation) {
        const ctxBlock = document.createElement('div');
        ctxBlock.className = 'wb-vault-detail-block';
        const ctxLabel = document.createElement('div');
        ctxLabel.className = 'wb-vault-detail-label';
        ctxLabel.textContent = 'Original line';
        ctxBlock.appendChild(ctxLabel);
        if (item.sentence) {
          const ru = document.createElement('p');
          ru.className = 'wb-vault-sentence';
          ru.lang = 'ru';
          ru.textContent = item.sentence;
          ctxBlock.appendChild(ru);
        }
        if (item.sentenceTranslation) {
          const en = document.createElement('p');
          en.className = 'wb-vault-translation';
          en.textContent = item.sentenceTranslation;
          ctxBlock.appendChild(en);
        }
        details.appendChild(ctxBlock);
      }

      if (item.aiNote) {
        const aiBlock = document.createElement('div');
        aiBlock.className = 'wb-vault-detail-block';
        const aiLabel = document.createElement('div');
        aiLabel.className = 'wb-vault-detail-label';
        aiLabel.textContent = 'Watch Buddy note';
        aiBlock.append(aiLabel, renderMarkdownContainer(item.aiNote));
        details.appendChild(aiBlock);
      }

      const detailFooter = document.createElement('div');
      detailFooter.className = 'wb-vault-detail-footer';
      const savedDate = document.createElement('span');
      savedDate.className = 'wb-vault-date';
      savedDate.textContent = formatSavedDate(item.savedAt);

      const detailActions = document.createElement('div');
      detailActions.className = 'wb-vault-detail-actions';

      if (!item.syncedToAnki) {
        const sendAnkiBtn = document.createElement('button');
        sendAnkiBtn.type = 'button';
        sendAnkiBtn.className = 'wb-vault-send-anki-btn';
        sendAnkiBtn.textContent = isAnkiSyncing ? 'Sending…' : 'Send to Anki';
        sendAnkiBtn.disabled = isAnkiSyncing;
        sendAnkiBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          triggerDrawerAnkiSync(item.id, false);
        });
        detailActions.appendChild(sendAnkiBtn);
      } else if (item.ankiStatus === 'exists') {
        const addAnywayBtn = document.createElement('button');
        addAnywayBtn.type = 'button';
        addAnywayBtn.className = 'wb-vault-send-anki-btn wb-anki-force-btn';
        addAnywayBtn.textContent = isAnkiSyncing ? 'Adding…' : 'Add anyway';
        addAnywayBtn.title = 'Create a separate WatchBuddy note even though a match exists in Anki';
        addAnywayBtn.disabled = isAnkiSyncing;
        addAnywayBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          triggerDrawerAnkiSync(item.id, true);
        });
        detailActions.appendChild(addAnywayBtn);
      }

      if (item.syncedToAnki) {
        const deleteAnkiBtn = document.createElement('button');
        deleteAnkiBtn.type = 'button';
        deleteAnkiBtn.className = 'wb-vault-delete-anki-btn';
        deleteAnkiBtn.textContent = 'Delete from Anki';
        deleteAnkiBtn.title = 'Delete this note and its cards from Anki';
        deleteAnkiBtn.disabled = isAnkiSyncing;
        deleteAnkiBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (
            pendingAnkiDeleteItemIds.length > 0 &&
            isAnkiDeleteAnchored &&
            activeAnkiDeleteTriggerEl === deleteAnkiBtn
          ) {
            setDrawerAnkiDeleteOpen(null);
            return;
          }
          setDrawerAnkiDeleteOpen(item, { anchored: true, triggerEl: deleteAnkiBtn });
        });
        detailActions.appendChild(deleteAnkiBtn);
      }

      const deleteBtn = createIconButton({
        className: 'wb-vault-delete-btn',
        icon: ICONS.trash,
        title: 'Move to Recycle Bin',
        onClick: async (e) => {
          e.stopPropagation();
          expandedVaultIds.delete(item.id);
          await Store.removeSavedItem(item.id);
          await refreshSavedItemsCache();
          showToast('Moved to Recycle Bin.');
        }
      });

      detailActions.appendChild(deleteBtn);
      detailFooter.append(savedDate, detailActions);
      details.appendChild(detailFooter);

      card.append(summary, details);
      refs.vaultList.appendChild(card);
    }
  }

  // ---------------------------------------------------------------------------
  // Pull-down Settings sheet helpers
  // ---------------------------------------------------------------------------
  function setSettingsStatus(el, text, kind = '') {
    if (!el) return;
    el.textContent = text;
    el.className = 'wb-settings-status';
    if (kind === 'ok') el.classList.add('wb-status-ok');
    if (kind === 'error') el.classList.add('wb-status-error');
  }

  function closeAllStyledSelects(exceptCtrl = null) {
    for (const ctrl of styledSelectControllers) {
      if (ctrl !== exceptCtrl && ctrl.isOpen()) {
        ctrl.setOpen(false);
      }
    }
  }

  function createStyledSelectWrapper(selectEl, ariaLabel = '') {
    selectEl.hidden = true;
    const wrap = document.createElement('div');
    wrap.className = 'wb-select-wrap';

    const box = document.createElement('div');
    box.className = 'wb-select-box';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'wb-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    if (ariaLabel) trigger.setAttribute('aria-label', ariaLabel);

    const labelSpan = document.createElement('span');
    labelSpan.className = 'wb-select-label';

    const chevron = document.createElement('span');
    chevron.className = 'wb-select-chevron';
    chevron.innerHTML = ICONS.chevron;

    trigger.append(labelSpan, chevron);

    const list = document.createElement('div');
    list.className = 'wb-select-list';
    list.setAttribute('role', 'listbox');
    if (ariaLabel) list.setAttribute('aria-label', ariaLabel);

    let openState = false;

    const refresh = () => {
      const options = Array.from(selectEl.options || []);
      const currentValue = selectEl.value;
      const selectedOpt =
        options.find((opt) => opt.value === currentValue) || options[0] || null;
      labelSpan.textContent = selectedOpt ? selectedOpt.textContent || '' : '';
      labelSpan.classList.toggle('wb-placeholder', Boolean(selectedOpt && selectedOpt.value === '' && /select/i.test(selectedOpt.textContent || '')));
      box.classList.toggle('wb-has-value', Boolean(currentValue));

      list.replaceChildren();
      for (const opt of options) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'wb-select-option';
        btn.setAttribute('role', 'option');
        const isSelected = opt.value === currentValue;
        btn.classList.toggle('wb-selected', isSelected);
        btn.setAttribute('aria-selected', String(isSelected));
        btn.disabled = Boolean(opt.disabled);

        const dot = document.createElement('span');
        dot.className = 'wb-context-item-dot';
        const text = document.createElement('span');
        text.className = 'wb-select-option-text';
        text.textContent = opt.textContent || '';

        btn.append(dot, text);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (selectEl.value !== opt.value) {
            selectEl.value = opt.value;
            selectEl.dispatchEvent(new Event('change', { bubbles: true }));
          }
          setOpen(false);
          refresh();
        });
        list.appendChild(btn);
      }
    };

    const setOpen = (next) => {
      openState = Boolean(next);
      if (openState) {
        closeAllStyledSelects(ctrl);
        if (typeof setBibleDeleteConfirmOpen === 'function') {
          setBibleDeleteConfirmOpen(false);
        }
        refresh();
      }
      box.classList.toggle('wb-open', openState);
      trigger.setAttribute('aria-expanded', String(openState));
      if (openState && refs?.settingsSheet) {
        const sheetRect = refs.settingsSheet.getBoundingClientRect();
        const trigRect = trigger.getBoundingClientRect();
        const needed = Math.min(138, (selectEl.options?.length || 1) * 32 + 12);
        const overflow = trigRect.bottom + needed - sheetRect.bottom;
        if (overflow > 0) {
          refs.settingsSheet.scrollTop += overflow;
        }
      }
    };

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(!openState);
    });

    const ctrl = {
      wrap,
      refresh,
      setOpen,
      isOpen: () => openState
    };
    styledSelectControllers.push(ctrl);

    box.append(trigger, list);
    wrap.append(selectEl, box);
    refresh();
    return ctrl;
  }

  function renderSettingsModelUI() {
    if (!refs?.modelSelect) return;
    const sentinel = Store?.CUSTOM_MODEL_SENTINEL || '__custom__';
    const isCustom = settingsState.modelPreset === sentinel;
    refs.modelSelect.value = isCustom ? sentinel : settingsState.modelPreset;
    refs.modelSelectCtrl?.refresh();
    refs.customModelRow.hidden = !isCustom;
    if (shadow?.activeElement !== refs.customModelInput) {
      refs.customModelInput.value = settingsState.customModel || '';
    }
  }

  function setBibleDeleteConfirmOpen(open) {
    isBibleDeleteConfirmOpen = Boolean(open);
    if (refs?.bibleDeleteWrap) {
      refs.bibleDeleteWrap.classList.toggle('wb-delete-confirm-open', isBibleDeleteConfirmOpen);
    }
    if (refs?.bibleDeleteBtn) {
      refs.bibleDeleteBtn.setAttribute('aria-expanded', String(isBibleDeleteConfirmOpen));
    }
    if (refs?.bibleDeleteConfirm) {
      refs.bibleDeleteConfirm.setAttribute('aria-hidden', String(!isBibleDeleteConfirmOpen));
    }
  }

  function renderSettingsBibleUI() {
    if (!refs?.bibleSelect) return;
    refs.bibleSelect.replaceChildren();
    refs.bibleSelect.appendChild(new Option('General Russian', ''));
    for (const bible of settingsState.showBibles) {
      refs.bibleSelect.appendChild(new Option(bible.name, bible.id));
    }
    refs.bibleSelect.value = settingsState.activeBibleId || '';
    refs.bibleSelectCtrl?.refresh();
    const hasActive = Boolean(settingsState.activeBibleId);
    refs.bibleEditBtn.disabled = !hasActive;
    refs.bibleDeleteBtn.disabled = !hasActive;
    if (!hasActive) {
      setBibleDeleteConfirmOpen(false);
    }
    const active = settingsState.showBibles.find((b) => b.id === settingsState.activeBibleId) || null;
    activeBibleRecord = active;
    updateWrapNudge(activeVideo);
    const activeLabel = active
      ? active.currentEpisode
        ? `Active: ${active.name} · ${active.currentEpisode}`
        : `Active: ${active.name}`
      : 'Using General Russian mode.';
    setSettingsStatus(refs.bibleStatus, activeLabel);
  }

  function closeSettingsBibleEditor() {
    editingBibleId = null;
    if (refs?.bibleEditor) {
      refs.bibleEditor.hidden = true;
    }
    if (refs?.bibleUndoWrapBtn) {
      refs.bibleUndoWrapBtn.hidden = true;
    }
  }

  function openSettingsBibleEditor(bible) {
    if (!refs?.bibleEditor) return;
    if (bible) {
      editingBibleId = bible.id;
      refs.bibleNameInput.value = bible.name;
      if (refs.bibleEpisodeInput) refs.bibleEpisodeInput.value = bible.currentEpisode || '';
      refs.bibleContentInput.value = bible.content;
      if (refs.bibleUndoWrapBtn) refs.bibleUndoWrapBtn.hidden = !bible.previousContent;
    } else {
      editingBibleId = '';
      refs.bibleNameInput.value = '';
      if (refs.bibleEpisodeInput) refs.bibleEpisodeInput.value = '';
      refs.bibleContentInput.value = STARTER_BIBLE_TEMPLATE;
      if (refs.bibleUndoWrapBtn) refs.bibleUndoWrapBtn.hidden = true;
    }
    refs.bibleEditor.hidden = false;
    refs.bibleNameInput.focus({ preventScroll: true });
  }

  function setDrawerAnkiPill(text, kind = '') {
    if (!refs?.ankiStatusPill) return;
    refs.ankiStatusPill.textContent = text;
    refs.ankiStatusPill.className = 'wb-anki-status-pill';
    if (kind === 'ok') refs.ankiStatusPill.classList.add('wb-ok');
    if (kind === 'error') refs.ankiStatusPill.classList.add('wb-error');
  }

  function formatDrawerAnkiDeckPreview(settingsObj) {
    if (!Store?.resolveAnkiBaseDeck) return String(settingsObj?.deckName || '').trim();
    const baseDeck = Store.resolveAnkiBaseDeck(settingsObj);
    if (!baseDeck) return '';
    return settingsObj?.splitSubdeckByContext ? `${baseDeck}::<Context>` : baseDeck;
  }

  function renderDrawerAnkiDeckPreview() {
    if (!refs?.ankiDeckPreview) return;
    const draft = {
      ...ankiSettingsState,
      subdeckName:
        refs.ankiSubdeckInput && shadow?.activeElement === refs.ankiSubdeckInput && Store?.sanitizeAnkiDeckSegment
          ? Store.sanitizeAnkiDeckSegment(refs.ankiSubdeckInput.value, '')
          : ankiSettingsState.subdeckName
    };
    const preview = formatDrawerAnkiDeckPreview(draft);
    refs.ankiDeckPreview.hidden = !preview;
    refs.ankiDeckPreview.textContent = preview ? `Syncing to: ${preview}` : '';
  }

  function applyDrawerEnsureModelStatus(res) {
    if (res?.ok) {
      if (res.backfilled > 0) {
        setSettingsStatus(
          refs?.ankiStatusText,
          `Template updated (${res.backfilled} card${res.backfilled === 1 ? '' : 's'} updated for TTS).`,
          'ok'
        );
      } else {
        setSettingsStatus(refs?.ankiStatusText, 'Template updated.', 'ok');
      }
      return;
    }
    const errMsg = String(res?.error || '').trim();
    if (errMsg && !/not reachable|timed out/i.test(errMsg)) {
      setSettingsStatus(refs?.ankiStatusText, errMsg, 'error');
      return;
    }
    setSettingsStatus(refs?.ankiStatusText, 'Saved (updates on next sync).', '');
  }

  async function handleDrawerFrontSentenceToggle() {
    if (!Store?.saveAnkiSettings || !refs?.ankiFrontSentence) return;
    ankiSettingsState = await Store.saveAnkiSettings({
      showSentenceOnFront: Boolean(refs.ankiFrontSentence.checked)
    });
    try {
      chrome.runtime?.sendMessage?.({ type: 'ANKI_ENSURE_MODEL' }, (res) => {
        if (chrome.runtime?.lastError) {
          setSettingsStatus(refs?.ankiStatusText, 'Saved (updates on next sync).', '');
          return;
        }
        applyDrawerEnsureModelStatus(res);
      });
    } catch {
      setSettingsStatus(refs?.ankiStatusText, 'Saved (updates on next sync).', '');
    }
  }

  async function handleDrawerTtsToggle() {
    if (!Store?.saveAnkiSettings || !refs?.ankiEnableTts) return;
    ankiSettingsState = await Store.saveAnkiSettings({
      enableTts: Boolean(refs.ankiEnableTts.checked)
    });
    try {
      chrome.runtime?.sendMessage?.({ type: 'ANKI_ENSURE_MODEL' }, (res) => {
        if (chrome.runtime?.lastError) {
          setSettingsStatus(refs?.ankiStatusText, 'Saved (updates on next sync).', '');
          return;
        }
        applyDrawerEnsureModelStatus(res);
      });
    } catch {
      setSettingsStatus(refs?.ankiStatusText, 'Saved (updates on next sync).', '');
    }
  }

  async function handleDrawerSplitContextToggle() {
    if (!Store?.saveAnkiSettings || !refs?.ankiSplitContext) return;
    ankiSettingsState = await Store.saveAnkiSettings({
      splitSubdeckByContext: Boolean(refs.ankiSplitContext.checked)
    });
    renderDrawerAnkiDeckPreview();
    if (!ankiSettingsState.deckName) {
      setSettingsStatus(refs?.ankiStatusText, 'Saved. Pick a parent deck to apply subdeck split.', '');
      return;
    }
    setSettingsStatus(refs?.ankiStatusText, 'Reorganizing Anki subdecks…', '');
    try {
      chrome.runtime?.sendMessage?.({ type: 'ANKI_REORGANIZE_DECKS' }, (res) => {
        if (chrome.runtime?.lastError || !res?.ok) {
          setSettingsStatus(
            refs?.ankiStatusText,
            'Saved (open Anki to reorganize existing cards).',
            ''
          );
          return;
        }
        const n = res.movedCards || 0;
        const cardWord = n === 1 ? 'card' : 'cards';
        if (res.mode === 'split') {
          setSettingsStatus(
            refs?.ankiStatusText,
            n > 0
              ? `Moved ${n} ${cardWord} into context subdecks.`
              : 'Context subdecks enabled (no existing WatchBuddy cards to move).',
            'ok'
          );
        } else {
          const cleaned =
            res.removedEmptyDecks > 0
              ? ` · removed ${res.removedEmptyDecks} empty subdeck${res.removedEmptyDecks === 1 ? '' : 's'}`
              : '';
          setSettingsStatus(
            refs?.ankiStatusText,
            n > 0
              ? `Merged ${n} ${cardWord} into ${res.baseDeck}${cleaned}.`
              : `Merged into ${res.baseDeck}${cleaned}.`,
            'ok'
          );
        }
      });
    } catch {
      setSettingsStatus(refs?.ankiStatusText, 'Saved (open Anki to reorganize existing cards).', '');
    }
  }

  function renderSettingsAnkiUI() {
    if (!refs?.ankiUrlInput) return;
    const defaults = Store?.DEFAULT_ANKI_SETTINGS || {
      url: 'http://127.0.0.1:8765',
      deckName: '',
      subdeckName: 'WatchBuddy',
      splitSubdeckByContext: false,
      modelName: 'WatchBuddy',
      showSentenceOnFront: true,
      enableTts: true
    };
    if (shadow?.activeElement !== refs.ankiUrlInput) {
      refs.ankiUrlInput.value = ankiSettingsState.url || defaults.url;
    }
    if (refs.ankiSubdeckInput && shadow?.activeElement !== refs.ankiSubdeckInput) {
      refs.ankiSubdeckInput.value =
        typeof ankiSettingsState.subdeckName === 'string'
          ? ankiSettingsState.subdeckName
          : defaults.subdeckName;
    }
    if (refs.ankiSplitContext) {
      refs.ankiSplitContext.checked = Boolean(ankiSettingsState.splitSubdeckByContext);
    }
    if (refs.ankiModelInput && shadow?.activeElement !== refs.ankiModelInput) {
      refs.ankiModelInput.value = ankiSettingsState.modelName || defaults.modelName;
    }
    if (refs.ankiFrontSentence) {
      refs.ankiFrontSentence.checked = Boolean(ankiSettingsState.showSentenceOnFront);
    }
    if (refs.ankiEnableTts) {
      refs.ankiEnableTts.checked = ankiSettingsState.enableTts !== false;
    }
    if (refs.ankiDeckSelect) {
      const savedDeck = ankiSettingsState.deckName || '';
      const deckList = drawerAnkiDecks.slice();
      if (savedDeck && !deckList.includes(savedDeck)) {
        deckList.unshift(savedDeck);
      }
      refs.ankiDeckSelect.replaceChildren();
      refs.ankiDeckSelect.appendChild(new Option('Select Anki deck…', ''));
      for (const name of deckList) {
        refs.ankiDeckSelect.appendChild(new Option(name, name));
      }
      refs.ankiDeckSelect.value = savedDeck;
      refs.ankiDeckSelectCtrl?.refresh();
    }
    renderDrawerAnkiDeckPreview();
  }

  async function checkDrawerAnki() {
    if (isCheckingDrawerAnki || !refs) return;
    isCheckingDrawerAnki = true;
    if (refs.ankiTestBtn) refs.ankiTestBtn.disabled = true;
    setDrawerAnkiPill('Checking…');
    setSettingsStatus(refs.ankiStatusText, '');

    const defaults = Store?.DEFAULT_ANKI_SETTINGS || { url: 'http://127.0.0.1:8765' };
    const typedUrl = (refs.ankiUrlInput?.value || '').trim().replace(/\/+$/, '') || defaults.url;
    if (Store?.saveAnkiSettings) {
      ankiSettingsState = await Store.saveAnkiSettings({ url: typedUrl });
    }

    try {
      if (!chrome?.runtime?.sendMessage) {
        isCheckingDrawerAnki = false;
        if (refs.ankiTestBtn) refs.ankiTestBtn.disabled = false;
        setDrawerAnkiPill('Unavailable', 'error');
        setSettingsStatus(refs.ankiStatusText, 'Extension messaging unavailable.', 'error');
        return;
      }
      chrome.runtime.sendMessage({ type: 'ANKI_CHECK', url: typedUrl }, (res) => {
        isCheckingDrawerAnki = false;
        if (refs?.ankiTestBtn) refs.ankiTestBtn.disabled = false;
        if (chrome.runtime?.lastError || !res?.ok) {
          setDrawerAnkiPill('Anki not reachable', 'error');
          setSettingsStatus(
            refs?.ankiStatusText,
            res?.error || chrome.runtime?.lastError?.message || 'Could not reach AnkiConnect.',
            'error'
          );
          return;
        }
        drawerAnkiDecks = Array.isArray(res.decks) ? res.decks : [];
        setDrawerAnkiPill(`Connected · v${res.version}`, 'ok');
        renderSettingsAnkiUI();
        const modelName = ankiSettingsState.modelName || 'WatchBuddy';
        const hasModel = Array.isArray(res.models) && res.models.includes(modelName);
        setSettingsStatus(
          refs?.ankiStatusText,
          drawerAnkiDecks.length === 0
            ? 'Connected, no decks found in Anki.'
            : hasModel
              ? `${drawerAnkiDecks.length} deck(s) loaded · "${modelName}" note type ready.`
              : `${drawerAnkiDecks.length} deck(s) loaded · "${modelName}" will be created on first sync.`,
          'ok'
        );
      });
    } catch {
      isCheckingDrawerAnki = false;
      if (refs?.ankiTestBtn) refs.ankiTestBtn.disabled = false;
      setDrawerAnkiPill('Anki not reachable', 'error');
      setSettingsStatus(refs?.ankiStatusText, 'Could not reach AnkiConnect.', 'error');
    }
  }

  async function refreshSettingsSheet() {
    if (!Store || !refs) return;
    const [nextSettings, nextAnki] = await Promise.all([
      Store.getSettings(),
      Store.getAnkiSettings ? Store.getAnkiSettings() : Promise.resolve(ankiSettingsState)
    ]);
    settingsState = nextSettings;
    ankiSettingsState = nextAnki;
    applyTheme(settingsState.theme, false);
    if (refs.edgeTabToggle) {
      refs.edgeTabToggle.checked = settingsState.showEdgeTab !== false;
    }
    applySeekOnStepUI();
    if (shadow?.activeElement !== refs.apiKeyInput) {
      refs.apiKeyInput.value = settingsState.apiKey;
    }
    if (!apiStatusTimer) {
      setSettingsStatus(
        refs.apiKeyStatus,
        settingsState.apiKey ? '' : 'Not configured yet.',
        ''
      );
    }
    renderSettingsModelUI();
    renderSettingsBibleUI();
    renderSettingsAnkiUI();
    activeBibleRecord = resolveActiveBibleRecordFromStorage(
      settingsState.showBibles,
      settingsState.activeBibleId
    );
    applyBadgeName(activeBibleRecord?.name || 'General Russian');
    updateWrapNudge(activeVideo);
  }

  async function renderContextMenu() {
    if (!Store || !refs?.contextList) return;
    settingsState = await Store.getSettings();
    const activeId = settingsState.activeBibleId || '';
    refs.contextList.replaceChildren();

    const allOptions = [{ id: '', name: 'General Russian' }].concat(
      settingsState.showBibles.map((b) => ({ id: b.id, name: b.name }))
    );
    // Keep the active context first so Stage 1 sideways expansion reveals it right beside the bear
    const options = allOptions.sort((a, b) => {
      if (a.id === activeId) return -1;
      if (b.id === activeId) return 1;
      return 0;
    });

    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wb-context-item';
      btn.setAttribute('role', 'option');
      const isSelected = opt.id === activeId;
      btn.classList.toggle('wb-selected', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));

      const dotEl = document.createElement('span');
      dotEl.className = 'wb-context-item-dot';
      const nameEl = document.createElement('span');
      nameEl.className = 'wb-context-item-name';
      nameEl.textContent = opt.name;

      btn.append(dotEl, nameEl);
      btn.addEventListener('click', async () => {
        settingsState.activeBibleId = opt.id;
        activeBibleRecord = resolveActiveBibleRecordFromStorage(settingsState.showBibles, opt.id);
        setWrapPopoverOpen(false);
        hideMismatchBanner();
        updateWrapNudge(activeVideo);
        suppressBadgeSyncUntil = Date.now() + 400;
        await Store.saveSettings({ activeBibleId: opt.id });
        const nextName = opt.id ? opt.name : 'General Russian';
        if (!opt.id) {
          // Switching to General Russian: clear title immediately underneath the closing dropdown
          applyBadgeName(nextName);
          if (refs?.badgeText) refs.badgeText.textContent = '';
          if (isSettingsOpen) renderSettingsBibleUI();
          if (isNotebookOpen) setNotebookOpen(false);
          setContextMenuOpen(false);
          return;
        }
        setContextMenuOpen(false);
        // Switching to a Saved Context: wait for dropdown to tuck in before pulling out the new pill
        setTimeout(() => {
          applyBadgeName(nextName);
          if (isSettingsOpen) {
            renderSettingsBibleUI();
          }
        }, 260);
      });

      refs.contextList.appendChild(btn);
    }
  }

  function setContextMenuOpen(open) {
    isContextMenuOpen = Boolean(open);
    if (!refs?.contextMenu || !refs?.badge || !refs?.bearBtn) return;
    if (badgeRevealTimer) {
      clearTimeout(badgeRevealTimer);
      badgeRevealTimer = null;
    }
    if (isContextMenuOpen) {
      setWrapPopoverOpen(false);
      setNotebookOpen(false);
      setSettingsOpen(false);
      setVaultOpen(false);
    }
    refs.bearBtn.setAttribute('aria-expanded', String(isContextMenuOpen));
    refs.contextMenu.classList.toggle('wb-context-open', isContextMenuOpen);
    if (isContextMenuOpen) {
      refs.badge.classList.add('wb-menu-open');
      renderContextMenu();
      return;
    }
    // When closing while a Saved Context is active, wait for the dropdown to tuck in
    // before removing .wb-menu-open so the title always pulls cleanly back out left-to-right
    if (!isOpen || activeBibleName === 'General Russian') {
      refs.badge.classList.remove('wb-menu-open');
    } else {
      badgeRevealTimer = setTimeout(() => {
        badgeRevealTimer = null;
        if (!isContextMenuOpen && refs?.badge) {
          refs.badge.classList.remove('wb-menu-open');
        }
      }, 260);
    }
  }

  function renderNotebookMarkdown(container, markdown) {
    container.replaceChildren();
    const raw = String(markdown || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!raw) {
      const empty = document.createElement('div');
      empty.className = 'wb-notebook-empty';
      empty.textContent =
        'No notes yet for this show. Click Edit to add notes or wrap an episode to populate it automatically.';
      container.appendChild(empty);
      return;
    }

    const lines = raw.split('\n');
    let currentList = null;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        currentList = null;
        continue;
      }

      const h3Match = line.match(/^#{3,6}\s+(.*)$/);
      if (h3Match) {
        currentList = null;
        const h3 = document.createElement('h4');
        h3.className = 'wb-nb-h3';
        appendInlineMarkdown(h3, h3Match[1]);
        container.appendChild(h3);
        continue;
      }

      const h2Match = line.match(/^##\s+(.*)$/);
      if (h2Match) {
        currentList = null;
        const h2 = document.createElement('h4');
        h2.className = 'wb-nb-h2';
        appendInlineMarkdown(h2, h2Match[1]);
        container.appendChild(h2);
        continue;
      }

      const h1Match = line.match(/^#\s+(.*)$/);
      if (h1Match) {
        currentList = null;
        const h1 = document.createElement('h4');
        h1.className = 'wb-nb-h1';
        appendInlineMarkdown(h1, h1Match[1]);
        container.appendChild(h1);
        continue;
      }

      const quoteMatch = line.match(/^>\s?(.*)$/);
      if (quoteMatch) {
        currentList = null;
        const bq = document.createElement('blockquote');
        bq.className = 'wb-nb-quote';
        appendInlineMarkdown(bq, quoteMatch[1]);
        container.appendChild(bq);
        continue;
      }

      const bulletMatch = line.match(/^(?:[-*•])\s+(.*)$/);
      if (bulletMatch) {
        if (!currentList) {
          currentList = document.createElement('ul');
          currentList.className = 'wb-nb-list';
          container.appendChild(currentList);
        }
        const li = document.createElement('li');
        appendInlineMarkdown(li, bulletMatch[1]);
        currentList.appendChild(li);
        continue;
      }

      currentList = null;
      const p = document.createElement('p');
      p.className = 'wb-nb-p';
      appendInlineMarkdown(p, line);
      container.appendChild(p);
    }
  }

  function renderNotebookSheet() {
    if (!refs?.notebookSheet) return;
    const bible = activeBibleRecord;
    if (!bible) {
      refs.notebookTitle.textContent = '';
      refs.notebookEpisodePill.hidden = true;
      refs.notebookUndoBtn.hidden = true;
      renderNotebookMarkdown(refs.notebookView, '');
      return;
    }

    refs.notebookTitle.textContent = bible.name || 'Show Notebook';
    const ep = String(bible.currentEpisode || '').trim();
    refs.notebookEpisodePill.textContent = ep;
    refs.notebookEpisodePill.hidden = !ep;
    refs.notebookUndoBtn.hidden = !bible.previousContent;

    if (!isNotebookEditing) {
      renderNotebookMarkdown(refs.notebookView, bible.content || '');
    }
  }

  function setNotebookEditing(editing) {
    isNotebookEditing = Boolean(editing) && Boolean(activeBibleRecord);
    if (!refs?.notebookView || !refs?.notebookEditWrap || !refs?.notebookEditToggleBtn) return;
    refs.notebookView.hidden = isNotebookEditing;
    refs.notebookEditWrap.hidden = !isNotebookEditing;
    refs.notebookEditToggleBtn.textContent = isNotebookEditing ? 'Done' : 'Edit';
    if (isNotebookEditing && activeBibleRecord) {
      refs.notebookEpisodeInput.value = activeBibleRecord.currentEpisode || '';
      refs.notebookTextarea.value = activeBibleRecord.content || '';
      refs.notebookTextarea.focus({ preventScroll: true });
    } else {
      if (refs.notebookStatus) {
        refs.notebookStatus.hidden = true;
        refs.notebookStatus.textContent = '';
      }
      renderNotebookSheet();
    }
  }

  async function handleNotebookSave() {
    if (!Store?.upsertShowBible || !activeBibleRecord) return;
    const currentEpisode = refs.notebookEpisodeInput.value.trim();
    const content = refs.notebookTextarea.value;
    try {
      const saved = await Store.upsertShowBible({
        id: activeBibleRecord.id,
        name: activeBibleRecord.name,
        currentEpisode,
        content
      });
      if (saved) {
        activeBibleRecord = saved;
        settingsState = await Store.getSettings();
        updateWrapNudge(activeVideo);
      }
      setNotebookEditing(false);
      showToast('Show Notebook saved.');
    } catch {
      if (refs.notebookStatus) {
        refs.notebookStatus.hidden = false;
        setSettingsStatus(refs.notebookStatus, 'Failed to save Show Notebook.', 'error');
      }
    }
  }

  async function handleNotebookUndoWrap() {
    if (!Store?.undoLastWrap || !activeBibleRecord?.id) return;
    const result = await Store.undoLastWrap(activeBibleRecord.id);
    if (!result?.restored || !result.bible) return;
    activeBibleRecord = result.bible;
    settingsState = await Store.getSettings();
    updateWrapNudge(activeVideo);
    if (isNotebookEditing) {
      refs.notebookEpisodeInput.value = activeBibleRecord.currentEpisode || '';
      refs.notebookTextarea.value = activeBibleRecord.content || '';
    }
    renderNotebookSheet();
    showToast('Restored previous Show Bible.');
  }

  async function handleNotebookCopyMd() {
    const text = String(
      isNotebookEditing ? refs?.notebookTextarea?.value || '' : activeBibleRecord?.content || ''
    );
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        shadow.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      } catch {
        showToast('Could not copy Markdown.');
        return;
      }
    }
    if (refs?.notebookCopyBtn) {
      refs.notebookCopyBtn.textContent = 'Copied';
      if (notebookCopyTimer) clearTimeout(notebookCopyTimer);
      notebookCopyTimer = setTimeout(() => {
        notebookCopyTimer = null;
        if (refs?.notebookCopyBtn) refs.notebookCopyBtn.textContent = 'Copy MD';
      }, 1600);
    }
  }

  function setNotebookOpen(open) {
    const nextOpen = Boolean(open) && Boolean(activeBibleRecord);
    isNotebookOpen = nextOpen;
    if (!refs?.notebookSheet || !refs?.notebookBackdrop || !refs?.notebookBtn) return;
    if (isNotebookOpen) {
      setContextMenuOpen(false);
      setWrapPopoverOpen(false);
      setSettingsOpen(false);
      setVaultOpen(false);
      renderNotebookSheet();
    } else if (isNotebookEditing) {
      setNotebookEditing(false);
    }
    refs.notebookBtn.classList.toggle('wb-active', isNotebookOpen);
    refs.notebookBtn.setAttribute('aria-expanded', String(isNotebookOpen));
    refs.notebookBackdrop.classList.toggle('wb-notebook-open', isNotebookOpen);
    refs.notebookSheet.classList.toggle('wb-notebook-open', isNotebookOpen);
    if (!isNotebookOpen && isOpen) {
      focusInput();
    }
  }

  function setActiveSettingsTab(tabId) {
    const nextTab = tabId === 'ai' || tabId === 'anki' ? tabId : 'general';
    activeSettingsTab = nextTab;
    closeAllStyledSelects();
    setBibleDeleteConfirmOpen(false);
    if (refs?.settingsTabButtons) {
      for (const [id, btn] of Object.entries(refs.settingsTabButtons)) {
        const isActive = id === nextTab;
        btn.classList.toggle('wb-active', isActive);
        btn.setAttribute('aria-selected', String(isActive));
      }
    }
    if (refs?.settingsPanels) {
      for (const [id, panel] of Object.entries(refs.settingsPanels)) {
        panel.hidden = id !== nextTab;
      }
    }
    if (refs?.settingsScroll) {
      refs.settingsScroll.scrollTop = 0;
    }
  }

  function setSettingsOpen(open) {
    isSettingsOpen = Boolean(open);
    if (!refs?.settingsSheet) return;
    if (isSettingsOpen) {
      setContextMenuOpen(false);
      setWrapPopoverOpen(false);
      setNotebookOpen(false);
      setVaultOpen(false);
      setActiveSettingsTab(activeSettingsTab);
    }
    refs.settingsBtn.classList.toggle('wb-active', isSettingsOpen);
    refs.settingsBtn.setAttribute('aria-expanded', String(isSettingsOpen));
    refs.settingsBackdrop.classList.toggle('wb-settings-open', isSettingsOpen);
    refs.settingsSheet.classList.toggle('wb-settings-open', isSettingsOpen);
    if (isSettingsOpen) {
      refreshSettingsSheet();
    } else {
      closeAllStyledSelects();
      setBibleDeleteConfirmOpen(false);
      closeSettingsBibleEditor();
      if (isOpen) focusInput();
    }
  }

  async function saveSettingsApiKey() {
    if (!Store || !refs?.apiKeyInput) return;
    const apiKey = refs.apiKeyInput.value.trim();
    try {
      await Store.saveSettings({ apiKey });
      settingsState.apiKey = apiKey;
      setSettingsStatus(
        refs.apiKeyStatus,
        apiKey ? 'Saved! Ready to use your buddy.' : 'API key cleared.',
        apiKey ? 'ok' : ''
      );
      if (apiStatusTimer) clearTimeout(apiStatusTimer);
      apiStatusTimer = setTimeout(() => {
        apiStatusTimer = null;
        if (refs?.apiKeyStatus) {
          setSettingsStatus(
            refs.apiKeyStatus,
            settingsState.apiKey ? '' : 'Not configured yet.',
            ''
          );
        }
      }, 2800);
    } catch {
      setSettingsStatus(refs.apiKeyStatus, 'Failed to save API key.', 'error');
    }
  }

  async function saveSettingsCustomModel() {
    if (!Store || !refs?.customModelInput) return;
    const customModel = refs.customModelInput.value.trim();
    settingsState.customModel = customModel;
    await Store.saveSettings({
      modelPreset: Store.CUSTOM_MODEL_SENTINEL,
      customModel
    });
    setSettingsStatus(
      refs.apiKeyStatus,
      customModel ? `Using custom model: ${customModel}` : 'Using default model.',
      customModel ? 'ok' : ''
    );
  }

  async function handleSettingsUndoWrap() {
    if (!Store?.undoLastWrap || !editingBibleId) return;
    const result = await Store.undoLastWrap(editingBibleId);
    if (!result?.restored || !result.bible) return;
    if (refs?.bibleEpisodeInput) refs.bibleEpisodeInput.value = result.bible.currentEpisode || '';
    if (refs?.bibleContentInput) refs.bibleContentInput.value = result.bible.content || '';
    if (refs?.bibleUndoWrapBtn) refs.bibleUndoWrapBtn.hidden = true;
    activeBibleRecord =
      activeBibleRecord?.id === result.bible.id ? result.bible : activeBibleRecord;
    await refreshSettingsSheet();
    setSettingsStatus(refs?.bibleStatus, 'Restored previous Show Bible.', 'ok');
  }

  async function saveSettingsBible() {
    if (!Store || !refs?.bibleNameInput) return;
    const name = refs.bibleNameInput.value.trim();
    const currentEpisode = refs.bibleEpisodeInput ? refs.bibleEpisodeInput.value.trim() : '';
    const content = refs.bibleContentInput.value;
    if (!name) {
      setSettingsStatus(refs.bibleStatus, 'Please enter a Saved Context title.', 'error');
      refs.bibleNameInput.focus({ preventScroll: true });
      return;
    }
    try {
      const saved = await Store.upsertShowBible({
        id: editingBibleId || '',
        name,
        currentEpisode,
        content
      });
      closeSettingsBibleEditor();
      await refreshSettingsSheet();
      refreshActiveBibleBadge();
      if (saved) {
        setSettingsStatus(refs.bibleStatus, `Saved "${saved.name}".`, 'ok');
      }
    } catch {
      setSettingsStatus(refs.bibleStatus, 'Failed to save Saved Context.', 'error');
    }
  }

  function clampEdgeTabTopPct(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 50;
    return Math.min(92, Math.max(8, num));
  }

  function applyEdgeTabPosition(pct) {
    const clamped = clampEdgeTabTopPct(pct);
    if (refs?.edgeTab) {
      refs.edgeTab.style.top = `${clamped.toFixed(2)}%`;
    }
  }

  function clearEdgeTabIdleTimer() {
    if (edgeTabIdleTimer !== null) {
      clearTimeout(edgeTabIdleTimer);
      edgeTabIdleTimer = null;
    }
  }

  function scheduleEdgeTabIdleFade() {
    clearEdgeTabIdleTimer();
    if (!refs?.edgeTab || refs.edgeTab.hidden || isOpen) return;
    const video = findActiveVideo();
    if (!video || video.paused || video.ended) return;
    edgeTabIdleTimer = setTimeout(() => {
      edgeTabIdleTimer = null;
      if (!refs?.edgeTab || refs.edgeTab.hidden || isOpen) return;
      const liveVideo = findActiveVideo();
      if (liveVideo && !liveVideo.paused && !liveVideo.ended) {
        refs.edgeTab.classList.add('wb-edge-tab-idle');
      }
    }, EDGE_TAB_IDLE_MS);
  }

  function wakeEdgeTab() {
    if (!refs?.edgeTab || refs.edgeTab.hidden || isOpen) return;
    refs.edgeTab.classList.remove('wb-edge-tab-idle');
    scheduleEdgeTabIdleFade();
  }

  function handleEdgeTabPointerActivity() {
    if (isOpen || !refs?.edgeTab || refs.edgeTab.hidden) return;
    const now = Date.now();
    if (now - lastEdgeMouseWakeAt < 200) return;
    lastEdgeMouseWakeAt = now;
    wakeEdgeTab();
  }

  function syncEdgeTabVisibility() {
    const video = findActiveVideo();
    const shouldShow = settingsState.showEdgeTab !== false && Boolean(video) && !isOpen;
    if (shouldShow) {
      mountHost({ allowTheaterFallback: false });
      if (refs?.edgeTab) {
        applyEdgeTabPosition(settingsState.edgeTabTopPct);
        refs.edgeTab.hidden = false;
        scheduleEdgeTabIdleFade();
      }
    } else {
      clearEdgeTabIdleTimer();
      if (refs?.edgeTab) {
        refs.edgeTab.hidden = true;
        refs.edgeTab.classList.remove('wb-edge-tab-idle');
      }
    }
  }

  function mountHost({ allowTheaterFallback = true } = {}) {
    ensureDrawerBuilt();

    const fsEl = getFullscreenElement();
    if (allowTheaterFallback && fsEl && fsEl.tagName === 'VIDEO') {
      enterTheaterFallback(fsEl);
    }

    const updatedFsEl = getFullscreenElement();
    const target =
      updatedFsEl && updatedFsEl.tagName !== 'VIDEO'
        ? updatedFsEl
        : document.body || document.documentElement;

    if (!target || hostEl.parentNode === target) return;

    const prevBodyScrollTop = refs.body.scrollTop;
    const prevChatScrollTop = refs.chatZone ? refs.chatZone.scrollTop : 0;
    const wasFocused = shadow.activeElement === refs.input;

    target.appendChild(hostEl);

    refs.body.scrollTop = prevBodyScrollTop;
    if (refs.chatZone) {
      refs.chatZone.scrollTop = prevChatScrollTop;
    }
    if (wasFocused && isOpen) {
      focusInput();
    }
  }

  function handleFullscreenChange() {
    if (!hostEl) return;
    if (isOpen) {
      mountHost({ allowTheaterFallback: true });
      focusInput();
    } else {
      mountHost({ allowTheaterFallback: false });
      syncEdgeTabVisibility();
    }
  }

  // ---------------------------------------------------------------------------
  // Toast & Chat helpers (Phase 4: Gemini API + Safe Markdown + Wrap Episode)
  // ---------------------------------------------------------------------------
  function showToast(message) {
    ensureDrawerBuilt();
    refs.toast.textContent = message;
    refs.toast.classList.add('wb-toast-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      refs?.toast?.classList.remove('wb-toast-visible');
      toastTimer = null;
    }, 3200);
  }

  function autoResizeInput() {
    if (!refs?.input) return;
    refs.input.style.height = 'auto';
    refs.input.style.height = `${Math.min(refs.input.scrollHeight, 110)}px`;
  }

  function focusInput() {
    if (!refs?.input || !isOpen || isSettingsOpen || isVaultOpen) return;
    requestAnimationFrame(() => {
      if (!isOpen || isManualOpen || isSettingsOpen || isVaultOpen) return;
      refs.input.focus({ preventScroll: true });
    });
    setTimeout(() => {
      if (!isOpen || isManualOpen || isSettingsOpen || isVaultOpen) return;
      refs.input.focus({ preventScroll: true });
    }, 60);
  }

  function scrollToBottom() {
    const applyScroll = () => {
      if (refs?.chatZone) {
        refs.chatZone.scrollTop = refs.chatZone.scrollHeight;
      }
      if (refs?.body) {
        refs.body.scrollTop = refs.body.scrollHeight;
      }
    };
    applyScroll();
    requestAnimationFrame(applyScroll);
  }

  function appendInlineMarkdown(parent, rawText) {
    const text = String(rawText || '');
    const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*|_[^_\n]+_)/g;
    let lastIdx = 0;
    let match;

    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > lastIdx) {
        parent.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
      }
      const chunk = match[0];
      if (chunk.startsWith('**') && chunk.endsWith('**')) {
        const strong = document.createElement('strong');
        strong.textContent = chunk.slice(2, -2);
        parent.appendChild(strong);
      } else if (chunk.startsWith('`') && chunk.endsWith('`')) {
        const code = document.createElement('code');
        code.textContent = chunk.slice(1, -1);
        parent.appendChild(code);
      } else if (
        (chunk.startsWith('*') && chunk.endsWith('*')) ||
        (chunk.startsWith('_') && chunk.endsWith('_'))
      ) {
        const em = document.createElement('em');
        em.textContent = chunk.slice(1, -1);
        parent.appendChild(em);
      }
      lastIdx = match.index + chunk.length;
    }

    if (lastIdx < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIdx)));
    }
  }

  function renderMarkdownContainer(text) {
    const container = document.createElement('div');
    container.className = 'wb-msg-rich';

    const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    let currentList = null;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        currentList = null;
        continue;
      }

      const bulletMatch = line.match(/^(?:[-*•])\s+(.*)$/);
      if (bulletMatch) {
        if (!currentList) {
          currentList = document.createElement('ul');
          container.appendChild(currentList);
        }
        const li = document.createElement('li');
        appendInlineMarkdown(li, bulletMatch[1]);
        currentList.appendChild(li);
      } else {
        currentList = null;
        const p = document.createElement('p');
        appendInlineMarkdown(p, line);
        container.appendChild(p);
      }
    }

    if (!container.hasChildNodes()) {
      const p = document.createElement('p');
      p.textContent = String(text || '');
      container.appendChild(p);
    }

    return container;
  }

  function appendMessage(role, text, options = {}) {
    ensureDrawerBuilt();
    const item = document.createElement('div');
    if (role === 'user') {
      item.className = 'wb-msg wb-msg-user';
    } else if (role === 'error') {
      item.className = 'wb-msg wb-msg-assistant wb-msg-error';
    } else {
      item.className = 'wb-msg wb-msg-assistant';
    }

    const roleLabel = document.createElement('div');
    roleLabel.className = 'wb-msg-role';
    roleLabel.textContent =
      role === 'user' ? 'You' : role === 'error' ? 'Watch Buddy · Error' : 'Watch Buddy';

    if (role === 'assistant') {
      const rawSubtitle = String(options.subtitleText || options.fullLine || '').trim();
      const focusVal = String(options.focusSpan || '').trim();
      episodeAssistantReplies.push({
        focus: focusVal || null,
        focusSpan: focusVal,
        fullLine: rawSubtitle,
        subtitleText: rawSubtitle,
        normalizedSubtitle: getSentenceMatchKey(rawSubtitle),
        timestamp: String(options.timestamp || '').trim(),
        replyText: String(text || '').trim()
      });
      const head = document.createElement('div');
      head.className = 'wb-msg-head';

      const msgBookmarkBtn = createIconButton({
        className: 'wb-bookmark-btn wb-msg-bookmark',
        icon: ICONS.bookmark,
        title: 'Save note to bookmarks',
        onClick: (e) => handleBookmarkToggle(e, msgBookmarkBtn.__wbGetCandidate)
      });
      msgBookmarkBtn.__wbGetCandidate = () => buildAssistantReplyCandidate(text, options);
      const cand = msgBookmarkBtn.__wbGetCandidate();
      const isSaved = Boolean(cand && Store?.findSavedItemMatch?.(savedItemsCache, cand));
      applyBookmarkButtonState(msgBookmarkBtn, isSaved, 'Save note to bookmarks', 'Remove bookmark');

      head.append(roleLabel, msgBookmarkBtn);
      item.appendChild(head);
    } else {
      item.appendChild(roleLabel);
    }

    if (role === 'user' && options.focusSpan) {
      const focusTag = document.createElement('span');
      focusTag.className = 'wb-msg-focus-tag';
      focusTag.textContent = `Focus: ${truncate(options.focusSpan, 38)}`;
      item.appendChild(focusTag);
    }

    if (role === 'assistant') {
      item.appendChild(renderMarkdownContainer(text));
    } else {
      const bodyText = document.createElement('p');
      bodyText.className = 'wb-msg-text';
      bodyText.textContent = text;
      item.appendChild(bodyText);
    }

    refs.messages.appendChild(item);
    scrollToBottom();
    return item;
  }

  function appendLoadingBubble() {
    ensureDrawerBuilt();
    const item = document.createElement('div');
    item.className = 'wb-msg wb-msg-assistant wb-msg-loading';

    const roleLabel = document.createElement('div');
    roleLabel.className = 'wb-msg-role';
    roleLabel.textContent = 'Watch Buddy';

    const row = document.createElement('div');
    row.className = 'wb-loading-row';

    const dots = document.createElement('span');
    dots.className = 'wb-loading-dots';
    dots.setAttribute('aria-hidden', 'true');
    dots.append(
      document.createElement('span'),
      document.createElement('span'),
      document.createElement('span')
    );

    const label = document.createElement('span');
    label.textContent = 'Thinking…';

    row.append(dots, label);
    item.append(roleLabel, row);
    refs.messages.appendChild(item);
    scrollToBottom();
    return item;
  }

  function getSerializedRecentSubtitles() {
    return getSpoilerLockedBuffer(activeVideo).map((entry) => ({
      timeLabel: formatTimestamp(entry.time),
      text: entry.text
    }));
  }

  function hydrateEpisodeSessionIfNeeded() {
    const currentUrl = location.href;
    if (sessionLoadedForUrl === currentUrl) return;
    sessionLoadedForUrl = currentUrl;

    try {
      if (!chrome?.runtime?.sendMessage) return;
      chrome.runtime.sendMessage(
        { type: 'GEMINI_GET_SESSION', tabUrl: currentUrl },
        (response) => {
          if (chrome.runtime?.lastError || !response?.ok) return;
          if (location.href !== currentUrl || !refs?.messages) return;
          const turns = Array.isArray(response.turns) ? response.turns : [];
          if (turns.length === 0 || refs.messages.childElementCount > 0) return;
          let lastUserTurn = null;
          for (const turn of turns) {
            if (turn.role === 'user') {
              lastUserTurn = turn;
              const userLine = turn.fullLine || '';
              appendMessage('user', turn.displayQuestion || turn.text, {
                focusSpan: turn.focusedSpan || '',
                fullLine: userLine,
                subtitleText: userLine,
                timestamp: turn.timestamp || ''
              });
            } else if (turn.role === 'model') {
              let fallbackLine = '';
              if (!turn.fullLine && !lastUserTurn?.fullLine && typeof lastUserTurn?.text === 'string') {
                const match = lastUserTurn.text.match(/\|\s*Subtitle:\s*([^|]+)/);
                if (match) {
                  const candidate = match[1].trim();
                  if (candidate && candidate !== '(no text track)') {
                    fallbackLine = candidate;
                  }
                }
              }
              const resolvedLine = turn.fullLine || lastUserTurn?.fullLine || fallbackLine;
              appendMessage('assistant', turn.text, {
                focusSpan: lastUserTurn?.focusedSpan || '',
                fullLine: resolvedLine,
                subtitleText: resolvedLine,
                sentenceTranslation:
                  turn.sentenceTranslation || lastUserTurn?.sentenceTranslation || '',
                source: turn.source || lastUserTurn?.source || '',
                timestamp: turn.timestamp || lastUserTurn?.timestamp || '',
                displayQuestion: lastUserTurn?.displayQuestion || ''
              });
            }
          }
          scrollToBottom();
        }
      );
    } catch {
      // Ignore if messaging unavailable.
    }
  }

  async function submitMessage() {
    if (!refs?.input || isGeminiLoading) return;
    let text = refs.input.value.trim();

    if (!text) {
      if (focusedSpan) {
        text = DEFAULT_FOCUSED_PROMPT;
      } else {
        return;
      }
    }

    const sentFocus = focusedSpan;
    const sentFullLine = displayedLine?.text || '';
    const sentTranslation = getCurrentSentenceTranslation();
    const sentSource = activeBibleName || 'General Russian';
    const sentTimestamp = refs?.divider?.textContent || formatTimestamp(activeVideo?.currentTime);
    const recentSubtitles = getSerializedRecentSubtitles();

    refs.input.value = '';
    autoResizeInput();
    appendMessage('user', text, {
      focusSpan: sentFocus,
      fullLine: sentFullLine,
      subtitleText: sentFullLine,
      timestamp: sentTimestamp
    });

    isGeminiLoading = true;
    refs.sendBtn.disabled = true;
    const loadingEl = appendLoadingBubble();

    await waitForPendingStepSeek();
    if (!isGeminiLoading) return;

    try {
      chrome.runtime.sendMessage(
        {
          type: 'GEMINI_ASK',
          tabUrl: location.href,
          timestamp: sentTimestamp,
          fullLine: sentFullLine,
          sentenceTranslation: sentTranslation,
          focusedSpan: sentFocus,
          recentSubtitles,
          question: text
        },
        (response) => {
          isGeminiLoading = false;
          if (refs?.sendBtn) refs.sendBtn.disabled = false;
          loadingEl.remove();

          if (chrome.runtime?.lastError) {
            appendMessage('error', 'Could not reach background worker. Try reloading Watch Buddy.');
            return;
          }
          if (!response?.ok || !response.reply) {
            appendMessage('error', response?.error || 'Buddy request failed.');
            return;
          }
          appendMessage('assistant', response.reply, {
            focusSpan: sentFocus,
            fullLine: sentFullLine,
            subtitleText: sentFullLine,
            sentenceTranslation: sentTranslation,
            source: sentSource,
            timestamp: sentTimestamp,
            displayQuestion: text
          });
          if ((sentFocus || sentFullLine) && Store?.enrichUnsyncedSavedItem) {
            const cachedLemma =
              sentFocus && isSingleWordText(sentFocus)
                ? dictCache.get(sentFocus.toLowerCase())?.entries?.[0]?.lemma || ''
                : '';
            Store.enrichUnsyncedSavedItem({
              focusSpan: sentFocus,
              lemma: cachedLemma,
              aiNote: response.reply,
              sentence: sentFullLine
            })
              .then((enrichRes) => {
                if (enrichRes?.updated) {
                  refreshSavedItemsCache();
                } else {
                  syncAllBookmarkButtons();
                }
              })
              .catch(() => {});
          } else {
            syncAllBookmarkButtons();
          }
        }
      );
    } catch {
      isGeminiLoading = false;
      if (refs?.sendBtn) refs.sendBtn.disabled = false;
      loadingEl.remove();
      appendMessage('error', 'Extension messaging unavailable.');
    }
  }

  function buildWrapTranscript(video, { forceFullTranscript = false } = {}) {
    const duration = Number(video?.duration);
    const currentTime = Number(video?.currentTime);
    const pastEightyFive =
      Number.isFinite(duration) && duration > 0 && Number.isFinite(currentTime)
        ? currentTime / duration >= 0.85
        : false;
    const useFull = Boolean(forceFullTranscript || pastEightyFive);
    const cap =
      Number.isFinite(currentTime) && !useFull
        ? currentTime
        : Infinity;

    let cues = [];
    if (fullTrackCues && Array.isArray(fullTrackCues.cues) && fullTrackCues.cues.length > 0) {
      cues = useFull
        ? fullTrackCues.cues.slice()
        : fullTrackCues.cues.filter((entry) => entry.time <= cap);
    } else {
      cues = subtitleBuffer
        .concat(manualEntries)
        .filter((entry) => entry && entry.text && entry.time <= cap)
        .sort((a, b) => a.time - b.time);
    }

    const lines = [];
    let lastText = '';
    for (const entry of cues) {
      const text = String(entry?.text || '').replace(/\s+/g, ' ').trim();
      if (!text || text === lastText) continue;
      lastText = text;
      const stamp = Number.isFinite(entry?.time) ? formatTimestamp(entry.time) : '00:00';
      lines.push(`[${stamp}] ${text}`);
    }

    return lines.join('\n').slice(0, 60000);
  }

  function hideMismatchBanner() {
    if (isWrapPopoverOpen && wrapPopoverMode === 'mismatch') {
      setWrapPopoverOpen(false);
    }
  }

  function setWrapHelpPinned(pinned) {
    isWrapHelpPinned = Boolean(pinned);
    if (refs?.wrapHelpWrap) {
      refs.wrapHelpWrap.classList.toggle('wb-help-pinned', isWrapHelpPinned);
    }
    if (refs?.wrapHelpBtn) {
      refs.wrapHelpBtn.setAttribute('aria-expanded', String(isWrapHelpPinned));
    }
  }

  function getWrapPopoverState(video = activeVideo) {
    if (!activeBibleRecord) {
      return {
        mode: 'no-context',
        title: 'Wrap Episode',
        message: 'Select or create a Saved Context in Settings to wrap an episode.',
        confirmLabel: '',
        canConfirm: false,
        fullTranscript: false,
        isRewrap: false
      };
    }

    const alreadyWrapped = isCurrentEpisodeWrapped(activeBibleRecord);

    const duration = Number(video?.duration);
    const currentTime = Number(video?.currentTime);
    const hasProgress =
      Number.isFinite(duration) && duration > 0 && Number.isFinite(currentTime) && currentTime >= 0;
    const ratio = hasProgress ? Math.min(1, Math.max(0, currentTime / duration)) : null;
    const pct = ratio !== null ? Math.round(ratio * 100) : null;

    if (alreadyWrapped) {
      return {
        mode: 'already-wrapped',
        title: 'Wrap Episode',
        message: 'Already wrapped this episode — wrap again?',
        confirmLabel: 'Wrap Again',
        canConfirm: true,
        fullTranscript: true,
        isRewrap: true
      };
    }

    if (ratio !== null && ratio < 0.85) {
      return {
        mode: 'early',
        title: 'Wrap Episode',
        message: `Only ${pct}% watched — wrap the full transcript anyway?`,
        confirmLabel: 'Wrap Full',
        canConfirm: true,
        fullTranscript: true,
        isRewrap: false
      };
    }

    const epPart = activeBibleRecord.currentEpisode ? ` (${activeBibleRecord.currentEpisode})` : '';
    return {
      mode: 'normal',
      title: 'Wrap Episode',
      message: `Wrap into ${activeBibleRecord.name}${epPart}?`,
      confirmLabel: 'Wrap',
      canConfirm: true,
      fullTranscript: true,
      isRewrap: false
    };
  }

  function setWrapPopoverOpen(open, override = null) {
    const nextOpen = Boolean(open);
    if (!refs?.wrapPopover || !refs?.wrapBtn) {
      isWrapPopoverOpen = false;
      isWrapHelpPinned = false;
      return;
    }

    if (!nextOpen) {
      isWrapPopoverOpen = false;
      setWrapHelpPinned(false);
      refs.wrapPopover.classList.remove('wb-wrap-popover-open');
      refs.wrapPopover.setAttribute('aria-hidden', 'true');
      refs.wrapBtn.classList.remove('wb-active');
      refs.wrapBtn.setAttribute('aria-expanded', 'false');
      updateWrapNudge(activeVideo);
      return;
    }

    setContextMenuOpen(false);
    setVaultSourceMenuOpen(false);
    setBibleDeleteConfirmOpen(false);

    const state =
      override?.mode === 'mismatch'
        ? {
            mode: 'mismatch',
            title: 'Context Mismatch',
            message: `Doesn't look like ${override.bibleName || activeBibleRecord?.name || 'this Show Bible'} — ${
              String(override.reason || '').trim() ||
              'Transcript does not seem to match this Show Bible.'
            }`,
            confirmLabel: 'Wrap Anyway',
            canConfirm: true,
            fullTranscript: lastWrapFullTranscript,
            isRewrap: lastWrapIsRewrap
          }
        : getWrapPopoverState(activeVideo);

    wrapPopoverMode = state.mode;
    wrapPendingFullTranscript = Boolean(state.fullTranscript);
    wrapPendingIsRewrap = Boolean(state.isRewrap);
    isWrapPopoverOpen = true;
    setWrapHelpPinned(false);

    if (refs.wrapPopoverTitle) {
      refs.wrapPopoverTitle.textContent = state.title;
    }
    if (refs.wrapPopoverMsg) {
      refs.wrapPopoverMsg.textContent = state.message;
    }
    if (refs.wrapPopoverConfirmBtn) {
      refs.wrapPopoverConfirmBtn.hidden = !state.canConfirm;
      refs.wrapPopoverConfirmBtn.textContent = state.confirmLabel;
    }
    if (refs.wrapPopoverCancelBtn) {
      refs.wrapPopoverCancelBtn.textContent = state.canConfirm ? 'Cancel' : 'Close';
    }

    refs.wrapPopover.classList.add('wb-wrap-popover-open');
    refs.wrapPopover.setAttribute('aria-hidden', 'false');
    refs.wrapBtn.classList.add('wb-active');
    refs.wrapBtn.setAttribute('aria-expanded', 'true');
  }

  function handleWrapButtonClick(e) {
    e?.stopPropagation?.();
    if (isWrappingEpisode) return;
    setWrapPopoverOpen(!isWrapPopoverOpen);
  }

  function confirmWrapFromPopover() {
    if (isWrappingEpisode) return;
    if (!activeBibleRecord) {
      setWrapPopoverOpen(false);
      return;
    }
    const isForce = wrapPopoverMode === 'mismatch';
    const useFull = wrapPendingFullTranscript;
    const isRewrap = wrapPendingIsRewrap;
    setWrapPopoverOpen(false);
    wrapCurrentEpisode({ forceWrap: isForce, fullTranscript: useFull, isRewrap });
  }

  function wrapCurrentEpisode({ forceWrap = false, fullTranscript = false, isRewrap = false } = {}) {
    if (isWrappingEpisode || !activeBibleRecord) return;
    setWrapPopoverOpen(false);
    lastWrapFullTranscript = Boolean(fullTranscript);
    lastWrapIsRewrap = Boolean(isRewrap);
    isWrappingEpisode = true;
    if (refs?.wrapBtn) refs.wrapBtn.disabled = true;
    showToast('Updating Show Bible…');

    const transcript = buildWrapTranscript(activeVideo, {
      forceFullTranscript: Boolean(fullTranscript)
    });
    const bibleId = activeBibleRecord?.id || settingsState.activeBibleId || '';
    const currentEpisode = activeBibleRecord?.currentEpisode || '';
    const episodeKey = getCurrentEpisodeKey();

    try {
      chrome.runtime.sendMessage(
        {
          type: 'WRAP_EPISODE',
          bibleId,
          currentEpisode,
          episodeKey,
          isRewrap: Boolean(isRewrap),
          transcript,
          fullTranscript: Boolean(fullTranscript),
          forceWrap: Boolean(forceWrap),
          pageUrl: location.href,
          tabUrl: location.href,
          recentSubtitles: getSerializedRecentSubtitles()
        },
        (response) => {
          isWrappingEpisode = false;
          if (refs?.wrapBtn) refs.wrapBtn.disabled = false;

          if (chrome.runtime?.lastError) {
            showToast('Failed to reach background worker.');
            return;
          }
          if (!response?.ok) {
            showToast(response?.error || 'Could not wrap episode.');
            return;
          }
          if (response.status === 'mismatch') {
            setWrapPopoverOpen(true, {
              mode: 'mismatch',
              bibleName: response.bibleName || activeBibleRecord?.name,
              reason: response.reason
            });
            return;
          }

          refreshActiveBibleBadge();
          if (isSettingsOpen) {
            refreshSettingsSheet();
          }
          if (refs?.wrapBtn) {
            refs.wrapBtn.classList.remove('wb-wrap-nudge');
            refs.wrapBtn.title = 'Wrap Episode (Update Show Bible)';
            refs.wrapBtn.setAttribute('aria-label', refs.wrapBtn.title);
          }

          const wrappedLabel = response.wrappedEpisode || '';
          const nextLabel = response.nextEpisode || '';
          if (response.isRewrap) {
            if (wrappedLabel) {
              showToast(`Re-wrapped ${wrappedLabel} → Show Bible updated`);
            } else {
              showToast(`Show Bible re-wrapped: ${response.bibleName}`);
            }
          } else if (wrappedLabel && nextLabel && nextLabel !== wrappedLabel) {
            showToast(`Wrapped ${wrappedLabel} → Show Bible updated (next: ${nextLabel})`);
          } else if (wrappedLabel) {
            showToast(`Wrapped ${wrappedLabel} → Show Bible updated`);
          } else {
            showToast(`Show Bible updated: ${response.bibleName}`);
          }
        }
      );
    } catch {
      isWrappingEpisode = false;
      if (refs?.wrapBtn) refs.wrapBtn.disabled = false;
      showToast('Extension messaging unavailable.');
    }
  }

  function resetChat() {
    episodeAssistantReplies = [];
    if (refs?.messages) {
      refs.messages.replaceChildren();
    }
    if (refs?.body) {
      refs.body.scrollTop = 0;
    }
    if (refs?.chatZone) {
      refs.chatZone.scrollTop = 0;
    }
    try {
      chrome.runtime?.sendMessage?.({ type: 'GEMINI_RESET_SESSION', tabUrl: location.href });
    } catch {
      // Ignore if messaging unavailable.
    }
    showToast('Episode chat cleared.');
    focusInput();
  }

  // ---------------------------------------------------------------------------
  // Drawer Open / Close / Toggle
  // ---------------------------------------------------------------------------
  function openDrawer({ fromEdgeTab = false } = {}) {
    checkSpaNavigation();
    activeVideo = findActiveVideo();
    if (activeVideo) {
      attachVideoListeners(activeVideo);
    }

    if (activeVideo && !activeVideo.paused && !activeVideo.ended) {
      activeVideo.pause();
      pausedByExtension = true;
    } else {
      pausedByExtension = false;
    }

    ensureDrawerBuilt();
    refreshActiveBibleBadge();
    refreshSavedItemsCache();
    isOpen = true;
    openedViaEdgeTab = Boolean(fromEdgeTab);
    syncEdgeTabVisibility();
    manualOverride = false;
    isManualOpen = false;
    refs.manualBox.hidden = true;

    // Take an immediate snapshot so the paused line is always current
    if (activeVideo) {
      syncFullTrackFromVideo(activeVideo);
      captureCurrentSubtitleSnapshot(activeVideo);
      updateWrapNudge(activeVideo);
    }
    refreshOpenCardFromBuffer(activeVideo);
    hydrateEpisodeSessionIfNeeded();

    const runWhenReady = (fn) => {
      if (stylesheetReady) {
        requestAnimationFrame(() => requestAnimationFrame(fn));
      } else {
        stylesheetCallbacks.push(() => {
          requestAnimationFrame(() => requestAnimationFrame(fn));
        });
      }
    };

    if (!hasPlayedIntro) {
      hasPlayedIntro = true;
      refs.root.classList.add('wb-intro-condensed');
      refs.root.classList.remove('wb-open');
      // Place drawer strictly off-screen BEFORE mounting/revealing so it never flashes at x = 0
      refs.drawer.style.transition = 'none';
      refs.drawer.style.transform = 'translateX(calc(100% + 24px))';
      refs.drawer.style.opacity = '0';
      mountHost();
      runWhenReady(() => {
        if (!isOpen || !refs?.root) return;
        refs.drawer.style.opacity = '1';
        void refs.drawer.getBoundingClientRect();
        requestAnimationFrame(() => {
          if (!isOpen || !refs?.root) return;
          refs.drawer.style.transition = '';
          refs.drawer.style.transform = '';
          refs.drawer.style.opacity = '';
          refs.root.classList.add('wb-open');
          if (introTimer) clearTimeout(introTimer);
          introTimer = setTimeout(() => {
            introTimer = null;
            if (!refs?.root) return;
            refs.root.classList.remove('wb-intro-condensed');
            if (isOpen) {
              scrollToBottom();
              focusInput();
            }
          }, 440);
        });
      });
    } else {
      mountHost();
      refs.root.classList.remove('wb-intro-condensed');
      runWhenReady(() => {
        if (!isOpen || !refs?.root) return;
        refs.root.classList.add('wb-open');
        scrollToBottom();
        focusInput();
      });
    }
  }

  function closeDrawer() {
    if (!isOpen) return;
    isOpen = false;
    openedViaEdgeTab = false;
    isManualOpen = false;
    const video = activeVideo && activeVideo.isConnected ? activeVideo : null;
    const shouldResume = Boolean(pausedByExtension);
    const pendingTarget = stepSeekTimer !== null ? pendingStepSeekTarget : null;
    pausedByExtension = false;
    activeTrackCueIndex = -1;
    cancelPendingStepSeek();
    if (introTimer) {
      clearTimeout(introTimer);
      introTimer = null;
    }
    refs?.root?.classList.remove('wb-intro-condensed');
    setContextMenuOpen(false);
    setNotebookOpen(false);
    setSettingsOpen(false);
    setVaultOpen(false);
    setWrapPopoverOpen(false);
    translationReqId += 1;
    clearTokenSelection();
    refs?.manualBox && (refs.manualBox.hidden = true);
    refs?.root?.classList.remove('wb-open');
    refs?.input?.blur();

    if (theaterState) {
      exitTheaterFallback(true);
    }

    if (shouldResume && video) {
      holdPausedUntil = 0;
      const resumePlay = () => {
        if (!isOpen && video.isConnected) {
          const playPromise = video.play?.();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {});
          }
        }
      };
      const waitAndResume = () => {
        let done = false;
        let timer = null;
        const finish = () => {
          if (done) return;
          done = true;
          if (timer !== null) clearTimeout(timer);
          video.removeEventListener('seeked', onSeeked);
          resumePlay();
        };
        const onSeeked = () => finish();
        video.addEventListener('seeked', onSeeked, { once: true });
        timer = setTimeout(finish, 500);
      };
      if (pendingTarget !== null) {
        const duration = Number(video.duration);
        const maxTime = Number.isFinite(duration) && duration > 0 ? duration : Infinity;
        const clamped = Math.min(maxTime, Math.max(0, pendingTarget));
        if (Math.abs((Number(video.currentTime) || 0) - clamped) >= 0.02) {
          waitAndResume();
          try {
            video.currentTime = clamped;
          } catch {
            resumePlay();
          }
        } else if (video.seeking) {
          waitAndResume();
        } else {
          resumePlay();
        }
      } else if (video.seeking) {
        waitAndResume();
      } else {
        resumePlay();
      }
    } else if (!shouldResume && video) {
      if (pendingTarget !== null) {
        executeVideoSeek(video, pendingTarget);
      } else if (video.seeking || Date.now() < holdPausedUntil) {
        holdPausedUntil = Math.max(holdPausedUntil, Date.now() + 800);
        if (!video.paused) {
          try {
            video.pause();
          } catch {
            // Ignore pause errors.
          }
        }
      }
    }
    syncEdgeTabVisibility();
  }

  function toggleDrawer() {
    if (isOpen) {
      closeDrawer();
    } else {
      openDrawer();
    }
  }

  // ---------------------------------------------------------------------------
  // Hotkeys & cross-frame relay
  // ---------------------------------------------------------------------------
  function forwardToggleToIframes() {
    const frames = document.querySelectorAll('iframe');
    for (const frame of frames) {
      try {
        frame.contentWindow?.postMessage(
          { source: 'watch-buddy', type: 'TOGGLE_DRAWER' },
          '*'
        );
      } catch {
        // Ignore inaccessible frames.
      }
    }
  }

  function isToggleShortcut(e) {
    if (e.repeat) return false;
    const isCtrlSpace = e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey && e.code === 'Space';
    const isCtrlShiftA = e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && e.code === 'KeyA';
    return isCtrlSpace || isCtrlShiftA;
  }

  function getDeepActiveElement() {
    let el = document.activeElement;
    while (el && el.shadowRoot && el.shadowRoot.activeElement) {
      el = el.shadowRoot.activeElement;
    }
    return el;
  }

  function canStepWithArrowKeys(e) {
    if (!isOpen) return false;
    if (
      e.key !== 'ArrowLeft' &&
      e.key !== 'ArrowRight'
    ) {
      return false;
    }
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) {
      return false;
    }
    if (
      isSettingsOpen ||
      isVaultOpen ||
      isNotebookOpen ||
      isContextMenuOpen ||
      isWrapPopoverOpen ||
      isManualOpen
    ) {
      return false;
    }
    if (!fullTrackCues?.cues?.length || displayedLine?.source === 'manual') {
      return false;
    }

    const activeEl = getDeepActiveElement();
    if (activeEl && activeEl === refs?.input) {
      return refs.input.value.length === 0;
    }
    if (
      activeEl instanceof Element &&
      (activeEl.matches('input, textarea, select') || activeEl.isContentEditable)
    ) {
      return false;
    }
    return true;
  }

  function armSpaceKeyUpSuppression() {
    suppressNextSpaceKeyUp = true;
    if (suppressSpaceKeyUpTimer !== null) {
      clearTimeout(suppressSpaceKeyUpTimer);
    }
    suppressSpaceKeyUpTimer = setTimeout(() => {
      suppressSpaceKeyUpTimer = null;
      suppressNextSpaceKeyUp = false;
    }, 700);
  }

  function handleKeyDown(e) {
    // Ctrl + Space (or Ctrl + Shift + A fallback): toggle drawer and pause/resume video
    if (isToggleShortcut(e)) {
      const hasVideo = Boolean(findActiveVideo());
      if (hasVideo || isOpen) {
        if (e.code === 'Space') armSpaceKeyUpSuppression();
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        toggleDrawer();
        return;
      }

      if (document.querySelectorAll('iframe').length > 0) {
        if (e.code === 'Space') armSpaceKeyUpSuppression();
        e.preventDefault();
        forwardToggleToIframes();
      }
      return;
    }

    // ArrowLeft / ArrowRight: step subtitle lines when drawer is open on main view
    if (canStepWithArrowKeys(e)) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      stepTrackCue(e.key === 'ArrowLeft' ? -1 : 1);
      return;
    }

    // Escape: close context menu, Settings sheet, Recycle Bin, Saved Vault, or manual edit box first before closing drawer
    if (e.key === 'Escape' && !e.repeat && isOpen) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (isContextMenuOpen) {
        setContextMenuOpen(false);
        return;
      }
      if (isWrapPopoverOpen) {
        setWrapPopoverOpen(false);
        return;
      }
      if (isNotebookOpen) {
        if (isNotebookEditing) {
          setNotebookEditing(false);
        } else {
          setNotebookOpen(false);
        }
        return;
      }
      if (isSettingsOpen) {
        if (styledSelectControllers.some((c) => c.isOpen())) {
          closeAllStyledSelects();
        } else if (isBibleDeleteConfirmOpen) {
          setBibleDeleteConfirmOpen(false);
        } else {
          setSettingsOpen(false);
        }
        return;
      }
      if (pendingAnkiDeleteItemIds.length > 0) {
        setDrawerAnkiDeleteOpen(null);
        return;
      }
      if (isSyncConfirmOpen) {
        setSyncConfirmOpen(false);
        return;
      }
      if (isTrashModalOpen) {
        setTrashModalOpen(false);
        return;
      }
      if (isVaultSourceMenuOpen) {
        setVaultSourceMenuOpen(false);
        return;
      }
      if (isVaultOpen) {
        setVaultOpen(false);
        return;
      }
      if (isManualOpen) {
        setManualBoxOpen(false);
        return;
      }
      closeDrawer();
    }
  }

  function handleWindowMessage(e) {
    const data = e?.data;
    if (!data) return;

    if (data.source === 'watch-buddy-hook' && data.type === 'SUBTITLE_TRACK_RAW') {
      ingestRawSubtitleTrack(data.url, data.body);
      return;
    }

    if (data.source !== 'watch-buddy' || data.type !== 'TOGGLE_DRAWER') {
      return;
    }
    if (findActiveVideo() || isOpen) {
      toggleDrawer();
    } else {
      forwardToggleToIframes();
    }
  }

  // ---------------------------------------------------------------------------
  // Initialize listeners & subtitle observers
  // ---------------------------------------------------------------------------
  loadInitialSettings();
  startSubtitleObservers();
  function isEventInsideHost(e) {
    if (!hostEl) return false;
    if (typeof e?.composedPath === 'function') {
      const path = e.composedPath();
      if (Array.isArray(path) && path.includes(hostEl)) return true;
    }
    return isInsideHost(e?.target);
  }

  function handleOutsidePointerDown(e) {
    if (!isOpen || !openedViaEdgeTab || e.button !== 0) return;
    if (isEventInsideHost(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    suppressOutsideClickUntil = Date.now() + 400;
    closeDrawer();
  }

  function handleSuppressedOutsideMouseEvent(e) {
    if (Date.now() >= suppressOutsideClickUntil) return;
    if (isEventInsideHost(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  }

  function handleKeyUp(e) {
    const isCtrlSpaceUp =
      e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey && e.code === 'Space';
    const isArmedSpaceUp = suppressNextSpaceKeyUp && e.code === 'Space';
    if (isArmedSpaceUp) {
      suppressNextSpaceKeyUp = false;
      if (suppressSpaceKeyUpTimer !== null) {
        clearTimeout(suppressSpaceKeyUpTimer);
        suppressSpaceKeyUpTimer = null;
      }
    }
    if ((isArmedSpaceUp || isCtrlSpaceUp) && (Boolean(findActiveVideo()) || isOpen)) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  }

  window.addEventListener('keydown', handleKeyDown, true);
  window.addEventListener('keyup', handleKeyUp, true);
  window.addEventListener('pointerdown', handleOutsidePointerDown, true);
  window.addEventListener('mousedown', handleSuppressedOutsideMouseEvent, true);
  window.addEventListener('mouseup', handleSuppressedOutsideMouseEvent, true);
  window.addEventListener('click', handleSuppressedOutsideMouseEvent, true);
  window.addEventListener('mouseup', handleTokenMouseUp, true);
  window.addEventListener('mousemove', handleEdgeTabPointerActivity, { passive: true });
  window.addEventListener('pointermove', handleEdgeTabPointerActivity, { passive: true });
  window.addEventListener('message', handleWindowMessage);
  window.addEventListener('popstate', checkSpaNavigation);
  document.addEventListener('yt-navigate-finish', checkSpaNavigation);
  document.addEventListener('fullscreenchange', handleFullscreenChange);
  document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
})();
