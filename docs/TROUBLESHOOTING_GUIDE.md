# HotelNet Troubleshooting Guide

This guide is the technician handbook for HotelNet. It explains the troubleshooting method, the diagnostic tools, the casting checklist and the 12 training scenarios.

> All checks in HotelNet are simulated in software. A "ping" or "TCP port check" here does not send real packets or scan real hosts.

---

## 1. The method: work from the bottom up

Use the same order every time. Stop at the first failure. Do not change several settings at once.

1. **Power and physical link.** Is the phone on? Is the TV powered? Is the TV's Ethernet cable linked? Is the Access Switch online?
2. **Wi-Fi association.** Is the phone joined to the right SSID through an online AP? Is the simulated signal strong enough (at least `-75 dBm`)?
3. **IP configuration.** Does each device have a valid, unique address, the `/24` mask, the correct VLAN gateway and `10.10.10.6` as DNS?
4. **Switching and VLAN path.** Are the Core Switch, Access Switch and Router online? Are the phone and TV in the same VLAN, or is inter-VLAN routing enabled?
5. **Policy.** Is guest isolation blocking the pair? Is the required discovery or cast rule allowed?
6. **Name resolution and discovery.** Is the discovery service enabled? Does `cast.hotelnet.local` resolve to `10.10.30.250`?
7. **Application port.** Is TCP port `8009` open to the TV? Does a ping pass while the port check fails?

**Rule of thumb:** the first failing check is your main clue. Checks after it are `BLOCKED`, not failed, because the test could not go further.

---

## 2. Diagnostic result fields

Every diagnostic result uses the same structure:

| Field | Meaning |
| --- | --- |
| `title` | Name of the check, for example "Ping: Guest Phone 101 -> TV-101" |
| `passed` | `true` for PASS, `false` for FAIL or BLOCKED |
| `what_checked` | The question the check asks, in plain words |
| `why` | The evidence from the current simulated state |
| `likely_cause` | The most likely reason for a failure, or `null` on success |
| `recommendations` | Ordered next steps |
| `details` | Extra data such as the step list, lease or check results; included in diagnostic and casting results. Every result also has `simulated: true` at the top level |
| `checks` | Ping: the path step list. Casting: the 9 casting checks with `status` (`PASS`, `FAIL`, `BLOCKED`), `code`, `what_checked`, `why`, `likely_cause`, `recommendations` |

Use the evidence in `why` and the step list (`checks` for ping, `details.checks` for other diagnostics and casting) to decide the next test.

---

## 3. Diagnostic tools

Open **Troubleshooting** in the app. Choose a source device, a destination device and an operation. In the API, use `POST /api/diagnostics/run`.

| Operation | Required inputs | What it tests |
| --- | --- | --- |
| `ping` | Source + destination device, or target IPv4 (or call `POST /api/simulate/ping`) | Simulated four-packet ICMP echo over the modelled path; also supports simulated Internet hosts `203.0.113.1` and `203.0.113.53` |
| `ip_config` | Source device | IPv4 address, mask, gateway, DNS, VLAN placement and address uniqueness |
| `dns` | Source + hostname | Simulated lookup through `10.10.10.6`, for example `cast.hotelnet.local` or `tv-101.hotelnet.local` |
| `gateway` | Source device | Whether the source can reach its configured default gateway, and whether that value is the correct router address for its VLAN |
| `discovery` | Source guest phone + destination TV | Simulated mDNS discovery service, phone discovery flag, TV responder, cross-VLAN cast permission and DNS cast directory |
| `vlan` | Source + destination device | Whether both devices are in the same VLAN or whether inter-VLAN routing can carry traffic between them |
| `port` | Source + destination + TCP port | Simulated TCP port state on the destination |
| Casting (`POST /api/diagnostics/casting` or **Smart-TV Casting**) | Phone + TV | The full 9-step casting checklist |

### Simulated TCP port behaviour

