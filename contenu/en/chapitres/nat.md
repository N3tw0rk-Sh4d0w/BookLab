# NAT, CGNAT and port forwarding

résumé: How a single public address serves a whole household, how you open a door to a server, why that door sometimes stays shut with providers that share their addresses, and what protects the home once IPv6 makes NAT pointless.

Count the devices connected at Sèna's place:
- two computers and three phones;
- the TV, the front-door camera and her little brother's games console.

That's eight machines talking to the Internet, often at the same time. Yet her Internet provider gave her only **one** public IPv4 address, and it's the router, Sô, that holds it. How do eight machines share one address? And when Sèna sets up a small server to show her photos to the family, how will someone outside reach it?

The answer comes down to three letters: **NAT**, for *Network Address Translation*. Your router does thousands of these a day without a word. This lesson opens the box, and you'll do its job by hand.

!! [Before you start] You need to know what a private address is (lesson [IPv4 addresses](#/livre/couche3)), and what a port is, with the difference between TCP and UDP (lesson [Ports, UDP and TCP](#/livre/couche4)). NAT plays with both.

## The great address shortage

An IPv4 address fits in 32 bits. That's 2³², a little under 4.3 billion combinations. A good chunk of them is reserved on top of that: multicast, test addresses, loopback, private blocks. Fewer than 3.7 billion are left to use.

In 1981, when IPv4 was born, that was enormous: the Internet linked a few hundred computers. Today there are more than eight billion people, and far more connected devices. The sums don't add up.

Addresses are handed out in a cascade:
- IANA, the body that manages the world's pool, gives large blocks to five regional registries;
- those registries share them out among providers;
- providers, in turn, assign them to their customers.

In February 2011, IANA handed out its very last blocks. Then the registries ran out one by one: Asia as early as 2011, Europe and the Americas after that. AFRINIC, Africa's registry, which came to the Internet later, held out longer. Today it only hands out crumbs, under strict conditions.

An IPv4 address has become a commodity. Companies resell them to each other, for a few dozen dollars apiece. A provider with a million customers can't buy a million addresses.

ii [Two solutions, two eras] There is a real solution to the shortage: **IPv6**, which offers 2¹²⁸ addresses, more than will ever be needed. But changing the whole Internet takes decades. In the meantime, a patch was invented: **private addresses**, combined with **NAT**. Meant to last a few years, that patch has held for thirty.

### Private addresses

In 1996, RFC 1918 set aside three blocks of addresses that anyone can use at home, without asking anybody:

| Block | Range | Where you meet it |
| --- | --- | --- |
| 10.0.0.0/8 | 10.0.0.0 to 10.255.255.255 | large companies, cloud, providers |
| 172.16.0.0/12 | 172.16.0.0 to 172.31.255.255 | container networks (Docker), companies |
| 192.168.0.0/16 | 192.168.0.0 to 192.168.255.255 | nearly every home router |

These addresses have two properties. First, anyone can reuse them: Sèna's home and her neighbour's both have a 192.168.0.1, with no conflict, because the two networks can't see each other. Second, **they never travel across the Internet**. No Internet router has a route to 192.168.0.0/16. A packet addressed there is dropped by the first provider router.

That second point creates a problem, and you're going to see it with your own eyes.

### A router that doesn't translate

Here is Sèna's network. Her PC has the private address 192.168.0.1. The router, Sô, has two interfaces: one on the home side (192.168.0.254), and one on the Internet side, with the public address 82.238.22.47. On the other side of the Internet, Bio has a machine at 217.70.184.38. In this network the router routes, but it doesn't translate yet. Sèna tries to reach Bio:

@labo nat vue=coupe node=pc1 titre="A router that routes without translating"
pc1: ping -c 1 -W 1 217.70.184.38 => the request reaches Bio, but the reply gets lost

Follow the packet in the "Cutaway" view. The request crosses the router and the Internet, and does reach Bio. Bio politely replies… to 192.168.0.1, the address written as the sender. The reply heads for Niger, the Internet router. Niger looks up 192.168.0.1 in its routing table and finds nothing. It drops the packet. Even if it had a route, which one would it pick? There are millions of 192.168.0.1s in the world.

The outward trip works, the return doesn't. So packets have to leave the house with a **public** address as the sender. It will be the router's.

## Address translation, step by step

The idea is simple. When a packet leaves the house, the router **erases the private source address and writes its own** in its place. Bio sees a packet arrive from 82.238.22.47, a reachable address, and replies to it. The reply comes back to the router. The router then has to do the reverse: put the right private address back as the destination, and deliver the packet to the right device.

But how does the router know who to hand the reply to? Eight devices are talking at once, and every reply arrives at the same address. To keep track, it keeps a **translation table**: for each connection going out, it notes who opened it, and under which number it sent it out. That number is the **port**. That's where NAT's real trick lies: it translates the address, and the port when needed.

Let's take an example. Sèna's PC opens a connection from its port 51000 to Bio's port 80. The router sends it out as 82.238.22.47:51000, and makes a note of it. At the same moment the phone opens a connection, by chance also from port 51000. The router can't reuse 82.238.22.47:51000, as the two replies would be impossible to tell apart. So it takes another port, 51001, and notes that line too. When a reply comes back to 82.238.22.47:51001, the matching line says "that's the phone, port 51000".

Play with the router. Send a packet out, then a second one with the same port, and watch the table fill up. Also try getting in from the Internet, with and without a forwarding rule. Keep the "Provider" setting for later in the lesson.

@anim nat

One address and one port make 65,535 possible connections per protocol and per remote host. That's plenty for a home, and even for a small business.

ii [A bit of vocabulary] The exact term for what a home router does is **NAPT** (*Network Address and Port Translation*), also called **PAT** or "dynamic NAT". In practice, everyone just says "NAT". On Linux, when you change the source, it's called **SNAT** (*source NAT*); **MASQUERADE** is a variant that automatically takes the address of the outgoing interface. When you change the destination, it's **DNAT**.

### Do the router's job

On Linux, NAT is handled by the kernel, in a part called **netfilter**. The `iptables` command gives it orders. A source translation rule goes in the `nat` table, at the moment the packet is about to leave: the `POSTROUTING` chain. A single line is enough to transform the router:

```
iptables -t nat -A POSTROUTING -o eth1 -j MASQUERADE
```

Read it from left to right: in the `nat` table (`-t nat`), append (`-A`) a rule to the `POSTROUTING` chain. It applies to any packet leaving through the `eth1` interface, the one facing the Internet (`-o eth1`). That packet must be "masqueraded" (`-j MASQUERADE`) behind that interface's address.

The translation table is called **conntrack** (*connection tracking*). The `conntrack -L` command displays it. Try it:

@labo nat vue=coupe node=box titre="The router translates"
box: iptables -t nat -A POSTROUTING -o eth1 -j MASQUERADE => one rule, and the router shares its address
pc1: ping -c 1 217.70.184.38 => this time, the reply comes back
pc1: curl -s http://217.70.184.38/ => a web page, along the same path
box: conntrack -L => the router's memory: each line has an outward trip and an expected return
visiteur: tail -n 2 /var/log/apache2/access.log => at Bio's end, who came by? 82.238.22.47, never 192.168.0.1

In the "Cutaway" view, watch layer 3 as it passes through the router: the source address changes on the way out, the destination address changes on the way back. Then read the output of `conntrack -L`. Each line has two halves:
- the first shows the packet as it left: from 192.168.0.1 to 217.70.184.38;
- the second shows the expected reply, which must come back to **82.238.22.47**.

If the second half were just the first one reversed, there would have been no translation. Here, the gap between the two is the NAT.

Bio's server log confirms it: it has never seen Sèna's address. As far as it's concerned, every visit from the house comes from the router.

xx [Forwarding must be switched on] By default a Linux machine doesn't relay packets from one interface to another. To turn it into a home router or a router, you also need `sysctl -w net.ipv4.ip_forward=1`. Here, Sô is already set up as a router. Without that setting your MASQUERADE rule would be useless: no packet would get from one interface to the other.

How long does the router keep a line? The number shown just after the protocol is a countdown, in seconds.
- For an established TCP connection, Linux waits five days of inactivity by default.
- For UDP, which has no connection, it waits 30 seconds, or two minutes if replies have gone through.

Home routers are often in more of a hurry, because their memory is small. That's why an idle SSH session sometimes drops on its own after a while: the router has forgotten the line. So programs send "keepalive" packets now and then, to keep it in memory.

ee [What about nftables?] Recent distributions use nftables, the successor to iptables. The same rule is written there as `nft add rule ip nat postrouting oifname "eth1" masquerade`, after creating the table and the chain. The firewall lesson will show you nftables in detail. The logic is the same: one rule, at the moment of leaving, that masks the source.

## Opening a door: port forwarding

NAT has a side effect. A line only enters the table when a packet **goes out**. A packet arriving from the Internet without having been asked for matches no line. The router doesn't know who to hand it to, and refuses it.

That's often what you want: nobody outside can touch the front-door camera. But Sèna has a web server, Ouidah, at 192.168.0.80, and she wants her family to be able to visit it. So a **permanent** line has to be added to the table by hand: "anything arriving on the router's port 80, give it to Ouidah, port 80".

That line changes the **destination**: it's DNAT. It goes in when the packet arrives, before the router chooses its route: the `PREROUTING` chain. That makes sense: the route depends on the destination, so it has to be changed beforehand.

```
iptables -t nat -A PREROUTING -i eth1 -p tcp --dport 80 -j DNAT --to-destination 192.168.0.80:80
```

Depending on the brand, home routers call it "port forwarding", "NAT/PAT", "virtual servers" or "port mapping". Behind the neat form, it's exactly that line.

@labo nat vue=echelle node=visiteur titre="Visiting Sèna's server from the Internet"
box: iptables -t nat -A POSTROUTING -o eth1 -j MASQUERADE => the router shares its address
visiteur: curl -m 3 http://82.238.22.47/ => nothing is set up for port 80: the router refuses
box: iptables -t nat -A PREROUTING -i eth1 -p tcp --dport 80 -j DNAT --to-destination 192.168.0.80:80 => the door opens towards Ouidah
visiteur: curl -s http://82.238.22.47/ => Ouidah's page, served through the router
box: iptables -t nat -L -n -v => the rules, with their counters
box: conntrack -L => Bio's line: the destination has been translated

In the last output, Bio's line reads the opposite way to Sèna's. The outward trip was aimed at 82.238.22.47, and the expected reply comes from 192.168.0.80. This time it's the destination that was translated.

Notice the counters in `iptables -L -v` too. In the `nat` table, only the **first** packet of each connection goes through the rules. The following ones are translated automatically, from the conntrack line. NAT decides once per connection, not once per packet.

Now it's your turn: configure the router from A to Z.

@tp nat

### What forwarding doesn't do

Port forwarding has limits you should know about.

- **One port, one machine.** The router's port 80 can only lead to one machine. If Sèna has two web servers, the second will have to make do with another port, for example 8080, or go through a "reverse proxy" that sorts visits by site name (you'll see this in the Web lesson).
- **A fixed address for the machine.** The rule targets 192.168.0.80. If the server gets a different address the next time it boots, the door leads nowhere. So its address is reserved in the router's DHCP server.
- **The door is open to the whole Internet.** Within minutes of opening it, bots come to test the port. They're looking for a weak password, out-of-date software. The server has to be up to date and properly configured.
- **From inside the house, the public address doesn't always work.** What happens if Sèna types 82.238.22.47 from her own PC? The packet goes up to the router, which has to translate it back inwards. Some routers do this (it's called *hairpinning*, or NAT loopback), others don't. The workaround is a DNS name that gives the private address inside.

