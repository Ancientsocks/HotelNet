"""Twelve hotel networking troubleshooting scenarios.

Each scenario resets the simulated network, injects one fault, and tracks the
learner's progress. The root cause is revealed only after the key casting
diagnostic shows the expected failing check.
"""

from __future__ import annotations

from typing import Any

from .catalog import SEGMENTS, SIMULATION_NOTE, WAN
from .models import ActiveScenarioState
from .schemas import ApiError, WifiConnectRequest
from .simulator import HotelNetwork, utcnow

MODE_LABELS = {
    "training": "Beginner training",
    "challenge": "Technician challenge",
}

MODE_DESCRIPTIONS = {
    "training": (
        "Beginner training mode: guided practice. You get step-by-step hints and one-click tests. "
        "Run the full casting diagnostic to unlock the root cause and the correct solution."
    ),
    "challenge": (
        "Technician challenge mode: assessment practice. Hints and test shortcuts are hidden. "
        "Choose your own devices and tests. Run the full casting diagnostic on the right phone and "
        "TV to unlock the root cause."
    ),
}

SCENARIOS: list[dict[str, Any]] = [
    {
        "id": "tv-disconnected",
        "number": 1,
        "title": "Smart TV disconnected from network",
        "category": "Smart TV",
        "difficulty": "Beginner",
        "problem": (
            "A guest in Room 103 says the Smart TV shows 'No network connection' and cannot be cast to. "
            "The TV still powers on and shows the home screen."
        ),
        "affected_device_ids": ["tv-103"],
        "phone_id": "phone-101",
        "tv_id": "tv-103",
        "failing_check": "tv_network",
        "training_steps": [
            "Inspect the affected TV's IP configuration. A valid stored address does not prove the TV is online.",
            "Ping TV-103 from Phone 101 to confirm the TV cannot be reached.",
            "Run the full casting diagnostic from Phone 101 to TV-103 and find the failing check.",
        ],
        "tests": [
            {"operation": "ip_config", "source_id": "tv-103", "label": "Inspect TV-103 IP configuration",
             "description": "Check the TV's IP settings and whether it is online."},
            {"operation": "ping", "source_id": "phone-101", "destination_id": "tv-103",
             "label": "Ping TV-103 from Phone 101", "description": "Simulate four echo requests to the TV."},
            {"operation": "casting", "source_id": "phone-101", "destination_id": "tv-103",
             "label": "Run full casting diagnostic (Phone 101 -> TV-103)",
             "description": "Run all nine simulated casting checks."},
        ],
        "root_cause": (
            "The Ethernet link between TV-103 and the Access Switch is down (cable unplugged or bad port). "
            "The TV is powered on, but it has no network connection, so it cannot be discovered or controlled."
        ),
        "solution": [
            "Check the Ethernet cable at the back of TV-103 and at the Access Switch port. Reseat both ends.",
            "Try a known-good cable or switch port and confirm the link light is on.",
            "Confirm the TV receives a valid TV VLAN (VLAN 30) DHCP lease again, then repeat the casting test.",
            "In this simulator, reconnect TV-103 to the network in Devices and verify that casting passes.",
        ],
        "learning": (
            "A powered device is not automatically online. The network path has layers: power, physical link, "
            "switching, IP configuration and application discovery. Always verify the lower layers before "
            "changing application or casting settings."
        ),
    },
    {
        "id": "wifi-wrong-password",
        "number": 2,
        "title": "Guest phone cannot connect to hotel Wi-Fi",
        "category": "Wi-Fi",
        "difficulty": "Beginner",
        "problem": (
            "A guest in Room 104 cannot cast and says the phone never joined the hotel Wi-Fi. "
            "The phone shows 'Incorrect password' when joining HotelNet-Guest. Other guests are online."
        ),
        "affected_device_ids": ["phone-104"],
        "phone_id": "phone-104",
        "tv_id": "tv-104",
        "failing_check": "phone_wifi",
        "training_steps": [
            "Check the phone's Wi-Fi association and IP configuration with the diagnostic tools.",
            "Notice that the phone is disconnected and its IP settings are still stored, but not usable.",
            "Run the full casting diagnostic from Phone 104 to TV-104 and read the first failing check.",
        ],
        "tests": [
            {"operation": "ip_config", "source_id": "phone-104", "label": "Inspect Phone 104 IP configuration",
             "description": "The stored IP settings may be valid while the phone is offline."},
            {"operation": "casting", "source_id": "phone-104", "destination_id": "tv-104",
             "label": "Run full casting diagnostic (Phone 104 -> TV-104)",
             "description": "Run all nine simulated casting checks."},
        ],
        "root_cause": (
            "The phone was rejected by AP1 because the guest entered the wrong Wi-Fi password. "
            "It never joined HotelNet-Guest, so it has no working wireless path to the TV."
        ),
        "solution": [
            "Enter the correct password for HotelNet-Guest ('sunrise2026' in this simulation).",
            "On a real phone, forget the network and join it again, or use the hotel onboarding page or QR code.",
            "Reconnect the phone, confirm it receives a valid Guest VLAN (VLAN 20) address, then repeat the test.",
            "In this simulator, reconnect Phone 104 in the Wi-Fi page with the correct password.",
        ],
        "learning": (
            "Joining Wi-Fi has two parts: authentication/association with the access point, and IP configuration "
            "with DHCP. A wrong Wi-Fi password stops the first part. Without association, even a valid stored "
            "IP address cannot be used."
        ),
    },
    {
        "id": "incorrect-ip-config",
        "number": 3,
        "title": "Incorrect IP address configuration",
        "category": "IP addressing",
        "difficulty": "Beginner",
        "problem": (
            "A guest in Room 102 connected a phone manually with static settings. The phone shows Wi-Fi connected, "
            "but nothing on the network works and casting fails."
        ),
        "affected_device_ids": ["phone-102"],
        "phone_id": "phone-102",
        "tv_id": "tv-102",
        "failing_check": "phone_ip",
        "training_steps": [
            "Inspect Phone 102's IP configuration and compare the mask with the Guest VLAN subnet 10.10.20.0/24.",
            "Run the gateway connectivity check from Phone 102 and notice that the gateway is outside its subnet.",
            "Run the full casting diagnostic from Phone 102 to TV-102 and identify the first failing check.",
        ],
        "tests": [
            {"operation": "ip_config", "source_id": "phone-102", "label": "Inspect Phone 102 IP configuration",
             "description": "Check the IP, mask, gateway, DNS and VLAN placement."},
            {"operation": "gateway", "source_id": "phone-102", "label": "Check Phone 102 gateway connectivity",
             "description": "Test whether the phone can reach its configured default gateway."},
            {"operation": "ping", "source_id": "phone-102", "destination_id": "tv-102",
             "label": "Ping TV-102 from Phone 102", "description": "Simulate four echo requests to the TV."},
            {"operation": "casting", "source_id": "phone-102", "destination_id": "tv-102",
             "label": "Run full casting diagnostic (Phone 102 -> TV-102)",
             "description": "Run all nine simulated casting checks."},
        ],
        "root_cause": (
            "Phone-102 has the wrong subnet mask: 255.255.255.192 (/26) instead of 255.255.255.0 (/24). "
            "With /26, the phone's subnet is 10.10.20.64-10.10.20.127. Its configured gateway 10.10.20.1 is "
            "outside that subnet, so the phone cannot send traffic to the router. The mask also does not match "
            "the Guest VLAN subnet 10.10.20.0/24."
        ),
        "solution": [
            "Change Phone-102's subnet mask to 255.255.255.0 (/24) to match VLAN 20 (10.10.20.0/24).",
            "Keep IP 10.10.20.102, default gateway 10.10.20.1 and DNS server 10.10.10.6.",
            "Run the IP configuration inspection and gateway check again; both should pass.",
            "Then repeat the casting test.",
        ],
        "learning": (
            "The subnet mask tells a host which addresses are local and which must go through the default gateway. "
            "A wrong mask breaks communication even when the IP address and cable look fine. The mask must match "
            "the VLAN subnet."
        ),
    },
    {
        "id": "duplicate-ip",
        "number": 4,
        "title": "Duplicate IP address",
        "category": "IP addressing",
        "difficulty": "Intermediate",
        "problem": (
            "Two guests in rooms 105 and 106 report intermittent network problems and failed casting. "
            "Phone 106 was configured manually with a static IP address."
        ),
        "affected_device_ids": ["phone-106", "phone-105"],
        "phone_id": "phone-106",
        "tv_id": "tv-106",
        "failing_check": "phone_ip",
        "training_steps": [
            "Inspect the IP configuration of Phone 106 and read every problem found.",
            "Inspect Phone 105: its own settings look correct, but it reports the same conflict.",
            "Compare the two phones and find the shared IP address.",
            "Run the full casting diagnostic from Phone 106 to TV-106 to confirm the root cause.",
        ],
        "tests": [
            {"operation": "ip_config", "source_id": "phone-106", "label": "Inspect Phone 106 IP configuration",
             "description": "Look for duplicate address detection in the result."},
            {"operation": "ip_config", "source_id": "phone-105", "label": "Inspect Phone 105 IP configuration",
             "description": "The other phone appears healthy but shares the address."},
            {"operation": "casting", "source_id": "phone-106", "destination_id": "tv-106",
             "label": "Run full casting diagnostic (Phone 106 -> TV-106)",
             "description": "Run all nine simulated casting checks."},
        ],
        "root_cause": (
            "Phone-106 was given static IP 10.10.20.105, which is already leased to Phone-105. "
            "Two active devices with the same IP address cause an address conflict: return traffic cannot be "
            "delivered reliably to either phone."
        ),
        "solution": [
            "Remove the duplicate static address from Phone-106.",
            "Switch Phone-106 back to DHCP so it receives a unique free lease, or assign a free static address outside the DHCP pool.",
            "Confirm both phones have different unique addresses and can reach the gateway.",
            "Repeat the casting test from Phone 106 to TV 106.",
        ],
        "learning": (
            "Every active host on a subnet needs a unique IPv4 address. DHCP tracks leases to avoid duplicates. "
            "Static addresses bypass that tracking, so a technician must check for conflicts before assigning one. "
            "ARP maps an IP address to a MAC address; two hosts answering for one IP break delivery."
        ),
    },
    {
        "id": "dhcp-failure",
        "number": 5,
        "title": "DHCP address assignment failure",
        "category": "DHCP",
        "difficulty": "Beginner",
        "problem": (
            "A guest in Room 109 says the phone connects to HotelNet-Guest but has 'No internet connection' and "
            "cannot cast. The phone shows an empty IP address."
        ),
        "affected_device_ids": ["phone-109"],
        "phone_id": "phone-109",
        "tv_id": "tv-109",
        "failing_check": "phone_ip",
        "training_steps": [
            "Inspect Phone 109's IP configuration and notice that no IP address, mask, gateway or DNS is assigned.",
            "Ping TV-109 from Phone 109 to confirm that the phone cannot send IP traffic.",
            "Run the full casting diagnostic from Phone 109 to TV-109 to confirm the first failing check.",
            "Check the DHCP service status in Network Controls or the Dashboard issues list.",
        ],
        "tests": [
            {"operation": "ip_config", "source_id": "phone-109", "label": "Inspect Phone 109 IP configuration",
             "description": "Look for a missing IP address and DHCP failure."},
            {"operation": "ping", "source_id": "phone-109", "destination_id": "tv-109",
             "label": "Ping TV-109 from Phone 109", "description": "A phone without an IP address cannot send IP traffic."},
            {"operation": "casting", "source_id": "phone-109", "destination_id": "tv-109",
             "label": "Run full casting diagnostic (Phone 109 -> TV-109)",
             "description": "Run all nine simulated casting checks."},
        ],
        "root_cause": (
            "The simulated DHCP service is disabled. Phone-109 can associate with Wi-Fi, but it cannot get an "
            "IP address, subnet mask, default gateway or DNS server, so it cannot send IP traffic or cast."
        ),
        "solution": [
            "Check that the DHCP service is running and reachable from the Guest VLAN.",
            "In this simulator, enable the DHCP service in Network Controls (or check the DHCP Service device).",
            "Renew Phone-109's DHCP lease so it receives an address from 10.10.20.100-199, gateway 10.10.20.1 and DNS 10.10.10.6.",
            "Confirm Phone 109 can ping its gateway, then repeat the casting test.",
        ],
        "learning": (
            "DHCP gives a client four important things: an IP address, a subnet mask, a default gateway and a DNS "
            "server. Without DHCP, a client can be associated with Wi-Fi and still have no working IP connection. "
            "In real networks, check the DHCP service, the pool, the relay (ip helper) and the VLAN."
        ),
    },
    {
        "id": "dns-failure",
        "number": 6,
        "title": "DNS resolution failure",
        "category": "DNS",
        "difficulty": "Intermediate",
        "problem": (
            "A guest in Room 107 can open the TV's network test page by IP address, but casting discovery fails "
            "with 'Service not found'. The TV is online and the network path looks healthy."
        ),
        "affected_device_ids": ["phone-107", "dns-service"],
        "phone_id": "phone-107",
        "tv_id": "tv-107",
        "failing_check": "discovery",
        "training_steps": [
            "Ping TV-107 from Phone 107. Direct IP connectivity should still work.",
            "Run a DNS lookup for cast.hotelnet.local from Phone 107 and read the failure.",
            "Check the DNS service status in Network Controls or the Dashboard issues list.",
            "Run the full casting diagnostic from Phone 107 to TV-107 and find where it stops.",
        ],
        "tests": [
            {"operation": "ping", "source_id": "phone-107", "destination_id": "tv-107",
             "label": "Ping TV-107 from Phone 107", "description": "Direct IP connectivity does not need DNS."},
            {"operation": "dns", "source_id": "phone-107", "hostname": "cast.hotelnet.local",
             "label": "DNS lookup: cast.hotelnet.local from Phone 107",
             "description": "Ask the simulated DNS server for the cast directory address."},
            {"operation": "casting", "source_id": "phone-107", "destination_id": "tv-107",
             "label": "Run full casting diagnostic (Phone 107 -> TV-107)",
             "description": "Run all nine simulated casting checks."},
        ],
        "root_cause": (
            "The simulated DNS service is disabled. Direct IP connectivity works, but the phone cannot resolve the "
            "cast discovery directory name (cast.hotelnet.local) to its address, so discovery is blocked."
        ),
        "solution": [
            "Check the DNS service and its network path; in this simulator, enable the DNS service in Network Controls.",
            f"Confirm Phone 107 uses the correct DNS server {SEGMENTS[10]['name']} ({'10.10.10.6'}).",
            "Repeat the DNS lookup for cast.hotelnet.local; it should resolve to 10.10.30.250.",
            "Then repeat the casting test.",
        ],
        "learning": (
            "DNS translates human-readable names into IP addresses. When DNS fails, pings to IP addresses can still "
            "work while applications that rely on names fail. Real mDNS discovery uses multicast names that do not "
            "need a unicast DNS server; this simulator adds a DNS directory lookup so you can practise DNS troubleshooting."
        ),
    },
    {
        "id": "wrong-gateway",
        "number": 7,
        "title": "Incorrect default gateway",
        "category": "IP addressing",
        "difficulty": "Intermediate",
        "problem": (
            "A guest in Room 101 reports that the TV works on its own menu but casting from a phone fails. "
            "The TV was recently reconfigured by a contractor. Phone 101 and the TV itself look online."
        ),
        "affected_device_ids": ["tv-101"],
        "phone_id": "phone-101",
        "tv_id": "tv-101",
        "failing_check": "tv_ip",
        "training_steps": [
            "Inspect TV-101's IP configuration and compare its default gateway with the TV VLAN gateway.",
            "Run the gateway connectivity check from TV-101. The configured address does not answer.",
            "Ping TV-101 from Phone 101 to see that traffic from the Guest VLAN cannot reach it.",
            "Run the full casting diagnostic from Phone 101 to TV-101 to confirm the root cause.",
        ],
        "tests": [
            {"operation": "ip_config", "source_id": "tv-101", "label": "Inspect TV-101 IP configuration",
             "description": "Compare the gateway with the TV VLAN router address 10.10.30.1."},
            {"operation": "gateway", "source_id": "tv-101", "label": "Check TV-101 gateway connectivity",
             "description": "Test the configured default gateway."},
            {"operation": "ping", "source_id": "phone-101", "destination_id": "tv-101",
             "label": "Ping TV-101 from Phone 101", "description": "Simulate four echo requests to the TV."},
            {"operation": "casting", "source_id": "phone-101", "destination_id": "tv-101",
             "label": "Run full casting diagnostic (Phone 101 -> TV-101)",
             "description": "Run all nine simulated casting checks."},
        ],
        "root_cause": (
            "TV-101 has an incorrect default gateway: 10.10.30.254 instead of 10.10.30.1. "
            "The address is inside the TV's subnet, but no router answers there. The TV cannot send replies out of "
            "VLAN 30, so the Guest VLAN phone cannot reach it."
        ),
        "solution": [
            "Set TV-101's default gateway to the TV VLAN router address 10.10.30.1.",
            "Keep IP 10.10.30.101, mask 255.255.255.0 and DNS 10.10.10.6.",
            "Run the gateway connectivity check from TV-101; it should pass.",
            "Repeat the casting test from Phone 101.",
        ],
        "learning": (
            "The default gateway is the router address a host uses for destinations outside its own subnet. "
            "It must be in the same subnet as the host and must be the actual router address for that VLAN. "
            "A syntactically valid address such as 10.10.30.254 can still be the wrong gateway."
        ),
    },
    {
        "id": "weak-wifi-signal",
        "number": 8,
        "title": "Weak Wi-Fi signal",
        "category": "Wi-Fi",
        "difficulty": "Beginner",
        "problem": (
            "A guest in Room 103 is connected to HotelNet-Guest, but casting keeps failing or dropping. "
            "The phone shows a very weak Wi-Fi signal."
        ),
        "affected_device_ids": ["phone-103"],
        "phone_id": "phone-103",
        "tv_id": "tv-103",
        "failing_check": "phone_wifi",
        "training_steps": [
            "Inspect Phone 103's IP configuration to confirm that its addresses are valid.",
            "Run the full casting diagnostic from Phone 103 to TV-103 and read the simulated signal value.",
            "Compare the signal with the casting threshold of -75 dBm shown on the Wi-Fi page.",
        ],
        "tests": [
            {"operation": "ip_config", "source_id": "phone-103", "label": "Inspect Phone 103 IP configuration",
             "description": "IP settings should look normal; not every casting failure is an IP problem."},
            {"operation": "ping", "source_id": "phone-103", "destination_id": "tv-103",
             "label": "Ping TV-103 from Phone 103", "description": "A weak link can still pass a simple ping, but casting is unstable."},
            {"operation": "casting", "source_id": "phone-103", "destination_id": "tv-103",
             "label": "Run full casting diagnostic (Phone 103 -> TV-103)",
             "description": "Run all nine simulated casting checks."},
        ],
        "root_cause": (
            "Phone-103 is associated with AP1, but its simulated signal is -88 dBm. The model requires at least "
            "-75 dBm for reliable casting, so the weak link fails the Wi-Fi check."
        ),
        "solution": [
            "Move closer to AP1 or remove obstacles between the phone and the access point.",
            "Reconnect to a stronger access point or band (5 GHz is often faster at short range).",
            "For a real hotel, check AP placement, channel planning and roaming coverage.",
            "In this simulator, improve Phone 103's simulated signal (for example -58 dBm) or move it to a closer AP, then repeat the casting test.",
        ],
        "learning": (
            "Wi-Fi is shared radio. Signal strength, interference and distance affect reliability. A simple ping may "
            "still succeed on a weak link while video casting fails. Signal values here are simulated numbers, not "
            "measurements from real radio hardware."
        ),
    },
    {
        "id": "ap-unavailable",
        "number": 9,
        "title": "Access point unavailable",
        "category": "Wi-Fi",
        "difficulty": "Intermediate",
        "problem": (
            "Several guests in the east wing (rooms 105-110) cannot cast. Wired TVs in those rooms are online. "
            "The guests say their phones lost Wi-Fi at the same time."
        ),
        "affected_device_ids": ["ap-2", "phone-106", "phone-107", "phone-108", "phone-109", "phone-110"],
        "phone_id": "phone-108",
        "tv_id": "tv-108",
        "failing_check": "phone_wifi",
        "training_steps": [
            "Inspect Phone 108's IP configuration and notice that it is offline.",
            "Ping TV-108 from Phone 108 to confirm that the phone cannot send traffic.",
            "Open the Topology or Wi-Fi page and check the status of AP2 - East Wing.",
            "Run the full casting diagnostic from Phone 108 to TV-108 to confirm the root cause.",
        ],
        "tests": [
            {"operation": "ip_config", "source_id": "phone-108", "label": "Inspect Phone 108 IP configuration",
             "description": "The phone is offline even though its stored settings look valid."},
            {"operation": "ping", "source_id": "phone-108", "destination_id": "tv-108",
             "label": "Ping TV-108 from Phone 108", "description": "The phone has no working Wi-Fi link."},
            {"operation": "casting", "source_id": "phone-108", "destination_id": "tv-108",
             "label": "Run full casting diagnostic (Phone 108 -> TV-108)",
             "description": "Run all nine simulated casting checks."},
        ],
        "root_cause": (
            "AP2 - East Wing is unavailable (offline or its uplink to the Core Switch is down). "
            "Phones 106-110 were associated with AP2, so they all lost Wi-Fi at once. The wired TV network is separate "
            "and stayed online."
        ),
        "solution": [
            "Check AP2's power, its uplink cable to the Core Switch, and the switch port status (PoE, errors, VLAN trunk).",
            "Restore AP2. In this simulator, reconnect AP2 in Devices -> AP2 - East Wing.",
            "Phones 106-110 should rejoin automatically once AP2 is back (or reconnect them in the Wi-Fi page).",
            "If an AP will be down for a while, tell guests to move to an area covered by AP1, then repeat the casting test.",
        ],
        "learning": (
            "An access point is a wireless-to-wired bridge and a single point of failure for its associated clients. "
            "When many wireless clients in one area fail together while wired devices stay online, look at the AP "
            "and its uplink first."
        ),
    },
    {
        "id": "vlan-separation",
        "number": 10,
        "title": "Phone cannot discover TV because of VLAN separation",
        "category": "VLAN / Casting",
        "difficulty": "Intermediate",
        "problem": (
            "A guest in Room 101 is connected to HotelNet-Guest and the TV-101 is online, but casting cannot find "
            "the TV. Nothing was changed on the phone or the TV."
        ),
        "affected_device_ids": ["phone-101", "tv-101"],
        "phone_id": "phone-101",
        "tv_id": "tv-101",
        "failing_check": "vlan_compatibility",
        "training_steps": [
            "Check gateway connectivity from Phone 101. On-link gateway access still works.",
            "Run the VLAN compatibility check for Phone 101 -> TV-101.",
            "Ping TV-101 from Phone 101 and notice that traffic between VLAN 20 and VLAN 30 fails.",
            "Run the full casting diagnostic from Phone 101 to TV-101 and read the failing check.",
        ],
        "tests": [
            {"operation": "gateway", "source_id": "phone-101", "label": "Check Phone 101 gateway connectivity",
             "description": "On-link access to the router can still work."},
            {"operation": "vlan", "source_id": "phone-101", "destination_id": "tv-101",
             "label": "VLAN compatibility check: Phone 101 -> TV-101",
             "description": "Compare VLANs and inter-VLAN routing."},
            {"operation": "ping", "source_id": "phone-101", "destination_id": "tv-101",
             "label": "Ping TV-101 from Phone 101", "description": "Traffic must cross from VLAN 20 to VLAN 30."},
            {"operation": "discovery", "source_id": "phone-101", "destination_id": "tv-101",
             "label": "Device discovery check: Phone 101 -> TV-101",
             "description": "Discovery needs an IP path between the VLANs."},
            {"operation": "casting", "source_id": "phone-101", "destination_id": "tv-101",
             "label": "Run full casting diagnostic (Phone 101 -> TV-101)",
             "description": "Run all nine simulated casting checks."},
        ],
        "root_cause": (
            "The Router has inter-VLAN routing disabled. Guest VLAN 20 and TV VLAN 30 are separate IP segments, so "
            "traffic from the phone cannot reach the TV and discovery is blocked."
        ),
        "solution": [
            "Enable inter-VLAN routing on the router (or the approved cast routing rule between VLAN 20 and VLAN 30).",
            "Confirm the router interfaces for VLAN 20 and VLAN 30 are up and that ACLs permit the approved cast traffic.",
            "Run the VLAN compatibility check and ping TV-101 from Phone 101 again.",
            "Repeat the casting test.",
        ],
        "learning": (
            "A VLAN divides one physical network into separate Layer 2 broadcast domains. Devices in different VLANs "
            "cannot communicate without a Layer 3 router (inter-VLAN routing) or a Layer 3 switch. mDNS discovery "
            "multicast stays inside one VLAN unless a reflector or proxy is configured."
        ),
    },
    {
        "id": "guest-isolation",
        "number": 11,
        "title": "Casting discovery blocked by guest isolation",
        "category": "VLAN / Casting",
        "difficulty": "Intermediate",
        "problem": (
            "Guests can browse the Internet on HotelNet-Guest, but no guest can cast to any room TV. "
            "The TVs are online, and inter-VLAN routing is enabled. Management wants guest privacy kept."
        ),
        "affected_device_ids": ["phone-101", "tv-101"],
        "phone_id": "phone-101",
        "tv_id": "tv-101",
        "failing_check": "guest_isolation",
        "training_steps": [
            "Ping TV-101 from Phone 101. Notice that guest isolation blocks the traffic.",
            "Run the VLAN compatibility check: the VLANs can route, but guest isolation blocks the path.",
            "Run the device discovery check and observe that it is blocked.",
            "Run the full casting diagnostic from Phone 101 to TV-101 to confirm the root cause.",
        ],
        "tests": [
            {"operation": "ping", "source_id": "phone-101", "destination_id": "tv-101",
             "label": "Ping TV-101 from Phone 101", "description": "Check whether guest traffic reaches the TV VLAN."},
            {"operation": "vlan", "source_id": "phone-101", "destination_id": "tv-101",
             "label": "VLAN compatibility check: Phone 101 -> TV-101",
             "description": "VLANs are compatible, but isolation may still block traffic."},
            {"operation": "discovery", "source_id": "phone-101", "destination_id": "tv-101",
             "label": "Device discovery check: Phone 101 -> TV-101",
             "description": "Discovery is blocked by guest isolation."},
            {"operation": "casting", "source_id": "phone-101", "destination_id": "tv-101",
             "label": "Run full casting diagnostic (Phone 101 -> TV-101)",
             "description": "Run all nine simulated casting checks."},
        ],
        "root_cause": (
            "Guest isolation is enabled. It blocks traffic between guest devices and from Guest VLAN 20 to other "
            "VLANs. Guests can still reach the Internet and DNS, but they cannot reach or discover TVs on VLAN 30."
        ),
        "solution": [
            "Keep guest isolation enabled for general guest privacy.",
            "If the hotel approves casting, add a narrow exception instead of opening all guest traffic: enable the mDNS reflector and allow only discovery plus TCP 8009 to the TV VLAN.",
            "In this simplified simulator, disable guest isolation in Network Controls and repeat the casting test.",
            "On real equipment, verify the exact vendor features (client isolation, mDNS reflector/gateway, cast VLAN).",
        ],
        "learning": (
            "Guest isolation (also called client isolation or AP isolation) protects guests from each other. "
            "It also blocks casting because the phone and TV cannot exchange discovery or control traffic. "
            "A good hotel design uses a targeted cast exception rather than removing isolation for all traffic."
        ),
    },
    {
        "id": "cast-port-blocked",
        "number": 12,
        "title": "TV is online but casting connection fails",
        "category": "VLAN / Casting",
        "difficulty": "Advanced",
        "problem": (
            "A guest in Room 109 can see TV-109 in the cast list, but when they tap 'Cast' the connection fails "
            "after a few seconds. The TV is online and normal pings to the TV succeed."
        ),
        "affected_device_ids": ["phone-109", "tv-109"],
        "phone_id": "phone-109",
        "tv_id": "tv-109",
        "failing_check": "communication_rules",
        "training_steps": [
            "Ping TV-109 from Phone 109. ICMP works, so basic IP connectivity is fine.",
            "Run the device discovery check. The TV is found, so mDNS/DNS discovery works.",
            "Run the TCP port check from Phone 109 to TV-109 on port 8009 (the simulated cast control port).",
            "Run the full casting diagnostic from Phone 109 to TV-109 and read the failing check.",
        ],
        "tests": [
            {"operation": "ping", "source_id": "phone-109", "destination_id": "tv-109",
             "label": "Ping TV-109 from Phone 109", "description": "ICMP works and does not use TCP 8009."},
            {"operation": "discovery", "source_id": "phone-109", "destination_id": "tv-109",
             "label": "Device discovery check: Phone 109 -> TV-109",
             "description": "Discovery uses multicast/DNS, not the cast control port."},
            {"operation": "port", "source_id": "phone-109", "destination_id": "tv-109", "port": 8009,
             "label": "TCP port check: Phone 109 -> TV-109:8009",
             "description": "Test the simulated cast control connection."},
            {"operation": "casting", "source_id": "phone-109", "destination_id": "tv-109",
             "label": "Run full casting diagnostic (Phone 109 -> TV-109)",
             "description": "Run all nine simulated casting checks."},
        ],
        "root_cause": (
            "TV-109 is online and discovery succeeds, but the simulated firewall is blocking TCP port 8009, the "
            "port used by the cast control connection. Discovery uses multicast and DNS, so it still works while "
            "the actual cast session fails."
        ),
        "solution": [
            "Check firewall/ACL rules between Guest VLAN 20 and TV VLAN 30.",
            "Allow the ports required for approved casting (this simulator uses TCP 8009; real platforms may need additional ports).",
            "In this simulator, enable 'Allow cast control port (TCP 8009)' in Network Controls.",
            "Retest with the TCP port check and then the full casting check.",
        ],
        "learning": (
            "Different application protocols use different ports. ICMP echo (ping) passing does not prove that a TCP "
            "application port is open. Discovery and the cast control connection are separate steps: the TV can be "
            "found and still fail to connect. This is why technicians test layer by layer and port by port."
        ),
    },
]

