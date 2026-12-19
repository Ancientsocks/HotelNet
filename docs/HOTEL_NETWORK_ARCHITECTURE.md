# HotelNet Hotel Network Architecture

This document describes the simulated hotel network and the software architecture behind HotelNet.

> **Simulation only.** HotelNet does not touch the host computer's real network. All devices, addresses, signal values, leases and diagnostic results exist only in backend memory.

---

## 1. Design goals and non-goals

**Goals**

- Give a fresher a realistic, safe hotel network to practise on.
- Show clear links between Wi-Fi, IPv4, VLANs, discovery and smart-TV casting.
- Make every failure explain itself with evidence and next steps.
- Keep the code small enough for one person to read, test and explain in an interview.
- Use one source of truth (the in-memory engine) for the UI, diagnostics and scenarios.

**Non-goals**

- Real packet capture, ping, port scanning or radio measurement.
- Managing real routers, switches, APs, TVs or phones.
- Multi-user accounts, cloud deployment or long-term data storage.
- A full vendor certification of Google Cast, AirPlay or Miracast.

---

## 2. Logical topology

```text
                        Internet (simulated)
                     203.0.113.0/24 · NAT
                               │
                         Router (203.0.113.10 WAN)
                      VLAN 10 · 10.10.10.1
                               │
                        Core Switch
                        10.10.10.2
                               │
        ┌──────────────────────┼───────────────────────────┐
        │                      │                           │
  Access Switch          AP1 - Lobby                 AP2 - East Wing
   10.10.10.3            10.10.10.11                 10.10.10.12
        │            HotelNet-Guest/.Staff         HotelNet-Guest/.Staff
        │            Phones 101–105                Phones 106–110
        │
  ┌─────┴───────────────────────────────┐
  │  Smart TVs TV-101 … TV-110          │
  │  VLAN 30 · 10.10.30.101–110         │
  └─────────────────────────────────────┘

  Attached to Core Switch (VLAN 10):
    DHCP Service 10.10.10.5
    DNS Service  10.10.10.6
  Simulated cast directory: 10.10.30.250 (DNS record only)
  Simulated cast control port: TCP 8009
```

The topology endpoint reports **28 nodes** and **27 links**:

- Nodes: 27 managed devices plus one simulated Internet node.
- Links: Internet–Router, Router–Core Switch, Core Switch–Access Switch, Core Switch–AP1, Core Switch–AP2, Core Switch–DHCP Service, Core Switch–DNS Service, Access Switch–each TV (10), and each AP–its five phones (10). Total: 2 + 1 + 2 + 2 + 10 + 10 = 27.

In the topology canvas, DHCP and DNS are drawn as nodes attached to the Core Switch. Management traffic between them uses VLAN 10.

---

## 3. Device inventory

HotelNet has 27 managed devices. All infrastructure uses static addressing; phones and TVs use DHCP at baseline.

### Infrastructure (VLAN 10, mask `255.255.255.0`, gateway `10.10.10.1`, DNS `10.10.10.6` except Router)

| Device id | Name | Type | IP address | MAC address | Role |
| --- | --- | --- | --- | --- | --- |
| `router` | Router | router | `10.10.10.1` (WAN `203.0.113.10`) | `00:1A:2B:10:00:01` | Default gateway for VLANs 10/20/30, inter-VLAN routing, DHCP relay, simulated NAT |
| `core-switch` | Core Switch | switch | `10.10.10.2` | `00:1A:2B:10:00:02` | Central Layer 2 switch for router, APs, servers and Access Switch |
| `access-switch` | Access Switch | switch | `10.10.10.3` | `00:1A:2B:10:00:03` | Layer 2 switch for the ten wired TVs on VLAN 30 |
| `dhcp-service` | DHCP Service | server | `10.10.10.5` | `00:1A:2B:10:00:05` | Simulated DHCP server; pools `.100–.199` per VLAN |
| `dns-service` | DNS Service | server | `10.10.10.6` | `00:1A:2B:10:00:06` | Simulated DNS server for hotel names and cast directory |
| `ap-1` | AP1 - Lobby | access_point | `10.10.10.11` | `00:1A:2B:10:00:11` | Dual-band AP for phones 101–105 |
| `ap-2` | AP2 - East Wing | access_point | `10.10.10.12` | `00:1A:2B:10:00:12` | Dual-band AP for phones 106–110 |

The Router uses `203.0.113.53` as its DNS server, the simulated public DNS.

