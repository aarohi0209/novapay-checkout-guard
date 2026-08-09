"""
NovaPay Mock Authentication
---------------------------
JSON-file backed user store with in-memory session tokens.
Not production-ready — intentionally simple for capstone demo purposes.

Flow:
  POST /api/login  → validates credentials against users.json
                   → generates a UUID session token
                   → stores token → user mapping in _sessions dict
  GET  /api/me     → looks up token from Authorization header
                   → returns user info (no password)
  POST /api/logout → removes token from _sessions
"""

from __future__ import annotations

import json
import uuid
from pathlib import Path
from typing import Optional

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
    """Add a new user to users.json (for self-registration or admin creation)."""
    data = json.loads(_USERS_FILE.read_text())
    new_user = {
        "id": f"usr_{str(uuid.uuid4())[:8]}",
        "name": name,
        "email": email.lower().strip(),
        "password": password,
        "role": role,
    }
    # Prevent duplicate emails
    existing = [u for u in data["users"] if u["email"] == new_user["email"]]
    if existing:
        raise ValueError(f"User with email {email} already exists.")
    data["users"].append(new_user)
    _USERS_FILE.write_text(json.dumps(data, indent=2))
    return {k: v for k, v in new_user.items() if k != "password"}

# ── Session store (in-memory) ──────────────────────────────────────────────────
_sessions: dict[str, dict] = {}  # token → user info (no password)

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
    Plaintext password comparison — intentional for capstone demo scope.
    """
    user = get_user_by_email(email)
    if not user:
        return None
    if user["password"] != password:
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