SCENARIO_BY_ID: dict[str, dict[str, Any]] = {s["id"]: s for s in SCENARIOS}


# ---------------------------------------------------------------------------
# Lookup and public shapes
# ---------------------------------------------------------------------------


def get_scenario(scenario_id: str) -> dict[str, Any]:
    scenario = SCENARIO_BY_ID.get(scenario_id)
    if scenario is None:
        raise ApiError(404, "SCENARIO_NOT_FOUND", f"Scenario '{scenario_id}' does not exist.")
    return scenario


def list_scenarios(engine: HotelNetwork) -> dict[str, Any]:
    scenarios = []
    for s in SCENARIOS:
        affected = []
        for device_id in s["affected_device_ids"]:
            device = engine.devices.get(device_id)
            affected.append(
                {
                    "id": device_id,
                    "name": device.name if device else device_id,
                    "type": device.type if device else "unknown",
                }
            )
        scenarios.append(
            {
                "id": s["id"],
                "number": s["number"],
                "title": s["title"],
                "category": s["category"],
                "difficulty": s["difficulty"],
                "problem": s["problem"],
                "affected_devices": affected,
                "modes": ["training", "challenge"],
            }
        )
    return {
        "simulated": True,
        "simulation_note": SIMULATION_NOTE,
        "modes": [
            {"id": mode, "label": MODE_LABELS[mode], "description": MODE_DESCRIPTIONS[mode]}
            for mode in ("training", "challenge")
        ],
        "scenarios": scenarios,
    }


