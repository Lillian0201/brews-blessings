// POS reads its catalog and orders from the same API/database as Dashboard and Transactions.
const DISCOUNT_RATE = 0.20;

// Logo comes from images.js (same logo as the UI/UX design).
const LOGO_SRC = typeof BRAND_LOGO !== "undefined" ? BRAND_LOGO : "logo.png";

let activeCategory = "coffee", cart = [], currentProduct = null, currentOptions = {};
let orders = [], catalog = [], catalogByName = new Map();
let inventoryItems = [], stockAlerts = [];
let filter = "All", toastTimer = null;

const $ = id => document.getElementById(id);
const isPhone = () => window.innerWidth <= 699;

const money = n => {
  n = Number(n) || 0;
  return "₱" + (Number.isInteger(n) ? n.toLocaleString("en-PH") :
    n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
};
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtNo = n => {
  const value = String(n);
  return /^\d+$/.test(value) ? `#${value.padStart(4, "0")}` : value.replace(/^BB-/, "#");
};
const timeOf = iso => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const dateTimeOf = iso => `${new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}, ${timeOf(iso)}`;
const dayOf = iso => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

async function api(method, path, body) {
  let response;
  try {
    response = await BBAPI.fetch(BBAPI.base + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new Error("Can't reach the server. Check that the API is running and try again.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.detail || `Server error (${response.status}).`);
  return data;
}

const getOrders = () => orders;
const currentNumber = () => "New order";

function normalizeCatalog(products) {
  const aliases = new Map([
    ["caramelizedmocha", "caramelizedmochalatte"],
    ["treslechelatte", "treslecheslatte"]
  ]);
  const templateByName = new Map(MENU.map(product => [product.name.toLowerCase().replace(/[^a-z0-9]/g, ""), product]));
  const normalized = products.map(product => {
    const key = product.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    const template = templateByName.get(key) || templateByName.get(aliases.get(key)) || null;
    const cat = { Coffee: "coffee", "Non-Coffee": "noncoffee", Refreshers: "refreshers" }[product.category];
    if (!cat) return null;
    return {
      id: String(product.id), productId: Number(product.id), cat, name: product.name,
      baseName: product.name, emoji: template?.emoji || "🥤",
      prices: { ...product.prices }, hotPrice: product.hotPrice,
      isHot: false, templateId: template?.id || null, productImage: product.productImage || null,
      stockAvailable: product.stockAvailable !== false, stockQuantity: product.stockQuantity
    };
  }).filter(Boolean);
  const hot = normalized.filter(product => product.cat === "coffee" && product.hotPrice != null).map(product => ({
    ...product, id: `hot-${product.id}`, cat: "hot", name: `${product.name} (Hot)`,
    prices: { Hot: product.hotPrice }, isHot: true
  }));
  catalog = [...normalized, ...hot];
  catalogByName = new Map(normalized.map(product => [product.name.toLowerCase(), product]));
  ALL_PRODUCTS = catalog;
}

function normalizeOrder(row, details = null) {
  const source = details || row;
  const items = (source.items || []).map(item => {
    const template = catalogByName.get(String(item.name).toLowerCase());
    const customization = item.customization || "";
    const option = (label, fallback) => {
      const match = customization.match(new RegExp(`(?:^| · )${label} ([^·]+)`));
      return match ? match[1].trim() : fallback;
    };
    const size = option("(Classic|Grandeur|Hot)", template?.isHot ? "Hot" : "Classic");
    return {
      name: item.name, qty: Number(item.qty), unitPrice: Number(item.price),
      emoji: template?.emoji || "🥤", productId: template?.productId,
      options: { size, shots: option("(No Shot|1 Shot|2 Shots)", "No Shot"),
        sweetness: option("Sweetness", ""), ice: option("(Regular ice|Less ice|No ice|Extra ice)", "") }
    };
  });
  return {
    id: String(row.id), orderNumber: String(row.orderNumber), customer: row.customer,
    createdAt: row.createdAt, status: row.status, items,
    subtotal: items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0),
    discount: Number(source.discount || 0), discountNote: source.discountNote || "",
    discountType: Number(source.discount || 0) <= 0 ? "none" : /pwd/i.test(source.discountNote || "") ? "pwd" : "senior",
    total: Number(row.total), paymentMethod: source.payment || "Cash",
    tendered: Number(source.tendered || 0), change: Math.max(0, Number(source.tendered || 0) - Number(row.total)),
    cancelReason: source.cancelReason || ""
  };
}

async function loadCatalog() {
  // Load product data without large image payloads so the menu becomes usable first.
  const products = await api("GET", "/products?available=true");
  normalizeCatalog(products);
  renderCategories();
  renderProducts();

  // Database images replace the lightweight local menu photos when they arrive.
  api("GET", "/products?available=true&include_images=true").then(rows => {
    const images = new Map(rows.filter(row => row.productImage).map(row => [String(row.id), row.productImage]));
    let changed = false;
    catalog = catalog.map(product => {
      const image = images.get(String(product.productId));
      if (!image) return product;
      changed = true;
      return { ...product, productImage: image };
    });
    if (changed) {
      ALL_PRODUCTS = catalog;
      renderProducts();
    }
  }).catch(error => console.warn("Could not load saved product images:", error));
}

async function refreshOrders() {
  const rows = await api("GET", "/orders");
  orders = rows.map(row => normalizeOrder(row));
  updatePendingCount();
  if (!$("ordersView").classList.contains("hidden")) renderOrders();
}

function showToast(msg) {
  const t = $("toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2400);
}
const openModal = id => $(id).classList.remove("hidden");
const closeModal = id => $(id).classList.add("hidden");


// Login check + shared sidebar. Returns false when the user is not logged in.
function mountShell() {
  if (!window.BBNav) { console.warn("BBNav not loaded. Check the ../nav.js path."); return true; }
  const me = BBNav.mount("orders");
  if (!me) return false;
  window.BB_ME = me;
  return true;
}

/* ---------- Menu ---------- */
function renderCategories() {
  $("categories").innerHTML = CATEGORIES.map(c =>
    `<button type="button" class="pill ${c.id === activeCategory ? "active" : ""}" data-category="${c.id}">${esc(c.id === "hot" ? "Hot" : c.label)}</button>`).join("");
}
function renderProducts() {
  const list = ALL_PRODUCTS.filter(p => p.cat === activeCategory);
  $("products").innerHTML = list.map(p => {
    const min = Math.min(...Object.values(p.prices));
    const price = money(min);
    const photo = p.productImage || (typeof PRODUCT_IMAGES !== "undefined" ? (PRODUCT_IMAGES[p.templateId] || null) : null);
    const thumb = photo ? `<img src="${esc(photo)}" alt="${esc(p.name)}" loading="lazy" decoding="async">` : `<span aria-hidden="true">${esc(p.emoji)}</span>`;
    const outOfStock = p.stockAvailable === false;
    return `<button type="button" class="card${outOfStock ? " out-of-stock" : ""}" data-product="${esc(p.id)}" ${outOfStock ? "disabled aria-label=\"" + esc(p.name) + " is out of stock\"" : ""}>
      <span class="card-info"><span class="card-name">${esc(p.name)}</span>
        <span class="card-foot"><span class="card-price">${outOfStock ? "Out of stock" : price}</span></span></span>
      <span class="thumb">${thumb}</span></button>`;
  }).join("") || `<div class="empty">No drinks in this category.</div>`;
}
const findProduct = id => ALL_PRODUCTS.find(p => p.id === id);
const defaultOptions = p => ({ size: p.isHot ? "Hot" : "Classic", shots: "No Shot", ice: p.isHot ? "" : "Regular ice", sweetness: "100%" });

function openCustomize(id) {
  const p = findProduct(id); if (!p) return;
  if (p.stockAvailable === false) { showToast(`${p.name} is out of stock.`); return; }
  currentProduct = p; currentOptions = defaultOptions(p);
  $("customTitle").textContent = p.name;
  $("customSubtitle").textContent = p.isHot ? "Served hot." : "Choose size and preferences.";
  renderOptions(); openModal("customModal");
}
function group(title, key, values) {
  return `<div><label>${esc(title)}</label><div class="choices">${values.map(v =>
    `<button type="button" class="choice ${currentOptions[key] === v.value ? "active" : ""}" data-key="${key}" data-value="${esc(v.value)}">${esc(v.label)}</button>`).join("")}</div></div>`;
}
function renderOptions() {
  const p = currentProduct; let h = "";
  if (!p.isHot) h += group("Size", "size", SIZES.map(v => ({ value: v, label: v })));
  if (p.isHot || p.cat === "coffee") h += group("Espresso shots", "shots", SHOTS.map(v => ({ value: v, label: v })));
  if (!p.isHot) h += group("Ice level", "ice", ICE.map(v => ({ value: v, label: v })));
  h += group("Sweetness", "sweetness", SWEETNESS);
  $("customOptions").innerHTML = h;
  $("customPrice").textContent = money(p.prices[currentOptions.size] || 0);
}
function addCustomized() {
  const p = currentProduct; if (!p) return;
  const same = cart.find(i => i.productId === p.id && JSON.stringify(i.options) === JSON.stringify(currentOptions));
  if (same) same.qty++;
  else cart.push({
    id: `c-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`, productId: p.productId, name: p.name, category: p.cat,
    emoji: p.emoji, options: { ...currentOptions }, unitPrice: Number(p.prices[currentOptions.size] || 0), qty: 1
  });
  closeModal("customModal"); renderCart(); showToast(`${p.name} added.`);
}

/* ---------- Cart / totals ---------- */
const optionText = o => [o.size, o.shots && o.shots !== "No Shot" ? o.shots : "", o.ice, o.sweetness ? `${o.sweetness} sweet` : ""].filter(Boolean).join(", ");

function totals() {
  const subtotal = cart.reduce((s, i) => s + i.unitPrice * i.qty, 0);
  const type = $("discountType").value;
  const discount = type === "senior" || type === "pwd" ? subtotal * DISCOUNT_RATE : 0;
  return { subtotal, discount, type, total: Math.max(0, subtotal - discount) };
}
function renderCart() {
  const el = $("cartItems");
  el.innerHTML = cart.length ? cart.map(i => `
    <div class="line"><div class="line-top"><span>${esc(i.emoji)} ${esc(i.name)}</span>
      <span class="qty"><button type="button" data-minus="${i.id}" aria-label="Less">−</button><b>${i.qty}</b><button type="button" data-plus="${i.id}" aria-label="More">+</button></span></div>
      <small>${esc(optionText(i.options))}</small>
      <div class="line-top"><span class="line-price">${money(i.unitPrice * i.qty)}</span><button type="button" class="qty rm" data-remove="${i.id}">Remove</button></div></div>`).join("")
    : `<div class="cart-empty">Tap a drink to start an order.</div>`;
  updateTotals();
}
function updateTotals() {
  const t = totals(), n = cart.reduce((s, i) => s + i.qty, 0);
  $("totalAmount").textContent = money(t.total);
  $("payBtn").textContent = `Pay now${cart.length ? " · " + money(t.total) : ""}`;
  $("payBtn").disabled = cart.length === 0;
  $("discountPct").textContent = t.discount > 0 ? `${DISCOUNT_RATE * 100}%  (−${money(t.discount)})` : "0%";
  $("discountNote").textContent = t.type === "senior" ? "Senior Citizen discount applied. It is fixed at 20%."
    : t.type === "pwd" ? "PWD discount applied. It is fixed at 20%."
      : "Pick Senior Citizen or PWD to apply the fixed 20% discount.";
  $("cartBar").classList.toggle("hidden", n === 0);
  $("cartBarText").textContent = cart.length ? `${cart[0].name} ×${cart[0].qty}${cart.length > 1 ? ` +${cart.length - 1} more` : ""}` : "";
  $("cartBarTotal").textContent = money(t.total);
  $("viewCartBtn").textContent = `View cart · Pay ${money(t.total)}`;
}
function changeQty(id, d) {
  const i = cart.find(x => x.id === id); if (!i) return;
  i.qty += d; if (i.qty <= 0) cart = cart.filter(x => x.id !== id);
  renderCart();
}
/* ---------- Stock alerts -> Inventory ---------- */
const stockBadge = item => {
  const out = item.status === "Out-of-Stock";
  const label = out ? "Out of stock" : "Low stock";
  return `<span class="badge ${out ? "out-of-stock" : "low-stock"}">${label}</span>`;
};
function showInventory(selected) {
  $("inventoryList").innerHTML = stockAlerts.length
    ? stockAlerts.map((item, i) =>
      `<div class="stock-row ${i === selected ? "selected" : ""}"><b>${esc(item.name)}</b><span class="stock-meta"><small>Remaining: ${esc(item.remaining)} ${esc(item.unit)}</small>${stockBadge(item)}</span></div>`).join("")
    : `<p class="hint">No low or out-of-stock inventory items.</p>`;
  closeModal("stockModal");
  showView("inventory");
}
function renderStockAlerts() {
  const low = stockAlerts.filter(item => item.status === "Low-Stock").length;
  const out = stockAlerts.length - low;
  $("stockSummary").innerHTML = `<span class="stock-total">${stockAlerts.length} alerts</span><span class="badge low-stock">Low stock: ${low}</span><span class="badge out-of-stock">Out of stock: ${out}</span>`;
  document.querySelectorAll(".stock-count").forEach(b => b.textContent = stockAlerts.length);
  $("stockList").innerHTML = stockAlerts.map((item, i) =>
    `<button type="button" class="stock-row" data-stock="${i}"><span class="stock-item-name"><b>${esc(item.name)}</b><small>Remaining: ${esc(item.remaining)} ${esc(item.unit)}</small></span><span class="stock-end">${stockBadge(item)} ›</span></button>`).join("")
    || `<p class="hint">No stock alerts.</p>`;
}
async function refreshStockAlerts() {
  inventoryItems = await api("GET", "/inventory");
  stockAlerts = inventoryItems.filter(item => item.status === "Low-Stock" || item.status === "Out-of-Stock");
  renderStockAlerts();
}
function setupStock() {
  renderStockAlerts();
  document.querySelectorAll("[data-open-stock]").forEach(b => b.addEventListener("click", async () => {
    openModal("stockModal");
    try { await refreshStockAlerts(); }
    catch (error) { $("stockList").innerHTML = `<p class="hint">${esc(error.message)}</p>`; }
  }));
  $("stockList").addEventListener("click", e => { const b = e.target.closest("[data-stock]"); if (b) showInventory(Number(b.dataset.stock)); });
  $("invBack").addEventListener("click", () => showView("pos"));
  refreshStockAlerts().catch(error => {
    $("stockList").innerHTML = `<p class="hint">${esc(error.message)}</p>`;
  });
}
function updateHeader() {
  const label = currentNumber();
  $("orderNumber").textContent = `Order ${fmtNo(label)}`;
  $("phoneTitle").textContent = "New order";
}
function resetOrder() {
  cart = [];
  $("customerName").value = ""; $("customerName").classList.remove("invalid"); $("discountType").value = "none"; $("panelError").textContent = "";
  $("orderPanel").classList.remove("open");
  renderCart(); updateHeader();
}

/* ---------- Saving orders ---------- */
// A cart is only a draft. Once it is PAID it is saved as Pending.
// Pending orders can NOT be edited: view them, then mark them Completed or Cancelled. Both of those are final.
let confirmAction = null;
function askConfirm(title, text, yesLabel, danger, action) {
  confirmAction = action;
  $("confirmTitle").textContent = title;
  $("confirmText").textContent = text;
  $("confirmYes").textContent = yesLabel;
  $("confirmYes").className = `btn ${danger ? "danger" : "primary"}`;
  openModal("confirmModal");
  $("confirmNo").focus();
}
function completeById(id) {
  const o = getOrders().find(x => String(x.id) === String(id)); if (!o) return;
  askConfirm("Complete order?", `Mark order ${fmtNo(o.orderNumber)} (${o.customer}) as Completed?`, "Yes, complete", false, () => {
    updateOrderStatus(id, "Completed");
  });
}
async function updateOrderStatus(id, status, reason = "") {
  try {
    await api("PATCH", `/orders/${id}/status`, { status, ...(reason ? { reason } : {}) });
    await Promise.all([refreshOrders(), loadCatalog(), refreshStockAlerts()]);
    closeModal("detailsModal");
    closeModal("confirmModal");
    showToast(status === "Completed" ? "Order completed." : "Order cancelled and stock restored.");
  } catch (error) { showToast(error.message); }
}

function cancelById(id) {
  const o = getOrders().find(x => String(x.id) === String(id)); if (!o) return;
  askConfirm("Cancel order?", `Cancel order ${fmtNo(o.orderNumber)} (${o.customer})? The stock used by the order will be restored.`, "Yes, cancel order", true, async () => {
    closeModal("confirmModal");
    const fields = await BBDialog.form("Cancel order", [
      { key: "reason", label: "Reason for cancellation", required: true, placeholder: "Enter a reason" }
    ], { okText: "Cancel order", message: `Order ${fmtNo(o.orderNumber)} will be cancelled.` });
    if (!fields || !fields.reason.trim()) return;
    await updateOrderStatus(id, "Cancelled", fields.reason.trim());
  });
}

// A customer name is required before payment.
function hasCustomer() {
  const field = $("customerName");
  if (field.value.trim()) return true;
  $("panelError").textContent = "Please enter the customer name to continue.";
  field.classList.add("invalid");
  field.focus();
  return false;
}
function onPayClick() {
  $("panelError").textContent = "";
  if (!cart.length) return;
  if (!hasCustomer()) return;
  openPayment();
}

/* ---------- Payment ---------- */
function openPayment() {
  const t = totals();
  $("payCustomer").textContent = `${$("customerName").value.trim() || "Walk-in"} · Order ${fmtNo(currentNumber())}`;
  $("payLines").innerHTML = cart.map(i => `<div class="row"><span>${esc(i.name)} ×${i.qty}</span><span>${money(i.unitPrice * i.qty)}</span></div>`).join("") +
    (t.discount ? `<div class="row"><span>${t.type === "senior" ? "Senior" : "PWD"} discount (20%)</span><span>−${money(t.discount)}</span></div>` : "");
  $("payTotal").textContent = money(t.total);
  $("payAmount").value = "";
  openModal("paymentModal"); updatePay();
}
const tendered = () => Math.max(0, Number($("payAmount").value.replace(/[^\d.]/g, "")) || 0);
function updatePay() {
  const paid = tendered(), diff = paid - totals().total;
  $("payChange").textContent = diff >= 0 ? money(diff) : `Short ${money(-diff)}`;
  $("payChange").parentElement.classList.toggle("short", diff < 0);
  $("confirmPayBtn").disabled = diff < 0;
  $("confirmPayBtn").textContent = isPhone() && diff >= 0 ? `Pay now · Change ${money(diff)}` : "Pay now";
}
async function confirmPayment() {
  const t = totals(), paid = tendered();
  if (paid < t.total || !hasCustomer()) return;
  const button = $("confirmPayBtn");
  button.disabled = true;
  try {
    const created = await api("POST", "/orders", {
      items: cart.map(item => ({
        productId: item.productId, qty: item.qty, price: item.unitPrice,
        size: item.options.size, shots: item.options.shots,
        sweetness: item.options.sweetness, ice: item.options.ice
      })),
      discountPercent: t.type === "none" ? 0 : DISCOUNT_RATE * 100,
      discountNote: t.type === "senior" ? "Senior Citizen" : t.type === "pwd" ? "PWD" : "",
      payment: "Cash", tendered: paid, customer: $("customerName").value.trim()
    });
    await refreshOrders();
    closeModal("paymentModal");
    resetOrder();
    try {
      const details = await api("GET", `/orders/${created.id}`);
      showDetails(normalizeOrder(details, details), true);
    } catch {
      showToast(`Order ${fmtNo(created.orderNumber)} saved to the database.`);
    }
  } catch (error) {
    $("panelError").textContent = error.message;
    button.disabled = false;
  }
}

/* ---------- Orders view ---------- */
function showView(name) {
  $("ordersView").classList.toggle("hidden", name !== "orders");
  if (name !== "orders") {
    const inv = name === "inventory";
    $("posView").classList.toggle("hidden", inv);
    $("inventoryView").classList.toggle("hidden", !inv);
  }
  if (name === "orders") {
    $("ordersTable").innerHTML = '<p class="empty">Loading orders…</p>';
    refreshOrders().catch(error => { $("ordersTable").innerHTML = `<p class="empty">${esc(error.message)}</p>`; });
  }
}
function itemsText(o) {
  const f = (o.items || [])[0]; if (!f) return "—";
  return `${f.name} ×${f.qty}${o.items.length > 1 ? ` +${o.items.length - 1} more` : ""}`;
}
function updatePendingCount() {
  const count = getOrders().filter(o => o.status === "Pending").length;
  document.querySelectorAll("#pendingCount").forEach(el => { el.textContent = count; });
}
function renderOrders() {
  const q = $("orderSearch").value.trim().toLowerCase(), day = $("orderDate").value;
  const base = getOrders().filter(o => (!day || dayOf(o.createdAt) === day) && (!q ||
    String(o.orderNumber).toLowerCase().includes(q) || String(o.customer).toLowerCase().includes(q) ||
    (o.items || []).some(i => i.name.toLowerCase().includes(q))));
  const count = s => s === "All" ? base.length : base.filter(o => o.status === s).length;
  $("orderFilters").innerHTML = ["All", "Pending", "Completed", "Cancelled"].map(s =>
    `<button type="button" class="pill ${filter === s ? "active" : ""}" data-filter="${s}">${s} (${count(s)})</button>`).join("");
  const rows = base.filter(o => filter === "All" || o.status === filter);
  if (!rows.length) {
    $("ordersTable").innerHTML = `<div class="empty">No orders found.</div>`; $("ordersCards").innerHTML = ""; return;
  }
  $("ordersTable").innerHTML = `<table><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Time</th><th>Status</th><th>Action</th></tr></thead><tbody>` +
    rows.map(o => `<tr><td>${esc(fmtNo(o.orderNumber))}</td><td>${esc(o.customer)}</td><td>${esc(itemsText(o))}</td><td>${money(o.total)}</td><td>${timeOf(o.createdAt)}</td>
      <td><span class="status ${o.status}">${o.status}</span></td><td>${o.status === "Pending"
        ? `<button class="mini" data-view="${o.id}">View</button> <button class="mini done" data-complete="${o.id}">Complete</button> <button class="mini red" data-cancel="${o.id}">Cancel</button>`
        : `<button class="link" data-view="${o.id}">View details</button>`}</td></tr>`).join("") + `</tbody></table>`;
  $("ordersCards").innerHTML = rows.map(o => `<button type="button" class="ocard" data-view="${o.id}">
    <span><b>${esc(fmtNo(o.orderNumber))} ${esc(o.customer)}</b><small>${esc(itemsText(o))} · ${timeOf(o.createdAt)}</small></span><span class="status ${o.status}">${o.status}</span></button>`).join("");
}
function showDetails(o, paid) {
  $("detailsTitle").textContent = paid ? "Payment successful" : `Order ${fmtNo(o.orderNumber)}`;
  const label = { none: "", senior: "Senior discount (20%)", pwd: "PWD discount (20%)" }[o.discountType] || "";
  $("detailsContent").innerHTML = `
    <p class="hint">${esc(fmtNo(o.orderNumber))} · ${esc(o.customer)} · <span class="status ${o.status}">${o.status}</span></p>
    <div class="receipt-line"><span>Date and time</span><b>${o.createdAt ? dateTimeOf(o.createdAt) : "—"}</b></div>
    ${(o.items || []).map(i => `<div class="receipt-line"><span>${i.qty} × ${esc(i.name)}<br><small class="hint">${esc(optionText(i.options || {}))}</small></span><b>${money(i.unitPrice * i.qty)}</b></div>`).join("")}
    ${o.discount ? `<div class="receipt-line"><span>${label}</span><b>−${money(o.discount)}</b></div>` : ""}
    <div class="receipt-line" style="font-size:15px"><b>Total</b><b>${money(o.total)}</b></div>
    ${o.tendered ? `<div class="receipt-line"><span>${esc(o.paymentMethod)} received</span><b>${money(o.tendered)}</b></div><div class="receipt-line"><span>Change</span><b>${money(o.change)}</b></div>` : ""}
    ${o.refund ? `<div class="receipt-line"><span>Refund to customer</span><b>${money(o.refund)}</b></div>` : ""}
    ${o.status === "Pending" && !paid ? `<div class="gap detail-actions"><button class="btn primary" data-complete="${o.id}" type="button">Complete</button><button class="btn danger-line" data-cancel="${o.id}" type="button">Cancel order</button></div>` : ""}
    ${o.status === "Pending" && paid ? `<p class="hint">This order is Pending. You can complete or cancel it later in View Orders.</p>` : ""}
    ${o.cancelReason ? `<p class="hint">Reason: ${esc(o.cancelReason)}</p>` : ""}`;
  openModal("detailsModal");
}

/* ---------- Events ---------- */
function setupEvents() {
  $("paymentModal").classList.add("sheet");
  $("categories").addEventListener("click", e => { const b = e.target.closest("[data-category]"); if (b) { activeCategory = b.dataset.category; renderCategories(); renderProducts(); } });
  $("products").addEventListener("click", e => { const b = e.target.closest("[data-product]"); if (b) openCustomize(b.dataset.product); });
  $("customOptions").addEventListener("click", e => { const b = e.target.closest("[data-key]"); if (b) { currentOptions[b.dataset.key] = b.dataset.value; renderOptions(); } });
  $("addCustomizedBtn").addEventListener("click", addCustomized);
  $("cartItems").addEventListener("click", e => {
    const p = e.target.closest("[data-plus]"), m = e.target.closest("[data-minus]"), r = e.target.closest("[data-remove]");
    if (p) changeQty(p.dataset.plus, 1); if (m) changeQty(m.dataset.minus, -1);
    if (r) { cart = cart.filter(i => i.id !== r.dataset.remove); renderCart(); }
  });
  $("discountType").addEventListener("change", updateTotals);
  $("customerName").addEventListener("input", e => {
    if (!e.target.value.trim()) return;
    e.target.classList.remove("invalid"); $("panelError").textContent = "";
  });
  $("payBtn").addEventListener("click", onPayClick);
  $("confirmYes").addEventListener("click", () => {
    const run = confirmAction; confirmAction = null;
    closeModal("confirmModal");
    if (run) run();
  });
  $("viewCartBtn").addEventListener("click", () => $("orderPanel").classList.add("open"));
  $("closeSheet").addEventListener("click", () => $("orderPanel").classList.remove("open"));

  // payment
  $("quickCash").addEventListener("click", e => { const b = e.target.closest("[data-quick]"); if (b) { $("payAmount").value = b.dataset.quick; updatePay(); } });
  $("numpad").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    const inp = $("payAmount"); let v = inp.value;
    if (b.hasAttribute("data-back")) v = v.slice(0, -1);
    else if (b.textContent === ".") { if (!v.includes(".")) v = (v || "0") + "."; }
    else if (!/\.\d\d$/.test(v) && v.length < 9) v += b.textContent;
    inp.value = v; updatePay();
  });
  $("payAmount").addEventListener("input", e => { e.target.value = e.target.value.replace(/[^\d.]/g, ""); updatePay(); });
  $("confirmPayBtn").addEventListener("click", confirmPayment);

  // orders
  document.querySelectorAll("[data-open-orders]").forEach(b => b.addEventListener("click", () => showView("orders")));
  $("backToPos").addEventListener("click", () => showView("pos"));
  $("orderSearch").addEventListener("input", renderOrders);
  $("orderDate").addEventListener("change", renderOrders);
  $("orderFilters").addEventListener("click", e => { const b = e.target.closest("[data-filter]"); if (b) { filter = b.dataset.filter; renderOrders(); } });
  $("ordersView").addEventListener("click", async e => {
    const ca = e.target.closest("[data-cancel]"), vw = e.target.closest("[data-view]"), dn = e.target.closest("[data-complete]");
    if (dn) return completeById(dn.dataset.complete);
    if (ca) return cancelById(ca.dataset.cancel);
    if (vw) {
      const o = getOrders().find(x => String(x.id) === String(vw.dataset.view));
      if (o) {
        try { showDetails(normalizeOrder(o, await api("GET", `/orders/${o.id}`)), false); }
        catch (error) { showToast(error.message); }
      }
    }
  });

  $("detailsContent").addEventListener("click", e => {
    const dn = e.target.closest("[data-complete]"), ca = e.target.closest("[data-cancel]");
    if (dn) completeById(dn.dataset.complete);
    if (ca) cancelById(ca.dataset.cancel);
  });
  document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => closeModal(b.dataset.close)));
  document.querySelectorAll("[data-soon]").forEach(b => b.addEventListener("click", () => showToast("Not part of this demo yet.")));
  window.addEventListener("resize", updatePay);
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    const open = [...document.querySelectorAll(".backdrop:not(.hidden)")]; if (open.length) open.pop().classList.add("hidden");
  });
}

document.addEventListener("DOMContentLoaded", () => {
  if (!mountShell()) return;
  renderCart(); updatePendingCount(); updateHeader(); setupStock(); setupEvents();
  loadCatalog().catch(error => {
    $("products").innerHTML = `<div class="empty">${esc(error.message)}</div>`;
  });
  refreshOrders().catch(error => {
    console.error("Could not load POS orders:", error);
    showToast(error.message);
  });
});
