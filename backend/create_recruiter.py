import getpass
import sys

from app.core.security import hash_password
from app.db import database as db


def main() -> None:
    db.init_db()

    print("=== Mach — Provision Recruiter Account ===")
    full_name = input("Full name: ").strip()
    company_name = input("Company name: ").strip()
    email = input("Email: ").strip().lower()
    password = getpass.getpass("Password (min 8 chars): ")

    if not full_name:
        print("Error: Full name is required.")
        sys.exit(1)

    if not email or "@" not in email:
        print("Error: Valid email is required.")
        sys.exit(1)

    if len(password) < 8:
        print("Error: Password must be at least 8 characters.")
        sys.exit(1)

    if db.get_user_by_email(email):
        print(f"Error: {email} is already registered.")
        sys.exit(1)

    password_hash = hash_password(password)
    user = db.create_user(
        email=email,
        password_hash=password_hash,
        full_name=full_name,
        role="recruiter",
        company_name=company_name,
    )

    print(
        f"\nCreated recruiter account:\n"
        f"  ID:      {user['id']}\n"
        f"  Name:    {user['full_name']}\n"
        f"  Company: {user['company_name'] or '(none)'}\n"
        f"  Email:   {user['email']}"
    )


if __name__ == "__main__":
    main()
