/* Transactions page: Sales, Discounts, Voided, Refunded + Refund and Void forms.
   Data now comes from the FastAPI backend. The server is the source of truth:
   after every change we reload the list from it. */
(() => {
  'use strict';

  /* ---------- Settings ---------- */
  const API = BBAPI.base;
  const VOID_ROLES = ['Owner'];

  /* ---------- Helpers ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const peso = n => '₱' + Number(n).toLocaleString('en-PH', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const shortDate = iso => { const d = new Date(iso + 'T00:00:00'); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- API ---------- */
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

  /* ---------- Data (filled from the server) ---------- */
  let sales = [];
  let refunds = [];
  let loadError = '';

  // The server sends numeric ids. The page keeps them as strings (they live in <select> values and data-attributes)
  // and shows saleNo (S01, S02...) to the user.
  function normalize(list) {
    sales = list.map(s => ({
      ...s,
      id: String(s.id),
      refunds: (s.refunds || []).map(r => ({ ...r, id: String(r.id), saleId: String(r.saleId) }))
    }));
    refunds = sales.flatMap(s => s.refunds);
  }

  async function refresh() {
    try {
      const params = new URLSearchParams({ limit: '1000' });
      const from = state.dateFrom || (state.month ? `${state.month}-01` : '');
      let to = state.dateTo;
      if (!to && state.month) {
        const [year, month] = state.month.split('-').map(Number);
        to = `${year}-${String(month).padStart(2, '0')}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
      }
      if (from) params.set('date_from', from);
      if (to) params.set('date_to', to);
      if (state.payment) params.set('payment', state.payment);
      if (state.search.trim()) params.set('q', state.search.trim());
      normalize(await api('GET', `/transactions?${params.toString()}`));
      loadError = '';
    } catch (err) {
      loadError = err.message;
    }
    window.dispatchEvent(new CustomEvent('transactions:changed'));   // Dashboard can listen to this
    renderAll();
  }

  let busy = false;
  async function run(errorId, fn) {
    if (busy) return;
    busy = true;
    ['#btnRequest', '#btnApprove', '#btnVoid'].forEach(id => { $(id).disabled = true; });
    try { await fn(); }
    catch (err) { showError(errorId, err.message); }
    finally {
      busy = false;
      $('#btnRequest').disabled = false;
      renderForms();   // restores the role-based state of Approve and Void
    }
  }

  /* ---------- Current user (session set by the Login page, read through nav.js) ---------- */
  function currentUser() {
    return (window.BBNav && BBNav.getSessionUser()) || { name: 'Unknown', role: '' };
  }
  const isOwner = () => currentUser().role === 'Owner';

  /* ---------- Derived data ---------- */
  const subtotal = s => s.subtotal;
  const total = s => s.total;
  const refundFor = (saleId, status) => refunds.find(r => r.saleId === saleId && (!status || r.status === status));
  const pendingFor = saleId => refundFor(saleId, 'Pending');
  const saleNo = id => (sales.find(s => s.id === id) || {}).saleNo || id;

  /* ---------- Inventory hook (the server records who did what in the auditlog table) ---------- */
  // Inventory teammate: define window.Inventory = { restoreStock(info), recordWaste(info) } and these will be called.
  function inventory(type, sale, item) {
    const fn = type === 'restore' ? 'restoreStock' : 'recordWaste';
    const info = { saleId: sale.id, saleNo: sale.saleNo, orderNo: sale.orderNo, item, items: sale.items };
    if (window.Inventory && typeof window.Inventory[fn] === 'function') window.Inventory[fn](info);
    else console.info(`[Inventory hook] ${fn}`, info);
  }

  /* ---------- UI state ---------- */
  const now = new Date();
  const monthValue = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const state = { tab: 'sales', selected: null, search: '', payment: '', month: monthValue, dateFrom: '', dateTo: '' };
  $('#monthFilter').value = monthValue;

  const COLUMNS = {
    sales: [
      ['Sale #', s => s.saleNo], ['Date & Time', s => s.createdAt ? new Date(s.createdAt).toLocaleString('en-PH') : shortDate(s.date)],
      ['Products Ordered', s => productSummary(s)], ['Subtotal', s => peso(subtotal(s)), 'num'],
      ['Discount', s => s.discount ? peso(s.discount) : '—', 'num'],
      ['Total', s => peso(total(s)), 'num'], ['Payment', s => esc(s.payment)], ['Status', statusCell], ['Details', s => `<button type="button" class="btn btn-soft btn-details" data-details="${s.id}">View</button>`]
    ],
    discounts: [
      ['Sale #', s => s.saleNo], ['Date', s => shortDate(s.date)], ['Order #', s => s.orderNo],
      ['Subtotal', s => peso(subtotal(s)), 'num'], ['Discount', s => peso(s.discount), 'num'],
      ['Reason', s => esc(s.discountNote || '—')], ['Total', s => peso(total(s)), 'num'], ['Status', statusCell]
    ],
    refundvoid: [
      ['Type', r => r.recordType], ['Reference', r => r.reference], ['Date', r => r.dateLabel],
      ['Products / Item', r => r.products], ['Amount', r => peso(r.amount), 'num'],
      ['Reason', r => esc(r.reason || '—')], ['Status', r => `<span class="badge badge-${String(r.status).toLowerCase()}">${esc(r.status)}</span>`]
    ]
  };
  const EMPTY = {
    sales: 'No transactions match your selected dates or search.',
    discounts: 'No discounted sales for this period.',
    refundvoid: 'No refund or void records for this period.'
  };
  const TITLES = { sales: 'Sale Transactions', discounts: 'Discounted Sales', refundvoid: 'Refund / Void Transactions' };

  function productSummary(s) {
    if (!s.items || !s.items.length) return '—';
    const names = s.items.map(i => `${esc(i.name)} × ${Number(i.qty) || 1}`);
    return `<span class="product-list" title="${names.join(', ')}">${names.join(', ')}</span>`;
  }

  function combinedRecords() {
    const records = [];
    sales.forEach(s => {
      if (s.status === 'Voided') records.push({
        id: `void-${s.id}`, recordType: 'Void', reference: s.saleNo,
        dateLabel: s.createdAt ? new Date(s.createdAt).toLocaleString('en-PH') : shortDate(s.date),
        products: productSummary(s), amount: s.total, reason: s.voidReason, status: 'Voided', saleId: s.id
      });
      (s.refunds || []).forEach(r => records.push({
        id: `refund-${r.id}`, recordType: 'Refund', reference: s.saleNo,
        dateLabel: r.requestedAt ? new Date(r.requestedAt).toLocaleString('en-PH') : shortDate(s.date),
        products: esc(r.item || '—'), amount: r.amount, reason: r.reason, status: r.status, saleId: s.id
      }));
    });
    return records.sort((a, b) => new Date(b.dateLabel) - new Date(a.dateLabel));
  }

  function statusCell(s) {
    let html = `<span class="badge badge-${s.status.toLowerCase()}">${s.status}</span>`;
    if (s.status === 'Completed' && pendingFor(s.id)) html += `<span class="badge badge-pending">Refund requested</span>`;
    return html;
  }

  function tabSales(tab) {
    if (tab === 'discounts') return sales.filter(s => s.discount > 0);
    if (tab === 'refundvoid') return combinedRecords();
    return sales;
  }

  /* ---------- Rendering ---------- */
  function renderTabs() {
    $$('.tab').forEach(btn => {
      const t = btn.dataset.tab, n = tabSales(t).length;
      const active = t === state.tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active);
      btn.innerHTML = `${btn.textContent.replace(/\s*\d+$/, '')}${t === 'sales' ? '' : `<span class="count">${n}</span>`}`;
    });
  }

  function renderTable() {
    const cols = COLUMNS[state.tab];
    $('#tableTitle').textContent = TITLES[state.tab];
    $('#txHead').innerHTML = `<tr>${cols.map(c => `<th class="${c[2] || ''}">${c[0]}</th>`).join('')}</tr>`;

    const q = state.search.trim().toLowerCase();
    const rows = tabSales(state.tab).filter(row => {
      const searchable = state.tab === 'refundvoid'
        ? `${row.reference} ${row.recordType} ${row.reason || ''} ${row.products}`.toLowerCase()
        : `${row.saleNo} ${row.orderNo}`.toLowerCase();
      return (!q || searchable.includes(q)) &&
        (state.tab === 'refundvoid' || !state.payment || row.payment === state.payment);
    });

    $('#txBody').innerHTML = rows.map(row => {
      const id = state.tab === 'refundvoid' ? row.saleId : row.id;
      return `<tr tabindex="0" data-id="${id}" class="${String(id) === state.selected ? 'is-selected' : ''}">
        ${cols.map(c => `<td class="${c[2] || ''}" data-label="${c[0]}">${c[1](row)}</td>`).join('')}
      </tr>`;
    }).join('');

    const empty = $('#emptyMsg');
    empty.hidden = !loadError && rows.length > 0;
    empty.textContent = loadError || EMPTY[state.tab];
  }

  async function showTransactionDetails(id) {
    try {
      const sale = await api('GET', `/transactions/${id}`);
      const items = (sale.items || []).map(item => `
        <tr><td>${esc(item.name)}</td><td>${Number(item.qty)}</td><td>${peso(item.price)}</td><td>${peso(Number(item.qty) * Number(item.price))}</td></tr>`).join('');
      $('#detailsContent').innerHTML = `
        <dl class="details-grid">
          <div><dt>Sale #</dt><dd>${esc(sale.saleNo)}</dd></div>
          <div><dt>Order #</dt><dd>${esc(sale.orderNo)}</dd></div>
          <div><dt>Date &amp; Time</dt><dd>${sale.createdAt ? new Date(sale.createdAt).toLocaleString('en-PH') : esc(sale.date)}</dd></div>
          <div><dt>Payment</dt><dd>${esc(sale.payment)}</dd></div>
          <div><dt>Status</dt><dd>${esc(sale.status)}</dd></div>
          <div><dt>Customer</dt><dd>${esc(sale.customer || '—')}</dd></div>
        </dl>
        <div class="details-items"><table><thead><tr><th>Product</th><th>Qty</th><th>Unit Price</th><th>Amount</th></tr></thead><tbody>${items || '<tr><td colspan="4">No item details available.</td></tr>'}</tbody></table></div>
        <dl class="details-totals">
          <div><dt>Subtotal</dt><dd>${peso(sale.subtotal)}</dd></div>
          <div><dt>Discount</dt><dd>${peso(sale.discount)}</dd></div>
          <div><dt>Service Charge</dt><dd>${peso(sale.serviceCharge)}</dd></div>
          <div><dt>Total</dt><dd>${peso(sale.total)}</dd></div>
        </dl>
        ${sale.refunds?.length ? `<h4>Refund History</h4><ul>${sale.refunds.map(r => `<li>${esc(r.item)} — ${peso(r.amount)} — ${esc(r.status)} (${esc(r.reason)})</li>`).join('')}</ul>` : ''}
        ${sale.voidReason ? `<p><strong>Void reason:</strong> ${esc(sale.voidReason)}</p>` : ''}`;
      $('#detailsDialog').showModal();
    } catch (err) { toast(err.message); }
  }

  function fillSaleSelect(sel, list, keep) {
    sel.innerHTML = `<option value="">Select a sale</option>` +
      list.map(s => `<option value="${s.id}">${s.saleNo} · Order ${s.orderNo} · ${peso(total(s))}</option>`).join('');
    if (keep && list.some(s => s.id === keep)) sel.value = keep;
  }

  function renderForms() {
    const completed = sales.filter(s => s.status === 'Completed');
    fillSaleSelect($('#refundSale'), completed, $('#refundSale').value);
    fillSaleSelect($('#voidSale'), completed, $('#voidSale').value);
    renderItemSelect();

    const owner = isOwner();
    $('#refundApprover').value = owner ? currentUser().name : '';
    $('#refundApprover').placeholder = owner ? '' : 'Owner/Manager approval required';
    $('#btnApprove').disabled = !owner;
    $('#btnApprove').title = owner ? '' : 'Only an Owner/Manager can approve refunds';
    $('#btnVoid').disabled = !VOID_ROLES.includes(currentUser().role);
    $('#btnVoid').title = $('#btnVoid').disabled ? 'Only an Owner/Manager can void a sale' : '';
    renderPending();
  }

  function renderItemSelect(keepItem) {
    const sel = $('#refundItem');
    const sale = sales.find(s => s.id === $('#refundSale').value);
    if (!sale) {
      sel.innerHTML = '<option value="">Select a sale first</option>';
      sel.disabled = true;
      return;
    }
    sel.disabled = false;
    sel.innerHTML = '<option value="">Select an item</option>' +
      sale.items.map((i, idx) => `<option value="${idx}">${esc(i.name)} × ${i.qty}</option>`).join('') +
      '<option value="all">Whole order</option>';
    if (keepItem !== undefined) sel.value = keepItem;
  }

  function renderPending() {
    const list = refunds.filter(r => r.status === 'Pending');
    $('#pendingBox').hidden = list.length === 0;
    $('#pendingList').innerHTML = list.map(r => `
      <li>
        <span>${saleNo(r.saleId)} · ${peso(r.amount)}<small>${esc(r.reason)} · by ${esc(r.requestedBy)}</small></span>
        ${isOwner() ? `<button type="button" class="btn btn-soft" data-review="${r.id}">Review</button>` : ''}
      </li>`).join('');
  }

  function renderAll() { renderTabs(); renderTable(); renderForms(); }

  /* ---------- Feedback ---------- */
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
  }
  function showError(id, msg) { const e = $(id); e.textContent = msg; e.hidden = !msg; }
  function mark(el, bad) { el.classList.toggle('invalid', !!bad); return !bad; }

  function confirmAction(title, msg, okLabel) {
    const dlg = $('#confirmDialog');
    $('#confirmTitle').textContent = title;
    $('#confirmMsg').textContent = msg;
    $('#confirmOk').textContent = okLabel || 'Confirm';
    return new Promise(resolve => {
      dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'), { once: true });
      dlg.returnValue = 'cancel';
      dlg.showModal();
    });
  }

  /* ---------- Refund logic ---------- */
  function readRefundForm() {
    const saleEl = $('#refundSale'), itemEl = $('#refundItem'), amtEl = $('#refundAmount'), reasonEl = $('#refundReason');
    const sale = sales.find(s => s.id === saleEl.value);
    const amount = parseFloat(amtEl.value);
    const reason = reasonEl.value.trim();

    const okSale = mark(saleEl, !sale);
    const okItem = mark(itemEl, !itemEl.value);
    const okAmt = mark(amtEl, !(amount > 0) || (sale && amount > total(sale)));
    const okReason = mark(reasonEl, !reason);

    if (!(okSale && okItem && okAmt && okReason)) {
      let msg = 'Fill in all required fields.';
      if (sale && amount > total(sale)) msg = `Refund amount can't be more than the sale total (${peso(total(sale))}).`;
      else if (!(amount > 0) && amtEl.value) msg = 'Refund amount must be more than zero.';
      showError('#refundError', msg);
      return null;
    }
    showError('#refundError', '');
    const itemName = itemEl.value === 'all' ? 'Whole order' : sale.items[+itemEl.value].name;
    return { sale, amount, reason, item: itemName, itemReturned: $('#refundReturned').checked };
  }

  const refundBody = f => ({ item: f.item, amount: f.amount, reason: f.reason, itemReturned: f.itemReturned });

  function requestRefund() {
    const f = readRefundForm(); if (!f) return;
    if (pendingFor(f.sale.id)) { showError('#refundError', `Sale ${f.sale.saleNo} already has a pending refund request.`); return; }
    return run('#refundError', async () => {
      await api('POST', `/transactions/${f.sale.id}/refunds`, refundBody(f));
      clearRefundForm(); await refresh();
      toast(`Refund requested for ${f.sale.saleNo}. An Owner/Manager needs to approve it.`);
    });
  }

  async function approveRefund() {
    if (!isOwner()) { showError('#refundError', 'Only an Owner/Manager can approve refunds.'); return; }
    const f = readRefundForm(); if (!f) return;
    const ok = await confirmAction('Approve this refund?',
      `${peso(f.amount)} will be refunded for sale ${f.sale.saleNo}. The sale will be marked Refunded and ${f.itemReturned ? 'the item will be restocked' : 'the item will be recorded as waste'}.`,
      'Approve refund');
    if (!ok) return;

    return run('#refundError', async () => {
      let pending = pendingFor(f.sale.id);
      if (!pending) {   // Owner refunding directly: create the request, then approve it
        const created = await api('POST', `/transactions/${f.sale.id}/refunds`, refundBody(f));
        pending = created.pendingRefund;
      }
      const res = await api('POST', `/refunds/${pending.id}/approve`, refundBody(f));
      inventory(res.inventory.action, f.sale, res.inventory.item);
      clearRefundForm(); state.selected = f.sale.id; state.tab = 'refundvoid'; await refresh();
      toast(`Refund approved. ${f.sale.saleNo} is now marked Refunded.`);
    });
  }

  function clearRefundForm() {
    $('#refundForm').reset();
    $$('#refundForm .invalid').forEach(e => e.classList.remove('invalid'));
    showError('#refundError', '');
    renderItemSelect();
  }

  function reviewRequest(id) {
    const r = refunds.find(x => x.id === String(id)); if (!r) return;
    $('#refundSale').value = r.saleId;
    renderItemSelect();
    const sale = sales.find(s => s.id === r.saleId);
    const idx = sale.items.findIndex(i => i.name === r.item);
    $('#refundItem').value = r.item === 'Whole order' ? 'all' : String(idx);
    $('#refundAmount').value = r.amount;
    $('#refundReason').value = r.reason;
    $('#refundReturned').checked = r.itemReturned;
    state.selected = r.saleId; renderTable();
  }

  /* ---------- Void logic ---------- */
  async function voidSale() {
    if (!VOID_ROLES.includes(currentUser().role)) { showError('#voidError', 'Only an Owner/Manager can void a sale.'); return; }
    const saleEl = $('#voidSale'), reasonEl = $('#voidReason');
    const sale = sales.find(s => s.id === saleEl.value);
    const reason = reasonEl.value.trim();
    const okSale = mark(saleEl, !sale), okReason = mark(reasonEl, !reason);
    if (!(okSale && okReason)) { showError('#voidError', 'Choose a sale and enter a void reason.'); return; }
    showError('#voidError', '');

    const ok = await confirmAction('Void this sale?',
      `Sale ${sale.saleNo} (${peso(total(sale))}) will be marked Voided and its stock restored. This can't be undone.`, 'Void sale');
    if (!ok) return;

    return run('#voidError', async () => {
      const res = await api('POST', `/transactions/${sale.id}/void`, { reason });
      inventory(res.inventory.action, sale, res.inventory.item);
      $('#voidForm').reset(); state.selected = sale.id; state.tab = 'refundvoid'; await refresh();
      toast(`${sale.saleNo} voided.`);
    });
  }

  /* ---------- Table scrolling ---------- */
  // Scrolls the transaction table from the wheel / touchpad itself, so it keeps working even when another
  // script cancels the browser's default wheel action. Listens on window in the capture phase, but only acts
  // on events inside the table. At the top or bottom edge it does nothing, so the page scrolls as usual.
  // The event is not stopped, so other listeners (such as idle timers) still receive it.
  function wireTableScroll() {
    const wrap = $('.table-wrap');
    window.addEventListener('wheel', e => {
      if (!wrap.contains(e.target) || e.ctrlKey || e.shiftKey) return;   // ctrl = zoom, shift = sideways
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;              // sideways swipes stay native
      const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? wrap.clientHeight : 1;
      const dy = e.deltaY * unit;
      const room = dy < 0 ? wrap.scrollTop : wrap.scrollHeight - wrap.clientHeight - wrap.scrollTop;
      if (room < 1) return;
      e.preventDefault();                                                // prevents scrolling twice
      wrap.scrollBy({ top: dy, left: e.deltaX * unit, behavior: 'instant' });
    }, { capture: true, passive: false });
  }

  /* ---------- Events ---------- */
  function wire() {
    wireTableScroll();
    $$('.tab').forEach(b => b.addEventListener('click', () => { state.tab = b.dataset.tab; renderTabs(); renderTable(); }));

    $('#searchBox').addEventListener('input', e => { state.search = e.target.value; refresh(); });
    $('#paymentFilter').addEventListener('change', e => { state.payment = e.target.value; refresh(); });
    $('#monthFilter').addEventListener('change', e => {
      state.month = e.target.value; state.dateFrom = ''; state.dateTo = '';
      $('#dateFrom').value = ''; $('#dateTo').value = ''; refresh();
    });
    const onDateRangeChange = () => {
      state.month = ''; $('#monthFilter').value = '';
      state.dateFrom = $('#dateFrom').value; state.dateTo = $('#dateTo').value;
      if (state.dateFrom && state.dateTo && state.dateFrom > state.dateTo) {
        showError('#dateFilterError', 'The start date must be before the end date.'); return;
      }
      showError('#dateFilterError', ''); refresh();
    };
    $('#dateFrom').addEventListener('change', onDateRangeChange);
    $('#dateTo').addEventListener('change', onDateRangeChange);
    $('#clearDateFilter').addEventListener('click', () => {
      state.month = monthValue; state.dateFrom = ''; state.dateTo = '';
      $('#monthFilter').value = monthValue; $('#dateFrom').value = ''; $('#dateTo').value = '';
      showError('#dateFilterError', ''); refresh();
    });

    $('#txBody').addEventListener('click', e => {
      const view = e.target.closest('[data-details]');
      if (view) { e.stopImmediatePropagation(); showTransactionDetails(view.dataset.details); }
    });
    $('#closeDetails').addEventListener('click', () => $('#detailsDialog').close());

    const pick = row => {
      if (!row) return;
      state.selected = row.dataset.id; renderTable();
      const s = sales.find(x => x.id === state.selected);
      if (s && s.status === 'Completed') {
        $('#refundSale').value = s.id; renderItemSelect();
        $('#voidSale').value = s.id;
      }
    };
    $('#txBody').addEventListener('click', e => pick(e.target.closest('tr')));
    $('#txBody').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e.target.closest('tr')); } });

    $('#refundSale').addEventListener('change', () => { renderItemSelect(); $('#refundAmount').value = ''; });
    $('#refundItem').addEventListener('change', () => {
      const sale = sales.find(s => s.id === $('#refundSale').value), v = $('#refundItem').value;
      if (!sale || !v) return;
      $('#refundAmount').value = v === 'all' ? total(sale) : sale.items[+v].qty * sale.items[+v].price;
    });
    $('#btnRequest').addEventListener('click', requestRefund);
    $('#btnApprove').addEventListener('click', approveRefund);
    $('#pendingList').addEventListener('click', e => { const b = e.target.closest('[data-review]'); if (b) reviewRequest(b.dataset.review); });
    $('#btnVoid').addEventListener('click', voidSale);

    // Clear red outline once the user edits a field
    $$('input, select').forEach(el => el.addEventListener('input', () => el.classList.remove('invalid')));
  }

  /* ---------- Start ---------- */
  window.addEventListener('DOMContentLoaded', () => {
    // nav.js: checks the login, redirects if this role can't see Transactions,
    // adds the shared sidebar and starts the 10-minute auto-logout.
    if (!window.BBNav) { console.error('nav.js did not load. Check the script path in Transactions.html.'); return; }
    if (!BBNav.mount('tx')) return;
    wire(); renderAll(); refresh();
  });
})();
