# The course outline

This course meets you where you are, even at zero, and takes you to a very good level: the level of someone who designs, secures and troubleshoots a real network. It is split into **levels**, and each level into short **lessons**. A lesson is one idea, explained, drawn, then practised.

Plan on three lessons a week and you'll have covered everything in four months. Every lesson ends with a small project that is checked automatically, and every level ends with a bigger project that brings it all together.

<!--
English translation of contenu/programme.md. Keep the format markers as they are (outils/construire.py reads them):
  ## Niveau N · Title           « id: … · durée: … »           « Pratique : … »           « Projet du niveau : … »
Same lessons, same ids, same order as the French file. Only the text is translated.
-->

## Niveau 0 · First steps
> No prerequisites. You find out what a network is, where the Internet came from, and you get comfortable with the terminal.

### Welcome aboard
id: intro · durée: 20 min
- know how this course works: lessons, simulator, projects
- run your very first network command and watch it travel
Pratique : your first `ping`, seen from the inside

### Your home network
id: maison · durée: 30 min
- recognise every device on your network: router box, Wi-Fi, phone, TV, smart devices
- understand what the home router really does (it has at least five jobs)
- find your machine's address, on Linux and on Windows
Pratique : take stock of the home network with `ip a` and `ipconfig`

### From ARPANET to your pocket
id: histoire · durée: 30 min
- tell the story of how the Internet was born, and why it looks like a web
- know who keeps the Internet running today: IETF, ICANN, registries, operators, submarine cables, exchange points
Pratique : follow a packet's path to the other side of the world with `traceroute`

### Speaking in layers
id: osi · durée: 45 min
- understand what a protocol is
- put everything in its layer: the OSI model and the TCP/IP model
- see encapsulation at work: each layer adds its own envelope
Pratique : look at the envelopes of a real packet, byte by byte

### The terminal, without fear
id: terminal · durée: 40 min
- open a terminal on Linux, macOS and Windows (PowerShell)
- read a command: program, options, arguments; get help from `man`, Tab and the history
- know the six commands you'll use every day: `ip`, `ping`, `ss`, `curl`, `dig`, `traceroute`
Pratique : a treasure hunt in the terminal

## Niveau 1 · The local network
> Everything that happens between the devices in one home or one office: cables, radio waves, MAC addresses and switches.

### Cables, fibre and radio waves
id: couche1 · durée: 60 min
- understand how a 0 and a 1 travel down a wire, through a fibre or through the air
- choose a cable: categories 5e to 8, speeds from 1 to 10 Gbit/s, power over the cable (PoE)
- know what fibre to the home (FTTH) and Wi-Fi are, seen from layer 1
- tell bandwidth and latency apart
Pratique : a network on a hub (the ancestor), then the same one on a switch

### Wi-Fi today
id: wifi · durée: 60 min
- know the generations, from Wi-Fi 4 to Wi-Fi 7, and what each one brings
- understand the 2.4, 5 and 6 GHz bands, channels and interference
- know how a device connects and protects itself: SSID, WPA2, WPA3
- understand mesh networks and moving from one access point to another
Pratique : pick the right channels in a crowded apartment block

### MAC addresses
id: couche2 · durée: 45 min
- read a MAC address and know who made the card
- tell apart sending to one, to a group, and to everyone (unicast, multicast, broadcast)
- understand why your phone changes its MAC address on every Wi-Fi network
Pratique : find and change a machine's MAC address

### The Ethernet frame and the switch
id: commutateur · durée: 60 min
- read an Ethernet frame field by field
- understand how a switch learns who is plugged in where, and why it is so fast
Pratique : watch a switch fill its table, frame after frame

### VLANs
id: vlan · durée: 45 min
- split one switch into several isolated networks
- understand the 802.1Q tag, access ports and trunk links
- keep guests and smart devices apart from the rest of the home
Pratique : two VLANs on two switches, joined by a single cable

### Loops and spanning tree
id: boucles · durée: 45 min
- understand the broadcast storm, and why one loop can kill a network
- know how spanning tree (STP, RSTP) breaks loops on its own
- combine two cables into one faster link (aggregation, LACP)
Pratique : create a loop, watch the network collapse, then fix it

### Workshop: layer 2 on your own machine
id: pratique · durée: 60 min
- see and configure your network card on Linux (`ip link`) and on Windows
- listen to the frames going past (`tcpdump -e`)
- write a frame by hand
Pratique : from hub to switch, and the end-of-level exercises
Projet du niveau : a shared flat's network, wired, on Wi-Fi and split into VLANs

