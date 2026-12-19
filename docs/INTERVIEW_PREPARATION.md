# HotelNet Interview Preparation

This guide helps you describe HotelNet in simple English and answer networking and project questions for a hotel networking support / network technician internship.

**Golden rule:** say clearly that HotelNet is a **simulator**. Do not claim it measured real Wi-Fi, sent real pings, scanned real ports or changed real devices. Honesty makes a fresher sound more professional, not less.

---

## 1. How to describe the project in simple English

### 30-second answer

> "I built HotelNet, a web application that simulates a small hotel network. It has a router, two switches, two Wi-Fi access points, ten smart TVs and ten guest phones, split across management, guest and TV VLANs. A learner can break a setting, run simulated checks like ping, DHCP, DNS, VLAN and casting, find the cause and apply the fix. There are 12 guided scenarios in training and challenge modes and a learning center with 21 networking topics. The backend is Python FastAPI with Pydantic and Pytest, and the frontend is React with TypeScript, Vite and Tailwind. Everything runs in memory, so it is safe and never touches the real network."

### 2-minute walkthrough

1. **Problem:** Hotel guests often report "Wi-Fi is not working" or "casting does not work". These complaints have many causes across different network layers.
2. **What I built:** A simulated 27-device hotel network with three VLANs, two SSIDs, DHCP and DNS services, and a 9-step casting check.
3. **How it works:** The FastAPI backend keeps the network state in memory. Diagnostics read that state and produce PASS, FAIL or BLOCKED checks with reasons and next steps. The React dashboard shows the topology, devices, Wi-Fi, casting, troubleshooting, scenarios, learning center and logs.
4. **Scenarios:** 12 faults can be injected, from a disconnected TV to a blocked cast port. In training mode the app guides the learner. In challenge mode it hides hints. The root cause stays locked until the learner reproduces the failing check.
5. **Testing:** I wrote backend tests for validation, DHCP, DNS, VLAN, isolation, casting, all 12 scenarios and API errors, and frontend tests with Vitest and React Testing Library. I ran the tests and fixed failures.
6. **What I learned:** How to separate a wireless link problem from an IP problem, a VLAN routing problem, a discovery problem and an application port problem, and how to test each layer.

### Short version for a resume or LinkedIn

> "HotelNet is an educational simulator of a hotel network and smart-TV casting workflow. It uses FastAPI, Pydantic and React/TypeScript to model VLANs, DHCP, DNS, Wi-Fi, guest isolation and a 9-step casting diagnostic, with 12 troubleshooting scenarios and automated backend and frontend tests. All networking is simulated in memory."

---

## 2. Five-minute demo script

Before the interview, open two PowerShell terminals and start the backend and frontend. Open `http://127.0.0.1:5173` and keep `http://127.0.0.1:8000/docs` in a second tab.

