# HotelNet Networking Basics

This guide explains 21 basic networking topics in simple English. Each topic has:

- a simple definition,
- a real hotel example from HotelNet,
- why it matters,
- one interview question with a short sample answer,
- one practical example you can try in the simulator.

HotelNet is a simulator. All values and results are software models, not real network traffic or radio measurements.

The same topics appear in the **Learning Center** page of the app.

---

## 1. Fundamentals

### 1. OSI model

**Simple definition.** The OSI model is a seven-layer way to describe how data moves between two devices: Physical, Data Link, Network, Transport, Session, Presentation and Application. Each layer has one job.

**Real hotel example.** A guest phone sends a cast request to a room TV. Wi-Fi radio sends bits (Layer 1). Wi-Fi and Ethernet use MAC addresses (Layer 2). IP and VLANs choose the path (Layer 3). TCP opens port 8009 (Layer 4). The casting app handles the request and reply (Layers 5 to 7).

**Why it matters.** It gives technicians a shared map. You can ask "Is this a Layer 1 link problem or a Layer 3 VLAN problem?" instead of guessing.

**Interview question.** Can you name the seven layers of the OSI model and say what one of them does?

**Sample answer.** Physical, Data Link, Network, Transport, Session, Presentation and Application. For example, the Network layer (Layer 3) handles logical addressing and routing, so IP addresses and VLAN routing live there.

**Practical example in HotelNet.** Run the full casting diagnostic. The TV link check is close to Layers 1 and 2. The phone and TV IP checks are Layer 3. The TCP 8009 check is Layer 4. Casting discovery is an application-level check.

---

### 2. TCP/IP model

**Simple definition.** The TCP/IP model is the practical four-layer model used on the Internet: Application, Transport, Internet and Network Access (sometimes called Link). It groups the OSI layers into four working layers.

**Real hotel example.** A guest phone uses Wi-Fi (Network Access), IPv4 (Internet), TCP port 8009 (Transport) and the cast discovery and control app (Application).

**Why it matters.** Real troubleshooting tools map to this model. An IP address is an Internet-layer idea. A port number is a Transport-layer idea. A TV app failing to discover a phone-to-TV service can still be an Application-layer issue even when ping works.

**Interview question.** How does the TCP/IP model differ from the OSI model?

**Sample answer.** OSI is a seven-layer reference model for teaching and design. TCP/IP is a four-layer model that matches how the Internet protocol suite is actually built: Application, Transport, Internet and Network Access.

**Practical example in HotelNet.** In Scenario 12, the TV answers simulated ping (Internet and Network Access layers look fine), discovery works (Application layer partly works), but the TCP port 8009 control connection fails (Transport layer). This shows why you test more than one layer.

---

## 2. Addressing

### 3. IP addresses

**Simple definition.** An IP address is a logical address given to a device on a network. It tells other devices where to send data. HotelNet uses private IPv4 addresses in the `10.10.x.x` ranges.

**Real hotel example.** TV-101 has `10.10.30.101`. Guest Phone 101 has `10.10.20.101`. The router has `10.10.10.1` on the management network.

**Why it matters.** IP addresses are how devices find each other across a network. Two devices on the same subnet need addresses from the same range. Devices on different subnets need a router, such as a guest phone on VLAN 20 reaching a TV on VLAN 30.

**Interview question.** What is the difference between a private IP address and a public IP address?

**Sample answer.** Private addresses are used inside local networks and are not routed on the public Internet. Examples are `10.0.0.0/8`, `172.16.0.0/12` and `192.168.0.0/16`. Public addresses are globally routable. A router uses NAT to share one public address among many private devices.

**Practical example in HotelNet.** Open Devices and inspect TV-101 and Guest Phone 101. Both have a valid IP address, but they are in different subnets: `10.10.30.0/24` and `10.10.20.0/24`. Run a simulated ping from Phone 101 to TV-101 and read the "VLAN and routing" step.

---

### 4. IPv4

**Simple definition.** IPv4 is the fourth version of the Internet Protocol. An IPv4 address is 32 bits, written as four decimal numbers from 0 to 255, such as `10.10.30.101`. It is usually written with a prefix, such as `/24`.