xx [The router "DMZ"] Many home routers offer a "DMZ" or "exposed host" option. It sends **everything** that arrives unrequested, on every port, to a single machine. It's very handy for a fussy game, but the machine then becomes as exposed as if it were plugged straight into the Internet. Only turn this option on for equipment designed for it, and never for an everyday PC.

## When both sides are behind NAT

A video call between Sèna and her cousin in Lyon is a real puzzle: each one is behind her own router. Neither can "get in" at the other's, since both routers refuse what wasn't asked for. Yet the call works. How?

Applications use a set of techniques called **ICE** (RFC 8445), which relies on two kinds of servers:

1. **STUN**: each phone asks a server on the Internet "what address and port do you see me as?". That's how it discovers its own translation, for example 82.238.22.47:51001.
2. The two phones exchange these public addresses through the application's server. Then they send each other UDP packets **at the same time**. The packet leaving Sèna's place creates a line in her router. The packet arriving from Lyon then lands on that line, and gets through. This is called *hole punching*.
3. **TURN**: if that fails, both go through a relay server that forwards the whole stream. It always works, but it's slower and costs bandwidth.

Hole punching fails with the strictest NATs, called **symmetric**. These pick a different outgoing port for each remote host: the address discovered through STUN is then only valid for the STUN server itself. That's what games consoles measure when they report an open, moderate or strict "NAT type".

