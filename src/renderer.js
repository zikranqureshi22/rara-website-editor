// renderer.js — RARA Website Editor UI (plain JS, no framework).
// Every change auto-saves to site-data.json via window.api (preload bridge).
(function () {
  'use strict';

  let data = null;          // { products: [...], settings: {...} }
  let editingId = null;     // product id open in the edit form, or 'new'
  let editDraft = null;     // working copy of the product being edited
  let saveTimer = null;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.style.display = 'block';
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.style.display = 'none'; }, 3200);
  }
  function markSaved() {
    document.querySelectorAll('[data-saved], #saveState').forEach(el => { el.textContent = 'Saved'; });
    setTimeout(() => {
      document.querySelectorAll('[data-saved], #saveState').forEach(el => { el.textContent = ''; });
    }, 2000);
  }
  function saveData() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      window.api.saveData(data).then(markSaved).catch(e => toast('Save failed: ' + e.message));
    }, 300);
  }

  // ---------- Sidebar ----------
  document.querySelectorAll('#sidebar button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#sidebar button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('section.view').forEach(v => v.classList.remove('active'));
      $('view-' + btn.dataset.view).classList.add('active');
    });
  });

  // ---------- Products list ----------
  function fmtPrice(n) { return 'Rs ' + Number(n || 0).toLocaleString('en-US'); }

  function renderProducts() {
    const grid = $('productGrid');
    grid.innerHTML = '';
    $('productCount').textContent = data.products.length;
    data.products.forEach(p => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'product-card';
      card.dataset.productId = p.id;
      const stockTxt = p.stock == null ? 'Attar · 6 ml' : (p.category === 'attar' ? 'Attar · 6 ml · Stock ' + p.stock : 'Perfume · 50 ml · Stock ' + p.stock);
      card.innerHTML =
        (p.img ? '<img src="' + esc(p.img) + '" alt="" />' : '<div style="height:150px;background:#eee;border-radius:8px"></div>') +
        '<div class="pc-name">' + esc(p.name) + '</div>' +
        '<div class="pc-price">' + esc(fmtPrice(p.price)) + '</div>' +
        '<div class="pc-meta">' + esc(stockTxt) + '</div>' +
        (p.badge ? '<span class="pc-badge">' + esc(p.badge) + '</span>' : '');
      card.addEventListener('click', () => openEditor(p.id));
      grid.appendChild(card);
    });
  }

  // ---------- Product editor ----------
  function renderNotesEditor() {
    const box = $('notesEditor');
    box.innerHTML = '';
    (editDraft.notes || []).forEach((n, idx) => {
      const row = document.createElement('div');
      row.className = 'note-row';
      row.innerHTML =
        '<input type="text" placeholder="Label, e.g. Top Notes" value="' + esc(n[0]) + '" data-note-label="' + idx + '" />' +
        '<input type="text" placeholder="Notes, e.g. Rose, Amber" value="' + esc(n[1]) + '" data-note-text="' + idx + '" />' +
        '<button class="btn grey small" type="button" data-note-del="' + idx + '">Remove</button>';
      box.appendChild(row);
    });
    box.querySelectorAll('[data-note-label]').forEach(inp => inp.addEventListener('input', () => {
      editDraft.notes[+inp.dataset.noteLabel][0] = inp.value;
    }));
    box.querySelectorAll('[data-note-text]').forEach(inp => inp.addEventListener('input', () => {
      editDraft.notes[+inp.dataset.noteText][1] = inp.value;
    }));
    box.querySelectorAll('[data-note-del]').forEach(btn => btn.addEventListener('click', () => {
      editDraft.notes.splice(+btn.dataset.noteDel, 1);
      renderNotesEditor();
    }));
  }

  function openEditor(id) {
    if (id === 'new') {
      editDraft = {
        id: 'p' + Date.now(), name: '', img: '', alt: '', price: 0, stock: 0,
        badge: '', short: '', category: 'perfume', notes: []
      };
      editingId = 'new';
      $('editTitle').textContent = 'Add Product';
      $('deleteProductBtn').style.display = 'none';
    } else {
      const p = data.products.find(x => x.id === id);
      if (!p) return;
      editDraft = JSON.parse(JSON.stringify(p));
      editingId = id;
      $('editTitle').textContent = 'Edit Product';
      $('deleteProductBtn').style.display = '';
    }
    $('f-id').value = editDraft.id;
    $('f-name').value = editDraft.name || '';
    $('f-price').value = editDraft.price == null ? '' : editDraft.price;
    $('f-stock').value = editDraft.stock == null ? '' : editDraft.stock;
    $('f-badge').value = editDraft.badge || '';
    $('f-category').value = editDraft.category || 'perfume';
    $('f-short').value = editDraft.short || '';
    $('f-alt').value = editDraft.alt || '';
    $('f-photo').value = '';
    const prev = $('f-photoPreview');
    if (editDraft.img) { prev.src = editDraft.img; prev.hidden = false; } else { prev.hidden = true; }
    renderNotesEditor();
    $('editPanel').hidden = false;
    $('editPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function closeEditor() {
    $('editPanel').hidden = true;
    editingId = null;
    editDraft = null;
  }

  ['f-name', 'f-price', 'f-stock', 'f-badge', 'f-category', 'f-short', 'f-alt'].forEach(id => {
    $(id).addEventListener('input', () => {
      if (!editDraft) return;
      if (id === 'f-name') { editDraft.name = $('f-name').value; editDraft.alt = editDraft.alt || editDraft.name + ' — RARA'; $('f-alt').value = editDraft.alt; }
      if (id === 'f-price') editDraft.price = parseInt($('f-price').value, 10) || 0;
      if (id === 'f-stock') { const v = $('f-stock').value.trim(); editDraft.stock = v === '' ? null : (parseInt(v, 10) || 0); }
      if (id === 'f-badge') editDraft.badge = $('f-badge').value;
      if (id === 'f-category') editDraft.category = $('f-category').value;
      if (id === 'f-short') editDraft.short = $('f-short').value;
      if (id === 'f-alt') editDraft.alt = $('f-alt').value;
    });
  });

  $('f-photo').addEventListener('change', async () => {
    const file = $('f-photo').files && $('f-photo').files[0];
    if (!file || !editDraft) return;
    try {
      const filePath = window.api.getFilePath(file);
      const dataUri = await window.api.pickImage(filePath);
      editDraft.img = dataUri;
      const prev = $('f-photoPreview');
      prev.src = dataUri;
      prev.hidden = false;
      toast('Photo added');
    } catch (e) {
      toast('Photo failed: ' + e.message);
    }
  });

  $('addNoteBtn').addEventListener('click', () => {
    if (!editDraft) return;
    editDraft.notes = editDraft.notes || [];
    editDraft.notes.push(['Top Notes', '']);
    renderNotesEditor();
  });

  $('saveProductBtn').addEventListener('click', () => {
    if (!editDraft) return;
    if (!editDraft.name.trim()) { toast('Please enter a product name.'); return; }
    if (editingId === 'new') data.products.push(editDraft);
    else {
      const i = data.products.findIndex(x => x.id === editingId);
      if (i >= 0) data.products[i] = editDraft;
    }
    saveData();
    renderProducts();
    closeEditor();
    toast(editDraft.name + ' saved');
  });

  $('cancelEditBtn').addEventListener('click', closeEditor);

  $('deleteProductBtn').addEventListener('click', () => {
    if (!editDraft || editingId === 'new') return;
    if (!confirm('Delete "' + editDraft.name + '" from the website?')) return;
    data.products = data.products.filter(x => x.id !== editingId);
    saveData();
    renderProducts();
    closeEditor();
    toast('Product deleted');
  });

  $('addProductBtn').addEventListener('click', () => openEditor('new'));

  // ---------- Settings fields (bound by data-setting / data-theme / etc.) ----
  function bindSettings() {
    document.querySelectorAll('[data-setting]').forEach(el => {
      el.value = data.settings[el.dataset.setting] == null ? '' : data.settings[el.dataset.setting];
      el.addEventListener('input', () => { data.settings[el.dataset.setting] = el.value; saveData(); });
    });
    document.querySelectorAll('[data-setting-number]').forEach(el => {
      el.value = data.settings[el.dataset.settingNumber];
      el.addEventListener('input', () => { data.settings[el.dataset.settingNumber] = parseInt(el.value, 10) || 0; saveData(); });
    });
    document.querySelectorAll('[data-setting-check]').forEach(el => {
      el.checked = !!data.settings[el.dataset.settingCheck];
      el.addEventListener('change', () => { data.settings[el.dataset.settingCheck] = el.checked; saveData(); });
    });
    document.querySelectorAll('[data-theme]').forEach(el => {
      el.value = (data.settings.theme && data.settings.theme[el.dataset.theme]) || '#000000';
      el.addEventListener('input', () => { data.settings.theme[el.dataset.theme] = el.value; saveData(); });
    });
    document.querySelectorAll('[data-welcome]').forEach(el => {
      const idx = +el.dataset.welcome;
      el.value = (data.settings.welcomeWords && data.settings.welcomeWords[idx]) || '';
      el.addEventListener('input', () => { data.settings.welcomeWords[idx] = el.value; saveData(); });
    });
    renderWhyEditor();
  }

  function renderWhyEditor() {
    const box = $('whyEditor');
    box.innerHTML = '';
    (data.settings.whyBullets || []).forEach((b, idx) => {
      const input = document.createElement('input');
      input.type = 'text';
      input.value = b;
      input.style.marginBottom = '8px';
      input.addEventListener('input', () => { data.settings.whyBullets[idx] = input.value; saveData(); });
      box.appendChild(input);
    });
  }

  // ---------- Top bar: Preview / Export / Publish ---------------------------
  $('previewBtn').addEventListener('click', async () => {
    try { await window.api.preview(); toast('Preview opened'); }
    catch (e) { toast('Preview failed: ' + e.message); }
  });

  $('exportBtn').addEventListener('click', async () => {
    try {
      const r = await window.api.exportHtml();
      toast(r.message);
      if (r.ok) showExportGuidance(r.path);
    } catch (e) { toast('Export failed: ' + e.message); }
  });

  function showExportGuidance(filePath) {
    const msg = 'Exported to:\n' + filePath +
      '\n\nTo put it live without a token:\n' +
      '1. Open github.com/zikranqureshi22/rara-website\n' +
      '2. Click index.html, then the edit/upload button\n' +
      '3. Upload this file (replace the old one) and Commit changes\n' +
      '4. Wait a minute, then open rara.pk';
    window.api.showMessage('Export — upload it to GitHub', msg);
  }

  $('publishBtn').addEventListener('click', async () => {
    const status = $('publishStatus');
    const hasToken = await window.api.hasToken();
    if (!hasToken) {
      toast('No GitHub token saved — exporting instead. See Settings for the upload steps.');
      const r = await window.api.exportHtml();
      if (r.ok) showExportGuidance(r.path);
      document.querySelectorAll('#sidebar button').forEach(b => b.classList.remove('active'));
      document.querySelector('#sidebar button[data-view="settings"]').classList.add('active');
      document.querySelectorAll('section.view').forEach(v => v.classList.remove('active'));
      $('view-settings').classList.add('active');
      return;
    }
    $('publishBtn').disabled = true;
    $('publishBtn').textContent = 'Publishing…';
    status.textContent = 'Publishing…';
    try {
      const r = await window.api.publish();
      status.textContent = r.message;
      toast(r.ok ? 'Website published — rara.pk will update in about a minute.' : r.message);
    } catch (e) {
      status.textContent = 'Publish failed: ' + e.message;
      toast('Publish failed: ' + e.message);
    } finally {
      $('publishBtn').disabled = false;
      $('publishBtn').textContent = 'Publish — Website Live Karo';
    }
  });

  window.api.onPublishProgress((msg) => {
    $('publishStatus').textContent = msg;
    toast(msg);
  });

  // ---------- Settings view --------------------------------------------------
  async function refreshTokenState() {
    const has = await window.api.hasToken();
    $('tokenState').textContent = has ? 'Token saved on this laptop.' : 'No token saved yet.';
  }
  $('saveTokenBtn').addEventListener('click', async () => {
    const t = $('githubToken').value.trim();
    if (!t) { toast('Paste a token first.'); return; }
    await window.api.setToken(t);
    $('githubToken').value = '';
    await refreshTokenState();
    toast('Token saved');
  });
  $('clearTokenBtn').addEventListener('click', async () => {
    await window.api.clearToken();
    await refreshTokenState();
    toast('Token removed');
  });
  $('checkUpdatesBtn').addEventListener('click', async () => {
    const r = await window.api.checkUpdates();
    $('updateState').textContent = r.message;
    toast(r.message);
  });
  $('backupBtn').addEventListener('click', async () => {
    const r = await window.api.exportBackup();
    $('backupState').textContent = r.message;
    toast(r.message);
  });
  $('restoreBtn').addEventListener('click', async () => {
    const r = await window.api.importBackup();
    $('backupState').textContent = r.message;
    toast(r.message);
    if (r.ok) {
      data = await window.api.getData();
      bindSettings();
      renderProducts();
    }
  });
  $('resetBtn').addEventListener('click', async () => {
    if (!confirm('Reset everything back to the original live website? Your edits will be lost.')) return;
    await window.api.resetToSeed();
    data = await window.api.getData();
    bindSettings();
    renderProducts();
    toast('Reset to the original website');
  });

  // ---------- Init ------------------------------------------------------------
  window.api.getVersion().then(v => {
    $('appVersion').textContent = v;
    $('settingsVersion').textContent = v;
  });
  window.api.getData().then(d => {
    data = d;
    bindSettings();
    renderProducts();
    refreshTokenState();
  }).catch(e => toast('Could not load data: ' + e.message));
})();
