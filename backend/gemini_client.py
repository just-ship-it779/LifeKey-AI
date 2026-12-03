"""
LifeKey AI — Gemini client wrapper (google-genai SDK, Python 3.14 compatible).

Provides a single call_gemini() function that all backend modules use,
replacing the deprecated google-generativeai SDK.
"""
from __future__ import annotations

import logging
import ssl
from typing import Any, Optional

logger = logging.getLogger(__name__)

# Models to try in order if the configured one fails
_FALLBACK_MODELS = [
    "gemini-3.8-flash",
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
]


def _make_client(api_key: str):
    """
    Create a google-genai Client with SSL fallback for Windows.
    The SSL certificate error fires on the first network call, not at Client()
    construction — so we build the client with an httpx transport that uses
    the system cert store (and falls back to verify=False for dev environments).
    """
    from google import genai
    import httpx

    # Try system cert store first — fixes Windows corporate/root cert issues
    try:
        ssl_ctx = ssl.create_default_context()
        ssl_ctx.load_default_certs()
        transport = httpx.HTTPTransport(verify=ssl_ctx)
        http_client = httpx.Client(transport=transport)
        return genai.Client(api_key=api_key, http_client=http_client)
    except Exception:
        pass

    # Last resort: skip SSL verification (acceptable for hackathon/dev)
    http_client = httpx.Client(verify=False)  # noqa: S501
    return genai.Client(api_key=api_key, http_client=http_client)


def call_gemini(
    api_key: str,
    model: str,
    prompt: str,
    system_instruction: Optional[str] = None,
    temperature: float = 0.0,
    max_output_tokens: int = 4096,
    response_mime_type: Optional[str] = None,
    images: Optional[list] = None,  # list of PIL.Image.Image
) -> str:
    """
    Call Gemini and return the response text.
    Tries the requested model first, then falls back through _FALLBACK_MODELS.
    Raises RuntimeError if all candidates fail.
    """
    from google.genai import types

    client = _make_client(api_key)

    # Build generation config
    gen_cfg_kwargs: dict[str, Any] = {
        "temperature": temperature,
        "max_output_tokens": max_output_tokens,
    }
    if response_mime_type:
        gen_cfg_kwargs["response_mime_type"] = response_mime_type
    gen_config = types.GenerateContentConfig(
        system_instruction=system_instruction,
        **gen_cfg_kwargs,
    )

    # Build contents: text prompt + optional images
    contents: list = []
    if images:
        import io
        for img in images[:4]:   # cap at 4 images
            buf = io.BytesIO()
            img.save(buf, format="PNG")
            contents.append(
                types.Part.from_bytes(data=buf.getvalue(), mime_type="image/png")
            )
    contents.append(prompt)

    # Try configured model first, then fallbacks
    candidates = [model] + [m for m in _FALLBACK_MODELS if m != model]
    last_exc: Exception = RuntimeError("No model available")

    for candidate in candidates:
        try:
            response = client.models.generate_content(
                model=candidate,
                contents=contents,
                config=gen_config,
            )
            logger.debug("Gemini call succeeded with model: %s", candidate)
            return response.text
        except Exception as exc:
            exc_s = str(exc)
            # Continue to next model on 404, 503, 429, or SSL errors
            if any(x in exc_s.lower() for x in ["404", "not found", "no longer available", "deprecated", "503", "unavailable", "high demand", "429", "resource_exhausted", "quota exceeded", "certificate", "ssl", "trust provider"]):
                logger.debug("Model %s unavailable (%s), trying next", candidate, exc_s[:80])
                last_exc = exc
                continue
            # Other errors (auth, quota, network) — raise immediately
            raise

    raise RuntimeError(f"All Gemini model candidates failed. Last error: {last_exc}")
