# ARP, NDP and ICMP

résumé: The little protocols IP couldn't work without: ARP and NDP, which find the MAC address for an IP address, and ICMP, which reports errors. Along with the tools that use them: ping, traceroute, mtr and tracepath.

During the routing lesson, one phrase kept coming back: "the machine asks for the MAC with ARP". And when a packet didn't arrive, a message appeared: `Destination Host Unreachable`, or `Time to live exceeded`. Who asks that ARP question? Who writes those error messages?

They're three small, discreet protocols working in IP's shadow:

- **ARP**, which finds the MAC address matching an IPv4 address;
- **NDP**, which does the same in IPv6, and much more;
- **ICMP**, the network's messaging service, which warns you when something goes wrong.

You almost never configure them. But when a network breaks down, they're the ones that tell you why. And `ping`, `traceroute` and `mtr`, the three diagnostic tools everyone uses, are just clever ways of making them talk.

## ARP: from IP address to MAC address

### Two addresses, one send

Remember the two levels. To deliver a frame on a local network, the switch needs a **MAC address**. But when you type `ping 192.168.0.2`, you give an **IP address**. Between the two, a translator is missing.

That translator is **ARP** (*Address Resolution Protocol*). It does just one thing: answer the question "what is the MAC address of the machine with such-and-such IP address, on my network?". ARP was born in 1982, and it has hardly changed since.

### The question to everyone, the answer to one

The machine that's searching doesn't know who to ask. So it shouts across the room. It sends an **ARP request** to the broadcast MAC address, `ff:ff:ff:ff:ff:ff`. The switch copies it to all its ports, and every machine on the network receives it:

> "Who has address 192.168.0.2? Reply to 192.168.0.1, whose card is 08:00:27:3c:11:0a."

Every machine reads the question. Those that don't have 192.168.0.2 ignore it. The one that does replies, but **only to the one that asked**, straight to its MAC, since it now knows it:

> "192.168.0.2 is me. My card is 08:00:27:00:68:8a."

The ARP message travels directly in an Ethernet frame, with type `0x0806`. There's no IP header: ARP works just beneath. It's only 28 bytes:

@bande Hardware type: Ethernet:2 | Protocol type: IPv4:2 | Address lengths: 6 and 4:2 | Operation: question or answer:2 | Sender's MAC:2 | Sender's IP:3 | MAC sought (empty):2 | IP sought:3

See it for real. Sèna (192.168.0.1) talks to Codjo (192.168.0.2), while `tcpdump` listens. Before the ping, her ARP cache is empty. Afterwards, it holds Codjo's card.

@labo simple vue=reseau node=a titre="An ARP question, for real"
a: ip neigh => Sèna's ARP cache: empty for now
a: tcpdump -n -c 2 arp & sleep 0.1; ping -c 1 192.168.0.2 => the question to all, then the answer
a: ip neigh => Codjo's card is now known

### The ARP cache

Asking the question for every packet would be wasteful: the network would drown in broadcasts. So each machine keeps the answers in a **cache**, the neighbour table. On Linux, `ip neigh` shows it. On Windows, it's `arp -a`, or `Get-NetNeighbor` in PowerShell.

Each entry has a state, and those states tell a story:

| State | What it means |
| REACHABLE | The neighbour was seen recently. It's trusted. |
| STALE | No news for a while (about 30 seconds). The entry is kept, but will be checked at the next send. |
| DELAY, PROBE | Check in progress: a question is sent again, straight to its MAC. |
| INCOMPLETE | Question asked, no answer yet. |
| FAILED | Three questions, no answer. The machine isn't there. |
| PERMANENT | Entry written by hand. It never changes. |

When an entry ends up **FAILED**, the waiting packets are thrown away, and you see `Destination Host Unreachable` appear. That's the answer to a puzzle from the previous lesson: this message means "the route was fine, but nobody answered the ARP question at the end of the path".

### Gratuitous ARP and duplicate detection

There's a strange form of ARP: the machine asks the question **about its own address**. It's called **gratuitous ARP**. It's used for two things:

- **announcing**: "192.168.0.50 is me, update your caches". That's what a standby server does when it takes over the address of a server that's failed;
- **checking**: before using an address, the machine asks whether anyone already has it. If someone answers, there's an address conflict. Windows then says "Windows has detected an IP address conflict".

The `arping` tool asks ARP questions by hand. With `-D`, it does this duplicate detection. The question goes out with address 0.0.0.0, as if the machine had no address yet.

