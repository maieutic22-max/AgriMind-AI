"""
Unit and Integration Tests for Central Agentic AI Assistant (Member 4 - D27).
"""

from fastapi.testclient import TestClient
from app.main import app
from app.modules.ai_assistant.tools import (
    get_farm_finances,
    check_inventory,
    get_plot_details,
    simulate_crop_scenario,
    get_weather_advisory,
    execute_tool
)
from app.modules.ai_assistant.assistant_service import assistant_service

client = TestClient(app)


def test_tools_execution():
    """Verify tool execution returns contract-compliant structured dictionaries."""
    fin = get_farm_finances()
    assert fin["status"] == "success"
    assert fin["is_mock"] is True
    assert "cash_balance" in fin["data"]
    assert fin["data"]["cash_balance"] == 25000.0

    inv = check_inventory()
    assert inv["status"] == "success"
    assert len(inv["items"]) > 0
    assert "low_stock_alerts" in inv

    plots = get_plot_details()
    assert plots["status"] == "success"
    assert plots["total_plots"] == 3

    sim = simulate_crop_scenario("Maize", "Soybean", 3.0)
    assert sim["status"] == "success"
    assert "comparison" in sim["simulation"]
    assert "profit_delta_inr" in sim["simulation"]["comparison"]

    weather = get_weather_advisory()
    assert weather["status"] == "success"
    assert "forecast" in weather

    # Test unknown tool handled cleanly
    unknown = execute_tool("non_existent_tool", {})
    assert unknown["status"] == "error"


def test_assistant_chat_endpoint_finances():
    """Verify chat turn with financial query triggers tool calling."""
    payload = {
        "prompt": "Can I afford to plant 3 acres of Maize? Check my cash balance."
    }
    response = client.post("/api/v1/assistant/chat", json=payload)
    assert response.status_code == 200

    data = response.json()
    assert data["success"] is True
    assert "data" in data

    res_data = data["data"]
    assert "conversation_id" in res_data
    assert "reply" in res_data
    assert "tools_executed" in res_data

    # Verify get_farm_finances was executed
    executed_names = [t["tool"] for t in res_data["tools_executed"]]
    assert "get_farm_finances" in executed_names

    # Verify conversation history persisted for session
    conv_id = res_data["conversation_id"]
    hist_response = client.get(f"/api/v1/assistant/history/{conv_id}")
    assert hist_response.status_code == 200
    hist_data = hist_response.json()
    assert hist_data["success"] is True
    assert hist_data["total_messages"] >= 2


def test_assistant_chat_endpoint_inventory():
    """Verify chat turn querying seed inventory triggers check_inventory tool."""
    payload = {
        "prompt": "Do we have enough hybrid seeds in inventory?"
    }
    response = client.post("/api/v1/assistant/chat", json=payload)
    assert response.status_code == 200

    data = response.json()
    res_data = data["data"]
    executed_names = [t["tool"] for t in res_data["tools_executed"]]
    assert "check_inventory" in executed_names
    assert "seed" in res_data["reply"].lower() or "inventory" in res_data["reply"].lower()


def test_assistant_reset_session():
    """Verify session reset clears in-memory context."""
    conv_id = "test-session-reset-123"
    client.post("/api/v1/assistant/chat", json={
        "prompt": "What is the weather?",
        "conversation_id": conv_id
    })

    # Reset
    reset_res = client.post(f"/api/v1/assistant/reset?conversation_id={conv_id}")
    assert reset_res.status_code == 200
    assert reset_res.json()["cleared"] is True

    # History should be empty
    hist_res = client.get(f"/api/v1/assistant/history/{conv_id}")
    assert hist_res.json()["total_messages"] == 0
