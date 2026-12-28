# Loops and spanning tree

résumé: Two cables between two switches, and the whole network collapses in seconds. Here's why, how spanning tree prevents it, and how to make two cables work together safely.

Companies love redundancy: two cables between two switches means that if one gets yanked out by a chair leg, the other takes over. An excellent idea. Except that if you plug that second cable in without care, the whole network goes down in seconds, and not just for the people on those two switches: for everyone.

It's one of the most famous accidents in local networking. It also happens by accident: an intern finds a cable dangling in a meeting room and plugs it into the second wall socket, "to tidy up".

## Why a loop kills a network

Remember two rules from the previous lessons:

- a switch sends a **broadcast** frame (or a frame whose recipient it doesn't know) out of **all** its other ports;
- an Ethernet frame has **no expiry date**. Nothing in its header counts how many switches it has passed through.

Take two switches connected by two cables. A machine sends out an ARP question, addressed to everyone. The first switch copies it onto both its cables. So the second switch receives two copies, and sends each one back… down the other cable, to the first switch. Which sends them back again. And so on, endlessly, at the speed of the cable.

Within a few milliseconds the cables are saturated with copies of the same frame: that's a **broadcast storm**. Every machine on the network receives these frames by the thousand and has to examine them: processors go into overdrive. The switches, meanwhile, see the sender's address arrive first on one port, then the other, and rewrite their tables non-stop. Nothing gets through any more.

Want to see it? That's what the simulator is for: trigger the storm, stop it, then prevent it.

@tp boucle

ii [Layer 2 versus layer 3] An IP packet carries a counter, the TTL, which every router lowers by 1. When it reaches 0, the packet dies. So a loop between routers is a problem, but not a disaster: the packets end up dying. The Ethernet frame has no such protection, hence the need for a special mechanism.

## Spanning tree

In 1985, Radia Perlman, an engineer at DEC, invented the algorithm that would save local networks: **spanning tree**. The idea is simple: keep every cable plugged in, but have the switches agree to **block** just enough of them that no loop is left. There's then a single path between any two points: a tree. And if an active cable fails, a backup cable is unblocked. She even wrote a little poem about it, _Algorhyme_, which begins "I think that I shall never see / a graph more lovely than a tree".

The protocol is called **STP** (_Spanning Tree Protocol_, standard 802.1D). To run it, switches exchange small messages called **BPDUs** every two seconds, sent to a reserved group address: `01:80:c2:00:00:00`. Here's how they build the tree:

1. **Elect a root.** Each switch has an identifier: a **priority** (32,768 by default), followed by its MAC address. The one with the lowest identifier becomes the **root** of the tree. With equal priorities, the lowest MAC address wins, often that of the oldest switch.
2. **Find your best path to the root.** Every other switch works out the cost of reaching the root through each of its ports. The cost depends on speed: the faster a cable, the less it costs. The port on the best path is called the **root port**.
3. **Appoint one owner per cable.** On each cable between two switches, only one of the two ends is responsible for forwarding downstream: the **designated port**.
4. **Block everything else.** Ports that are neither root nor designated go into the **blocking** state: they still receive BPDUs, to keep watch, but no longer forward any frames.

Blocked cables stay plugged in, ready for use. If an active cable fails, BPDUs stop arriving that way, the switches recalculate the tree, and a blocked port opens again. After such a change, the switches also flush their address tables: the paths have changed, so what they'd learnt is no longer valid.

### Your turn: a backup cable

Three switches, **Ouando**, **Zongo** and **Tokpa**, are connected in a line. Their spanning trees are running. Plug in the cable that closes the triangle, see which port is held in reserve, then cause a failure.

@tp stp

!! [Choosing your root] Leaving the root to the luck of MAC addresses risks an old little switch at the back of a cupboard becoming the centre of the network, with all traffic detouring through it. So administrators set the priority of their main switch (to 4096, for example) so that it always gets elected.

### Faster: RSTP and MSTP

The original spanning tree is cautious: after a change, a port goes through several waiting states before forwarding. It takes **30 to 50 seconds** for the network to get going again. That's a very long time on a video call.

- **RSTP** (_Rapid_ STP, standard 802.1w, 2001) does the same job in **under a second**, by having neighbours talk directly instead of waiting for timers. It's what runs on most switches today.
- **MSTP** (_Multiple_ STP, 802.1s) calculates several trees, one per group of VLANs. So a cable blocked for some VLANs can carry the others, and no cable sits idle.

### The protections that go with it

On a managed switch, people often add:

- **edge ports** (_PortFast_ on Cisco) for the ports computers plug into: they go straight to forwarding, without waiting, since a computer doesn't create a loop;
- **BPDU guard** on those same ports: if a BPDU arrives there, it means a switch has been plugged in where it shouldn't be, and the port shuts down at once;
- **storm control**: beyond a certain number of broadcast frames per second, the switch drops them.

## Two cables working together

Spanning tree has one flaw: the backup cable does nothing as long as all is well. You've paid for two cables and two ports, and you only use one.

**Link aggregation** solves this. Several parallel cables between the same two devices are grouped into a single **logical link**. For spanning tree as for the address tables, there's only one cable now, so no loop. But that cable has the throughput of all the others combined, and if one of them fails, the link carries on with the rest. The protocol that negotiates this grouping is called **LACP** (standard 802.1AX, formerly 802.3ad). Depending on the brand, it's called _EtherChannel_, _port-channel_, _trunk_ (careful, nothing to do with VLANs!) or _bond_.

| With two 1 Gbit/s cables | Spanning tree | Aggregation (LACP) |
|---|---|---|
| Cables in use | just one, the other waits | both |
| Total throughput | 1 Gbit/s | 2 Gbit/s, shared |
| If a cable fails | failover, in under a second with RSTP | the link carries on, at 1 Gbit/s |

!! [No faster for a single download] The switch spreads flows across the cables by calculating a number from the addresses in each exchange. A given conversation always goes down the same cable, so its frames stay in order. A single big download therefore never goes beyond one cable's speed; aggregation shines when lots of machines talk at the same time.

On Linux, two network cards are grouped like this:

```
ip link add bond0 type bond mode 802.3ad
ip link set eth0 master bond0
ip link set eth1 master bond0
ip link set bond0 up
```

Many NAS boxes and servers have two network ports for exactly this reason.

## And in big networks?

Office and university networks still use RSTP or MSTP. But in large data centres, layer 2 between switches is avoided as far as possible: every switch is also a router, and all paths are used at once, thanks to routing, which you'll see in level 2. No loops possible, no cables sleeping.

At home, Wi-Fi mesh systems can often cope on their own with an access point connected both by cable and by radio. But a cable plugged between two ports of the same small unmanaged switch, which has no spanning tree, is always enough to bring the house down. If everything stops after you've "tidied up" some cables, look for the loop.

## Key points

- A loop between switches makes broadcast frames go round forever: that's the storm, and the whole network goes down.
- The Ethernet frame has no TTL; the IP packet has one.
- Spanning tree elects a root (lowest identifier: priority, then MAC), keeps a single path to it, and blocks the rest. It unblocks a backup cable when something fails.
- RSTP does the same in under a second; MSTP calculates one tree per group of VLANs.
- Link aggregation (LACP) makes several cables work together as one, faster and safer.

## Lesson project

You've caused a storm, then installed a backup cable safely. All that's left is to check everything is clear.

@quiz
? Why does a loop between two switches bring down the whole network?
- Because the cables overheat
+ Because broadcast frames are copied endlessly, and no counter stops them
- Because MAC addresses get mixed up in the cables
= Each switch sends the broadcast out of all its ports, so to the other, which sends it back… The Ethernet frame has no TTL to die from.
? Which switch becomes the root of the spanning tree?
- The fastest
- The last one switched on
+ The one with the lowest identifier: priority, then MAC address
= With equal priority, the lowest MAC address wins. Hence the point of setting the main switch's priority.
? What does a port put into the blocking state by spanning tree do?
+ It listens to spanning tree messages, but forwards no frames
- It cuts off electrically
- It only lets broadcasts through
= It stays plugged in and keeps watch. If the main path fails, it can open again.
? Two 1 Gbit/s cables are aggregated with LACP. A single computer downloads a big file. How fast, at best?
- 2 Gbit/s
+ 1 Gbit/s
- 500 Mbit/s
= A given conversation goes down a single cable to keep its frames in order. Aggregation helps when lots of conversations happen at once.
? How long does RSTP take to get the network running again after a cable failure?
- Between 30 and 50 seconds
+ Under a second
- Several minutes
= It was the original spanning tree that took 30 to 50 seconds. RSTP negotiates directly with its neighbours.

@projet titre="A loop, and what makes it harmless" questions=4 tp=boucle,stp