There are also protocols that let a program **ask the router itself** for a forwarding rule: UPnP, NAT-PMP and its successor PCP. A console or file-sharing software uses them to open its ports on its own. It's convenient, but malware can do the same. If nobody at home needs it, turn UPnP off on the router.

## CGNAT: when the provider shares too

Providers have the same problem as households, on a bigger scale: too many customers, not enough addresses. Their answer is the same. They no longer give each router a public address, but a **shared** one, and then translate a second time in their own equipment. This is called **CGNAT** (*Carrier-Grade NAT*), or NAT444, since IPv4 is translated twice.

For these intermediate addresses, a special block was reserved in 2012 by RFC 6598: **100.64.0.0/10**, from 100.64.0.0 to 100.127.255.255. It isn't "private" in the RFC 1918 sense, so as not to clash with home networks, but it doesn't travel across the Internet either.

This sharing is the norm on mobile networks. Your phone on 4G or 5G almost never has a public IPv4 address. It's also more and more common on fibre and ADSL, especially with newer providers.

Here's Sèna's network, with a provider that uses CGNAT:
- the router, Sô, now only has the address 100.64.0.47;
- Codjo, another customer of the same provider, is right next door, at 100.64.0.52;
- Sota, the provider's equipment, holds the public address 82.238.22.47, which it shares between the two of them.

