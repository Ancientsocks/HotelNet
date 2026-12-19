"""HotelNet FastAPI application.

All endpoints operate on an in-memory simulated hotel network. No real network
device is contacted or configured.
"""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import diagnostics, scenarios
from .catalog import CAST_DIRECTORY_HOST, CAST_PORT, SIMULATION_NOTE
from .schemas import (
    ApiError,
    CastingRequest,
    DeviceUpdateRequest,
    DhcpRequest,
    DiagnosticRequest,
    DnsRequest,
    PingRequest,
    ScenarioExecuteRequest,
    SettingsUpdateRequest,
    WifiConnectRequest,
)
from .simulator import HotelNetwork

engine = HotelNetwork()

app = FastAPI(
    title="HotelNet API",
    version="1.0.0",
    description=(
        "REST API for HotelNet, an educational hotel network and smart-TV casting troubleshooting simulator. "
        "All results are simulated in memory."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Structured error handling
# ---------------------------------------------------------------------------


@app.exception_handler(ApiError)
async def api_error_handler(_: Request, exc: ApiError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content=exc.to_body())


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    fields: dict[str, str] = {}
    details: list[str] = []
    for err in exc.errors():
        loc = [str(part) for part in err.get("loc", []) if part not in ("body", "query", "path")]
        field = ".".join(loc) or "request"
        msg = err.get("msg", "Invalid value")
        fields[field] = msg
        details.append(f"{field}: {msg}")
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Request validation failed. " + ("; ".join(details) if details else ""),
                "fields": fields,
                "details": details,
            }
        },
    )


@app.exception_handler(StarletteHTTPException)
async def http_error_handler(_: Request, exc: StarletteHTTPException) -> JSONResponse:
    code = "NOT_FOUND" if exc.status_code == 404 else "HTTP_ERROR"
    message = "The requested resource was not found." if exc.status_code == 404 else str(exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": code, "message": message, "fields": {}, "details": []}},
    )


# ---------------------------------------------------------------------------
# General
# ---------------------------------------------------------------------------


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "HotelNet API",
        "version": "1.0.0",
        "simulated": True,
        "simulation_note": SIMULATION_NOTE,
        "cast_directory": CAST_DIRECTORY_HOST,
        "cast_port": CAST_PORT,
    }


# ---------------------------------------------------------------------------
# Network overview
# ---------------------------------------------------------------------------


@app.get("/api/network/summary")
def network_summary() -> dict[str, Any]:
    return engine.compute_summary()


@app.get("/api/network/topology")
def network_topology() -> dict[str, Any]:
    return engine.get_topology()


@app.get("/api/network/segments")
def network_segments() -> dict[str, Any]:
    return engine.get_segments_payload()


@app.get("/api/network/settings")
def network_settings() -> dict[str, Any]:
    return engine.settings_public()


@app.put("/api/network/settings")
def update_network_settings(payload: SettingsUpdateRequest) -> dict[str, Any]:
    return engine.update_settings(payload)


@app.post("/api/network/reset")
def reset_network() -> dict[str, Any]:
    engine.reset(clear_history=True)
    return {
        "message": "The simulated network was reset to the healthy baseline.",
        "summary": engine.compute_summary(),
        "simulated": True,
    }


# ---------------------------------------------------------------------------
# Devices
# ---------------------------------------------------------------------------


@app.get("/api/devices")
def list_devices() -> dict[str, Any]:
    devices = engine.list_devices()
    return {"devices": devices, "count": len(devices), "simulated": True}


@app.get("/api/devices/{device_id}")
def get_device(device_id: str) -> dict[str, Any]:
    return engine.get_device_public(device_id)


@app.put("/api/devices/{device_id}")
def update_device(device_id: str, payload: DeviceUpdateRequest) -> dict[str, Any]:
    return engine.update_device(device_id, payload)


@app.post("/api/devices/{device_id}/wifi/connect")
def wifi_connect(device_id: str, payload: WifiConnectRequest) -> dict[str, Any]:
    return engine.wifi_connect(device_id, payload)