@labo maison vue=reseau node=moi titre="Asking the ARP question by hand"
moi: arping -c 2 192.168.0.254 => the box answers, even if it refused pings
moi: arping -D -c 1 192.168.0.51 => is 192.168.0.51 already taken? Yes: someone answers
moi: arping -D -c 1 192.168.0.77 => and 192.168.0.77? Nobody: it's free

ii `arping` has another advantage: a firewall can block ping, but a machine can't refuse to answer ARP without cutting itself off the network. It's the ideal tool for finding out whether a machine is **really** switched on, on your local network.

## A complete journey, in slow motion

You now have all the pieces. Let's follow a single ping, from Sèna (192.168.0.1) to Yao (192.168.1.2), on the other side of the router Ouémé. Run it in the cutaway view, then read the steps.

@labo simple vue=coupe node=a titre="A ping between two networks, in slow motion"
a: ping -c 1 192.168.1.2 => follow it step by step with the text below
r1: ip neigh => Ouémé has learnt two cards: Sèna's and Yao's

**1. Sèna decides.** 192.168.1.2 isn't on her network: the AND with her /24 mask gives 192.168.1.0, not 192.168.0.0. Her routing table says: go through 192.168.0.254. She asks for Ouémé's MAC with ARP, then builds this frame:

@bande Destination MAC: Ouémé:2 | Source MAC: Sèna:2 | Type IPv4:2 | Source IP 192.168.0.1:3 | Destination IP 192.168.1.2:3 | TTL 64:3 | Ping question:3 | CRC:2

**2. The switch Ganhi delivers.** It reads the destination MAC, finds Ouémé's port in its table, and sends the frame there. It doesn't look at the IP address: that's not its job.

**3. Ouémé routes.** It sees its own MAC as the destination, so it accepts the frame and opens it. The destination IP isn't its own: it has to pass it on. It takes 1 off the TTL (64 becomes 63). In its table, 192.168.1.0/24 is on its card eth1. It asks for Yao's MAC with ARP, then builds a **new** frame:

@bande Destination MAC: Yao:2 | Source MAC: Ouémé (eth1):2 | Type IPv4:2 | Source IP 192.168.0.1:3 | Destination IP 192.168.1.2:3 | TTL 63:3 | Ping question:3 | CRC:2

Compare the two frames. Both MACs have changed. The IPs haven't moved. Only the TTL has gone down.

**4. The switch Dantokpa delivers** the frame to Yao.

**5. Yao answers.** The MAC is his, so is the IP: the packet is for him. He hands it to ICMP, which builds the reply. To send it back to 192.168.0.1, which isn't on his network, Yao goes through his gateway, Ouémé. He already knows its MAC: Ouémé put it in its ARP question at step 3, and Yao remembered it in passing. The whole story starts again, in the other direction.

ii Remember this little detail from step 5: when a machine receives an ARP question meant for it, it takes the opportunity to note the asker's address. That saves a second question for the reply.

## The impostor: when ARP gets fooled

ARP was designed in 1982, for networks where everyone trusted each other. It has one huge flaw: **it checks nothing**. A machine that receives an ARP reply believes it, even if it asked for nothing, and even if the reply is false.

So an attacker plugged into the same network can send Ama this lie: "192.168.0.3 is my card". Ama updates her cache. From now on, everything she sends to Koffi goes to the attacker. If he does the same with Koffi, he puts himself **in the middle** of their conversation, without either of them noticing. That's **ARP cache poisoning**, the way in for the **man-in-the-middle** attack.

xx [Only on your own networks] The exercise that follows takes place on a simulated network, to understand the attack and know how to recognise it. Intercepting other people's communications on a real network is an offence, in Benin, in France and almost everywhere else, even "just to see".

@tp arp

### Protecting yourself, in 2026

The good news is that this attack pays off far less than it used to.

- **Encryption is everywhere.** In 2026, almost the whole Web goes through HTTPS. The attacker sees the packets go by, but can neither read nor modify them without the browser screaming. They can still see who you're talking to, but no longer what you're saying.
- **Company switches check.** The *Dynamic ARP Inspection* feature compares each ARP reply against the list of addresses handed out by the DHCP server. Lies are thrown out at the port.
- **Wi-Fi isolates.** On a well-configured public network, client isolation stops devices from talking to each other.
- **For critical machines**, a fixed ARP entry (`arp -s`, or `ip neigh add … nud permanent`) can't be changed by a message.
- **To keep watch**, tools like `arpwatch` flag any MAC that changes for the same address.

## NDP: ARP, IPv6 edition

IPv6 doesn't use ARP. It replaces it with **NDP** (*Neighbor Discovery Protocol*), which does the same job and several others. NDP isn't a separate protocol: it's a set of **ICMPv6** messages, carried in IPv6 packets.