### Smart TVs (VLAN 30, mask `255.255.255.0`, gateway `10.10.30.1`, DNS `10.10.10.6`)

| Device | IP address | MAC address | Link | Mode |
| --- | --- | --- | --- | --- |
| TV-101 | `10.10.30.101` | `00:1A:2B:30:00:01` | Access Switch, Ethernet | DHCP |
| TV-102 | `10.10.30.102` | `00:1A:2B:30:00:02` | Access Switch, Ethernet | DHCP |
| … | … | … | … | … |
| TV-110 | `10.10.30.110` | `00:1A:2B:30:00:0A` | Access Switch, Ethernet | DHCP |

Each room 101–110 has one TV with the matching room number. TV `n` has address `10.10.30.<100+n>` and MAC `00:1A:2B:30:00:<hex n>`.

### Guest phones (VLAN 20, mask `255.255.255.0`, gateway `10.10.20.1`, DNS `10.10.10.6`)

| Device | IP address | MAC address | Baseline AP | Mode |
| --- | --- | --- | --- | --- |
| Guest Phone 101 | `10.10.20.101` | `00:1A:2B:20:00:01` | AP1 - Lobby (5 GHz) | DHCP |
| Guest Phone 102 | `10.10.20.102` | `00:1A:2B:20:00:02` | AP1 - Lobby (2.4 GHz) | DHCP |
| Guest Phone 103 | `10.10.20.103` | `00:1A:2B:20:00:03` | AP1 - Lobby (5 GHz) | DHCP |
| Guest Phone 104 | `10.10.20.104` | `00:1A:2B:20:00:04` | AP1 - Lobby (2.4 GHz) | DHCP |
| Guest Phone 105 | `10.10.20.105` | `00:1A:2B:20:00:05` | AP1 - Lobby (5 GHz) | DHCP |
| Guest Phone 106 | `10.10.20.106` | `00:1A:2B:20:00:06` | AP2 - East Wing (2.4 GHz) | DHCP |
| Guest Phone 107 | `10.10.20.107` | `00:1A:2B:20:00:07` | AP2 - East Wing (5 GHz) | DHCP |
| Guest Phone 108 | `10.10.20.108` | `00:1A:2B:20:00:08` | AP2 - East Wing (2.4 GHz) | DHCP |
| Guest Phone 109 | `10.10.20.109` | `00:1A:2B:20:00:09` | AP2 - East Wing (5 GHz) | DHCP |
| Guest Phone 110 | `10.10.20.110` | `00:1A:2B:20:00:0A` | AP2 - East Wing (2.4 GHz) | DHCP |

Baseline simulated signal at the phone is in the range of about `-52` to `-66 dBm`, so every phone passes the weak-signal check. These numbers are software values, not radio measurements.

---

## 4. Addressing plan and IP services

### VLANs and subnets

| VLAN | Name | Subnet | Mask | Gateway | DHCP pool | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | Management | `10.10.10.0/24` | `255.255.255.0` | `10.10.10.1` | `10.10.10.100–199` | Network equipment and core services |
| 20 | Guest | `10.10.20.0/24` | `255.255.255.0` | `10.10.20.1` | `10.10.20.100–199` | Guest Wi-Fi clients |
| 30 | TV | `10.10.30.0/24` | `255.255.255.0` | `10.10.30.1` | `10.10.30.100–199` | Smart TVs and the cast directory address |

### Simulated WAN

| Item | Value |
| --- | --- |
| WAN subnet | `203.0.113.0/24` (documentation range) |
| Router WAN address | `203.0.113.10` |
| Simulated Internet host | `203.0.113.1` |
| Simulated public DNS | `203.0.113.53` |
| NAT | Simulated on the Router |
| Baseline Internet link | Online |

The simulated Internet host and public DNS can be used as ping targets. If the simulated Internet link is off, internal hotel traffic still works but pings to `203.0.113.1` or `203.0.113.53` fail at the WAN link step.

### DHCP

- Server: DHCP Service at `10.10.10.5`.
- Supported clients for DHCP operations: smart TVs and guest phones.
- Pools: `.100` to `.199` in each VLAN. Pool size is 100 addresses per VLAN.
- Lease time: 24 hours by default (configurable from 1 to 168 hours in Network Controls).
- Baseline leases: 10 TVs and 10 phones = 20 leases.
- A client on VLAN 20 or VLAN 30 reaches the DHCP server through the Router acting as a relay. If the Core Switch, Router, inter-VLAN routing or the DHCP service is down, the allocation fails with `DHCP_UNAVAILABLE`.
- When a firm scenario starts, one phone's lease is released so the DHCP allocation fix can demonstrate giving out a free address. In Scenario 5, enabling DHCP and renewing Phone 109 gives it `10.10.20.100`.

