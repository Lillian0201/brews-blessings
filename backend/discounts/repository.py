def list_discounts(cur, active: bool | None = None) -> list[dict]:
    query = "SELECT discountid, name, percent, isactive FROM discounts"
    params = ()
    if active is True:
        query += " WHERE isactive = TRUE"
    query += " ORDER BY name"
    cur.execute(query, params)
    return cur.fetchall()


def get_discount(cur, discount_id: int) -> dict | None:
    cur.execute(
        "SELECT discountid, name, percent, isactive FROM discounts WHERE discountid = %s",
        (discount_id,),
    )
    return cur.fetchone()


def discount_name_exists(cur, name: str, ignore_id: int | None = None) -> bool:
    cur.execute(
        "SELECT 1 FROM discounts WHERE lower(name) = lower(%s) AND discountid <> COALESCE(%s, -1)",
        (name, ignore_id),
    )
    return cur.fetchone() is not None


def add_discount(cur, name: str, percent, active: bool) -> int:
    cur.execute(
        "INSERT INTO discounts (name, percent, isactive) VALUES (%s, %s, %s) RETURNING discountid",
        (name, percent, active),
    )
    return cur.fetchone()["discountid"]


def update_discount(cur, discount_id: int, name: str, percent, active: bool) -> None:
    cur.execute(
        "UPDATE discounts SET name = %s, percent = %s, isactive = %s WHERE discountid = %s",
        (name, percent, active, discount_id),
    )


def delete_discount(cur, discount_id: int) -> None:
    cur.execute("DELETE FROM discounts WHERE discountid = %s", (discount_id,))
