# Dynamic routing

résumé: How routers exchange their routes on their own: the two big families of protocols, OSPF inside a network, BGP between the Internet's 75,000 networks, and what happens when a cable goes down.

In the previous lesson you wrote routes by hand. With two routers it was easy. With four, you already needed a sheet of paper so as not to forget a return route.

Now picture an operator covering a whole country, Benin for example. It has routers in Cotonou, Porto-Novo, Bohicon, Parakou, Djougou, Natitingou, Kandi… A hundred or so links between them, fibre or microwave. One night, a digger cuts the fibre between Bohicon and Parakou. Who gets up to rewrite the routes on fifty routers? And how long does the north of the country stay cut off in the meantime?

Nobody gets up. The routers take care of it themselves. They talk constantly, tell each other what they see, notice when a neighbour has gone quiet, and recalculate their paths. Traffic sets off again another way, in under a second when things are well configured. That's **dynamic routing**, and it's what you'll build in this lesson.

!! [Before you start] You need to be comfortable with the routing table and the longest-prefix rule, covered in the lesson [Routing](#/livre/routage). Here we don't change how a router *uses* its table. We change how it gets *filled*.

## What we expect from a routing protocol

A routing protocol is a conversation between routers. It has three goals:

1. **Discover** the networks that exist, even ones ten routers away.
2. **Choose** the best path to each, according to a criterion everyone agrees on.
3. **React** when something changes: a link going down, a router rebooting, a new network being plugged in.

The protocol doesn't carry your data. All it does is fill the routing table. After that, it's the kernel that passes packets along, exactly as with routes written by hand. You'll see, in fact, that learnt routes show up in `ip route` like the others, with just a little extra label.

ii [Static or dynamic, not one against the other] Static routes haven't disappeared. Your box has a default route written once and for all, and that's fine: it only has one way out. Dynamic routing becomes useful as soon as there are **several possible paths** and you want the network to choose between them on its own.

## Two ways of describing the network

There are two big families of protocols. To understand them, let's go back to our towns.

### Distance vector: "I was told that…"

In the first family, each router only knows its direct neighbours. Every thirty seconds it tells them: "Here are the networks I can reach, and how many hops away". The neighbour adds 1 to each distance, keeps the best offer for each network, and in turn repeats it to its own neighbours.

It's a bit like asking the way at the market. "Natitingou? Go and see that driver over there, he says it's three stops." You can't see the map. You trust what you're told.

The best-known example is **RIP** (*Routing Information Protocol*), one of the Internet's oldest protocols. It counts in **hops**: one router crossed equals 1. It's simple, it works, and it has two big flaws:

- **It's slow to learn bad news.** When a network disappears, routers keep repeating the old rumour to each other for a while, increasing the count each round: 3 hops, 4, 5… That's the famous **count-to-infinity** problem. RIP cuts it short by declaring that 16 hops means "unreachable". So a RIP network can't be more than 15 routers wide.
- **It ignores speeds.** For RIP, one hop over 10 Gbit/s fibre is worth the same as one hop over an old 2 Mbit/s line. It will always prefer the path with the fewest routers, even if it's a hundred times slower.

You still come across RIP in small networks and in courses, but nobody chooses it for a new network any more.

### Link state: "here's the map"

In the second family, each router does something different. It doesn't pass on what it *thinks it knows* about distant networks. It only announces what it *sees with its own eyes*: "I'm the Parakou router. I have a link to Bohicon, costing 10. A link to Djougou, costing 2. And network 10.2.0.0/24 is plugged into me."

This little announcement is called an **LSA** (*Link State Advertisement*). It's copied from router to router until **all** of them have received it. That's **flooding**.

After a while, each router has the complete collection of announcements: the **link-state database**, or LSDB. And with all those pieces, it can draw the whole network map. All that's left is to calculate, on that map, the shortest path to each destination.

The calculation uses an algorithm published in 1959 by the Dutch researcher Edsger Dijkstra. It's also called **SPF** (*Shortest Path First*). Try it yourself before going any further.

@anim dijkstra

Watch carefully how it moves forward. It starts from the starting town, with a distance of 0. At each step, it takes **the nearest town it hasn't fixed yet**, fixes it, and checks whether going through it shortens the trip to its neighbours. When every town is fixed, it has the best path to each.

Change the starting point, then cause a failure. Notice the last column, "First hop". That's the only thing a router keeps from the calculation: to get to Natitingou, I hand the packet to this neighbour. The rest of the trip is the next routers' problem, and they've done the same calculation on the same map. The principle from the previous lesson still holds: each router makes a local decision. But this time they all make it with the same map in hand.

cc [Your turn] In the animation, starting from Cotonou with no failure, what's the path to Parakou? It goes through Porto-Novo then Abomey, for a total cost of 1 + 2 + 5 = 8. The direct Porto-Novo – Parakou link costs 8 on its own, which would make 9 in all. So the path through more towns is the cheapest. RIP, which counts hops, would have chosen the other.

| | Distance vector (RIP) | Link state (OSPF, IS-IS) |
| What each router knows | Its neighbours and their hearsay | The whole map |
| What it sends | Its whole table, regularly | Its own links, when they change |
| The criterion | The number of hops | A cost, often linked to speed |
| Reaction to a failure | Slow, sometimes tens of seconds | Fast, often under a second |
| What it asks of the router | Almost nothing | More memory and computing |

### Inside or between networks

A second distinction matters as much as the first: **where** the protocol works.

- An **IGP** (*Interior Gateway Protocol*) works inside a network belonging to a single organisation: a company, a campus, an operator. Everyone trusts each other, and you're simply looking for the fastest path. OSPF, IS-IS and RIP are IGPs.
- An **EGP** (*Exterior Gateway Protocol*) works **between** different organisations, which don't trust each other and each have their own commercial interests. Today there's only one left: **BGP**.

A network run by a single organisation, with its own routing policy, is called an **autonomous system** (AS). The Internet is more than 75,000 autonomous systems linked together. Inside each, an IGP. Between them, BGP.

## OSPF, the protocol of company networks

**OSPF** (*Open Shortest Path First*) is the most widespread link-state protocol. Its current version for IPv4, OSPFv2, is described in RFC 2328 from 1998. It's open, every manufacturer speaks it, and Linux speaks it too thanks to **FRRouting**.

This lesson's network has three sites: Cotonou, Parakou and Natitingou. Each has a PC and a router. The three routers, Ouémé, Okpara and Mékrou, are connected in a triangle. Between Cotonou and Parakou, and between Parakou and Natitingou, there's 1 Gbit/s fibre. Between Cotonou and Natitingou there's an old 10 Mbit/s link. It's more direct on the map, but it's a hundred times slower.

@labo ospf vue=reseau node=r1 titre="Three sites talking OSPF"
r1: vtysh -c 'show ip ospf neighbor' => Ouémé's neighbours: both in Full
r1: vtysh -c 'show ip route' => the table as FRRouting sees it, with the learnt routes (O)
r1: ip route => the same thing as the kernel sees it: proto ospf
kossi: traceroute -n 10.3.0.10 => to Natitingou: via Parakou, not the direct link
r2: tcpdump -n -c 2 -i eth2 ospf => the Hellos going by every ten seconds
r1: vtysh -c 'show ip ospf database' => the link-state database: one advertisement per router

Take the time to read each output, line by line. Each has its explanation when you click on it. Here's what's going on behind the scenes.

### Finding each other: Hellos

As soon as OSPF is turned on for an interface, the router sends a small **Hello** packet every **10 seconds**. It goes to the multicast address **224.0.0.5**, which means "all OSPF routers on this cable". OSPF uses neither TCP nor UDP: it has its own IP protocol number, **89**. And its packets have a TTL of 1, since they must never cross a router.

The Hello contains the router's identity, its *router-id*, and above all **the list of neighbours it already hears**. That's what makes the handshake possible:

| State | What it means |
| Init | I've received a Hello from you, but you don't mention me yet. |
| 2-Way | You mention me in your Hello: we can both hear each other. |
| Exchange, Loading | We compare our databases and send each other the missing advertisements. |
| **Full** | Our two databases are identical. All is well. |

The *router-id* is just a 32-bit number, written like an IPv4 address. By default FRRouting takes the router's highest IPv4 address, but you can set it with `ospf router-id`. It's a good habit: otherwise it changes when you modify an address.

xx [Two routers stay stuck in Init or never show up] To become neighbours, two routers must agree on several things: the same network and the same mask on the cable, the same Hello and Dead timers, the same area. A /24 mask on one side and a /25 on the other is enough to stop them talking. Watch the Hellos with `tcpdump -v -i eth1 ospf`: you'll see each side's values.

### Sharing the map: LSAs

Once neighbours, routers send each other their advertisements. Each LSA carries a **sequence number**. It starts at 0x80000001 and goes up with each new version. When a router receives an advertisement, it compares that number with the one it already has:

- if it's newer, it keeps it and copies it to all its other neighbours;
- if it's the same or older, it ignores it.

Thanks to this number, flooding stops by itself, even in a network full of loops. And an old advertisement lying around can't overwrite a new one.

In `show ip ospf database`, you see one line per router: who made the advertisement (*ADV Router*), its age in seconds, its sequence number (*Seq#*) and the number of links it describes. All three routers have exactly the same database. That's the point.

### Choosing: cost

OSPF doesn't count hops. Each interface has a **cost**, and the best path is the one with the smallest sum of costs. By default, the cost is calculated like this:

**cost = 100 Mbit/s ÷ interface speed**, with a minimum of 1.

On our three sites, the 1 Gbit/s fibre therefore costs 1, and the 10 Mbit/s link costs 10. To get from Cotonou to Natitingou, the path via Parakou costs 1 + 1 = 2 and the direct link costs 10. OSPF goes via Parakou, and that's what the `traceroute` showed.

In `show ip route`, each OSPF route carries two numbers in square brackets, for example `[110/3]`. The 3 is the total cost. The 110 is the **administrative distance**: how much FRRouting trusts the route's source. The lower it is, the more the source is believed. When two sources offer the same network with the same prefix, the more trusted one wins.

| Route source | Administrative distance in FRRouting |
| Directly connected network | 0 |
| Static route | 1 |
| BGP between two ASes (eBGP) | 20 |
| OSPF | 110 |
| RIP | 120 |
| BGP inside an AS (iBGP) | 200 |

ee [The reference bandwidth trap] With the default formula, a 1 Gbit/s interface and a 100 Gbit/s one have the same cost: 1. For OSPF, they're equal. On a modern network, you therefore raise the reference bandwidth on **every** router, for example with `auto-cost reference-bandwidth 100000` (in Mbit/s, so 100 Gbit/s). It has to be done everywhere: otherwise each router calculates different costs, and the paths become inconsistent.

You can also force an interface's cost by hand, with `ip ospf cost`. That's useful when speed doesn't tell the whole story: a fast but distant satellite link, or a link billed by volume that you want to keep as a backup.

### Reacting: when a link goes down

There are two ways to discover a failure:

- **The network card loses the carrier.** The cable is ripped out, the fibre is cut right in front of the router. The kernel sees it at once, OSPF removes the link, publishes a new advertisement, and everyone recalculates. Traffic sets off again in a fraction of a second.
- **The neighbour goes quiet.** The failure is further away, or the router opposite has crashed while the cable is still there. Nothing changes electrically. OSPF then waits for the **Dead** interval, 40 seconds by default, or four missed Hellos, before declaring the neighbour dead.

Forty seconds is an eternity on a video call. You can lower the timers, but every extra Hello costs a little work. So operators use a separate little protocol, **BFD** (*Bidirectional Forwarding Detection*). It does just one thing: send very fast heartbeats, every 50 or 300 milliseconds. As soon as three are missing, it tells OSPF. The failure is detected in under a second.

### Growing: areas

In a very large network, every change makes every router recalculate, and the database gets enormous. So OSPF cuts the network into **areas**. Area 0, the **backbone**, is in the middle, and all the others attach to it. The routers on the border, the **ABRs**, summarise an area for the others: "behind me there's 10.8.0.0/16", without the details of each link. A failure in one area only makes that area recalculate.

For a network of a few dozen routers, a single area 0 is enough. That's what you'll do here.

### Good manners

Three settings make the difference between a classroom OSPF and a production OSPF:

- **`passive-interface`**: you advertise a site's network, but don't send Hellos on the PCs' cable. Otherwise any laptop plugged in there could pose as a router and inject fake routes.
- **Authentication**: routers sign their packets with a shared key. An unsigned Hello is ignored.
- **`default-information originate`**: the router with the way out to the Internet advertises the default route to the others itself. Nobody needs to write it by hand.

### FRRouting and vtysh

On Linux, dynamic routing is handled by **FRRouting**, often called FRR. It's a suite of daemons, one per protocol: `ospfd`, `ospf6d`, `bgpd`, `ripd`, `isisd`… You choose which ones run in the file `/etc/frr/daemons`. You configure them all from the same terminal, **vtysh**.

vtysh imitates the command line of big-brand routers. If you learn it here, you'll be able to find your way around most professional routers. It has nested **modes**, and the prompt always tells you where you are:

| Prompt | Mode | What it's for |
| `oueme#` | Exec | Looking: the `show` commands |
| `oueme(config)#` | Configuration | Changing general settings. You enter it with `conf t`. |
| `oueme(config-router)#` | Protocol | Configuring OSPF. You enter it with `router ospf`. |
| `oueme(config-if)#` | Interface | Configuring a card, its cost for example. You enter it with `interface eth2`. |

`exit` goes up one level, `end` goes back to the top. Commands can be abbreviated as long as there's no ambiguity: `sh ip ro` means `show ip route`. And until you type `write`, your changes will vanish at the next reboot.

Here's Ouémé's complete configuration:

```
vtysh
conf t
router ospf
 ospf router-id 10.1.0.254
 network 10.1.0.0/24 area 0
 network 10.0.12.0/30 area 0
 network 10.0.13.0/30 area 0
 passive-interface eth0
end
write
```

The `network` line doesn't mean "advertise this network". It means: "**turn on OSPF on all my interfaces whose address falls within this prefix**, and advertise their network". That's why you write the small /30 networks between routers: they're where the Hellos need to go.

Your turn. The network is blank: no router speaks OSPF. You're going to switch it on site by site, watch the neighbours find each other, then cut a cable to see the network reorganise itself.

@tp ospf

ii [What the simulator does] The simulator runs a simplified but faithful OSPF: real Hellos every 10 seconds, real flooding with sequence numbers, a real Dijkstra calculation, and a neighbour really declared dead after 40 seconds of silence. It simplifies the designated router (DR) election and only handles a single area. The vtysh outputs follow FRRouting 10's format.

## IS-IS, the operators' cousin

If you ever work for a big operator, you may come across **IS-IS** rather than OSPF. It's also a link-state protocol, with the same Dijkstra inside. It was born for another network model, the OSI one, and so doesn't use IP for its own messages. It goes directly into frames.

That detail has made it the favourite of very large networks. It carries IPv4 and IPv6 in a single protocol, it's easy to extend, and it underpins recent techniques such as *segment routing*. For a company network, OSPF remains the most common choice.

## BGP, the protocol that holds the Internet together

Let's change scale. Your operator may have a very good OSPF inside its network. But when you open a video hosted in the United States, the packet has to cross other operators: an undersea cable, a European transit provider, then the host's network. How does the Beninese operator know that a given address is "that way"?

Thanks to **BGP** (*Border Gateway Protocol*). Its version 4, described in RFC 4271, is the only routing protocol used between the Internet's autonomous systems.

### Autonomous systems

Each AS has a number, the **ASN**, allocated by one of the five regional registries: RIPE NCC for Europe, ARIN for North America, APNIC for Asia-Pacific, LACNIC for Latin America, **AFRINIC** for Africa. A few well-known numbers: 15169 for Google, 13335 for Cloudflare, 32934 for Facebook. At first, ASNs fitted in 16 bits. They moved to 32 bits when the first 65,536 numbers started running out, a bit like IPv4 addresses.

An AS announces to its neighbours the address blocks it owns: "203.0.113.0/24 is mine". The neighbours repeat it to their own neighbours, adding their own number at the front. So an announcement arrives with its whole journey written inside: the **AS_PATH**.

```
203.0.113.0/24   AS_PATH: 3356 37090 64500
```

Here, the network 203.0.113.0/24 belongs to AS 64500. To reach it, you go through AS 3356, then AS 37090. The AS_PATH does two things. It prevents loops: a router that sees its own number in the path throws the announcement away. And it gives an idea of distance: the fewer ASes to cross, the better, in general.

### BGP is a path vector, and a policy protocol

BGP resembles distance vector: everyone repeats what they've heard. But instead of a simple distance, it passes on the whole path. It's called a **path-vector** protocol.

Its big difference is that it doesn't look for the *fastest* path. It looks for the path the operator *prefers*, and preferences are often commercial:

- A **customer** pays to have its traffic carried. You always prefer to send packets to it directly.
- A **peer** exchanges traffic with you for free, because it suits you both. You go through it to reach its customers, but not for the rest of the Internet.
- A **transit provider** is a supplier you pay. You only use it when you have nothing better.

Operators set all this with attributes: *local preference* to say which exit they prefer, MED to suggest to a neighbour where to come in, communities to tag routes. So the chosen path isn't necessarily the shortest. It's the one that respects the contracts.

Peers often meet at **Internet exchange points** (IXPs). These are rooms where dozens of operators plug their routers into the same big switch and exchange their local traffic without a detour through another country. There are several hundred around the world, from DE-CIX in Frankfurt and AMS-IX in Amsterdam to IX.br in Brazil or NAPAfrica in South Africa. Each IXP keeps local traffic in the country: it's faster and cheaper.

@photo ixp-brassage-optique | At an exchange point in Amsterdam: dozens of yellow fibres, each going to a member network's equipment

### How two BGP routers talk

Two BGP routers, *peers* or *neighbours*, open a plain **TCP connection on port 179**. That's a real difference from OSPF, which discovers its neighbours by itself. In BGP, you write each neighbour's address by hand, and agree with them before plugging in. Then they exchange four kinds of messages:

| Message | Role |
| OPEN | "Hello, I'm AS 64500, here are my capabilities." |
| UPDATE | "Here are some new routes", or "these ones don't work any more". |
| KEEPALIVE | "I'm still here", every 60 seconds by default. |
| NOTIFICATION | "Error, I'm closing the session." |

After the initial exchange, nothing travels apart from KEEPALIVEs and changes. A session between two different ASes is called **eBGP**, and one between two routers in the same AS, which share what they've learnt at the border, is called **iBGP**.

The Internet's full BGP table is enormous. It passed **a million IPv4 prefixes** in 2024, plus about 200,000 in IPv6. A core router has to keep them all in memory and choose for each one.

### When BGP gets it wrong

BGP was designed when all the operators knew each other. By default, a router believes what its neighbours announce. That trust has led to some famous outages.

**February 2008, YouTube vanishes.** The Pakistani government orders YouTube to be blocked in the country. A local operator tries to do it by announcing a fake path to YouTube's addresses, to suck in the traffic and throw it away. It announces 208.65.153.0/24, whereas YouTube announces a wider block, a /22. But the announcement leaks to its transit provider, which repeats it to the whole world. And you know the rule: **the longest prefix wins**. For about two hours, a good part of the Internet sends YouTube's traffic to Pakistan, where it's thrown away.

**October 2021, Facebook goes dark.** On 4 October, a poorly checked maintenance command cuts the links in Facebook's internal network. Its DNS servers, which can no longer reach the rest of the network, then automatically withdraw their BGP announcements. Within minutes, no operator in the world knows how to reach facebook.com, Instagram or WhatsApp. The outage lasts about six hours. Since the internal tools also go through that network, engineers struggle to fix things remotely, and even to get into some buildings.

To limit these accidents, a layer of verification has been added: **RPKI**. The owner of an address block signs a small certificate, a **ROA**, saying "this prefix may only be announced by this AS, with this maximum length". Routers that check ROAs reject announcements that don't fit. Today about half the Internet's prefixes are covered by a ROA, and most big operators reject invalid announcements. RPKI would have blocked the 2008 leak. It would have changed nothing in 2021, because Facebook withdrew itself.

!! [What you can look at today] Public sites called *looking glasses* show the BGP table as seen from a big operator. The site bgp.he.net, for example, lets you search for an ASN or an IP address and see who announces what. Look up your own connection's IP address: you'll find your Internet provider's AS number and its neighbours.

ii [Why BGP isn't in the simulator] The simulator runs OSPF, but not BGP. Setting up a useful BGP session needs at least two ASes, policies and dozens of prefixes. You'll learn to do it on real routers, with the same `vtysh` as in this lesson: `router bgp 64500`, then `neighbor … remote-as …`. Everything you already know about modes and `show` commands applies.

## Which to choose?

| | Static route | OSPF | BGP |
| Where | A single exit, a small branch | Inside a network: company, campus, operator | Between networks belonging to different organisations |
| Discovers its neighbours | No | Yes, with Hellos | No, you write them by hand |
| Criterion | Whatever you wrote | Cost, linked to speed | Policy, then AS_PATH length |
| Reacts to failures | No | Yes, in under a second with BFD | Yes, but more slowly |
| Reasonable size | A few routes | Hundreds of routers, more with areas | The whole Internet |
| Transport | None | Directly over IP, protocol 89 | TCP, port 179 |

In real life all three live side by side. A company often has OSPF between its sites, a default route, static or advertised by OSPF, to its Internet exit, and, if it has two Internet providers, a BGP session with each.

## And IPv6?

Everything you've seen also exists for IPv6, but not always in the same protocol:

- **OSPFv3** (RFC 5340) is the IPv6 version of OSPF. The principle is identical: Hellos, LSAs, Dijkstra. But it's another protocol, with its own messages, which talks between fe80 addresses and uses the group address ff02::5. In FRRouting, it's another daemon: `ospf6d`. So your IPv4 OSPF does **not** handle your IPv6 routes.
- **IS-IS** carries IPv4 and IPv6 in the same protocol. That's one of the arguments of the operators who chose it.
- **BGP** can carry several address families in the same session, thanks to its **multiprotocol** extensions (MP-BGP). A single session can announce both IPv4 and IPv6 prefixes.

This detail sets up a classic trap: a dual-stack network, IPv4 and IPv6, where only OSPFv2 is running. Everything seems to work. Then a link goes down, IPv4 reorganises itself, and IPv6 stays cut off, because its routes were written by hand. You'll cause it yourself in the project.

## Key points

- A routing protocol **fills the table** automatically. It discovers networks, chooses the best paths and reacts to failures. Packet forwarding doesn't change.
- **Distance vector** (RIP): everyone repeats what they've heard, counting hops. It's simple, but slow to react and blind to speeds.
- **Link state** (OSPF, IS-IS): everyone announces their own links, everyone has the same map, and each calculates the shortest path with Dijkstra.
- OSPF: **Hellos** every 10 s to 224.0.0.5, as IP protocol 89. Neighbours go through Init and 2-Way to **Full**. A neighbour silent for 40 s is declared dead.
- OSPF **cost** is 100 Mbit/s divided by the speed. Raise the reference bandwidth on a modern network. OSPF routes show as `[110/cost]` in vtysh and `proto ospf` in `ip route`.
- **FRRouting** runs the protocols on Linux. You configure it with **vtysh**, in nested modes, and save with `write`.
- **BGP** connects the Internet's autonomous systems. It runs over TCP 179, carries the **AS_PATH** and chooses according to **policies**, not speed.
- BGP trusts by default. **RPKI** and ROAs check who is allowed to announce what.
- In IPv6 you need **OSPFv3**, or IS-IS. OSPFv2 only handles IPv4.

## Check yourself

@quiz
? Why would RIP choose a bad path in the three-site network?
- Because it doesn't know IPv4
+ Because it counts hops: the direct 10 Mbit/s link is 1 hop, against 2 via the fibre
- Because it can't go beyond three routers
= RIP doesn't look at speed. For it, the direct link from Cotonou to Natitingou is the best, even though it's a hundred times slower than the detour via Parakou.
? In a link-state protocol, what does a router announce to the others?
- Its whole routing table
+ Its own links and their cost
- The list of PCs on its network
= Each router only describes what it sees directly. By putting everyone's announcements together, each one rebuilds the complete map.
? Ouémé sees Okpara in the Init state and gets no further. What does that mean?
- Okpara is switched off
+ Ouémé receives Okpara's Hellos, but Okpara doesn't mention Ouémé in its own
- The two databases are already identical
= Init is a one-way conversation. Often, Ouémé's Hellos aren't accepted on the other side: a different mask, different timers, or a passive interface.
? With the default reference bandwidth, what does a 10 Gbit/s interface cost? And a 1 Gbit/s one?
- 10 and 100
- 0.01 and 0.1
+ 1 and 1
= 100 Mbit/s divided by 10,000 Mbit/s gives 0.01, rounded up to the minimum of 1. So both interfaces cost 1, and OSPF can't tell them apart. That's why you raise the reference bandwidth.
? In February 2008, why did the Pakistani announcement win over YouTube's?
- Because Pakistan had a shorter AS_PATH
+ Because its prefix, a /24, was more precise than YouTube's /22
- Because BGP prefers the most recent announcements
= The longest-prefix rule applies to the whole table. A more precise /24 wins over the /22 that contains it, whatever its source.
? A dual-stack network runs OSPFv2. A link goes down. What happens?
- IPv4 and IPv6 both reorganise themselves
+ IPv4 reorganises itself. IPv6 stays down if it doesn't have its own protocol, such as OSPFv3
- Both stay down until the repair
= OSPFv2 only carries IPv4 routes. For IPv6 you need OSPFv3, IS-IS, or routes written by hand… which don't notice failures.

## Level 2 project

You now have everything you need to connect networks like a real administrator: addresses, subnets, IPv6, ARP and NDP, static routes and OSPF. The project brings it all together.

A company has three branches, in Cotonou, Parakou and Natitingou. The addresses are already in place, in IPv4 and IPv6. You're going to get traffic flowing between the three sites in both versions of IP. IPv4 will go through OSPF, IPv6 through routes written by hand. Then you'll cut a cable to see the difference in behaviour between the two.

@projet titre="Connecting three sites over IPv4 and IPv6" questions=5 tp=ospf,trois-sites
