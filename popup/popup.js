(() => {
  'use strict';

  const Store = globalThis.WatchBuddyStorage;

  const STARTER_BIBLE_TEMPLATE = `## Premise & Setting
- 

## Cast
- 

## Episode Log
- 

## Dub Glossary & Recurring Terms
- `;

  const body = document.body;
  const themeButtons = Array.from(document.querySelectorAll('[data-set-theme]'));
  const showEdgeTabToggle = document.getElementById('show-edge-tab-toggle');

  const keyInput = document.getElementById('gemini-key-input');
  const keySaveBtn = document.getElementById('gemini-key-save');
  const keyStatus = document.getElementById('gemini-key-status');

  const modelSelect = document.getElementById('gemini-model-select');
  const customModelRow = document.getElementById('custom-model-row');
  const customModelInput = document.getElementById('custom-model-input');
  const customModelSaveBtn = document.getElementById('custom-model-save');

  const bibleSelect = document.getElementById('bible-select');
  const bibleNewBtn = document.getElementById('bible-new-btn');
  const bibleEditBtn = document.getElementById('bible-edit-btn');
  const bibleDeleteWrap = document.getElementById('bible-delete-wrap');
  const bibleDeleteBtn = document.getElementById('bible-delete-btn');
  const bibleDeleteConfirm = document.getElementById('bible-delete-confirm');
  const bibleDeleteCancel = document.getElementById('bible-delete-cancel');
  const bibleDeleteYes = document.getElementById('bible-delete-yes');
  const bibleEditor = document.getElementById('bible-editor');
  const bibleNameInput = document.getElementById('bible-name-input');
  const bibleEpisodeInput = document.getElementById('bible-episode-input');
  const bibleContentInput = document.getElementById('bible-content-input');
  const bibleUndoWrapBtn = document.getElementById('bible-undo-wrap-btn');
  const bibleCancelBtn = document.getElementById('bible-cancel-btn');
  const bibleSaveBtn = document.getElementById('bible-save-btn');
  const bibleStatus = document.getElementById('bible-status');

  const tabButtons = Array.from(document.querySelectorAll('[data-tab]'));
  const tabSettings = document.getElementById('tab-settings');
  const tabSaved = document.getElementById('tab-saved');
  const savedTabCount = document.getElementById('saved-tab-count');
  const vaultSearch = document.getElementById('vault-search');
  const vaultSourceWrap = document.getElementById('vault-source-wrap');
  const vaultSourceBox = document.getElementById('vault-source-box');
  const vaultSourceTrigger = document.getElementById('vault-source-trigger');
  const vaultSourceLabel = document.getElementById('vault-source-label');
  const vaultSourceCount = document.getElementById('vault-source-count');
  const vaultSourceList = document.getElementById('vault-source-list');
  const vaultFilterBtns = Array.from(document.querySelectorAll('[data-vault-filter]'));
  const vaultList = document.getElementById('vault-list');
  const vaultTrashBtn = document.getElementById('vault-trash-btn');
  const vaultTrashCount = document.getElementById('vault-trash-count');
  const trashBackdrop = document.getElementById('trash-backdrop');
  const trashModal = document.getElementById('trash-modal');
  const trashModalCount = document.getElementById('trash-modal-count');
  const trashCloseBtn = document.getElementById('trash-close-btn');
  const trashList = document.getElementById('trash-list');
  const trashFooter = document.getElementById('trash-footer');
  const trashClearBtn = document.getElementById('trash-clear-btn');
  const trashConfirm = document.getElementById('trash-confirm');
  const trashConfirmMsg = document.getElementById('trash-confirm-msg');
  const trashConfirmCancel = document.getElementById('trash-confirm-cancel');
  const trashConfirmYes = document.getElementById('trash-confirm-yes');

  const ankiStatusPill = document.getElementById('anki-status-pill');
  const ankiUrlInput = document.getElementById('anki-url-input');
  const ankiTestBtn = document.getElementById('anki-test-btn');
  const ankiDeckSelect = document.getElementById('anki-deck-select');
  const ankiSubdeckInput = document.getElementById('anki-subdeck-input');
  const ankiSplitContext = document.getElementById('anki-split-context');
  const ankiDeckPreview = document.getElementById('anki-deck-preview');
  const ankiModelInput = document.getElementById('anki-model-input');
  const ankiFrontSentence = document.getElementById('anki-front-sentence');
  const ankiEnableTts = document.getElementById('anki-enable-tts');
  const ankiStatusText = document.getElementById('anki-status-text');
  const ankiSyncBtn = document.getElementById('anki-sync-btn');
  const ankiSyncBanner = document.getElementById('anki-sync-banner');
  const syncBackdrop = document.getElementById('sync-backdrop');
  const syncModal = document.getElementById('sync-modal');
  const syncInner = syncModal ? syncModal.querySelector('.sync-inner') : null;
  const syncSeam = document.getElementById('sync-seam');
  const syncCloseBtn = document.getElementById('sync-close-btn');
  const syncConfirmMsg = document.getElementById('sync-confirm-msg');
  const syncConfirmMeta = document.getElementById('sync-confirm-meta');
  const syncConfirmCancel = document.getElementById('sync-confirm-cancel');
  const syncConfirmYes = document.getElementById('sync-confirm-yes');
  const ankiDeleteBackdrop = document.getElementById('anki-delete-backdrop');
  const ankiDeleteModal = document.getElementById('anki-delete-modal');
  const ankiDeleteInner = ankiDeleteModal ? ankiDeleteModal.querySelector('.anki-delete-inner') : null;
  const ankiDeleteSeam = document.getElementById('anki-delete-seam');
  const ankiDeleteCloseBtn = document.getElementById('anki-delete-close-btn');
  const ankiDeleteMsg = document.getElementById('anki-delete-msg');
  const ankiDeleteCancel = document.getElementById('anki-delete-cancel');
  const ankiDeleteYes = document.getElementById('anki-delete-yes');
  const ankiBatchDrawer = document.getElementById('anki-batch-drawer');
  const batchDeleteAnkiBtn = document.getElementById('batch-delete-anki-btn');
  const batchSendAnkiBtn = document.getElementById('batch-send-anki-btn');
  const vaultBatchBinBtn = document.getElementById('vault-batch-bin-btn');

  const CHEVRON_SVG =
    '<svg class="vault-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  const CLOSE_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  const TRASH_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>';
  const RESTORE_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/></svg>';

  let state = {
    theme: 'slate',
    showEdgeTab: true,
    apiKey: '',
    modelPreset: Store.DEFAULT_MODEL,
    customModel: '',
    showBibles: [],
    activeBibleId: ''
  };
  let savedItems = [];
  let deletedItems = [];
  let activeTab = 'settings';
  let vaultFilter = 'all';
  let vaultSource = '';
  let isVaultSourceOpen = false;
  let vaultQuery = '';
  let isTrashOpen = false;
  let isConfirmingClear = false;
  const expandedIds = new Set();
  let editingBibleId = null; // null = closed, '' = creating new, string = editing id
  let isBibleDeleteConfirmOpen = false;
  const styledSelectControllers = [];

  function closeAllStyledSelects(exceptCtrl = null) {
    for (const ctrl of styledSelectControllers) {
      if (ctrl !== exceptCtrl && ctrl.isOpen()) {
        ctrl.setOpen(false);
      }
    }
  }

  function enhanceStyledSelect(selectEl) {
    if (!selectEl || !selectEl.parentNode) return null;
    const ariaLabel = selectEl.getAttribute('aria-label') || '';
    const wrap = document.createElement('div');
    wrap.className = 'styled-select-wrap';

    const box = document.createElement('div');
    box.className = 'styled-select-box';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'styled-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    if (ariaLabel) trigger.setAttribute('aria-label', ariaLabel);

    const labelSpan = document.createElement('span');
    labelSpan.className = 'styled-select-label';

    const chevronWrap = document.createElement('span');
    chevronWrap.className = 'styled-select-chevron';
    chevronWrap.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

    trigger.append(labelSpan, chevronWrap);

    const list = document.createElement('div');
    list.className = 'styled-select-list';
    list.setAttribute('role', 'listbox');
    if (ariaLabel) list.setAttribute('aria-label', ariaLabel);

    let openState = false;

    const refresh = () => {
      const options = Array.from(selectEl.options || []);
      const currentValue = selectEl.value;
      const selectedOpt =
        options.find((opt) => opt.value === currentValue) || options[0] || null;
      labelSpan.textContent = selectedOpt ? selectedOpt.textContent || '' : '';
      labelSpan.classList.toggle(
        'placeholder',
        Boolean(selectedOpt && selectedOpt.value === '' && /select/i.test(selectedOpt.textContent || ''))
      );

      list.replaceChildren();
      for (const opt of options) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'styled-select-option';
        btn.setAttribute('role', 'option');
        const isSelected = opt.value === currentValue;
        btn.classList.toggle('selected', isSelected);
        btn.setAttribute('aria-selected', String(isSelected));
        btn.disabled = Boolean(opt.disabled);

        const dot = document.createElement('span');
        dot.className = 'context-item-dot';
        const text = document.createElement('span');
        text.className = 'styled-select-option-text';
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
      box.classList.toggle('open', openState);
      trigger.setAttribute('aria-expanded', String(openState));
      if (openState) {
        const trigRect = trigger.getBoundingClientRect();
        const needed = Math.min(130, (selectEl.options?.length || 1) * 30 + 12);
        const overflow = trigRect.bottom + needed - window.innerHeight;
        if (overflow > 0) {
          window.scrollBy({ top: overflow, behavior: 'smooth' });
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

    selectEl.parentNode.insertBefore(wrap, selectEl);
    selectEl.hidden = true;
    box.append(trigger, list);
    wrap.append(selectEl, box);
    refresh();
    return ctrl;
  }

  const modelSelectCtrl = enhanceStyledSelect(modelSelect);
  const bibleSelectCtrl = enhanceStyledSelect(bibleSelect);
  const ankiDeckSelectCtrl = enhanceStyledSelect(ankiDeckSelect);
  let keyStatusTimer = null;
  let ankiSettings = { ...Store.DEFAULT_ANKI_SETTINGS };
  let ankiDecks = [];
  let isCheckingAnki = false;
  let isSyncingAnki = false;
  let isSyncConfirmOpen = false;
  let isSyncConfirmAnchored = false;
  let activeSyncTriggerEl = null;
  let syncCloseTimer = null;
  let pendingSyncItemIds = null; // null = sync all unsynced, array = selected batch
  let pendingAnkiDeleteItemIds = [];
  let isAnkiDeleteAnchored = false;
  let activeAnkiDeleteTriggerEl = null;
  let suppressScrollClose = false;
  let ankiDeleteCloseTimer = null;
  let selectedBatchIds = [];
  let selectedBatchUnsyncedIds = [];
  let selectedBatchSyncedIds = [];
  let ankiBannerTimer = null;

  function setAnkiPill(text, kind = '') {
    if (!ankiStatusPill) return;
    ankiStatusPill.textContent = text;
    ankiStatusPill.className = 'anki-status-pill';
    if (kind === 'ok') ankiStatusPill.classList.add('ok');
    if (kind === 'error') ankiStatusPill.classList.add('error');
  }

  function showAnkiBanner(text, kind = '') {
    if (!ankiSyncBanner) return;
    ankiSyncBanner.textContent = text;
    ankiSyncBanner.className = 'anki-sync-banner';
    if (kind === 'ok') ankiSyncBanner.classList.add('ok');
    if (kind === 'error') ankiSyncBanner.classList.add('error');
    ankiSyncBanner.hidden = !text;
    if (ankiBannerTimer) {
      clearTimeout(ankiBannerTimer);
      ankiBannerTimer = null;
    }
    if (text && kind === 'ok') {
      ankiBannerTimer = setTimeout(() => {
        ankiBannerTimer = null;
        if (ankiSyncBanner) ankiSyncBanner.hidden = true;
      }, 4500);
    }
  }

  function createPopupAnkiBadge(item) {
    if (!item?.syncedToAnki) return null;
    const isExists = item.ankiStatus === 'exists';
    const badge = document.createElement('span');
    badge.className = isExists ? 'vault-anki-badge anki-exists' : 'vault-anki-badge';
    badge.title = isExists ? 'Already exists in your Anki deck' : 'Synced to Anki';
    const altText = isExists ? 'In Anki' : 'Synced to Anki';
    const lightImg = document.createElement('img');
    lightImg.className = 'anki-badge-img anki-badge-light';
    lightImg.src = '../assets/anki-badge-light.png';
    lightImg.alt = altText;
    const darkImg = document.createElement('img');
    darkImg.className = 'anki-badge-img anki-badge-dark';
    darkImg.src = '../assets/anki-badge-dark.png';
    darkImg.alt = altText;
    badge.appendChild(lightImg);
    badge.appendChild(darkImg);
    return badge;
  }

  async function verifyPopupAnkiSyncedSilently() {
    const res = await sendRuntimeMessage({ type: 'ANKI_VERIFY_SYNCED' });
    if (res?.ok && (res.resetCount > 0 || res.matchedCount > 0)) {
      await refreshSavedItems();
    }
  }

  function formatAnkiSyncSummary(res) {
    const parts = [];
    if (res.added > 0) parts.push(`Added ${res.added}`);
    if (res.skippedDuplicates > 0) parts.push(`${res.skippedDuplicates} already in Anki`);
    if (res.failed > 0) parts.push(`${res.failed} failed`);
    return parts.length > 0 ? parts.join(' · ') : 'Everything is already synced.';
  }

  function formatAnkiDeckPreview(settingsObj) {
    const baseDeck = Store.resolveAnkiBaseDeck(settingsObj);
    if (!baseDeck) return '';
    return settingsObj.splitSubdeckByContext ? `${baseDeck}::<Context>` : baseDeck;
  }

  function renderAnkiDeckPreview() {
    if (!ankiDeckPreview) return;
    const draft = {
      ...ankiSettings,
      subdeckName:
        ankiSubdeckInput && document.activeElement === ankiSubdeckInput
          ? Store.sanitizeAnkiDeckSegment(ankiSubdeckInput.value, '')
          : ankiSettings.subdeckName
    };
    const preview = formatAnkiDeckPreview(draft);
    ankiDeckPreview.hidden = !preview;
    ankiDeckPreview.textContent = preview ? `Syncing to: ${preview}` : '';
  }

  function renderAnkiControls() {
    if (ankiUrlInput && document.activeElement !== ankiUrlInput) {
      ankiUrlInput.value = ankiSettings.url || Store.DEFAULT_ANKI_SETTINGS.url;
    }
    if (ankiSubdeckInput && document.activeElement !== ankiSubdeckInput) {
      ankiSubdeckInput.value =
        typeof ankiSettings.subdeckName === 'string'
          ? ankiSettings.subdeckName
          : Store.DEFAULT_ANKI_SETTINGS.subdeckName;
    }
    if (ankiSplitContext) {
      ankiSplitContext.checked = Boolean(ankiSettings.splitSubdeckByContext);
    }
    if (ankiModelInput && document.activeElement !== ankiModelInput) {
      ankiModelInput.value = ankiSettings.modelName || Store.DEFAULT_ANKI_SETTINGS.modelName;
    }
    if (ankiFrontSentence) {
      ankiFrontSentence.checked = Boolean(ankiSettings.showSentenceOnFront);
    }
    if (ankiEnableTts) {
      ankiEnableTts.checked = ankiSettings.enableTts !== false;
    }
    if (ankiDeckSelect) {
      const savedDeck = ankiSettings.deckName || '';
      const deckList = ankiDecks.slice();
      if (savedDeck && !deckList.includes(savedDeck)) {
        deckList.unshift(savedDeck);
      }
      ankiDeckSelect.replaceChildren();
      ankiDeckSelect.appendChild(new Option('Select Anki deck…', ''));
      for (const name of deckList) {
        ankiDeckSelect.appendChild(new Option(name, name));
      }
      ankiDeckSelect.value = savedDeck;
      ankiDeckSelectCtrl?.refresh();
    }
    renderAnkiDeckPreview();
    renderAnkiSyncButton();
  }

  function renderAnkiSyncButton() {
    if (!ankiSyncBtn) return;
    const unsyncedCount = savedItems.filter((i) => !i.syncedToAnki).length;
    ankiSyncBtn.textContent = isSyncingAnki
      ? 'Syncing to Anki…'
      : `Sync New to Anki (${unsyncedCount})`;
    ankiSyncBtn.disabled = isSyncingAnki || unsyncedCount === 0;
  }

  function sendRuntimeMessage(payload) {
    return new Promise((resolve) => {
      try {
        if (!chrome?.runtime?.sendMessage) {
          resolve({ ok: false, error: 'Extension messaging unavailable.' });
          return;
        }
        chrome.runtime.sendMessage(payload, (response) => {
          if (chrome.runtime?.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message || 'Messaging failed.' });
            return;
          }
          resolve(response || { ok: false, error: 'Empty response from background worker.' });
        });
      } catch (err) {
        resolve({ ok: false, error: String(err?.message || err) });
      }
    });
  }

  async function handleAnkiCheck() {
    if (isCheckingAnki) return;
    isCheckingAnki = true;
    if (ankiTestBtn) ankiTestBtn.disabled = true;
    setAnkiPill('Checking…');
    setStatus(ankiStatusText, '');

    const typedUrl = (ankiUrlInput?.value || '').trim().replace(/\/+$/, '') || Store.DEFAULT_ANKI_SETTINGS.url;
    ankiSettings = await Store.saveAnkiSettings({ url: typedUrl });

    const res = await sendRuntimeMessage({ type: 'ANKI_CHECK', url: typedUrl });
    isCheckingAnki = false;
    if (ankiTestBtn) ankiTestBtn.disabled = false;

    if (!res?.ok) {
      setAnkiPill('Anki not reachable', 'error');
      setStatus(ankiStatusText, res?.error || 'Could not reach AnkiConnect.', 'error');
      return;
    }

    ankiDecks = Array.isArray(res.decks) ? res.decks : [];
    setAnkiPill(`Connected · v${res.version}`, 'ok');
    renderAnkiControls();

    const modelName = ankiSettings.modelName || 'WatchBuddy';
    const hasModel = Array.isArray(res.models) && res.models.includes(modelName);
    setStatus(
      ankiStatusText,
      ankiDecks.length === 0
        ? 'Connected, no decks found in Anki.'
        : hasModel
          ? `${ankiDecks.length} deck(s) loaded · "${modelName}" note type ready.`
          : `${ankiDecks.length} deck(s) loaded · "${modelName}" will be created on first sync.`,
      'ok'
    );
  }

  function updatePopupBatchBar(filteredItems = []) {
    if (!ankiBatchDrawer || !batchDeleteAnkiBtn || !batchSendAnkiBtn) return;
    const isSavedActive = activeTab === 'saved';
    const selected = isSavedActive ? filteredItems.filter((item) => expandedIds.has(item.id)) : [];
    selectedBatchIds = selected.map((i) => i.id);
    selectedBatchSyncedIds = selected.filter((i) => i.syncedToAnki).map((i) => i.id);
    selectedBatchUnsyncedIds = selected.filter((i) => !i.syncedToAnki).map((i) => i.id);

    if (vaultBatchBinBtn) {
      const showBinBtn = isSavedActive && selected.length >= 2;
      vaultBatchBinBtn.hidden = !showBinBtn;
      if (showBinBtn) {
        vaultBatchBinBtn.title = `Send ${selected.length} selected to Recycle Bin`;
        vaultBatchBinBtn.setAttribute('aria-label', vaultBatchBinBtn.title);
      }
    }

    const showBar =
      isSavedActive &&
      selected.length >= 2 &&
      (selectedBatchSyncedIds.length > 0 || selectedBatchUnsyncedIds.length > 0);

    if (
      !showBar &&
      isAnkiDeleteAnchored &&
      pendingAnkiDeleteItemIds.length > 0 &&
      activeAnkiDeleteTriggerEl === batchDeleteAnkiBtn
    ) {
      setAnkiDeleteOpen(null);
    }
    if (
      !showBar &&
      isSyncConfirmAnchored &&
      isSyncConfirmOpen &&
      activeSyncTriggerEl === batchSendAnkiBtn
    ) {
      setSyncConfirmOpen(false);
    }

    batchDeleteAnkiBtn.hidden = selectedBatchSyncedIds.length === 0;
    batchDeleteAnkiBtn.disabled = isSyncingAnki;
    batchDeleteAnkiBtn.title = `Delete ${selectedBatchSyncedIds.length} from Anki`;
    batchDeleteAnkiBtn.setAttribute('aria-label', batchDeleteAnkiBtn.title);

    batchSendAnkiBtn.hidden = selectedBatchUnsyncedIds.length === 0;
    batchSendAnkiBtn.disabled = isSyncingAnki;
    batchSendAnkiBtn.title = `Send ${selectedBatchUnsyncedIds.length} to Anki`;
    batchSendAnkiBtn.setAttribute('aria-label', batchSendAnkiBtn.title);

    ankiBatchDrawer.classList.toggle('batch-open', showBar);
    ankiBatchDrawer.setAttribute('aria-hidden', String(!showBar));
    if (vaultList) {
      vaultList.classList.toggle('has-batch-drawer', showBar);
    }
  }

  async function handleAnkiSync(itemId = '', forceAdd = false, itemIds = null) {
    if (isSyncingAnki) return;
    const batchIds = Array.isArray(itemIds) && itemIds.length > 0 ? itemIds.slice() : null;
    isSyncingAnki = true;
    renderAnkiSyncButton();
    if (itemId || batchIds) {
      renderVault();
    }
    showAnkiBanner('Syncing with Anki…', '');

    const res = await sendRuntimeMessage({
      type: 'ANKI_SYNC_ITEMS',
      ...(itemId ? { itemId } : {}),
      ...(batchIds ? { itemIds: batchIds } : {}),
      ...(forceAdd ? { forceAdd: true } : {})
    });

    isSyncingAnki = false;
    if (!res?.ok) {
      showAnkiBanner(res?.error || 'Anki sync failed.', 'error');
      renderAnkiSyncButton();
      renderVault();
      return;
    }

    const summary = formatAnkiSyncSummary(res);
    if (res.failed > 0) {
      const detail = Array.isArray(res.errors) && res.errors[0] ? ` (${res.errors[0]})` : '';
      showAnkiBanner(`${summary}${detail}`, 'error');
    } else {
      showAnkiBanner(summary, 'ok');
    }
    await refreshSavedItems();
  }

  async function handleAnkiDelete(itemIdOrIds) {
    const ids = Array.isArray(itemIdOrIds)
      ? itemIdOrIds.map((id) => String(id || '').trim()).filter(Boolean)
      : itemIdOrIds
        ? [String(itemIdOrIds).trim()]
        : [];
    if (isSyncingAnki || ids.length === 0) return;
    isSyncingAnki = true;
    renderAnkiSyncButton();
    renderVault();
    showAnkiBanner('Deleting from Anki…', '');

    const res = await sendRuntimeMessage(
      ids.length === 1
        ? { type: 'ANKI_DELETE_NOTE', itemId: ids[0] }
        : { type: 'ANKI_DELETE_NOTE', itemIds: ids }
    );

    isSyncingAnki = false;
    if (!res?.ok) {
      showAnkiBanner(res?.error || 'Could not delete from Anki.', 'error');
      renderAnkiSyncButton();
      renderVault();
      return;
    }

    await refreshSavedItems();
    const deletedCount = Number.isFinite(res.deletedCount)
      ? res.deletedCount
      : res.deletedNoteId !== null
        ? 1
        : 0;
    const msg =
      deletedCount > 1
        ? `Deleted ${deletedCount} notes from Anki.`
        : deletedCount === 1
          ? 'Deleted from Anki.'
          : 'Removed Anki link (note already gone).';
    showAnkiBanner(msg, 'ok');
  }

  function setStatus(el, text, kind = '') {
    el.textContent = text;
    el.className = 'status-text';
    if (kind === 'ok') el.classList.add('status-ok');
    if (kind === 'error') el.classList.add('status-error');
  }

  function renderTheme() {
    const active = state.theme === 'paper' ? 'paper' : 'slate';
    body.dataset.theme = active;
    for (const btn of themeButtons) {
      const isActive = btn.dataset.setTheme === active;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    }
    if (showEdgeTabToggle) {
      showEdgeTabToggle.checked = state.showEdgeTab !== false;
    }
  }

  function renderModelControls() {
    const isCustom = state.modelPreset === Store.CUSTOM_MODEL_SENTINEL;
    modelSelect.value = isCustom ? Store.CUSTOM_MODEL_SENTINEL : state.modelPreset;
    modelSelectCtrl?.refresh();
    customModelRow.hidden = !isCustom;
    if (document.activeElement !== customModelInput) {
      customModelInput.value = state.customModel;
    }
  }

  function setBibleDeleteConfirmOpen(open) {
    isBibleDeleteConfirmOpen = Boolean(open);
    if (bibleDeleteWrap) {
      bibleDeleteWrap.classList.toggle('delete-confirm-open', isBibleDeleteConfirmOpen);
    }
    if (bibleDeleteBtn) {
      bibleDeleteBtn.setAttribute('aria-expanded', String(isBibleDeleteConfirmOpen));
    }
    if (bibleDeleteConfirm) {
      bibleDeleteConfirm.setAttribute('aria-hidden', String(!isBibleDeleteConfirmOpen));
    }
  }

  function renderBibleControls() {
    bibleSelect.replaceChildren();
    const generalOpt = document.createElement('option');
    generalOpt.value = '';
    generalOpt.textContent = 'General Russian';
    bibleSelect.appendChild(generalOpt);

    for (const bible of state.showBibles) {
      const opt = document.createElement('option');
      opt.value = bible.id;
      opt.textContent = bible.name;
      bibleSelect.appendChild(opt);
    }

    bibleSelect.value = state.activeBibleId || '';
    bibleSelectCtrl?.refresh();
    const hasActive = Boolean(state.activeBibleId);
    bibleEditBtn.disabled = !hasActive;
    bibleDeleteBtn.disabled = !hasActive;
    if (!hasActive) {
      setBibleDeleteConfirmOpen(false);
    }

    const active = state.showBibles.find((b) => b.id === state.activeBibleId);
    if (active) {
      const label = active.currentEpisode
        ? `Active: ${active.name} · ${active.currentEpisode}`
        : `Active: ${active.name}`;
      setStatus(bibleStatus, label);
    } else {
      setStatus(bibleStatus, 'Using General Russian mode.');
    }
  }

  function closeEditor() {
    editingBibleId = null;
    bibleEditor.hidden = true;
    if (bibleUndoWrapBtn) bibleUndoWrapBtn.hidden = true;
  }

  function openEditor(bible) {
    if (bible) {
      editingBibleId = bible.id;
      bibleNameInput.value = bible.name;
      if (bibleEpisodeInput) bibleEpisodeInput.value = bible.currentEpisode || '';
      bibleContentInput.value = bible.content;
      if (bibleUndoWrapBtn) bibleUndoWrapBtn.hidden = !bible.previousContent;
    } else {
      editingBibleId = '';
      bibleNameInput.value = '';
      if (bibleEpisodeInput) bibleEpisodeInput.value = '';
      bibleContentInput.value = STARTER_BIBLE_TEMPLATE;
      if (bibleUndoWrapBtn) bibleUndoWrapBtn.hidden = true;
    }
    bibleEditor.hidden = false;
    bibleNameInput.focus();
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

  function renderRichText(text) {
    const container = document.createElement('div');
    container.className = 'vault-rich';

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

  function renderTabs() {
    for (const btn of tabButtons) {
      const isActive = btn.dataset.tab === activeTab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    }
    if (tabSettings) tabSettings.hidden = activeTab !== 'settings';
    if (tabSaved) tabSaved.hidden = activeTab !== 'saved';
    if (savedTabCount) savedTabCount.textContent = String(savedItems.length);
  }

  function renderVault() {
    if (savedTabCount) savedTabCount.textContent = String(savedItems.length);

    for (const btn of vaultFilterBtns) {
      const isActive = btn.dataset.vaultFilter === vaultFilter;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    }

    if (!vaultList) return;
    vaultList.replaceChildren();

    const sources = Store.getSavedItemSources ? Store.getSavedItemSources(savedItems) : [];
    if (vaultSource && !sources.some((s) => s.name === vaultSource)) {
      vaultSource = '';
    }
    if (vaultSourceWrap && vaultSourceBox && vaultSourceList) {
      if (sources.length === 0) {
        vaultSourceWrap.hidden = true;
        setVaultSourceOpen(false);
      } else {
        vaultSourceWrap.hidden = false;
        const activeSourceObj = sources.find((s) => s.name === vaultSource) || null;
        vaultSourceBox.classList.toggle('has-filter', Boolean(activeSourceObj));
        if (vaultSourceLabel) {
          vaultSourceLabel.textContent = activeSourceObj ? activeSourceObj.name : 'All contexts';
        }
        if (vaultSourceCount) {
          vaultSourceCount.textContent = String(
            activeSourceObj ? activeSourceObj.count : savedItems.length
          );
        }

        vaultSourceList.replaceChildren();
        const options = [{ name: '', label: 'All contexts', count: savedItems.length }].concat(
          sources.map((s) => ({ name: s.name, label: s.name, count: s.count }))
        );
        for (const opt of options) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'vault-source-option';
          btn.setAttribute('role', 'option');
          const isSelected = opt.name === vaultSource;
          btn.classList.toggle('selected', isSelected);
          btn.setAttribute('aria-selected', String(isSelected));

          const dot = document.createElement('span');
          dot.className = 'context-item-dot';
          const name = document.createElement('span');
          name.className = 'vault-source-option-name';
          name.textContent = opt.label;
          const count = document.createElement('span');
          count.className = 'vault-source-option-count';
          count.textContent = String(opt.count);

          btn.append(dot, name, count);
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            vaultSource = opt.name;
            setVaultSourceOpen(false);
            renderVault();
          });
          vaultSourceList.appendChild(btn);
        }
      }
    }

    const filtered = Store.filterSavedItems(savedItems, {
      filterType: vaultFilter,
      source: vaultSource,
      query: vaultQuery
    });

    if (filtered.length === 0) {
      updatePopupBatchBar([]);
      const empty = document.createElement('div');
      empty.className = 'vault-empty';
      empty.textContent =
        savedItems.length === 0
          ? 'No bookmarks yet. Bookmark items while watching any video.'
          : 'No bookmarks match your current filter.';
      vaultList.appendChild(empty);
      return;
    }

    updatePopupBatchBar(filtered);

    for (const item of filtered) {
      const isExpanded = expandedIds.has(item.id);
      const card = document.createElement('article');
      card.className = isExpanded ? 'vault-card expanded' : 'vault-card';

      const summary = document.createElement('button');
      summary.type = 'button';
      summary.className = 'vault-card-summary';
      summary.setAttribute('aria-expanded', String(isExpanded));
      summary.addEventListener('click', () => {
        if (expandedIds.has(item.id)) {
          expandedIds.delete(item.id);
        } else {
          expandedIds.add(item.id);
        }
        renderVault();
      });

      const topRow = document.createElement('div');
      topRow.className = 'vault-card-top';

      const termWrap = document.createElement('div');
      termWrap.className = 'vault-term-wrap';

      const term = document.createElement('span');
      term.className = 'vault-term';
      term.lang = 'ru';
      term.textContent = item.baseForm || item.target;
      termWrap.appendChild(term);

      const posPill = document.createElement('span');
      posPill.className = 'vault-pos';
      posPill.textContent = item.pos || item.type;
      termWrap.appendChild(posPill);

      if (item.aiNote) {
        const aiBadge = document.createElement('span');
        aiBadge.className = 'vault-ai-badge';
        aiBadge.textContent = 'AI';
        termWrap.appendChild(aiBadge);
      }

      if (item.syncedToAnki) {
        const ankiBadge = createPopupAnkiBadge(item);
        if (ankiBadge) termWrap.appendChild(ankiBadge);
      }

      const chevronWrap = document.createElement('span');
      chevronWrap.innerHTML = CHEVRON_SVG;

      topRow.append(termWrap, chevronWrap.firstElementChild);
      summary.appendChild(topRow);

      const previewText =
        (item.definition ? item.definition.split('\n')[0] : '') ||
        (item.aiNote ? extractPlainPreview(item.aiNote) : '') ||
        item.sentenceTranslation ||
        '';
      if (previewText) {
        const preview = document.createElement('p');
        preview.className = 'vault-preview';
        preview.textContent = previewText;
        summary.appendChild(preview);
      }

      const metaRow = document.createElement('div');
      metaRow.className = 'vault-meta';
      const sourceTag = document.createElement('span');
      sourceTag.className = 'vault-source';
      sourceTag.textContent = item.source || 'General Russian';
      metaRow.appendChild(sourceTag);
      if (item.timestamp) {
        const tsTag = document.createElement('span');
        tsTag.className = 'vault-time';
        tsTag.textContent = item.timestamp;
        metaRow.appendChild(tsTag);
      }
      summary.appendChild(metaRow);

      const details = document.createElement('div');
      details.className = 'vault-details';
      details.hidden = !isExpanded;

      if (item.formNote) {
        const formEl = document.createElement('div');
        formEl.className = 'vault-form-note';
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
        defBlock.className = 'vault-detail-block';
        const defLabel = document.createElement('div');
        defLabel.className = 'vault-detail-label';
        defLabel.textContent = 'Definition';
        const defText = document.createElement('div');
        defText.className = 'vault-def-text';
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
        ctxBlock.className = 'vault-detail-block';
        const ctxLabel = document.createElement('div');
        ctxLabel.className = 'vault-detail-label';
        ctxLabel.textContent = 'Original line';
        ctxBlock.appendChild(ctxLabel);
        if (item.sentence) {
          const ru = document.createElement('p');
          ru.className = 'vault-sentence';
          ru.lang = 'ru';
          ru.textContent = item.sentence;
          ctxBlock.appendChild(ru);
        }
        if (item.sentenceTranslation) {
          const en = document.createElement('p');
          en.className = 'vault-translation';
          en.textContent = item.sentenceTranslation;
          ctxBlock.appendChild(en);
        }
        details.appendChild(ctxBlock);
      }

      if (item.aiNote) {
        const aiBlock = document.createElement('div');
        aiBlock.className = 'vault-detail-block';
        const aiLabel = document.createElement('div');
        aiLabel.className = 'vault-detail-label';
        aiLabel.textContent = 'Watch Buddy note';
        aiBlock.append(aiLabel, renderRichText(item.aiNote));
        details.appendChild(aiBlock);
      }

      const footer = document.createElement('div');
      footer.className = 'vault-detail-footer';
      const dateEl = document.createElement('span');
      dateEl.className = 'vault-date';
      dateEl.textContent = formatSavedDate(item.savedAt);

      const footerActions = document.createElement('div');
      footerActions.className = 'vault-detail-actions';

      if (!item.syncedToAnki) {
        const sendAnkiBtn = document.createElement('button');
        sendAnkiBtn.type = 'button';
        sendAnkiBtn.className = 'vault-send-anki-btn';
        sendAnkiBtn.textContent = isSyncingAnki ? 'Sending…' : 'Send to Anki';
        sendAnkiBtn.disabled = isSyncingAnki;
        sendAnkiBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await handleAnkiSync(item.id, false);
        });
        footerActions.appendChild(sendAnkiBtn);
      } else if (item.ankiStatus === 'exists') {
        const addAnywayBtn = document.createElement('button');
        addAnywayBtn.type = 'button';
        addAnywayBtn.className = 'vault-send-anki-btn anki-force-btn';
        addAnywayBtn.textContent = isSyncingAnki ? 'Adding…' : 'Add anyway';
        addAnywayBtn.title = 'Create a separate WatchBuddy note even though a match exists in Anki';
        addAnywayBtn.disabled = isSyncingAnki;
        addAnywayBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await handleAnkiSync(item.id, true);
        });
        footerActions.appendChild(addAnywayBtn);
      }

      if (item.syncedToAnki) {
        const deleteAnkiBtn = document.createElement('button');
        deleteAnkiBtn.type = 'button';
        deleteAnkiBtn.className = 'vault-delete-anki-btn';
        deleteAnkiBtn.textContent = 'Delete from Anki';
        deleteAnkiBtn.title = 'Delete this note and its cards from Anki';
        deleteAnkiBtn.disabled = isSyncingAnki;
        deleteAnkiBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (
            pendingAnkiDeleteItemIds.length > 0 &&
            isAnkiDeleteAnchored &&
            activeAnkiDeleteTriggerEl === deleteAnkiBtn
          ) {
            setAnkiDeleteOpen(null);
            return;
          }
          setAnkiDeleteOpen(item, { anchored: true, triggerEl: deleteAnkiBtn });
        });
        footerActions.appendChild(deleteAnkiBtn);
      }

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'vault-delete-btn';
      deleteBtn.title = 'Move to Recycle Bin';
      deleteBtn.setAttribute('aria-label', 'Move to Recycle Bin');
      deleteBtn.innerHTML = TRASH_SVG;
      deleteBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        expandedIds.delete(item.id);
        await Store.removeSavedItem(item.id);
        await refreshSavedItems();
      });

      footerActions.appendChild(deleteBtn);
      footer.append(dateEl, footerActions);
      details.appendChild(footer);

      card.append(summary, details);
      vaultList.appendChild(card);
    }
  }

  function setVaultSourceOpen(open) {
    isVaultSourceOpen = Boolean(open);
    if (!vaultSourceBox || !vaultSourceTrigger) return;
    vaultSourceBox.classList.toggle('open', isVaultSourceOpen);
    vaultSourceTrigger.setAttribute('aria-expanded', String(isVaultSourceOpen));
  }

  function clearAnkiDeleteTriggerState() {
    if (activeAnkiDeleteTriggerEl) {
      activeAnkiDeleteTriggerEl.classList.remove('anki-delete-active');
      activeAnkiDeleteTriggerEl = null;
    }
    batchDeleteAnkiBtn?.classList.remove('anki-delete-active');
    if (ankiDeleteSeam) {
      ankiDeleteSeam.hidden = true;
    }
  }

  function setAnkiDeleteOpen(itemOrItems = null, { anchored = false, triggerEl = null } = {}) {
    const items = Array.isArray(itemOrItems)
      ? itemOrItems.filter((entry) => entry && entry.id)
      : itemOrItems && itemOrItems.id
        ? [itemOrItems]
        : [];
    pendingAnkiDeleteItemIds = items.map((entry) => entry.id);
    const isOpenNow = pendingAnkiDeleteItemIds.length > 0;
    if (!ankiDeleteModal || !ankiDeleteBackdrop) return;

    if (ankiDeleteCloseTimer) {
      clearTimeout(ankiDeleteCloseTimer);
      ankiDeleteCloseTimer = null;
    }

    if (isOpenNow) {
      clearAnkiDeleteTriggerState();
      setVaultSourceOpen(false);
      setTrashOpen(false);
      setSyncConfirmOpen(false);
      if (ankiDeleteMsg) {
        if (items.length === 1) {
          const label = items[0].baseForm || items[0].target || 'this note';
          ankiDeleteMsg.textContent = `Permanently delete “${label}” from Anki?`;
        } else {
          ankiDeleteMsg.textContent = `Permanently delete ${items.length} selected notes from Anki?`;
        }
      }
      if (ankiDeleteYes) {
        ankiDeleteYes.disabled = isSyncingAnki;
      }

      isAnkiDeleteAnchored = Boolean(anchored);
      if (!isAnkiDeleteAnchored) {
        body.classList.add('trash-open');
      } else {
        body.classList.toggle(
          'trash-open',
          isTrashOpen || (isSyncConfirmOpen && !isSyncConfirmAnchored)
        );
      }
      ankiDeleteBackdrop.hidden = false;
      ankiDeleteModal.hidden = false;

      if (isAnkiDeleteAnchored) {
        const isBatchTrigger = !triggerEl || triggerEl === batchDeleteAnkiBtn;
        activeAnkiDeleteTriggerEl = isBatchTrigger ? batchDeleteAnkiBtn : triggerEl;
        ankiDeleteModal.classList.add('anchored');
        ankiDeleteModal.classList.remove('anchored-open');
        ankiDeleteModal.style.maxHeight = '0px';

        const targetHeight = (ankiDeleteInner?.scrollHeight || 190) + 4;

        let triggerRect = activeAnkiDeleteTriggerEl.getBoundingClientRect();
        if (!isBatchTrigger && triggerRect.top < targetHeight + 16) {
          suppressScrollClose = true;
          window.scrollBy(0, -(targetHeight + 16 - triggerRect.top));
          setTimeout(() => {
            suppressScrollClose = false;
          }, 100);
          triggerRect = activeAnkiDeleteTriggerEl.getBoundingClientRect();
        }
        const bottomPx = Math.round(window.innerHeight - triggerRect.top);
        ankiDeleteModal.style.bottom = `${bottomPx}px`;
        activeAnkiDeleteTriggerEl.classList.add('anki-delete-active');
        if (ankiDeleteSeam) {
          ankiDeleteSeam.style.bottom = `${bottomPx}px`;
          ankiDeleteSeam.style.left = `${Math.round(triggerRect.left + 2)}px`;
          ankiDeleteSeam.style.width = `${Math.max(0, Math.round(triggerRect.width - 4))}px`;
          ankiDeleteSeam.hidden = false;
        }

        void ankiDeleteModal.offsetHeight;
        ankiDeleteModal.style.maxHeight = `${targetHeight}px`;
        ankiDeleteModal.classList.add('anchored-open');
      } else {
        ankiDeleteModal.style.bottom = '';
        ankiDeleteModal.style.maxHeight = '';
        ankiDeleteModal.classList.remove('anchored', 'anchored-open');
      }
      return;
    }

    body.classList.toggle(
      'trash-open',
      isTrashOpen || (isSyncConfirmOpen && !isSyncConfirmAnchored)
    );
    ankiDeleteBackdrop.hidden = true;
    if (isAnkiDeleteAnchored) {
      ankiDeleteModal.style.maxHeight = '0px';
      ankiDeleteModal.classList.remove('anchored-open');
      ankiDeleteCloseTimer = setTimeout(() => {
        ankiDeleteCloseTimer = null;
        isAnkiDeleteAnchored = false;
        ankiDeleteModal.classList.remove('anchored');
        ankiDeleteModal.hidden = true;
        ankiDeleteModal.style.bottom = '';
        ankiDeleteModal.style.maxHeight = '';
        clearAnkiDeleteTriggerState();
      }, 300);
    } else {
      ankiDeleteModal.classList.remove('anchored', 'anchored-open');
      ankiDeleteModal.style.bottom = '';
      ankiDeleteModal.style.maxHeight = '';
      ankiDeleteModal.hidden = true;
      clearAnkiDeleteTriggerState();
    }
  }

  function clearSyncTriggerState() {
    if (activeSyncTriggerEl) {
      activeSyncTriggerEl.classList.remove('anki-send-active');
      activeSyncTriggerEl = null;
    }
    batchSendAnkiBtn?.classList.remove('anki-send-active');
    syncBackdrop?.classList.remove('sync-backdrop-transparent');
    if (syncSeam) {
      syncSeam.hidden = true;
    }
  }

  async function setSyncConfirmOpen(open, itemIds = null, { anchored = false, triggerEl = null } = {}) {
    isSyncConfirmOpen = Boolean(open);
    pendingSyncItemIds =
      isSyncConfirmOpen && Array.isArray(itemIds) && itemIds.length > 0
        ? itemIds.slice()
        : null;
    if (!syncModal || !syncBackdrop) return;

    if (syncCloseTimer) {
      clearTimeout(syncCloseTimer);
      syncCloseTimer = null;
    }

    if (isSyncConfirmOpen) {
      clearSyncTriggerState();
      setVaultSourceOpen(false);
      setTrashOpen(false);
      setAnkiDeleteOpen(null);
      ankiSettings = await Store.getAnkiSettings();
      if (!isSyncConfirmOpen) return;

      const idSet = pendingSyncItemIds ? new Set(pendingSyncItemIds) : null;
      const unsynced = idSet
        ? savedItems.filter((i) => idSet.has(i.id) && !i.syncedToAnki)
        : savedItems.filter((i) => !i.syncedToAnki);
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
      const deckName = String(ankiSettings?.deckName || '').trim();

      if (syncConfirmMsg) {
        syncConfirmMsg.textContent =
          total > 0 ? `Sync ${total} ${noun} to Anki?` : 'All bookmarks are already synced.';
      }
      if (syncConfirmMeta) {
        syncConfirmMeta.className = 'sync-meta';
        if (!deckName) {
          syncConfirmMeta.textContent =
            'No target deck selected yet. Pick a deck in Settings -> AnkiConnect first.';
          syncConfirmMeta.classList.add('warn');
        } else {
          const breakdown = [];
          if (wordCount > 0) breakdown.push(`${wordCount} ${wordCount === 1 ? 'word' : 'words'}`);
          if (phraseCount > 0) {
            breakdown.push(`${phraseCount} ${phraseCount === 1 ? 'phrase' : 'phrases'}`);
          }
          const previewPath = formatAnkiDeckPreview(ankiSettings) || deckName;
          breakdown.push(`Deck: ${previewPath}`);
          syncConfirmMeta.textContent = breakdown.join(' · ');
        }
      }
      if (syncConfirmYes) {
        syncConfirmYes.disabled = !deckName || total === 0 || isSyncingAnki;
      }

      isSyncConfirmAnchored = Boolean(anchored);
      if (!isSyncConfirmAnchored) {
        body.classList.add('trash-open');
      } else {
        body.classList.toggle(
          'trash-open',
          isTrashOpen || (pendingAnkiDeleteItemIds.length > 0 && !isAnkiDeleteAnchored)
        );
      }
      syncBackdrop.hidden = false;
      syncModal.hidden = false;

      if (isSyncConfirmAnchored) {
        activeSyncTriggerEl = triggerEl || batchSendAnkiBtn;
        syncBackdrop.classList.add('sync-backdrop-transparent');
        syncModal.classList.add('sync-anchored');
        syncModal.classList.remove('anchored-open');
        syncModal.style.maxHeight = '0px';

        const targetHeight = (syncInner?.scrollHeight || 170) + 4;
        if (activeSyncTriggerEl) {
          const triggerRect = activeSyncTriggerEl.getBoundingClientRect();
          const bottomPx = Math.round(window.innerHeight - triggerRect.top);
          syncModal.style.bottom = `${bottomPx}px`;
          activeSyncTriggerEl.classList.add('anki-send-active');
          if (syncSeam) {
            syncSeam.style.bottom = `${bottomPx}px`;
            syncSeam.style.left = `${Math.round(triggerRect.left + 2)}px`;
            syncSeam.style.width = `${Math.max(0, Math.round(triggerRect.width - 4))}px`;
            syncSeam.hidden = false;
          }
        }

        void syncModal.offsetHeight;
        syncModal.style.maxHeight = `${targetHeight}px`;
        syncModal.classList.add('anchored-open');
      } else {
        syncBackdrop.classList.remove('sync-backdrop-transparent');
        syncModal.style.bottom = '';
        syncModal.style.maxHeight = '';
        syncModal.classList.remove('sync-anchored', 'anchored-open');
      }
      return;
    }

    body.classList.toggle(
      'trash-open',
      isTrashOpen || (pendingAnkiDeleteItemIds.length > 0 && !isAnkiDeleteAnchored)
    );
    syncBackdrop.hidden = true;
    syncBackdrop.classList.remove('sync-backdrop-transparent');
    if (isSyncConfirmAnchored) {
      syncModal.style.maxHeight = '0px';
      syncModal.classList.remove('anchored-open');
      syncCloseTimer = setTimeout(() => {
        syncCloseTimer = null;
        isSyncConfirmAnchored = false;
        syncModal.classList.remove('sync-anchored');
        syncModal.hidden = true;
        syncModal.style.bottom = '';
        syncModal.style.maxHeight = '';
        clearSyncTriggerState();
      }, 300);
    } else {
      syncModal.classList.remove('sync-anchored', 'anchored-open');
      syncModal.style.bottom = '';
      syncModal.style.maxHeight = '';
      syncModal.hidden = true;
      clearSyncTriggerState();
    }
  }

  function setTrashOpen(open) {
    isTrashOpen = Boolean(open);
    isConfirmingClear = false;
    if (isTrashOpen) {
      setVaultSourceOpen(false);
      setSyncConfirmOpen(false);
      setAnkiDeleteOpen(null);
    }
    body.classList.toggle('trash-open', isTrashOpen || isSyncConfirmOpen || pendingAnkiDeleteItemIds.length > 0);
    if (trashBackdrop) trashBackdrop.hidden = !isTrashOpen;
    if (trashModal) trashModal.hidden = !isTrashOpen;
    if (isTrashOpen) {
      renderTrash();
    }
  }

  function renderTrash() {
    const count = deletedItems.length;
    if (vaultTrashCount) {
      vaultTrashCount.textContent = String(count);
      vaultTrashCount.hidden = count === 0;
    }
    if (vaultTrashBtn) {
      vaultTrashBtn.title = count > 0 ? `Recycle Bin (${count})` : 'Recycle Bin';
      vaultTrashBtn.setAttribute('aria-label', vaultTrashBtn.title);
    }
    if (trashModalCount) {
      trashModalCount.textContent = String(count);
    }
    if (!trashList) return;
    trashList.replaceChildren();

    if (count === 0) {
      const empty = document.createElement('div');
      empty.className = 'vault-empty';
      empty.textContent = 'Recycle bin is empty.';
      trashList.appendChild(empty);
      if (trashFooter) trashFooter.hidden = true;
      isConfirmingClear = false;
      return;
    }

    for (const item of deletedItems) {
      const row = document.createElement('article');
      row.className = 'trash-item';

      const info = document.createElement('div');
      info.className = 'trash-item-info';

      const termWrap = document.createElement('div');
      termWrap.className = 'vault-term-wrap';

      const term = document.createElement('span');
      term.className = 'vault-term';
      term.lang = 'ru';
      term.textContent = item.baseForm || item.target;
      termWrap.appendChild(term);

      const posPill = document.createElement('span');
      posPill.className = 'vault-pos';
      posPill.textContent = item.pos || item.type;
      termWrap.appendChild(posPill);

      if (item.aiNote) {
        const aiBadge = document.createElement('span');
        aiBadge.className = 'vault-ai-badge';
        aiBadge.textContent = 'AI';
        termWrap.appendChild(aiBadge);
      }

      if (item.syncedToAnki) {
        const ankiBadge = createPopupAnkiBadge(item);
        if (ankiBadge) termWrap.appendChild(ankiBadge);
      }

      info.appendChild(termWrap);

      const previewText =
        (item.definition ? item.definition.split('\n')[0] : '') ||
        (item.aiNote ? extractPlainPreview(item.aiNote) : '') ||
        item.sentenceTranslation ||
        '';
      if (previewText) {
        const preview = document.createElement('p');
        preview.className = 'vault-preview';
        preview.textContent = previewText;
        info.appendChild(preview);
      }

      const meta = document.createElement('div');
      meta.className = 'vault-meta';
      const sourceTag = document.createElement('span');
      sourceTag.className = 'vault-source';
      sourceTag.textContent = item.source || 'General Russian';
      meta.appendChild(sourceTag);
      const deletedLabel = formatSavedDate(item.deletedAt);
      if (deletedLabel) {
        const dateTag = document.createElement('span');
        dateTag.className = 'vault-time';
        dateTag.textContent = `Deleted ${deletedLabel}`;
        meta.appendChild(dateTag);
      }
      info.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'trash-item-actions';

      const restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.className = 'trash-restore-btn';
      restoreBtn.title = 'Restore to Bookmarks';
      restoreBtn.setAttribute('aria-label', 'Restore to Bookmarks');
      restoreBtn.innerHTML = RESTORE_SVG;
      restoreBtn.addEventListener('click', async () => {
        await Store.restoreDeletedItem(item.id);
        await refreshSavedItems();
      });

      const permBtn = document.createElement('button');
      permBtn.type = 'button';
      permBtn.className = 'trash-perm-btn';
      permBtn.title = 'Delete permanently';
      permBtn.setAttribute('aria-label', 'Delete permanently');
      permBtn.innerHTML = CLOSE_SVG;
      permBtn.addEventListener('click', async () => {
        await Store.permanentlyDeleteItem(item.id);
        await refreshSavedItems();
      });

      actions.append(restoreBtn, permBtn);
      row.append(info, actions);
      trashList.appendChild(row);
    }

    if (trashFooter) trashFooter.hidden = false;
    if (trashClearBtn) trashClearBtn.hidden = isConfirmingClear;
    if (trashConfirm) trashConfirm.hidden = !isConfirmingClear;
    if (trashConfirmMsg && isConfirmingClear) {
      const noun = count === 1 ? 'deleted item' : 'deleted items';
      trashConfirmMsg.textContent = `Permanently clear ${count} ${noun}? This cannot be undone.`;
    }
  }

  async function refreshSavedItems() {
    try {
      const [saved, deleted] = await Promise.all([
        Store.getSavedItems(),
        Store.getDeletedItems()
      ]);
      savedItems = saved;
      deletedItems = deleted;
    } catch {
      savedItems = [];
      deletedItems = [];
    }
    renderTabs();
    renderAnkiSyncButton();
    renderVault();
    renderTrash();
  }

  async function refreshFromStorage() {
    const [nextState, nextAnki] = await Promise.all([
      Store.getSettings(),
      Store.getAnkiSettings()
    ]);
    state = nextState;
    ankiSettings = nextAnki;
    renderTheme();
    if (document.activeElement !== keyInput) {
      keyInput.value = state.apiKey;
    }
    if (!keyStatusTimer) {
      setStatus(keyStatus, state.apiKey ? '' : 'Not configured yet.', '');
    }
    renderModelControls();
    renderBibleControls();
    renderAnkiControls();
    await refreshSavedItems();
  }

  // Event listeners
  for (const btn of tabButtons) {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab === 'saved' ? 'saved' : 'settings';
      renderTabs();
      if (activeTab === 'saved') {
        closeAllStyledSelects();
        setBibleDeleteConfirmOpen(false);
        renderVault();
        verifyPopupAnkiSyncedSilently();
      } else {
        updatePopupBatchBar([]);
      }
    });
  }

  for (const btn of vaultFilterBtns) {
    btn.addEventListener('click', () => {
      vaultFilter = btn.dataset.vaultFilter || 'all';
      renderVault();
    });
  }

  if (vaultSearch) {
    vaultSearch.addEventListener('input', () => {
      vaultQuery = vaultSearch.value;
      renderVault();
    });
  }

  if (vaultSourceTrigger) {
    vaultSourceTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      setVaultSourceOpen(!isVaultSourceOpen);
    });
  }
  document.addEventListener('click', (e) => {
    if (styledSelectControllers.some((c) => c.isOpen())) {
      if (!(e.target instanceof Element && e.target.closest('.styled-select-wrap'))) {
        closeAllStyledSelects();
      }
    }
    if (isVaultSourceOpen) {
      if (!(vaultSourceWrap && e.target instanceof Element && vaultSourceWrap.contains(e.target))) {
        setVaultSourceOpen(false);
      }
    }
    if (isBibleDeleteConfirmOpen) {
      if (!(bibleDeleteWrap && e.target instanceof Element && bibleDeleteWrap.contains(e.target))) {
        setBibleDeleteConfirmOpen(false);
      }
    }
    if (e.target instanceof Element) {
      if (
        pendingAnkiDeleteItemIds.length > 0 &&
        isAnkiDeleteAnchored &&
        !e.target.closest('#anki-delete-modal, .vault-delete-anki-btn, #batch-delete-anki-btn')
      ) {
        setAnkiDeleteOpen(null);
      }
      if (
        isSyncConfirmOpen &&
        isSyncConfirmAnchored &&
        !e.target.closest('#sync-modal, #batch-send-anki-btn')
      ) {
        setSyncConfirmOpen(false);
      }
    }
  });

  if (vaultTrashBtn) {
    vaultTrashBtn.addEventListener('click', () => setTrashOpen(true));
  }
  if (trashCloseBtn) {
    trashCloseBtn.addEventListener('click', () => setTrashOpen(false));
  }
  if (trashBackdrop) {
    trashBackdrop.addEventListener('click', () => setTrashOpen(false));
  }
  if (trashClearBtn) {
    trashClearBtn.addEventListener('click', () => {
      isConfirmingClear = true;
      renderTrash();
    });
  }
  if (trashConfirmCancel) {
    trashConfirmCancel.addEventListener('click', () => {
      isConfirmingClear = false;
      renderTrash();
    });
  }
  if (trashConfirmYes) {
    trashConfirmYes.addEventListener('click', async () => {
      isConfirmingClear = false;
      await Store.clearDeletedItems();
      await refreshSavedItems();
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pendingAnkiDeleteItemIds.length > 0) {
      e.preventDefault();
      setAnkiDeleteOpen(null);
      return;
    }
    if (e.key === 'Escape' && isSyncConfirmOpen) {
      e.preventDefault();
      setSyncConfirmOpen(false);
      return;
    }
    if (e.key === 'Escape' && isTrashOpen) {
      e.preventDefault();
      setTrashOpen(false);
      return;
    }
    if (e.key === 'Escape' && isVaultSourceOpen) {
      e.preventDefault();
      setVaultSourceOpen(false);
      return;
    }
    if (e.key === 'Escape' && styledSelectControllers.some((c) => c.isOpen())) {
      e.preventDefault();
      closeAllStyledSelects();
      return;
    }
    if (e.key === 'Escape' && isBibleDeleteConfirmOpen) {
      e.preventDefault();
      setBibleDeleteConfirmOpen(false);
    }
  });
  for (const btn of themeButtons) {
    btn.addEventListener('click', async () => {
      state.theme = btn.dataset.setTheme === 'paper' ? 'paper' : 'slate';
      renderTheme();
      await Store.saveSettings({ theme: state.theme });
    });
  }
  if (showEdgeTabToggle) {
    showEdgeTabToggle.addEventListener('change', async () => {
      state.showEdgeTab = Boolean(showEdgeTabToggle.checked);
      await Store.saveSettings({ showEdgeTab: state.showEdgeTab });
    });
  }

  async function handleSaveKey() {
    const apiKey = keyInput.value.trim();
    try {
      await Store.saveSettings({ apiKey });
      state.apiKey = apiKey;
      setStatus(
        keyStatus,
        apiKey ? 'Saved! Ready to use your buddy.' : 'API key cleared.',
        apiKey ? 'ok' : ''
      );
      if (keyStatusTimer) clearTimeout(keyStatusTimer);
      keyStatusTimer = setTimeout(() => {
        keyStatusTimer = null;
        setStatus(keyStatus, state.apiKey ? '' : 'Not configured yet.', '');
      }, 2800);
    } catch {
      setStatus(keyStatus, 'Failed to save API key.', 'error');
    }
  }

  keySaveBtn.addEventListener('click', handleSaveKey);
  keyInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSaveKey();
    }
  });

  modelSelect.addEventListener('change', async () => {
    state.modelPreset = modelSelect.value;
    renderModelControls();
    await Store.saveSettings({ modelPreset: state.modelPreset });
    if (state.modelPreset === Store.CUSTOM_MODEL_SENTINEL) {
      customModelInput.focus();
    }
  });

  async function handleSaveCustomModel() {
    const customModel = customModelInput.value.trim();
    state.customModel = customModel;
    await Store.saveSettings({
      modelPreset: Store.CUSTOM_MODEL_SENTINEL,
      customModel
    });
    setStatus(
      keyStatus,
      customModel ? `Using custom model: ${customModel}` : 'Using default model.',
      customModel ? 'ok' : ''
    );
  }

  customModelSaveBtn.addEventListener('click', handleSaveCustomModel);
  customModelInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSaveCustomModel();
    }
  });

  bibleSelect.addEventListener('change', async () => {
    const nextId = bibleSelect.value;
    state.activeBibleId = nextId;
    setBibleDeleteConfirmOpen(false);
    closeEditor();
    await Store.saveSettings({ activeBibleId: nextId });
    renderBibleControls();
  });

  bibleNewBtn.addEventListener('click', () => {
    setBibleDeleteConfirmOpen(false);
    openEditor(null);
  });

  bibleEditBtn.addEventListener('click', () => {
    setBibleDeleteConfirmOpen(false);
    const active = state.showBibles.find((b) => b.id === state.activeBibleId);
    if (active) openEditor(active);
  });

  bibleDeleteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const active = state.showBibles.find((b) => b.id === state.activeBibleId);
    if (!active) return;
    setBibleDeleteConfirmOpen(!isBibleDeleteConfirmOpen);
  });

  if (bibleDeleteCancel) {
    bibleDeleteCancel.addEventListener('click', (e) => {
      e.stopPropagation();
      setBibleDeleteConfirmOpen(false);
    });
  }

  if (bibleDeleteYes) {
    bibleDeleteYes.addEventListener('click', async (e) => {
      e.stopPropagation();
      const active = state.showBibles.find((b) => b.id === state.activeBibleId);
      setBibleDeleteConfirmOpen(false);
      if (!active) return;
      await Store.deleteShowBible(active.id);
      closeEditor();
      await refreshFromStorage();
      setStatus(bibleStatus, `Deleted "${active.name}".`);
    });
  }

  if (bibleUndoWrapBtn) {
    bibleUndoWrapBtn.addEventListener('click', async () => {
      if (!editingBibleId) return;
      const result = await Store.undoLastWrap(editingBibleId);
      if (!result?.restored || !result.bible) return;
      if (bibleEpisodeInput) bibleEpisodeInput.value = result.bible.currentEpisode || '';
      bibleContentInput.value = result.bible.content || '';
      bibleUndoWrapBtn.hidden = true;
      await refreshFromStorage();
      setStatus(bibleStatus, 'Restored previous Show Bible.', 'ok');
    });
  }

  bibleCancelBtn.addEventListener('click', closeEditor);

  bibleSaveBtn.addEventListener('click', async () => {
    const name = bibleNameInput.value.trim();
    const currentEpisode = bibleEpisodeInput ? bibleEpisodeInput.value.trim() : '';
    const content = bibleContentInput.value;
    if (!name) {
      setStatus(bibleStatus, 'Please enter a Saved Context title.', 'error');
      bibleNameInput.focus();
      return;
    }
    try {
      const saved = await Store.upsertShowBible({
        id: editingBibleId || '',
        name,
        currentEpisode,
        content
      });
      closeEditor();
      await refreshFromStorage();
      if (saved) {
        setStatus(bibleStatus, `Saved "${saved.name}".`, 'ok');
      }
    } catch {
      setStatus(bibleStatus, 'Failed to save Saved Context.', 'error');
    }
  });

  if (ankiTestBtn) {
    ankiTestBtn.addEventListener('click', handleAnkiCheck);
  }
  if (ankiUrlInput) {
    ankiUrlInput.addEventListener('change', async () => {
      const url = ankiUrlInput.value.trim().replace(/\/+$/, '') || Store.DEFAULT_ANKI_SETTINGS.url;
      ankiSettings = await Store.saveAnkiSettings({ url });
    });
    ankiUrlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAnkiCheck();
      }
    });
  }
  if (ankiDeckSelect) {
    ankiDeckSelect.addEventListener('change', async () => {
      ankiSettings = await Store.saveAnkiSettings({ deckName: ankiDeckSelect.value });
      renderAnkiDeckPreview();
      if (ankiSettings.deckName) {
        setStatus(ankiStatusText, `Target deck: ${formatAnkiDeckPreview(ankiSettings)}`, 'ok');
      } else {
        setStatus(ankiStatusText, '');
      }
    });
  }
  if (ankiSubdeckInput) {
    ankiSubdeckInput.addEventListener('input', renderAnkiDeckPreview);
    ankiSubdeckInput.addEventListener('change', async () => {
      const subdeckName = Store.sanitizeAnkiDeckSegment(ankiSubdeckInput.value, '');
      ankiSettings = await Store.saveAnkiSettings({ subdeckName });
      ankiSubdeckInput.value = ankiSettings.subdeckName;
      renderAnkiDeckPreview();
    });
  }
  if (ankiSplitContext) {
    ankiSplitContext.addEventListener('change', async () => {
      const nextSplit = Boolean(ankiSplitContext.checked);
      ankiSettings = await Store.saveAnkiSettings({ splitSubdeckByContext: nextSplit });
      renderAnkiDeckPreview();
      if (!ankiSettings.deckName) {
        setStatus(ankiStatusText, 'Saved. Pick a parent deck to apply subdeck split.', '');
        return;
      }
      setStatus(ankiStatusText, 'Reorganizing Anki subdecks…', '');
      const res = await sendRuntimeMessage({ type: 'ANKI_REORGANIZE_DECKS' });
      if (!res?.ok) {
        setStatus(
          ankiStatusText,
          'Saved (open Anki to reorganize existing cards).',
          ''
        );
        return;
      }
      const n = res.movedCards || 0;
      const cardWord = n === 1 ? 'card' : 'cards';
      if (res.mode === 'split') {
        setStatus(
          ankiStatusText,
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
        setStatus(
          ankiStatusText,
          n > 0
            ? `Merged ${n} ${cardWord} into ${res.baseDeck}${cleaned}.`
            : `Merged into ${res.baseDeck}${cleaned}.`,
          'ok'
        );
      }
    });
  }
  if (ankiModelInput) {
    ankiModelInput.addEventListener('change', async () => {
      const modelName = ankiModelInput.value.trim() || Store.DEFAULT_ANKI_SETTINGS.modelName;
      ankiSettings = await Store.saveAnkiSettings({ modelName });
      ankiModelInput.value = ankiSettings.modelName;
    });
  }
  function formatEnsureModelStatus(res) {
    if (res?.ok) {
      if (res.backfilled > 0) {
        return {
          text: `Template updated (${res.backfilled} card${res.backfilled === 1 ? '' : 's'} updated for TTS).`,
          kind: 'ok'
        };
      }
      return { text: 'Template updated.', kind: 'ok' };
    }
    const errMsg = String(res?.error || '').trim();
    if (errMsg && !/not reachable|timed out/i.test(errMsg)) {
      return { text: errMsg, kind: 'error' };
    }
    return { text: 'Saved (updates on next sync).', kind: '' };
  }

  if (ankiFrontSentence) {
    ankiFrontSentence.addEventListener('change', async () => {
      ankiSettings = await Store.saveAnkiSettings({
        showSentenceOnFront: Boolean(ankiFrontSentence.checked)
      });
      const res = await sendRuntimeMessage({ type: 'ANKI_ENSURE_MODEL' });
      const status = formatEnsureModelStatus(res);
      setStatus(ankiStatusText, status.text, status.kind);
    });
  }
  if (ankiEnableTts) {
    ankiEnableTts.addEventListener('change', async () => {
      ankiSettings = await Store.saveAnkiSettings({
        enableTts: Boolean(ankiEnableTts.checked)
      });
      const res = await sendRuntimeMessage({ type: 'ANKI_ENSURE_MODEL' });
      const status = formatEnsureModelStatus(res);
      setStatus(ankiStatusText, status.text, status.kind);
    });
  }
  if (ankiSyncBtn) {
    ankiSyncBtn.addEventListener('click', () => setSyncConfirmOpen(true));
  }
  if (syncCloseBtn) {
    syncCloseBtn.addEventListener('click', () => setSyncConfirmOpen(false));
  }
  if (syncBackdrop) {
    syncBackdrop.addEventListener('click', () => setSyncConfirmOpen(false));
  }
  if (syncConfirmCancel) {
    syncConfirmCancel.addEventListener('click', () => setSyncConfirmOpen(false));
  }
  if (syncConfirmYes) {
    syncConfirmYes.addEventListener('click', () => {
      const ids = Array.isArray(pendingSyncItemIds) ? pendingSyncItemIds.slice() : null;
      setSyncConfirmOpen(false);
      handleAnkiSync('', false, ids);
    });
  }
  if (ankiDeleteCloseBtn) {
    ankiDeleteCloseBtn.addEventListener('click', () => setAnkiDeleteOpen(null));
  }
  if (ankiDeleteBackdrop) {
    ankiDeleteBackdrop.addEventListener('click', () => setAnkiDeleteOpen(null));
  }
  if (ankiDeleteCancel) {
    ankiDeleteCancel.addEventListener('click', () => setAnkiDeleteOpen(null));
  }
  if (ankiDeleteYes) {
    ankiDeleteYes.addEventListener('click', () => {
      const ids = pendingAnkiDeleteItemIds.slice();
      setAnkiDeleteOpen(null);
      if (ids.length > 0) handleAnkiDelete(ids);
    });
  }
  if (vaultBatchBinBtn) {
    vaultBatchBinBtn.addEventListener('click', async () => {
      if (selectedBatchIds.length === 0 || !Store.removeSavedItems) return;
      const ids = selectedBatchIds.slice();
      setAnkiDeleteOpen(null);
      const res = await Store.removeSavedItems(ids, { moveToTrash: true });
      for (const id of ids) {
        expandedIds.delete(id);
      }
      await refreshSavedItems();
      if (res?.removedCount > 0) {
        const noun = res.removedCount === 1 ? 'item' : 'items';
        showAnkiBanner(`Moved ${res.removedCount} ${noun} to Recycle Bin.`, 'ok');
      }
    });
  }
  if (batchDeleteAnkiBtn) {
    batchDeleteAnkiBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (
        pendingAnkiDeleteItemIds.length > 0 &&
        isAnkiDeleteAnchored &&
        activeAnkiDeleteTriggerEl === batchDeleteAnkiBtn
      ) {
        setAnkiDeleteOpen(null);
        return;
      }
      if (selectedBatchSyncedIds.length === 0) return;
      const selected = savedItems.filter((i) => selectedBatchSyncedIds.includes(i.id));
      if (selected.length > 0) {
        setAnkiDeleteOpen(selected, { anchored: true, triggerEl: batchDeleteAnkiBtn });
      }
    });
  }
  const closeCardAnchoredOnScroll = () => {
    if (
      !suppressScrollClose &&
      pendingAnkiDeleteItemIds.length > 0 &&
      isAnkiDeleteAnchored &&
      activeAnkiDeleteTriggerEl &&
      activeAnkiDeleteTriggerEl !== batchDeleteAnkiBtn
    ) {
      setAnkiDeleteOpen(null);
    }
  };
  if (vaultList) vaultList.addEventListener('scroll', closeCardAnchoredOnScroll);
  window.addEventListener('scroll', closeCardAnchoredOnScroll, { passive: true });
  if (batchSendAnkiBtn) {
    batchSendAnkiBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (
        isSyncConfirmOpen &&
        isSyncConfirmAnchored &&
        activeSyncTriggerEl === batchSendAnkiBtn
      ) {
        setSyncConfirmOpen(false);
        return;
      }
      if (selectedBatchUnsyncedIds.length === 0) return;
      setSyncConfirmOpen(true, selectedBatchUnsyncedIds.slice(), {
        anchored: true,
        triggerEl: batchSendAnkiBtn
      });
    });
  }

  try {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      if (
        changes[Store.KEYS.THEME] ||
        changes[Store.KEYS.SHOW_EDGE_TAB] ||
        changes[Store.KEYS.SHOW_BIBLES] ||
        changes[Store.KEYS.ACTIVE_BIBLE_ID]
      ) {
        refreshFromStorage();
      } else if (changes[Store.KEYS.ANKI_SETTINGS]) {
        Store.getAnkiSettings().then((next) => {
          ankiSettings = next;
          renderAnkiControls();
        });
      } else if (changes[Store.KEYS.SAVED_ITEMS] || changes[Store.KEYS.TRASH_ITEMS]) {
        refreshSavedItems();
      }
    });
  } catch {
    // Ignore if unavailable.
  }

  refreshFromStorage();
})();