| Time | Action | What to say |
| --- | --- | --- |
| 0:00–0:25 | Show the Dashboard. | "This is HotelNet. It simulates a small hotel network for training. Everything here is simulated in memory and never touches the real network." Point to the 27 devices, 27 online and 0 issues. |
| 0:25–1:00 | Open Topology and click TV-101. | "Here is the path: Internet, Router, Core Switch, then Access Switch for TVs and two APs for guests. TV-101 has IP 10.10.30.101, gateway 10.10.30.1, DNS 10.10.10.6 and VLAN 30." |
| 1:00–1:35 | Open Smart-TV Casting. Run Phone 101 to TV-101. | "Casting runs nine checks in order. Wi-Fi, TV power, TV link, phone IP, TV IP, VLAN compatibility, guest isolation, discovery and TCP 8009. All pass here. If one fails, later checks are marked blocked." |
| 1:35–2:05 | Open Devices, configure TV-101 and set its gateway to 10.10.30.254. | "The simulator accepts this because it is a valid address inside the subnet, but it warns that it is not the VLAN gateway. The gateway check now fails. Let me set it back to 10.10.30.1." |
| 2:05–3:35 | Open Scenarios. Start Scenario 10, "Phone cannot discover TV because of VLAN separation", in Training mode. | "Inter-VLAN routing is off. I run the guided tests and the casting check. The first failing check is VLAN compatibility. Reveal was locked before I had that evidence. Now I can reveal the root cause, press Fix and verify, and the scenario is resolved. The fix enables inter-VLAN routing." Exit the scenario. |
| 3:35–4:00 | Start a scenario in Challenge mode. | "In challenge mode there are no hints. I have to pick the right diagnostics and reproduce the failure myself." Exit. |
| 4:00–4:25 | Open Wi-Fi. | "Two APs broadcast Guest on VLAN 20 and Staff on VLAN 10. Phones 101 to 105 are on AP1 - Lobby and 106 to 110 on AP2 - East Wing. These dBm values are simulated, not radio measurements." |
| 4:25–4:40 | Open Network Controls and Diagnostic Logs. | "These toggles are the hotel policies and service states. The logs record what the technician ran." |
| 4:40–4:55 | Open `http://127.0.0.1:8000/docs`. | "The backend is a documented REST API. Errors use one JSON format with a code, message and field details." |
| 4:55–5:00 | Return to the app and press Reset simulation. | "Reset restores the healthy baseline and clears history." |

**If the interviewer asks you to go deeper:** open `docs/HOTEL_NETWORK_ARCHITECTURE.md` or show the test command output.

---

## 3. Ten networking interview questions with simple answers

### 1. What is the difference between a router and a switch?

A switch connects devices in the same local network and forwards frames by MAC address. A router connects different IP networks and forwards packets by IP address. In HotelNet, the Core Switch and Access Switch are Layer 2, and the Router is Layer 3. The Router is the default gateway for all three VLANs and routes between them.

### 2. What does a subnet mask do?

It splits an IP address into a network part and a host part. It tells the device which addresses are local and which need the default gateway. In HotelNet every hotel VLAN uses `255.255.255.0` (`/24`). In Scenario 3, a `/26` mask on Phone 102 puts the gateway `10.10.20.1` outside the phone's subnet, so traffic fails.

### 3. What is a default gateway, and why can a valid address be wrong?

A default gateway is the router address a host uses to reach other networks. It must be in the host's subnet and must be the real router address. `10.10.30.254` is inside the TV subnet, so it is valid, but no router answers there. In HotelNet, VLAN 30's gateway is `10.10.30.1`.

### 4. What is DHCP, and what four things does it give a client?

DHCP gives a client an IP address, subnet mask, default gateway and DNS server. It also gives a lease time. In HotelNet the DHCP Server is `10.10.10.5`, with pools `.100` to `.199` per VLAN. Without DHCP, a phone can join Wi-Fi but have no working IP configuration.

### 5. What is DNS?

DNS translates names into IP addresses. When DNS fails, pinging an IP address can still work, but applications that use names fail. In HotelNet, the DNS Service is `10.10.10.6`, and `cast.hotelnet.local` resolves to `10.10.30.250`. In Scenario 6, turning DNS off breaks discovery while IP connectivity still works.

### 6. What is a VLAN, and why use three VLANs in a hotel?

A VLAN is a logical Layer 2 network that separates broadcast domains. HotelNet uses VLAN 10 for management, VLAN 20 for guests and VLAN 30 for TVs. This keeps guests away from management equipment, gives each group its own subnet and DHCP pool, and limits broadcast traffic. A router is needed to move traffic between VLANs.

### 7. What is inter-VLAN routing?

It is routing between different VLANs, using a router or Layer 3 switch with an interface in each VLAN. In HotelNet, the Router forwards between VLAN 10, 20 and 30 when inter-VLAN routing is enabled. In Scenario 10 it is disabled, so a guest phone on VLAN 20 cannot reach a TV on VLAN 30 and casting fails at the VLAN compatibility check.

