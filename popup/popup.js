(() => {
  'use strict';

  const Store = globalThis.WatchBuddyStorage;

  const STARTER_BIBLE_TEMPLATE = `## Premise, Factions & Glossary
- 

## Current Plot State
- 

## Friction Log
- `;

  const body = document.body;
  const themeButtons = Array.from(document.querySelectorAll('[data-set-theme]'));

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
  const bibleDeleteBtn = document.getElementById('bible-delete-btn');
  const bibleEditor = document.getElementById('bible-editor');
  const bibleNameInput = document.getElementById('bible-name-input');
  const bibleContentInput = document.getElementById('bible-content-input');
  const bibleCancelBtn = document.getElementById('bible-cancel-btn');
  const bibleSaveBtn = document.getElementById('bible-save-btn');
  const bibleStatus = document.getElementById('bible-status');

  let state = {
    theme: 'slate',
    apiKey: '',
    modelPreset: Store.DEFAULT_MODEL,
    customModel: '',
    showBibles: [],
    activeBibleId: ''
  };
  let editingBibleId = null; // null = closed, '' = creating new, string = editing id
  let keyStatusTimer = null;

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
  }

  function renderModelControls() {
    const isCustom = state.modelPreset === Store.CUSTOM_MODEL_SENTINEL;
    modelSelect.value = isCustom ? Store.CUSTOM_MODEL_SENTINEL : state.modelPreset;
    customModelRow.hidden = !isCustom;
    if (document.activeElement !== customModelInput) {
      customModelInput.value = state.customModel;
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
    const hasActive = Boolean(state.activeBibleId);
    bibleEditBtn.disabled = !hasActive;
    bibleDeleteBtn.disabled = !hasActive;

    const active = state.showBibles.find((b) => b.id === state.activeBibleId);
    if (active) {
      setStatus(bibleStatus, `Active: ${active.name}`);
    } else {
      setStatus(bibleStatus, 'Using General Russian mode.');
    }
  }

  function closeEditor() {
    editingBibleId = null;
    bibleEditor.hidden = true;
  }

  function openEditor(bible) {
    if (bible) {
      editingBibleId = bible.id;
      bibleNameInput.value = bible.name;
      bibleContentInput.value = bible.content;
    } else {
      editingBibleId = '';
      bibleNameInput.value = '';
      bibleContentInput.value = STARTER_BIBLE_TEMPLATE;
    }
    bibleEditor.hidden = false;
    bibleNameInput.focus();
  }

  async function refreshFromStorage() {
    state = await Store.getSettings();
    renderTheme();
    if (document.activeElement !== keyInput) {
      keyInput.value = state.apiKey;
    }
    if (!keyStatusTimer) {
      setStatus(keyStatus, state.apiKey ? '' : 'Not configured yet.', '');
    }
    renderModelControls();
    renderBibleControls();
  }

  // Event listeners
  for (const btn of themeButtons) {
    btn.addEventListener('click', async () => {
      state.theme = btn.dataset.setTheme === 'paper' ? 'paper' : 'slate';
      renderTheme();
      await Store.saveSettings({ theme: state.theme });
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
    closeEditor();
    await Store.saveSettings({ activeBibleId: nextId });
    renderBibleControls();
  });

  bibleNewBtn.addEventListener('click', () => openEditor(null));

  bibleEditBtn.addEventListener('click', () => {
    const active = state.showBibles.find((b) => b.id === state.activeBibleId);
    if (active) openEditor(active);
  });

  bibleDeleteBtn.addEventListener('click', async () => {
    const active = state.showBibles.find((b) => b.id === state.activeBibleId);
    if (!active) return;
    await Store.deleteShowBible(active.id);
    closeEditor();
    await refreshFromStorage();
    setStatus(bibleStatus, `Deleted "${active.name}".`);
  });

  bibleCancelBtn.addEventListener('click', closeEditor);

  bibleSaveBtn.addEventListener('click', async () => {
    const name = bibleNameInput.value.trim();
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

  try {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      if (
        changes[Store.KEYS.THEME] ||
        changes[Store.KEYS.SHOW_BIBLES] ||
        changes[Store.KEYS.ACTIVE_BIBLE_ID]
      ) {
        refreshFromStorage();
      }
    });
  } catch {
    // Ignore if unavailable.
  }

  refreshFromStorage();
})();
