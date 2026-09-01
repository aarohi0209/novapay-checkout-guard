"""Unit tests — Auth module: login, sessions, role validation, registration."""
from __future__ import annotations
import pytest
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import auth


# ── Login ──────────────────────────────────────────────────────────────────────

def test_valid_customer_login():
    token = auth.login("customer@novapay.com", "customer123")
    assert token is not None
    assert len(token) == 36  # UUID v4

def test_valid_engineer_login():
    token = auth.login("engineer@novapay.com", "engineer123")
    assert token is not None

def test_wrong_password_returns_none():
    token = auth.login("customer@novapay.com", "wrongpassword")
    assert token is None

def test_unknown_email_returns_none():
    token = auth.login("nobody@nowhere.com", "password123")
    assert token is None

def test_empty_email_returns_none():
    token = auth.login("", "customer123")
    assert token is None

def test_empty_password_returns_none():
    token = auth.login("customer@novapay.com", "")
    assert token is None

def test_case_insensitive_email():
    token = auth.login("CUSTOMER@NOVAPAY.COM", "customer123")
    assert token is not None

# ── Session management ─────────────────────────────────────────────────────────

def test_session_created_on_login():
    token = auth.login("admin@novapay.com", "admin123")
    user  = auth.get_session(token)
    assert user is not None
    assert user["email"] == "admin@novapay.com"

def test_session_contains_role():
    token = auth.login("analyst@novapay.com", "analyst123")
    user  = auth.get_session(token)
    assert user["role"] == "fraud_analyst"

def test_session_does_not_contain_password():
    token = auth.login("customer@novapay.com", "customer123")
    user  = auth.get_session(token)
    assert "password" not in user
    assert "password_hash" not in user

def test_logout_invalidates_session():
    token = auth.login("customer@novapay.com", "customer123")
    auth.delete_session(token)
    assert auth.get_session(token) is None

def test_invalid_token_returns_none():
    assert auth.get_session("not-a-real-token") is None

def test_get_current_user_from_bearer_header():
    token = auth.login("auditor@novapay.com", "auditor123")
    user  = auth.get_current_user(f"Bearer {token}")
    assert user is not None
    assert user["role"] == "auditor"

def test_get_current_user_missing_bearer_prefix():
    token = auth.login("auditor@novapay.com", "auditor123")
    user  = auth.get_current_user(token)   # no "Bearer " prefix
    assert user is None

def test_get_current_user_none_header():
    assert auth.get_current_user(None) is None

def test_get_current_user_empty_header():
    assert auth.get_current_user("") is None

# ── Registration ───────────────────────────────────────────────────────────────

def test_add_user_persists_and_returns_without_password():
    import uuid
    unique_email = f"test_{uuid.uuid4().hex[:8]}@example.com"
    new_user = auth.add_user(
        name="Test User", email=unique_email,
        password="testpass1", role="customer"
    )
    assert new_user["email"] == unique_email
    assert "password" not in new_user
    assert new_user["role"] == "customer"
    # Verify persisted — can now login
    token = auth.login(unique_email, "testpass1")
    assert token is not None
    # Cleanup: remove from users.json to keep state clean
    import json
    from pathlib import Path
    path = Path(__file__).parent.parent / "users.json"
    data = json.loads(path.read_text())
    data["users"] = [u for u in data["users"] if u["email"] != unique_email]
    path.write_text(json.dumps(data, indent=2))

def test_add_user_duplicate_email_raises():
    with pytest.raises(ValueError, match="already exists"):
        auth.add_user(
            name="Duplicate", email="customer@novapay.com",
            password="whatever", role="customer"
        )
