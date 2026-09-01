"""
NovaPay Authentication
----------------------
JSON-file backed user store with in-memory session tokens.
Passwords are stored as bcrypt hashes (passlib[bcrypt]).

Flow:
  POST /api/login  → validates credentials against users.json
                   → generates a UUID session token
                   → stores token → user mapping in _sessions dict
  GET  /api/me     → looks up token from Authorization header
                   → returns user info (no password hash)
  POST /api/logout → removes token from _sessions
"""

from __future__ import annotations

import json
import uuid
from pathlib import Path
from typing import Optional

from passlib.context import CryptContext

# ── Password hashing ───────────────────────────────────────────────────────────
_pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def hash_password(plain: str) -> str:
    return _pwd_context.hash(plain)

def verify_password(plain: str, hashed: str) -> bool:
    # Graceful fallback: if stored value looks like a legacy plaintext entry
    # (not a bcrypt hash starting with $2b$), compare directly so existing
    # sessions aren't broken on first startup after the upgrade.
    if not hashed.startswith("$2b$") and not hashed.startswith("$2a$"):
        return plain == hashed
    return _pwd_context.verify(plain, hashed)

# ── User store ─────────────────────────────────────────────────────────────────
_USERS_FILE = Path(__file__).parent / "users.json"

def _load_users() -> list[dict]:
    with open(_USERS_FILE, "r") as f:
        return json.load(f)["users"]

def get_user_by_email(email: str) -> Optional[dict]:
    for user in _load_users():
        if user["email"].lower() == email.lower().strip():
            return user
    return None

def add_user(name: str, email: str, password: str, role: str = "customer") -> dict:
    """Add a new user to users.json. Password is bcrypt-hashed before storage."""
    data = json.loads(_USERS_FILE.read_text())
    new_user = {
        "id": f"usr_{str(uuid.uuid4())[:8]}",
        "name": name,
        "email": email.lower().strip(),
        "password_hash": hash_password(password),
        "role": role,
    }
    # Prevent duplicate emails
    existing = [u for u in data["users"] if u["email"] == new_user["email"]]
    if existing:
        raise ValueError(f"User with email {email} already exists.")
    data["users"].append(new_user)
    _USERS_FILE.write_text(json.dumps(data, indent=2))
    return {k: v for k, v in new_user.items() if k != "password_hash"}

# ── Session store (in-memory) ──────────────────────────────────────────────────
_sessions: dict[str, dict] = {}  # token → user info (no password hash)

def create_session(user: dict) -> str:
    """Create a session token for a verified user. Returns the token string."""
    token = str(uuid.uuid4())
    _sessions[token] = {
        "id":    user["id"],
        "name":  user["name"],
        "email": user["email"],
        "role":  user["role"],
    }
    return token

def get_session(token: str) -> Optional[dict]:
    """Look up a session by token. Returns user info or None if invalid."""
    return _sessions.get(token)

def delete_session(token: str) -> None:
    """Remove a session (logout)."""
    _sessions.pop(token, None)

# ── Auth helpers ───────────────────────────────────────────────────────────────
def login(email: str, password: str) -> Optional[str]:
    """
    Validate credentials and return a session token on success, None on failure.
    Supports both bcrypt hashes (password_hash field) and legacy plaintext
    (password field) so the migration is non-breaking on first startup.
    """
    if not email or not password:
        return None
    user = get_user_by_email(email)
    if not user:
        return None
    # Support both old field name ("password") and new ("password_hash")
    stored = user.get("password_hash") or user.get("password", "")
    if not verify_password(password, stored):
        return None
    return create_session(user)

def get_current_user(authorization: Optional[str]) -> Optional[dict]:
    """
    Extract Bearer token from Authorization header and return the session user.
    Returns None if header is missing or token is invalid.
    """
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.removeprefix("Bearer ").strip()
    return get_session(token)