def _build_presets(engine: HotelNetwork, scenario: dict[str, Any]) -> list[dict[str, Any]]:
    presets: list[dict[str, Any]] = []
    for index, test in enumerate(scenario["tests"], start=1):
        op = test["operation"]
        source = engine.devices.get(test["source_id"])
        destination = engine.devices.get(test.get("destination_id", "")) if test.get("destination_id") else None
        if op == "casting":
            title = f"Casting diagnostic: {source.name} -> {destination.name}"
        elif op == "dns":
            title = f"DNS lookup: {source.name} -> {test.get('hostname', 'cast.hotelnet.local')}"
        elif op == "port":
            title = f"TCP port check: {source.name} -> {destination.name}:{test.get('port', 8009)}"
        elif op in {"ip_config", "gateway"}:
            title = f"{'IP configuration inspection' if op == 'ip_config' else 'Gateway check'}: {source.name}"
        elif destination is not None:
            title = f"{op.replace('_', ' ').title()}: {source.name} -> {destination.name}"
        else:
            title = f"{op}: {source.name}"
        presets.append(
            {
                "id": f"test-{index}",
                "kind": "casting" if op == "casting" else "diagnostic",
                "operation": op,
                "source_id": test["source_id"],
                "destination_id": test.get("destination_id"),
                "hostname": test.get("hostname"),
                "port": test.get("port"),
                "label": test["label"],
                "description": test.get("description", ""),
                "title": title,
            }
        )
    return presets


