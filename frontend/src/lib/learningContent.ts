// Beginner-friendly learning content for the HotelNet Learning Center.
// Every topic has: simple definition, real hotel example, why it matters,
// one interview question (with a sample answer), and one practical example.

export interface LearningTopic {
  id: string;
  title: string;
  category: string;
  definition: string;
  hotel_example: string;
  why_it_matters: string;
  interview_question: string;
  interview_answer: string;
  practical_example: string;
}

export const LEARNING_CATEGORIES = [
  "All",
  "Fundamentals",
  "Addressing",
  "Protocols & services",
  "Devices & design",
  "Troubleshooting",
] as const;

export type LearningCategory = (typeof LEARNING_CATEGORIES)[number];

export const LEARNING_TOPICS: LearningTopic[] = [
  {
    id: "osi-model",
    title: "OSI model",
    category: "Fundamentals",
    definition:
      "The OSI model is a seven-layer way to describe how data moves between two devices. Each layer has one job: Physical, Data Link, Network, Transport, Session, Presentation and Application.",
    hotel_example:
      "A guest phone sends a casting request to a room TV. Wi-Fi radio sends bits (Layer 1), Wi-Fi and Ethernet use MAC addresses (Layer 2), IP and VLANs choose the path (Layer 3), TCP opens port 8009 (Layer 4), and the casting app handles the request and reply (Layers 5 to 7).",
    why_it_matters:
      "It gives technicians a shared map. You can ask \"is this a Layer 1 link problem or a Layer 3 VLAN problem?\" instead of guessing.",
    interview_question: "Can you name the seven layers of the OSI model and say what one of them does?",
    interview_answer:
      "Physical handles cables, radio and bits. Data Link handles frames, MAC addresses and switches. Network handles packets, IP addresses and routers. Transport handles TCP and UDP, ports and end-to-end delivery. Session starts and stops conversations. Presentation handles format, encryption and compression. Application is the interface the app uses. I usually troubleshoot from the bottom up: link, IP, ports, then application.",
    practical_example:
      "Run the full casting diagnostic. The TV link check is close to Layers 1 and 2. The phone and TV IP checks are Layer 3. The TCP 8009 check is Layer 4. Casting discovery is an application-level check.",
  },
  {
    id: "tcp-ip-model",
    title: "TCP/IP model",
    category: "Fundamentals",
    definition:
      "The TCP/IP model is the four-layer model real networks use: Application, Transport, Internet and Network Access. Some books split Network Access into Data Link and Physical to make five layers.",
    hotel_example:
      "A smart TV uses TCP/IP. IP addresses identify each device on the hotel network. TCP carries the cast control session on port 8009. The casting protocol itself is the application layer.",
    why_it_matters:
      "Most real networks are built on TCP/IP, not the OSI model. It helps you match a symptom to the layer that is failing.",
    interview_question: "How does the TCP/IP model differ from the OSI model?",
    interview_answer:
      "OSI is a seven-layer reference model used for teaching and design. TCP/IP is the practical four-layer model used on real networks. TCP/IP folds the OSI session, presentation and application layers into one Application layer, and its Network Access layer covers the OSI Physical and Data Link layers.",
    practical_example:
      "In HotelNet, IP configuration is an Internet-layer check. DNS lookup and casting discovery are Application-layer checks. The TCP 8009 test is a Transport-layer check.",
  },
  {
    id: "ip-addresses",
    title: "IP addresses",
    category: "Addressing",
    definition:
      "An IP address is a number that identifies a device on a network so other devices can send data to it. An IPv4 address looks like 10.10.20.101.",
    hotel_example:
      "Guest Phone 101 gets 10.10.20.101 and TV-101 has 10.10.30.101. These addresses show which VLAN each device belongs to and where replies must go.",
    why_it_matters:
      "Every network conversation needs a source and a destination address. A missing, duplicate or wrong address stops connectivity before any app can work.",
    interview_question: "What is the difference between an IP address and a MAC address?",
    interview_answer:
      "An IP address is a logical Layer 3 address. It depends on the network, can change (for example with DHCP), and routers use it to move packets between networks. A MAC address is a physical Layer 2 address tied to the network card. Switches use it to deliver frames inside one local network.",
    practical_example:
      "Open Devices, select a guest phone and change its IP address to an address in the wrong subnet. Run a casting test and watch the phone IP check fail.",
  },
  {
    id: "ipv4",
    title: "IPv4",
    category: "Addressing",
    definition:
      "IPv4 is the 32-bit addressing system used by most networks. An address has four numbers from 0 to 255, separated by dots, such as 10.10.30.101.",
    hotel_example:
      "HotelNet uses private IPv4 subnets: 10.10.10.0/24 for management, 10.10.20.0/24 for guests and 10.10.30.0/24 for TVs. The public test range 203.0.113.0/24 represents the Internet.",
    why_it_matters:
      "You must recognise valid addresses, private ranges and special addresses. A typo such as 10.10.30.300 is invalid. In a /24, the .0 address is the network address and the .255 address is the broadcast address, so neither can be assigned to a device.",
    interview_question: "Which IPv4 ranges are private, and why do hotels use them?",
    interview_answer:
      "The private ranges are 10.0.0.0/8, 172.16.0.0/12 and 192.168.0.0/16. Anyone can use them without owning public addresses, and they are not routed on the Internet. Hotels use private addresses for rooms, TVs and guest devices, then NAT translates Internet traffic to a public address.",
    practical_example:
      "Try to set Phone 101's IP to 10.10.40.50 in HotelNet. The validator rejects it because the address is not in the guest subnet 10.10.20.0/24. Try 10.10.30.0 on TV-101 and it is rejected because .0 is the network address.",
  },
  {
    id: "mac-addresses",
    title: "MAC addresses",
    category: "Addressing",
    definition:
      "A MAC address is a 48-bit hardware address written as six pairs of hexadecimal digits, such as 00:1A:2B:20:00:01. It identifies a network interface on a local network.",
    hotel_example:
      "Every simulated phone, TV, access point and switch has a MAC address. The Access Switch learns which MAC address is on which port so it can deliver frames to the right TV.",
    why_it_matters:
      "Switches forward frames by MAC address, and DHCP leases are tied to MAC addresses. ARP connects an IP address to a MAC address. Without MAC addresses, Ethernet and Wi-Fi cannot deliver frames.",
    interview_question: "Why does a switch need MAC addresses if devices already have IP addresses?",
    interview_answer:
      "A switch works at Layer 2 and forwards Ethernet frames inside the local network. The frame header carries source and destination MAC addresses, not IP addresses. The switch learns which MAC address appears on which port and sends the frame only to that port. Routers handle IP addresses at Layer 3.",
    practical_example:
      "Open Devices and select TV-101. Change its IP address and notice that its MAC address stays the same. The lease table on Network Controls shows the MAC address for each DHCP lease.",
  },
  {
    id: "subnet-masks",
    title: "Subnet masks",
    category: "Addressing",
    definition:
      "A subnet mask separates the network part of an IP address from the host part. /24 (255.255.255.0) means the first three numbers identify the network and the last number identifies the host.",
    hotel_example:
      "Guest phones use 10.10.20.0/24. Phone 101 has 10.10.20.101 with mask 255.255.255.0, so it sees 10.10.20.1 as local and can reach its gateway directly. If the mask is 255.255.255.192 (/26), its subnet becomes 10.10.20.64 to 10.10.20.127 and the gateway 10.10.20.1 looks like a remote address.",
    why_it_matters:
      "A wrong mask makes a device look for the gateway in the wrong place. The device cannot ARP for its default gateway and cannot reach DNS, other VLANs or the Internet.",
    interview_question: "What does /24 mean, and how many usable hosts does it provide?",
    interview_answer:
      "/24 is the prefix length. It means 24 bits of the 32-bit IPv4 address are the network part, which equals the mask 255.255.255.0. It leaves 8 bits for hosts: 2 to the power of 8 is 256 addresses. Two are reserved for the network and broadcast addresses, so 254 addresses can be assigned to devices.",
    practical_example:
      "Scenario 3 sets Phone 101's mask to 255.255.255.192. Run the casting test: the phone IP check fails because the gateway is no longer in the phone's subnet. Change the mask back to 255.255.255.0, run the test again, and it passes.",
  },
  {
    id: "default-gateways",
    title: "Default gateways",
    category: "Addressing",
    definition:
      "The default gateway is the router address on the local subnet. A device sends traffic to the gateway when the destination is not on its own local network.",
    hotel_example:
      "Every guest phone has gateway 10.10.20.1, every TV has gateway 10.10.30.1, and management devices use 10.10.10.1. These are three simulated interfaces on the same router, one for each VLAN.",
    why_it_matters:
      "If the gateway is wrong or unreachable, a device can talk to devices in its own VLAN but not to other VLANs, DNS or the Internet. Casting from VLAN 20 to VLAN 30 needs routing through the gateway.",
    interview_question:
      "A PC can ping other PCs in its own subnet but not hosts on another subnet. What do you check first?",
    interview_answer:
      "I check the PC's IP address, subnet mask and default gateway. If the mask is wrong, the PC may treat local hosts as remote. If the gateway is missing, wrong or unreachable, it cannot send traffic off its subnet. Then I check the router interface and VLAN configuration.",
    practical_example:
      "Give Phone 101 the gateway 10.10.20.254 instead of 10.10.20.1. The gateway check fails. Casting fails at the VLAN compatibility step because the phone cannot route to VLAN 30.",
  },
  {
    id: "dhcp",
    title: "DHCP",
    category: "Protocols & services",
    definition:
      "DHCP (Dynamic Host Configuration Protocol) gives devices an IP address, subnet mask, gateway and DNS server automatically. It uses UDP ports 67 on the server and 68 on the client.",
    hotel_example:
      "When a guest joins HotelNet-Guest, the simulated DHCP server offers an address from 10.10.20.100 to 10.10.20.199 for 24 hours. TVs get addresses from 10.10.30.100 to 10.10.30.199.",
    why_it_matters:
      "Most hotel guests do not configure IP settings by hand. If DHCP stops, new devices join Wi-Fi but get no valid address and cannot cast. The lease table also helps a technician find which device holds an address.",
    interview_question: "What are the steps of DHCP, and what information does a lease contain?",
    interview_answer:
      "The usual flow is DORA: Discover, Offer, Request, Acknowledge. The lease contains the IP address, subnet mask, gateway, DNS server, lease time and the client's MAC address. The server keeps this record so it does not hand the same address to another device.",
    practical_example:
      "Turn DHCP off in Network Controls, then disconnect and reconnect a guest phone on the Wi-Fi page. The phone has no IP address, and a casting test fails at the phone IP check. Turn DHCP back on and reconnect the phone.",
  },
  {
    id: "dns",
    title: "DNS",
    category: "Protocols & services",
    definition:
      "DNS (Domain Name System) translates human-readable names into IP addresses. For example, cast.hotelnet.local resolves to 10.10.30.250 in HotelNet.",
    hotel_example:
      "A guest phone asks the hotel DNS service for cast.hotelnet.local to find the simulated cast directory. TV names such as tv-101.hotelnet.local also resolve to the TV's address.",
    why_it_matters:
      "People and apps use names, but networks route by IP address. If DNS fails, the app cannot find the server even when the network path works.",
    interview_question: "A user can ping 10.10.30.101 but cannot open a service by name. What is the likely problem?",
    interview_answer:
      "Name resolution. Network connectivity to the IP address works, so the likely fault is DNS: the device's DNS server setting, the DNS service itself, or the record. I would check the device's DNS setting, test a lookup, and check the DNS server.",
    practical_example:
      "Disable DNS in Network Controls and run casting between Phone 101 and TV-101. The discovery check fails at the DNS directory lookup. Enable DNS again and rerun.",
  },
  {
    id: "arp",
    title: "ARP",
    category: "Protocols & services",
    definition:
      "ARP (Address Resolution Protocol) finds the MAC address that belongs to an IPv4 address on the same local network. A device broadcasts a request (\"who has 10.10.20.1?\") and caches the reply.",
    hotel_example:
      "Phone 101 wants to send data to its gateway 10.10.20.1. It uses ARP to learn the router interface's MAC address, then sends the frame to that MAC address.",
    why_it_matters:
      "Even with correct IP addresses, no frame can be sent on Ethernet or Wi-Fi without a destination MAC address. ARP connects Layer 3 IP delivery to Layer 2 delivery.",
    interview_question: "What is ARP, and why does it not cross a router?",
    interview_answer:
      "ARP maps an IPv4 address to a MAC address on the local link. A host only ARPs for addresses it believes are on its own subnet, or for its default gateway. A router ends the broadcast and does its own ARP on the next link, so ARP messages stay inside one broadcast domain or VLAN.",
    practical_example:
      "In HotelNet the gateway check uses a simulated ARP step to resolve the gateway's MAC address. When the phone has the wrong mask, its gateway looks remote and the check fails.",
  },
  {
    id: "icmp",
    title: "ICMP",
    category: "Protocols & services",
    definition:
      "ICMP (Internet Control Message Protocol) carries control and error messages. Ping uses ICMP Echo Request and Echo Reply to test whether a host is reachable.",
    hotel_example:
      "A technician can simulate ping from Phone 101 to TV-101. A PASS shows the simulated path works and gives a simulated round-trip time. A FAIL explains where the path broke.",
    why_it_matters:
      "Ping is a quick first reachability test. It tests Layer 3 only. It does not prove that discovery or the casting port works.",
    interview_question: "A ping to a TV succeeds, but casting still fails. How is that possible?",
    interview_answer:
      "Ping only tests whether the host answers ICMP echo. Casting also needs device discovery, allowed cross-VLAN rules, a TV discovery service and a listening control port such as TCP 8009. Any of those can fail or be blocked while ping still works.",
    practical_example:
      "With the healthy baseline, ping from Phone 101 to TV-101 passes. Then disable the cast control port in Network Controls. Ping still passes, but the casting communication step fails.",
  },
  {
    id: "tcp",
    title: "TCP",
    category: "Protocols & services",
    definition:
      "TCP (Transmission Control Protocol) is a connection-oriented transport protocol. It opens a session with a three-way handshake (SYN, SYN-ACK, ACK), delivers data in order and resends lost segments.",
    hotel_example:
      "Smart-TV cast control uses simulated TCP port 8009. The phone and TV must complete a simulated handshake before the app can send play, pause or stop commands.",
    why_it_matters:
      "Many apps need reliable delivery and a known port. A firewall rule or disabled service that blocks the port stops the app even when IP and DNS work.",
    interview_question: "Why do services such as web, SSH and cast control use TCP, and what is a port?",
    interview_answer:
      "They need reliable, ordered delivery and a session. A port number identifies which service on a host should receive the data. TCP uses the destination port, such as 8009 for cast control, with the IP address to reach the right process. Sequence numbers and acknowledgements allow retransmission.",
    practical_example:
      "Use Troubleshooting and run TCP port connectivity from Phone 101 to TV-101 on port 8009. It passes. Change the port to 8080: it fails because the simulated TV only listens on 8009. You can also disable the cast control port in Network Controls.",
  },
  {
    id: "udp",
    title: "UDP",
    category: "Protocols & services",
    definition:
      "UDP (User Datagram Protocol) is a connectionless transport protocol. It sends datagrams without a handshake, delivery guarantee or ordering, so it has low overhead.",
    hotel_example:
      "DNS queries and DHCP use UDP. DNS uses port 53, DHCP uses ports 67 and 68, and real mDNS uses UDP port 5353.",
    why_it_matters:
      "Some services prefer speed and low overhead over reliability, and the application handles retries. Knowing which protocol and port a service uses helps you write correct rules and read diagnostics.",
    interview_question: "What is the difference between TCP and UDP, and give one example of each?",
    interview_answer:
      "TCP is connection-oriented and reliable: handshake, acknowledgements, ordering and retransmission. HTTP/HTTPS and cast control on TCP 8009 use TCP. UDP is connectionless with no delivery guarantee, so it is faster and simpler. DNS, DHCP and real mDNS use UDP.",
    practical_example:
      "In HotelNet the DNS lookup simulates a UDP query to port 53 on the DNS server. The TCP port test checks simulated TCP ports. Real mDNS multicast is simplified in this simulator.",
  },
  {
    id: "router",
    title: "Router",
    category: "Devices & design",
    definition:
      "A router is a Layer 3 device that forwards packets between different IP networks. It chooses the path using its routing table and connects the hotel's VLANs and the simulated Internet.",
    hotel_example:
      "HotelNet has one router with interfaces for VLAN 10 (10.10.10.1), VLAN 20 (10.10.20.1) and VLAN 30 (10.10.30.1), plus a simulated WAN address in 203.0.113.0/24. It routes guest and TV traffic when inter-VLAN routing is enabled.",
    why_it_matters:
      "VLANs keep traffic separate. Without a router or Layer 3 switch to forward between VLANs, phones and TVs cannot talk, and no device can reach the Internet.",
    interview_question: "What does a router do that a switch does not?",
    interview_answer:
      "A switch forwards frames inside one Layer 2 network using MAC addresses. A router forwards packets between different IP networks using IP addresses and a routing table. A router also stops broadcasts and can apply ACLs or NAT between networks.",
    practical_example:
      "In Network Controls, turn off inter-VLAN routing. Phone 101 and TV-101 are in different VLANs, so casting fails at the VLAN compatibility check. Turn routing back on and rerun the test.",
  },
  {
    id: "switch",
    title: "Switch",
    category: "Devices & design",
    definition:
      "A switch is a Layer 2 device that connects devices in the same local network. It learns MAC addresses and forwards Ethernet frames only to the port where the destination lives.",
    hotel_example:
      "The core switch connects the router, DHCP and DNS servers, the access switch and the access points. The access switch connects the room smart TVs, and each TV port is in VLAN 30.",
    why_it_matters:
      "Switches build the wired backbone. A disabled switch or port disconnects every device behind it, even if the device itself is powered on.",
    interview_question: "A TV connected to the switch still shows offline in diagnostics. What do you check?",
    interview_answer:
      "I check the physical link first: the TV network adapter and the switch port. If the access switch is off, every TV behind it goes offline. If one port is down, only that TV is affected. Then I check the VLAN assignment and the IP configuration.",
    practical_example:
      "Turn off the Access Switch in Devices. TV-101 shows Offline. Casting fails at the TV connected-to-network check. Turn the switch back on: the TVs reconnect.",
  },
  {
    id: "wireless-access-point",
    title: "Wireless access point",
    category: "Devices & design",
    definition:
      "A wireless access point (AP) connects Wi-Fi devices to the wired network. It broadcasts SSIDs on the 2.4 GHz and/or 5 GHz bands and bridges wireless clients into a VLAN.",
    hotel_example:
      "AP1 - Lobby and AP2 - East Wing broadcast HotelNet-Guest on VLAN 20 and HotelNet-Staff on VLAN 10. Phones 101 to 105 use AP1 - Lobby, and phones 106 to 110 use AP2 - East Wing.",
    why_it_matters:
      "Wi-Fi problems are the most common guest complaints. Weak signal, a wrong password or an offline AP all look like \"Wi-Fi not working\" to a guest, but they need different fixes.",
    interview_question: "What is the difference between a wireless router, an access point and a Wi-Fi band?",
    interview_answer:
      "A wireless router usually combines router, switch, access point and sometimes modem functions. An access point only bridges Wi-Fi clients to the wired network. Wi-Fi bands are frequency ranges: 2.4 GHz travels farther but is slower and more crowded, while 5 GHz is faster with shorter range.",
    practical_example:
      "On the Wi-Fi page, connect Phone 103 on the 5 GHz band to see a different simulated signal. Or turn AP1 - Lobby off in Devices: its phones disconnect and casting from Phone 101 fails at the phone Wi-Fi check.",
  },
  {
    id: "vlan",
    title: "VLAN",
    category: "Devices & design",
    definition:
      "A VLAN (Virtual Local Area Network) is a logical group of devices that acts like its own separate switch, even when devices share the same physical switches. Each VLAN is a separate broadcast domain.",
    hotel_example:
      "Management devices are in VLAN 10 (10.10.10.0/24), guest phones in VLAN 20 (10.10.20.0/24), and smart TVs in VLAN 30 (10.10.30.0/24). The guest SSID maps to VLAN 20, and the TV switch ports are in VLAN 30.",
    why_it_matters:
      "VLANs separate traffic for security and organisation. A guest phone should not reach management devices. But casting needs a controlled path from VLAN 20 to VLAN 30.",
    interview_question:
      "Why would a hotel put guest phones and room TVs in different VLANs, and what is needed for casting to work?",
    interview_answer:
      "Separation protects TVs and management from guest devices and limits broadcast traffic. A guest phone and a TV in different VLANs are in different subnets, so they need Layer 3 routing between the VLANs. Casting also needs discovery allowed across VLANs, for example with an mDNS reflector or proxy, and the control port allowed by policy.",
    practical_example:
      "Run a VLAN compatibility test between Phone 101 (VLAN 20) and TV-101 (VLAN 30). With inter-VLAN routing on and guest isolation off, it passes. Turn off inter-VLAN routing or enable guest isolation and it fails.",
  },
  {
    id: "inter-vlan-routing",
    title: "Inter-VLAN routing",
    category: "Devices & design",
    definition:
      "Inter-VLAN routing lets devices in different VLANs talk to each other through a router or Layer 3 switch. The router has an interface and IP address in each VLAN and forwards packets between them.",
    hotel_example:
      "Phone 101 (VLAN 20) sends a cast request to TV-101 (VLAN 30). The phone sends the packet to its gateway 10.10.20.1. The router forwards it out of its VLAN 30 interface to 10.10.30.101. The reply travels back through TV-101's gateway 10.10.30.1.",
    why_it_matters:
      "Without inter-VLAN routing, VLAN 20 and VLAN 30 are fully isolated. With routing enabled, the hotel can allow the right cross-VLAN traffic while guest isolation and rules still block the rest.",
    interview_question: "How does a packet travel from VLAN 20 to VLAN 30?",
    interview_answer:
      "The source compares the destination IP with its own subnet mask and sees the destination is remote. It ARPs for its default gateway and sends the frame to the router. The router removes the Layer 2 header, finds the destination in VLAN 30, ARPs for the destination on that interface and sends a new frame. Layer 3 routing happens at the router, or at a Layer 3 switch if the network uses one.",
    practical_example:
      "In Network Controls, switch inter-VLAN routing off. The VLAN compatibility check fails because the VLANs are isolated. Switch it on and the check passes.",
  },
  {
    id: "nat",
    title: "NAT",
    category: "Protocols & services",
    definition:
      "NAT (Network Address Translation) translates private IP addresses into a public IP address for traffic going to the Internet. It keeps a table of connections so replies return to the right private device.",
    hotel_example:
      "Guest devices use private 10.10.x.x addresses. The router shares one simulated public WAN address for all of them. The simulated Internet host 203.0.113.1 is reached through the router's WAN address.",
    why_it_matters:
      "NAT saves public IPv4 addresses and hides internal addressing from the Internet. It is why private addresses work in every hotel without global coordination.",
    interview_question: "Why does a hotel not need a public IPv4 address for every guest device?",
    interview_answer:
      "It uses private IPv4 addresses inside the LAN, and the router performs NAT at the Internet edge. Many internal addresses share one public address by using different port numbers. The NAT table tracks each session so returning packets go to the correct internal host.",
    practical_example:
      "In Network Controls, turn off the simulated Internet uplink. Run ping from Phone 101 with no destination device and target IP 203.0.113.1. The simulated ping fails at the WAN path. Turn the uplink back on and rerun.",
  },
  {
    id: "mdns",
    title: "mDNS",
    category: "Protocols & services",
    definition:
      "mDNS (Multicast DNS) lets devices find each other by name on the local network without a central DNS server. A device sends a multicast query, and the device with that name replies. Real mDNS uses UDP port 5353.",
    hotel_example:
      "Many smart TVs advertise their casting service with mDNS so a phone can discover them. HotelNet simplifies this: the phone resolves cast.hotelnet.local through DNS, then a simulated mDNS discovery service answers when discovery is enabled and policy allows it.",
    why_it_matters:
      "Discovery often fails first between VLANs. Normal multicast stays inside one VLAN. If guest phones and TVs are in different VLANs, the hotel needs an mDNS reflector or proxy and a policy that allows it.",
    interview_question: "Why can a phone fail to discover a TV even when it can ping it?",
    interview_answer:
      "Discovery often uses multicast such as mDNS or SSDP, which stays inside a VLAN by default. A phone on the guest VLAN may reach the TV by routed unicast but not receive multicast advertisements. The network needs an mDNS reflector or proxy and a rule that permits it. The TV discovery service may also be off.",
    practical_example:
      "Turn off mDNS discovery or cross-VLAN casting in Network Controls. Run casting: the discovery check fails with a clear cause. Turn the setting back on and rerun.",
  },
  {
    id: "network-troubleshooting",
    title: "Network troubleshooting",
    category: "Troubleshooting",
    definition:
      "Network troubleshooting is a step-by-step method to find the cause of a problem: gather facts, check from the bottom up, test one change at a time, and record what you changed.",
    hotel_example:
      "A guest says \"I cannot cast to my TV.\" You check phone Wi-Fi, TV power and link, IP settings, VLAN path, isolation, discovery and TCP 8009 in order. The first failing check points to the fault.",
    why_it_matters:
      "A fixed order stops you from guessing and changing many things at once. It also helps you explain the fix clearly to a guest and to your team.",
    interview_question: "How would you troubleshoot a guest who cannot cast to the room TV?",
    interview_answer:
      "First I confirm the basics: is the phone on hotel Wi-Fi, is the TV on and connected, and does another device work? Then I check IP settings on both, test the gateway and ping, check DNS and discovery, verify VLAN and isolation policy, and check the cast port. I change one thing at a time and retest, then explain the fix to the guest.",
    practical_example:
      "Open Scenarios and start Scenario 10 in beginner training mode. Run the guided tests, read the first failing check, reveal the root cause, apply the fix and confirm the verification passes.",
  },
];
