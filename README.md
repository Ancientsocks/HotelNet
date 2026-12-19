# HotelNet — Hotel Network & Smart-TV Casting Troubleshooting Simulator

HotelNet is an educational networking simulator for a fresher applying for a hotel networking support / network technician internship. It simulates a small hotel network in software and helps a technician practise Wi-Fi, IPv4, VLAN and smart-TV casting troubleshooting.

> **Simulation only.** HotelNet does not touch the host computer's real network. It does not ping, scan, configure or measure any real router, switch, access point, TV or phone. Every status, signal value, lease, packet result and diagnostic is calculated in memory by the backend. Simulated values such as `-54 dBm`, `14 ms` and "passes" describe the software model only.

![HotelNet dashboard](docs/screenshots/01-dashboard.png)

---

## 1. Project overview

HotelNet models one small hotel with three VLANs, 27 managed devices and 10 guest rooms:

| Area | What HotelNet simulates |
| --- | --- |
| Devices | 1 router, 2 switches, 2 access points, 10 smart TVs, 10 guest phones, 1 DHCP service, 1 DNS service (27 managed devices) |
| Addressing | Management VLAN 10, Guest VLAN 20, TV VLAN 30; DHCP pools; static assignment; duplicate and invalid IP checks; gateway checks |
| Wi-Fi | Two simulated SSIDs (`HotelNet-Guest`, `HotelNet-Staff`), two dual-band access points, 2.4 GHz and 5 GHz bands, client join/leave, signal strength as a software value |
| Casting | A 9-step smart-TV casting checklist and a simplified mDNS / DNS directory discovery model |
| Diagnostics | Ping, IP configuration, DNS lookup, gateway check, discovery check, VLAN compatibility, TCP port check, and full casting check |
| Scenarios | 12 guided troubleshooting scenarios in **training** and **challenge** modes |
| Learning | 21 beginner networking topics with hotel examples, interview questions and practical exercises |
| Controls | Simulated device configuration, network policy toggles, DHCP/DNS service toggles and reset |

The user interface is a dark/light network operations dashboard with sidebar navigation, summary cards, an interactive topology, device inventory, Wi-Fi console, casting workspace, troubleshooting tool, scenario library, learning center and diagnostic logs.

---

## 2. Why this project was built

Hotel IT support teams spend a lot of time on questions like:

- "My phone will not connect to the hotel Wi-Fi."
- "The TV is on, but I cannot cast to it."
- "Three rooms lost Wi-Fi at the same time."
- "The TV shows 'connected', but the cast button spins and fails."

These problems look similar to a guest. A good technician separates them into layers: power, cable or radio link, IP configuration, VLAN and routing, guest isolation, name resolution or discovery, and the application port.

HotelNet was built to show that layering in a safe place. It lets a learner break a setting, observe which check fails first, follow the evidence and then apply the fix. It is also a portfolio project that shows practical Python, FastAPI, React, TypeScript, testing and technical writing skills in a networking context.

---

## 3. Features

- **Operations dashboard**: total devices, online/offline devices, active access points, connected TVs, current simulated issues, per-segment health and recent events.
- **Interactive topology**: custom SVG/HTML diagram of Internet → Router → Core Switch → Access Switch, AP1, AP2, DHCP/DNS, TVs and phones. Click a node to open its configuration and status.
- **Device inventory**: search and filter 27 devices. View IP, mask, gateway, DNS, MAC, VLAN, mode and status. Edit phones and TVs (IP mode, static IPv4 settings, VLAN for TVs, power, TV network link, simulated signal, discovery responder).
- **IP address management**: IPv4 validation, VLAN subnet validation, default gateway validation, duplicate IP detection, DHCP lease table and a DHCP allocate action.
- **Wi-Fi simulation**: SSIDs, access points, bands, simulated channel plan, signal values, connected clients per AP and band, and join/leave controls for guest phones.
- **Smart-TV casting workspace**: pick a guest phone and a TV, run the 9-step casting checklist, read pass/fail/blocked evidence and follow recommendations.
- **Troubleshooting tool**: choose source, destination and operation. Ping, IP configuration, DNS lookup, gateway, discovery, VLAN and TCP port checks all return what was checked, why it passed or failed, the likely cause and next steps.
- **12 interactive scenarios**: each has a problem statement, affected devices, guided training steps or challenge mode (no hints), a gated root-cause reveal, a fix-and-verify action and a short lesson. Reveal stays locked until the matching failing casting check is reproduced.
- **Learning center**: 21 topics with a simple definition, real hotel example, why it matters, an interview question with a sample answer and a practical example.
- **Network controls**: simulated guest isolation, inter-VLAN routing, mDNS discovery, cross-VLAN cast discovery, cast control port (TCP 8009), DHCP service, DNS service, simulated Internet link and lease duration.
- **Diagnostic logs**: filterable history of diagnostics, casting runs, scenario events, configuration changes, Wi-Fi changes and DHCP actions.
- **Theme and reset**: dark/light theme toggle and a full reset back to the healthy baseline.
- **Structured API errors**: consistent JSON error envelope with error code, message, field errors and details.