def _affected_public(engine: HotelNetwork, scenario: dict[str, Any]) -> list[dict[str, Any]]:
    duplicates = engine._duplicate_map()
    affected = []
    for device_id in scenario["affected_device_ids"]:
        device = engine.devices.get(device_id)
        if device is None:
            continue
        public = engine.public_device(device, duplicates)
        affected.append(
            {
                "id": public["id"],
                "name": public["name"],
                "type": public["type"],
                "type_label": public["type_label"],
                "connection_status": public["connection_status"],
                "status_reason": public["status_reason"],
                "ip_address": public["ip_address"],
                "vlan_id": public["vlan_id"],
                "vlan_name": public["vlan_name"],
            }
        )
    return affected


def build_state(engine: HotelNetwork) -> dict[str, Any] | None:
    active = engine.active_scenario
    if active is None:
        return None
    scenario = SCENARIO_BY_ID[active.scenario_id]
    revealed = active.root_cause_revealed
    training = active.mode == "training"
    return {
        "simulated": True,
        "scenario": {
            "id": scenario["id"],
            "number": scenario["number"],
            "title": scenario["title"],
            "category": scenario["category"],
            "difficulty": scenario["difficulty"],
            "problem": scenario["problem"],
            "affected_devices": _affected_public(engine, scenario),
            "max_tests": len(scenario["tests"]),
        },
        "mode": active.mode,
        "mode_label": MODE_LABELS[active.mode],
        "mode_description": MODE_DESCRIPTIONS[active.mode],
        "started_at": active.started_at.isoformat(),
        "diagnosed": active.diagnosed,
        "root_cause_revealed": revealed,
        "resolved": active.resolved,
        "completed_tests": active.completed_tests,
        "training_steps": scenario["training_steps"] if training else [],
        "test_presets": _build_presets(engine, scenario) if training else [],
        "challenge_note": (
            None
            if training
            else (
                "Technician challenge: hints and test shortcuts are hidden. Use the diagnostic tools below. "
                "Run the full casting diagnostic on the correct phone and TV to unlock the root cause."
            )
        ),
        "root_cause": scenario["root_cause"] if revealed else None,
        "solution": scenario["solution"] if revealed else None,
        "learning": scenario["learning"] if revealed else None,
        "casting_disclaimer": (
            "Simplified simulation for learning. Real casting protocols and discovery behaviour depend on the "
            "TV, phone and casting platform. No real network traffic is sent."
        ),
    }


