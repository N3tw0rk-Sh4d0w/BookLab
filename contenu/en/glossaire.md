# Glossary

The words of networking, in a sentence or two each. Every definition points to the lesson that explains it in detail, with its diagrams and labs.

**5G** · mobile
The fifth generation of mobile network. More throughput and less latency than 4G, and a core network that's entirely software.

**IP address** (IPv4 address) · couche3
The number that identifies an interface on an IP network, and lets it be reached from another network. In IPv4, four numbers from 0 to 255, like `192.168.1.20`.

**IPv6 address** · ipv6
A 128-bit address, written in hexadecimal groups separated by colons, like `2001:db8::1`. Enough addresses never to run short again.

**MAC address** · couche2
The address of a network card on its local network, 48 bits long, written like `3c:22:fb:7a:10:05`. It's only used between neighbours: it doesn't cross routers.

**Private address** · couche3
An address reserved for internal networks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`). It's never routed on the Internet: to go out, you need address translation.

**Link aggregation** (LACP) · boucles
Several cables between two devices, used together as a single wider link. If one fails, the others carry on.

**AllowedIPs** · vpn
In WireGuard, the list of addresses allowed for a peer. It's used twice: to filter what comes in through the tunnel, and to decide which packets go into it.

**Anycast** · cloud
The same IP address announced from several places around the world. Routing takes everyone to the nearest site. DNS root servers and CDNs depend on it.

**API** · automatiser
An interface made for programs rather than humans. You drive a router or a cloud by sending it requests, often over HTTPS with JSON.

**ARP** · arp-icmp
The protocol that finds the MAC address matching an IPv4 address on the same network. "Who has 192.168.1.1?" shouted to everyone, and a single answer.

**DHCP lease** · dhcp
How long a machine can keep the address the DHCP server lent it. It renews it before the end.

**BGP** · routage-dynamique
The protocol operators use to tell each other which networks they can reach. It's what holds the Internet together.

**Box** (home router) · maison
The device supplied by the provider. It's a modem, router, switch, Wi-Fi access point, DHCP server, DNS relay and address translator all at once.

**Broadcast** · couche2
A message sent to every machine on the local network, to the MAC address `ff:ff:ff:ff:ff:ff`. ARP and DHCP use it to find someone they don't know yet.

**Bufferbloat** · observer
Queues that are too long in routers and boxes. When the line is full, each packet waits its turn, and latency climbs for everyone.

**veth pair** · conteneurs
A pair of virtual network cards connected like the two ends of a cable. What goes in one side comes out the other. That's how a container is plugged into the host.

**CDN** · cloud
A network of cache servers spread around the world, keeping a copy of a site's files as close as possible to its visitors.

**Certificate** · tls
A document that binds a public key to a name (`www.reseau.fr`), signed by a certificate authority. The browser checks it before trusting the site.

**CGNAT** · nat
Address translation done by the provider itself: several subscribers share the same public IPv4 address. Common on mobile networks.

**CIDR** (/24 notation) · couche3
The way of writing a network with the number of bits in its network part: `192.168.1.0/24` means the first 24 bits designate the network.

**Public key, private key** · tls
A pair of linked keys. What one encrypts or signs, only the other can decrypt or verify. The public key is handed out; the private key never leaves its machine.

**Client** · application
The program that starts the conversation: it connects to a server and asks it for something.

**Cloud** · cloud-bases
Computing resources rented on a self-service basis, over the network, pooled, elastic and billed by use.

**Switch** · commutateur
The device that connects the machines of a local network. It learns which port each MAC address is on, and sends each frame only where it needs to go.

**Container** · conteneurs
A program isolated from the rest of the system by the kernel, with its own network, its own files and its own processes, but no operating system of its own.

**Layer** · osi
One stage of network work, with its role and its protocols. Each layer serves the one above and relies on the one below.

**Throughput** · couche1
The amount of data transmitted per second, in bits per second (Mbit/s, Gbit/s). Not to be confused with latency.

**Denial of service** · attaques
An attack that tries to make a service unavailable, by flooding it with requests or exhausting its resources.

**DHCP** · dhcp
The protocol that automatically gives a machine its address, mask, gateway and DNS servers when it arrives on a network.

**DKIM, SPF, DMARC** · mail
Three DNS records that protect a domain name against email spoofing: who's allowed to send, with which signature, and what to do with suspicious messages.

**DNS** · dns
The Internet's directory: it turns a name like `www.reseau.fr` into an IP address, by querying a hierarchy of servers, from the root down to the domain's server.

**DNSSEC** · dns-securite
Signatures added to DNS answers, so you can check they really come from the domain's owner and haven't been altered.

**DoH, DoT** · dns-securite
Encrypted DNS, inside HTTPS (DoH) or inside TLS (DoT). Nobody along the way can read the names you ask for any more.

**Docker** · conteneurs
A tool that builds, runs and connects containers. Under the hood, it uses namespaces, veth pairs, a bridge and address translation rules.

**DSCP** · observer
A field in the IP header that gives a packet's priority. Routers that do quality of service use it to let voice through ahead of a download.

**Encapsulation** · osi
Each layer adds its own header to the data it receives, like an envelope slipped into another envelope. The recipient opens them in reverse order.

**Header** · osi
The information a protocol adds at the front of the data: addresses, numbers, length, checksum. Devices along the way read the headers, not the content.

**Network namespace** (netns) · conteneurs
An isolated copy of the Linux network stack, with its own cards, addresses, routes and firewall rules. The foundation of every container.

**Ethernet** · commutateur
The technology of wired local networks. It defines the cables, MAC addresses and frame format.

**Optical fibre** · couche1
A glass thread that carries light. It handles enormous throughput over thousands of kilometres, with no fear of electrical interference.

**Jitter** · mobile
The variation in latency from one packet to the next. It mostly troubles live voice and video.

**Security group** · cloud
The firewall of a machine in a cloud, applied by the provider outside the machine itself, on its virtual port.

**HTTP** · web
The Web's protocol: the browser sends a request (`GET /page`), the server answers with a code (200, 404…), headers and the content.

**HTTP/3** · quic
The version of HTTP that travels over QUIC, and therefore over UDP, instead of TCP.

**HTTPS** · tls
HTTP protected by TLS: the conversation is encrypted, and the browser checks the site's identity using its certificate.

**Hypervisor** · cloud-bases
The software that divides a physical server into virtual machines, each with its own processors, memory and network cards.

**IaaS, PaaS, SaaS** · cloud-bases
The three main service levels of the cloud: you rent machines (IaaS), a platform to drop your application onto (PaaS), or ready-to-use software (SaaS).

**ICMP** · arp-icmp
The protocol for IP's service messages: ping replies, destination unreachable, time to live exceeded. It's what makes ping and traceroute talk.

**IMAP** · mail
The protocol that lets you read mail left on the server, from several devices at once.

**Interface** (network card) · pratique
A machine's connection point to a network, physical (`eth0`, `wlan0`) or virtual (`wg0`, `lo`). Each interface has its addresses.

**IPsec** · vpn
A family of protocols that encrypts and authenticates the IP packets themselves. Widely used to connect company sites.

**IXP** (exchange point) · routage-dynamique
A place where many operators plug into the same network to exchange their traffic directly, without going through a distant middleman.

**Kubernetes** · conteneurs
A system that runs containers across a whole group of machines, restarts them if they fail, and gives them a common network.

**Latency** · couche1
The time a packet takes to arrive, or to make the round trip. It depends mostly on distance and queues, not on throughput.

**Subnet mask** · couche3
The number that separates, in an IP address, the network part from the host part: `255.255.255.0`, or `/24` in CIDR notation.

**Mesh** (mesh Wi-Fi) · wifi
Several Wi-Fi access points relaying each other to cover a large house or office, under a single network name.

**Metadata** (169.254.169.254) · cloud
The special address where a cloud machine asks who it is: its name, its public address, its keys.

**MTU** · vpn
The maximum size of a packet on a link, 1,500 bytes on Ethernet. A tunnel adds its own headers, and so reduces the space available.

**Multicast** · couche2
A message sent to a group of interested machines, rather than to just one or to all. IPv6 uses it instead of broadcast.

**NAT** (address translation) · nat
The router replaces the private addresses of outgoing packets with its public address, and does the reverse for the replies.

**NDP** · arp-icmp
IPv6's equivalent of ARP, carried by ICMPv6: finding your neighbours, your routers, and checking an address isn't already taken.

**nftables** · parefeu
Linux's current tool for writing firewall and address translation rules, successor to iptables.

**Domain name** · dns
A readable name, like `reseau.fr`, registered with a registry and linked to its DNS servers.

**OSI** (model) · osi
A division of network work into seven layers, from the cable up to the application. Mostly useful for finding your way and speaking the same language.

**OSPF** · routage-dynamique
An enterprise routing protocol: each router describes its links to the others, and each works out the best path to every network.

**Twisted pair** · couche1
The usual copper network cable, with its eight wires twisted in pairs to resist interference.

**Packet** · routage
The unit of data at the network layer: an IP header, with the source and destination addresses, followed by the data to carry.

**Firewall** · parefeu
A filter that decides, rule by rule, which packets are allowed to enter, leave or cross a machine.

**Stateful firewall** · parefeu
A firewall that tracks connections: once a conversation is allowed, it lets its replies through without an extra rule.

**Default gateway** · routage
The router a machine hands everything that isn't going to its own network. At home, it's the box.

**Ping** · arp-icmp
The tool that sends an ICMP echo request and waits for the reply. It tells you whether a machine answers, and how fast.

**Access point** (Wi-Fi) · wifi
The device that broadcasts the Wi-Fi network and connects wireless devices to the wired network.

**TCP handshake** · couche4
The three messages (SYN, SYN-ACK, ACK) that open a TCP connection before the first useful byte.

**Bridge** · conteneurs
A software switch, in the Linux kernel, that connects several interfaces as if they were plugged into the same network.

**Port** · couche4
A number from 0 to 65,535 that designates a program on a machine. The IP address leads to the machine, the port leads to the right program: 443 for HTTPS, 22 for SSH.

**Protocol** · osi
A set of shared rules: who speaks first, what is said, in what format, and what to do in case of error.

**Reverse proxy** · web
A server placed in front of one or more others. It receives visitors' requests and passes them on to the right server, often handling encryption on the way.

**QoS** (quality of service) · observer
Handling some packets first, for example voice before backups, by classifying them and then serving their queues first.

**QUIC** · quic
A modern transport protocol, built on UDP, that encrypts everything and merges opening the connection with setting up encryption.

**Port forwarding** · nat
A rule on the box that sends connections arriving on one port of its public address to a machine on the private network.

**Region, availability zone** · cloud-bases
A region is a set of data centres in the same geographical area; a zone is one of those centres, with its own power and network.

**Load balancer** · cloud
A server that spreads visitors across several identical servers, and stops sending anyone to those that no longer answer.

**Resolver** · dns
The DNS server that does the searching for you: it queries the root, then the top-level domain, then the domain's server, and keeps the answers in cache.

**Dynamic routing** · routage-dynamique
Routers that automatically exchange their routes, and find another path when a link goes down.

**Router** · routage
The device that connects different networks and forwards each packet to the next hop, according to its routing table.

**SD-WAN** · vpn
Tunnels between a company's sites, over several links at once, automatically choosing the best link for each type of traffic.

**Serverless** · cloud-bases
A cloud service where you drop in a simple function, run only when an event occurs. There are servers, but you never see them.

**Server** · application
The program that waits for someone to come and talk to it, listening on a port. By extension, the machine running it.

**SLAAC** · ipv6
The way an IPv6 machine makes up its own address, from the prefix announced by the router, with no DHCP server.

**SMTP** · mail
The protocol that carries email from server to server, all the way to the recipient's mailbox.

**Socket** · application
For a program, the plug through which it sends and receives data over the network: an address, a port, a protocol.

**Subnet** · decoupage
A part of a network, cut out by lengthening the mask, to separate departments or floors and avoid wasting addresses.

**Spanning tree** (STP) · boucles
The protocol that prevents loops between switches: it logically cuts the extra links, and turns them back on if an active link goes down.

**SSH** · ssh
The encrypted remote access protocol: a terminal on a distant machine, file copies, tunnels.

**SSID** · wifi
The name of a Wi-Fi network, the one your phone shows in the list.

**Routing table** · routage
The list of networks a machine knows how to reach, and through where. For each packet, the route with the longest prefix wins.

**TCP** · couche4
Reliable transport: a connection opened before sending, acknowledgements, resending on loss, data delivered in order.

**tcpdump, Wireshark** · pratique
Tools that capture the frames and packets going through an interface, and decode them layer by layer.

**TLS** · tls
The protocol that encrypts a conversation and checks the server's identity. The S in HTTPS.

**Frame** · commutateur
The unit of data at the link layer: an Ethernet header with the MAC addresses, the data, and a checksum at the end.

**Trunk** (802.1Q) · vlan
A link that carries several VLANs at once, each frame bearing a tag with its VLAN number.

**TTL** · arp-icmp
In an IP packet, the number of routers it can still cross, reduced by one at each hop. In DNS, how long an answer can stay in cache.

**Tunnel** · vpn
A packet carried inside another packet, to cross a network as if it weren't there. Often encrypted.

**UDP** · couche4
Minimal transport: a message sent, with no connection, no acknowledgement, no resending. Fast and simple, used by DNS, voice, QUIC.

**ARP spoofing** · attaques
A machine answering ARP questions in place of another to divert its traffic. Managed switches can protect against it.

**VLAN** · vlan
A virtual local network: one switch split into several separate networks, as if there were several switches.

**VPC** · cloud
A customer's private network in a cloud, with its address ranges, subnets and routes, isolated from those of other customers.

**VPN** · vpn
A private network extended across the Internet through encrypted tunnels, for a laptop joining the office or to connect two sites.

**Wi-Fi** · wifi
The wireless local network, over radio waves, standardised by the IEEE under the name 802.11.

**WireGuard** · vpn
A modern VPN protocol, simple and fast, built into Linux, where each machine is recognised by its public key.

**WPA3** · wifi
The current protection for Wi-Fi networks: encryption of each connection and resistance to attacks that guess the password offline.
