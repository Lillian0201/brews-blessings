"""Reset the demo Owner and Barista passwords to the README values.

Run from the backend folder:  uv run python reset_demo_passwords.py
"""
from src.core.security import hash_password
from src.database.connection import get_conn

DEMO_PASSWORDS = {
    "owner": "owner123",
    "barista": "barista123",
}

conn = get_conn()
try:
    with conn.cursor() as cur:
        for username, password in DEMO_PASSWORDS.items():
            cur.execute(
                'UPDATE "User" SET password = %s, isactive = TRUE WHERE username = %s',
                (hash_password(password), username),
            )
            status = "reset" if cur.rowcount else "not found (run the backend once to seed it)"
            print(f"{username}: {status}")
    conn.commit()
finally:
    conn.close()