### 8. What is guest isolation, and why does it break casting?

Guest isolation (client isolation) blocks traffic between guest devices and between guests and other VLANs. It protects guest privacy, but it also blocks a phone from reaching or discovering a TV. In Scenario 11, guest isolation blocks casting. In a real hotel, I would keep isolation and add a narrow exception, such as an mDNS reflector and TCP 8009 to the TV VLAN, instead of removing isolation for all traffic.

### 9. A phone is connected to Wi-Fi but has no internet. What do you check?

First check whether the phone has a valid IP address, mask, gateway and DNS. If the address is missing, check DHCP: service state, pool, relay and VLAN. If the address is present, check the gateway and DNS. In HotelNet, Scenario 5 shows a phone associated to Wi-Fi with no IP because DHCP is disabled, and Scenario 7 shows a wrong gateway.

### 10. Ping to the TV passes, but casting fails. How is that possible?

Ping uses ICMP and only tests basic IP reachability. Casting also needs discovery and a TCP control connection. In HotelNet Scenario 12, ping and discovery pass, but TCP port 8009 is blocked. The fix is to allow the cast port in the firewall or ACL rules. Passing ping never proves an application works.

### 11. What is NAT?

NAT translates private IP addresses to a public address for outbound traffic and translates replies back. It lets many hotel devices share one public IPv4 address. In HotelNet, guest phones with `10.10.20.x` addresses appear as the Router's WAN address `203.0.113.10` when they reach the simulated Internet.

### 12. What is mDNS, and why is it a problem across VLANs?

mDNS lets devices discover services on the local network by multicast, usually on UDP port 5353, without a central DNS server. Multicast stays inside one VLAN or broadcast domain, so a phone on VLAN 20 cannot discover a TV on VLAN 30 unless the network has an mDNS reflector or proxy. HotelNet models this with discovery settings and adds a simple DNS directory so learners can also practise DNS.

### 13. What is ARP?

ARP maps an IPv4 address to a MAC address on the local subnet. A host uses ARP to find the MAC of another local host or its default gateway. A duplicate IP confuses ARP: two devices answer for the same address. That is the problem in HotelNet Scenario 4.

### 14. What is the difference between TCP and UDP?

TCP is connection-oriented and reliable. It uses a handshake, orders data and retransmits lost data. UDP is connectionless and has lower overhead, but it does not guarantee delivery. Cast control in HotelNet uses TCP 8009. Real DHCP, DNS and mDNS use UDP.

### 15. How do you troubleshoot a guest's casting problem step by step?

Check from the bottom up: phone Wi-Fi and power, TV power, TV network link, phone IP, TV IP, VLAN compatibility, guest isolation, discovery and the cast port. Stop at the first failure, fix it and test again. If many rooms fail at once, look for a shared cause such as an AP, switch or router. That is exactly how HotelNet's casting checklist works.

### 16. What happens if the DHCP server is on another VLAN?

DHCP clients broadcast their requests, and broadcasts stay inside one VLAN. A router can forward those requests to the DHCP server as a relay agent (often called `ip helper`). In HotelNet, the DHCP server is on VLAN 10, and the Router relays requests from VLAN 20 and VLAN 30. That is why DHCP allocation fails if inter-VLAN routing or the Router is down.

---

## 4. Project and technical questions

### "Why did you choose FastAPI and Pydantic?"

FastAPI gives a clear REST API with automatic validation and built-in Swagger docs at `/docs`. Pydantic checks request bodies and rejects unknown fields. That kept the validation code small and made the API easy to test with Pytest.

### "Why did you not use a database?"

The app is a single-user training simulator. The network state is small and resets between scenarios, so an in-memory engine is simpler and avoids setup problems for a fresher on any Windows laptop. The trade-off is that state is lost when the backend restarts and all users share one lab. If I needed saved progress or multiple learners, I would add SQLite or per-session state.

