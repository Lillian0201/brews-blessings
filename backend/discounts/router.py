from typing import Annotated, Any

from fastapi import APIRouter, Body, Depends, Request
from fastapi.responses import JSONResponse
from psycopg2.extras import RealDictCursor

from discounts.service import create_discount, edit_discount, list_discount_response, remove_discount
from src.core.dependencies import get_current_user, require_admin_or_owner
from src.database.connection import get_cursor


router = APIRouter(prefix="/api")


@router.get("/discounts")
def list_discounts_endpoint(
    request: Request,
    cur: Annotated[RealDictCursor, Depends(get_cursor)],
    active: bool | None = None,
) -> list[dict]:
    get_current_user(request, cur)
    return list_discount_response(cur, active)


@router.post("/discounts", status_code=201)
def create_discount_endpoint(
    body: Annotated[Any, Body()] = None,
    cur: Annotated[RealDictCursor, Depends(get_cursor)] = None,
    user: dict = Depends(require_admin_or_owner),
) -> dict:
    response, status = create_discount(cur, user, body)
    return JSONResponse(status_code=status, content=response)


@router.put("/discounts/{discount_id}")
def edit_discount_endpoint(
    discount_id: int,
    body: Annotated[Any, Body()] = None,
    cur: Annotated[RealDictCursor, Depends(get_cursor)] = None,
    user: dict = Depends(require_admin_or_owner),
) -> dict:
    return edit_discount(cur, user, discount_id, body)


@router.delete("/discounts/{discount_id}")
def remove_discount_endpoint(
    discount_id: int,
    cur: Annotated[RealDictCursor, Depends(get_cursor)] = None,
    user: dict = Depends(require_admin_or_owner),
) -> dict:
    return remove_discount(cur, user, discount_id)