**Real hotel example.** The TV VLAN is `10.10.30.0/24`. TV-101 uses `.101`, and its gateway is `10.10.30.1`. The simulated WAN uses addresses from `203.0.113.0/24`, which is a documentation range that will not clash with real public hosts.

**Why it matters.** A wrong IPv4 address, a wrong prefix or a bad mask stops communication. Simple checks catch typing mistakes early, before you blame the TV or the Wi-Fi.

**Interview question.** How many addresses are in a `/24` IPv4 subnet, and how many can be assigned to hosts?

**Sample answer.** A `/24` has 256 addresses in total. The first address is the network address and the last is the broadcast address, so 254 addresses can be assigned to hosts.

**Practical example in HotelNet.** On the Devices page, open the Configure panel for a TV and try a broadcast address such as `10.10.30.255`, an address from the wrong VLAN such as `10.10.20.101`, or a malformed address such as `10.10.30.999`. The simulator rejects them with a validation error and an explanation.

---

### 5. MAC addresses

**Simple definition.** A MAC address is a 48-bit hardware address written as six pairs of hexadecimal digits, such as `00:1A:2B:30:00:01`. It identifies a network interface on a local network.

**Real hotel example.** TV-101 has the simulated MAC `00:1A:2B:30:00:01`. HotelNet MAC addresses follow `00:1A:2B:<vlan>:00:<n>`. A switch learns which MAC address is on which port, and ARP maps IP addresses to MAC addresses.

**Why it matters.** Switches forward frames by MAC address. In a real network, MAC addresses are used by DHCP reservations, port security and troubleshooting. A duplicate IP confuses ARP even when the cables are fine.

**Interview question.** What is the difference between a MAC address and an IP address?

**Sample answer.** A MAC address is a fixed hardware address on a network interface and works inside the local network. An IP address is a logical address that can change, for example with DHCP, and is used to reach devices across networks.

**Practical example in HotelNet.** Open Device configuration for TV-101 and Guest Phone 101. Compare their MAC addresses. Then start Scenario 4 (duplicate IP) and notice that both phones are working and connected, but sharing an IP address breaks delivery.

---

### 6. Subnet masks

**Simple definition.** A subnet mask divides an IP address into the network part and the host part. `255.255.255.0` equals `/24`. It tells a device which other addresses are local and which must go through the default gateway.

**Real hotel example.** The Guest VLAN is `10.10.20.0/24` with mask `255.255.255.0`. Phone 102 is `10.10.20.102`. It can reach `10.10.20.1` directly, but it needs the router to reach `10.10.30.101`.

**Why it matters.** A wrong subnet mask breaks communication even when the IP address and cable look fine. With a `/26` mask on `10.10.20.102`, the host thinks its range is `.64` to `.127`, so gateway `.1` falls outside its subnet.

**Interview question.** What does `/24` mean, and what is the mask in decimal?

**Sample answer.** `/24` means the first 24 bits are the network part, which leaves 8 bits for hosts. The decimal mask is `255.255.255.0`. Each subnet has 256 addresses: 254 usable host addresses plus the network and broadcast addresses.

**Practical example in HotelNet.** Start Scenario 3 (incorrect IP configuration). Run the IP configuration inspection on Phone 102. You will see the mask `255.255.255.192` (`/26`) fails the subnet check. Fix the mask to `255.255.255.0` and test again.

---

### 7. Default gateways

**Simple definition.** A default gateway is the router address a host sends traffic to when the destination is outside its own subnet. It must be in the same subnet as the host and must be the real router address for that VLAN.

**Real hotel example.** Devices on VLAN 30 use `10.10.30.1` as their gateway. Devices on VLAN 20 use `10.10.20.1`. Devices on VLAN 10 use `10.10.10.1`. These are all router interfaces in HotelNet.

**Why it matters.** A host can look online but fail to reach other subnets if its gateway is wrong. An address can be valid and still be the wrong gateway. For example, `10.10.30.254` is inside the TV subnet, but no router answers at that address.

**Interview question.** What is a default gateway, and why must it be in the same subnet as the host?