---

## 4. Architecture diagram

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Browser (http://127.0.0.1:5173)                                      │
│ React 18 + TypeScript + Vite + Tailwind CSS + Lucide + Recharts      │
│ Pages: Dashboard, Topology, Devices, Wi-Fi, Casting, Troubleshooting,│
│        Scenarios, Learning, Network Controls, Logs                   │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ fetch("/api/...")  (relative URLs)
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│ Vite dev server proxy: /api → http://127.0.0.1:8000                  │
│ (In Docker: nginx serves the built app and proxies /api to backend)  │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ REST / JSON
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│ FastAPI backend (http://127.0.0.1:8000, interactive docs at /docs)   │
│                                                                      │
│  main.py        routes, CORS, structured error handlers              │
│  schemas.py     Pydantic request models, ApiError envelope           │
│  validators.py  IPv4, subnet mask, subnet, gateway, MAC, VLAN checks │
│  catalog.py     addressing plan, SSIDs, DNS zone, settings guide     │
│  simulator.py   HotelNetwork engine: device state, DHCP, DNS, Wi-Fi, │
│                 settings, leases, config updates, history             │
│  diagnostics.py simulated path checks, 7 diagnostic operations and   │
│                 the 9-step casting checklist                         │
│  scenarios.py   12 scenario definitions, faults, fixes, grading gate │
│  models.py      Pydantic device, lease and settings models           │
└───────────────────────────────┬──────────────────────────────────────┘
                                │
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│ In-memory HotelNetwork state (single process, no database)           │
│ 27 devices · settings · DHCP leases · active scenario · history      │
│ Reset with the UI button or POST /api/network/reset                  │
└──────────────────────────────────────────────────────────────────────┘
```

Testing layers:

- `backend/tests/` — Pytest with FastAPI `TestClient` against the real app and simulation engine.
- `frontend/src/test/` — Vitest + React Testing Library. Page tests mock `src/lib/api.ts`, so they check UI behaviour without a running backend.
- Manual full-stack checks were also run with both servers running, through the Vite `/api` proxy and in a browser.

---

## 5. Network topology diagram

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

  Management VLAN 10 services:
    DHCP Service 10.10.10.5 (DHCP pool .100–.199 per VLAN)
    DNS Service  10.10.10.6 (cast.hotelnet.local → 10.10.30.250)
  Simulated cast directory: 10.10.30.250 (DNS record, not a physical device)
  Simulated cast control port: TCP 8009
```

This matches the topology requested for the project. DHCP and DNS are management servers attached to the Core Switch, so they are drawn as a separate note to keep the diagram readable. In the application, both appear as nodes on the topology canvas.

### Addressing plan

| VLAN | Name | Subnet | Gateway | DHCP pool | Devices |
| --- | --- | --- | --- | --- | --- |
| 10 | Management | `10.10.10.0/24` | `10.10.10.1` | `10.10.10.100–199` | Router `.1`, Core Switch `.2`, Access Switch `.3`, DHCP `.5`, DNS `.6`, AP1 `.11`, AP2 `.12` |
| 20 | Guest | `10.10.20.0/24` | `10.10.20.1` | `10.10.20.100–199` | Guest Phone 101–110 at `.101–.110` (DHCP) |
| 30 | TV | `10.10.30.0/24` | `10.10.30.1` | `10.10.30.100–199` | TV-101–TV-110 at `.101–.110` (DHCP) |
| WAN | Simulated Internet | `203.0.113.0/24` | — | — | Router WAN `203.0.113.10`, Internet host `203.0.113.1`, public DNS `203.0.113.53` |

- Subnet mask for all hotel subnets: `255.255.255.0` (`/24`).
- DNS server for hotel devices: `10.10.10.6`.
- MAC addresses follow `00:1A:2B:<vlan>:00:<n>` (for example, TV-101 is `00:1A:2B:30:00:01`).
- `203.0.113.0/30`-style WAN numbering uses the documentation range `203.0.113.0/24`, so it cannot collide with real public hosts.

### Wi-Fi plan

| SSID | VLAN | Simulated security | Simulated password (shown in the UI) | Access points |
| --- | --- | --- | --- | --- |
| `HotelNet-Guest` | 20 (Guest) | WPA2/WPA3-Personal | `sunrise2026` | AP1 - Lobby, AP2 - East Wing |
| `HotelNet-Staff` | 10 (Management) | WPA2/WPA3-Enterprise | `staff-2026` | AP1 - Lobby, AP2 - East Wing |

- Both access points are dual-band. The simulated channel plan uses 2.4 GHz channel 6 and 5 GHz channel 36.
- At baseline, phones 101–105 use AP1 - Lobby and phones 106–110 use AP2 - East Wing.
- A phone's VLAN comes from the SSID it joins. Joining `HotelNet-Guest` moves it to VLAN 20 and the Guest DHCP pool.
- The password is visible because this is a safe training simulator. Never show real Wi-Fi passwords in a production tool.

### Smart-TV casting model

Casting is checked in this fixed order. The first failure stops the run, and later checks are marked `BLOCKED`.

| # | Check id | Question |
| --- | --- | --- |
| 1 | `phone_wifi` | Is the phone associated with Wi-Fi, on an online AP, with a strong enough simulated signal (≥ -75 dBm)? |
| 2 | `tv_powered` | Is the TV powered on? |
| 3 | `tv_network` | Is the TV's Ethernet link up and the Access Switch online? |
| 4 | `phone_ip` | Does the phone have a valid, unique IPv4 configuration for its VLAN? |
| 5 | `tv_ip` | Does the TV have a valid, unique IPv4 configuration for its VLAN? |
| 6 | `vlan_compatibility` | Can traffic move between the phone's VLAN and the TV's VLAN (same VLAN, or inter-VLAN routing enabled)? |
| 7 | `guest_isolation` | Does simulated guest isolation allow the traffic? |
| 8 | `discovery` | Is mDNS discovery enabled and can the phone resolve `cast.hotelnet.local`? |
| 9 | `communication_rules` | Is cross-VLAN cast allowed and is simulated TCP port 8009 open? |

Real casting platforms differ. Google Cast commonly uses mDNS discovery and TCP 8009 for its control connection, while AirPlay, Miracast and vendor systems use different discovery and port rules. HotelNet uses one simplified model so a learner can practise the reasoning.

---

## 6. Technology stack

| Layer | Tools |
| --- | --- |
| Backend | Python 3.12, FastAPI, Pydantic v2, Uvicorn, Pytest, httpx |
| Frontend | React 18, TypeScript, Vite 5, Tailwind CSS 3, Lucide React, Recharts |
| Frontend tests | Vitest, React Testing Library, jest-dom, jsdom |
| Communication | REST API over HTTP, JSON |
| Optional containers | Docker Compose, nginx (frontend static files + `/api` proxy) |
| Tooling | Git, npm, PowerShell on Windows |

No SQL database is used. The state is intentionally in memory and resets when the backend restarts or when the user presses **Reset simulation**.

---

## 7. Project structure

```text
HotelNet/
├── backend/
│   ├── app/
│   │   ├── catalog.py        addressing, SSIDs, DNS records, settings guide
│   │   ├── diagnostics.py    path simulation, diagnostics, casting checklist
│   │   ├── main.py           FastAPI routes and error handlers
│   │   ├── models.py         device, lease and settings models
│   │   ├── scenarios.py      12 scenarios, faults, fixes, reveal/fix gates
│   │   ├── schemas.py        request models and structured API errors
│   │   ├── simulator.py      HotelNetwork engine
│   │   └── validators.py     IPv4, mask, subnet and gateway validation
│   ├── tests/                Pytest suite (263 tests)
│   ├── Dockerfile
│   ├── pytest.ini
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/       layout, topology, cards, shared UI
│   │   ├── lib/              API client, types, helpers, learning content
│   │   ├── pages/            10 application pages
│   │   ├── test/             Vitest setup, fixtures, mocked API, 9 test files
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   └── vite.config.ts
├── docs/
│   ├── NETWORKING_BASICS.md
│   ├── HOTEL_NETWORK_ARCHITECTURE.md
│   ├── TROUBLESHOOTING_GUIDE.md
│   ├── INTERVIEW_PREPARATION.md
│   └── screenshots/          screenshots from the running app
├── docker-compose.yml
├── .gitignore
└── README.md
```

---

## 8. Installation instructions (Windows PowerShell)

Prerequisites:

- Windows 10 or 11 with PowerShell 5.1+ (PowerShell 7 also works).
- Python 3.12 or newer. Check with `py --list` or `python --version`.
- Node.js 20 LTS or newer with npm. Check with `node --version` and `npm --version`.
- VS Code (recommended) and Git (optional).
- Docker Desktop (optional, only for the container run).

Open PowerShell in the project root folder (the folder that contains this README) and run:

```powershell
# 1. Backend virtual environment and dependencies
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# 2. Frontend dependencies
Set-Location frontend
npm install
Set-Location ..
```

If `py -3.12` is not available, use `python -m venv .venv` with your Python 3.12+ interpreter.

If PowerShell blocks `npm` with a script execution error, run `Set-ExecutionPolicy -Scope Process Bypass` in that PowerShell window, or use `npm.cmd install` and `npm.cmd run dev`.

---

## 9. How to run the frontend and backend

Use two PowerShell terminals in the project root.

**Terminal 1 — backend (keep it running):**

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

- API base URL: `http://127.0.0.1:8000`
- Interactive API docs (Swagger UI): `http://127.0.0.1:8000/docs`
- Health check: `http://127.0.0.1:8000/api/health`

**Terminal 2 — frontend (keep it running):**

```powershell
Set-Location frontend
npm run dev
```

- Open `http://127.0.0.1:5173`.
- Vite proxies `/api` to `http://127.0.0.1:8000`, so no frontend environment variable is needed.
- Stop a server with `Ctrl+C` in its terminal.

### Optional: run with Docker Compose

Only Docker Desktop is needed. From the project root:

```powershell
docker compose up --build
```

Then open `http://127.0.0.1:5173`. nginx serves the built frontend and proxies `/api` to the `backend` service on port 8000.

The Compose file is provided as a convenience. In development, only `docker compose config` was used to validate the file; the images were not built or run. Use the PowerShell method above for the verified local setup.

---

## 10. API documentation

Base URL: `http://127.0.0.1:8000`. Every response is JSON. FastAPI also exposes generated OpenAPI docs at `/docs` and `/openapi.json`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Service health and simulation notice |
| GET | `/api/network/summary` | Dashboard counters, issues, segment health |
| GET | `/api/network/topology` | Nodes, links, zones for the topology view |
| GET | `/api/network/segments` | VLAN subnets, pools, gateways, purposes and explanations |
| GET | `/api/network/settings` | Current simulated policy settings and explanations |
| PUT | `/api/network/settings` | Update one or more simulated settings |
| POST | `/api/network/reset` | Restore the healthy baseline, clear history, exit any scenario |
| GET | `/api/devices` | List all devices |
| GET | `/api/devices/{device_id}` | Get one device with configuration, status and explanations |
| PUT | `/api/devices/{device_id}` | Validate and update a device's simulated configuration |
| POST | `/api/devices/{device_id}/wifi/connect` | Join a guest phone to a simulated SSID/AP/band |
| POST | `/api/devices/{device_id}/wifi/disconnect` | Disconnect a guest phone from Wi-Fi |
| GET | `/api/wifi/networks` | SSIDs, APs, bands, signal values and clients |
| GET | `/api/ipam/leases` | Simulated DHCP leases |
| POST | `/api/simulate/dhcp` | Allocate or renew a simulated DHCP lease for a phone or TV |
| POST | `/api/simulate/dns` | Simulated DNS lookup from a source device |
| POST | `/api/simulate/ping` | Simulated ping to a device id or IPv4 address |
| POST | `/api/diagnostics/run` | Run one of 7 diagnostic operations on a source/destination |
| POST | `/api/diagnostics/casting` | Run the 9-step phone-to-TV casting check |
| GET | `/api/diagnostics/history` | List diagnostic/event history (`limit`, optional `kind`) |
| DELETE | `/api/diagnostics/history` | Clear diagnostic history |
| GET | `/api/scenarios` | List the 12 scenarios with completion state |
| GET | `/api/scenarios/active` | State of the active scenario, if any |
| POST | `/api/scenarios/{scenario_id}/execute` | Start a scenario in `training` or `challenge` mode |
| POST | `/api/scenarios/active/reveal` | Reveal root cause and solution after successful diagnosis |
| POST | `/api/scenarios/active/fix` | Apply the scenario's simulated fix and verify it |
| POST | `/api/scenarios/active/exit` | Exit the active scenario (baseline restored) |

### Diagnostic operations (`POST /api/diagnostics/run`)

`operation` is one of `ping`, `ip_config`, `dns`, `gateway`, `discovery`, `vlan`, `port`.

Example body for a TCP port check:

```json
{
  "source_id": "phone-101",
  "destination_id": "tv-101",
  "operation": "port",
  "port": 8009
}
```

Every diagnostic result contains `passed`, `what_checked`, `why`, `likely_cause`, `recommendations` and `simulated: true`. Results from `/api/diagnostics/run` also include `details`; the casting endpoint includes `details` and a 9-item `checks` list. A simulated ping returns its step list in `checks` at the top level.

Example:

```powershell
# Run a simulated casting check from Guest Phone 101 to TV-101
$body = '{"phone_id":"phone-101","tv_id":"tv-101"}'
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/diagnostics/casting `
  -ContentType 'application/json' -Body $body
```

### Structured errors

Errors use one envelope:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed. mode: Input should be 'training' or 'challenge'",
    "fields": { "mode": "Input should be 'training' or 'challenge'" },
    "details": ["mode: Input should be 'training' or 'challenge'"]
  }
}
```

| HTTP | Code examples | When it happens |
| --- | --- | --- |
| 400 | `NOT_A_PHONE`, `INVALID_DEVICE_TYPE` | Wrong device type for Wi-Fi or casting actions |
| 404 | `DEVICE_NOT_FOUND`, `SCENARIO_NOT_FOUND`, `AP_NOT_FOUND`, `NOT_FOUND` | Unknown id or route |
| 409 | `DUPLICATE_IP`, `NO_ACTIVE_SCENARIO`, `NOT_DIAGNOSED`, `REVEAL_REQUIRED`, `PHONE_POWERED_OFF` | Valid request that conflicts with current state |
| 422 | `VALIDATION_ERROR`, `CONFIG_VALIDATION_ERROR`, `TARGET_REQUIRED`, `DESTINATION_REQUIRED` | Bad input or invalid device configuration |
| 503 | `DHCP_UNAVAILABLE`, `AP_UNAVAILABLE` | Required simulated service is offline |

Unknown fields in request bodies are rejected (`extra="forbid"`).

---

## 11. Testing commands and actual results

**Backend — PowerShell:**

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -m pytest -o addopts="" -q
Set-Location ..
```

The backend `pytest.ini` already adds `-q`. `-o addopts="" -q` overrides it so the final summary line is printed.

Last run result: **263 passed, 1 warning** (exit code 0). The warning is a third-party Starlette `TestClient` / `httpx` deprecation notice, not a failure.

The backend suite covers IPv4 and subnet validation, duplicate IP detection, DHCP allocation and renewals, DNS lookups, gateway checks, VLAN isolation, guest isolation, mDNS/cast discovery, TCP port rules, casting success and each failure class, all 12 scenarios (training and challenge flows, gating, fix and verify), API validation/error handling, settings, history and reset.

**Frontend — PowerShell:**

```powershell
Set-Location frontend
npm test
npm run build
Set-Location ..
```

Last results:

- `npm test` — **9 test files passed, 36 tests passed** (exit code 0).
- `npm run build` — `tsc --noEmit && vite build` completed successfully (exit code 0). Vite prints a chunk-size warning for the main bundle; it is not an error.

Frontend tests use Vitest, jsdom and React Testing Library. Page tests replace `src/lib/api.ts` with a controlled mock (`src/test/apiMock.ts`), so they verify rendering and user interactions without a live backend.

**What was also verified manually:**

- Both servers were started locally and probed through the Vite proxy (`/api/...`).
- A full-stack flow was run: casting from Phone 101 to TV-101, Scenario 10 in training mode (failing casting check → diagnose → reveal → fix → verify → exit), and reset.
- The UI was opened in a browser: dashboard, topology node selection, device configuration, casting, scenarios, learning center, logs, network controls and Wi-Fi page. No browser console errors were seen during these checks.
- Docker: `docker compose config` validated the Compose file. Container images were not built or run, so the Docker path is unverified beyond syntax and configuration validation.

---

## 12. Screenshots

Screenshots were captured from the running application (dark theme, 1440×900 viewport).

| Dashboard | Interactive topology |
| --- | --- |
| ![Dashboard](docs/screenshots/01-dashboard.png) | ![Topology](docs/screenshots/03-topology.png) |

| Smart-TV casting | Scenario player (training mode) |
| --- | --- |
| ![Casting](docs/screenshots/02-casting.png) | ![Scenario player](docs/screenshots/06-scenario-player.png) |

| Root cause revealed | Scenario resolved |
| --- | --- |
| ![Root cause](docs/screenshots/07-scenario-root-cause.png) | ![Resolved](docs/screenshots/08-scenario-resolved.png) |

| Device inventory | Device configuration |
| --- | --- |
| ![Devices](docs/screenshots/04-devices.png) | ![Device config](docs/screenshots/04-device-config.png) |

| Wi-Fi simulation | Network controls |
| --- | --- |
| ![Wi-Fi](docs/screenshots/11-wifi.png) | ![Controls](docs/screenshots/10-controls.png) |

| Scenario library | Learning center |
| --- | --- |
| ![Scenarios](docs/screenshots/05-scenarios.png) | ![Learning](docs/screenshots/12-learning.png) |

| Diagnostic logs |
| --- |
| ![Logs](docs/screenshots/09-logs.png) |

---

## 13. Five-minute demonstration guide

Prepare: start the backend and frontend, open `http://127.0.0.1:5173` and keep `http://127.0.0.1:8000/docs` in a second tab.

| Time | Step | What to show |
| --- | --- | --- |
| 0:00–0:30 | Open the dashboard | State the purpose: a safe simulator for hotel Wi-Fi and casting troubleshooting. Point out the "Simulation only" notice and the summary cards: 27 devices, 27 online, 0 issues. |
| 0:30–1:15 | Open Topology | Show Internet → Router → Core Switch → Access Switch / AP1 / AP2, and the services. Click TV-101: the side panel shows IP `10.10.30.101/24`, gateway `10.10.30.1`, DNS `10.10.10.6`, MAC and VLAN 30. Explain why each field exists. |
| 1:15–1:50 | Open Smart-TV Casting | Run Phone 101 → TV-101. All 9 checks pass. Point out check 6 (VLAN compatibility), check 7 (guest isolation), check 8 (discovery) and check 9 (TCP 8009). Mention that these are simulated checks, not real traffic. |
| 1:50–2:15 | Search devices | Open Devices, filter TVs, open Configure on TV-101. Change its gateway to `10.10.30.254` and save. Show that it is accepted (valid address in the subnet) but flagged as degraded / wrong gateway. |
| 2:15–3:40 | Scenario 7 or Scenario 10 | Start Scenario 7 ("Incorrect default gateway") or Scenario 10 ("Phone cannot discover TV because of VLAN separation") in **Training** mode. Run the guided tests, run the casting diagnostic, show the first failing check. Try Reveal before diagnosis (blocked). After the failing check, reveal the root cause, press Fix and verify, and show "Scenario resolved". Exit the scenario. |
| 3:40–4:10 | Challenge mode | Open Scenarios, start any scenario in **Challenge** mode. Show that hints/steps are hidden and only diagnostics and evidence remain. Exit. |
| 4:10–4:35 | Wi-Fi and Controls | On the Wi-Fi page, show SSIDs, AP1 - Lobby vs AP2 - East Wing, bands and simulated dBm values. Connect Phone 101 to `HotelNet-Staff` with the staff password and show it move to VLAN 10; reconnect to `HotelNet-Guest`. On Network Controls, show guest isolation and the cast port toggle. |
| 4:35–4:50 | Logs | Open Diagnostic Logs and show recorded casting runs, scenario events and configuration changes. |
| 4:50–5:00 | Reset and close | Press Reset simulation. Open `http://127.0.0.1:8000/docs` to show the REST API. Say what is simulated and what would be needed on real equipment. |

Keep one sentence ready for each screen. Do not claim the simulator measured real Wi-Fi or sent real packets.

---

## 14. Limitations and known constraints

- **In-memory state only.** There is no database and no user accounts. State is shared by all browser tabs and resets when the backend restarts or when Reset is pressed. It is a single-user training tool, not a multi-user or production system.
- **One fixed hotel topology.** The 27 devices, 10 rooms, VLAN numbers and cabling are fixed by the simulation. You cannot add rooms or devices from the UI.
- **Simplified models.** Casting uses one 9-step model with mDNS plus a DNS directory, a single TCP port (8009) and a single weak-signal threshold (-75 dBm). Real Wi-Fi and casting depend on the TV platform, access point features, channel congestion, codecs, firewalls and more.
- **All numbers are simulated.** dBm values, RTTs, lease expiry times and packet results come from software rules. They are not measurements from the host network.
- **Not a real network tool.** HotelNet cannot ping, scan, configure or monitor real equipment.
- **Single backend process.** A scenario replaces the baseline state while active. Running scenarios in two tabs at once will conflict; use one tab for scenarios.
- **Wi-Fi security is illustrative.** Passwords are displayed in the training UI on purpose. Real WPA2/WPA3-Enterprise needs a RADIUS server, certificates and identity checks that are not modelled.
- **Docker Compose is optional and not fully verified.** The Compose file passed `docker compose config`, but images were not built or run during development. The direct PowerShell setup is the verified method.
- **Screenshot overlay.** The screenshots were captured from a browser preview window; the small overlay badge in the top-left corner belongs to the capture environment, not to the application.
- **No login or role-based access.** Do not expose this app to a public network.

---

## 15. Learning outcomes

After working through HotelNet, a learner should be able to:

1. Explain the role of IPv4 address, subnet mask, default gateway, DNS server, MAC address and VLAN for an end device.
2. Check whether two hosts are in the same subnet and decide whether traffic stays local or needs a router.
3. Describe how DHCP supplies address, mask, gateway and DNS, and recognise a client that is associated to Wi-Fi but has no lease.
4. Explain why VLANs separate broadcast domains and why a guest phone on VLAN 20 cannot reach a TV on VLAN 30 without inter-VLAN routing and an approved policy.
5. Separate guest privacy (client isolation) from casting needs, and describe the idea of a narrow cast exception.
6. Use a layered checklist for casting: Wi-Fi link, TV power, TV link, IP configuration, VLAN path, isolation, discovery, application port.
7. Read PASS / FAIL / BLOCKED diagnostic evidence and choose the next test instead of guessing.
8. Read a REST API and its structured errors, and write tests for both the simulation logic and the user interface.
9. Explain honestly what a simulator proves and what real hardware would still need to verify.

---

## 16. More documentation

- [`docs/NETWORKING_BASICS.md`](docs/NETWORKING_BASICS.md) — 21 beginner topics, each with a hotel example, interview question and practical exercise.
- [`docs/HOTEL_NETWORK_ARCHITECTURE.md`](docs/HOTEL_NETWORK_ARCHITECTURE.md) — detailed architecture, inventory, addressing, policies and simulation engine design.
- [`docs/TROUBLESHOOTING_GUIDE.md`](docs/TROUBLESHOOTING_GUIDE.md) — technician method, diagnostic tools, casting checks and all 12 scenarios.
- [`docs/INTERVIEW_PREPARATION.md`](docs/INTERVIEW_PREPARATION.md) — how to present the project, networking Q&A, project Q&A and a resume-ready description.

---

*HotelNet v1.0 — educational simulation only.*
