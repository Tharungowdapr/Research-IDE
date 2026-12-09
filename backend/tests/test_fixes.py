"""Unit tests for Research-IDE diagnostic fixes."""

import logging
import os
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest


def _make_user(**kwargs):
    defaults = {
        "id": "user-1",
        "preferred_provider": "groq",
        "preferred_model": None,
        "llm_api_keys": {},
        "ollama_base_url": None,
    }
    defaults.update(kwargs)
    return SimpleNamespace(**defaults)


def test_key_resolution_order_user_env_none(monkeypatch):
    from core.llm_client import build_llm_client_for_user
    from core.security import encrypt_api_key

    monkeypatch.setenv("GROQ_API_KEY", "env-groq-key")
    # 1. User key takes precedence over env key
    user = _make_user(llm_api_keys={"groq": encrypt_api_key("user-groq-key")})
    client = build_llm_client_for_user(user, provider="groq")
    assert client.api_key == "user-groq-key"

    # 2. Env key fallback when user has no key
    user_no_key = _make_user(llm_api_keys={})
    client_env = build_llm_client_for_user(user_no_key, provider="groq")
    assert client_env.api_key == "env-groq-key"

    # 3. None when neither user nor env key exists
    monkeypatch.delenv("XAI_API_KEY", raising=False)
    client_none = build_llm_client_for_user(user_no_key, provider="xai")
    assert client_none.api_key == ""


def test_decrypt_failure_fallback_and_error(monkeypatch):
    from core.llm_client import build_llm_client_for_user

    # Corrupt ciphertext that fails decryption
    user = _make_user(llm_api_keys={"xai": "not-valid-fernet-token"})

    # Falls back to env key when available
    monkeypatch.setenv("XAI_API_KEY", "env-xai-key")
    client = build_llm_client_for_user(user, provider="xai")
    assert client.api_key == "env-xai-key"

    # Raises clear error when no env key is available
    monkeypatch.delenv("XAI_API_KEY", raising=False)
    with pytest.raises(ValueError, match="Saved key could not be decrypted"):
        build_llm_client_for_user(user, provider="xai")


def test_xai_provider_and_grok_alias(monkeypatch):
    from core.llm_client import LLMClient, LLMProvider, build_llm_client_for_user

    client = LLMClient(provider="grok", api_key="test-key")
    assert client.provider == LLMProvider.XAI
    assert client.base_urls[LLMProvider.XAI] == "https://api.x.ai/v1"

    monkeypatch.setenv("XAI_API_KEY", "env-xai-key")
    user = _make_user(preferred_provider="grok", llm_api_keys={})
    user_client = build_llm_client_for_user(user)
    assert user_client.provider == LLMProvider.XAI
    assert user_client.api_key == "env-xai-key"


@pytest.mark.asyncio
async def test_no_retry_on_404_and_lists_models():
    from core.llm_client import LLMClient

    client = LLMClient(provider="xai", api_key="test-key", model="grok-nonexistent")
    req = httpx.Request("POST", "https://api.x.ai/v1/chat/completions")
    resp = httpx.Response(404, request=req, text="model not found")
    err = httpx.HTTPStatusError("404", request=req, response=resp)

    mock_handler = AsyncMock(side_effect=err)
    with patch.object(client, "_openai_complete", mock_handler):
        with pytest.raises(ValueError, match="Available models: grok-3"):
            await client._complete_with_retry("hi")
    assert mock_handler.call_count == 1


@pytest.mark.asyncio
async def test_retry_on_429_honours_retry_after():
    from core.llm_client import LLMClient

    client = LLMClient(provider="groq", api_key="test-key")
    req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
    resp = httpx.Response(429, request=req, headers={"Retry-After": "0.01"}, text="rate limit")
    err = httpx.HTTPStatusError("429", request=req, response=resp)

    mock_handler = AsyncMock(side_effect=[err, ("ok", {"prompt_tokens": 1, "completion_tokens": 1})])
    with patch.object(client, "_openai_complete", mock_handler):
        content, _ = await client._complete_with_retry("hi")
    assert content == "ok"
    assert mock_handler.call_count == 2


def test_sqlite_warning_in_production(monkeypatch, caplog):
    from core.config import Settings

    monkeypatch.setenv("TESTING", "0")
    with caplog.at_level(logging.WARNING, logger="core.config"):
        Settings(
            DEBUG=False,
            DATABASE_URL="sqlite:///./test_prod.db",
            SECRET_KEY="a-very-strong-secret-key-for-testing",
            ENCRYPTION_KEY="12345678901234567890123456789012",
        )
    assert any("SQLite" in rec.message for rec in caplog.records)
