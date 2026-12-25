"""Accounts, sessions and per-visitor limits. Stored through ``db.user_rows``."""

from __future__ import annotations

import hashlib
import hmac
import os
import re
import secrets
import threading
import time
from collections import deque
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import HTTPException

from . import db
from .config import settings

SESSION_DAYS = 30
MIN_PASSWORD = 10
_EMAIL = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")

# ------------------------------------------------------------------ limits

_hits: dict[str, tuple[float, deque[float]]] = {}
_hits_lock = threading.Lock()


def limit(key: str, most: int, seconds: float, message: str) -> None:
    """Allow `most` calls per `seconds` for this key, then answer 429."""
    # shortcut: counts live in memory, so a restart clears them; move them to the database if KOI runs on several servers.
    now = time.monotonic()
    with _hits_lock:
        if len(_hits) > 5000:
            for k in [k for k, (span, d) in _hits.items() if not d or now - d[-1] > span]:
                del _hits[k]
        _, times = _hits.setdefault(key, (seconds, deque()))
        while times and now - times[0] > seconds:
            times.popleft()
        if len(times) >= most:
            raise HTTPException(429, message)
        times.append(now)


# ------------------------------------------------------------------ passwords

_hashing = threading.Semaphore(2)  # each hash needs 16 MB and real CPU time; the free host has little of either


def _scrypt(password: str, salt: bytes) -> bytes:
    with _hashing:
        return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=5, maxmem=64 * 1024 * 1024)


def _hash(password: str) -> str:
    salt = os.urandom(16)
    return f"{salt.hex()}${_scrypt(password, salt).hex()}"


def _matches(password: str, stored: str) -> bool:
    salt, digest = stored.split("$")
    return hmac.compare_digest(_scrypt(password, bytes.fromhex(salt)), bytes.fromhex(digest))


_NOBODY = f"{'00' * 16}${'00' * 64}"  # checked for unknown emails, so they take as long as known ones

# ------------------------------------------------------------------ accounts


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _new_session(user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    db.user_rows("DELETE FROM sessions WHERE expires_at < ?", (db.now_iso(),))
    expires = (datetime.now(UTC) + timedelta(days=SESSION_DAYS)).replace(microsecond=0).isoformat()
    db.user_rows("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)",
                 (_token_hash(token), user_id, expires))
    return token


def sign_up(email: str, password: str, address: str) -> str:
    """Create an account and return a session token."""
    email = email.strip().lower()
    if not _EMAIL.fullmatch(email) or not email.isprintable():
        raise HTTPException(422, "Enter a full email address, like name@example.com.")
    if len(password) < MIN_PASSWORD:
        raise HTTPException(422, f"Use at least {MIN_PASSWORD} characters for the password.")
    # The address can be faked by calling the backend directly, so a total cap backs it up.
    limit(f"signup:{address}", 10, 3600, "Too many new accounts from this network. Try again in an hour.")
    limit("signup", 200, 86400, "KOI has reached today's limit for new accounts. Try again tomorrow.")
    rows = db.user_rows("INSERT INTO users (email, password_hash, created_at) VALUES (?,?,?) "
                        "ON CONFLICT (email) DO NOTHING RETURNING id", (email, _hash(password), db.now_iso()))
    if not rows:
        raise HTTPException(409, "That email already has an account. Sign in instead.")
    return _new_session(rows[0]["id"])


def sign_in(email: str, password: str) -> str:
    email = email.strip().lower()
    if not email.isprintable():
        raise HTTPException(401, "That email and password do not match.")
    limit(f"login:{email}", 10, 900, "Too many tries for this email. Wait 15 minutes and try again.")
    limit("login", 120, 60, "KOI is busy. Try again in a minute.")
    rows = db.user_rows("SELECT id, password_hash FROM users WHERE email=?", (email,))
    if not _matches(password, rows[0]["password_hash"] if rows else _NOBODY) or not rows:
        raise HTTPException(401, "That email and password do not match.")
    return _new_session(rows[0]["id"])


def sign_out(token: str) -> None:
    db.user_rows("DELETE FROM sessions WHERE token_hash=?", (_token_hash(token),))


def owner_of(token: str) -> str | None:
    """The signed-in user's id as text (the owner of watchlists and reports), or None."""
    if not token:
        return None
    rows = db.user_rows("SELECT user_id FROM sessions WHERE token_hash=? AND expires_at > ?",
                        (_token_hash(token), db.now_iso()))
    return str(rows[0]["user_id"]) if rows else None


# ------------------------------------------------------------------ admin


def is_admin(owner: str) -> bool:
    return owner.isdigit() and bool(db.user_rows("SELECT 1 AS yes FROM admins WHERE user_id=?", (int(owner),)))


def become_admin(owner: str, password: str) -> None:
    """Emails are not verified, so admin rights come from knowing the server's KOI_PASSWORD, not from an address."""
    limit("admin", 10, 900, "Too many tries. Wait 15 minutes and try again.")
    if not settings.admin_password or not hmac.compare_digest(password.encode(), settings.admin_password.encode()):
        raise HTTPException(403, "That admin password is not right.")
    db.user_rows("INSERT INTO admins (user_id) VALUES (?) ON CONFLICT (user_id) DO NOTHING", (int(owner),))


def everyone() -> list[dict[str, Any]]:
    return db.user_rows(
        "SELECT u.id, u.email, u.created_at, "
        "(SELECT COUNT(*) FROM analysis_reports r WHERE r.owner = CAST(u.id AS TEXT)) AS reports, "
        "(SELECT COUNT(*) FROM watchlists w WHERE w.name = CAST(u.id AS TEXT)) AS watching, "
        "(SELECT MAX(v.viewed_at) FROM recently_viewed v WHERE v.owner = CAST(u.id AS TEXT)) AS last_company_view, "
        "(SELECT COUNT(*) FROM admins a WHERE a.user_id = u.id) AS admin "
        "FROM users u ORDER BY u.id DESC")


def reset_password(user_id: int) -> str:
    """Set a random password, sign the account out everywhere, and return the password once."""
    password = secrets.token_urlsafe(12)
    if not db.user_rows("UPDATE users SET password_hash=? WHERE id=? RETURNING id", (_hash(password), user_id)):
        raise HTTPException(404, "Account not found")
    db.user_rows("DELETE FROM sessions WHERE user_id=?", (user_id,))
    return password


def delete(user_id: int) -> None:
    # The user row goes last: if this stops halfway, the account is still listed and can be deleted again.
    for sql, key in (("DELETE FROM sessions WHERE user_id=?", user_id), ("DELETE FROM admins WHERE user_id=?", user_id),
                     ("DELETE FROM analysis_reports WHERE owner=?", str(user_id)),
                     ("DELETE FROM watchlists WHERE name=?", str(user_id)),
                     ("DELETE FROM recently_viewed WHERE owner=?", str(user_id)),
                     ("DELETE FROM users WHERE id=?", user_id)):
        db.user_rows(sql, (key,))