@labo cgnat vue=reseau node=box titre="Two customers, a single address"
box: ip -br a => on the provider side, an address in 100.64: that's not a public address
pc1: curl -s http://217.70.184.38/ => Sèna goes out: two translations, first the router, then Sota
voisin: curl -s http://217.70.184.38/ => Codjo, another customer, goes out too
visiteur: tail -n 2 /var/log/apache2/access.log => at Bio's end: two visits, the same address
cgn: conntrack -L => the provider's table: Sèna and Codjo, side by side

In Bio's log, Sèna and Codjo have **the same address**. Nothing tells them apart, except the source port, which web servers almost never record. This has very concrete consequences:
- if Codjo gets banned from a site for abuse, Sèna can be banned along with him;
- some sites distrust this shared traffic and pile on the captchas;
- to trace a subscriber from an address, the provider needs the address, the port **and** the exact time. That's why the law often requires it to keep these logs.

Above all, there's port forwarding. Sèna can write the DNAT rule on her router, without a single mistake… and it will do nothing. Visitors from the Internet only know 82.238.22.47, Sota's address. Their packet reaches the provider, which has no line for it, and refuses it. The router never sees it go by.

How can you tell if you're behind CGNAT? Compare two addresses:
- the one the router shows on its status page, on the Internet side;
- the one websites see. A service like ifconfig.me gives it to you, with `curl ifconfig.me`.