### DNS

- Server: DNS Service at `10.10.10.6`.
- Static records:
  - `router.hotelnet.local → 10.10.10.1`
  - `core-switch.hotelnet.local → 10.10.10.2`
  - `access-switch.hotelnet.local → 10.10.10.3`
  - `dhcp.hotelnet.local → 10.10.10.5`
  - `dns.hotelnet.local → 10.10.10.6`
  - `ap1.hotelnet.local → 10.10.10.11`
  - `ap2.hotelnet.local → 10.10.10.12`
  - `cast.hotelnet.local → 10.10.30.250`
- Dynamic records: `tv-101.hotelnet.local` to `tv-110.hotelnet.local` are created from the current TV IP addresses.
- If the DNS Service is disabled or the client cannot reach it, a lookup fails and the casting discovery check fails.

---

## 5. Wi-Fi plan

| SSID | VLAN | Simulated security | Simulated password shown in the UI | Clients at baseline |
| --- | --- | --- | --- | --- |
| `HotelNet-Guest` | 20 (Guest) | WPA2/WPA3-Personal | `sunrise2026` | All 10 guest phones |
| `HotelNet-Staff` | 10 (Management) | WPA2/WPA3-Enterprise | `staff-2026` | None |

- Both APs are dual-band: 2.4 GHz on simulated channel 6 and 5 GHz on simulated channel 36.
- Each VLAN's clients use one band per phone in the baseline. The Wi-Fi page shows clients grouped by AP and band.
- A phone can join either SSID with the matching password. The SSID sets the phone's VLAN, subnet and DHCP pool.
- Wrong password: the phone stays disconnected and records the failure reason "Incorrect Wi-Fi password".
- AP unavailable: phones on that AP fail the `phone_wifi` check even if they were associated before.
- Weak signal: casting needs at least `-75 dBm` simulated signal. A phone at `-88 dBm` fails `phone_wifi` with `WEAK_SIGNAL`.
- Passwords are visible on purpose for training. Real enterprise Wi-Fi would use a RADIUS server and certificates, which are not modelled.

---

## 6. Smart-TV casting model

Casting runs a fixed 9-step checklist from a guest phone to a smart TV. The first failing step sets the overall result to `passed: false`. Later checks are marked `BLOCKED` because the diagnostic could not reach them.

| Step | Check id | What it verifies | Typical scenario |
| --- | --- | --- | --- |
| 1 | `phone_wifi` | Phone powered, connected to an online AP, simulated signal ≥ `-75 dBm` | Scenarios 2, 8, 9 |
| 2 | `tv_powered` | TV has power | — (configurable in Devices) |
| 3 | `tv_network` | TV Ethernet link up and Access Switch online | Scenario 1 |
| 4 | `phone_ip` | Valid IPv4 address, mask, gateway, DNS, VLAN placement and uniqueness | Scenarios 3, 4, 5 |
| 5 | `tv_ip` | Same IP checks for the TV | Scenario 7 |
| 6 | `vlan_compatibility` | Same VLAN, or different VLANs with inter-VLAN routing and the Router online | Scenario 10 |
| 7 | `guest_isolation` | Guest isolation does not block the phone–TV pair | Scenario 11 |
| 8 | `discovery` | Discovery service enabled, the TV discovery responder and phone discovery setting are enabled, cross-VLAN traffic allowed, and the phone can resolve the cast directory through DNS | Scenario 6 |
| 9 | `communication_rules` | Cross-VLAN cast is allowed for different VLANs and simulated TCP port 8009 is open | Scenario 12 |

Each check includes:

- `status`: `PASS`, `FAIL` or `BLOCKED`
- `what_checked`: the question in plain words
- `why`: the evidence from the current state
- `likely_cause`: the most likely reason when it fails
- `recommendations`: concrete next steps

### Discovery simplification

Real casting platforms use different discovery methods. Google Cast commonly uses mDNS plus TCP 8009 for control. AirPlay and Miracast use other protocols. HotelNet uses one simple model:

