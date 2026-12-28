# Attacks and defences

résumé: A local network trusts everything plugged into it. Watch three classic attacks at work (port scanning, a fake DHCP server, ARP lies), learn to spot them in logs and tables, then block them on the switch. And understand what really protects you: segmentation, 802.1X, "zero trust".

Monday morning at the Calebasse, a coworking space in the Cadjehoun district of Cotonou. About fifteen people rent a desk or a seat by the day there: graphic designers, an accountancy firm, two developers, a charity. You look after the network, on top of everything else.

Three little things happen in quick succession. The printer in the corridor stops responding. Sèna, a graphic designer, finds that "the Wi-Fi is acting weird" even though she's on a cable, and her browser warned her about a certificate on a site she visits every day. Finally Dogbo, the small file server, has written a series of lines in its log that look like nothing you know.

In the corridor, under the printer's table, you find its network cable unplugged. In its place, in the same wall socket, another cable runs to a laptop hidden behind a plant. Nobody knows whose it is.

This lesson takes you through what happens next, from start to finish. The unknown laptop acts on its own in the simulator: you don't launch any attack, you watch them unfold, the way you'd watch a CCTV recording. Your job is to **observe, identify, understand, then block**.

!! [Before you start] You need to have in mind the role of [ARP](#/livre/arp-icmp), how a [DHCP](#/livre/dhcp) request unfolds, how a [switch](#/livre/commutateur) and its [VLANs](#/livre/vlan) work, and the basics of a [firewall](#/livre/parefeu).

## A network that believes everyone

When Ethernet, ARP and DHCP were designed, between 1973 and 1993, networks connected machines in universities and companies, in closed buildings, between people who knew each other. Nobody foresaw that a stranger might plug in. None of these protocols checks who's talking:

- an Ethernet frame carries a sender MAC address, but nothing stops you writing a different one;
- an ARP reply says "this IP address is my card", and the machine receiving it believes it;
- a DHCP reply says "take this address, and go through this gateway", and the client obeys the first one to arrive.

This isn't a flaw someone forgot to fix. It's a choice of simplicity that made these protocols light, fast and universal. The price is simple: **on a local network, anyone with access to a socket can lie**. So security has to come from elsewhere: from the switch, from encryption, and from the idea that you don't trust a machine just because it's "inside".

To judge an attack, security people ask three questions. What does it threaten? **Confidentiality** (someone reads what they shouldn't), **integrity** (someone alters what goes by) or **availability** (nothing works any more). You'll find these three words in every section.

## Port scanning

Let's start with what Dogbo recorded.

@labo calebasse vue=reseau node=dogbo titre="Dogbo's log"
dogbo: sudo journalctl -k -n 20 => the kernel's latest messages, including the firewall's
dogbo: sudo nft list ruleset => the rule that wrote these lines, and its counter
dogbo: sudo ss -tlnp => what's really listening on Dogbo

Each "nft-refus" line (French for "refused") is a connection attempt dropped by the firewall. Read the columns: the source is always `10.20.0.66`, the destination always Dogbo, and the destination port (`DPT`) changes on every line: 21 (FTP), 23 (telnet), 25 (SMTP), 110, 3306 (MySQL), 3389 (Windows Remote Desktop), 5432 (PostgreSQL), 5900 (VNC)… all within the same second. The last line goes back to port 21: getting no answer, the program tried again. (The very first two lines, to port 67, are ordinary noise: a laptop's DHCP request, sent to the whole network, which Dogbo also drops.) No human does that at a keyboard, and no normal program either. It's a **port scan**.

The principle is simple: send a TCP connection request (a SYN) to a series of ports and note what comes back.

| Reply | What the snooper concludes |
|---|---|
| SYN-ACK | **open**: a program is listening here |
| RST | **closed**: the machine exists, but nothing is listening |
| nothing at all | **filtered**: a firewall silently drops the request |

The log only shows refused attempts. The ones that succeeded (ports 22 and 80, open to the Calebasse's machines by the rule `ip saddr 10.20.0.0/24`) don't appear: they were accepted like any other connection. So the snooper now knows that Dogbo has an SSH server and a website. They don't yet know whether they'll be able to use them.

A scan damages nothing. It's **reconnaissance**, the equivalent of someone walking round a building trying every door handle. But it's almost always the first step of something else, and it's often the only moment the intruder makes any noise.

### What really protects you

You can't stop someone sending SYNs. You can, however, decide what they'll find.

- **Expose less.** `ss -tlnp` lists what's listening. Each line is a door. A service nobody uses should be stopped, not just filtered.
- **Filter by origin.** Dogbo's firewall is well written: everything is closed except three ports, and only for the space's network. The trouble is that the intruder *is* on that network. A firewall that reasons by address can't tell a legitimate machine from one plugged into the right socket.
- **Keep a record, without drowning.** The logging rule is limited to 30 lines a minute. Without that limit, a scan of 65,535 ports would fill the disk with logs, and the attack would win.

ii Scanning tools are freely available and used every day by administrators to check their own machines. Using them on a network that isn't yours, without written permission, is however an offence in most countries: in Benin, the Digital Code (Law No. 2017-20) punishes fraudulently accessing and remaining in a system; in France, it's article 323-1 of the Penal Code; in the United Kingdom, the Computer Misuse Act. The professionals' rule is simple: no test without a signed agreement saying what, when and how far.

## From the address to the socket

An IP address doesn't tell you where a machine is. To find it physically, you go down one layer at each step: the IP address leads to the MAC address, and the MAC address leads to a switch port.

@labo calebasse vue=reseau node=dogbo titre="Tracing it back to the socket"
dogbo: ping -c 1 10.20.0.66 => Dogbo talks to the stranger, just enough to learn its card
dogbo: ip neigh => the MAC address that goes with 10.20.0.66
gbe: show mac address-table => the port where the switch saw that card

The Gbégamey switch answers without hesitation: the card `ee:3c:91:5b:07:d2` is behind port **Fa0/7**. According to the cabling plan, that's the corridor socket, the printer's.

Two details deserve a pause.

**The MAC address doesn't tell you the manufacturer.** Usually, the first three bytes identify the card's maker. But here the first byte is `ee`, and its second bit from the right is 1: it's a "locally administered" address, invented by the system. Recent phones and laptops pick a different random address for each network, to avoid being followed from one café to the next. That's good for privacy, and a nuisance for whoever's investigating: a MAC address is no longer a number plate.

**The address 10.20.0.66 doesn't come from DHCP.** Sota hands out addresses from 10.20.0.100 to 10.20.0.149. This one was chosen by hand, outside the range, so as to leave no trace in Sota's leases.

## A fake DHCP server

Let's move over to Sèna. Her laptop booted this morning, after the stranger arrived.

@labo calebasse vue=reseau node=sena titre="What Sèna believes"
sena: ip route => the gateway Sèna was given this morning
sena: cat /etc/resolv.conf => the DNS server she was given
sena: traceroute -n -I www.reseau.fr => the real path to the Internet

Sèna's gateway isn't Sota (`10.20.0.1`), but `10.20.0.66`. So is her DNS server. And `traceroute` confirms it: the first hop is the stranger, Sota only comes second.

What happened? At boot, Sèna's laptop shouted its DHCPDISCOVER to the whole network. Two servers heard it: Sota, the real one, and DHCP software running on the stranger. The client takes **the first offer received**, and the stranger, plugged in two metres away with nothing else to do, answered first.

@anim snooping

Since then, everything Sèna sends to the Internet goes through the stranger, which immediately passes it on to Sota so that nothing seems out of the ordinary. This is called a **man-in-the-middle** attack. What the intruder gains from it depends on what goes by:

- unencrypted connections (HTTP, an old email protocol, a printer managed over telnet) can be read like a postcard, and can even be altered on the way;
- encrypted connections (HTTPS, SSH, a VPN) stay unreadable. The intruder sees who's talking to whom, when and how much, but not the content;
- DNS is a special case: since it's the stranger answering Sèna's questions, it could answer falsely, and send Sèna to a different machine from the one she thinks she's reaching.

That's where [TLS](#/livre/tls) shows its worth. A fake site can't present a valid certificate for a name that isn't its own. The warning Sèna saw this morning very probably comes from that: a hijacked encrypted connection, and a certificate that didn't fit. That warning, which so many people have got into the habit of clicking past, is often the only visible sign of an attack of this kind. You must **never** click "continue anyway" on a network you don't control. [Encrypted and signed DNS](#/livre/dns-securite) closes the rest of the door.

ii IPv6 has its equivalent: a fake router sending announcements (Router Advertisements) to pass itself off as the gateway. Managed switches have a protection against that too, called RA Guard. Even if your network "doesn't do IPv6", your machines are listening for it.

## Lying with ARP

The fake DHCP server only affects machines that ask for an address while the intruder is there. For the others, there's a more direct way, which you already took apart in [level 3](#/livre/arp-icmp): sending fake ARP replies.

@labo calebasse vue=echelle node=sena titre="Two hops to reach next door"
sena: ping -c 3 10.20.0.10 => Sèna reaches Dogbo, apparently without trouble
sena: ip neigh => the card Sèna associates with each address
sena: traceroute -n -I 10.20.0.10 => the path to a machine on the same network

The ping answers normally. Yet `ip neigh` shows a problem that nothing else gives away: `10.20.0.10` (Dogbo) and `10.20.0.66` (the stranger) have **the same MAC address**. Two IP addresses on one card does happen (a server with several addresses, for example). But not when one of the two is your file server, which you know by heart.

Every two seconds, the stranger sends Sèna an unsolicited ARP message: "10.20.0.10 is me, ee:3c:91:5b:07:d2". Sèna's kernel updates its cache, without asking anything. So her packets for Dogbo go to the stranger, which forwards them.

The `traceroute` shows it in black and white: to get to Dogbo, which is on the same network, there are **two hops instead of one**. The first is the stranger, which decrements the TTL as it relays the packet and so gives itself away. A neighbouring machine should always be one hop away. If it's two, someone is in the middle.

Notice too what the stranger doesn't do. A Linux machine relaying a packet back to the network it came from normally sends the sender an **ICMP redirect** ("go directly that way, it's shorter"). That would be enough to give it away. On the stranger, this setting has been switched off (`net.ipv4.conf.all.send_redirects = 0`). A careful intruder doesn't let their system speak for them.

## Blocking on the switch

All these attacks have one thing in common: they go through the switch. And a managed switch can do much more than switch frames. What follows is the configuration of a Cisco switch, the most widespread in companies; other makers (HPE Aruba, Juniper, Ubiquiti, Mikrotik…) have the same functions under other names.

### DHCP snooping

The idea fits in one sentence: **only certain ports are allowed to answer like a DHCP server**. All ports are considered ordinary (*untrusted*), except the ones declared trusted, usually the one leading to the real server. A DHCP reply (OFFER, ACK) arriving through an ordinary port is dropped.

Along the way, the switch reads the ACKs going by and fills a **binding table**: this card got this address, on this port, for this long. That table will be used in the next step.

@labo calebasse vue=reseau node=gbe titre="The switch learns to be wary"
gbe: configure terminal => enter configuration mode
gbe: ip dhcp snooping => turn the feature on for the whole switch…
gbe: ip dhcp snooping vlan 1 => … and apply it to VLAN 1
gbe: interface Fa0/1 => Sota's port, the real server
gbe: ip dhcp snooping trust => only this one may answer DHCP requests
gbe: end => back to normal mode
sena: sudo dhclient -v eth0 => Sèna asks for an address again
sena: ip route => the gateway, this time
gbe: show ip dhcp snooping binding => what the switch noted along the way
gbe: show logging => and what it dropped

This time Sèna gets an address from Sota (`10.20.0.100`), with the right gateway. The switch's log contains a line like this:

```
%DHCP_SNOOPING-5-DHCP_SNOOPING_UNTRUSTED_PORT: DHCP_SNOOPING drop message on untrusted port, message type: DHCPOFFER, MAC sa: ee3c.915b.07d2
```

It has the shape of every message from Cisco equipment: the feature (`DHCP_SNOOPING`), a severity from 0 to 7 (here 5, just information) and a short name, then the text. MAC addresses are written in groups of four digits separated by dots.

You need **both** general commands. `ip dhcp snooping vlan 1` on its own does nothing, and neither does `ip dhcp snooping` on its own. It's a classic trap: you think the protection is on, and `show ip dhcp snooping` says otherwise.

!! [Option 82] On a real Cisco, snooping by default adds a piece of information to the DHCP requests it sees going by ("option 82", which says which port the request came in on). Some DHCP servers then refuse to answer, and nobody gets an address any more. If this happens to you just after turning snooping on, the command `no ip dhcp snooping information option` is almost always the solution.

### ARP inspection

The switch now knows the real "IP address, MAC address" pair of every machine that got its address through DHCP, and the port it's on. So it can check every ARP message coming in through an ordinary port: if the sender claims an address the table doesn't give it, the message is dropped. This is **Dynamic ARP Inspection** (DAI).

That leaves the machines with fixed addresses, like Sota and Dogbo: they didn't ask DHCP for anything, so the table doesn't know them. Their ports, which are in the server room, are declared trusted for ARP.

@labo calebasse vue=reseau node=gbe titre="Checking every ARP message"
gbe: configure terminal => configuration mode
gbe: ip dhcp snooping => snooping first: without it, the binding table stays empty
gbe: ip dhcp snooping vlan 1 => on VLAN 1
gbe: interface Fa0/1 => Sota's port…
gbe: ip dhcp snooping trust => … the only real DHCP server…
gbe: ip arp inspection trust => … and whose ARP isn't checked
gbe: interface Fa0/2 => Dogbo's port, fixed address
gbe: ip arp inspection trust => no checking there either
gbe: exit => back to global configuration
gbe: ip arp inspection vlan 1 => check ARP on all the other ports
gbe: end => done
sena: sudo dhclient -v eth0 => Sèna gets a lease the switch sees go by
sena: sudo ip neigh flush all => Sèna forgets what she was made to believe
sena: ping -c 3 10.20.0.10 => she talks to Dogbo again…
sena: ip neigh => … and finds its real card
gbe: show ip arp inspection => the messages checked and those dropped

Order matters, and it's the kind of thing you learn the hard way. Turn ARP inspection on **before** the machines have renewed their lease, and the table is empty: the switch then drops everyone's ARP, and the whole network stops. On a network in service, you turn on snooping, wait for the leases to renew (or shorten them the day before), check the table with `show ip dhcp snooping binding`, and only then turn on inspection.

### Port security

That leaves the intruder itself, still plugged in. The switch can restrict a port to certain network cards: that's **port security**. If an unknown card talks on it, the port is shut down, or its frames are dropped, depending on the setting chosen.

The printer has its MAC address on a label: `0080.773c.510a`. We give it to port Fa0/7, and to it alone.

@labo calebasse vue=reseau node=gbe titre="The printer's socket"
gbe: configure terminal => configuration mode
gbe: interface Fa0/7 => the corridor socket
gbe: switchport port-security => refused: the port isn't declared "access" yet
gbe: switchport mode access => a port for a single machine, not a link between switches
gbe: switchport port-security => this time it's accepted
gbe: switchport port-security mac-address 0080.773c.510a => the printer, and nobody else
gbe: end => done
sena: sleep 3 => give the stranger time to show itself
gbe: show port-security interface Fa0/7 => the port and its violation
gbe: show interfaces status => Fa0/7 is shut down
gbe: show logging => what the switch wrote

At the stranger's first frame, the port goes into the **err-disabled** state: it's shut down, as if the cable had been ripped out. It will stay that way until an administrator brings it back up (`shutdown`, then `no shutdown`), once the printer is plugged back in.

The three possible settings in case of violation:

| Setting | What happens | When to choose it |
|---|---|---|
| `shutdown` | the port is shut down, someone has to step in | the default; a corridor socket |
| `restrict` | unknown frames are dropped and logged | an office where you'd rather not cut anyone off |
| `protect` | unknown frames are dropped, without logging anything | rarely: you lose the trail |

Port security has its limits. A MAC address can be changed with one command: an intruder who reads the printer's label can copy it. It protects against mistakes and against the hurried snooper, not against someone determined. For that, the machine has to **prove** who it is.

## Denial of service

The third question, availability, has its own attacks. Their aim isn't to read or alter, but to stop others working.

**SYN flooding.** Every SYN received forces a server to keep track of the half-open connection, waiting for the handshake's last message. An attacker sending thousands of SYNs without ever finishing fills that queue, and real clients are turned away. Linux has long defended itself thanks to **SYN cookies**: when the queue overflows, it stops keeping anything in memory and hides the connection's state in the sequence number it sends back.

@labo calebasse vue=reseau node=dogbo titre="The kernel's defences"
dogbo: sysctl net.ipv4.tcp_syncookies net.ipv4.tcp_max_syn_backlog => SYN cookies, and the queue size
dogbo: sysctl net.ipv4.conf.all.rp_filter => source address checking

**Flooding the switch's table.** A switch remembers a few thousand MAC addresses. Send it frames with tens of thousands of invented addresses, and its table overflows: it no longer knows where the machines are and starts copying everything to every port, like an old hub. Port security, with a maximum number of addresses per port (`switchport port-security maximum 2`), stops that dead.

**Distributed denial of service (DDoS).** Thousands of infected machines, or badly configured servers used as amplifiers, all send at once to the same target. There, no defence on your side is enough: your line is saturated **before** a single packet reaches your firewall. It's the queue from the [Watching the network](#/livre/observer) lesson, only far worse. Defence happens upstream, at the operator or a specialist provider, which absorbs the flood with enormous capacity spread across the whole planet.

Your part of the work is not to serve as a weapon against others:

- leave no service that answers anyone on the Internet with a reply bigger than the question: an open DNS resolver, an old NTP server, an exposed memcached;
- on an edge router, drop packets going out with a source address that isn't yours. That's the filtering recommended by BCP 38. The Linux kernel's `rp_filter` does part of it.

## Beyond the switch

DHCP snooping, ARP inspection and port security close the best-known doors. Well-run networks go further, along three lines.

### Separate

At the Calebasse, members' laptops, the file server, the printer and the lobby cameras are all on the same network. A single intruder sees them all. **Segmentation** means spreading them across different [VLANs](#/livre/vlan), with a [firewall](#/livre/parefeu) between them that only lets through what's useful:

| VLAN | Who | May reach |
|---|---|---|
| 10 · members | the laptops | the Internet, the printer (port 9100), Dogbo (file sharing) |
| 20 · servers | Dogbo | the Internet for its updates, nothing else |
| 30 · printers | the printer | nobody; it only answers |
| 40 · guests | the visitors' Wi-Fi | the Internet only, with each device isolated from the others |

An intruder plugged into the guest VLAN sees nothing but itself. The scan of Dogbo would have found nothing.

### Demand proof

**802.1X** does for a network socket what a badge does for a door. When a machine plugs in, the port stays closed: the switch only lets authentication messages through. The machine presents an identity (a certificate, preferably), the switch passes it on to an authentication server (RADIUS), and it's that server that decides to open the port, and even which VLAN to put it in.

| Role | Who plays it here |
|---|---|
| the supplicant | the laptop, with its certificate |
| the authenticator | the Gbégamey switch |
| the authentication server | a RADIUS server, FreeRADIUS for example |

With 802.1X, the stranger would never have got any network: no certificate, no port. Devices unable to authenticate, like many printers, are recognised by their MAC address and put in a separate, tightly closed VLAN. It's the same idea, in its enterprise version, as Wi-Fi's WPA3-Enterprise.

### Trust nothing

This whole lesson rests on one observation: being plugged into the right network proves nothing. The **zero trust** model takes that conclusion all the way. No machine is trustworthy because it's "inside". Every access must be authenticated and encrypted, as if it came from the Internet:

- internal sites use HTTPS, like public sites;
- you connect to servers over [SSH](#/livre/ssh) with keys, never with a password that travels;
- sensitive access goes through a per-device tunnel, like the one in the [VPN](#/livre/vpn) lesson;
- each device has its own identity, which can be withdrawn the day it's lost.

On such a network, the stranger could have lied as much as it liked about ARP and DHCP: it would only have seen encrypted traffic go by, and couldn't have connected to anything.

ee In a company, what follows the discovery matters as much as the technique. You don't touch the unknown laptop: it belongs to someone, and it may serve as evidence. You note the times, keep a copy of the logs (the switch's, Dogbo's, Sota's) on another machine, and alert whoever is responsible for security, or the management, following the agreed procedure. In fact, the logs of all equipment are sent continuously to a central server, so that an intruder who wipes the traces on one machine can't wipe the others. Finally, once the incident is closed, you ask what made it possible: here, a live socket in a corridor everyone walks through.

cc To go further, a few names to look up. **arpwatch** watches a network's IP-MAC pairs and sends an alert at every change. **Suricata** and **Zeek** analyse traffic continuously and recognise scans, fake servers and thousands of other behaviours. **IP Source Guard** complements DHCP snooping by dropping IP packets whose source address doesn't match the binding table. **MACsec** (802.1AE) encrypts frames between a machine and its switch. Finally, the day you're authorised to test a network, **nmap** is the reference tool for seeing what it exposes, from inside as from outside.

## Your turn

The stranger is still there. You now know all the moves: it's up to you to put them together, checking at every step.

@tp attaques

## Key points

- Ethernet, ARP and DHCP don't check who's talking. Any machine plugged into a socket can lie.
- A **port scan** is reconnaissance. It shows up in the firewall's logs: one source, many ports, in a short time. You protect yourself by exposing less.
- To find a machine: IP address, then MAC address (`ip neigh`), then switch port (`show mac address-table`).
- A **fake DHCP server** gives itself away with an unexpected gateway or DNS. A **fake ARP reply**, with two IP addresses sharing a card, or with one hop too many to reach a neighbour.
- On the switch: **DHCP snooping** reserves DHCP replies for trusted ports and fills a binding table; **ARP inspection** relies on that table; **port security** limits the cards allowed on a port.
- Segmentation limits what an intruder can see, 802.1X stops them getting in, and encryption everywhere (zero trust) makes their lies useless.

## Project

@quiz
? A server's log shows, within one second, refused connections from the same address to ports 21, 23, 25, 110, 3306 and 3389. What is it?
- A badly configured mail server
+ A port scan
- A cable fault
= A single source, many different ports, in a very short time: someone is looking for what's open. It's reconnaissance, often the first step of an attack.
? A scanned port sends nothing back at all, neither SYN-ACK nor RST. What does the scanner conclude?
- That the machine is switched off
- That the port is open, but busy
+ That a firewall is silently dropping the requests
= A closed port answers with an RST. Silence means a firewall dropped the request: the port is "filtered".
? On a laptop, ip neigh shows the same MAC address for 10.20.0.10 (the server) and for 10.20.0.66, an unknown machine. What should you suspect?
+ ARP spoofing: someone is passing themselves off as the server
- A harmless IP address conflict
- A faulty switch
= Two IP addresses on one card, one of them a known server's: someone sent fake ARP replies so as to receive what's meant for the server.
? You turn on ip arp inspection vlan 1 on a network in service, before anything else. What's likely to happen?
- Nothing, inspection only monitors
+ The switch drops everyone's ARP, because its binding table is empty
- Only the intruder is blocked
= ARP inspection checks messages against the table filled by DHCP snooping. Without snooping, or before leases are renewed, that table is empty, and nobody can talk any more.
? Why isn't port security, set to a printer's MAC address, enough against a determined intruder?
- Because it only works on Wi-Fi
+ Because a MAC address is easy to change, and can be copied from the label
- Because the printer has several MAC addresses
= A MAC address proves nothing: any system lets you change it. To demand proof of identity, you need 802.1X, with a certificate.
? A company suffers a distributed denial of service: its Internet line is saturated. Why can't its own firewall do anything about it?
- Because firewalls don't understand UDP
+ Because the line is full before the packets reach the firewall
- Because the packets are encrypted
= The firewall can drop packets, but they've already used up the line getting to it. Defence has to happen upstream, at the operator or a specialist provider.

@projet titre="An intruder at the Calebasse" questions=6 tp=attaques
