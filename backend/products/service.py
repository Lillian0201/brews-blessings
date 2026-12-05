import base64
import binascii
import re
from decimal import Decimal

from src.core.errors import ApiError
from src.core.utils import num, to_money
from src.core.audit import audit
from products.models import CATEGORIES, MAX_MONEY
from products.repository import (
    add_product,
    delete_product,
    get_product,
    hide_product,
    list_products,
    name_exists,
    product_is_used,
    update_product,
)


MAX_PRODUCT_IMAGE_BYTES = 2 * 1024 * 1024
PRODUCT_IMAGE_PATTERN = re.compile(r"data:image/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]*={0,2})\Z")


def clean_text(value, label: str, max_len: int = 45) -> str:
    text = str(value or "").strip()
    if not text:
        raise ApiError(422, f"{label} is required.")
    if len(text) > max_len:
        raise ApiError(422, f"{label} is too long ({max_len} characters max).")
    return text


def clean_money(value, label: str) -> Decimal:
    amount = to_money(value, label)
    if amount < 0:
        raise ApiError(422, f"{label} can't be negative.")
    if amount > MAX_MONEY:
        raise ApiError(422, f"{label} is too large.")
    return amount


def clean_category(value) -> str:
    if value not in CATEGORIES:
        raise ApiError(422, "Category must be Coffee, Non-Coffee or Refreshers.")
    return value


def clean_product_image(value) -> str | None:
    if value in (None, ""):
        return None
    if not isinstance(value, str):
        raise ApiError(422, "Product image must be a JPG, PNG or WebP image.")
    match = PRODUCT_IMAGE_PATTERN.fullmatch(value)
    if not match or len(value) > (MAX_PRODUCT_IMAGE_BYTES * 4 // 3) + 128:
        raise ApiError(422, "Product image must be a JPG, PNG or WebP image no larger than 2 MB.")
    try:
        image = base64.b64decode(match.group(1), validate=True)
    except (binascii.Error, ValueError):
        raise ApiError(422, "Product image data is invalid.")
    if not image or len(image) > MAX_PRODUCT_IMAGE_BYTES:
        raise ApiError(422, "Product image must be no larger than 2 MB.")
    mime = value[5:value.index(";")]
    valid_header = {
        "image/jpeg": image.startswith(b"\xff\xd8\xff"),
        "image/png": image.startswith(b"\x89PNG\r\n\x1a\n"),
        "image/webp": image.startswith(b"RIFF") and image[8:12] == b"WEBP",
    }[mime]
    if not valid_header:
        raise ApiError(422, "The image file does not match its image type.")
    return value


def serialize_product(row: dict, include_image: bool = True) -> dict:
    product = {
        "id": row["productid"],
        "name": row["productname"],
        "category": row["category"],
        "price": num(row["sellingprice"]),
        "grandeurPrice": num(row.get("grandeurprice")) if row.get("grandeurprice") is not None else None,
        "hotPrice": num(row.get("hotprice")) if row.get("hotprice") is not None else None,
        "prices": {
            "Classic": num(row["sellingprice"]),
            "Grandeur": num(row.get("grandeurprice") if row.get("grandeurprice") is not None else row["sellingprice"]),
            **({"Hot": num(row["hotprice"])} if row.get("hotprice") is not None else {}),
        },
        "packagingCost": num(row["packagingcost"]),
        "cost": num(row["productcost"]),
        "available": row["isavailable"],
        "stockAvailable": row.get("stockavailable", True),
        "stockQuantity": num(row["stockquantity"]) if row.get("stockquantity") is not None else None,
    }
    if include_image:
        product["productImage"] = row.get("productimage")
    return product


def get_product_response(cur, product_id: int) -> dict:
    row = get_product(cur, product_id)
    if not row:
        raise ApiError(404, "Product not found.")
    return serialize_product(row)


def list_product_response(cur, available: bool | None = None,
                          include_images: bool = False) -> list[dict]:
    return [serialize_product(row, include_images) for row in list_products(cur, available, include_images)]


def check_name_free(cur, name: str, ignore_id: int | None = None) -> None:
    if name_exists(cur, name, ignore_id):
        raise ApiError(409, f"There is already a product named {name}.")


def add_product_service(cur, user: dict, body: dict | None) -> tuple[dict, int]:
    if not isinstance(body, dict):
        raise ApiError(422, "Send a JSON body.")
    name = clean_text(body.get("name"), "Product name")
    category = clean_category(body.get("category"))
    price = clean_money(body.get("price"), "Selling price")
    grandeur_price = clean_money(body.get("grandeurPrice", price), "Grandeur price")
    raw_hot = body.get("hotPrice")
    hot_price = clean_money(raw_hot, "Hot price") if raw_hot not in (None, "") else None
    packaging = clean_money(body.get("packagingCost", 0), "Packaging cost")
    available = bool(body.get("available", True))
    product_image = clean_product_image(body.get("productImage"))
    check_name_free(cur, name)
    product_id = add_product(cur, name, category, price, grandeur_price, hot_price, packaging, available, product_image)
    audit(cur, user["userid"], f"Added product {name}", "PRODUCT", product_id)
    return get_product_response(cur, product_id), 201


def update_product_service(cur, user: dict, product_id: int, body: dict | None) -> dict:
    if not isinstance(body, dict):
        raise ApiError(422, "Send a JSON body.")
    current = get_product_response(cur, product_id)
    name = clean_text(body["name"], "Product name") if "name" in body else current["name"]
    category = clean_category(body["category"]) if "category" in body else current["category"]
    price = clean_money(body["price"], "Selling price") if "price" in body else Decimal(str(current["price"]))
    grandeur_price = clean_money(body["grandeurPrice"], "Grandeur price") if "grandeurPrice" in body else Decimal(str(current["grandeurPrice"] if current["grandeurPrice"] is not None else current["price"]))
    hot_price = clean_money(body["hotPrice"], "Hot price") if body.get("hotPrice") not in (None, "") else None
    if "hotPrice" not in body:
        hot_price = Decimal(str(current["hotPrice"])) if current["hotPrice"] is not None else None
    packaging = clean_money(body["packagingCost"], "Packaging cost") if "packagingCost" in body else Decimal(str(current["packagingCost"]))
    available = bool(body["available"]) if "available" in body else current["available"]
    product_image = clean_product_image(body["productImage"]) if "productImage" in body else current.get("productImage")
    check_name_free(cur, name, product_id)
    update_product(cur, product_id, name, category, price, grandeur_price, hot_price, packaging, available, product_image)
    audit(cur, user["userid"], f"Updated product {name}", "PRODUCT", product_id)
    return get_product_response(cur, product_id)


def delete_product_service(cur, user: dict, product_id: int) -> dict:
    product = get_product_response(cur, product_id)
    if product_is_used(cur, product_id):
        hide_product(cur, product_id)
        audit(cur, user["userid"], f"Marked product {product['name']} unavailable", "PRODUCT", product_id)
        return {"deleted": False, "product": get_product_response(cur, product_id)}
    delete_product(cur, product_id)
    audit(cur, user["userid"], f"Deleted product {product['name']}", "PRODUCT", product_id)
    return {"deleted": True, "product": None}