**Sample answer.** A default gateway is the router that forwards traffic to other networks. The host needs to reach the gateway at Layer 2 to send frames to it. If the gateway is outside the host's subnet, the host cannot reach it directly.

**Practical example in HotelNet.** Start Scenario 7 (incorrect default gateway). The TV-101 gateway is `10.10.30.254`. Run the gateway connectivity check from TV-101. It fails and explains that the address is in the subnet but no router answers there. Set it to `10.10.30.1` and retest.

---

## 3. Protocols and services

### 8. DHCP

**Simple definition.** DHCP (Dynamic Host Configuration Protocol) gives a client an IP address, subnet mask, default gateway and DNS server automatically. The usual message flow is Discover, Offer, Request, Acknowledge (DORA).

**Real hotel example.** Phones and TVs use DHCP in HotelNet. The DHCP Service is `10.10.10.5`. Each VLAN has a pool from `.100` to `.199`, for example `10.10.30.100–199` for TVs and `10.10.20.100–199` for phones. The default lease is 24 hours. Because the server is on VLAN 10, the router relays DHCP requests from VLAN 20 and VLAN 30.

**Why it matters.** DHCP avoids typing addresses on every device and prevents most duplicates. A client can be associated with Wi-Fi and still have no working IP connection if DHCP is disabled or unreachable.

**Interview question.** What does DHCP provide to a client, and what happens if the DHCP server is down?

**Sample answer.** DHCP provides an IP address, subnet mask, default gateway and DNS server, and often a lease time. Without DHCP, a device that depends on automatic addressing has no usable IP configuration and cannot communicate on IP. A static IP would still work if it is configured correctly.

**Practical example in HotelNet.** Start Scenario 5 (DHCP failure). Phone 109 joins Wi-Fi but has an empty IP address. The DHCP request returns `DHCP_UNAVAILABLE`. Enable the DHCP service in Network Controls, renew Phone 109's lease, and it receives the first free guest address, `10.10.20.100`.

---

### 9. DNS

**Simple definition.** DNS (Domain Name System) translates human-readable names into IP addresses.

**Real hotel example.** The DNS Service is `10.10.10.6`. It has records such as `router.hotelnet.local → 10.10.10.1`, `ap1.hotelnet.local → 10.10.10.11`, `tv-101.hotelnet.local → 10.10.30.101`, and the cast directory `cast.hotelnet.local → 10.10.30.250`. TV host records are built from current device IP addresses.

**Why it matters.** People and apps use names. When DNS fails, pings to IP addresses still work, but applications that depend on names fail. Real mDNS uses multicast names. HotelNet adds a simple DNS directory record so you can practise DNS troubleshooting.

**Interview question.** A user can ping `10.10.30.101` but cannot open `tv-101.hotelnet.local`. What is the likely problem?

**Sample answer.** IP connectivity works, so the likely problem is name resolution. Check the DNS server address on the client, the DNS service state, and whether the record exists. In HotelNet this is Scenario 6.

**Practical example in HotelNet.** Start Scenario 6 (DNS failure). Phone 107 can reach the TV by IP, but discovery fails. Enable the DNS service in Network Controls, repeat a DNS lookup for `cast.hotelnet.local`, and confirm it returns `10.10.30.250`. Then repeat the casting check.

---

### 10. ARP

**Simple definition.** ARP (Address Resolution Protocol) finds the MAC address that belongs to an IPv4 address on the local network. The device broadcasts "Who has this IP?" and the owner replies with its MAC address.

**Real hotel example.** When TV-101 sends a reply to the router `10.10.30.1`, it uses ARP to find the router's MAC on VLAN 30. When Phone 106 and Phone 105 share `10.10.20.105` in Scenario 4, two devices answer for the same IP, so return traffic is unreliable.

**Why it matters.** ARP joins Layer 3 (IP) to Layer 2 (MAC). A duplicate IP or a wrong VLAN breaks ARP delivery. This is why "the cable is fine but traffic is intermittent" can be an address conflict.

**Interview question.** What does ARP do, and when is it used?

**Sample answer.** ARP maps an IPv4 address to a MAC address on the local subnet. A host uses ARP when it needs to send a frame to another device on the same subnet, such as a destination host or its default gateway.