| Message | ICMPv6 type | Role |
| Router Solicitation (RS) | 133 | "Is there a router here?" |
| Router Advertisement (RA) | 134 | "I'm the router, here's the network's prefix." This is what makes SLAAC possible. |
| Neighbour Solicitation (NS) | 135 | "Who has this IPv6 address?" The equivalent of the ARP question. |
| Neighbour Advertisement (NA) | 136 | "It's me, here's my MAC." The equivalent of the ARP reply. |
| Redirect | 137 | "For this destination, there's a better router." |

The big difference is that the question is **not broadcast to everyone**. IPv6 has no broadcast. The question goes to a **multicast** group built from the last 24 bits of the address being sought: the "solicited-node multicast" address. To look for `2001:db8:1::a00:27ff:fe00:688a`, you write to `ff02::1:ff00:688a`. Only machines whose address ends in those 24 bits listen to that group, which is almost always just one. The others aren't even disturbed.

NDP is also used for **duplicate address detection** (DAD). Before using an address it has just made, a machine sends a solicitation for that address. If someone answers, it picks another.

The `rdisc6` and `ndisc6` tools ask these questions by hand: `rdisc6` solicits the router, `ndisc6` looks for a neighbour. They're the IPv6 equivalent of `arping`.

@labo ipv6 vue=coupe node=pc1 titre="NDP: looking for a neighbour in IPv6"
pc1: ip -6 neigh => the IPv6 neighbour table: empty
pc1: rdisc6 eth0 => router solicitation (RS), and its advertisement (RA) in return
pc1: ndisc6 fe80::a00:27ff:fe00:a704 eth0 => neighbour solicitation (NS) to the router, and its reply (NA)
pc1: ip -6 neigh => the router is now in the table

!! [The same weaknesses as ARP] NDP checks replies no more than ARP does. An attacker can pose as a neighbour, or worse, as the router, by sending fake RA advertisements. Company switches have a dedicated protection, *RA Guard*, which only allows router advertisements on the real router's port.

## ICMP: the network's messaging service

IP is a "best effort" protocol: it tries to deliver, but promises nothing, and tells nobody when it fails. If a router throws a packet away, the sender would wait forever. Someone has to report problems. That's the role of **ICMP** (*Internet Control Message Protocol*).

ICMP travels **inside** IP packets (the Protocol field is 1). But it's still filed under layer 3, because it serves IP: it doesn't carry an application's data.

An ICMP message has two main fields: a **type**, which says what it's about, and a **code**, which gives details. Here are the ones to know:

| Type | Code | Name | When? |
| 8 | 0 | Echo Request | `ping`'s question. |
| 0 | 0 | Echo Reply | Its answer. |
| 3 | 0 | Net Unreachable | A router has no route to that network. |
| 3 | 1 | Host Unreachable | The route is fine, but the final machine doesn't answer ARP. |
| 3 | 3 | Port Unreachable | The machine is there, but no program is listening on that UDP port. |
| 3 | 4 | Fragmentation Needed | Packet too big for a link, and cutting it up is forbidden. |
| 3 | 13 | Administratively Prohibited | A firewall said no, and says so politely. |
| 5 | 0 or 1 | Redirect | "There's a better router than me for this destination." |
| 11 | 0 | Time Exceeded | The TTL reached 0 on the way. |

An ICMP error message always contains **the start of the packet that caused the problem**: its IP header and its first 8 bytes. That's how the sender knows which question failed. And there's a rule of politeness: you **never** send an ICMP error about another ICMP error, or two machines could send each other errors forever.

In IPv6, ICMPv6 uses the same ideas with different numbers: 128 and 129 for echo, 1 for "destination unreachable", 2 for "packet too big", 3 for "time exceeded".

Cause three different failures, and read who answers and what they say:

@labo simple vue=reseau node=a titre="Three ways of not getting there"
a: ping -c 1 192.168.1.99 => nobody has this address: Host Unreachable
a: ping -c 1 8.8.8.8 => Ouémé has no route to this network: Net Unreachable
a: traceroute -n -q 1 192.168.1.1 => the TTL that expires, then a closed port on arrival

Notice where the error messages come from: `From 192.168.0.254`. It's not the destination answering, since it's unreachable. It's the router that spotted the problem.

### Redirect: "there's a shorter way"

A curious case. Akouvi (192.168.1.1) wants to reach Fifamè (10.0.1.2). Her only gateway is Ouémé. But Ouémé, looking at its table, sees that the best path goes through Zou, which is **on the same network as Akouvi**. It passes on the first packet, then tells Akouvi: "next time, go straight through Zou". That's a **Redirect** message, type 5.

