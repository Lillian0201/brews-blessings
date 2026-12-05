from decimal import Decimal, InvalidOperation

from costings.repository import list_costings, save_costing
from src.core.audit import audit
from src.core.errors import ApiError
from src.core.utils import num


CATEGORIES = {"Coffee", "Hot", "Non-Coffee", "Refreshers"}
MAX_VALUE = Decimal("99999999.99")


def decimal_value(value, label: str, *, positive: bool = False, currency: bool = True) -> Decimal:
    try:
        result = Decimal(str(value))
        if currency:
            result = result.quantize(Decimal("0.01"))
    except (InvalidOperation, TypeError, ValueError):
        raise ApiError(422, f"{label} must be a valid number.")
    if not result.is_finite() or result < 0 or (positive and result <= 0):
        raise ApiError(422, f"{label} must be {'greater than' if positive else 'at least'} zero.")
    if result > MAX_VALUE:
        raise ApiError(422, f"{label} is too large.")
    return result


def serialize(row: dict) -> dict:
    return {
        "id": row["productcostingid"],
        "productName": row["productname"],
        "category": row["category"],
        "sellingPrice": num(row["sellingprice"]),
        "packingCost": num(row["packingcost"]),
        "ingredients": row["ingredients"],
    }


def list_costing_response(cur) -> list[dict]:
    return [serialize(row) for row in list_costings(cur)]


def save_costing_service(cur, user: dict, body: dict | None) -> dict:
    if not isinstance(body, dict):
        raise ApiError(422, "Send a JSON body.")
    name = str(body.get("productName") or "").strip()
    if not name or len(name) > 45:
        raise ApiError(422, "Product name is required (45 characters max).")
    category = str(body.get("category") or "").strip()
    if category not in CATEGORIES:
        raise ApiError(422, "Choose a valid product category.")
    price = decimal_value(body.get("sellingPrice"), "Selling price", positive=True)
    packing_cost = decimal_value(body.get("packingCost", 0), "Packing cost")
    raw_ingredients = body.get("ingredients")
    if not isinstance(raw_ingredients, list) or not raw_ingredients:
        raise ApiError(422, "Add at least one ingredient.")
    if len(raw_ingredients) > 100:
        raise ApiError(422, "A costing can have no more than 100 ingredients.")

    ingredients = []
    for ingredient in raw_ingredients:
        if not isinstance(ingredient, dict):
            raise ApiError(422, "Each ingredient must be an object.")
        ingredient_name = str(ingredient.get("name") or "").strip()
        unit = str(ingredient.get("unit") or "").strip()
        if not ingredient_name or len(ingredient_name) > 60:
            raise ApiError(422, "Ingredient name is required (60 characters max).")
        if len(unit) > 20:
            raise ApiError(422, "Ingredient unit is too long (20 characters max).")
        quantity = decimal_value(ingredient.get("quantity"), f"Quantity for {ingredient_name}", positive=True, currency=False)
        unit_cost = decimal_value(ingredient.get("costPerUnit"), f"Cost per unit for {ingredient_name}")
        subtotal = (quantity * unit_cost).quantize(Decimal("0.01"))
        qty_text = f"{quantity.normalize():f} {unit}".strip()
        ingredients.append({
            "name": ingredient_name,
            "quantity": float(quantity),
            "unit": unit,
            "qty": qty_text,
            "costPerUnit": float(unit_cost),
            "subtotal": float(subtotal),
        })

    row = save_costing(cur, user["userid"], name, category, price, packing_cost, ingredients)
    audit(cur, user["userid"], f"Saved product costing for {name}", "PRODUCTCOSTING", row["productcostingid"])
    return serialize(row)