# ---------------------------------------------------------------------------
# Fault injection
# ---------------------------------------------------------------------------


def apply_fault(engine: HotelNetwork, scenario_id: str) -> None:
    d = engine.devices
    s = engine.settings
    if scenario_id == "tv-disconnected":
        tv = d["tv-103"]
        tv.network_connected = False
        tv.last_failure = "Ethernet cable unplugged"
    elif scenario_id == "wifi-wrong-password":
        phone = d["phone-104"]
        phone.wifi_connected = False
        phone.last_failure = "Incorrect Wi-Fi password"
    elif scenario_id == "incorrect-ip-config":
        d["phone-102"].subnet_mask = "255.255.255.192"
    elif scenario_id == "duplicate-ip":
        phone = d["phone-106"]
        phone.ip_address = "10.10.20.105"
        phone.ip_mode = "static"
        phone.dhcp_lease = None
    elif scenario_id == "dhcp-failure":
        s.dhcp_enabled = False
        phone = d["phone-109"]
        phone.ip_address = None
        phone.dhcp_lease = None
        phone.ip_mode = "dhcp"
        phone.last_failure = "DHCP request timed out"
    elif scenario_id == "dns-failure":
        s.dns_enabled = False
    elif scenario_id == "wrong-gateway":
        d["tv-101"].default_gateway = "10.10.30.254"
    elif scenario_id == "weak-wifi-signal":
        phone = d["phone-103"]
        phone.wifi_connected = True
        phone.signal_strength = -88
        phone.last_failure = None
    elif scenario_id == "ap-unavailable":
        ap = d["ap-2"]
        ap.network_connected = False
        ap.last_failure = "Access point unavailable"
        engine._cascade_ap_clients("ap-2", down=True, reason="Access point unavailable")
    elif scenario_id == "vlan-separation":
        s.inter_vlan_routing = False
    elif scenario_id == "guest-isolation":
        s.guest_isolation = True
    elif scenario_id == "cast-port-blocked":
        s.cast_port_open = False
    else:  # pragma: no cover
        raise ApiError(404, "SCENARIO_NOT_FOUND", f"Scenario '{scenario_id}' does not exist.")


