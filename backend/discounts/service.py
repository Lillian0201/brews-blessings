from decimal import Decimal, InvalidOperation

from src.core.audit import audit
from src.core.errors import ApiError
from src.core.utils import num
from discounts.repository import (
    add_discount,
    delete_discount,
    discount_name_exists,
    get_discount,
    list_discounts,
    update_discount,
)


def serialize(row: dict) -> dict:
    return {
        "id": row["discountid"],
        "name": row["name"],
        "percent": num(row["percent"]),
        "active": row["isactive"],
    }


def list_discount_response(cur, active: bool | None = None) -> list[dict]:
    return [serialize(row) for row in list_discounts(cur, active)]


def clean_name(value) -> str:
    name = str(value or "").strip()
    if not name:
        raise ApiError(422, "Discount name is required.")
    if len(name) > 60:
        raise ApiError(422, "Discount name is too long (60 characters max).")
    return name


def clean_percent(value) -> Decimal:
    try:
        percent = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise ApiError(422, "Discount percent must be a number.")
    if not percent.is_finite():
        raise ApiError(422, "Discount percent must be greater than 0 and at most 100.")
    try:
        percent = percent.quantize(Decimal("0.01"))
    except InvalidOperation:
        raise ApiError(422, "Discount percent must be a valid number.")
    if percent <= 0 or percent > 100:
        raise ApiError(422, "Discount percent must be greater than 0 and at most 100.")
    return percent


def create_discount(cur, user: dict, body: dict | None) -> tuple[dict, int]:
    if not isinstance(body, dict):
        raise ApiError(422, "Send a JSON body.")
    name = clean_name(body.get("name"))
    percent = clean_percent(body.get("percent"))
    active = bool(body.get("active", True))
    if discount_name_exists(cur, name):
        raise ApiError(409, f"There is already a discount named {name}.")
    discount_id = add_discount(cur, name, percent, active)
    audit(cur, user["userid"], f"Added discount {name}", "DISCOUNT", discount_id)
    return serialize(get_discount(cur, discount_id)), 201


def edit_discount(cur, user: dict, discount_id: int, body: dict | None) -> dict:
    if not isinstance(body, dict):
        raise ApiError(422, "Send a JSON body.")
    current = get_discount(cur, discount_id)
    if not current:
        raise ApiError(404, "Discount not found.")
    name = clean_name(body["name"]) if "name" in body else current["name"]
    percent = clean_percent(body["percent"]) if "percent" in body else Decimal(str(current["percent"]))
    active = bool(body["active"]) if "active" in body else current["isactive"]
    if discount_name_exists(cur, name, discount_id):
        raise ApiError(409, f"There is already a discount named {name}.")
    update_discount(cur, discount_id, name, percent, active)
    audit(cur, user["userid"], f"Updated discount {name}", "DISCOUNT", discount_id)
    return serialize(get_discount(cur, discount_id))


def remove_discount(cur, user: dict, discount_id: int) -> dict:
    current = get_discount(cur, discount_id)
    if not current:
        raise ApiError(404, "Discount not found.")
    delete_discount(cur, discount_id)
    audit(cur, user["userid"], f"Deleted discount {current['name']}", "DISCOUNT", discount_id)
    return {"deleted": True}