@labo quatre vue=reseau node=b titre="“There’s a shorter way!”"
b: ping -c 2 10.0.1.2 => Ouémé passes it on, then sends a redirect
b: ip route get 10.0.1.2 => Akouvi took the advice: she now goes through Zou

ii An attacker could also send fake redirects to divert traffic. That's why servers often ignore them (`net.ipv4.conf.all.accept_redirects=0`). Routers never accept them.

## ping, in detail

`ping` sends Echo Requests and waits for Echo Replies. It's the simplest tool in the world, and yet it says a lot when you know how to read it.

```
64 bytes from 203.0.113.6: icmp_seq=1 ttl=60 time=19.8 ms
```

- **64 bytes**: the size of the reply, 56 bytes of data plus 8 of ICMP header;
- **icmp_seq=1**: the question's number. A gap in the sequence (1, 2, 4…) means a reply got lost;
- **ttl=60**: the TTL remaining **in the reply**. The server started from 64, so the reply crossed 4 routers. A TTL close to 128 often gives away a Windows machine, close to 255 a network device;
- **time=19.8 ms**: the round-trip time.

The most useful options, which differ between Linux and Windows:

| To… | Linux | Windows |
| Send N questions | `-c N` | `-n N` |
| Choose the data size | `-s 1400` | `-l 1400` |
| Choose the starting TTL | `-t 5` | `-i 5` |
| Forbid fragmentation (DF bit) | `-M do` | `-f` |
| Wait at most N seconds for the reply | `-W N` | `-w` in milliseconds |
| Force IPv4 or IPv6 | `-4`, `-6` | `-4`, `-6` |
| Endless ping | by default, Ctrl+C to stop | `-t` |

ee [A failed ping proves nothing] Many machines don't answer ping: Windows blocks it by default, and so do lots of servers and routers. A machine can work perfectly well while ignoring your pings. To know whether a **service** is answering, test its port: `nc -zv server 443` on Linux, `Test-NetConnection server -Port 443` on Windows.

## traceroute, mtr and tracepath: seeing the path

### The TTL trick

`traceroute` mischievously hijacks the TTL. It sends a first packet with a TTL of 1. The first router receives it, takes off 1, hits 0, throws the packet away and sends back a **Time Exceeded** message… signed with its address. There's the first router unmasked. Then traceroute starts again with a TTL of 2, which unmasks the second router. And so on, all the way to the destination.

Depending on the system, the probe isn't the same:

- on **Linux**, `traceroute` sends **UDP** packets to unlikely ports (33434 and up). On arrival, no program is listening on those ports, and the destination answers "port unreachable" (type 3, code 3): that's the signal you've arrived;
- on **Windows**, `tracert` sends **Echo Requests**, and arrival is signalled by an Echo Reply. On Linux, the `-I` option does the same;
- when a firewall blocks all that, `traceroute -T -p 443` probes with the start of TCP connections to the web port, which get through almost everywhere.

Each step is probed three times, hence the three times per line. A star `*` means "no answer to this probe". A line of three stars in the middle of a path that works is **not** a failure: that router has simply chosen not to answer probes.

@labo maison vue=reseau node=moi titre="Killing packets to see the path"
moi: traceroute -n -q 1 www.reseau.fr => one probe per step: five steps to the server
moi: ping -c 1 -t 3 www.reseau.fr => the same thing by hand: with a TTL of 3, the packet dies at the third router
moi: apt install -y mtr => mtr isn't part of the base install
moi: mtr -r -n -c 5 www.reseau.fr => each step, measured five times: losses and times
moi: tracepath -n www.reseau.fr => no administrator rights needed, and with the maximum packet size (pmtu)

### mtr, the professionals' tool

`traceroute` takes a photo of the path. **`mtr`** makes a film of it: it probes each step continuously and keeps statistics, losses (`Loss%`), and average, best and worst times. It's the tool you'll be asked to run when you report a fault to an Internet provider. The `-r` option produces a report, to copy and paste into your message.

To read an mtr report, there's one rule: **a loss only counts if it continues to the end**. If step 3 shows 40% loss but steps 4, 5 and the destination show none, router 3 is simply slower to answer probes, because it has better things to do: routing. If the loss starts at step 3 and carries on to the destination, the problem really is there.

### Reading a path like a detective