1. Phone and TV can be in the same VLAN, or on different VLANs when inter-VLAN routing is enabled.
2. mDNS discovery is enabled, the phone has discovery enabled, the TV responder is enabled, and cross-VLAN cast is allowed when VLANs differ.
3. The cast directory name `cast.hotelnet.local` resolves to `10.10.30.250` through the DNS Service.
4. For the actual control connection, TCP `8009` must be open when the cast port setting is on.

This model is for learning the troubleshooting order. It does not claim to reproduce every real cast platform.

### Casting failure classes shown in the UI

- Casting successful.
- TV not discovered.
- Phone disconnected.
- TV disconnected.
- VLAN separation.
- Network isolation (guest isolation).
- Discovery blocked.
- Cast control connection blocked.

Every failure shows the failing check, why it failed, a likely cause and recommended steps.

---

## 7. Network policy settings

Settings are stored in memory and can be changed with `PUT /api/network/settings` or the **Network Controls** page.

| Setting | Baseline | What it does |
| --- | --- | --- |
| `guest_isolation` | `false` | When on, blocks traffic between Guest VLAN 20 devices, and between Guest VLAN 20 and other VLANs (except traffic to/from the Router itself) |
| `inter_vlan_routing` | `true` | Lets the Router forward traffic between VLAN 10, 20 and 30; also needed for the DHCP relay to VLAN 20/30 |
| `mdns_enabled` | `true` | Simulated mDNS discovery service. When off, casting discovery fails |
| `allow_cross_vlan_cast` | `true` | Allows the cast flow when phone and TV are in different VLANs. When off, discovery or communication rules fail for cross-VLAN pairs |
| `cast_port_open` | `true` | Allows simulated TCP 8009 to the TV. When off, discovery can pass but the cast control connection fails |
| `dhcp_enabled` | `true` | DHCP service state. When off, new DHCP allocations fail and existing DHCP clients lose their leases |
| `dns_enabled` | `true` | DNS service state. When off, name lookups fail, including the cast directory |
| `internet_online` | `true` | Simulated WAN link state. When off, simulated Internet pings fail; hotel-internal traffic still works |
| `lease_hours` | `24` | Simulated DHCP lease duration, 1 to 168 hours |

Changing settings immediately affects later diagnostics and casting checks. Changing a setting does not automatically complete a scenario. Use the scenario **Fix and verify** action to apply the official fix.

---

## 8. Validation and configuration rules

### IPv4 and subnet validation

- Addresses must be valid dotted-decimal IPv4 with four octets from 0 to 255.
- Subnet masks must be valid and contiguous. HotelNet subnets use `255.255.255.0` (`/24`).
- A device's address must belong to its VLAN subnet.
- It must not be the network address or the broadcast address.
- Default gateway and DNS server must be valid IPv4 addresses in the device's subnet.
- The expected gateway for VLAN 10 is `10.10.10.1`, for VLAN 20 `10.10.20.1`, and for VLAN 30 `10.10.30.1`.

### Duplicate and configuration checks

- **Duplicate IP:** if two active devices use the same address, the change is rejected with HTTP 409 `DUPLICATE_IP`. A device with an already-duplicated address fails IP checks and reports the conflict.
- **Invalid static configuration:** rejected with HTTP 422 `CONFIG_VALIDATION_ERROR`, with field messages.
- **Wrong gateway inside the subnet:** a value such as `10.10.30.254` on TV-101 is syntactically valid and inside the subnet. The simulator accepts it with a warning and marks the device as degraded; the gateway check and casting check fail until the gateway is set to `10.10.30.1`.
- **Offline devices:** address-uniqueness conflicts apply to active devices. Offline devices are reported as offline before IP checks run.
- **DHCP:** available only for phones and TVs. Infrastructure devices use static addresses only. When switching to DHCP, manual IP fields must be omitted; the device gets a lease on renewal.
- **VLAN changes:** a phone's VLAN comes from the SSID it joins, so you change it with Wi-Fi connect, not by editing `vlan_id`. A TV's VLAN can be edited in Devices to 10, 20 or 30. Infrastructure VLANs are fixed.
- **Phone Wi-Fi state:** use the Wi-Fi connect and disconnect endpoints. Directly editing phone Wi-Fi fields is rejected with guidance.
- **Discovery responder:** can be toggled for smart TVs only.
- **Unknown request fields:** rejected by Pydantic (`extra="forbid"`).

---

## 9. Backend architecture