| Destination | Port | Result |
| --- | --- | --- |
| Smart TV | `8009` | Open when **Allow cast control port (TCP 8009)** is on; blocked with `PORT_BLOCKED` when off |
| Smart TV | `80` or `443` | Open (simulated TV web interface) |
| DNS Service | `53` | Open when DNS is enabled; stopped with `SERVICE_STOPPED` when disabled |
| DHCP Service | `67` | Open when DHCP is enabled; stopped with `SERVICE_STOPPED` when disabled |
| Router | `80` or `443` | Open (simulated management web interface) |
| Any other device/port | any | Closed with `PORT_CLOSED` |

### Simulated ping notes

- If you choose a device, the simulator checks source connectivity, destination connectivity, source and destination IP configuration, switching path, VLAN/routing, guest isolation and source gateway status as applicable.
- If you enter an IPv4 address, the simulator finds the managed device that owns it, or times out if no device owns it. A helpful hint is added for addresses ending in `.254` when the VLAN gateway is `.1`.
- Pings to `203.0.113.1` and `203.0.113.53` follow the simulated path: source link → source IP → Core Switch → Router (gateway and simulated NAT) → simulated WAN link.
- Passing a simulated ping only means the modelled IP path is open. It does not prove the cast port, discovery or app works.

---

## 4. Smart-TV casting checklist

Run **Smart-TV Casting** for a phone and TV pair. The first failing check stops the run.

| # | Check | PASS means | FAIL evidence and likely cause | First places to look |
| --- | --- | --- | --- | --- |
| 1 | Phone connected to Wi-Fi | Phone is on an online AP, associated, and simulated signal is at least `-75 dBm` | Phone off (`PHONE_POWERED_OFF`), not connected or wrong password (`PHONE_WIFI_NOT_CONNECTED`), AP down (`AP_UNAVAILABLE`), signal below `-75 dBm` (`WEAK_SIGNAL`) | Wi-Fi page; AP status in Devices; signal in Configure |
| 2 | Smart TV powered on | TV is on | `TV_POWERED_OFF` | TV power in Devices |
| 3 | Smart TV connected to network | TV Ethernet link is up, Access Switch online | TV link down (`TV_NETWORK_DOWN`) or Access Switch offline (`ACCESS_SWITCH_DOWN`) | TV network connection in Devices; Access Switch status |
| 4 | Phone IP configuration | Valid unique IPv4 settings for VLAN 20 | Missing lease, duplicate address, wrong mask or gateway, missing DNS (`INVALID_IP_CONFIG`) | Phone IP panel; DHCP service; duplicate IP check |
| 5 | TV IP configuration | Valid unique IPv4 settings for VLAN 30 | Missing lease, duplicate address, wrong gateway or mask (`INVALID_IP_CONFIG`) | TV IP panel; DHCP service |
| 6 | Compatible network segments (VLANs) | Same VLAN, or different VLANs with inter-VLAN routing on and Router online | Inter-VLAN routing disabled (`INTER_VLAN_BLOCKED`), Router offline (`ROUTER_DOWN`), invalid VLAN | Network Controls; Router status; VLAN assignment |
| 7 | Guest isolation permits cast traffic | Guest isolation is off, or does not apply to this pair | Guest isolation blocks VLAN 20 ↔ VLAN 20 or VLAN 20 ↔ another VLAN (`GUEST_ISOLATION`) | Network Controls → Guest isolation |
| 8 | Discovery | Discovery services enabled, TV responder and phone discovery on, cross-VLAN cast allowed, and DNS resolves the cast directory | Disabled discovery, responder or phone flag, cross-VLAN cast off, or DNS service/lookup failure | Network Controls → mDNS and cross-VLAN cast; DNS toggles; Phone/TV discovery flags |
| 9 | Communication rules | Cross-VLAN cast allowed if VLANs differ, and TCP `8009` open | Cross-VLAN cast off, or cast port blocked (`PORT_BLOCKED`) | Network Controls → Allow cast control port (TCP 8009) |

### Example: "Mobile phone cannot discover the Smart TV"

**Evidence from a phone on VLAN 20 and a TV on VLAN 30 with inter-VLAN routing off:**