- **Rising times** are normal: each step is a little further away. A **sudden jump** (from 5 to 90 ms, for example) often shows a long cable, under the sea or to another continent.
- **The return trip** doesn't necessarily take the same path. The times shown are round trips, and slowness can come from the return path, which traceroute doesn't show.
- **Two addresses alternating**, over and over, give away a **routing loop**.
- **Missing steps**: some operators' networks (MPLS) hide their internal routers. The path looks shorter than it is.

Your turn to create a loop, then fix it:

@tp ttl

## Don't block all ICMP

Some administrators, to "secure" things, block all ICMP on their firewall. It's a classic mistake, and it breaks things in very sneaky ways.

Here's why. When a packet that's too big reaches a smaller link (a VPN tunnel, for example), and the DF bit forbids cutting it up, the router throws it away and sends back a **Fragmentation Needed** message (type 3, code 4), with the size that will fit. The sender then shrinks its packets. This mechanism is called **Path MTU Discovery**. Block ICMP, and the sender never gets the message. It sends the same oversized packet, again and again.

The symptoms are typical, and baffling: ping works (its packets are small), the connection opens, but web pages stay half blank, or an SSH session freezes as soon as a fairly full screen is displayed. This is called an **MTU black hole**.

You can find the maximum size yourself with `ping -M do -s`. 1472 bytes of data, plus 8 of ICMP, plus 20 of IP, make exactly 1500, Ethernet's MTU:

@labo maison vue=reseau node=moi titre="Finding a packet's maximum size"
moi: ping -c 1 -M do -s 1472 www.reseau.fr => 1500 bytes in all: it just fits
moi: ping -c 1 -M do -s 1600 www.reseau.fr => too big, and no cutting allowed: refused before it even leaves

!! [In IPv6, ICMPv6 is vital] Without ICMPv6 there's no NDP, so no neighbours and no router. And since IPv6 routers never fragment packets, the "Packet Too Big" message is essential. A well-configured firewall can **rate-limit** pings, but it lets through ICMP "destination unreachable", "time exceeded" and "packet too big".

## Key points

- **ARP** translates an IPv4 address into a MAC address: a question broadcast to all, an answer sent to one, and a cache to remember it.
- `Destination Host Unreachable` means: the ARP question went unanswered at the end of the path.
- ARP believes whatever it's told: that's the door for the man in the middle. Encryption and switches that check are the real defences.
- **NDP** does ARP's job in IPv6, with ICMPv6 messages sent by multicast, and much more: router advertisements, duplicate detection.
- **ICMP** reports errors: network or host unreachable, TTL expired, packet too big, redirect. The message comes from whoever spotted the problem.
- `ping` tests the round trip, `traceroute` reveals the path thanks to the TTL, `mtr` measures losses step by step, `tracepath` finds the maximum packet size.
- Blocking all ICMP creates sneaky failures. In IPv6, it's flatly forbidden.

@quiz
? Which MAC address is an ARP question sent to?
- The router's MAC address
+ ff:ff:ff:ff:ff:ff, broadcast
- The MAC address of the machine being sought
= Nobody knows the MAC being sought yet: that's the whole question. So you ask everyone.
? A ping shows `From 192.168.0.254 icmp_seq=1 Destination Host Unreachable`. What happened?
- Your machine has no route
+ The router 192.168.0.254 asked for the destination's MAC with ARP, and nobody answered
- The destination refused the ping
= The router had a route, but at the end of the path the final machine didn't answer the ARP question.
? How does traceroute discover the third router on a path?
- It pings it
- It reads its routing table
+ It sends a packet with a TTL of 3, and that router sends back a Time Exceeded message
= The packet dies at the third router, which signs its error message with its address.
? An mtr report shows 60% loss at step 4, and 0% at steps 5, 6 and the destination. What should you conclude?
+ Nothing serious: router 4 is slower to answer probes, but it passes traffic through fine
- Router 4 loses 60% of packets
- The destination is down
= If traffic crossing router 4 arrives further on, the router is doing its job. A real loss carries on to the end.
? In IPv6, who is a neighbour solicitation (NS) sent to?
- ff:ff:ff:ff:ff:ff, as with ARP
+ A multicast address built from the end of the address being sought
- The router, which passes it on
= IPv6 has no broadcast. The "solicited-node multicast" group is only listened to by machines whose address ends the same way.
? Pinging a site works, but its pages stay half blank. The firewall blocks all ICMP. What's the likely cause?
- DNS
+ "Fragmentation Needed" messages are blocked, and big packets vanish into an MTU black hole
- The TTL is too short
= Small packets get through, big ones are dropped on the way, and the sender is never told.

@projet titre="The network's messengers" questions=5 tp=arp,ttl
