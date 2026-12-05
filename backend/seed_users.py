"""Create/reset production user accounts.

Run after schema migrations with BB_OWNER_PASSWORD and BB_BARISTA_PASSWORD set.
Optional BB_ADMIN_PASSWORD and BB_BARISTA2_PASSWORD provision/reset those accounts.
"""
import os

from src.config import get_env
from src.core.security import hash_password
from src.database.connection import get_conn


REQUIRED_USERS = (
    ("Owner", "owner", "Owner", "BB_OWNER_PASSWORD"),
    ("Barista", "barista", "Barista", "BB_BARISTA_PASSWORD"),
)
OPTIONAL_USERS = (
    ("Admin", "admin", "Admin", "BB_ADMIN_PASSWORD"),
    ("Barista 2", "barista2", "Barista", "BB_BARISTA2_PASSWORD"),
)


def main():
    conn = get_conn()
    try:
        with conn.cursor() as cur:
            users = [(name, username, role, get_env(env_name))
                     for name, username, role, env_name in REQUIRED_USERS]
            users.extend(
                (name, username, role, password)
                for name, username, role, env_name in OPTIONAL_USERS
                if (password := os.getenv(env_name, "").strip())
            )
            for fullname, username, role, password in users:
                if len(password) < 6:
                    raise ValueError(f"{username} password must be at least 6 characters.")
                cur.execute(
                    'INSERT INTO "User" (FullName, Username, Password, Role, IsActive) '
                    'VALUES (%s, %s, %s, %s, TRUE) '
                    'ON CONFLICT (Username) DO UPDATE SET '
                    'FullName = EXCLUDED.FullName, Password = EXCLUDED.Password, '
                    'Role = EXCLUDED.Role, IsActive = TRUE RETURNING UserID',
                    (fullname, username, hash_password(password), role),
                )
                user_id = cur.fetchone()[0]
                cur.execute(
                    "DELETE FROM app_sessions WHERE user_id = %s",
                    (user_id,),
                )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    print("Configured user accounts are ready.")


if __name__ == "__main__":
    main()
