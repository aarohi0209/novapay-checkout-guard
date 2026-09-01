#!/usr/bin/env python3
"""
One-shot migration: hash all plaintext passwords in users.json with bcrypt.
Run once from the backend/ directory after installing requirements:

    pip install -r requirements.txt
    python migrate_passwords.py
"""
from __future__ import annotations
import json
from pathlib import Path
from passlib.context import CryptContext

_pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
_USERS_FILE = Path(__file__).parent / "users.json"

data = json.loads(_USERS_FILE.read_text())
migrated = 0
for user in data["users"]:
    plain = user.pop("password", None)
    if plain and not user.get("password_hash"):
        user["password_hash"] = _pwd_context.hash(plain)
        migrated += 1
    elif "password_hash" in user and user["password_hash"].startswith("$2"):
        pass  # already hashed, skip
_USERS_FILE.write_text(json.dumps(data, indent=2))
print(f"✅  Migrated {migrated} password(s) to bcrypt. users.json updated.")