**Practical example in HotelNet.** Start Scenario 4 (duplicate IP). Phone 106 has the static address `10.10.20.105`, which belongs to Phone 105. Run the IP configuration inspection on Phone 106 and read the duplicate address message. Switch Phone 106 back to DHCP and repeat.

---

### 11. ICMP

**Simple definition.** ICMP (Internet Control Message Protocol) carries control and error messages. The `ping` command uses ICMP Echo Request and Echo Reply. It tests basic IP reachability, not application availability.

**Real hotel example.** A technician pings TV-101 from Phone 101. In HotelNet this is a simulated ping: four echo requests and replies, with a made-up but consistent round-trip time. If the router or VLAN path is down, the simulated ping fails and explains which check failed.

**Why it matters.** Ping is a quick first test, but passing ping does not prove an app works. In Scenario 12, ping to TV-109 succeeds while TCP port 8009 is blocked for casting.

**Interview question.** Ping succeeds, but the application does not work. Give one possible reason.

**Sample answer.** Ping uses ICMP and only tests basic IP reachability. The application may need a TCP or UDP port that a firewall blocks, a service that is stopped, name resolution, or the right VLAN. For example, HotelNet cast control needs TCP 8009.

**Practical example in HotelNet.** On Troubleshooting, run a simulated ping from Phone 101 to TV-101. Read the step list. Then start Scenario 12 and compare the ping result with the TCP port check on 8009.

---

### 12. TCP

**Simple definition.** TCP (Transmission Control Protocol) is a connection-oriented transport protocol. It sets up a connection with a handshake, delivers data reliably and in order, and uses port numbers to reach the right application.

**Real hotel example.** HotelNet uses simulated TCP port 8009 for the cast control connection, like the real Google Cast control port. TVs also accept simulated HTTP/HTTPS ports 80 and 443. The DNS Service accepts 53 and the DHCP Service accepts 67.

**Why it matters.** Different apps use different ports. A TV can be found and still fail to connect if the control port is blocked. Technicians check firewall and ACL rules per port, not only per IP address.

**Interview question.** What is a TCP port, and why does TCP use ports?

**Sample answer.** A port is a number that identifies an application or service on a host. TCP uses ports so one IP address can host many services at the same time. For example, web traffic often uses 443 and cast control in HotelNet uses 8009.

**Practical example in HotelNet.** Start Scenario 12 (cast port blocked). Run the TCP port check from Phone 109 to TV-109 on port 8009. It fails. In Network Controls, enable "Allow cast control port (TCP 8009)", retest the port, then repeat the casting check.

---

### 13. UDP

**Simple definition.** UDP (User Datagram Protocol) is a connectionless transport protocol. It sends datagrams with no handshake and no delivery guarantee. It has less overhead than TCP.

**Real hotel example.** Real DHCP uses UDP ports 67 and 68, DNS mostly uses UDP port 53, and real mDNS uses UDP port 5353. HotelNet simplifies these exchanges in software, but the troubleshooting ideas are the same: a disabled service, a blocked port or a broken path stops the exchange.

**Why it matters.** Some services are time-sensitive and retry on their own, so UDP is a good fit. DNS discovery and multicast discovery use UDP. If someone only tests TCP ports, they may miss a UDP-based service problem.

**Interview question.** What is the main difference between TCP and UDP?

**Sample answer.** TCP is connection-oriented and reliable, with ordered delivery and retransmission. UDP is connectionless, has lower overhead and does not guarantee delivery. Voice, video and many discovery protocols use UDP.

**Practical example in HotelNet.** Compare the ping check (ICMP) with the simulated discovery check. In Scenario 6, the DNS service that supports discovery is disabled, so discovery fails even though the phones and TVs have valid IP addresses.

---

### 14. NAT

**Simple definition.** NAT (Network Address Translation) rewrites private source addresses to a public address when traffic leaves the local network. Return traffic is translated back to the original private host.

**Real hotel example.** In HotelNet, the Router has the WAN address `203.0.113.10`. Guest phones use private addresses such as `10.10.20.101`. When Phone 101 pings the simulated Internet host `203.0.113.1`, the router translates the source address to its WAN address.