### "How does the casting check work?"

It runs nine checks in a fixed order. The first failure stops the run, and later checks are marked BLOCKED. Each check returns a status, what was checked, why, a likely cause and recommendations. The order goes from physical and wireless links, to IP configuration, to VLAN routing, guest isolation, discovery and finally TCP port 8009. I chose that order because it matches how a technician isolates faults from the bottom up.

### "How are duplicate IPs detected?"

When a device's configuration changes or a lease is allocated, the engine checks all active devices for the same address. If another active device already uses it, the API returns HTTP 409 with error code `DUPLICATE_IP`. A device with an already-duplicated address fails IP checks and reports the conflict. In Scenario 4, Phone 106 statically takes Phone 105's address.

### "How do the scenarios stop people from skipping to the answer?"

Each scenario has an expected failing check, for example `vlan_compatibility` for Scenario 10. Reveal returns 409 `NOT_DIAGNOSED` until the learner runs the relevant diagnostic and reproduces that failing check. Fix returns 409 `REVEAL_REQUIRED` until reveal has happened. Exiting restores the baseline. In challenge mode, guided steps are hidden.

### "How do you test the backend?"

With Pytest and FastAPI's `TestClient`. Tests cover validators, DHCP, DNS, gateway checks, VLAN and guest isolation, discovery, port rules, casting success and failure classes, all 12 scenarios in both modes, gating, API validation and structured errors, history and reset. The last full run had 263 tests passing and one third-party deprecation warning.

### "How do you test the frontend?"

With Vitest, jsdom and React Testing Library. The page tests mock the API module so they check rendering, validation messages and user interactions without a running backend. There are 9 test files with 36 tests. I also ran a type check and production build with `npm run build`, and checked the main flows manually with both servers running.

### "How did you keep the API errors consistent?"

I used one error envelope with code, message, field errors and details. Domain errors raise a custom `ApiError`, Pydantic validation errors get the same shape, and unknown routes return `NOT_FOUND`. The frontend can show one clear error message and field-level notes.

### "What are the limitations of your simulator?"

It is single-process, in-memory and single-topology. Wi-Fi and casting are simplified models. It does not measure real radio signals or send real packets. There is no login, because it is a local learning tool. Docker Compose files exist, but I only validated the Compose configuration; I did not build or run the images, so the direct PowerShell setup is the verified method.

### "What would you improve next?"

I would add saved progress per learner, optional per-session state, more realistic mDNS and cast variants, more scenarios such as DHCP pool exhaustion, and accessibility checks. I would also add a small "before and after" diff for device configuration changes.

---

## 5. Honest ways to answer tricky questions

| Question | Good answer |
| --- | --- |
| "Did you test this with real hotel equipment?" | "No. HotelNet is a simulator. I tested the software logic with automated tests and manual browser checks. Real equipment would need a separate lab." |
| "Does the Wi-Fi signal value come from your laptop's Wi-Fi card?" | "No. The dBm value is a simulated attribute in the backend. The app says this clearly in the UI." |
| "Is it deployed in production?" | "No. It runs locally on Windows with PowerShell. Docker Compose files are included, but I only validated the Compose config; I did not run a container deployment." |
| "How many tests do you have?" | "263 backend tests and 36 frontend tests, all passing on the last full run. There is one third-party deprecation warning from the backend test client, not a failure." |
| "Did you build this alone?" | Answer honestly about any help, tools or resources you used. Do not claim work you did not do. |
| "What was the hardest part?" | "Keeping the simulated state consistent across device edits, DHCP leases, diagnostics and scenarios. For example, changing a gateway has to affect IP checks, gateway checks, ping and casting in the same way. Fixing one source of truth solved it." |

---

## 6. Behavioral questions and simple answer ideas