@app.post("/api/devices/{device_id}/wifi/disconnect")
def wifi_disconnect(device_id: str) -> dict[str, Any]:
    return engine.wifi_disconnect(device_id)


# ---------------------------------------------------------------------------
# Wi-Fi
# ---------------------------------------------------------------------------


@app.get("/api/wifi/networks")
def wifi_networks() -> dict[str, Any]:
    return engine.get_wifi_networks()


# ---------------------------------------------------------------------------
# IP address management
# ---------------------------------------------------------------------------


@app.get("/api/ipam/leases")
def list_leases() -> dict[str, Any]:
    leases = engine.list_leases()
    return {"leases": leases, "count": len(leases), "simulated": True}


@app.post("/api/simulate/dhcp")
def simulate_dhcp(payload: DhcpRequest) -> dict[str, Any]:
    return engine.dhcp_allocate(payload.device_id)


# ---------------------------------------------------------------------------
# DNS, ping and diagnostics
# ---------------------------------------------------------------------------


@app.post("/api/simulate/dns")
def simulate_dns(payload: DnsRequest) -> dict[str, Any]:
    return engine.dns_lookup(payload.device_id, payload.hostname, record=True)


@app.post("/api/simulate/ping")
def simulate_ping(payload: PingRequest) -> dict[str, Any]:
    return diagnostics.simulate_ping(
        engine, payload.source_id, payload.destination_id, payload.target_ip
    )


@app.post("/api/diagnostics/run")
def run_diagnostic(payload: DiagnosticRequest) -> dict[str, Any]:
    return diagnostics.run_diagnostic(engine, payload)


@app.post("/api/diagnostics/casting")
def run_casting(payload: CastingRequest) -> dict[str, Any]:
    return diagnostics.run_casting(engine, payload.phone_id, payload.tv_id)


@app.get("/api/diagnostics/history")
def diagnostic_history(
    limit: int = Query(default=50, ge=1, le=200),
    kind: str | None = Query(default=None),
) -> dict[str, Any]:
    if kind is not None and kind not in {
        "diagnostic",
        "casting",
        "scenario",
        "config",
        "wifi",
        "dhcp",
    }:
        raise ApiError(
            422,
            "VALIDATION_ERROR",
            "Unknown history kind.",
            fields={"kind": "Use diagnostic, casting, scenario, config, wifi or dhcp."},
        )
    items = engine.get_history(limit=limit, kind=kind)
    return {
        "items": items,
        "count": len(items),
        "total_stored": len(engine.history),
        "simulated": True,
    }


@app.delete("/api/diagnostics/history")
def clear_diagnostic_history() -> dict[str, Any]:
    cleared = engine.clear_history()
    return {
        "message": f"Cleared {cleared} log entr{'y' if cleared == 1 else 'ies'}.",
        "cleared": cleared,
        "simulated": True,
    }


# ---------------------------------------------------------------------------
# Scenarios
# ---------------------------------------------------------------------------


@app.get("/api/scenarios")
def get_scenarios() -> dict[str, Any]:
    return scenarios.list_scenarios(engine)


@app.get("/api/scenarios/active")
def get_active_scenario() -> dict[str, Any]:
    return scenarios.get_active_state(engine)


@app.post("/api/scenarios/{scenario_id}/execute")
def execute_scenario(scenario_id: str, payload: ScenarioExecuteRequest | None = None) -> dict[str, Any]:
    mode = payload.mode if payload is not None else "training"
    return scenarios.execute_scenario(engine, scenario_id, mode)


@app.post("/api/scenarios/active/reveal")
def reveal_scenario() -> dict[str, Any]:
    return scenarios.reveal_root_cause(engine)


@app.post("/api/scenarios/active/fix")
def fix_scenario() -> dict[str, Any]:
    return scenarios.apply_fix_and_verify(engine)


@app.post("/api/scenarios/active/exit")
def exit_scenario() -> dict[str, Any]:
    return scenarios.exit_scenario(engine)
