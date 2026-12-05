// Image files load only when their product card becomes visible.
const BRAND_LOGO = "assets/logo.jpg";
const PRODUCT_IMAGES = {
  "americano": "assets/americano.jpg",
  "cafe-latte": "assets/cafe-latte.jpg",
  "caramel-latte": "assets/caramel-latte.jpg",
  "caramel-macchiato": "assets/caramel-macchiato.jpg",
  "hazelnut-latte": "assets/hazelnut-latte.jpg",
  "salted-caramel-latte": "assets/salted-caramel-latte.jpg",
  "spanish-latte": "assets/spanish-latte.jpg",
  "white-mocha-latte": "assets/white-mocha-latte.jpg",
  "tres-leches-latte": "assets/tres-leches-latte.jpg",
  "caramelized-mocha-latte": "assets/caramelized-mocha-latte.jpg",
  "biscoff-latte": "assets/biscoff-latte.jpg",
  "vanilla-latte": "assets/vanilla-latte.jpg",
  "dirty-matcha": "assets/dirty-matcha.jpg",
  "strawberry-matcha": "assets/strawberry-matcha.jpg",
  "matcha-milk": "assets/matcha-milk.jpg",
  "blueberry-milk": "assets/blueberry-milk.jpg",
  "caramel-milk": "assets/caramel-milk.jpg",
  "chocolate-milk": "assets/chocolate-milk.jpg",
  "strawberry-milk": "assets/strawberry-milk.jpg",
  "oreo-milk": "assets/oreo-milk.jpg",
  "strawberry-cocoa": "assets/strawberry-cocoa.jpg",
  "milky-berry-oreo": "assets/milky-berry-oreo.jpg",
  "blueberry-fizz": "assets/blueberry-fizz.jpg",
  "green-apple-fizz": "assets/green-apple-fizz.jpg",
  "lychee-fizz": "assets/lychee-fizz.jpg",
  "strawberry-fizz": "assets/strawberry-fizz.jpg"
};

HOT_MENU.forEach(p => { PRODUCT_IMAGES[p.id] = PRODUCT_IMAGES[p.baseId]; });
