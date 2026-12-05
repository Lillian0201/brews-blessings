(() => {
  "use strict";

  const API = BBAPI.base;
  const $ = (id) => document.getElementById(id);
  const fmtPeso = (n) => "\u20B1" + Number(n).toLocaleString("en-PH");
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let items = [];
  let movements = [];
  let selectedId = null;

  async function api(method, path, body) {
    const response = await BBAPI.fetch(API + path, {
      method,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error((data && data.detail) || `Server error (${response.status}).`);
    return data;
  }

  function flash(text, isError = false) {
    $("msg").textContent = text;
    $("msg").className = "msg" + (isError ? " error" : "");
  }

  async function refresh() {
    try {
      [items, movements] = await Promise.all([
        api("GET", "/inventory"),
        api("GET", "/inventory/movements")
      ]);
      render();
    } catch (error) {
      flash(error.message, true);
    }
  }

  async function refreshMovements() {
    try {
      movements = await api("GET", "/inventory/movements");
      renderMovementLog();
    } catch (error) {
      flash(error.message, true);
    }
  }

  function selectItem(id) {
    const parsedId = id === null || id === "" ? null : Number(id);
    selectedId = Number.isFinite(parsedId) && items.some((item) => item.id === parsedId)
      ? parsedId
      : null;
    $("itemRows").querySelectorAll("tr[data-item-id]").forEach((row) => {
      row.classList.toggle("selected", Number(row.dataset.itemId) === selectedId);
    });
  }

  async function openStockIn() {
    if (!items.length) {
      await BBDialog.notify("No inventory items", "Add an item before recording stock-in.");
      return;
    }

    const values = await BBDialog.form("Stock-in", [
      {
        key: "ingredientId",
        label: "Inventory name",
        required: true,
        initial: selectedId === null ? "" : String(selectedId),
        options: [
          { value: "", label: "Select an item" },
          ...items.map((item) => ({ value: String(item.id), label: item.name }))
        ]
      },
      { key: "quantity", label: "Quantity", inputMode: "decimal", required: true, placeholder: "e.g. 1" },
      { key: "batchNo", label: "Batch no.", required: true, placeholder: "e.g. B04" }
    ], { okText: "Save stock-in" });
    if (!values) return;

    const ingredientId = Number(values.ingredientId);
    const quantity = Number(values.quantity);
    const batchNo = values.batchNo.trim();
    if (!Number.isFinite(ingredientId) || !items.some((item) => item.id === ingredientId)) {
      await BBDialog.notify("Missing item", "Select an inventory item.");
      return;
    }
    if (!(quantity > 0)) {
      await BBDialog.notify("Invalid quantity", "Enter a quantity greater than zero.");
      return;
    }
    if (!batchNo) {
      await BBDialog.notify("Missing batch number", "Enter a batch number.");
      return;
    }
    try {
      await api("POST", "/inventory/stock-in", { ingredientId, quantity, batchNo });
      selectedId = ingredientId;
      await refresh();
      flash("Stock-in saved.");
    } catch (error) {
      await BBDialog.notify("Stock-in failed", error.message);
    }
  }

  async function promptStockOut(ingredientId, name) {
    const item = items.find((entry) => entry.id === ingredientId);
    if (!item) return;
    const values = await BBDialog.form(`Stock-out: ${name}`, [
      {
        key: "quantity",
        label: `Quantity (${item.unit}; remaining ${item.remaining})`,
        inputMode: "decimal",
        placeholder: "e.g. 1"
      },
      {
        key: "type",
        label: "Type",
        initial: "Waste",
        options: ["Waste", "Stock-Out"]
      },
      {
        key: "reason",
        label: "Reason",
        placeholder: "e.g. expired, spilled"
      }
    ], {
      okText: "Save",
      message: "Stock-out means stock removed outside of a normal sale, such as waste or spills. Sales deduct stock automatically from recipes."
    });
    if (!values) return;

    const quantity = Number(values.quantity);
    const reason = values.reason.trim();
    if (!(quantity > 0)) {
      await BBDialog.notify("Invalid quantity", "Enter a quantity greater than zero.");
      return;
    }
    if (values.type === "Waste" && !reason) {
      await BBDialog.notify("Missing reason", "Enter a reason for waste.");
      return;
    }
    try {
      await api("POST", "/inventory/stock-out", {
        ingredientId,
        quantity,
        type: values.type,
        reason
      });
      await refresh();
      flash(`Stock-out saved for ${name}.`);
    } catch (error) {
      await BBDialog.notify("Stock-out failed", error.message);
    }
  }

  async function addItem() {
    const values = await BBDialog.form("Add Item", [
      { key: "name", label: "Item Name", required: true, placeholder: "e.g. Vanilla syrup" },
      {
        key: "unit",
        label: "Unit",
        initial: "pcs",
        options: ["pcs", "kg", "g", "L", "mL", "bottle"]
      },
      {
        key: "unitCost",
        label: "Unit Cost (\u20B1)",
        initial: "0",
        inputMode: "decimal",
        placeholder: "e.g. 70"
      },
      {
        key: "reorderLevel",
        label: "Reorder Level",
        initial: "0",
        inputMode: "decimal",
        placeholder: "e.g. 10"
      },
      { key: "barcode", label: "Barcode", placeholder: "Optional" }
    ], { okText: "Add" });
    if (!values) return;

    const name = values.name.trim();
    if (!name) {
      await BBDialog.notify("Missing information", "Enter the item name.");
      return;
    }
    try {
      await api("POST", "/inventory/items", {
        name,
        unit: values.unit,
        unitCost: Number(values.unitCost),
        reorderLevel: Number(values.reorderLevel),
        barcode: values.barcode.trim()
      });
      await refresh();
      flash(`${name} added. Use Stock-in to add its first batch.`);
    } catch (error) {
      await BBDialog.notify("Add item failed", error.message);
    }
  }

  function handleScanEnter(event) {
    if (event.key !== "Enter") return;
    const code = $("search").value.trim().toLowerCase();
    const hit = items.find((item) => String(item.barcode || "").toLowerCase() === code);
    if (hit) {
      selectItem(hit.id);
      flash(`Found ${hit.name}.`);
    }
  }

  function fmtDate(iso) {
    if (iso === null || iso === undefined || String(iso).trim() === "") return "—";

    const raw = String(iso);
    const milliseconds = raw.replace(/(\.\d{3})\d+(?=(?:Z|[+-]\d{2}:?\d{2})?$)/i, "$1");
    const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(milliseconds);
    const dateValue = hasTimezone
      ? milliseconds
      : /T/i.test(milliseconds)
        ? `${milliseconds}Z`
        : `${milliseconds}T00:00:00Z`;
    const date = new Date(dateValue);
    if (!Number.isFinite(date.getTime())) return raw;

    return date.toLocaleString("en-PH", {
      timeZone: "Asia/Manila",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function movementDay(iso) {
    const raw = String(iso ?? "");
    if (!raw) return "";
    const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
    const value = hasTimezone ? raw : /T/i.test(raw) ? `${raw}Z` : `${raw}T00:00:00Z`;
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Manila",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(date);
    const part = Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
    return `${part.year}-${part.month}-${part.day}`;
  }

  function renderMovementLog() {
    const month = $("movementMonth").value;
    const filtered = movements.filter((movement) => {
      const date = movementDay(movement.date);
      return date && (!month || date.slice(0, 7) === month);
    });
    $("moveRows").innerHTML = filtered.length
      ? filtered.map((movement) =>
          `<tr><td data-label="Date">${esc(fmtDate(movement.date))}</td><td data-label="Item">${esc(movement.item)}</td><td data-label="Type">${esc(movement.type)}</td>
           <td data-label="Quantity">${movement.qty}</td><td data-label="Batch no.">${esc(movement.batchNo || "—")}</td><td data-label="By">${esc(movement.by || "—")}</td></tr>`
        ).join("")
      : `<tr><td colspan="6" class="empty">${movements.length ? "No movements in this month." : "No movements yet."}</td></tr>`;
  }

  function render() {
    const query = $("search").value.trim().toLowerCase();
    const shown = items.filter((item) =>
      item.name.toLowerCase().includes(query) ||
      String(item.barcode || "").toLowerCase().includes(query)
    );

    $("itemRows").innerHTML = shown.length
      ? shown.map((item) => `<tr data-item-id="${item.id}" tabindex="0">
          <td data-label="Name">${esc(item.name)}</td><td data-label="Barcode">${esc(item.barcode || "—")}</td><td data-label="Unit">${esc(item.unit)}</td>
          <td data-label="Unit Cost">${fmtPeso(item.unitCost)}</td><td data-label="Beginning">${item.beginning}</td><td data-label="Stock-in">${item.stockIn}</td>
          <td data-label="Stock-out">${item.stockOut}</td><td data-label="Remaining">${item.remaining}</td><td data-label="Reorder Level">${item.reorderLevel}</td>
          <td data-label="Batch no.">${esc(item.batchNo || "—")}</td>
          <td data-label="Status"><span class="badge ${String(item.status).toLowerCase().replace(/\s/g, "-")}">${esc(item.status)}</span></td>
          <td data-label="Actions" class="actions-cell"><button class="link" type="button" onclick="window.promptStockOut(${item.id}, '${esc(item.name).replace(/'/g, "\\'")}')">Stock-out</button></td>
        </tr>`).join("")
      : `<tr><td colspan="12" class="empty">No items match your search.</td></tr>`;
    selectItem(selectedId);

    const counts = { Available: 0, "Low-Stock": 0, "Out-of-Stock": 0 };
    items.forEach((item) => counts[item.status] = (counts[item.status] || 0) + 1);
    $("cntAvail").textContent = counts.Available;
    $("cntLow").textContent = counts["Low-Stock"];
    $("cntOut").textContent = counts["Out-of-Stock"];
    $("lowPill").textContent = `Stock alerts: ${(counts["Low-Stock"] || 0) + (counts["Out-of-Stock"] || 0)}`;
    renderMovementLog();
  }

  window.promptStockOut = promptStockOut;
  window.openStockIn = openStockIn;
  window.addItem = addItem;

  $("itemRows").addEventListener("click", (event) => {
    const row = event.target.closest("tr[data-item-id]");
    if (!row || event.target.closest("a") || event.target.closest("button.link")) return;
    selectItem(Number(row.dataset.itemId));
  });
  $("itemRows").addEventListener("keydown", (event) => {
    const row = event.target.closest("tr[data-item-id]");
    if (!row || event.target !== row || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    selectItem(Number(row.dataset.itemId));
  });
  $("search").addEventListener("input", render);
  $("search").addEventListener("keydown", handleScanEnter);
  $("scanBtn").addEventListener("click", () => $("search").focus());
  const manilaToday = movementDay(new Date().toISOString());
  $("movementMonth").value = manilaToday.slice(0, 7);
  $("movementMonth").addEventListener("change", renderMovementLog);
  $("todayPill").textContent =
    "Today: " + new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
  window.setInterval(() => { if (!document.hidden) refresh(); }, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  refresh();
})();