**Why it matters.** Hotels usually have one public Internet connection shared by many guests and devices. NAT lets many private hosts share it and hides internal addresses. NAT is also why a device on the Internet cannot start a connection to a private hotel device unless a rule is added.

**Interview question.** What does NAT do, and why do home and hotel networks use it?

**Sample answer.** NAT translates private IP addresses to a public address for outbound traffic and translates replies back. It lets many devices share one public IPv4 address and hides internal addresses from the outside.

**Practical example in HotelNet.** Run a simulated ping from Phone 101 to `203.0.113.1`, then from TV-101 to `203.0.113.1`. Read the WAN link step. Then turn off the simulated Internet link in Network Controls and see that hotel-internal traffic still works while the simulated Internet ping fails.

---

### 15. mDNS

**Simple definition.** mDNS (Multicast DNS) lets devices on the same local network discover services by name without a central DNS server. It uses multicast, usually UDP port 5353, and `.local` names. A device usually also announces the services it offers, for example a TV advertising a cast service.

**Real hotel example.** In real networks, a phone discovers a cast TV by sending an mDNS query on its VLAN. Multicast stays inside one broadcast domain, so a phone on Guest VLAN 20 cannot see the TV on TV VLAN 30 unless the network has an mDNS reflector or proxy. HotelNet models this with two switches ("Simulated mDNS discovery" and "Allow cross-VLAN cast discovery") and adds a DNS directory record, `cast.hotelnet.local → 10.10.30.250`, so you can also practise a DNS lookup.

**Why it matters.** Casting discovery fails for reasons that look like "the TV is online but cannot be found". VLAN boundaries, guest isolation, a disabled reflector or a disabled discovery service are common causes. Real behavior depends on the TV and casting platform.

**Interview question.** Why can a phone fail to discover a TV even when it can ping the TV's IP address?

**Sample answer.** Discovery can be blocked even when IP reachability works. mDNS is multicast and does not cross VLANs without a reflector. Guest isolation, a disabled discovery service or a firewall can also block it. A ping only proves the IP path, not that discovery is allowed.

**Practical example in HotelNet.** Start Scenario 10 (VLAN separation). Inter-VLAN routing is off, so casting fails at "Compatible network segments (VLANs)". Enable inter-VLAN routing in Network Controls and repeat. Then start Scenario 11 and see guest isolation block the same cast.

---

## 4. Devices and design

### 16. Router

**Simple definition.** A router is a Layer 3 device that forwards packets between IP networks. It uses a routing table to choose a path. In a small hotel it usually acts as the default gateway for every VLAN, the inter-VLAN router and the NAT device for the Internet link.

**Real hotel example.** In HotelNet the Router has interfaces for VLAN 10 (`10.10.10.1`), VLAN 20 (`10.10.20.1`) and VLAN 30 (`10.10.30.1`), plus a simulated WAN interface at `203.0.113.10`. It forwards traffic between VLANs when inter-VLAN routing is enabled and relays DHCP requests from VLAN 20 and VLAN 30 to the DHCP server on VLAN 10.

**Why it matters.** Without a router, VLANs are isolated islands. If the router is down or inter-VLAN routing is off, guest phones cannot reach TVs on another VLAN. If the gateway is wrong on one host, only that host loses outside connectivity.

**Interview question.** What does a router do that a switch cannot do?

**Sample answer.** A router forwards traffic between different IP networks and chooses paths using IP addresses. A Layer 2 switch forwards frames inside one VLAN or broadcast domain using MAC addresses, but it does not route between different IP subnets by itself.

**Practical example in HotelNet.** Open Topology and click the Router node. Then run a simulated ping from Phone 101 to TV-101 and read the "VLAN and routing" step. Turn inter-VLAN routing off in Network Controls and repeat. It now fails with `INTER_VLAN_BLOCKED`.

---

### 17. Switch

**Simple definition.** A switch is a Layer 2 device that forwards Ethernet frames by MAC address. It learns which MAC addresses are on which ports. A switch can carry several VLANs on trunk links and access ports.