## Niveau 2 · From one network to another
> The IP address, in version 4 and version 6, dividing networks up, and the routing that holds the Internet together.

### IPv4 addresses
id: couche3 · durée: 60 min
- read an IPv4 address and its mask, in classic notation and in CIDR notation (/24)
- tell whether two machines are on the same network
- know the private, public and special addresses, including the ones operators use (CGNAT)
Pratique : work out address ranges with the decoder

### Subnetting
id: decoupage · durée: 75 min
- split an address range into subnets of different sizes, with no overlap
- master a quick method you can do in your head
Pratique : an addressing plan for a company, and endless exercises

### IPv6 for real
id: ipv6 · durée: 75 min
- read and shorten an IPv6 address
- know the address types: global, link-local, unique local (ULA)
- understand how a machine gives itself an address (SLAAC) and why it keeps changing it
- know where IPv6 stands in 2026, and how it lives alongside IPv4 (dual stack)
Pratique : build an IPv6 network and get it talking

### Routing
id: routage · durée: 75 min
- read a routing table and find the route that gets chosen (the longest prefix wins)
- understand what the default gateway does
- add static routes with `ip route`
Pratique : connect two networks, then four

### ARP, NDP and ICMP
id: arp-icmp · durée: 60 min
- understand how we go from an IP address to a MAC address (ARP in IPv4, NDP in IPv6)
- read the network's error messages: ICMP
- use `ping`, `traceroute` and `mtr` to understand a path
Pratique : listen to the neighbours, then kill packets on purpose

### Dynamic routing
id: routage-dynamique · durée: 60 min
- understand why large networks aren't configured by hand
- know OSPF, which finds the best path inside a network
- understand BGP, which connects the Internet's 75,000 networks, and what happens when it gets things wrong
Pratique : a router goes down, the network finds another way
Projet du niveau : connect three sites over IPv4 and IPv6

## Niveau 3 · Transport and applications
> How several applications share one address, how TCP, UDP and QUIC carry the data, and how a home router shares its connection.

### Clients, servers and sockets
id: application · durée: 40 min
- understand the roles of a client and a server
- see which programs are listening on a machine (`ss -tlnp`)
Pratique : connect to a server in two different ways

### Ports, UDP and TCP
id: couche4 · durée: 75 min
- understand ports, and why every conversation needs two of them
- compare UDP (fast, no guarantees) and TCP (reliable)
- follow a complete TCP connection: handshake, data, acknowledgements, closing
- know how TCP avoids clogging up the network (congestion control)
Pratique : one TCP connection, from SYN to FIN

### QUIC and HTTP/3
id: quic · durée: 45 min
- understand what slows TCP and TLS down at the start
- discover QUIC, the transport of the modern Web, built on UDP
- know why a video call keeps going when your phone switches from Wi-Fi to 5G
Pratique : compare a page loading over HTTP/2 and over HTTP/3

### NAT, CGNAT and port forwarding
id: nat · durée: 60 min
- understand how a single public address serves a whole household
- open a port to a machine (forwarding), and know when it can't work (CGNAT)
- understand why IPv6 doesn't need NAT, and what protects the home instead
Pratique : a home router without NAT, then with it, then a server made reachable

### The big journey
id: recap · durée: 90 min
- follow a web request from the Enter key all the way to the page on screen, layer by layer
- apply a troubleshooting method
Pratique : the big journey, then five faults to fix
Projet du niveau : make a service reachable from the Internet

## Niveau 4 · Internet services
> The services nothing works without: automatic addresses, domain names, the Web, encryption, remote access and email.

### DHCP
id: dhcp · durée: 45 min
- understand the four messages that give a machine its address
- set up a DHCP server, and a relay between two networks
- know how IPv6 does it differently (SLAAC, DHCPv6)
Pratique : your own DHCP server

### DNS
id: dns · durée: 75 min
- understand the domain name tree and resolution, from the root to the answer
- read the records: A, AAAA, CNAME, MX, NS, TXT
- understand caching and the TTL
- host your own zone
Pratique : take charge of reseau.fr

### Encrypted and signed DNS
id: dns-securite · durée: 45 min
- understand why classic DNS is chatty and easy to forge
- know DNS over HTTPS and DNS over TLS, and what they change
- understand DNSSEC: the chain of signatures from the root down
Pratique : see a forged DNS answer, then the same one protected