```text
HTTP request
   │
   ▼
main.py (FastAPI routes, CORS, exception handlers)
   │  parses body into schemas.py (Pydantic, extra="forbid")
   ▼
simulator.py HotelNetwork  ◄──── catalog.py (constants, SEGMENTS, DNS, settings guide)
   │  device state, leases, settings, history
   │
   ├── diagnostics.py  uses validators.py + engine state → check results
   └── scenarios.py    applies faults to engine, observes diagnostics, applies fixes
```

### Modules

| File | Responsibility |
| --- | --- |
| `app/main.py` | Creates the FastAPI app, one global `HotelNetwork` engine, CORS for local ports 5173/4173, all routes, and error handlers for `ApiError`, validation errors and HTTP errors |
| `app/schemas.py` | Request models and the `ApiError` exception that produces the structured error envelope |
| `app/models.py` | Pydantic models for device state, DHCP lease and settings |
| `app/validators.py` | IPv4 parsing, mask and prefix checks, same-subnet checks, IPv4 configuration validation |
| `app/catalog.py` | Subnet data, WAN data, SSIDs, simulated channel plan, DNS records, settings guides and simulation notes |
| `app/simulator.py` | `HotelNetwork`: device list, status computation, DHCP allocation, DNS lookup, Wi-Fi join/leave, device updates, settings updates, history and reset |
| `app/diagnostics.py` | Simulated path engine, ping, IP config inspection, gateway check, DNS check, discovery check, VLAN compatibility check, TCP port check and casting checklist |
| `app/scenarios.py` | 12 scenario definitions, fault injection, mode handling, diagnosis tracking, reveal gate, fix and verification, exit |

### Request and error flow

1. FastAPI validates the request body and query parameters. Bad input returns HTTP 422 with `VALIDATION_ERROR`, field errors and details.
2. Route handlers call the engine or diagnostics. Domain failures raise `ApiError(status_code, code, message, fields=..., details=...)`.
3. The exception handlers turn every error into the same JSON envelope:

```json
{
  "error": {
    "code": "DUPLICATE_IP",
    "message": "IP address 10.10.20.105 is already in use by Guest Phone 105.",
    "fields": {"ip_address": "..."},
    "details": []
  }
}
```

4. Successful diagnostic results are recorded in the in-memory history with a kind (`diagnostic`, `casting`, `scenario`, `config`, `wifi`, `dhcp`). The Logs page reads this history through `GET /api/diagnostics/history`, with an optional `kind` filter and `limit` from 1 to 200.

### State model

All state lives in one `HotelNetwork` object:

- 27 device states (attributes, leases, links, Wi-Fi state, discovery flag).
- Settings (9 policy values).
- Active scenario state: scenario id, mode, diagnosis progress, reveal state, resolved state.
- History list.

Persistence is deliberately omitted. Restarting the backend or calling `POST /api/network/reset` restores the healthy baseline and clears history. While a scenario is active, the baseline is replaced by the scenario's fault state. Exit the scenario or reset before another learner uses the same backend.

### Scenario lifecycle

1. **Execute** (`POST /api/scenarios/{scenario_id}/execute` with `mode`): resets the engine, clears history, applies the fault for that scenario and creates active scenario state.
2. **Diagnose**: a scenario is marked diagnosed when the learner runs the relevant diagnostic (or the casting check) and reproduces the scenario's expected failing check. Training mode shows guided steps; Challenge mode hides hints.
3. **Reveal** (`POST /api/scenarios/active/reveal`): allowed only after diagnosis. Before that, the API returns 409 `NOT_DIAGNOSED`. Reveal shows the root cause, the solution and the learning note.
4. **Fix and verify** (`POST /api/scenarios/active/fix`): allowed only after reveal, otherwise 409 `REVEAL_REQUIRED`. The simulator applies the official fix, reruns the relevant checks and returns a verification result.
5. **Exit** (`POST /api/scenarios/active/exit`): exits the scenario and restores the baseline.

Unknown scenario ids return 404 `SCENARIO_NOT_FOUND`. Invalid modes return 422 `VALIDATION_ERROR`. Calling reveal, fix or exit without an active scenario returns 409 `NO_ACTIVE_SCENARIO`.

---

## 10. Frontend architecture

