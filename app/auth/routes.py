import json
import os
import re
import secrets
import smtplib
import threading
import time
import urllib.request
from datetime import datetime
from email.message import EmailMessage
from dotenv import load_dotenv
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

from app.database import get_connection
from app.auth.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _ensure_users_table():
    conn = get_connection()
    try:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                provider TEXT DEFAULT 'email',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        # Add provider column if upgrading an older users table
        cols = [row["name"] for row in conn.execute("PRAGMA table_info(users)").fetchall()]
        if "provider" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN provider TEXT DEFAULT 'email'")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS password_resets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT NOT NULL,
                otp_code TEXT NOT NULL,
                expires_at INTEGER NOT NULL,
                used INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        conn.commit()
    finally:
        conn.close()


_ensure_users_table()


class UserRegister(BaseModel):
    name: str
    email: str
    password: str


class UserLogin(BaseModel):
    email: str
    password: str


class OAuthLoginRequest(BaseModel):
    provider: str  # "google" | "github"
    email: str
    name: str | None = None


class GoogleTokenRequest(BaseModel):
    access_token: str | None = None
    id_token: str | None = None


class ForgotPasswordRequest(BaseModel):
    email: str


class VerifyOtpRequest(BaseModel):
    email: str
    otp: str


class ResetPasswordRequest(BaseModel):
    email: str
    otp: str
    new_password: str


def _get_smtp_config() -> dict:
    """Load fresh SMTP configuration from .env and environment variables."""
    load_dotenv(override=True)
    smtp_user = os.getenv("SMTP_USER", "").strip()
    smtp_pass = os.getenv("SMTP_PASS", "").replace(" ", "").strip()
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_from = os.getenv("SMTP_FROM", smtp_user).strip()
    return {
        "configured": bool(smtp_user and smtp_pass),
        "user": smtp_user,
        "pass": smtp_pass,
        "host": smtp_host,
        "port": smtp_port,
        "from": smtp_from,
    }


def _send_email(to_email: str, subject: str, body: str) -> bool:
    """Send an email via SMTP if configured in environment variables."""
    cfg = _get_smtp_config()
    if not cfg["configured"]:
        return False

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = cfg["from"]
    msg["To"] = to_email
    msg.set_content(body)

    with smtplib.SMTP(cfg["host"], cfg["port"], timeout=15) as server:
        server.starttls()
        server.login(cfg["user"], cfg["pass"])
        server.send_message(msg)
    return True


def _send_otp_email(to_email: str, otp_code: str) -> bool:
    """Send OTP via SMTP (e.g. Gmail App Password) if configured in environment variables."""
    return _send_email(
        to_email=to_email,
        subject="DocuMind AI - Password Reset OTP",
        body=(
            f"Your DocuMind AI password reset OTP is: {otp_code}\n\n"
            "This code will expire in 10 minutes. If you did not request this, you can ignore this email."
        ),
    )


def _send_login_alert_async(to_email: str, name: str, provider: str = "Email") -> None:
    """Send a sign-in notification email in the background without blocking login."""
    def _worker():
        try:
            timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            _send_email(
                to_email=to_email,
                subject="DocuMind AI - New Login Notification",
                body=(
                    f"Hello {name},\n\n"
                    f"You have logged in to DocuMind AI using {provider} at {timestamp}.\n\n"
                    "If this was not you, please reset your password immediately.\n\n"
                    "— DocuMind AI"
                ),
            )
        except Exception as err:
            print(f"[Auth] Login alert email failed for {to_email}: {err}")

    threading.Thread(target=_worker, daemon=True).start()


def _user_dict(row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "provider": row["provider"] if "provider" in row.keys() else "email",
    }