### The Web and HTTP
id: web · durée: 75 min
- read an HTTP request and response: methods, status codes, headers, cookies
- know HTTP/1.1, HTTP/2 and HTTP/3
- install a web server, several sites on one address, and a reverse proxy
Pratique : two sites on one server, then an application behind a reverse proxy

### TLS and certificates
id: tls · durée: 60 min
- understand encryption, signatures and the TLS 1.3 handshake
- read a certificate and its chain of trust
- get a free, automatic certificate (Let's Encrypt, ACME)
Pratique : move a site to HTTPS, and read what an eavesdropper sees before and after

### SSH, remote access
id: ssh · durée: 45 min
- connect to a remote machine and check who it really is
- log in with a key (ed25519) rather than a password
- send a connection through a tunnel
Pratique : run a server without ever touching it

### Email
id: mail · durée: 45 min
- follow an email from sender to recipient: SMTP, IMAP, MX
- understand how spoofing is fought: SPF, DKIM, DMARC
Pratique : read the headers of a real message and spot a fake one
Projet du niveau : host all of reseau.fr (DNS, Web over HTTPS, email)

## Niveau 5 · Securing and troubleshooting
> Protecting a network, connecting it remotely and safely, watching it, and fixing it methodically.

### Firewalls
id: parefeu · durée: 60 min
- understand stateful filtering
- write rules with nftables (and read old iptables rules)
- apply a "closed by default, except…" policy
Pratique : protect a server without making it unreachable

### VPNs
id: vpn · durée: 60 min
- understand what an encrypted tunnel is
- set up a WireGuard VPN between two sites
- know about IPsec and private mesh networks
Pratique : connect Edem's laptop to the hosting company's private network, through the firewall

### Watching the network
id: observer · durée: 60 min
- capture and filter traffic with tcpdump and Wireshark
- measure a path (`mtr`) and a throughput (`iperf3`)
- read a service's logs
Pratique : find out who is eating all the bandwidth

### Attacks and defences
id: attaques · durée: 60 min
- recognise the classic attacks: ARP spoofing, rogue DHCP server, DNS forgery, port scanning, denial of service
- know the defences: segmentation, 802.1X, switch protections, zero trust
Pratique : watch an attack in the simulator, spot it, then block it

### The troubleshooting method
id: depannage · durée: 60 min
- troubleshoot layer by layer, without panicking
- use the right command at each step
Pratique : ten real faults, from the simplest to the nastiest
Projet du niveau : secure a small company's network

## Niveau 6 · Today's networks
> Containers, cloud, mobile, automation and programming: what you will come across in a networking job in 2026.

### Container networking
id: conteneurs · durée: 60 min
- understand network namespaces and virtual cables (veth)
- see how Docker connects its containers to each other and to the outside world
- get an idea of networking in Kubernetes
Pratique : two containers, a bridge, a door to the outside

### Cloud essentials
id: cloud-bases · durée: 45 min
- know what you are really renting: IaaS, PaaS, SaaS and serverless, and who is responsible for what
- choose a region by measuring, and read a cloud bill without forgetting outbound traffic
- know the ways to connect a company to its cloud
Pratique : compare five hosting options by measurement, then join a cloud's private network over WireGuard

### Networking in the cloud
id: cloud · durée: 60 min
- understand the cloud's virtual private networks (VPCs), their subnets and their security groups
- know load balancing, CDNs and anycast
Pratique : deploy an application across two zones behind a load balancer

### Mobile and satellites
id: mobile · durée: 45 min
- understand how 4G, 5G and eSIM work
- know what a network of low-orbit satellites changes
Pratique : compare the latency of fibre, 5G and a satellite

### Automating the network
id: automatiser · durée: 60 min
- describe a network in files rather than by hand
- configure several machines at once, and drive a device through its API
Pratique : roll out the same configuration to ten machines

### Programming the network
id: programmer · durée: 75 min
- write a client and a server with sockets, in Python
- build and decode a packet by hand
Pratique : your own little chat server

### Final project: a small business network
id: projet-final · durée: 3 h
- design a complete network, from a blank page to going live
- IPv4 and IPv6 addressing plan, VLANs, routing, DHCP, DNS, Web over HTTPS, VPN, firewall, monitoring
Pratique : the big project, checked step by step
