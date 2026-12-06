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
  let products = [];
  let discounts = [];
  let users = [];
  let loadError = '';
  const state = { tab: 'products', category: 'All', search: '', selectedProductId: null };

  async function load(key, path) {
    try { const d = await api('GET', path); errors[key] = ''; return d; }
    catch (err) { errors[key] = err.message; return []; }
  }
  async function loadAll() {
    try {
      [products, discounts, users] = await Promise.all([
        api('GET', '/products'), api('GET', '/discounts'), api('GET', '/users')
      ]);
      loadError = '';
    } catch (err) {
      loadError = err.message;
    }
    renderAll();
  }

  // ---------- Tabs ----------
  const CARDS = { products: 'cardProducts', discounts: 'cardDiscounts', users: 'cardUsers', backups: 'cardBackups' };

  function renderTabs() {
    document.querySelectorAll('.pills > .pill').forEach(p => p.classList.toggle('active', p.dataset.tab === state.tab));
    Object.entries(CARDS).forEach(([tab, id]) => { $(id).hidden = tab !== state.tab; });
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

    if (!rows.some(p => String(p.id) === String(state.selectedProductId))) state.selectedProductId = null;
    $('productsTableBody').innerHTML = rows.map(p => `
      <tr data-product-row="${p.id}" tabindex="0" aria-selected="${String(p.id) === String(state.selectedProductId)}" class="${String(p.id) === String(state.selectedProductId) ? 'selected-row' : ''}">
        <td><strong>${esc(p.name)}</strong></td>
        <td>${esc(p.category)}</td>
        <td>${money(p.price)} / ${money(p.grandeurPrice ?? p.price)} / ${p.hotPrice == null ? '—' : money(p.hotPrice)}</td>
        <td>${money(p.packagingCost)}</td>
        <td><span class="${p.available ? 'badge-yes' : 'badge-no'}">${p.available ? 'Yes' : 'No'}</span></td>
      </tr>`).join('');

    $('btnEditProduct').disabled = !state.selectedProductId;
    $('btnDeleteProduct').disabled = !state.selectedProductId;

    const empty = $('productsEmpty');
    empty.hidden = !loadError && rows.length > 0;
    empty.textContent = loadError || (products.length ? 'No products match your search.' : 'No products yet. Click + Add Product.');
  }

  $('catChips').addEventListener('click', e => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    state.category = b.dataset.cat; renderProducts();
  });
  $('productSearch').addEventListener('input', e => { state.search = e.target.value; renderProducts(); });

  $('productsTableBody').addEventListener('click', e => {
    const row = e.target.closest('[data-product-row]');
    if (!row) return;
    state.selectedProductId = row.dataset.productRow;
    renderProducts();
  });

  $('productsTableBody').addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const row = e.target.closest('[data-product-row]');
    if (!row) return;
    e.preventDefault();
    state.selectedProductId = row.dataset.productRow;
    renderProducts();
    $('productsTableBody').querySelector(`[data-product-row="${state.selectedProductId}"]`)?.focus();
  });

  $('btnEditProduct').addEventListener('click', () => {
    openProductModal(products.find(p => String(p.id) === String(state.selectedProductId)));
  });
  $('btnDeleteProduct').addEventListener('click', async () => {
    await deleteProduct(products.find(p => String(p.id) === String(state.selectedProductId)));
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

  // ---------- POS Discounts ----------
  function renderDiscounts() {
    $('discountsTableBody').innerHTML = discounts.map(d => `
      <tr>
        <td><strong>${esc(d.name)}</strong></td>
        <td>${esc(d.percent)}%</td>
        <td><span class="${d.active ? 'badge-yes' : 'badge-no'}">${d.active ? 'Active' : 'Inactive'}</span></td>
        <td class="action-links">
          <button type="button" data-edit-discount="${d.id}">Edit</button> |
          <button type="button" data-delete-discount="${d.id}">Delete</button>
        </td>
      </tr>`).join('');
    const empty = $('discountsEmpty');
    empty.hidden = !loadError && discounts.length > 0;
    empty.textContent = loadError || 'No discounts yet. Click + Add Discount.';
  }

  $('discountsTableBody').addEventListener('click', async e => {
    const edit = e.target.closest('[data-edit-discount]');
    const del = e.target.closest('[data-delete-discount]');
    if (edit) openDiscountModal(discounts.find(d => String(d.id) === edit.dataset.editDiscount));
    if (del) await deleteDiscount(discounts.find(d => String(d.id) === del.dataset.deleteDiscount));
  });

  const discountModal = $('discountModal');
  let editingDiscount = null;

  function openDiscountModal(discount) {
    editingDiscount = discount || null;
    $('discountForm').reset();
    showError('discountError', '');
    $('discountModalTitle').textContent = discount ? 'Edit Discount' : 'Add Discount';
    $('discountSubmit').textContent = discount ? 'Save' : 'Add';
    if (discount) {
      $('discountName').value = discount.name;
      $('discountPercent').value = discount.percent;
      $('discountActive').checked = discount.active;
    }
    discountModal.classList.add('active');
    $('discountName').focus();
  }

  $('btnAddDiscount').addEventListener('click', () => openDiscountModal(null));
  $('cancelDiscountBtn').addEventListener('click', () => discountModal.classList.remove('active'));
  $('discountForm').addEventListener('submit', async e => {
    e.preventDefault();
    const body = {
      name: $('discountName').value.trim(),
      percent: $('discountPercent').value,
      active: $('discountActive').checked
    };
    $('discountSubmit').disabled = true;
    try {
      if (editingDiscount) await api('PUT', `/discounts/${editingDiscount.id}`, body);
      else await api('POST', '/discounts', body);
      discountModal.classList.remove('active');
      await loadAll();
    } catch (err) {
      showError('discountError', err.message);
    } finally {
      $('discountSubmit').disabled = false;
    }
  });

  async function deleteDiscount(discount) {
    if (!discount) return;
    if (!await BBDialog.confirm(
      'Delete discount?',
      `Remove ${discount.name} from the POS discount menu?`,
      { okText: 'Delete', danger: true }
    )) return;
    try {
      await api('DELETE', `/discounts/${discount.id}`);
      await loadAll();
    } catch (err) {
      await BBDialog.notify('Delete failed', err.message);
    }
  }

  // ---------- Users ----------
  function renderUsers() {
    $('usersTableBody').innerHTML = users.map(u => `
      <tr>
        <td><strong>${esc(u.name)}</strong></td>
        <td>${esc(u.username)}</td>
        <td>${esc(u.role)}</td>
        <td><span class="${u.active ? 'badge-yes' : 'badge-no'}">${u.active ? 'Yes' : 'No'}</span></td>
        <td class="action-links"><button type="button" data-toggle="${u.id}">${u.active ? 'Deactivate' : 'Activate'}</button></td>
      </tr>`).join('');
    const empty = $('usersEmpty');
    empty.hidden = !loadError && users.length > 0;
    empty.textContent = loadError || 'No users yet.';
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
    const dateStr = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    backupStatus.textContent = `Last Backup: ${dateStr}`;

    // Generate JSON download (products and users as loaded from the database)
    const backupData = { timestamp: now.toISOString(), products, discounts, users };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `brews_blessings_backup_${now.toISOString().slice(0, 10)}.json`; a.click();
    URL.revokeObjectURL(url);
    await BBDialog.notify('Backup complete', 'Backup generated and downloaded successfully!');
  });

  // ---------- Start ----------
  function renderAll() { renderTabs(); renderProducts(); renderDiscounts(); renderUsers(); }
  renderAll();
  loadAll();
  window.setInterval(() => { if (!document.hidden) loadAll(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadAll(); });
})();
