// Settings: products, discount types, users & roles, backup.
// Products and users use the API; discount types use /discounts (needs a matching endpoint).
(function () {
  'use strict';

  const me = BBNav.mount('settings');
  if (!me) return;

  const API = BBAPI.base;
  const CATEGORIES = ['Coffee', 'Hot', 'Non-Coffee', 'Refreshers'];
  // "Hot" lists the same products as Coffee (plus any product saved under Hot)
  const inCat = (p, c) => c === 'All' || p.category === c || (c === 'Hot' && p.category === 'Coffee');
  const $ = id => document.getElementById(id);
  const money = n => '₱' + (+n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LOCKED = ['senior citizen', 'pwd'];                 // fixed at 20%, can't be changed
  const isLocked = d => LOCKED.includes(String(d.name).toLowerCase());

  async function api(method, path, body) {
    let res;
    try {
      res = await BBAPI.fetch(API + path, {
        method,
        headers: { ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined
      });
    } catch {
      throw new Error("Can't reach the server. Check your connection and try again.");
    }
    let data = null;
    try { data = await res.json(); } catch { /* no body */ }
    if (!res.ok) throw new Error((data && data.detail) || `Server error (${res.status}).`);
    return data;
  }

  // ---------- State ----------
  let products = [], users = [], discounts = [];
  const errors = { products: '', users: '', discounts: '' };
  const state = { category: 'All', search: '', sel: { product: null, discount: null, user: null } };

  async function load(key, path) {
    try { const d = await api('GET', path); errors[key] = ''; return d; }
    catch (err) { errors[key] = err.message; return []; }
  }
  async function loadAll() {
    await Promise.all([
      load('products', '/products').then(data => { products = data; renderProducts(); }),
      load('users', '/users').then(data => { users = data; renderUsers(); }),
      load('discounts', '/discounts').then(data => { discounts = data; renderDiscounts(); })
    ]);
  }

  // ---------- Modal helper ----------
  // Closing only hides the modal and keeps what the user typed (a draft per form + record).
  // The draft is dropped after a successful save or when the user presses "Clear form".
  let openWrap = null, lastFocus = null;
  function formModal(wrapId, formId) {
    const wrap = $(wrapId), form = $(formId), drafts = {};
    let key = null;
    const snapshot = () => [...form.elements].filter(e => e.id && e.type !== 'file').map(e => [e.id, e.type === 'checkbox' ? e.checked : e.value]);
    const restore = snap => snap.forEach(([id, v]) => { const e = $(id); if (e.type === 'checkbox') e.checked = v; else e.value = v; });
    function hide() {
      if (wrap.hidden) return;
      drafts[key] = snapshot();
      wrap.hidden = true; openWrap = null;
      document.body.style.overflow = '';
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    let down = false;
    wrap.addEventListener('mousedown', e => { down = e.target === wrap; });
    wrap.addEventListener('touchstart', e => { down = e.target === wrap; }, { passive: true });
    wrap.addEventListener('click', e => { if (e.target === wrap && down) hide(); down = false; });
    wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', hide));
    return {
      wrap, form, hide,
      // k = draft key ('add' or 'edit:<id>'); fill = sets the starting values when there's no draft
      open(k, fill, focusId) {
        key = k;
        form.reset();
        form.querySelectorAll('.form-error').forEach(e => { e.hidden = true; });
        if (drafts[k]) restore(drafts[k]); else fill();
        lastFocus = document.activeElement;
        wrap.hidden = false; openWrap = wrap;
        document.body.style.overflow = 'hidden';
        setTimeout(() => { if (!wrap.contains(document.activeElement)) $(focusId).focus(); }, 30);
      },
      clear(fill) { form.reset(); fill(); form.querySelectorAll('.form-error').forEach(e => { e.hidden = true; }); },
      saved() { delete drafts[key]; wrap.hidden = true; openWrap = null; document.body.style.overflow = ''; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
    };
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && openWrap) openWrap.querySelector('[data-close]').click();
  });
  const showError = (id, msg) => { const el = $(id); el.textContent = msg || ''; el.hidden = !msg; };

  // ---------- Tabs ----------
  document.querySelector('.chips').addEventListener('click', e => {
    const ch = e.target.closest('.chip[data-tab]');
    if (!ch) return;
    document.querySelectorAll('.chips .chip').forEach(c => c.classList.toggle('on', c === ch));
    $('panels').dataset.show = ch.dataset.tab;
  });

  // ---------- Products ----------
  const byId = (list, id) => list.find(x => String(x.id) === String(id));

  function renderProducts() {
    const counts = { All: products.length };
    CATEGORIES.forEach(c => { counts[c] = products.filter(p => inCat(p, c)).length; });
    $('catChips').innerHTML = ['All', ...CATEGORIES].map(c =>
      `<button type="button" class="chip${c === state.category ? ' on' : ''}" data-cat="${c}">${c}<span class="count">${counts[c]}</span></button>`).join('');

    const q = state.search.trim().toLowerCase();
    const rows = products.filter(p => inCat(p, state.category) && (!q || p.name.toLowerCase().includes(q)));
    if (state.sel.product != null && !rows.some(p => String(p.id) === String(state.sel.product))) state.sel.product = null;

    $('productsBody').innerHTML = errors.products
      ? `<tr><td class="empty" colspan="5">${esc(errors.products)}</td></tr>`
      : rows.length ? rows.map(p => `
        <tr data-id="${esc(p.id)}" class="${String(p.id) === String(state.sel.product) ? 'sel' : ''}${p.available ? '' : ' off'}">
          <td class="c-name">${esc(p.name)}${p.available ? '' : ' <span class="badge b-cancel">Unavailable</span>'}</td>
          <td class="c-sub">${esc(p.category)}</td>
          <td class="c-main">${money(p.price)}</td>
          <td class="hide-md">${money(p.grandeurPrice ?? p.price)}</td>
          <td class="hide-md">${p.hotPrice == null ? '—' : money(p.hotPrice)}</td>
        </tr>`).join('')
        : `<tr><td class="empty" colspan="5">${products.length ? 'No products match your search.' : 'No products yet. Click + Add product.'}</td></tr>`;
    const has = state.sel.product != null;
    $('editProductBtn').disabled = $('deleteProductBtn').disabled = !has;
  }

  $('catChips').addEventListener('click', e => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    state.category = b.dataset.cat; renderProducts();
  });
  $('productSearch').addEventListener('input', e => { state.search = e.target.value; renderProducts(); });
  $('productsBody').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    state.sel.product = tr.dataset.id; renderProducts();
  });

  // Product modal (shared by Add and Edit)
  const pm = formModal('productModal', 'productForm');
  let editingProduct = null;
  const productImageDrafts = new Map();
  const blankProduct = () => { $('prodCategory').value = 'Coffee'; $('prodAvail').checked = true; };
  const fillProduct = p => () => {
    $('prodName').value = p.name; $('prodCategory').value = p.category; $('prodPrice').value = p.price;
    $('prodGrandeur').value = p.grandeurPrice ?? p.price; $('prodHot').value = p.hotPrice ?? '';
    $('prodPkg').value = p.packagingCost; $('prodAvail').checked = p.available;
  };
  function openProduct(p) {
    editingProduct = p || null;
    $('prodTitle').textContent = p ? 'Edit Product' : 'Add Product';
    $('prodSubmit').textContent = p ? 'Save' : 'Add';
    const key = p ? 'edit:' + p.id : 'add';
    pm.open(key, p ? fillProduct(p) : blankProduct, 'prodName');
    $('prodImageFile').value = '';
    renderProductImage(productImageDrafts.has(key) ? productImageDrafts.get(key) : p?.productImage);
  }
  async function editSelectedProduct() {
    const selected = byId(products, state.sel.product);
    if (!selected) return;
    $('editProductBtn').disabled = true;
    try { openProduct(await api('GET', `/products/${selected.id}`)); }
    catch (err) { await BBDialog.notify('Could not load product', err.message); }
    finally { $('editProductBtn').disabled = false; }
  }
  function productImageKey() { return editingProduct ? 'edit:' + editingProduct.id : 'add'; }
  function renderProductImage(src) {
    const image = $('prodImagePreview'), placeholder = $('prodImagePlaceholder');
    image.hidden = !src;
    image.src = src || '';
    placeholder.hidden = !!src;
  }
  $('prodImageFile').addEventListener('change', () => {
    const file = $('prodImageFile').files[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      $('prodImageFile').value = '';
      return showError('prodError', 'Choose a JPG, PNG or WebP image up to 2 MB.');
    }
    const key = productImageKey();
    const reader = new FileReader();
    reader.onload = () => {
      productImageDrafts.set(key, reader.result);
      if (key === productImageKey()) {
        showError('prodError', '');
        renderProductImage(reader.result);
      }
    };
    reader.onerror = () => showError('prodError', 'Could not read that image. Please try another file.');
    reader.readAsDataURL(file);
  });
  $('clearProdImage').addEventListener('click', () => {
    $('prodImageFile').value = '';
    productImageDrafts.set(productImageKey(), null);
    renderProductImage(null);
  });
  $('addProductBtn').addEventListener('click', () => openProduct(null));
  $('editProductBtn').addEventListener('click', editSelectedProduct);
  pm.wrap.querySelector('[data-clear]').addEventListener('click', () => {
    pm.clear(editingProduct ? fillProduct(editingProduct) : blankProduct);
    productImageDrafts.delete(productImageKey());
    $('prodImageFile').value = '';
    renderProductImage(editingProduct?.productImage);
  });

  pm.form.addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('prodName').value.trim();
    const price = $('prodPrice').value, gr = $('prodGrandeur').value, pkg = $('prodPkg').value;
    if (!name) return showError('prodError', 'Enter the product name.');
    if (price === '' || +price < 0) return showError('prodError', 'Enter the Classic price.');
    if (gr === '' || +gr < 0) return showError('prodError', 'Enter the Grandeur price.');
    if (pkg === '' || +pkg < 0) return showError('prodError', 'Enter the packaging cost.');
    showError('prodError', '');
    const body = { name, category: $('prodCategory').value, price, grandeurPrice: gr, hotPrice: $('prodHot').value || null, packagingCost: pkg, available: $('prodAvail').checked };
    const imageKey = productImageKey();
    if (productImageDrafts.has(imageKey)) body.productImage = productImageDrafts.get(imageKey);
    $('prodSubmit').disabled = true;
    try {
      if (editingProduct) await api('PUT', `/products/${editingProduct.id}`, body);
      else await api('POST', '/products', body);
      productImageDrafts.delete(imageKey);
      pm.saved();
      await loadAll();
    } catch (err) { showError('prodError', err.message); }   // draft stays
    finally { $('prodSubmit').disabled = false; }
  });

  $('deleteProductBtn').addEventListener('click', async () => {
    const p = byId(products, state.sel.product); if (!p) return;
    if (!await BBDialog.confirm('Delete product?', `Delete ${p.name}? If it already has sales or stock, it will be marked Unavailable instead.`, { okText: 'Delete', danger: true })) return;
    try {
      const res = await api('DELETE', `/products/${p.id}`);
      state.sel.product = null;
      await loadAll();
      if (!res.deleted) await BBDialog.notify('Product unavailable', `${p.name} has sales or stock records, so it was marked Unavailable instead of deleted.`);
    } catch (err) { await BBDialog.notify('Delete failed', err.message); }
  });

  // ---------- Discounts ----------
  function renderDiscounts() {
    if (state.sel.discount != null && !byId(discounts, state.sel.discount)) state.sel.discount = null;
    $('discountsBody').innerHTML = errors.discounts
      ? `<tr><td class="empty" colspan="3">${esc(errors.discounts)}</td></tr>`
      : discounts.length ? discounts.map(d => `
        <tr data-id="${esc(d.id)}" class="${String(d.id) === String(state.sel.discount) ? 'sel' : ''}">
          <td class="c-name">${esc(d.name)}</td>
          <td class="c-main">${esc(+d.percent)}%</td>
          <td class="c-sub"><span class="badge ${d.mode === 'Fixed' ? 'b-done' : 'b-pending'}">${esc(d.mode)}</span></td>
        </tr>`).join('')
        : '<tr><td class="empty" colspan="3">No discount types yet.</td></tr>';
    const d = byId(discounts, state.sel.discount);
    const locked = d && isLocked(d);
    $('editDiscountBtn').disabled = $('deleteDiscountBtn').disabled = !d || locked;
    $('editDiscountBtn').title = $('deleteDiscountBtn').title = locked ? 'Fixed at 20%. Can’t be changed.' : '';
  }
  $('discountsBody').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    state.sel.discount = tr.dataset.id; renderDiscounts();
  });

  const dm = formModal('discountModal', 'discountForm');
  let editingDisc = null;
  const blankDisc = () => { $('discMode').value = 'Manual'; };
  const fillDisc = d => () => { $('discName').value = d.name; $('discPercent').value = d.percent; $('discMode').value = d.mode; };
  function openDiscount(d) {
    editingDisc = d || null;
    $('discTitle').textContent = d ? 'Edit Discount' : 'Add Discount';
    $('discSubmit').textContent = d ? 'Save' : 'Add';
    dm.open(d ? 'edit:' + d.id : 'add', d ? fillDisc(d) : blankDisc, 'discName');
  }
  $('addDiscountBtn').addEventListener('click', () => openDiscount(null));
  $('editDiscountBtn').addEventListener('click', () => { const d = byId(discounts, state.sel.discount); if (d && !isLocked(d)) openDiscount(d); });
  dm.wrap.querySelector('[data-clear]').addEventListener('click', () => dm.clear(editingDisc ? fillDisc(editingDisc) : blankDisc));

  dm.form.addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('discName').value.trim(), percent = $('discPercent').value;
    if (!name) return showError('discError', 'Enter the discount name.');
    if (LOCKED.includes(name.toLowerCase())) return showError('discError', `${name} is already a fixed 20% discount.`);
    if (discounts.some(d => d.name.toLowerCase() === name.toLowerCase() && (!editingDisc || String(d.id) !== String(editingDisc.id)))) return showError('discError', `"${name}" already exists.`);
    if (percent === '' || +percent <= 0 || +percent > 100) return showError('discError', 'Percent must be between 0 and 100.');
    showError('discError', '');
    const body = { name, percent: +percent, mode: $('discMode').value };
    $('discSubmit').disabled = true;
    try {
      if (editingDisc) await api('PUT', `/discounts/${editingDisc.id}`, body);
      else await api('POST', '/discounts', body);
      dm.saved();
      await loadAll();
    } catch (err) { showError('discError', err.message); }
    finally { $('discSubmit').disabled = false; }
  });

  $('deleteDiscountBtn').addEventListener('click', async () => {
    const d = byId(discounts, state.sel.discount); if (!d || isLocked(d)) return;
    if (!await BBDialog.confirm('Delete discount?', `Delete the ${d.name} discount?`, { okText: 'Delete', danger: true })) return;
    try { await api('DELETE', `/discounts/${d.id}`); state.sel.discount = null; await loadAll(); }
    catch (err) { await BBDialog.notify('Delete failed', err.message); }
  });

  // ---------- Users ----------
  function renderUsers() {
    if (state.sel.user != null && !byId(users, state.sel.user)) state.sel.user = null;
    $('usersBody').innerHTML = errors.users
      ? `<tr><td class="empty" colspan="4">${esc(errors.users)}</td></tr>`
      : users.length ? users.map(u => `
        <tr data-id="${esc(u.id)}" class="${String(u.id) === String(state.sel.user) ? 'sel' : ''}">
          <td class="c-name">${esc(u.name)}</td>
          <td class="c-sub">${esc(u.username)}</td>
          <td class="c-main">${esc(u.role)}</td>
          <td class="c-extra"><span class="badge ${u.active ? 'b-done' : 'b-cancel'}">${u.active ? 'Active' : 'Inactive'}</span></td>
        </tr>`).join('')
        : '<tr><td class="empty" colspan="4">No users yet.</td></tr>';
    const u = byId(users, state.sel.user);
    $('toggleUserBtn').disabled = !u;
    $('toggleUserBtn').textContent = u && !u.active ? 'Activate' : 'Deactivate';
  }
  $('usersBody').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    state.sel.user = tr.dataset.id; renderUsers();
  });
  $('toggleUserBtn').addEventListener('click', async () => {
    const u = byId(users, state.sel.user); if (!u) return;
    if (u.active && !await BBDialog.confirm('Deactivate user?', `Deactivate ${u.name}? They won't be able to log in.`, { okText: 'Deactivate' })) return;
    try { await api('PUT', `/users/${u.id}`, { active: !u.active }); await loadAll(); }
    catch (err) { await BBDialog.notify('User update failed', err.message); }
  });

  const um = formModal('userModal', 'userForm');
  const blankUser = () => { $('userRole').value = 'Barista'; };
  $('addUserBtn').addEventListener('click', () => um.open('add', blankUser, 'userName'));
  um.wrap.querySelector('[data-clear]').addEventListener('click', () => um.clear(blankUser));
  um.form.addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('userName').value.trim(), username = $('userUsername').value.trim(), password = $('userPassword').value;
    if (!name) return showError('userError', 'Enter the full name.');
    if (!username) return showError('userError', 'Enter a username.');
    if (password.length < 6) return showError('userError', 'Password must be at least 6 characters.');
    showError('userError', '');
    $('userSubmit').disabled = true;
    try {
      await api('POST', '/users', { name, username, role: $('userRole').value, password });
      um.saved();
      await loadAll();
    } catch (err) { showError('userError', err.message); }
    finally { $('userSubmit').disabled = false; }
  });

  // ---------- Backup ----------
  $('backupBtn').addEventListener('click', async () => {
    const now = new Date();
    $('backupStatus').textContent = 'Last backup: ' + now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const blob = new Blob([JSON.stringify({ timestamp: now.toISOString(), products, users, discounts }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `brews_blessings_backup_${now.toISOString().slice(0, 10)}.json`; a.click();
    URL.revokeObjectURL(url);
    await BBDialog.notify('Backup complete', 'Backup generated and downloaded successfully!');
  });

  function renderAll() { renderProducts(); renderDiscounts(); renderUsers(); }
  renderAll();
  loadAll();
  window.setInterval(() => { if (!document.hidden) loadAll(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadAll(); });
})();