| Check | Result |
| --- | --- |
| Phone connected to Wi-Fi | PASS |
| TV powered on | PASS |
| TV connected to network | PASS |
| Phone IP configuration | PASS |
| TV IP configuration | PASS |
| Compatible network segments (VLANs) | **FAIL** — inter-VLAN routing is disabled |
| Guest isolation | BLOCKED |
| Discovery | BLOCKED |
| Communication rules | BLOCKED |

**Recommendation.** Check whether the phone and TV are assigned to compatible network segments, and whether the approved hotel casting configuration permits traffic between those segments. In HotelNet, enable inter-VLAN routing in Network Controls (the official scenario fix), then repeat the VLAN check and the casting test.

### Example: "TV is online, but casting fails"

- In Scenario 12, checks 1 to 8 pass in a healthy routed setup, but check 9 fails because TCP `8009` is blocked while simulated ping and discovery still work.
- A technician should test the port separately: run the `port` operation (8009) from the phone to the TV. If ping passes and port fails, focus on firewall or ACL rules.

### Example: "Phone joined Wi-Fi, but nothing works"

- In Scenario 5, check 1 passes and check 4 fails because the phone has no IP address. The DHCP service is disabled.
- Inspect IP configuration on the phone, then check the DHCP service state. Enable DHCP, renew the lease, and test again.

---

## 5. Scenario library

HotelNet has 12 scenarios. Each has a problem statement, affected devices, guided training steps, a challenge mode, a gated root-cause reveal, a fix-and-verify action and a learning note.

### Modes

| Mode | What you get |
| --- | --- |
| **Training** | Guided test steps with preset buttons. Hints are shown. Best for first practice. |
| **Challenge** | Guided steps and hints are hidden. You choose diagnostics, read evidence and reproduce the failing check yourself. |

### Reveal and fix gates

- **Reveal** unlocks only after you run the full casting diagnostic on the correct phone and TV and reproduce the scenario's expected failing check. If you try early, the API returns 409 `NOT_DIAGNOSED` and the UI explains why.
- **Fix and verify** unlocks only after reveal. If you try early, the API returns 409 `REVEAL_REQUIRED`.
- **Exit** ends the scenario and restores the healthy baseline.
- Starting a scenario resets the engine, clears history and applies that scenario's fault. Do not run two scenarios in two browser tabs against the same backend.

### Scenario reference table

| # | Scenario | Affected devices | Expected failing check | Simulated fault |
| --- | --- | --- | --- | --- |
| 1 | Smart TV disconnected from network | TV-103 | `tv_network` | Ethernet link between TV-103 and Access Switch is down |
| 2 | Guest phone cannot connect to hotel Wi-Fi | Guest Phone 104 | `phone_wifi` | Wrong Wi-Fi password was entered for `HotelNet-Guest` |
| 3 | Incorrect IP address configuration | Guest Phone 102 | `phone_ip` | Static mask is `255.255.255.192` (`/26`) instead of `255.255.255.0` (`/24`) |
| 4 | Duplicate IP address | Guest Phone 106, Guest Phone 105 | `phone_ip` | Phone 106 statically uses `10.10.20.105`, already leased to Phone 105 |
| 5 | DHCP address assignment failure | Guest Phone 109 | `phone_ip` | DHCP service is disabled, so Phone 109 has no IP address |
| 6 | DNS resolution failure | Guest Phone 107, DNS Service | `discovery` | DNS service is disabled; the cast directory cannot resolve |
| 7 | Incorrect default gateway | TV-101 | `tv_ip` | TV-101 gateway is `10.10.30.254` instead of `10.10.30.1` |
| 8 | Weak Wi-Fi signal | Guest Phone 103 | `phone_wifi` | Phone 103 simulated signal is `-88 dBm`, below the `-75 dBm` threshold |
| 9 | Access point unavailable | AP2 - East Wing, phones 106–110 | `phone_wifi` | AP2 is unavailable; its phones lose Wi-Fi while wired TVs stay online |
| 10 | Phone cannot discover TV because of VLAN separation | Guest Phone 101, TV-101 | `vlan_compatibility` | Inter-VLAN routing is disabled on the Router |
| 11 | Casting discovery blocked by guest isolation | Guest Phone 101, TV-101 | `guest_isolation` | Guest isolation is enabled and blocks Guest VLAN 20 ↔ TV VLAN 30 |
| 12 | TV is online but casting connection fails | Guest Phone 109, TV-109 | `communication_rules` | Simulated firewall blocks TCP `8009`; discovery still works |

