from typing import Annotated, Any

from fastapi import APIRouter, Body, Depends
from psycopg2.extras import RealDictCursor

from costings.service import list_costing_response, save_costing_service
from src.core.dependencies import require_owner
from src.database.connection import get_cursor


router = APIRouter(prefix="/api")


@router.get("/costings")
def list_costings_endpoint(
    cur: Annotated[RealDictCursor, Depends(get_cursor)],
    owner: dict = Depends(require_owner),
) -> list[dict]:
    return list_costing_response(cur)


@router.post("/costings")
def save_costing_endpoint(
    body: Annotated[Any, Body()] = None,
    cur: Annotated[RealDictCursor, Depends(get_cursor)] = None,
    owner: dict = Depends(require_owner),
) -> dict:
    return save_costing_service(cur, owner, body)