def apply_fix(engine: HotelNetwork, scenario_id: str) -> None:
    d = engine.devices
    s = engine.settings
    if scenario_id == "tv-disconnected":
        tv = d["tv-103"]
        tv.network_connected = True
        tv.last_failure = None
    elif scenario_id == "wifi-wrong-password":
        engine.wifi_connect(
            "phone-104",
            WifiConnectRequest(ssid="HotelNet-Guest", password="sunrise2026"),
        )
    elif scenario_id == "incorrect-ip-config":
        d["phone-102"].subnet_mask = "255.255.255.0"
    elif scenario_id == "duplicate-ip":
        phone = d["phone-106"]
        phone.ip_address = None
        phone.ip_mode = "dhcp"
        phone.dhcp_lease = None
        engine._allocate_lease_for(phone, force=True)
    elif scenario_id == "dhcp-failure":
        s.dhcp_enabled = True
        phone = d["phone-109"]
        phone.last_failure = None
        engine._allocate_lease_for(phone, force=True)
    elif scenario_id == "dns-failure":
        s.dns_enabled = True
    elif scenario_id == "wrong-gateway":
        d["tv-101"].default_gateway = "10.10.30.1"
    elif scenario_id == "weak-wifi-signal":
        phone = d["phone-103"]
        phone.signal_strength = -58
        phone.ap_id = "ap-1"
        phone.wifi_connected = True
        phone.last_failure = None
    elif scenario_id == "ap-unavailable":
        ap = d["ap-2"]
        ap.network_connected = True
        ap.last_failure = None
        engine._cascade_ap_clients("ap-2", down=False, reason="Access point unavailable")
    elif scenario_id == "vlan-separation":
        s.inter_vlan_routing = True
    elif scenario_id == "guest-isolation":
        s.guest_isolation = False
    elif scenario_id == "cast-port-blocked":
        s.cast_port_open = True
    else:  # pragma: no cover
        raise ApiError(404, "SCENARIO_NOT_FOUND", f"Scenario '{scenario_id}' does not exist.")