### Scenario playbooks

#### 1. Smart TV disconnected from network (`tv-disconnected`)

- **Guest report.** Room 103 TV shows "No network connection" and cannot be cast to. The TV powers on and shows the home screen.
- **What to check.** Phone Wi-Fi and IP (both healthy), TV power (on), then TV network link. The first failing check is `tv_network`: the link to the Access Switch is down.
- **Root cause.** The Ethernet link between TV-103 and the Access Switch is down (unplugged cable or bad port).
- **Fix in simulator.** Reconnect TV-103's network link in Devices, then repeat the casting test. The official Fix and verify button does this for you.
- **Real-world fix.** Check both ends of the Ethernet cable, reseat them, try a known-good cable or switch port, confirm the link light, confirm a VLAN 30 DHCP lease, then retest casting.
- **Lesson.** Powered on does not mean online. Check lower layers before changing TV or casting settings.

#### 2. Guest phone cannot connect to hotel Wi-Fi (`wifi-wrong-password`)

- **Guest report.** Room 104 phone never joined the Wi-Fi and shows "Incorrect password" for `HotelNet-Guest`. Other guests are online.
- **What to check.** Run the casting check from Phone 104. It fails at `phone_wifi` with evidence of an incorrect password.
- **Root cause.** The guest entered the wrong password, so AP1 rejected the phone.
- **Fix in simulator.** Reconnect Phone 104 to `HotelNet-Guest` with the correct password `sunrise2026` in the Wi-Fi page (or use Fix and verify).
- **Real-world fix.** Enter the correct password, or forget the network and rejoin, or use the hotel onboarding page or QR code. Confirm the phone receives a VLAN 20 lease.
- **Lesson.** Joining Wi-Fi has two parts: association with the AP and IP configuration with DHCP. A wrong password stops the first part.

#### 3. Incorrect IP address configuration (`incorrect-ip-config`)

- **Guest report.** Room 102 phone has a manual static configuration. Wi-Fi shows connected, but nothing works and casting fails.
- **What to check.** Casting fails at `phone_ip`. Inspect Phone 102's IP configuration: `10.10.20.102` with mask `255.255.255.192` (`/26`) and gateway `10.10.20.1`. With `/26`, the local subnet is `10.10.20.64–127`, so the gateway is outside it. The gateway check also fails.
- **Root cause.** Wrong subnet mask; it does not match Guest VLAN `10.10.20.0/24`.
- **Fix in simulator.** Set Phone 102's mask to `255.255.255.0` and keep IP `10.10.20.102`, gateway `10.10.20.1`, DNS `10.10.10.6`. Repeat IP inspection, gateway check and casting.
- **Lesson.** The subnet mask tells a host what is local. A wrong mask breaks communication even when the IP address and cable look fine.

#### 4. Duplicate IP address (`duplicate-ip`)

- **Guest report.** Rooms 105 and 106 have intermittent network problems and failed casting. Phone 106 was configured manually with a static IP.
- **What to check.** Casting from Phone 106 fails at `phone_ip`. IP inspection shows `10.10.20.105` is also leased to Phone 105.
- **Root cause.** Two active devices share `10.10.20.105`, so replies cannot be delivered reliably to either phone.
- **Fix in simulator.** Switch Phone 106 back to DHCP so it receives a unique free lease. Confirm both phones have different addresses, then retest.
- **Real-world fix.** Remove the duplicate static address, return the device to DHCP, or assign a free static address outside the DHCP pool after checking for conflicts.
- **Lesson.** Every active host on a subnet needs a unique IPv4 address. DHCP tracks leases; static assignments bypass that tracking.

