// Expense and Product Costing Logic (new UI: modals for Add Expense / Add Product Costing)
(function () {
  'use strict';

  // Mount navigation sidebar
  const me = BBNav.mount('exp');
  if (!me) return;

  const money = n => '₱' + (+n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const num = v => parseFloat(String(v).replace(/[^0-9.]/g, '')) || 0;
  const $ = id => document.getElementById(id);
  const today = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila', month: 'short', day: 'numeric'
  }).format(new Date());
  $('todayPill').textContent = `Today: ${today}`;
  $('loggedInPill').textContent = `Logged in: ${me.role}`;

  // ---------- EXPENSE TRACKING (saved in the database through the API) ----------
  const API = BBAPI.base;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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

  // ---------- MODAL HELPERS ----------
  // Closing a modal only hides it. Clicking the backdrop does nothing; use a close control or Esc.
  // Data is cleared only after a successful save or when the user presses "Clear form".
  let openModal = null;
  let lastFocus = null;

  function showModal(wrap, focusId) {
    lastFocus = document.activeElement;
    wrap.hidden = false;
    openModal = wrap;
    document.body.style.overflow = 'hidden';
    const f = $(focusId);
    if (f) setTimeout(() => { if (!wrap.contains(document.activeElement)) f.focus(); }, 30);
  }
  function hideModal(wrap) {
    wrap.hidden = true;
    if (openModal === wrap) openModal = null;
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.querySelectorAll('.modal-wrap').forEach(wrap => {
    // Keep the modal open when its backdrop is tapped; close via its controls or Escape.
    wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => hideModal(wrap)));
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && openModal) hideModal(openModal);
  });

  function showError(el, msg) { el.textContent = msg; el.hidden = !msg; }

  // ---------- EXPENSES ----------
  let expenses = [];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const shortDate = iso => { const p = String(iso).split('-'); return p.length === 3 ? `${MONTHS[+p[1] - 1] || p[1]} ${+p[2]}` : iso; };
  const localISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const monthFilter = $('monthFilter');
  const yearFilter = $('yearFilter');
  const now = new Date();
  monthFilter.value = String(now.getMonth() + 1);
  yearFilter.value = String(now.getFullYear());
  let appliedMonth = `${yearFilter.value}-${String(monthFilter.value).padStart(2, '0')}`;

  let loadError = '';

  function filtered() {
    return expenses
      .filter(e => !appliedMonth || String(e.date).startsWith(appliedMonth))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }

  function renderKpis(list) {
    const total = list.reduce((s, e) => s + (+e.amount || 0), 0);
    $('kpiTotal').textContent = money(total);
    $('kpiTotalSub').textContent = list.length ? `${list.length} entr${list.length === 1 ? 'y' : 'ies'}` : 'No entries';
    // Ingredient cost = expenses recorded under Supplies
    const ing = list.filter(e => e.type === 'Supplies').reduce((s, e) => s + (+e.amount || 0), 0);
    $('kpiIng').textContent = money(ing);
    $('kpiIngSub').textContent = total ? `${Math.round(ing / total * 100)}% of expenses` : '\u00A0';
  }

  function renderExpenses() {
    const tbody = $('expenseTableBody');
    if (loadError) {
      tbody.innerHTML = `<tr><td class="empty" colspan="4">${esc(loadError)}</td></tr>`;
      renderKpis([]);
      return;
    }
    const list = filtered();
    renderKpis(list);
    if (!list.length) {
      tbody.innerHTML = `<tr><td class="empty" colspan="4">${expenses.length ? 'No expenses for this month.' : 'No expenses recorded yet.'}</td></tr>`;
      return;
    }
    tbody.innerHTML = list.map(item => `
      <tr>
        <td class="c-date">${esc(shortDate(item.date))}</td>
        <td class="c-type">${esc(item.type)}</td>
        <td class="c-desc">${esc(item.description)}</td>
        <td class="c-amt text-right">${money(item.amount)}</td>
      </tr>
    `).join('');
  }

  async function loadExpenses() {
    try {
      expenses = await api('GET', '/expenses');
      loadError = '';
    } catch (err) {
      loadError = err.message;
    }
    renderExpenses();
  }
  $('filterExpenseBtn').addEventListener('click', () => {
    const year = yearFilter.value.trim();
    if (!/^\d{4}$/.test(year) || Number(year) < 1900 || Number(year) > 9999) {
      yearFilter.setCustomValidity('Enter a year between 1900 and 9999.');
      yearFilter.reportValidity();
      return;
    }
    yearFilter.setCustomValidity('');
    appliedMonth = monthFilter.value
      ? `${year}-${String(monthFilter.value).padStart(2, '0')}`
      : `${year}-`;
    renderExpenses();
  });

  // --- Add Expense modal ---
  const expenseModal = $('expenseModal');
  const expenseForm = $('expenseForm');
  const expDateInput = $('expDate');
  expDateInput.value = localISO(new Date());

  $('openExpenseBtn').addEventListener('click', () => showModal(expenseModal, 'expAmount'));
  $('clearExpenseBtn').addEventListener('click', () => {
    expenseForm.reset();
    expDateInput.value = localISO(new Date());
    showError($('expenseError'), '');
  });

  expenseForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const amount = $('expAmount').value;
    const description = $('expDesc').value.trim();
    const date = expDateInput.value;
    if (!(+amount > 0)) return showError($('expenseError'), 'Enter an amount greater than 0.');
    if (!description) return showError($('expenseError'), 'Enter a description.');
    if (!date) return showError($('expenseError'), 'Pick a date.');
    showError($('expenseError'), '');

    const saveBtn = expenseForm.querySelector('button[type="submit"]');
    saveBtn.disabled = true;
    try {
      await api('POST', '/expenses', { type: $('expType').value, amount, description, date });
      // Saved successfully -> NOW it's safe to clear the draft.
      $('expAmount').value = '';
      $('expDesc').value = '';
      hideModal(expenseModal);
      monthFilter.value = String(Number(date.slice(5, 7)));
      yearFilter.value = date.slice(0, 4);
      appliedMonth = date.slice(0, 7);
      await loadExpenses();
    } catch (err) {
      // Keep everything the user typed; just tell them what went wrong.
      showError($('expenseError'), err.message);
    } finally {
      saveBtn.disabled = false;
    }
  });

  // ---------- COMPLETE MENU PRODUCT RECIPES ----------
  const recipes = {
    // === COFFEE ===
    'Caramel Latte': {
      category: 'Coffee',
      sellingPrice: 120,
      packingCost: 8,
      ingredients: [
        { name: 'Espresso beans', qty: '18 g', costPerUnit: 1.20, subtotal: 21.60 },
        { name: 'Fresh milk', qty: '150 ml', costPerUnit: 0.07, subtotal: 10.50 },
        { name: 'Caramel syrup', qty: '15 ml', costPerUnit: 0.30, subtotal: 4.50 }
      ]
    },
    'Cafe Latte': {
      category: 'Coffee',
      sellingPrice: 120,
      packingCost: 8,
      ingredients: [
        { name: 'Espresso beans', qty: '18 g', costPerUnit: 1.20, subtotal: 21.60 },
        { name: 'Fresh milk', qty: '180 ml', costPerUnit: 0.07, subtotal: 12.60 }
      ]
    },
    'Americano': {
      category: 'Coffee',
      sellingPrice: 80,
      packingCost: 8,
      ingredients: [
        { name: 'Espresso beans', qty: '18 g', costPerUnit: 1.20, subtotal: 21.60 },
        { name: 'Filtered water', qty: '200 ml', costPerUnit: 0.01, subtotal: 2.00 }
      ]
    },
    'Caramel Macchiato': {
      category: 'Coffee',
      sellingPrice: 130,
      packingCost: 8,
      ingredients: [
        { name: 'Espresso beans', qty: '18 g', costPerUnit: 1.20, subtotal: 21.60 },
        { name: 'Fresh milk', qty: '150 ml', costPerUnit: 0.07, subtotal: 10.50 },
        { name: 'Vanilla syrup', qty: '10 ml', costPerUnit: 0.30, subtotal: 3.00 },
        { name: 'Caramel drizzle', qty: '10 ml', costPerUnit: 0.40, subtotal: 4.00 }
      ]
    },
    'Caramelized Mocha': {
      category: 'Coffee',
      sellingPrice: 130,
      packingCost: 8,
      ingredients: [
        { name: 'Espresso beans', qty: '18 g', costPerUnit: 1.20, subtotal: 21.60 },
        { name: 'Fresh milk', qty: '150 ml', costPerUnit: 0.07, subtotal: 10.50 },
        { name: 'Dark chocolate sauce', qty: '20 ml', costPerUnit: 0.35, subtotal: 7.00 },
        { name: 'Caramel syrup', qty: '10 ml', costPerUnit: 0.30, subtotal: 3.00 }
      ]
    },
    'Dirty Matcha': {
      category: 'Coffee',
      sellingPrice: 130,
      packingCost: 8,
      ingredients: [
        { name: 'Espresso beans', qty: '18 g', costPerUnit: 1.20, subtotal: 21.60 },
        { name: 'Matcha powder', qty: '8 g', costPerUnit: 1.50, subtotal: 12.00 },
        { name: 'Fresh milk', qty: '150 ml', costPerUnit: 0.07, subtotal: 10.50 }
      ]
    },
    'Hazelnut Latte': {
      category: 'Coffee',
      sellingPrice: 120,
      packingCost: 8,
      ingredients: [
        { name: 'Espresso beans', qty: '18 g', costPerUnit: 1.20, subtotal: 21.60 },
        { name: 'Fresh milk', qty: '150 ml', costPerUnit: 0.07, subtotal: 10.50 },
        { name: 'Hazelnut syrup', qty: '15 ml', costPerUnit: 0.30, subtotal: 4.50 }
      ]
    },
    'Salted Caramel Latte': {
      category: 'Coffee',
      sellingPrice: 120,
      packingCost: 8,
      ingredients: [
        { name: 'Espresso beans', qty: '18 g', costPerUnit: 1.20, subtotal: 21.60 },
        { name: 'Fresh milk', qty: '150 ml', costPerUnit: 0.07, subtotal: 10.50 },
        { name: 'Salted caramel syrup', qty: '15 ml', costPerUnit: 0.35, subtotal: 5.25 }
      ]
    },
    'Spanish Latte': {
      category: 'Coffee',
      sellingPrice: 130,
      packingCost: 8,
      ingredients: [
        { name: 'Espresso beans', qty: '18 g', costPerUnit: 1.20, subtotal: 21.60 },
        { name: 'Fresh milk', qty: '140 ml', costPerUnit: 0.07, subtotal: 9.80 },
        { name: 'Condensed milk', qty: '30 ml', costPerUnit: 0.25, subtotal: 7.50 }
      ]
    },
    'Tres Leche Latte': {
      category: 'Coffee',
      sellingPrice: 130,
      packingCost: 8,
      ingredients: [
        { name: 'Espresso beans', qty: '18 g', costPerUnit: 1.20, subtotal: 21.60 },
        { name: 'Tres Leches milk blend', qty: '160 ml', costPerUnit: 0.12, subtotal: 19.20 }
      ]
    },
    'White Mocha Latte': {
      category: 'Coffee',
      sellingPrice: 130,
      packingCost: 8,
      ingredients: [
        { name: 'Espresso beans', qty: '18 g', costPerUnit: 1.20, subtotal: 21.60 },
        { name: 'Fresh milk', qty: '150 ml', costPerUnit: 0.07, subtotal: 10.50 },
        { name: 'White chocolate sauce', qty: '20 ml', costPerUnit: 0.40, subtotal: 8.00 }
      ]
    },
    'Biscoff Latte': {
      category: 'Coffee',
      sellingPrice: 165,
      packingCost: 8,
      ingredients: [
        { name: 'Espresso beans', qty: '18 g', costPerUnit: 1.20, subtotal: 21.60 },
        { name: 'Fresh milk', qty: '150 ml', costPerUnit: 0.07, subtotal: 10.50 },
        { name: 'Lotus Biscoff spread', qty: '25 g', costPerUnit: 0.60, subtotal: 15.00 },
        { name: 'Biscoff biscuit crush', qty: '1 pc', costPerUnit: 5.00, subtotal: 5.00 }
      ]
    },

    // === NON-COFFEE ===
    'Matcha Milk': {
      category: 'Non-Coffee',
      sellingPrice: 120,
      packingCost: 8,
      ingredients: [
        { name: 'Premium Matcha powder', qty: '10 g', costPerUnit: 1.50, subtotal: 15.00 },
        { name: 'Fresh milk', qty: '180 ml', costPerUnit: 0.07, subtotal: 12.60 },
        { name: 'Sugar syrup', qty: '15 ml', costPerUnit: 0.15, subtotal: 2.25 }
      ]
    },
    'Blueberry Milk': {
      category: 'Non-Coffee',
      sellingPrice: 110,
      packingCost: 8,
      ingredients: [
        { name: 'Fresh milk', qty: '180 ml', costPerUnit: 0.07, subtotal: 12.60 },
        { name: 'Blueberry fruit puree', qty: '30 ml', costPerUnit: 0.35, subtotal: 10.50 }
      ]
    },
    'Caramel Milk': {
      category: 'Non-Coffee',
      sellingPrice: 110,
      packingCost: 8,
      ingredients: [
        { name: 'Fresh milk', qty: '180 ml', costPerUnit: 0.07, subtotal: 12.60 },
        { name: 'Caramel syrup & drizzle', qty: '25 ml', costPerUnit: 0.30, subtotal: 7.50 }
      ]
    },
    'Chocolate Milk': {
      category: 'Non-Coffee',
      sellingPrice: 110,
      packingCost: 8,
      ingredients: [
        { name: 'Fresh milk', qty: '180 ml', costPerUnit: 0.07, subtotal: 12.60 },
        { name: 'Rich chocolate sauce', qty: '30 ml', costPerUnit: 0.35, subtotal: 10.50 }
      ]
    },
    'Strawberry Milk': {
      category: 'Non-Coffee',
      sellingPrice: 110,
      packingCost: 8,
      ingredients: [
        { name: 'Fresh milk', qty: '180 ml', costPerUnit: 0.07, subtotal: 12.60 },
        { name: 'Strawberry fruit puree', qty: '30 ml', costPerUnit: 0.35, subtotal: 10.50 }
      ]
    },
    'Oreo Milk': {
      category: 'Non-Coffee',
      sellingPrice: 110,
      packingCost: 8,
      ingredients: [
        { name: 'Fresh milk', qty: '180 ml', costPerUnit: 0.07, subtotal: 12.60 },
        { name: 'Vanilla syrup', qty: '15 ml', costPerUnit: 0.25, subtotal: 3.75 },
        { name: 'Crushed Oreo cookies', qty: '2 pcs', costPerUnit: 4.00, subtotal: 8.00 }
      ]
    },
    'Strawberry Matcha': {
      category: 'Non-Coffee',
      sellingPrice: 120,
      packingCost: 8,
      ingredients: [
        { name: 'Matcha powder', qty: '8 g', costPerUnit: 1.50, subtotal: 12.00 },
        { name: 'Fresh milk', qty: '150 ml', costPerUnit: 0.07, subtotal: 10.50 },
        { name: 'Strawberry fruit puree', qty: '30 ml', costPerUnit: 0.35, subtotal: 10.50 }
      ]
    },
    'Strawberry Cocoa': {
      category: 'Non-Coffee',
      sellingPrice: 120,
      packingCost: 8,
      ingredients: [
        { name: 'Cocoa blend', qty: '20 g', costPerUnit: 0.50, subtotal: 10.00 },
        { name: 'Fresh milk', qty: '150 ml', costPerUnit: 0.07, subtotal: 10.50 },
        { name: 'Strawberry puree', qty: '25 ml', costPerUnit: 0.35, subtotal: 8.75 }
      ]
    },
    'Milky Berry Oreo': {
      category: 'Non-Coffee',
      sellingPrice: 120,
      packingCost: 8,
      ingredients: [
        { name: 'Fresh milk', qty: '160 ml', costPerUnit: 0.07, subtotal: 11.20 },
        { name: 'Mixed berry puree', qty: '25 ml', costPerUnit: 0.40, subtotal: 10.00 },
        { name: 'Oreo crumb topping', qty: '1.5 pcs', costPerUnit: 4.00, subtotal: 6.00 }
      ]
    },

    // === REFRESHERS ===
    'Blueberry Fizz': {
      category: 'Refreshers',
      sellingPrice: 69,
      packingCost: 8,
      ingredients: [
        { name: 'Sparkling soda water', qty: '200 ml', costPerUnit: 0.04, subtotal: 8.00 },
        { name: 'Blueberry syrup', qty: '30 ml', costPerUnit: 0.25, subtotal: 7.50 },
        { name: 'Lemon slice & mint', qty: '1 serving', costPerUnit: 3.00, subtotal: 3.00 }
      ]
    },
    'Green Apple Fizz': {
      category: 'Refreshers',
      sellingPrice: 69,
      packingCost: 8,
      ingredients: [
        { name: 'Sparkling soda water', qty: '200 ml', costPerUnit: 0.04, subtotal: 8.00 },
        { name: 'Green apple syrup', qty: '30 ml', costPerUnit: 0.25, subtotal: 7.50 },
        { name: 'Lemon slice & mint', qty: '1 serving', costPerUnit: 3.00, subtotal: 3.00 }
      ]
    },
    'Lychee Fizz': {
      category: 'Refreshers',
      sellingPrice: 69,
      packingCost: 8,
      ingredients: [
        { name: 'Sparkling soda water', qty: '200 ml', costPerUnit: 0.04, subtotal: 8.00 },
        { name: 'Lychee syrup & fruit', qty: '30 ml', costPerUnit: 0.30, subtotal: 9.00 }
      ]
    },
    'Mango Fizz': {
      category: 'Refreshers',
      sellingPrice: 69,
      packingCost: 8,
      ingredients: [
        { name: 'Sparkling soda water', qty: '200 ml', costPerUnit: 0.04, subtotal: 8.00 },
        { name: 'Mango syrup & puree', qty: '30 ml', costPerUnit: 0.25, subtotal: 7.50 }
      ]
    },
    'Strawberry Fizz': {
      category: 'Refreshers',
      sellingPrice: 69,
      packingCost: 8,
      ingredients: [
        { name: 'Sparkling soda water', qty: '200 ml', costPerUnit: 0.04, subtotal: 8.00 },
        { name: 'Strawberry syrup & puree', qty: '30 ml', costPerUnit: 0.25, subtotal: 7.50 }
      ]
    },
    'Passion Fruit Fizz': {
      category: 'Refreshers',
      sellingPrice: 69,
      packingCost: 8,
      ingredients: [
        { name: 'Sparkling soda water', qty: '200 ml', costPerUnit: 0.04, subtotal: 8.00 },
        { name: 'Passion fruit concentrate', qty: '30 ml', costPerUnit: 0.30, subtotal: 9.00 }
      ]
    },
    'Mango Passion': {
      category: 'Refreshers',
      sellingPrice: 110,
      packingCost: 8,
      ingredients: [
        { name: 'Jasmine green tea base', qty: '180 ml', costPerUnit: 0.03, subtotal: 5.40 },
        { name: 'Mango puree', qty: '25 ml', costPerUnit: 0.30, subtotal: 7.50 },
        { name: 'Passion fruit seeds', qty: '15 ml', costPerUnit: 0.40, subtotal: 6.00 },
        { name: 'Nata de coco', qty: '30 g', costPerUnit: 0.15, subtotal: 4.50 }
      ]
    },
    'Paradise Coconut': {
      category: 'Refreshers',
      sellingPrice: 140,
      packingCost: 8,
      ingredients: [
        { name: 'Pure coconut water', qty: '180 ml', costPerUnit: 0.08, subtotal: 14.40 },
        { name: 'Coconut cream splash', qty: '30 ml', costPerUnit: 0.20, subtotal: 6.00 },
        { name: 'Tropical fruit syrup', qty: '20 ml', costPerUnit: 0.30, subtotal: 6.00 },
        { name: 'Coconut jelly bits', qty: '30 g', costPerUnit: 0.20, subtotal: 6.00 }
      ]
    },
    'Pink Berry Drink': {
      category: 'Refreshers',
      sellingPrice: 140,
      packingCost: 8,
      ingredients: [
        { name: 'Coconut milk', qty: '150 ml', costPerUnit: 0.08, subtotal: 12.00 },
        { name: 'Strawberry acai base', qty: '50 ml', costPerUnit: 0.30, subtotal: 15.00 },
        { name: 'Freeze-dried strawberries', qty: '5 g', costPerUnit: 1.00, subtotal: 5.00 }
      ]
    }
  };

  // Costings are read from the database. Import older browser-only costings once,
  // then remove that browser copy after the database confirms each save.
  const LEGACY_COSTING_KEY = 'bb_custom_recipes';
  function costingPayload(name, recipe) {
    return {
      productName: name,
      category: recipe.category,
      sellingPrice: recipe.sellingPrice,
      packingCost: recipe.packingCost,
      ingredients: recipe.ingredients.map(ingredient => {
        const match = String(ingredient.qty || '').match(/^([\d.]+)\s*(.*)$/);
        return {
          name: ingredient.name,
          quantity: ingredient.quantity ?? (match ? Number(match[1]) : 0),
          unit: ingredient.unit ?? (match ? match[2] : ''),
          costPerUnit: ingredient.costPerUnit
        };
      })
    };
  }
  function applySavedCosting(row) {
    recipes[row.productName] = {
      category: row.category,
      sellingPrice: Number(row.sellingPrice),
      packingCost: Number(row.packingCost),
      custom: true,
      ingredients: row.ingredients.map(ingredient => ({
        name: ingredient.name,
        qty: ingredient.qty,
        costPerUnit: Number(ingredient.costPerUnit),
        subtotal: Number(ingredient.subtotal)
      }))
    };
  }
  async function loadSavedCostings() {
    const saved = await api('GET', '/costings');
    const known = new Set(saved.map(row => row.productName.toLowerCase()));
    let migrationComplete = true;
    let legacy = {};
    try { legacy = JSON.parse(localStorage.getItem(LEGACY_COSTING_KEY) || '{}'); }
    catch { legacy = {}; }
    for (const [name, recipe] of Object.entries(legacy)) {
      if (known.has(name.toLowerCase())) continue;
      try {
        const row = await api('POST', '/costings', costingPayload(name, recipe));
        saved.push(row);
        known.add(name.toLowerCase());
      } catch (error) {
        migrationComplete = false;
        console.warn(`Could not migrate the saved costing for ${name}:`, error);
      }
    }
    if (migrationComplete) {
      try { localStorage.removeItem(LEGACY_COSTING_KEY); } catch { /* local storage may be unavailable */ }
    }
    saved.forEach(applySavedCosting);
  }

  const recipeIngTotal = r => r.ingredients.reduce((s, i) => s + i.subtotal, 0);
  const recipeCost = r => recipeIngTotal(r) + r.packingCost;
  let selectedCostingName = null;

  // ---------- Cost per drink table (dashboard) ----------
  function renderDrinks() {
    const names = Object.keys(recipes);
    $('drinkTableBody').innerHTML = names.map(n => {
      const r = recipes[n], cost = recipeCost(r);
      const pct = r.sellingPrice ? Math.round((r.sellingPrice - cost) / r.sellingPrice * 100) : 0;
      return `<tr data-product="${esc(n)}" tabindex="0" aria-selected="${n === selectedCostingName}"><td>${esc(n)}</td><td>${money(cost)}</td><td>${money(r.sellingPrice)}</td><td class="text-right">${pct}%</td></tr>`;
    }).join('');
    $('editCostingBtn').disabled = !selectedCostingName || !recipes[selectedCostingName];
    const avg = names.reduce((s, n) => s + recipeCost(recipes[n]), 0) / (names.length || 1);
    $('kpiAvg').textContent = money(avg);
    $('kpiAvgSub').textContent = `across ${names.length} drinks`;
  }

  // ---------- Tabs (tablet / phone show one panel at a time) ----------
  document.querySelectorAll('.chip[data-tab]').forEach(ch => ch.addEventListener('click', () => {
    document.querySelectorAll('.chip[data-tab]').forEach(c => c.classList.toggle('on', c === ch));
    $('panels').dataset.show = ch.dataset.tab;
  }));

  // ---------- Add Product Costing modal ----------
  const costingModal = $('costingModal');
  const costingForm = $('costingForm');
  const productSelect = $('productSelect');
  const ingList = $('ingList');
  const packingInput = $('packingCost');
  const priceInput = $('sellingPrice');
  const NEW = '__new';
  const categories = ['Coffee', 'Hot', 'Non-Coffee', 'Refreshers'];

  function populateProducts(selected) {
    productSelect.innerHTML = `<option value="${NEW}">＋ New product…</option>`;
    categories.forEach(cat => {
      const g = document.createElement('optgroup');
      g.label = cat;
      // "Hot" lists the same products as Coffee (plus any product saved under Hot)
      Object.keys(recipes).filter(n => recipes[n].category === cat || (cat === 'Hot' && recipes[n].category === 'Coffee')).forEach(n => {
        const o = document.createElement('option');
        o.value = n; o.textContent = `${n} (₱${recipes[n].sellingPrice})`;
        g.appendChild(o);
      });
      productSelect.appendChild(g);
    });
    productSelect.value = selected && (selected === NEW || recipes[selected]) ? selected : 'Caramel Latte';
  }

  function ingRowHTML(i = {}) {
    return `
      <div class="ing-row">
        <div class="form-group g-name"><label>Ingredient</label><input type="text" class="i-name" placeholder="e.g. Espresso beans" value="${esc(i.name || '')}"></div>
        <div class="form-group g-qty"><label>Qty Used</label><input type="number" class="i-qty" step="any" min="0" inputmode="decimal" placeholder="18" value="${esc(i.q ?? '')}"></div>
        <div class="form-group g-unit"><label>Unit</label><input type="text" class="i-unit" placeholder="g" value="${esc(i.unit || '')}"></div>
        <div class="form-group g-cost"><label>Cost / Unit</label><input type="number" class="i-cpu" step="any" min="0" inputmode="decimal" placeholder="1.20" value="${esc(i.cpu ?? '')}"></div>
        <div class="form-group g-sub"><label>Subtotal</label><div class="ing-sub">${money(0)}</div></div>
        <button type="button" class="ing-del" aria-label="Remove ingredient">&times;</button>
      </div>`;
  }
  function addIngRow(i) { ingList.insertAdjacentHTML('beforeend', ingRowHTML(i)); return ingList.lastElementChild; }

  function readIngredients() {
    return [...ingList.querySelectorAll('.ing-row')].map(r => {
      const q = num(r.querySelector('.i-qty').value), cpu = num(r.querySelector('.i-cpu').value);
      return {
        row: r, name: r.querySelector('.i-name').value.trim(), q, unit: r.querySelector('.i-unit').value.trim(),
        cpuRaw: r.querySelector('.i-cpu').value, costPerUnit: cpu, subtotal: Math.round(q * cpu * 100) / 100
      };
    });
  }
  function recalc() {
    const ings = readIngredients();
    ings.forEach(i => { i.row.querySelector('.ing-sub').textContent = money(i.subtotal); });
    const total = ings.reduce((s, i) => s + i.subtotal, 0) + num(packingInput.value);
    $('totalCost').value = money(total);
    $('margin').value = money(num(priceInput.value) - total);
  }

  // Fill the form from a saved product (or blank for "New product")
  function loadProduct(name) {
    ingList.innerHTML = '';
    showError($('costingError'), '');
    const isNew = name === NEW;
    $('newProdWrap').hidden = !isNew;
    if (isNew) {
      $('pcName').value = '';
      addIngRow();
      packingInput.value = money(8);
      priceInput.value = '';
    } else {
      const r = recipes[name];
      r.ingredients.forEach(i => {
        const m = String(i.qty).match(/^([\d.]+)\s*(.*)$/);
        addIngRow({ name: i.name, q: m ? m[1] : '', unit: m ? m[2] : '', cpu: i.costPerUnit });
      });
      packingInput.value = money(r.packingCost);
      priceInput.value = money(r.sellingPrice);
    }
    recalc();
  }

  productSelect.addEventListener('change', () => loadProduct(productSelect.value));
  $('addIngBtn').addEventListener('click', () => addIngRow().querySelector('.i-name').focus());
  ingList.addEventListener('input', recalc);
  ingList.addEventListener('click', e => {
    if (!e.target.closest('.ing-del')) return;
    e.target.closest('.ing-row').remove();
    if (!ingList.children.length) addIngRow();
    recalc();
  });
  [packingInput, priceInput].forEach(i => i.addEventListener('input', recalc));
  $('clearCostingBtn').addEventListener('click', () => loadProduct(productSelect.value));

  // Add starts a new costing; Edit loads the selected row into the same form.
  $('openCostingBtn').addEventListener('click', () => {
    $('costingModalTitle').textContent = 'Add Product Costing';
    $('saveCostingBtn').textContent = 'Save Costing';
    productSelect.disabled = false;
    populateProducts(NEW);
    loadProduct(NEW);
    showModal(costingModal, 'productSelect');
  });
  $('editCostingBtn').addEventListener('click', () => {
    const name = selectedCostingName;
    if (!name || !recipes[name]) return;
    $('costingModalTitle').textContent = `Edit Product Costing: ${name}`;
    $('saveCostingBtn').textContent = 'Save Changes';
    populateProducts(name);
    productSelect.disabled = true;
    loadProduct(name);
    showModal(costingModal, 'packingCost');
  });
  $('drinkTableBody').addEventListener('click', e => {
    const row = e.target.closest('tr[data-product]');
    if (!row) return;
    selectedCostingName = row.dataset.product;
    renderDrinks();
  });
  $('drinkTableBody').addEventListener('keydown', e => {
    const row = e.target.closest('tr[data-product]');
    if (!row || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    selectedCostingName = row.dataset.product;
    renderDrinks();
  });
  costingForm.addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('costingError');
    const isNew = productSelect.value === NEW;
    const name = isNew ? $('pcName').value.trim() : productSelect.value;
    const price = num(priceInput.value);
    const ings = readIngredients().filter(i => i.name || i.q || i.cpuRaw !== '');
    if (!name) return showError(err, 'Enter the product name.');
    if (isNew && Object.keys(recipes).some(k => k.toLowerCase() === name.toLowerCase())) return showError(err, `"${name}" already has a costing. Pick it from the list instead.`);
    if (!(price > 0)) return showError(err, 'Enter a selling price greater than 0.');
    if (!ings.length) return showError(err, 'Add at least one ingredient.');
    if (ings.some(i => !i.name || !(i.q > 0) || i.cpuRaw === '')) return showError(err, 'Every ingredient needs a name, a quantity and a cost per unit.');
    showError(err, '');

    const saveButton = $('saveCostingBtn');
    saveButton.disabled = true;
    try {
      const saved = await api('POST', '/costings', {
        productName: name,
        category: isNew ? $('pcCategory').value : recipes[name].category,
        sellingPrice: price,
        packingCost: num(packingInput.value),
        ingredients: ings.map(i => ({ name: i.name, quantity: i.q, unit: i.unit, costPerUnit: i.costPerUnit }))
      });
      applySavedCosting(saved);
      populateProducts(name);
      loadProduct(name);
      productSelect.disabled = false;
      $('costingModalTitle').textContent = 'Add Product Costing';
      $('saveCostingBtn').textContent = 'Save Costing';
      selectedCostingName = name;
      renderDrinks();
      hideModal(costingModal);
      BBDialog.notify('Costing saved', `Product costing for ${name} saved to the database.`);
    } catch (error) {
      showError(err, error.message);
    } finally {
      saveButton.disabled = false;
    }
  });

  // Init renders
  loadExpenses();
  loadSavedCostings().then(() => {
    renderDrinks();
    populateProducts('Caramel Latte');
    loadProduct('Caramel Latte');
  }).catch(error => {
    console.error('Could not load product costings:', error);
    renderDrinks();
    populateProducts('Caramel Latte');
    loadProduct('Caramel Latte');
  });
  window.setInterval(() => {
    if (document.hidden || openModal) return;
    loadExpenses();
    loadSavedCostings().catch(() => {});
  }, 30000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      loadExpenses();
      if (!openModal) loadSavedCostings().catch(() => {});
    }
  });
})();