# ---------------------------------------------------------------------------
# Execution, observation, reveal, fix
# ---------------------------------------------------------------------------


def execute_scenario(engine: HotelNetwork, scenario_id: str, mode: str) -> dict[str, Any]:
    scenario = get_scenario(scenario_id)
    if mode not in MODE_LABELS:
        raise ApiError(422, "VALIDATION_ERROR", "Mode must be 'training' or 'challenge'.",
                       fields={"mode": "Choose training or challenge."})
    engine.reset(clear_history=True)
    apply_fault(engine, scenario_id)
    engine.active_scenario = ActiveScenarioState(
        scenario_id=scenario_id,
        mode=mode,  # type: ignore[arg-type]
        started_at=utcnow(),
    )
    engine.add_history(
        kind="scenario",
        operation="execute",
        title=f"Scenario {scenario['number']} started: {scenario['title']}",
        passed=True,
        summary=f"{MODE_LABELS[mode]} mode. Problem: {scenario['problem']}",
        details={
            "scenario_id": scenario_id,
            "mode": mode,
            "affected_device_ids": scenario["affected_device_ids"],
        },
    )
    return build_state(engine) or {}


def observe_result(engine: HotelNetwork, result: dict[str, Any]) -> None:
    """Update active scenario progress after a diagnostic or casting result."""
    active = engine.active_scenario
    if active is None:
        return
    scenario = SCENARIO_BY_ID.get(active.scenario_id)
    if scenario is None:
        return

    entry = {
        "id": result.get("id"),
        "timestamp": result.get("timestamp"),
        "kind": result.get("kind"),
        "operation": result.get("operation"),
        "title": result.get("title"),
        "status": result.get("status"),
        "passed": result.get("passed"),
        "summary": result.get("why") or result.get("summary") or "",
        "source_id": result.get("source_id"),
        "destination_id": result.get("destination_id"),
    }
    active.completed_tests.append(entry)
    if len(active.completed_tests) > 12:
        active.completed_tests = active.completed_tests[-12:]

    if result.get("kind") != "casting":
        return
    if result.get("phone_id") != scenario["phone_id"] or result.get("tv_id") != scenario["tv_id"]:
        return
    checks = result.get("checks", [])
    failing_ids = [c.get("id") for c in checks if c.get("status") != "PASS"]
    if scenario["failing_check"] in failing_ids:
        active.diagnosed = True
    elif result.get("passed") and (active.diagnosed or active.root_cause_revealed):
        if not active.resolved:
            active.resolved = True
            engine.add_history(
                kind="scenario",
                operation="resolved",
                title=f"Scenario {scenario['number']} resolved: {scenario['title']}",
                passed=True,
                summary="A repeated casting diagnostic now passes, so the fault is no longer present.",
                details={"scenario_id": scenario["id"], "mode": active.mode},
            )