@router.post("/register")
def register(payload: UserRegister):
    name = payload.name.strip()
    email = payload.email.strip().lower()
    password = payload.password

    if len(name) < 2:
        raise HTTPException(status_code=400, detail="Name must be at least 2 characters.")
    if not EMAIL_REGEX.match(email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")

    conn = get_connection()
    try:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(status_code=400, detail="An account with this email already exists.")

        pw_hash = hash_password(password)
        cursor = conn.execute(
            "INSERT INTO users (name, email, password, provider) VALUES (?, ?, ?, ?)",
            (name, email, pw_hash, "email"),
        )
        conn.commit()
        user_row = conn.execute("SELECT * FROM users WHERE id = ?", (cursor.lastrowid,)).fetchone()
        user_obj = _user_dict(user_row)
        token = create_access_token({"sub": user_obj["email"], "uid": user_obj["id"]})
        _send_login_alert_async(user_obj["email"], user_obj["name"], "Email Signup")

        return {
            "success": True,
            "message": "Account created successfully.",
            "access_token": token,
            "token_type": "bearer",
            "user": user_obj,
        }
    finally:
        conn.close()


@router.post("/login")
def login(payload: UserLogin):
    email = payload.email.strip().lower()
    password = payload.password

    if not EMAIL_REGEX.match(email) or not password:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    conn = get_connection()
    try:
        user_row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not user_row or not verify_password(password, user_row["password"]):
            raise HTTPException(status_code=401, detail="Invalid email or password.")

        user_obj = _user_dict(user_row)
        token = create_access_token({"sub": user_obj["email"], "uid": user_obj["id"]})
        _send_login_alert_async(user_obj["email"], user_obj["name"], "Email & Password")

        return {
            "success": True,
            "access_token": token,
            "token_type": "bearer",
            "user": user_obj,
        }
    finally:
        conn.close()


@router.post("/google-token")
def google_token_login(payload: GoogleTokenRequest):
    """Verify a real Google OAuth access_token or id_token with Google and sign the user in."""
    email = None
    display_name = None

    try:
        if payload.access_token:
            req = urllib.request.Request(
                "https://www.googleapis.com/oauth2/v3/userinfo",
                headers={"Authorization": f"Bearer {payload.access_token}"},
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                info = json.loads(resp.read().decode("utf-8"))
                email = info.get("email")
                display_name = info.get("name")
        elif payload.id_token:
            url = f"https://oauth2.googleapis.com/tokeninfo?id_token={payload.id_token}"
            with urllib.request.urlopen(url, timeout=10) as resp:
                info = json.loads(resp.read().decode("utf-8"))
                email = info.get("email")
                display_name = info.get("name")
        else:
            raise HTTPException(status_code=400, detail="Missing Google token.")
    except HTTPException:
        raise
    except Exception as err:
        raise HTTPException(status_code=401, detail=f"Google token verification failed: {err}")

    if not email:
        raise HTTPException(status_code=401, detail="Google account did not return an email address.")

    email = email.strip().lower()
    display_name = (display_name or email.split("@")[0]).strip()

    conn = get_connection()
    try:
        user_row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not user_row:
            cursor = conn.execute(
                "INSERT INTO users (name, email, password, provider) VALUES (?, ?, ?, ?)",
                (display_name, email, "oauth:google", "google"),
            )
            conn.commit()
            user_row = conn.execute("SELECT * FROM users WHERE id = ?", (cursor.lastrowid,)).fetchone()

        user_obj = _user_dict(user_row)
        token = create_access_token({"sub": user_obj["email"], "uid": user_obj["id"]})
        _send_login_alert_async(user_obj["email"], user_obj["name"], "Google")

        return {
            "success": True,
            "access_token": token,
            "token_type": "bearer",
            "user": user_obj,
        }
    finally:
        conn.close()


@router.post("/oauth")
def oauth_login(payload: OAuthLoginRequest):
    provider = payload.provider.strip().lower()
    if provider not in {"google", "github"}:
        raise HTTPException(status_code=400, detail="Unsupported OAuth provider.")

    email = payload.email.strip().lower()
    if not EMAIL_REGEX.match(email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    display_name = (payload.name or email.split("@")[0]).strip() or "User"

    conn = get_connection()
    try:
        user_row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not user_row:
            # Create account automatically on first OAuth sign-in
            cursor = conn.execute(
                "INSERT INTO users (name, email, password, provider) VALUES (?, ?, ?, ?)",
                (display_name, email, f"oauth:{provider}", provider),
            )
            conn.commit()
            user_row = conn.execute("SELECT * FROM users WHERE id = ?", (cursor.lastrowid,)).fetchone()

        user_obj = _user_dict(user_row)
        token = create_access_token({"sub": user_obj["email"], "uid": user_obj["id"]})
        _send_login_alert_async(user_obj["email"], user_obj["name"], provider.title())

        return {
            "success": True,
            "access_token": token,
            "token_type": "bearer",
            "user": user_obj,
        }
    finally:
        conn.close()


@router.post("/google-token")
def google_token_login(payload: GoogleTokenRequest):
    """Verify a real Google OAuth access_token or id_token with Google and sign the user in."""
    email = None
    display_name = None

    try:
        if payload.access_token:
            req = urllib.request.Request(
                "https://www.googleapis.com/oauth2/v3/userinfo",
                headers={"Authorization": f"Bearer {payload.access_token}"},
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                info = json.loads(resp.read().decode("utf-8"))
                email = info.get("email")
                display_name = info.get("name")
        elif payload.id_token:
            url = f"https://oauth2.googleapis.com/tokeninfo?id_token={payload.id_token}"
            with urllib.request.urlopen(url, timeout=10) as resp:
                info = json.loads(resp.read().decode("utf-8"))
                email = info.get("email")
                display_name = info.get("name")
        else:
            raise HTTPException(status_code=400, detail="Missing Google token.")
    except HTTPException:
        raise
    except Exception as err:
        raise HTTPException(status_code=401, detail=f"Google token verification failed: {err}")

    if not email:
        raise HTTPException(status_code=401, detail="Google account did not return an email address.")

    email = email.strip().lower()
    display_name = (display_name or email.split("@")[0]).strip()

    conn = get_connection()
    try:
        user_row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not user_row:
            cursor = conn.execute(
                "INSERT INTO users (name, email, password, provider) VALUES (?, ?, ?, ?)",
                (display_name, email, "oauth:google", "google"),
            )
            conn.commit()
            user_row = conn.execute("SELECT * FROM users WHERE id = ?", (cursor.lastrowid,)).fetchone()

        user_obj = _user_dict(user_row)
        token = create_access_token({"sub": user_obj["email"], "uid": user_obj["id"]})
        _send_login_alert_async(user_obj["email"], user_obj["name"], "Google")

        return {
            "success": True,
            "access_token": token,
            "token_type": "bearer",
            "user": user_obj,
        }
    finally:
        conn.close()


@router.get("/accounts")
def list_provider_accounts(provider: str | None = None):
    """Return previously signed-in accounts (optionally filtered by provider) for the account chooser."""
    conn = get_connection()
    try:
        if provider:
            rows = conn.execute(
                "SELECT id, name, email, provider FROM users WHERE provider = ? ORDER BY id DESC LIMIT 10",
                (provider.strip().lower(),),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT id, name, email, provider FROM users ORDER BY id DESC LIMIT 10"
            ).fetchall()
        return {"success": True, "accounts": [_user_dict(r) for r in rows]}
    finally:
        conn.close()


@router.get("/me")
def get_me(authorization: str | None = Header(default=None)):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated.")

    token = authorization.split(" ", 1)[1].strip()
    payload = decode_access_token(token)
    if not payload or not payload.get("sub"):
        raise HTTPException(status_code=401, detail="Invalid or expired session token.")

    conn = get_connection()
    try:
        user_row = conn.execute("SELECT * FROM users WHERE email = ?", (payload["sub"],)).fetchone()
        if not user_row:
            # Rehydrate user row from verified JWT claims if ephemeral cloud DB reset
            email = payload["sub"].strip().lower()
            fallback_name = email.split("@")[0] or "User"
            cursor = conn.execute(
                "INSERT INTO users (name, email, password, provider) VALUES (?, ?, ?, ?)",
                (fallback_name, email, "session:rehydrated", "email"),
            )
            conn.commit()
            user_row = conn.execute("SELECT * FROM users WHERE id = ?", (cursor.lastrowid,)).fetchone()
        return {"success": True, "user": _user_dict(user_row)}
    finally:
        conn.close()


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest):
    email = payload.email.strip().lower()
    if not EMAIL_REGEX.match(email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    conn = get_connection()
    try:
        user_row = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if not user_row:
            raise HTTPException(status_code=404, detail="No account found with this email address.")

        otp_code = f"{secrets.randbelow(1_000_000):06d}"
        expires_at = int(time.time()) + 600  # 10 minutes

        conn.execute("UPDATE password_resets SET used = 1 WHERE email = ? AND used = 0", (email,))
        conn.execute(
            "INSERT INTO password_resets (email, otp_code, expires_at, used) VALUES (?, ?, ?, 0)",
            (email, otp_code, expires_at),
        )
        conn.commit()

        smtp_configured = _get_smtp_config()["configured"]
        email_sent = False
        smtp_error = ""
        if smtp_configured:
            try:
                email_sent = _send_otp_email(email, otp_code)
            except Exception as err:
                smtp_error = str(err)
                print(f"[Auth] SMTP email send failed for {email}: {err}")
                email_sent = False

        if email_sent:
            return {
                "success": True,
                "email_sent": True,
                "message": f"A 6-digit OTP has been sent to {email}.",
            }

        print(f"[Auth] Password Reset OTP for {email}: {otp_code}")
        return {
            "success": True,
            "email_sent": False,
            "dev_otp": otp_code,
            "message": (
                f"Failed to send email via SMTP ({smtp_error}). Use the generated OTP below to reset your password."
                if smtp_configured
                else "SMTP is not configured on this server. Use the generated OTP below to reset your password."
            ),
        }
    finally:
        conn.close()


@router.post("/verify-otp")
def verify_reset_otp(payload: VerifyOtpRequest):
    email = payload.email.strip().lower()
    otp = payload.otp.strip()

    if not EMAIL_REGEX.match(email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if len(otp) != 6 or not otp.isdigit():
        raise HTTPException(status_code=400, detail="Please enter a valid 6-digit OTP.")

    conn = get_connection()
    try:
        reset_row = conn.execute(
            """
            SELECT * FROM password_resets
            WHERE email = ? AND used = 0
            ORDER BY id DESC LIMIT 1
            """,
            (email,),
        ).fetchone()

        if not reset_row or reset_row["otp_code"] != otp:
            raise HTTPException(status_code=400, detail="Invalid OTP code.")
        if reset_row["expires_at"] < int(time.time()):
            raise HTTPException(status_code=400, detail="OTP has expired. Please request a new one.")

        return {
            "success": True,
            "message": "OTP verified. Please enter your new password.",
        }
    finally:
        conn.close()


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest):
    email = payload.email.strip().lower()
    otp = payload.otp.strip()
    new_password = payload.new_password

    if not EMAIL_REGEX.match(email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if len(otp) != 6 or not otp.isdigit():
        raise HTTPException(status_code=400, detail="Please enter a valid 6-digit OTP.")
    if len(new_password) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters.")

    conn = get_connection()
    try:
        reset_row = conn.execute(
            """
            SELECT * FROM password_resets
            WHERE email = ? AND used = 0
            ORDER BY id DESC LIMIT 1
            """,
            (email,),
        ).fetchone()

        if not reset_row or reset_row["otp_code"] != otp:
            raise HTTPException(status_code=400, detail="Invalid OTP code.")
        if reset_row["expires_at"] < int(time.time()):
            raise HTTPException(status_code=400, detail="OTP has expired. Please request a new one.")

        pw_hash = hash_password(new_password)
        conn.execute("UPDATE users SET password = ? WHERE email = ?", (pw_hash, email))
        conn.execute("UPDATE password_resets SET used = 1 WHERE id = ?", (reset_row["id"],))
        conn.commit()

        return {
            "success": True,
            "message": "Password reset successfully. You can now log in.",
        }
    finally:
        conn.close()