#### 5. DHCP address assignment failure (`dhcp-failure`)

- **Guest report.** Room 109 phone joins `HotelNet-Guest`, has "No internet connection", shows no IP address and cannot cast.
- **What to check.** Casting fails at `phone_ip`. IP inspection shows no IP address. The DHCP Service is disabled.
- **Root cause.** The simulated DHCP service is disabled, so Phone 109 cannot get an IP address, mask, gateway or DNS server.
- **Fix in simulator.** Enable the DHCP service in Network Controls, then renew Phone 109's lease (Fix and verify does both). Phone 109 receives the first free guest address, `10.10.20.100`. Confirm the gateway responds and repeat casting.
- **Real-world fix.** Check the DHCP service, the pool, the relay (`ip helper`) and VLAN reachability. Real DHCP uses UDP ports 67 and 68.
- **Lesson.** A client can be associated to Wi-Fi and still have no working IP connection. DHCP gives four things: address, mask, gateway and DNS.

#### 6. DNS resolution failure (`dns-failure`)

- **Guest report.** Room 107 can open a TV page by IP address, but casting discovery says "Service not found".
- **What to check.** Casting passes checks 1 to 7 and fails at `discovery`. A DNS lookup for `cast.hotelnet.local` fails because the DNS Service is disabled. Simulated ping by IP still works.
- **Root cause.** DNS Service is disabled, so the phone cannot resolve the cast discovery directory name.
- **Fix in simulator.** Enable the DNS service in Network Controls, repeat DNS lookup for `cast.hotelnet.local` (returns `10.10.30.250`), then repeat casting.
- **Lesson.** When DNS fails, IP connectivity can still work while name-based applications fail. HotelNet uses a DNS directory record to practise DNS; real mDNS uses multicast names.

#### 7. Incorrect default gateway (`wrong-gateway`)

- **Guest report.** Room 101 TV works on its own menu but casting fails. A contractor recently reconfigured the TV. Phone 101 and the TV look online.
- **What to check.** Casting fails at `tv_ip`. The gateway check from TV-101 fails: `10.10.30.254` is inside the TV subnet, but no router answers there. The correct VLAN 30 gateway is `10.10.30.1`.
- **Root cause.** TV-101 has a wrong default gateway (`10.10.30.254`).
- **Fix in simulator.** Set TV-101's default gateway to `10.10.30.1`. Keep IP `10.10.30.101`, mask `255.255.255.0`, DNS `10.10.10.6`. Repeat gateway check and casting.
- **Lesson.** A gateway must be inside the host's subnet and must be the actual router address for that VLAN. A valid-looking address can still be wrong.

#### 8. Weak Wi-Fi signal (`weak-wifi-signal`)

- **Guest report.** Room 103 phone is connected to `HotelNet-Guest`, but casting drops or fails and the signal is very weak.
- **What to check.** Casting fails at `phone_wifi` with `WEAK_SIGNAL`: Phone 103 is on AP1 - Lobby with a simulated signal of `-88 dBm`, below the `-75 dBm` requirement.
- **Root cause.** Weak simulated Wi-Fi signal on Phone 103.
- **Fix in simulator.** Improve Phone 103's simulated signal in Devices → Configure (Fix and verify raises it above the threshold, for example `-58 dBm`) or reconnect it to a closer AP, then repeat casting.
- **Real-world fix.** Move closer to the AP, remove obstructions, check AP placement and channel planning, use 5 GHz near the AP, or adjust roaming coverage.
- **Lesson.** Wi-Fi is shared radio. Signal strength, distance and interference affect reliability. A ping may pass on a weak link while video casting fails. Signal values here are simulated, not measured.

#### 9. Access point unavailable (`ap-unavailable`)

