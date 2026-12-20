import logging

import httpx

from app.core.config import settings

logger = logging.getLogger("mach.email")


def send_password_reset_email(to_email: str, reset_url: str, full_name: str = "") -> bool:
    """Send a password reset email via Resend (or log the link in local dev if unconfigured)."""
    api_key = (settings.resend_api_key or "").strip()
    greeting = f"Hi {full_name.strip().split()[0]}," if full_name.strip() else "Hi,"

    if not api_key:
        msg = f"[mach.email] RESEND_API_KEY not configured — reset link for {to_email}: {reset_url}"
        logger.warning(msg)
        print(msg, flush=True)
        return False

    html_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px; color: #141418;">
      <div style="font-size: 22px; font-weight: 700; letter-spacing: -0.02em; margin-bottom: 24px;">
        Mach<span style="color: #9b4d76;">.</span>
      </div>
      <p style="font-size: 15px; line-height: 1.6; margin: 0 0 14px;">{greeting}</p>
      <p style="font-size: 15px; line-height: 1.6; margin: 0 0 24px; color: #4a4d57;">
        We received a request to reset your Mach password. Click the button below to choose a new password. This link expires in 30 minutes.
      </p>
      <a href="{reset_url}" style="display: inline-block; background: #141418; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 22px; border-radius: 8px;">
        Reset password
      </a>
      <p style="font-size: 12.5px; line-height: 1.6; color: #7a7e8a; margin-top: 28px;">
        If you didn't request this, you can safely ignore this email.
      </p>
    </div>
    """.strip()

    text_body = (
        f"{greeting}\n\n"
        f"Reset your Mach password using this link (expires in 30 minutes):\n{reset_url}\n\n"
        "If you didn't request this, you can safely ignore this email."
    )

    try:
        resp = httpx.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "from": settings.email_from,
                "to": [to_email],
                "subject": "Reset your Mach password",
                "html": html_body,
                "text": text_body,
            },
            timeout=10.0,
        )
        if resp.status_code >= 400:
            msg = f"[mach.email] Resend HTTP {resp.status_code} for {to_email}: {resp.text[:300]}"
            logger.warning(msg)
            print(msg, flush=True)
            return False
        print(f"[mach.email] Sent password reset email to {to_email} (HTTP {resp.status_code})", flush=True)
        return True
    except Exception as exc:
        msg = f"[mach.email] Exception sending password reset email to {to_email}: {exc}"
        logger.warning(msg)
        print(msg, flush=True)
        return False