**Real hotel example.** HotelNet has a Core Switch (`10.10.10.2`) and an Access Switch (`10.10.10.3`). The Core Switch connects the router, access points, servers and Access Switch. The Access Switch connects the ten smart TVs on VLAN 30. If the Access Switch goes offline, the wired TVs lose their network even though the phones and APs stay online.

**Why it matters.** A switch failure or bad uplink can take out one group of devices. If all wired TVs fail at once while phones still work, look at the Access Switch and its uplink first.

**Interview question.** How does a switch decide where to send an Ethernet frame?

**Sample answer.** The switch learns the source MAC address on each incoming port and builds a MAC address table. When a frame arrives, the switch looks up the destination MAC address and sends the frame only out of the matching port. If the address is unknown, it floods the frame inside the same VLAN.

**Practical example in HotelNet.** Open the Topology page and compare the Core Switch and Access Switch connections. On the Devices page, set the Access Switch to disconnected, then run a simulated ping from Phone 101 to TV-101 and read the "Switching path" failure.

---

### 18. Wireless access point

**Simple definition.** A wireless access point (AP) connects wireless clients to the wired network. It broadcasts SSIDs, authenticates clients, and bridges Wi-Fi frames to Ethernet. It can be managed through a management IP address.

**Real hotel example.** HotelNet has two dual-band APs: AP1 - Lobby (`10.10.10.11`) and AP2 - East Wing (`10.10.10.12`). Both broadcast `HotelNet-Guest` (VLAN 20) and `HotelNet-Staff` (VLAN 10). Phones 101 to 105 normally use AP1 - Lobby; phones 106 to 110 normally use AP2 - East Wing. The simulated channel plan uses 2.4 GHz channel 6 and 5 GHz channel 36. Casting needs at least `-75 dBm` simulated signal.

**Why it matters.** An AP is a shared radio bridge and a single point of failure for its clients. Weak signal, wrong passwords and AP outages cause problems that look the same to a guest. Grouping the affected rooms tells you a lot. In Scenario 9, five phones on AP2 - East Wing lose Wi-Fi while the wired TVs stay online.

**Interview question.** A group of guests in one wing cannot connect to Wi-Fi, but wired devices work. What do you check first?

**Sample answer.** Check the access point serving that wing. Look at its power, its uplink to the switch, PoE and port status, and whether the AP is broadcasting the SSID. Wired devices do not use the AP, so they can stay online during an AP outage.

**Practical example in HotelNet.** Open Wi-Fi and compare AP1 - Lobby and AP2 - East Wing clients, bands and simulated dBm values. Then start Scenario 8 (weak Wi-Fi signal, `-88 dBm`) and Scenario 9 (AP unavailable). Compare the first failing check and the affected devices.

---

### 19. VLAN

**Simple definition.** A VLAN (Virtual Local Area Network) divides one physical network into separate logical Layer 2 broadcast domains. Devices in different VLANs cannot communicate directly at Layer 2. They need a router or a Layer 3 switch.

**Real hotel example.** HotelNet has VLAN 10 (Management, `10.10.10.0/24`), VLAN 20 (Guest, `10.10.20.0/24`) and VLAN 30 (TV, `10.10.30.0/24`). Phones join VLAN 20 through `HotelNet-Guest`. TVs sit on VLAN 30. Network equipment sits on VLAN 10.

**Why it matters.** VLANs separate traffic for security and organisation. Guest devices should not reach management equipment. Each VLAN also has its own DHCP pool, which makes lease troubleshooting easier. A VLAN boundary can also block discovery, as in Scenario 10.

**Interview question.** What is a VLAN, and why would a hotel use more than one?

**Sample answer.** A VLAN is a logical grouping of devices that share a broadcast domain. A hotel uses VLANs to separate guest traffic, room TVs and management equipment. That improves security, limits broadcast traffic and lets each group have its own IP subnet and DHCP pool.

**Practical example in HotelNet.** On the Wi-Fi page, join Phone 101 to `HotelNet-Guest`: it receives a VLAN 20 address from `10.10.20.100–199`. Then join it to `HotelNet-Staff` with the staff password: it moves to VLAN 10 and the management pool. Reconnect it to `HotelNet-Guest` when you finish.

---

### 20. Inter-VLAN routing

