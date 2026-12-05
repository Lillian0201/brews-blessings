from psycopg2.extras import Json


def list_costings(cur) -> list[dict]:
    cur.execute(
        "SELECT productcostingid, productname, category, sellingprice, packingcost, ingredients "
        "FROM productcosting ORDER BY productname"
    )
    return cur.fetchall()


def save_costing(cur, user_id: int, name: str, category: str, price, packing_cost,
                 ingredients: list[dict]) -> dict:
    cur.execute(
        """INSERT INTO productcosting
             (productname, category, sellingprice, packingcost, ingredients, userid)
           VALUES (%s, %s, %s, %s, %s, %s)
           ON CONFLICT (productname) DO UPDATE SET
             category = EXCLUDED.category,
             sellingprice = EXCLUDED.sellingprice,
             packingcost = EXCLUDED.packingcost,
             ingredients = EXCLUDED.ingredients,
             userid = EXCLUDED.userid,
             updatedat = CURRENT_TIMESTAMP
           RETURNING productcostingid, productname, category, sellingprice, packingcost, ingredients""",
        (name, category, price, packing_cost, Json(ingredients), user_id),
    )
    return cur.fetchone()
