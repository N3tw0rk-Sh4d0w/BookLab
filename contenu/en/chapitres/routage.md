# Routing

résumé: How a packet finds its way from network to network: the gateway, the routing table, the longest-prefix rule, and your first routers, set up by hand.

Picture a letter posted in Cotonou for a village near Natitingou. The postman who collects it doesn't know the way to the village, and doesn't need to. He knows just one thing: "everything heading north, I drop at the sorting office". The sorting office knows "Atacora, that's the Parakou lorry". In Parakou, someone knows which bush taxi goes up to Natitingou. And so on, right to the letterbox.

Nobody in that chain knows the whole route. Each one makes a **small local decision**: "who do I pass this letter to?". And yet the letter arrives.

The Internet works exactly like that. This lesson shows you how each machine makes that decision, what's in its head (the **routing table**), and how you can change it yourself. By the end, you'll have connected two networks, then four, writing the routes by hand.

!! [Before you start] This lesson builds on the mask and on the "same network or not" calculation from the lesson [IPv4 addresses](#/livre/couche3). If that calculation still feels fuzzy, redo its exercise before carrying on: all of routing rests on it.

## The IP packet, the envelope that travels

Let's start with the thing that travels. At layer 3, the message is called a **packet** (also "datagram"). It's an envelope: a header, then the content.

The IPv4 header is at least **20 bytes**. Here are its fields, in the order they go down the cable:

@bande Version:3 | Header length:3 | DSCP / ECN:3 | Total length:3 | Identification:3 | Flags and offset:3 | TTL:3 | Protocol:3 | Checksum:3 | Source IP:3 | Destination IP:3 | Data:4

You don't need to remember all of it. Here's what each field does, in one sentence:

| Field | Size | What it's for |
| Version | 4 bits | 4 for IPv4. A router knows straight away which grammar to read. |
| Header length | 4 bits | The size of the header, almost always 20 bytes. |
| DSCP / ECN | 1 byte | The packet's priority (voice goes before a download), and a congestion signal. |
| Total length | 2 bytes | The size of the whole packet, 65,535 bytes at most. |
| Identification, flags, offset | 4 bytes | For gluing back together a packet that was too big and got cut into pieces on the way. |
| **TTL** | 1 byte | The lifetime: every router takes off 1, and the packet dies at 0. |
| Protocol | 1 byte | What's inside: 1 for ICMP, 6 for TCP, 17 for UDP. |
| Checksum | 2 bytes | To check the header hasn't been damaged. |
| **Source IP** | 4 bytes | Who's sending. |
| **Destination IP** | 4 bytes | To whom. This is **the** field used for routing. |

The **TTL** (*Time To Live*) deserves a word. If two badly configured routers kept sending a packet back to each other, it would go round in circles forever and end up clogging the network. Thanks to the TTL, it dies after a few dozen hops. Linux starts at 64, Windows at 128. You'll kill packets on purpose in the next lesson.

### The envelope inside the envelope

An IP packet never travels naked on a cable. To cross a stretch, it's slipped into a layer 2 **frame**, with MAC addresses. Then, under the frame, there are bits on a wire or waves in the air. That's **encapsulation**: each layer adds its header around what the layer above gives it.

@anim encaps

Remember this well: **the frame changes at every stretch, the packet stays the same**. When a router receives a frame, it throws away the Ethernet envelope, looks at the packet, then slips it into a **new** frame for the next stretch. The packet keeps its IP addresses from end to end. The only things that change on the way are the TTL, which drops by 1, and the checksum, recalculated because of the TTL.

ii Address translation (NAT), which your box does, is the exception: it rewrites the source address on the way through. You'll see it in level 3. For now, just remember the rule with no exceptions.

Open up a real packet. Click the ping line in the list: you'll see the Ethernet frame, then the IP packet with its TTL and Protocol field, then the ICMP message inside.

@labo maison vue=trame node=moi titre="Inside a packet"
moi: ping -c 1 www.reseau.fr => a single round trip, to open layer by layer

ii Wireshark, the tool every professional uses, shows packets in exactly this way: the list at the top, the layers in the middle, the bytes at the bottom. If you can read this lab, you can read Wireshark.

## The big question: directly, or through a router?

Every time a machine wants to send a packet, it asks itself a single question: **is the destination on my network?**

To answer, it does the calculation you know: a logical AND between the destination address and its own mask. If the result is its network's address, the destination is a neighbour.

- **Yes, it's a neighbour.** The machine talks to it directly. It asks for its MAC with ARP, then sends it the frame.
- **No, it's somewhere else.** The machine looks in its routing table to see which **router** should handle it. It asks for that router's MAC with ARP, then sends it the frame.

Here's the point almost everyone misses at first. In the second case, what goes in the frame and in the packet? Take your PC (192.168.0.50) writing to the reseau.fr web server (203.0.113.6), through the box (192.168.0.254):

@bande Destination MAC: the box:2 | Source MAC: your PC:2 | Type 0x0800:2 | Source IP 192.168.0.50:3 | Destination IP 203.0.113.6:3 | Data:7 | CRC:2

The destination **MAC** is the box's, the next stretch. The destination **IP** is the server's, the final goal. The box's IP address, 192.168.0.254, **appears nowhere** in the packet. It was only used for one thing: asking for its MAC with ARP.

ee [A very common mistake] "The packet is addressed to the router." No: the **frame** is addressed to the router, the **packet** is addressed to the final destination. The two addresses don't play the same role. The MAC says "who I'm handing the parcel to now", the IP says "who the parcel is for".

## The routing table

Where does the machine find the right router's name? In its **routing table**. It's a list of lines that all say the same thing: "to get to such-and-such network, go through such-and-such router, out of such-and-such card".

Your PC at home has one, and it's tiny:

```
default via 192.168.0.254 dev eth0 proto dhcp
192.168.0.0/24 dev eth0 proto kernel scope link src 192.168.0.50
```

Two lines are enough to reach the whole world:

- **192.168.0.0/24 dev eth0**: the home network is directly on card eth0. No router for those addresses: you talk to them directly. The kernel added this line on its own, as soon as the card got its address (`proto kernel`).
- **default via 192.168.0.254**: for **everything else**, go through the box. This line came with the address, via DHCP (`proto dhcp`).

Go and look at it. The `ip route get` command is precious: it asks the kernel which line it would use for a specific address, without sending anything.

@labo maison vue=reseau node=moi titre="Your PC's routing table"
moi: ip route => the whole table: two lines
moi: ip route get 203.0.113.6 => for the web server: via the box
moi: ip route get 192.168.0.60 => for an address in the house: directly

On Windows, the same table can be shown two ways. `route print` is the old cmd.exe command, very wordy. `Get-NetRoute` is its PowerShell version, cleaner. And `Test-NetConnection -TraceRoute` shows the path actually taken.

@labo maison vue=reseau node=win titre="The same table, as Windows sees it"
win: route print => the cmd.exe version, with its two tables, IPv4 and IPv6
win: powershell Get-NetRoute -AddressFamily IPv4 => the PowerShell version
win: powershell Test-NetConnection www.reseau.fr -TraceRoute => and the path, router by router

ii In `route print`, Windows writes "On-link" where Linux writes `scope link`: the network is directly on the card. And the default route is written 0.0.0.0 with mask 0.0.0.0. That's the same thing as `default` or `0.0.0.0/0`.

## The longest prefix wins

In a real table, several lines can match the same destination. Take a company router's table:

| Network | Next router |
| 0.0.0.0/0 | 82.238.22.1 (the Internet provider) |
| 10.0.0.0/8 | 10.255.0.1 (head office) |
| 10.20.0.0/16 | 10.255.0.2 (the Porto-Novo branch) |
| 10.20.5.0/24 | 10.255.0.3 (the branch's lab) |

A packet arrives for **10.20.5.9**. Four lines contain it: the default route contains everything, and 10.20.5.9 is indeed within 10.0.0.0/8, 10.20.0.0/16 and 10.20.5.0/24. Which one to choose?

The rule is simple: **take the most precise line**, the one with the longest prefix. Here, the /24. The packet goes to the lab. That's the **longest prefix match** rule. The order of lines in the table doesn't matter at all.

It makes sense: a /24 route covers 256 addresses, a /8 route covers 16 million. Whoever wrote the precise line knew more. We listen to them.

cc [Your turn] With the same table, where does a packet for 10.20.9.1 go? For 10.99.0.1? For 8.8.8.8? Answers: 10.20.9.1 isn't in 10.20.5.0/24, but it is in 10.20.0.0/16, so it goes to the branch. 10.99.0.1 is only in 10.0.0.0/8: it goes to head office. 8.8.8.8 only matches the default route: it goes to the provider.

Try it with the table of the router Ouémé, which you'll meet again further down. Type a destination: the animation shows which lines match, and which one wins.

@anim routes

And if two lines have exactly the same prefix? Then you look at the **metric**, a cost: the lowest wins. That's what happens when a laptop is connected by cable **and** by Wi-Fi. It has two default routes, and the wired card has a lower metric (100 against 600 on Linux), so that's the one used. If the costs are equal too, some routers share traffic between the two paths: that's **ECMP** (*Equal-Cost Multi-Path*), widely used in data centres.

## The default gateway

Why does your PC have only two lines, when the Internet has tens of thousands of networks?

In 2026, the Internet's full routing table exceeds **a million IPv4 prefixes**, and more than **two hundred thousand IPv6 prefixes**. Your PC has no reason to know all that. It just needs to know its way out. The default route means: "I don't know, ask the box". The box says the same thing to its Internet provider. The provider eventually talks to routers that really do know everything.

Those routers, at the heart of the Internet, have **no** default route. They can't "ask someone else": they are the someone else. Specialists call this area the *default-free zone*.

!! [The gateway must be a neighbour] The gateway is necessarily on a network the machine is already plugged into. It makes sense: to hand it the frame you need its MAC, so you must be able to ask it the ARP question directly. In fact Linux refuses `ip route add default via 10.9.9.9` if 10.9.9.9 isn't on any of its cards: "Nexthop has invalid gateway".

## What exactly is a router?

A router is a machine with **several network cards**, each plugged into a different network, that agrees to **pass** packets from one to another. That's all. A Linux PC with two cards becomes a router as soon as you turn on a single setting: `net.ipv4.ip_forward=1`. By default, an ordinary machine throws away packets that aren't for it. That's deliberate: a PC isn't meant to be a thoroughfare.

Your box is a router, but not only that. In the same casing there's often:

- a **router**, between the home network and the provider's;
- a four-port **switch**;
- a **Wi-Fi access point**;
- a **DHCP** server, handing out addresses;
- a **DNS** relay;
- **NAT** and a firewall.

@photo routeur-console | A company router. The light blue cable is a console cable: you plug it in when the network stops responding, to talk to the router without going through the network

Operators' routers, on the other hand, are specialised machines. They decide in a few nanoseconds, thanks to dedicated chips, and they have hundreds of 100 or 400 Gbit/s ports. But the principle is exactly the same as for your Linux PC.

Here's what a router does, for every packet:

1. It receives the frame, checks its CRC, and takes the packet out.
2. It looks at the destination IP. If it's itself, it keeps the packet.
3. Otherwise, it takes 1 off the TTL. If the TTL drops to 0, it throws the packet away and warns the sender with an ICMP message.
4. It looks for the best line in its table: the longest prefix.
5. It asks, with ARP, for the MAC of the next router, or of the destination if it's on one of its own networks.
6. It builds a new frame and sends it out of the right card.

Watch a real router at work. The router Ouémé connects Sèna and Codjo's network (192.168.0.0/24) to Afi and Yao's (192.168.1.0/24).

@labo simple vue=reseau titre="A router between two networks"
a: ping -c 2 192.168.1.1 => Sèna reaches Afi, on the other side of the router
a: ip neigh => in Sèna's cache: the router's MAC, not Afi's
r1: ip route => Ouémé knows its two networks without being told anything
a: traceroute -n 192.168.1.1 => two steps: the router, then Afi

Sèna's ARP cache is revealing. She talked to Afi, but she doesn't know Afi's MAC, and never needed it. She only knows Ouémé's. Afi is on another network: only Ouémé talks to her directly.

## Adding routes by hand

When the kernel doesn't know, you teach it. The modern command on Linux is `ip route`.

```
ip route add 10.0.0.0/24 via 192.168.0.253     # a route to a specific network
ip route add default via 192.168.0.254         # the default route
ip route replace default via 192.168.0.1       # replace the existing one
ip route del 10.0.0.0/24                       # remove one
```

ii The old command `route add -net 10.0.0.0 netmask 255.255.255.0 gw 192.168.0.253` still works in the simulator, and you'll come across it in old tutorials. It belongs to the net-tools package, which is no longer installed by default on recent distributions. Prefer `ip`.

On Windows, the equivalents are `route add 10.0.0.0 mask 255.255.255.0 192.168.0.253` in cmd.exe, and `New-NetRoute -DestinationPrefix 10.0.0.0/24 -NextHop 192.168.0.253 -InterfaceAlias Ethernet` in PowerShell.

xx [A route added by hand disappears on reboot] `ip route add` changes the table in memory, nothing more. For a route to survive, it has to be written into the system configuration. With NetworkManager: `nmcli connection modify "Wired connection 1" +ipv4.routes "10.0.0.0/24 192.168.0.253"`. On Ubuntu Server, in the netplan file, under `routes:` with `to:` and `via:`. With systemd-networkd, in a `[Route]` section. On Windows: `route -p add`.

### The golden rule: there, and back

Here's the number one cause of routing failures, for beginners and professionals alike. You add a route, the packet goes out fine, it arrives fine… and you never get an answer.

Why? Because the answer is **another packet**, making the return trip, and it needs **its own routes**. The recipient has to know how to reach your network. So does every router on the way back. Nothing forces the return to take the same path as the outward trip, and often it doesn't.

!! [Carve this in stone] A conversation needs a route **there** and a route **back**. When a ping doesn't come back, always ask yourself two questions: "did the packet arrive?" and "does the machine at the other end know how to answer?".

Your turn. Three Debian machines, two networks, no routes, and a PC that isn't a router yet. You're going to transform it, meeting each error one after another.

@tp routage

## Summarising several networks in one line

In a bigger network, tables get longer. One trick keeps them short: **summarise** several neighbouring networks into a single, wider prefix. This is also called **aggregating**.

Take 192.168.0.0/24 and 192.168.1.0/24. In binary, their first 23 bits are identical. Only the 24th changes: 0 for the first, 1 for the second.

```
192.168.0.0   11000000.10101000.0000000|0.00000000
192.168.1.0   11000000.10101000.0000000|1.00000000
              <------ 23 bits in common ---->
```

So a single line, **192.168.0.0/23**, covers both networks, from 192.168.0.0 to 192.168.1.255. If both networks are behind the same router, one line is enough instead of two. The Internet holds together thanks to this principle: an operator announces one big block to the rest of the world, not each of its thousands of small networks.

And if one of the two networks is actually somewhere else? No problem, thanks to the longest-prefix rule. A more precise /24 line will always win over the /23 summary.

The next network has four routers, Ouémé, Mono, Zou and Couffo, and a way out to the Internet. Here the tables are already written. Look at Fifamè's: a /23 summarises Kodjo's and Akouvi's networks.

@labo quatre vue=reseau titre="Four routers, tables already written"
d: ip route => Fifamè: a /23 summarises two networks
r1: ip route => Ouémé: one precise route, then a default route
a: ip route get 10.0.0.1 => Kodjo has a special route to Dossou's network
a: traceroute -n 10.0.1.2 => from Kodjo to Fifamè: two routers crossed

Now you wipe everything and start again. All the routes added by hand are gone. Each router only knows its own networks, and it's up to you to write the rest, line by line. Take a sheet of paper and draw the diagram: that's what network engineers do.

@tp quatre

ii Four routers is already tedious by hand. An operator has thousands, and links that fail in the middle of the night. That's why routers can also **exchange their routes on their own**, with protocols like OSPF and BGP. That'll be the lesson [Dynamic routing](#/livre/routage-dynamique).

## IPv6 is the same

Good news: everything you've just learnt applies to IPv6. Same table, same longest-prefix rule, same command, just with `-6`:

```
ip -6 route
ip -6 route add 2001:db8:2::/64 via 2001:db8:1::1
```

Two practical differences are worth knowing:

- the default gateway is almost always an **fe80::** link-local address. The machine learns it on its own, by listening to the router's advertisements, without DHCP;
- there's no ARP: the router's MAC is obtained with NDP, which you'll see in the next lesson.

@labo ipv6 vue=reseau node=pc1 titre="The IPv6 table"
pc1: ip -6 route => before the advertisement: no default route
pc1: rdisc6 eth0 => the machine solicits the router, which announces itself
pc1: ip -6 route => a default route has appeared, via an fe80:: address

## When it doesn't work

The error message often tells you exactly where to look. Here are the most frequent cases:

| What you see | What it means | Where to look |
| `Network is unreachable` | No line in **your** table matches, not even a default route. | `ip route` on your machine |
| `Destination Host Unreachable`, sent by a router | The route is fine up to the last router, but the final machine doesn't answer ARP. It's off, or its address is wrong. | The destination machine |
| Nothing at all, then "100% packet loss" | The packet goes out, but nothing comes back. The return route is missing, or a firewall is blocking. | The destination's table, then those of the routers on the way back |
| `Time to live exceeded` | The packet is going round in circles between two routers. | Default routes passing the buck to each other |
| It works to some machines on the neighbouring network, not others | A wrong mask: a machine thinks the destination is its neighbour and looks for it directly. | `ip a`: check the masks |

`traceroute` shows you how far the packet gets. The last line that answers is the last router that did its job. The problem is just after it.

ii [Going further] Linux actually has several tables. `ip route show table local` shows the one for your own addresses, consulted first. And `ip rule` lets you choose a table according to the packet's source. That's **policy routing**, used by VPNs to send a single program through the tunnel, or by servers with two Internet providers.

## Key points

- Each router makes a **local decision**: who to pass the packet to. Nobody knows the whole route.
- The **frame** changes at every stretch; the **packet** keeps its IP addresses end to end. Only the TTL goes down.
- A machine first asks: "is the destination on my network?". If so, it talks directly. If not, it goes through a router.
- In the routing table, the most **precise** line wins: that's the **longest prefix** rule. The metric breaks ties.
- The **default route** (`default`, or 0.0.0.0/0) says: "for everything else, ask the gateway". The gateway is necessarily on your network.
- A machine becomes a router with `net.ipv4.ip_forward=1`. You add a route with `ip route add`.
- A conversation needs a route **there and back**.

@quiz
? Your PC (192.168.0.50/24) sends a packet to 203.0.113.6, via the box 192.168.0.254. What is the frame's destination MAC address?
- The server 203.0.113.6's
+ The box's
- ff:ff:ff:ff:ff:ff, broadcast
= The frame only goes to the next stretch, the box. The packet keeps the server's IP address.
? A table contains 0.0.0.0/0, 172.16.0.0/12 and 172.16.4.0/22. Which line is used for 172.16.5.10?
- 0.0.0.0/0, the first one written
- 172.16.0.0/12
+ 172.16.4.0/22
= All three contain the address, and the /22 is the most precise: 172.16.5.10 is indeed between 172.16.4.0 and 172.16.7.255.
? What does a router take off a packet it passes on?
+ 1 from the TTL
- Its source IP address
- Its destination IP address
= It doesn't touch the IP addresses (unless it does NAT). It takes 1 off the TTL and recalculates the checksum.
? The ping goes out and reaches the destination, but you get no reply. The most likely cause?
- The destination has no MAC address
+ The destination, or a router on the way back, doesn't know a route to your network
- Your default route is wrong
= If the packet arrived, the outward trip works. It's the return you need to check.
? Which prefix summarises 10.8.0.0/24, 10.8.1.0/24, 10.8.2.0/24 and 10.8.3.0/24?
- 10.8.0.0/23
+ 10.8.0.0/22
- 10.8.0.0/16
= Four networks of 256 addresses, so 1024 addresses: you need to free 2 more bits, so /22, from 10.8.0.0 to 10.8.3.255.
? Why does Linux refuse `ip route add default via 10.9.9.9` if 10.9.9.9 isn't on any of its networks?
- Because 10.9.9.9 is a private address
+ Because it couldn't ask for its MAC with ARP to hand it the frames
- Because a default route already exists
= The gateway must be a direct neighbour. Otherwise, how would you deliver the frame to it?

@projet titre="Connecting two networks, then four" questions=5 tp=routage,quatre
