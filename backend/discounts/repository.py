def list_discounts(cur, active: bool | None = None) -> list[dict]:
    query = "SELECT discountid, name, percent, mode, isactive FROM discounts"
    if active is True:
        query += " WHERE isactive = TRUE"
    query += " ORDER BY name"
    cur.execute(query)
    return cur.fetchall()


def get_discount(cur, discount_id: int) -> dict | None:
    cur.execute(
        "SELECT discountid, name, percent, mode, isactive FROM discounts WHERE discountid = %s",
        (discount_id,),
    )
    return cur.fetchone()


def discount_name_exists(cur, name: str, ignore_id: int | None = None) -> bool:
    cur.execute(
        "SELECT 1 FROM discounts WHERE lower(name) = lower(%s) AND discountid <> COALESCE(%s, -1)",
        (name, ignore_id),
    )
    return cur.fetchone() is not None


def add_discount(cur, name: str, percent, mode: str) -> int:
    cur.execute(
        "INSERT INTO discounts (name, percent, mode) VALUES (%s, %s, %s) RETURNING discountid",
        (name, percent, mode),
    )
    return cur.fetchone()["discountid"]


def update_discount(cur, discount_id: int, name: str, percent, mode: str) -> None:
    cur.execute(
        "UPDATE discounts SET name = %s, percent = %s, mode = %s WHERE discountid = %s",
        (name, percent, mode, discount_id),
    )


def delete_discount(cur, discount_id: int) -> None:
    cur.execute("DELETE FROM discounts WHERE discountid = %s", (discount_id,))
