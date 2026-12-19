"""Internal state models for the HotelNet simulator."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

DeviceType = Literal["router", "switch", "access_point", "tv", "phone", "server"]
IpMode = Literal["dhcp", "static"]


class LeaseInfo(BaseModel):
    ip_address: str
    hostname: str
    mac_address: str
    server_ip: str
    leased_at: datetime
    expires_at: datetime
    lease_seconds: int


class DeviceState(BaseModel):
    id: str
    name: str
    type: DeviceType
    mac_address: str
    ip_address: str | None = None
    subnet_mask: str | None = None
    default_gateway: str | None = None
    dns_server: str | None = None
    vlan_id: int | None = None
    ip_mode: IpMode = "static"
    powered_on: bool = True
    network_connected: bool = True
    wifi_connected: bool = False
    ssid: str | None = None
    ap_id: str | None = None
    band: str | None = None
    signal_strength: int | None = None
    discovery_enabled: bool = True
    wan_ip: str | None = None
    room: str | None = None
    location: str = ""
    description: str = ""
    last_failure: str | None = None
    dhcp_lease: LeaseInfo | None = None


class SettingsState(BaseModel):
    guest_isolation: bool = False
    inter_vlan_routing: bool = True
    mdns_enabled: bool = True
    allow_cross_vlan_cast: bool = True
    cast_port_open: bool = True
    dhcp_enabled: bool = True
    dns_enabled: bool = True
    internet_online: bool = True
    lease_hours: int = 24


class HistoryEntry(BaseModel):
    id: str
    timestamp: datetime
    kind: str
    operation: str | None = None
    title: str
    status: Literal["PASS", "FAIL"]
    passed: bool
    summary: str
    source_id: str | None = None
    destination_id: str | None = None
    details: dict[str, Any] = Field(default_factory=dict)


class ActiveScenarioState(BaseModel):
    scenario_id: str
    mode: Literal["training", "challenge"]
    started_at: datetime
    diagnosed: bool = False
    root_cause_revealed: bool = False
    resolved: bool = False
    completed_tests: list[dict[str, Any]] = Field(default_factory=list)
