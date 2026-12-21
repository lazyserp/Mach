import html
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


def send_demo_request_email(name: str, company: str, work_email: str) -> bool:
    """Send a Book a Demo lead notification to the founder via Resend."""
    to_email = (settings.demo_notify_email or "aman@trymach.dev").strip()
    api_key = (settings.resend_api_key or "").strip()

    if not api_key:
        msg = (
            f"[mach.email] RESEND_API_KEY not configured — demo request from "
            f"{name} <{work_email}> ({company}) for {to_email}"
        )
        logger.warning(msg)
        print(msg, flush=True)
        return False

    safe_name = html.escape(name)
    safe_company = html.escape(company)
    safe_email = html.escape(work_email)

    html_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 28px 24px; color: #0d1613;">
      <div style="font-size: 20px; font-weight: 600; letter-spacing: -0.02em; margin-bottom: 20px;">
        Mach<span style="color: #10b981;">.</span> Demo Request
      </div>
      <table style="width: 100%; border-collapse: collapse; font-size: 14px; line-height: 1.5;">
        <tr>
          <td style="padding: 8px 0; color: #5d6e67; width: 110px;">Name</td>
          <td style="padding: 8px 0; font-weight: 500;">{safe_name}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #5d6e67; border-top: 1px solid #dce5e0;">Company</td>
          <td style="padding: 8px 0; font-weight: 500; border-top: 1px solid #dce5e0;">{safe_company}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #5d6e67; border-top: 1px solid #dce5e0;">Work email</td>
          <td style="padding: 8px 0; border-top: 1px solid #dce5e0;">
            <a href="mailto:{safe_email}" style="color: #047857; text-decoration: none;">{safe_email}</a>
          </td>
        </tr>
      </table>
      <p style="font-size: 12px; color: #5d6e67; margin-top: 24px;">
        Reply directly to this email to respond to {safe_name}.
      </p>
    </div>
    """.strip()

    text_body = (
        f"New Mach demo request\n\n"
        f"Name: {name}\n"
        f"Company: {company}\n"
        f"Work email: {work_email}\n"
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
                "reply_to": work_email,
                "subject": f"Demo request: {company} ({name})",
                "html": html_body,
                "text": text_body,
            },
            timeout=10.0,
        )
        if resp.status_code >= 400:
            msg = f"[mach.email] Resend HTTP {resp.status_code} for demo request ({work_email}): {resp.text[:300]}"
            logger.warning(msg)
            print(msg, flush=True)
            return False
        print(
            f"[mach.email] Sent demo request email from {work_email} to {to_email} (HTTP {resp.status_code})",
            flush=True,
        )
        return True
    except Exception as exc:
        msg = f"[mach.email] Exception sending demo request email from {work_email}: {exc}"
        logger.warning(msg)
        print(msg, flush=True)
        return False