**"Tell me about a problem you debugged."**
Use a real bug from building the project. Example structure: "At first, a wrong gateway inside the subnet was rejected as invalid input. I separated syntax validation from the connectivity check, so the value is saved with a warning and the gateway check explains the failure. That matches real life, where a valid-but-wrong gateway is a common fault."

**"How do you work when you are stuck?"**
Say that you check the evidence first, reduce the problem, read the error message, test one change at a time, and ask for help with a clear summary of what you tried.

**"How would you explain a technical problem to a non-technical guest?"**
Use plain words and no blame. Example: "Your phone is connected to our Wi-Fi, but it did not get a valid network address. Let me reset that for you. If it happens again, I will check this area's access point." Do not share internal IPs or Wi-Fi passwords with guests.

**"Why hotel networking support?"**
Say you like practical troubleshooting where each layer has a clear purpose, and you want to learn from real hotel systems while building on the basics you practised in HotelNet.

---

## 7. Questions to ask the interviewer

- What does a typical day look like for a hotel networking intern or technician?
- Which hotel properties and network sizes would I support?
- Which equipment brands and controllers does the team use?
- How does the team handle guest Wi-Fi and casting requests?
- What is the escalation process when a problem affects many rooms?
- What monitoring or ticketing tools does the team use?
- What skills or certifications would help me grow in this role?

---

## 8. Resume-ready project description

### Short version

**HotelNet — Hotel Network & Smart-TV Casting Troubleshooting Simulator** (personal portfolio project)

> Built a full-stack educational simulator of a 27-device hotel network (3 VLANs, 2 access points, 10 smart TVs, 10 guest phones, DHCP and DNS services) with a 9-step smart-TV casting diagnostic, 12 interactive troubleshooting scenarios in training and challenge modes, and a 21-topic learning center. Backend: Python, FastAPI, Pydantic, Pytest (263 tests passing). Frontend: React, TypeScript, Vite, Tailwind CSS, Vitest and React Testing Library (36 tests passing). All networking is simulated in memory; the app does not modify or monitor real network equipment.

### Bullet points for a resume

- Designed and built HotelNet, a simulated hotel network and smart-TV casting troubleshooting lab using FastAPI, Pydantic, React and TypeScript.
- Modelled IPv4 addressing, three VLANs, DHCP pools and leases, DNS records, Wi-Fi joining with simulated signal values, guest isolation and a 9-step phone-to-TV casting check with layered PASS/FAIL/BLOCKED evidence.
- Implemented 12 guided troubleshooting scenarios with training and challenge modes, evidence-gated root-cause reveal, fix-and-verify checks, device configuration validation and structured API errors.
- Wrote and ran automated tests: 263 backend tests with Pytest and 36 frontend tests with Vitest/React Testing Library; verified main flows in a browser with the backend and frontend running locally.
- Documented the architecture, networking basics, troubleshooting playbooks and interview notes for a fresher-level networking portfolio.

**Do not write:** "managed real hotel network", "monitored live Wi-Fi", "deployed to production", "performed real port scans", "real hotel deployment", "real Wi-Fi measurement", "real pings or port scans", "production use", "verified Docker deployment", or test counts you have not seen pass. Docker Compose files exist, but only the configuration was validated; they were not built or run.

---

## 9. Final checklist before the interview

- [ ] Both servers start from a fresh PowerShell window using the README commands.
- [ ] Reset simulation is pressed so the dashboard shows 27 online devices and 0 issues.
- [ ] You can run Scenario 10 or Scenario 1 in Training mode and explain the first failing check.
- [ ] You can say what is simulated and what would need real equipment.
- [ ] You know your actual test counts from your own last run.
- [ ] You have one honest "hardest bug" story ready.
- [ ] You can explain one networking idea in simple words without reading notes.

See also: [Networking basics](NETWORKING_BASICS.md), [Hotel network architecture](HOTEL_NETWORK_ARCHITECTURE.md), [Troubleshooting guide](TROUBLESHOOTING_GUIDE.md).
