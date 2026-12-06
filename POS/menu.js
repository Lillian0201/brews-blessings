// Brews & Blessings menu (matches the official menu cards).
// Hot drinks have their own category, separate from drink sizes.

const SIZES = ["Classic", "Grandeur"];
const SHOTS = ["No Shot", "1 Shot", "2 Shots"];
const ICE = ["Regular ice", "Less ice", "No ice", "Extra ice"];

const SWEETNESS = [
  { value: "0%", label: "0%" },
  { value: "25%", label: "25%" },
  { value: "50%", label: "50%" },
  { value: "75%", label: "75%" },
  { value: "100%", label: "100% Regular" }
];

const CATEGORIES = [
  { id: "coffee", label: "Coffee" },
  { id: "noncoffee", label: "Non-Coffee" },
  { id: "refreshers", label: "Refreshers" },
  { id: "hot", label: "Hot Drinks" }
];

function item(cat, name, classic, grandeur, hot, emoji = "🥤") {
  return {
    id: "",
    cat,
    name,
    emoji,
    prices: { Classic: classic, Grandeur: grandeur },
    hotPrice: hot ?? null,
    isHot: false
  };
}

const MENU = [
  // Coffee
  item("coffee", "Americano", 80, 110, 60, "☕"),
  item("coffee", "Cafe Latte", 120, 150, 110, "🥛"),
  item("coffee", "Caramel Latte", 120, 150, 115, "🧋"),
  item("coffee", "Caramel Macchiato", 130, 160, 125, "☕"),
  item("coffee", "Caramelized Mocha Latte", 130, 160, 125, "🍫"),
  item("coffee", "Dirty Matcha", 130, 160, 125, "🍵"),
  item("coffee", "Hazelnut Latte", 120, 150, 115, "🥤"),
  item("coffee", "Salted Caramel Latte", 120, 150, 115, "🧋"),
  item("coffee", "Spanish Latte", 130, 160, 125, "☕"),
  item("coffee", "Tres Leches Latte", 130, 160, 125, "🥛"),
  item("coffee", "Vanilla Latte", 120, 150, 115, "🥛"),         // not on the menu cards: price is a placeholder, please confirm
  item("coffee", "White Mocha Latte", 130, 160, 125, "☕"),
  item("coffee", "Biscoff Latte", 165, 205, 160, "🧋"),

  // Non-Coffee
  item("noncoffee", "Blueberry Milk", 110, 140, 105, "🫐"),
  item("noncoffee", "Caramel Milk", 110, 140, 105, "🥛"),
  item("noncoffee", "Chocolate Milk", 110, 140, 105, "🍫"),
  item("noncoffee", "Strawberry Milk", 110, 140, 105, "🍓"),
  item("noncoffee", "Oreo Milk", 110, 140, 105, "🍪"),
  item("noncoffee", "Matcha Milk", 120, 150, 115, "🍵"),
  item("noncoffee", "Strawberry Matcha", 120, 150, 115, "🍓"),
  item("noncoffee", "Strawberry Cocoa", 120, 150, 115, "🍫"),
  item("noncoffee", "Milky Berry Oreo", 120, 150, 115, "🫐"),

  // Refreshers (no hot version)
  item("refreshers", "Blueberry Fizz", 69, 89, null, "🫐"),
  item("refreshers", "Green Apple Fizz", 69, 89, null, "🍏"),
  item("refreshers", "Lychee Fizz", 69, 89, null, "🍹"),
  item("refreshers", "Strawberry Fizz", 69, 89, null, "🍓")
];

MENU.forEach(drink => {
  drink.id = drink.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
});

// Separate Hot Drinks category: ONLY the Coffee drinks, one fixed price, no Classic/Grandeur choice.
const HOT_MENU = MENU
  .filter(drink => drink.cat === "coffee" && drink.hotPrice !== null)
  .map(drink => ({
    id: `hot-${drink.id}`,
    baseId: drink.id,
    cat: "hot",
    name: `${drink.name} (Hot)`,
    baseName: drink.name,
    emoji: "☕",
    prices: { Hot: drink.hotPrice },
    hotPrice: null,
    isHot: true
  }));

const ALL_PRODUCTS = [...MENU, ...HOT_MENU];
const MENU_PRODUCT_IMAGES = new Map();

function syncMenuFromDatabase(products) {
  const categoryId = { Coffee: "coffee", "Non-Coffee": "noncoffee", Refreshers: "refreshers", Hot: "hot" };
  const slug = name => String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const next = [];
  products.filter(p => p.available !== false).forEach(p => {
    if (p.productImage) MENU_PRODUCT_IMAGES.set(String(p.id), p.productImage);
    const base = MENU.find(item => item.name.toLowerCase() === p.name.toLowerCase());
    const cat = categoryId[p.category];
    if (!cat || !p.prices) return;
    const imageKey = base?.id || slug(p.name);
    const regular = {
      id: base?.id || `db-${p.id}`, productId: Number(p.id), cat, name: p.name,
      emoji: base?.emoji || "🥤", prices: { Classic: Number(p.prices.Classic ?? p.price) },
      imageKey, productImage: MENU_PRODUCT_IMAGES.get(String(p.id)),
      stockAvailable: p.stockAvailable !== false, isHot: false
    };
    if (p.prices.Grandeur != null) regular.prices.Grandeur = Number(p.prices.Grandeur);
    if (cat === "hot") {
      regular.id = base ? `hot-${base.id}` : `db-hot-${p.id}`; regular.cat = "hot"; regular.isHot = true;
      regular.prices = { Hot: Number(p.prices.Hot ?? p.price) };
      regular.name = `${p.name} (Hot)`;
      next.push(regular);
      return;
    }
    next.push(regular);
    if (p.prices.Hot != null && cat === "coffee") {
      next.push({ ...regular, id: base ? `hot-${base.id}` : `db-hot-${p.id}`, cat: "hot", name: `${p.name} (Hot)`,
        baseName: p.name, isHot: true, prices: { Hot: Number(p.prices.Hot) } });
    }
  });
  ALL_PRODUCTS.splice(0, ALL_PRODUCTS.length, ...next);
}

const CATEGORY_LABELS = {
  coffee: "Coffee",
  noncoffee: "Non-Coffee",
  refreshers: "Refreshers",
  hot: "Hot Drinks"
};