def get_active_state(engine: HotelNetwork) -> dict[str, Any]:
    state = build_state(engine)
    if state is None:
        return {"active": False, "state": None}
    return {"active": True, "state": state}


def reveal_root_cause(engine: HotelNetwork) -> dict[str, Any]:
    active = engine.active_scenario
    if active is None:
        raise ApiError(409, "NO_ACTIVE_SCENARIO", "No scenario is active. Start a scenario first.")
    scenario = SCENARIO_BY_ID[active.scenario_id]
    if not active.diagnosed:
        raise ApiError(
            409,
            "NOT_DIAGNOSED",
            "Not enough evidence yet. Run the full casting diagnostic on the right phone and TV and reproduce the failing check before revealing the root cause.",
            fields={"diagnosed": "The key failing check has not been observed yet."},
        )
    first_time = not active.root_cause_revealed
    active.root_cause_revealed = True
    if first_time:
        engine.add_history(
            kind="scenario",
            operation="reveal",
            title=f"Root cause revealed: Scenario {scenario['number']}",
            passed=True,
            summary=scenario["root_cause"],
            details={"scenario_id": scenario["id"], "mode": active.mode},
        )
    return build_state(engine) or {}


def apply_fix_and_verify(engine: HotelNetwork) -> dict[str, Any]:
    from . import diagnostics  # local import avoids a module cycle

    active = engine.active_scenario
    if active is None:
        raise ApiError(409, "NO_ACTIVE_SCENARIO", "No scenario is active. Start a scenario first.")
    scenario = SCENARIO_BY_ID[active.scenario_id]
    if not active.root_cause_revealed:
        raise ApiError(
            409,
            "REVEAL_REQUIRED",
            "Reveal the root cause and solution before applying the recommended fix.",
            fields={"root_cause_revealed": "Reveal the root cause first."},
        )
    apply_fix(engine, scenario["id"])
    verification = diagnostics.run_casting(engine, scenario["phone_id"], scenario["tv_id"], record=True)
    active.resolved = bool(verification["success"])
    passed = active.resolved
    engine.add_history(
        kind="scenario",
        operation="fix",
        title=(
            f"Scenario {scenario['number']} resolved: {scenario['title']}"
            if passed
            else f"Scenario {scenario['number']} fix did not pass verification"
        ),
        passed=passed,
        summary=(
            "The recommended fix was applied and the full casting diagnostic now passes."
            if passed
            else f"The fix was applied, but verification still fails: {verification['why']}"
        ),
        details={"scenario_id": scenario["id"], "mode": active.mode, "verification_passed": passed},
    )
    return {
        "state": build_state(engine),
        "verification": verification,
        "resolved": passed,
        "message": (
            "Fix applied. Verification passed: the simulated casting check now succeeds."
            if passed
            else "Fix applied, but verification still failed. Check the verification result."
        ),
    }


def exit_scenario(engine: HotelNetwork) -> dict[str, Any]:
    was_active = engine.active_scenario is not None
    engine.reset(clear_history=True)
    if was_active:
        engine.add_history(
            kind="scenario",
            operation="exit",
            title="Scenario exited",
            passed=True,
            summary="The simulated network was restored to the healthy baseline.",
        )
    return {
        "message": "Scenario exited. The simulated network is back to the healthy baseline.",
        "was_active": was_active,
        "summary": engine.compute_summary(),
    }
