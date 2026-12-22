import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest

from api.routes import agents


@pytest.mark.asyncio
async def test_stage_stream_returns_status_and_result(monkeypatch):
    handler = AsyncMock(return_value={"gaps": []})
    monkeypatch.setattr(agents, "analyze_gaps", handler)

    response = await agents.stream_agent_stage(
        "gaps", agents.AgentRequest(project_id="project"), SimpleNamespace(id="user"), None
    )
    events = [json.loads(chunk.removeprefix("data: ")) async for chunk in response.body_iterator]

    assert [event["type"] for event in events] == ["status", "done"]
    assert events[1]["data"] == {"gaps": []}
    handler.assert_awaited_once()


@pytest.mark.asyncio
@pytest.mark.parametrize("replace", [False, True])
async def test_results_save_replaces_only_when_requested(monkeypatch, replace):
    user = SimpleNamespace(id="user")
    authorize = Mock()
    save = Mock()
    monkeypatch.setattr(agents, "_get_project", authorize)
    monkeypatch.setattr(agents, "_get_output", Mock(return_value={"old": 1, "notes": "old notes"}))
    monkeypatch.setattr(agents, "_save_output", save)

    response = await agents.upload_results(
        agents.ResultsUploadRequest(project_id="project", metrics={"latency": "12 ms"}, replace=replace),
        user,
        None,
    )

    expected = {"latency": "12 ms"} if replace else {"old": 1, "notes": "old notes", "latency": "12 ms"}
    authorize.assert_called_once_with("project", "user", None)
    save.assert_called_once_with(None, "project", "user_results", expected)
    assert response["metrics"] == expected


def test_manuscript_routes_have_one_handler_each():
    for path in ("/regenerate-section", "/{project_id}/download/latex"):
        assert sum(route.path == path for route in agents.router.routes) == 1