- **Guest report.** Several guests in rooms 105–110 (east wing) cannot cast. Wired TVs in those rooms are online. Their phones lost Wi-Fi at the same time.
- **What to check.** Casting from Phone 108 fails at `phone_wifi` with `AP_UNAVAILABLE`. AP2 - East Wing is offline; phones 106–110 were associated with it.
- **Root cause.** AP2 - East Wing is unavailable, so its wireless clients lost their link in one group. The wired TV network is separate and stayed online.
- **Fix in simulator.** Restore AP2 - East Wing in Devices (or Fix and verify). Phones 106–110 reconnect and casting passes again.
- **Real-world fix.** Check AP power, PoE, uplink cable to the switch and switch port status (errors, VLAN trunk). If the AP will stay down, tell guests to move to AP1 coverage.
- **Lesson.** An AP is a shared wireless-to-wired bridge and a single point of failure for its clients. When many wireless clients in one area fail together while wired devices stay online, look at the AP and its uplink first.

#### 10. Phone cannot discover TV because of VLAN separation (`vlan-separation`)

- **Guest report.** Room 101 phone is on `HotelNet-Guest` and TV-101 is online, but casting cannot find the TV. Nothing changed on the phone or TV.
- **What to check.** Casting passes checks 1 to 5 and fails at `vlan_compatibility`: Guest VLAN 20 and TV VLAN 30 are separate segments and inter-VLAN routing is disabled on the Router. Checks 7 to 9 are blocked.
- **Root cause.** Inter-VLAN routing is disabled, so traffic from VLAN 20 cannot reach VLAN 30.
- **Fix in simulator.** Enable inter-VLAN routing in Network Controls, then repeat the VLAN compatibility check and casting.
- **Real-world fix.** Enable routing between the guest and TV segments, or add the approved cast routing rule. Confirm the router interfaces for both VLANs are up and that ACLs permit the approved cast traffic.
- **Lesson.** A VLAN divides one physical network into separate Layer 2 broadcast domains. Different VLANs need Layer 3 routing. mDNS multicast stays inside one VLAN unless a reflector or proxy is configured.

#### 11. Casting discovery blocked by guest isolation (`guest-isolation`)

- **Guest report.** Guests can browse the Internet on `HotelNet-Guest`, but no guest can cast to any room TV. TVs are online and inter-VLAN routing is enabled. Management wants to keep guest privacy.
- **What to check.** Casting from Phone 101 passes checks 1 to 6 and fails at `guest_isolation`. Guest isolation blocks Guest VLAN 20 ↔ TV VLAN 30.
- **Root cause.** Guest isolation (client isolation) is enabled. It blocks traffic between guest devices and from Guest VLAN 20 to other VLANs.
- **Fix in simulator.** Turn off guest isolation in Network Controls and repeat the casting test. This is a simplified fix for learning; the real recommendation is below.
- **Real-world recommendation.** Keep guest isolation on for general privacy. If the hotel approves casting, add a narrow exception instead of opening all guest traffic: enable an mDNS reflector and allow only discovery plus TCP `8009` to the TV VLAN. Verify vendor features (client isolation, mDNS reflector/gateway, cast VLAN).
- **Lesson.** Guest isolation protects guests from each other, but it also blocks casting. Good design uses a targeted cast exception rather than removing isolation for all traffic.

#### 12. TV is online but casting connection fails (`cast-port-blocked`)

- **Guest report.** Room 109 can see TV-109 in the cast list, but tapping "Cast" fails after a few seconds. The TV is online and pings to it succeed.
- **What to check.** Casting from Phone 109 passes checks 1 to 8 (including discovery) and fails at `communication_rules`. The TCP port check to TV-109 on `8009` fails with `PORT_BLOCKED`. Simulated ping passes.
- **Root cause.** The simulated firewall blocks TCP `8009`, the cast control port. Discovery uses other rules, so the TV can be found while the cast session fails.
- **Fix in simulator.** Enable "Allow cast control port (TCP 8009)" in Network Controls, retest the TCP port, then repeat the casting test.
- **Real-world fix.** Check firewall and ACL rules between Guest VLAN 20 and TV VLAN 30. Allow the ports needed by the approved casting platform (HotelNet uses TCP 8009; real platforms may need more ports, such as 8008/8009 and discovery traffic).
- **Lesson.** ICMP echo passing does not prove a TCP application port is open. Discovery and the cast control connection are separate steps. Test layer by layer and port by port.