If the two differ, or if the router's starts with 100.64 to 100.127 (sometimes 10.), you're behind a provider NAT.

The solutions, from the simplest to the most technical:

1. **IPv6.** If the provider offers IPv6, and it almost always does with CGNAT, every machine has a public address, with no translation. The server can be reached directly by every visitor who also has IPv6.
2. **Ask the provider for a public IPv4 address.** Some give one free on request, others charge for it as an option.
3. **A tunnel to a machine with a public address**: a small machine rented in a data centre, linked to the house by a VPN such as WireGuard. Visitors arrive at the rented machine, which forwards everything through the tunnel. That's how ready-made "tunnel" services work. You'll build it yourself in the VPN lesson.

ii [A world that's more and more IPv6] Some mobile providers go further. They no longer give phones **any** IPv4 at all, only IPv6. To reach sites that are still IPv4-only, their network translates from IPv6 to IPv4 (**NAT64**, with the help of a special DNS, **DNS64**). Applications notice nothing. Some fixed-line providers do the opposite: their routers only have IPv6, and IPv4 travels through a tunnel to the provider's CGNAT (that's **DS-Lite**). Either way, IPv4 becomes a fallback service, carried by IPv6.

## IPv6: no more NAT, but a firewall

With IPv6, each household gets a whole block from its provider, often a /56 or a /48. That's billions of billions of public addresses. Each device has its own. So there's no longer any reason to translate: the packet leaving Sèna's PC carries its real address, and the reply comes straight back to it. Everything becomes simple again, as in the early days of the Internet.

But a question comes up straight away. With IPv4, the front-door camera was "protected" by NAT: nobody could reach it without a forwarding rule. With IPv6 it has a public address. Can just anyone talk to it?

See what happens when Sèna's provider offers IPv6 and the router filters nothing:

@labo cgnat vue=coupe node=visiteur titre="IPv6 without a firewall: everything is open"
visiteur: curl -s http://[2001:db8:cafe::80]/ => Ouidah's site, reached directly, with no forwarding at all
visiteur: nc -zv -w 2 2001:db8:cafe::80 22 => SSH is open to the whole Internet too
box: ip6tables -L -n => no IPv6 rules: everything gets through

This is the key point of this lesson. **NAT was never a firewall.** It protected by accident, because it didn't know who to hand an unexpected packet to. What really protects is a clear rule: let through the replies to requests that left the house, and refuse the rest. That's a **stateful firewall**. It uses the same memory, conntrack, but translates nothing.

Every decent home router does exactly this for IPv6. Written with `ip6tables`, the IPv6 sibling of `iptables`, it comes to five lines, in this order:

```
ip6tables -A FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
ip6tables -A FORWARD -p ipv6-icmp -j ACCEPT
ip6tables -A FORWARD -i eth0 -j ACCEPT
ip6tables -A FORWARD -d 2001:db8:cafe::80 -p tcp --dport 80 -j ACCEPT
ip6tables -P FORWARD DROP
```

1. Replies to connections already known get through (ESTABLISHED and RELATED states).
2. ICMPv6 gets through. Never block it entirely: IPv6 needs it, for example to signal that a packet is too big (that message is called *Packet Too Big*).
3. Everything leaving the house (coming in on `eth0`, the home-side interface) gets through.
4. Only Ouidah's port 80 is open from outside. It's the IPv6 equivalent of port forwarding: you open, without translating anything.
5. Everything else is refused, by the default policy.

Go through the whole thing, from CGNAT to the IPv6 firewall:

@tp cgnat

xx [iptables doesn't see IPv6] `iptables` and `ip6tables` manage two separate sets of rules. A machine with both protocols that is only protected by `iptables` is wide open over IPv6. It's a classic mistake on servers. nftables solves this with an `inet` family, which covers both protocols at once.

ee [NAT exists in IPv6 too] There are IPv6-to-IPv6 translations (NAT66, NPTv6), useful in a few very particular cases, such as a site connected to two providers. For an ordinary home or business, they're not recommended. You'd lose everything IPv6 brings, for protection a firewall gives better.

## Key points

- IPv4 addresses are scarce. So homes use **private addresses** (10/8, 172.16/12, 192.168/16), which don't travel across the Internet.
- The router's **NAT** replaces the private source address with its public address, and changes the port if needed. It records each connection in a **table** (conntrack), so it can hand replies back to the right device.
- On Linux: `iptables -t nat -A POSTROUTING -o eth1 -j MASQUERADE` to share an address, and `conntrack -L` to read the table.
- **Port forwarding** (DNAT, PREROUTING chain) opens a door to a machine: one port, one machine, and a door open to the whole Internet.
- Applications get through NAT with **STUN**, **TURN** and **ICE**. UPnP lets programs open ports on their own: turn it off if you don't need it.
- With **CGNAT**, the provider translates a second time, with addresses in **100.64.0.0/10**. Several customers share one public address, and forwarding on the router no longer does anything.
- **IPv6** makes NAT pointless: every machine has a public address. What protects the home then is a **stateful firewall**, which lets replies through and refuses the rest.
- NAT is not a firewall. It protects by accident, and only over IPv4.

## Check yourself

@quiz
? Sèna's PC (192.168.0.1) pings a server on the Internet, through a router that routes without translating. What happens?
- The router refuses the ping
+ The request arrives, but the reply, addressed to 192.168.0.1, is dropped by the first Internet router
- Everything works, because the router knows the PC
= Private addresses have no route on the Internet. Without translation, the outward trip works and the return gets lost.
? Two devices in the house open a connection at the same time from the same source port, 51000. How does the router cope?
- It refuses the second connection
+ It sends the second one out under another port, and records the mapping in its table
- It mixes up the replies, and one of the two fails
= That's the role of ports in NAT: a single public address, but tens of thousands of ports to tell the connections apart.
? Which chain does a port forwarding rule (DNAT) go in, and why?
+ PREROUTING: the destination must change before the machine chooses the route
- POSTROUTING: the outgoing interface is known by then
- INPUT: the packet is meant for the router
= The route depends on the destination. So it has to be rewritten before the route is chosen. Source translation, on the other hand, happens in POSTROUTING.
? Sèna's router shows the address 100.72.14.9 on the Internet side, and forwarding port 80 doesn't work. Why?
- The forwarding rule is badly written
- Port 80 is forbidden for home users
+ The provider uses CGNAT: visitors arrive at its equipment, which has no line for them
= 100.64.0.0/10 is reserved for CGNAT. The only public address is the provider's, and the router never sees the visitors' packets.
? With IPv6, what stops a stranger from reaching the camera in the house?
- The router's NAT, as with IPv4
+ The router's stateful firewall, which only lets in replies to requests that went out
- Nothing, it can't be protected
= IPv6 doesn't need NAT, and NAT was never a firewall. Protection comes from an explicit rule: replies accepted, everything else refused.
? A video call between two homes behind NAT works. How do the two phones find each other?
- Each one's router automatically opens every port
+ They discover their public address through a STUN server, then send each other packets at the same time to "punch" through their NAT, with a TURN relay as a last resort
- They always go through the application's server
= That's the ICE method, used by every video-call app and by WebRTC in browsers.

@projet titre="Making a server reachable, with or without CGNAT" questions=5 tp=nat,cgnat
