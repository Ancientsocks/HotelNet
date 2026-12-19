"""Pydantic request models and API error type for HotelNet."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

Operation = Literal[
    "ping",
    "ip_config",
    "dns",
    "gateway",
    "discovery",
    "vlan",
    "port",
]
ScenarioMode = Literal["training", "challenge"]
IpMode = Literal["dhcp", "static"]
Band = Literal["2.4 GHz", "5 GHz"]


class ApiError(Exception):
    """Domain error returned as a structured JSON error response."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        *,
        fields: dict[str, str] | None = None,
        details: list[str] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.fields = fields or {}
        self.details = details or []

    def to_body(self) -> dict[str, Any]:
        return {
            "error": {
                "code": self.code,
                "message": self.message,
                "fields": self.fields,
                "details": self.details,
            }
        }


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---------------------------------------------------------------------------
# Device configuration
# ---------------------------------------------------------------------------


class DeviceUpdateRequest(StrictModel):
    ip_address: str | None = None
    subnet_mask: str | None = None
    default_gateway: str | None = None
    dns_server: str | None = None
    vlan_id: int | None = None
    ip_mode: IpMode | None = None
    powered_on: bool | None = None
    network_connected: bool | None = None
    signal_strength: int | None = Field(default=None, ge=-95, le=-30)
    discovery_enabled: bool | None = None


class SettingsUpdateRequest(StrictModel):
    guest_isolation: bool | None = None
    inter_vlan_routing: bool | None = None
    mdns_enabled: bool | None = None
    allow_cross_vlan_cast: bool | None = None
    cast_port_open: bool | None = None
    dhcp_enabled: bool | None = None
    dns_enabled: bool | None = None
    internet_online: bool | None = None
    lease_hours: int | None = Field(default=None, ge=1, le=168)


# ---------------------------------------------------------------------------
# Wi-Fi
# ---------------------------------------------------------------------------


class WifiConnectRequest(StrictModel):
    ssid: str = Field(min_length=1, max_length=64)
    password: str = Field(default="", max_length=128)
    ap_id: str | None = None
    band: Band | None = None


# ---------------------------------------------------------------------------
# Simulations
# ---------------------------------------------------------------------------


class DhcpRequest(StrictModel):
    device_id: str = Field(min_length=1)


class DnsRequest(StrictModel):
    device_id: str = Field(min_length=1)
    hostname: str = Field(min_length=1, max_length=253)


class PingRequest(StrictModel):
    source_id: str = Field(min_length=1)
    destination_id: str | None = None
    target_ip: str | None = None


class CastingRequest(StrictModel):
    phone_id: str = Field(min_length=1)
    tv_id: str = Field(min_length=1)


class DiagnosticRequest(StrictModel):
    source_id: str = Field(min_length=1)
    destination_id: str | None = None
    operation: Operation
    target_ip: str | None = None
    hostname: str | None = Field(default=None, max_length=253)
    port: int | None = Field(default=None, ge=1, le=65535)


# ---------------------------------------------------------------------------
# Scenarios
# ---------------------------------------------------------------------------


class ScenarioExecuteRequest(StrictModel):
    mode: ScenarioMode = "training"