---

## 6. Fast triage tables

### By first failing casting check

| First failing check | Possible causes | First actions |
| --- | --- | --- |
| `phone_wifi` | Phone off, wrong password, phone disconnected, weak signal, AP offline | Check phone state in Wi-Fi, AP status, simulated signal, password |
| `tv_powered` | TV off | Power on the TV |
| `tv_network` | TV Ethernet link down, Access Switch offline | Check TV link in Devices and Access Switch status |
| `phone_ip` | No lease, wrong mask or gateway, duplicate IP, missing DNS | Inspect IP config, check DHCP service, look for duplicate address |
| `tv_ip` | No lease, wrong mask or gateway, duplicate IP | Inspect TV IP config, run gateway check |
| `vlan_compatibility` | Inter-VLAN routing off, Router offline, invalid VLAN | Check Network Controls and Router status; check VLAN assignment |
| `guest_isolation` | Guest isolation enabled | Check the guest isolation policy; use a narrow exception in real life |
| `discovery` | mDNS/Discovery off, TV responder off, phone discovery off, cross-VLAN cast off, DNS off or unreachable | Check discovery toggles and run a DNS lookup for `cast.hotelnet.local` |
| `communication_rules` | Cast port 8009 blocked, cross-VLAN cast off | Run a TCP 8009 port check; check firewall/ACL rules |

### By symptom

| Symptom | Likely area | Useful checks |
| --- | --- | --- |
| One guest phone cannot join Wi-Fi | Password, phone state, single-device issue | Casting check step 1; Wi-Fi page; try reconnect |
| Many phones in one wing lose Wi-Fi, wired TVs stay online | AP or AP uplink | Check AP status and its phones; casting check step 1 |
| Phone joined Wi-Fi but has no IP address | DHCP, relay, VLAN | IP inspection; DHCP service state; lease list |
| Some sites or names fail; direct IP ping works | DNS | DNS lookup for a known name; DNS service state; client DNS address |
| TV answers ping but cast cannot connect | TCP port or firewall | Port check on 8009; ping; casting check step 9 |
| TV online but not found | Discovery, VLAN, isolation | VLAN check; discovery check; guest isolation setting |
| Two phones have intermittent problems | Duplicate IP | IP inspection on both; lease list; duplicate check |
| TV online, phone IP fine, but no cross-VLAN traffic | Inter-VLAN routing or router state | VLAN check; ping; Network Controls |

---

## 7. Practice plan

### Beginner (Training mode)

1. Start with Scenario 1 (TV disconnected). Follow the guided tests. Watch how `tv_network` fails while phone checks pass.
2. Do Scenarios 2, 3, 5, 7 and 8. Each one fails at a different single-device setting.
3. After each fix, run the full casting check and confirm all 9 checks pass.

### Intermediate (Training then Challenge)

1. Do Scenarios 4 and 6 in Training mode, then repeat them in Challenge mode.
2. Use IP inspection, DNS lookup and gateway check to collect evidence before pressing Reveal.
3. Explain in one sentence why the first failing check is the right clue.

### Advanced (Challenge mode)

1. Do Scenarios 9, 10, 11 and 12 in Challenge mode.
2. For Scenario 10 and 11, compare the first failing check. Both are casting failures between Phone 101 and TV-101, but the causes and fixes are different.
3. For Scenario 12, show why ping and discovery can pass while the cast port fails.
4. Try a "what if" after the scenario: exit, change one policy in Network Controls, and predict which check fails before you run it.

---

## 8. Remember

- HotelNet is a simulator. Never tell a guest or an interviewer that it tested real Wi-Fi coverage or real firewall rules.
- In real hotels, confirm findings on the actual equipment and follow the hotel's change and safety rules.
- Change one thing at a time and retest.
- Record what you checked and what you changed.

See also: [Networking basics](NETWORKING_BASICS.md), [Hotel network architecture](HOTEL_NETWORK_ARCHITECTURE.md), [Interview preparation](INTERVIEW_PREPARATION.md).