**Simple definition.** Inter-VLAN routing lets a Layer 3 device forward IP traffic between different VLANs. It needs an interface and IP address in each VLAN, and a policy that allows the traffic. A Layer 3 switch or a router on a trunk can do this.

**Real hotel example.** Phone 101 on Guest VLAN 20 needs to reach TV-101 on TV VLAN 30. The Router has interfaces in both VLANs and forwards the traffic when inter-VLAN routing is enabled. If it is disabled, the VLAN compatibility check fails and later casting checks are blocked. The same setting also lets the DHCP relay work for VLAN 20 and VLAN 30.

**Why it matters.** Casting between a guest phone and a room TV is cross-VLAN traffic. It works only when routing is enabled, the router is up, isolation allows it and the approved discovery and cast rules exist. Simply "turning routing off" isolates VLANs, but it also breaks guest casting.

**Interview question.** How can devices in different VLANs communicate, and what do you need to check if they cannot?

**Sample answer.** They need a Layer 3 device with an interface in each VLAN and routing enabled between them. If they still cannot communicate, check the host IP, subnet mask and gateway, the router interfaces, inter-VLAN routing, firewall or ACL rules, and whether guest isolation blocks the traffic.

**Practical example in HotelNet.** Start Scenario 10. Run the VLAN compatibility check from Phone 101 to TV-101. It fails because inter-VLAN routing is disabled. Enable it in Network Controls and repeat the check and the casting test.

---

## 5. Troubleshooting

### 21. Network troubleshooting

**Simple definition.** Network troubleshooting is a step-by-step method to find the cause of a problem from evidence. A technician starts at the lowest layers, tests one thing at a time, changes one setting at a time, and confirms the result.

**Real hotel example.** A guest says "casting does not work". HotelNet follows a fixed order: Wi-Fi link, TV power, TV link, phone IP, TV IP, VLAN path, guest isolation, discovery and cast port. The first failure is the main clue. Later checks are reported as blocked, not failed, because the test could not reach them.

**Why it matters.** Guessing wastes time and can break working things. A repeatable checklist helps you separate a guest phone issue from a hotel policy issue. It also gives you clear evidence for the hotel IT team and a clear note for the log.

**Interview question.** A guest cannot cast to the room TV. How do you troubleshoot it step by step?

**Sample answer.** First check the phone Wi-Fi and power, then check the TV is powered and connected. Then check both IP configurations, the VLAN path, guest isolation, discovery and the cast port. Use ping, DNS and port checks where useful. Fix the first failing step and test again. If many rooms are affected, look for a shared cause such as an AP, switch or router.

**Practical example in HotelNet.** Pick any scenario in Challenge mode. Use the Troubleshooting tool to gather evidence before you press Reveal. Notice that Reveal stays locked until you reproduce the expected failing casting check. Press Fix and verify to confirm the repair.

---

## Quick reference

| VLAN | Name | Subnet | Gateway | DHCP pool |
| --- | --- | --- | --- | --- |
| 10 | Management | `10.10.10.0/24` | `10.10.10.1` | `10.10.10.100–199` |
| 20 | Guest | `10.10.20.0/24` | `10.10.20.1` | `10.10.20.100–199` |
| 30 | TV | `10.10.30.0/24` | `10.10.30.1` | `10.10.30.100–199` |

| Service | Address or value |
| --- | --- |
| DHCP Service | `10.10.10.5` |
| DNS Service | `10.10.10.6` |
| Cast directory | `cast.hotelnet.local → 10.10.30.250` |
| Simulated cast port | TCP `8009` |
| Guest SSID / password | `HotelNet-Guest` / `sunrise2026` |
| Staff SSID / password | `HotelNet-Staff` / `staff-2026` |
| Weak signal threshold | `-75 dBm` (simulated) |
| Simulated WAN | `203.0.113.0/24`; router `203.0.113.10`, Internet host `203.0.113.1`, public DNS `203.0.113.53` |

See also: [Hotel network architecture](HOTEL_NETWORK_ARCHITECTURE.md), [Troubleshooting guide](TROUBLESHOOTING_GUIDE.md), [Interview preparation](INTERVIEW_PREPARATION.md).
