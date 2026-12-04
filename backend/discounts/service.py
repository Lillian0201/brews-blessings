from decimal import Decimal, InvalidOperation

from discounts.repository import (
    add_discount,
    delete_discount,
    discount_name_exists,
    get_discount,
    list_discounts,
    update_discount,
)
from src.core.audit import audit
from src.core.errors import ApiError
from src.core.utils import num

LOCKED_NAMES = {"senior citizen", "pwd"}


def serialize(row: dict) -> dict:
    return {
        "id": row["discountid"],
        "name": row["name"],
        "percent": num(row["percent"]),
        "mode": row["mode"],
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
    if name.lower() in LOCKED_NAMES:
        raise ApiError(422, f"{name} is a fixed 20% discount and is already provided.")
    return name


def clean_percent(value) -> Decimal:
    try:
        percent = Decimal(str(value)).quantize(Decimal("0.01"))
    except (InvalidOperation, TypeError, ValueError):
        raise ApiError(422, "Discount percent must be a valid number.")
    if not percent.is_finite() or percent <= 0 or percent > 100:
        raise ApiError(422, "Discount percent must be greater than 0 and at most 100.")
    return percent


def clean_mode(value) -> str:
    mode = str(value or "Manual").strip()
    if mode not in ("Manual", "Fixed"):
        raise ApiError(422, "Discount mode must be Manual or Fixed.")
    return mode


def create_discount(cur, user: dict, body: dict | None) -> tuple[dict, int]:
    if not isinstance(body, dict):
        raise ApiError(422, "Send a JSON body.")
    name = clean_name(body.get("name"))
    percent = clean_percent(body.get("percent"))
    mode = clean_mode(body.get("mode"))
    if discount_name_exists(cur, name):
        raise ApiError(409, f"There is already a discount named {name}.")
    discount_id = add_discount(cur, name, percent, mode)
    audit(cur, user["userid"], f"Added discount {name}", "DISCOUNT", discount_id)
    return serialize(get_discount(cur, discount_id)), 201


def edit_discount(cur, user: dict, discount_id: int, body: dict | None) -> dict:
    if not isinstance(body, dict):
        raise ApiError(422, "Send a JSON body.")
    current = get_discount(cur, discount_id)
    if not current:
        raise ApiError(404, "Discount not found.")
    if current["name"].lower() in LOCKED_NAMES:
        raise ApiError(409, "Senior Citizen and PWD discounts are fixed at 20%.")
    name = clean_name(body.get("name", current["name"]))
    percent = clean_percent(body.get("percent", current["percent"]))
    mode = clean_mode(body.get("mode", current["mode"]))
    if discount_name_exists(cur, name, discount_id):
        raise ApiError(409, f"There is already a discount named {name}.")
    update_discount(cur, discount_id, name, percent, mode)
    audit(cur, user["userid"], f"Updated discount {name}", "DISCOUNT", discount_id)
    return serialize(get_discount(cur, discount_id))


def remove_discount(cur, user: dict, discount_id: int) -> dict:
    current = get_discount(cur, discount_id)
    if not current:
        raise ApiError(404, "Discount not found.")
    if current["name"].lower() in LOCKED_NAMES:
        raise ApiError(409, "Senior Citizen and PWD discounts cannot be deleted.")
    delete_discount(cur, discount_id)
    audit(cur, user["userid"], f"Deleted discount {current['name']}", "DISCOUNT", discount_id)
    return {"deleted": True}