| Part | Files (under `frontend/src/`) | Notes |
| --- | --- | --- |
| Entry | `main.tsx`, `App.tsx`, `index.css` | Theme state, page switching, shared layout |
| Layout and shared UI | `components/` | Sidebar, header, status cards, badges, explainers, topology SVG |
| Pages | `pages/` | Dashboard, Topology, Devices, Wi-Fi, Casting, Troubleshooting, Scenarios, Learning, Network Controls, Logs |
| API client | `lib/api.ts` | Typed `fetch` wrappers for every endpoint, relative `/api` URLs |
| Types and helpers | `lib/types.ts`, `lib/format.ts`, `lib/learningContent.ts` | Shared shapes, formatting, 21 learning topics |
| Tests | `test/` | Fixtures, API mock, setup and 9 test files |

- The dev server and preview server proxy `/api` to `http://127.0.0.1:8000` (see `vite.config.ts`).
- Tailwind CSS uses `darkMode: "class"`. The default is a dark operations look, with a light theme toggle.
- There is no React Router. The sidebar keeps the selected page in state. This keeps the app simple and avoids deep-link routing requirements.
- The topology is custom SVG/HTML. Node positions are fixed, links reflect live device status from `/api/network/topology`.
- Pages refresh data from the API after actions and show clear loading and error states.
- In Docker, nginx serves the built `dist` folder and proxies `/api/` to `http://backend:8000`.

---

## 11. API surface

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Health and simulation note |
| GET | `/api/network/summary` | Dashboard counters and issue list |
| GET | `/api/network/topology` | Topology nodes and links |
| GET | `/api/network/segments` | VLAN segments and explanations |
| GET | `/api/network/settings` | Settings with explanations |
| PUT | `/api/network/settings` | Update settings |
| POST | `/api/network/reset` | Reset baseline and clear history |
| GET | `/api/devices` | List devices |
| GET | `/api/devices/{device_id}` | Device details |
| PUT | `/api/devices/{device_id}` | Update device configuration |
| POST | `/api/devices/{device_id}/wifi/connect` | Phone joins an SSID |
| POST | `/api/devices/{device_id}/wifi/disconnect` | Phone leaves Wi-Fi |
| GET | `/api/wifi/networks` | SSIDs, APs and clients |
| GET | `/api/ipam/leases` | DHCP leases |
| POST | `/api/simulate/dhcp` | Allocate or renew a lease |
| POST | `/api/simulate/dns` | DNS lookup |
| POST | `/api/simulate/ping` | Simulated ping |
| POST | `/api/diagnostics/run` | One of 7 diagnostic operations |
| POST | `/api/diagnostics/casting` | 9-step casting check |
| GET | `/api/diagnostics/history` | History list (`limit`, `kind`) |
| DELETE | `/api/diagnostics/history` | Clear history |
| GET | `/api/scenarios` | Scenario catalog |
| GET | `/api/scenarios/active` | Active scenario state |
| POST | `/api/scenarios/{scenario_id}/execute` | Start scenario in training or challenge mode |
| POST | `/api/scenarios/active/reveal` | Reveal root cause and solution |
| POST | `/api/scenarios/active/fix` | Apply fix and verify |
| POST | `/api/scenarios/active/exit` | Exit scenario |

Interactive docs: `http://127.0.0.1:8000/docs`.

---

## 12. Safety boundaries

- No socket connections, pings, scans or router commands are sent to real devices.
- No changes are made to the host's network adapters, firewall, DNS or routing table.
- Wi-Fi and device controls exist only inside the in-memory data model.
- CORS allows only local development origins.
- Request bodies reject unknown fields.
- The API has no authentication and is meant for local learning only. Do not publish it on a public network.

---

## 13. Known architectural limits and possible extensions

**Limits**

- Single process, single shared state, no persistence.
- One fixed topology; no device creation or removal.
- Simplified Wi-Fi (no noise, interference, roaming time or 802.1X/EAPOL details).
- Simplified casting (one discovery model and one cast port).
- No packet-level detail beyond the step list.

**Possible extensions**

- Save/restore lab state in SQLite or JSON files if history must survive restarts.
- Per-session engines if multiple learners need separate labs at the same time.
- More cast models (AirPlay, Miracast) and extra port rules.
- Import/export of device configuration for classroom exercises.
- More scenarios, such as DHCP pool exhaustion or switch loop.

See also: [Networking basics](NETWORKING_BASICS.md), [Troubleshooting guide](TROUBLESHOOTING_GUIDE.md), [Interview preparation](INTERVIEW_PREPARATION.md).
