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
<<<<<<< HEAD
  { id: "coffee", label: "Coffee" },
  { id: "noncoffee", label: "Non-Coffee" },
  { id: "refreshers", label: "Refreshers" },
  { id: "hot", label: "Hot Drinks" }
=======
  { id: "coffee",     label: "Coffee",     espresso: true },
  { id: "noncoffee",  label: "Non-Coffee", espresso: false },
  { id: "refreshers", label: "Refreshers", espresso: false }
>>>>>>> origin/Dashboard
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

// Stock alerts shown at the top of the POS (sample data from the UI/UX design; edit as needed).
const STOCK_ALERTS = [
  { name: "Fresh milk", level: "Low" },
  { name: "16oz cups", level: "Out" }
];

const MENU = [
  // Coffee
<<<<<<< HEAD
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
=======
  item("coffee", "Americano", 80, 110, 60),
  item("coffee", "Cafe Latte", 120, 150, 110),
  item("coffee", "Caramel Latte", 120, 150, 115),
  item("coffee", "Caramel Macchiato", 130, 160, 125),
  item("coffee", "Caramelized Mocha", 130, 160, 125),
  item("coffee", "Dirty Matcha", 130, 160, 125),
  item("coffee", "Hazelnut Latte", 120, 150, 115),
  item("coffee", "Salted Caramel Latte", 120, 150, 115),
  item("coffee", "Spanish Latte", 130, 160, 125),
  item("coffee", "Tres Leche Latte", 130, 160, 125),
  item("coffee", "White Mocha Latte", 130, 160, 125),
  item("coffee", "Biscoff Latte", 165, 205, 160),

  // Non-Coffee
  item("noncoffee", "Blueberry Milk", 110, 140, 105),
  item("noncoffee", "Caramel Milk", 110, 140, 105),
  item("noncoffee", "Chocolate Milk", 110, 140, 105),
  item("noncoffee", "Strawberry Milk", 110, 140, 105),
  item("noncoffee", "Oreo Milk", 110, 140, 105),
  item("noncoffee", "Matcha Milk", 120, 150, 115),
  item("noncoffee", "Strawberry Matcha", 120, 150, 115),
  item("noncoffee", "Strawberry Cocoa", 120, 150, 115),
  item("noncoffee", "Milky Berry Oreo", 120, 150, 115),


  // Refreshers (Classic and Grandeur only)
  item("refreshers", "Blueberry Fizz", 69, 89),
  item("refreshers", "Green Apple Fizz", 69, 89),
  item("refreshers", "Lychee Fizz", 69, 89),
  item("refreshers", "Mango Fizz", 69, 89),
  item("refreshers", "Strawberry Fizz", 69, 89),
  item("refreshers", "Passion Fruit Fizz", 69, 89),
  item("refreshers", "Mango Passion", 110, 140),
  item("refreshers", "Paradise Coconut", 140, 170),
  item("refreshers", "Pink Berry Drink", 140, 170)
>>>>>>> origin/Dashboard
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

const CATEGORY_LABELS = {
  coffee: "Coffee",
  noncoffee: "Non-Coffee",
  refreshers: "Refreshers",
  hot: "Hot Drinks"
};