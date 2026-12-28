# VLANs

résumé: Cutting one switch into several networks that ignore each other, carrying all of them down a single cable thanks to a small tag, and finally isolating guests and connected gadgets.

A small company has an accounts department, a technical team, a meeting room where visitors come and go, and a dozen cameras. Everyone is plugged into the same switches. The problem: a visitor's laptop can see the accounts computers, and a poorly protected camera can become a way in to everything else.

First idea: buy one switch per department and run separate cables. It's expensive, bulky, and everything has to be rewired whenever someone changes office. The real solution fits in four letters: **VLAN**, for _Virtual LAN_, a virtual local network.

## One switch, several networks

A VLAN is a piece of a switch that behaves like a separate switch. Each VLAN gets a **number**, from 1 to 4094, and each port is placed in one of them. Frames that come in on a port in VLAN 10 go out **only** through ports in VLAN 10. Even broadcast frames, sent to `ff:ff:ff:ff:ff:ff`, stay shut inside their VLAN.

Each VLAN is said to be a **broadcast domain**: the set of machines a frame sent to everyone will reach. Two machines in different VLANs may be plugged into the same switch, two ports apart, and they still can no longer talk to each other directly.

A port placed in a single VLAN is called an **access port**. The machine plugged into it doesn't even know VLANs exist: it sends perfectly ordinary frames, and it's the switch that knows which VLAN they belong to. On a new switch, every port is in **VLAN 1**.

Try it on the switch **Ganhi**: Sèna, Codjo and Afi talk to each other freely. Put Afi's port in another VLAN, and see what changes.

@tp vlan

ii [Same IP network, and yet…] In this exercise, Afi keeps the same IP address as before, in the same `192.168.0.0/24` network. So Sèna thinks she can talk to her directly, and sends out her ARP question. But the question never leaves VLAN 1 any more. In practice, each VLAN is also given its own IP network: it's clearer for everyone, and essential as soon as you want to link them through a router.

## Several VLANs in one cable

The company has two floors, and a switch on each. On the first, Assiba (accounts) and Chabi (technical). On the second, Houéfa (accounts) and Sossa (technical). Do you need a cable between the floors for each VLAN? With ten VLANs, that would soon be unmanageable.

You use a single cable, called a **trunk** (also known as a "tagged link"). So that the switch at the other end knows which VLAN each frame belongs to, the sending switch slips a 4-byte **tag** into the frame, right after the MAC addresses. This tag is defined by the **802.1Q** standard.

@bande Recipient (MAC):2 | Sender (MAC):2 | 802.1Q tag, 4 bytes:2 | Type:2 | Data:7 | Check (FCS):2

| Part of the tag | Size | Contents |
|---|---|---|
| Identifier | 16 bits | always `0x8100`: "careful, a VLAN tag follows" |
| Priority (PCP) | 3 bits | from 0 to 7, to let some frames through before others, voice for example |
| DEI | 1 bit | "this frame can be dropped first if there's congestion" |
| VLAN number (VID) | 12 bits | from 1 to 4094 (0 and 4095 are reserved) |

Those 12 bits are what limit the number of VLANs to 4094. And this tag is what raises the maximum frame size from 1,518 to 1,522 bytes.

The tag only lives on trunks: the switch adds it when the frame leaves on a trunk, and removes it when it goes out through an access port. Ordinary machines never see one.

!! [The native VLAN] On a trunk, one VLAN can travel without a tag: that's the **native VLAN**, VLAN 1 by default. It's handy for plugging in a device that knows nothing about VLANs, but it's also the source of most attacks on VLANs. Careful administrators pick a native VLAN number that's used for nothing else.

## Getting from one VLAN to another

VLANs separate. But accounts still need to print on the technical team's printer, and everyone needs to get out to the Internet. To go from one VLAN to another, you have to leave layer 2 and go through a **router**, which works at layer 3, with IP addresses.

The router doesn't need one card per VLAN. You just connect it to the switch with a trunk, and create one **sub-interface** per VLAN on its card: `eth0.10` for VLAN 10, `eth0.20` for VLAN 20. Each has its own IP address and acts as the gateway for its VLAN. This setup has an amusing name: **router on a stick**, because everything goes in and out through the same cable.

On Linux, a sub-interface takes one line to create:

```
ip link add link eth0 name eth0.10 type vlan id 10
ip addr add 192.168.10.254/24 dev eth0.10
ip link set eth0.10 up
```

In companies, people tend to use **layer 3 switches**, which can route between their VLANs themselves, with no extra cable, at switch speed.

Here's the two-floor network. **Ouando** and **Tokpa** are the switches, **Ouémé** the router, connected to Ouando by a trunk.

@labo vlan vue=reseau titre="Two VLANs, two switches, a single cable between them"
compta1: ping -c 1 192.168.10.2 => Assiba reaches Houéfa: same VLAN, the tag crosses the trunk
compta1: ping -c 1 192.168.20.2 => Assiba reaches Sossa, in the other VLAN: the packet goes through Ouémé
sw1: show vlan => how the ports are split up, and the trunks
r1: ip -br a => the router's sub-interfaces, one per VLAN
compta1: ip route => for Assiba, Ouémé is simply her gateway

Switch to the **Frame** view during the second ping: on the trunk, the frame going up to Ouémé carries the VLAN 10 tag, and the one coming back down to Sossa the VLAN 20 tag. One cable, two networks.

## At home too

You don't need a company to benefit from VLANs. Recent boxes and Wi-Fi routers offer:

- a **guest network**: a separate Wi-Fi name that gives Internet access without seeing your computers, your printer or your NAS;
- sometimes, a **network for connected gadgets** (cameras, smart plugs, bulbs), so that a hacked gadget can't reach the rest of the house.

Behind the scenes it's the same principle: each Wi-Fi network name is tied to a VLAN, and the router blocks traffic from one to the other. Professional Wi-Fi access points and mesh systems often receive all these VLANs over a single cable, as a trunk.

## Setting up VLANs properly

VLANs isolate well, provided they're set up with care. A few well-known attacks take advantage of default settings: an attacker posing as a switch to get a trunk, or slipping two tags into a frame to jump into another VLAN. The defences are simple:

1. explicitly put every user port in access mode, and turn off automatic trunk negotiation;
2. don't use VLAN 1 for users, and pick a native VLAN that's used for nothing else;
3. shut down unused ports, or put them in an empty VLAN.

### And on a real machine?

| System | What you can do |
|---|---|
| Linux | `ip -d link show eth0.10` details a sub-interface; `bridge vlan show` lists a software bridge's VLANs |
| Windows | the network card's advanced properties, "VLAN ID" setting (depending on the driver) |
| Managed switch | `show vlan` (or `show vlan brief` on Cisco), and each port's configuration |
| Box or Wi-Fi router | the "guest network" or "network for connected devices" menu |

## Key points

- A VLAN cuts a switch into several local networks that ignore each other, even for broadcast frames.
- An access port belongs to a single VLAN; the machine plugged in knows nothing about it.
- A trunk carries several VLANs over one cable, each frame bearing a 4-byte 802.1Q tag with a 12-bit VLAN number.
- To get from one VLAN to another you need a router: a router on a stick, or a layer 3 switch.
- Guest network and connected-gadget network: VLANs protect the home too.

## Lesson project

The trunk between the two floors has been misconfigured: accounts is cut in two. Find the fault, fix it, then follow a packet from one VLAN to the other.

@tp trunk

@quiz
? Two machines are plugged into the same switch, one in VLAN 10, the other in VLAN 20. What happens if one sends a broadcast frame?
- The other receives it, since it's a broadcast
+ The other doesn't receive it: the broadcast stays in its VLAN
- The switch turns it into two frames, one per VLAN
= Each VLAN is a separate broadcast domain.
? What is the 802.1Q tag for?
- Encrypting the frame
+ Saying, on a trunk, which VLAN the frame belongs to
- Giving the frame an IP address
= It only exists on trunks, between switches or towards a router, and it holds the VLAN number.
? How many different VLAN numbers can you use?
- 256
+ 4094
- 65,536
= The number fits in 12 bits, so 4096 values, of which 0 and 4095 are reserved.
? Accounts (VLAN 10) needs to print on the technical team's printer (VLAN 20). What's needed?
- Put both VLANs on the same trunk, and that's all
+ A router, or a layer 3 switch, between the two VLANs
- Give both machines the same MAC address
= The trunk carries the VLANs without mixing them. Only a router, at layer 3, gets a packet from one to the other.
? Why create a separate Wi-Fi network for connected gadgets?
+ So that a hacked gadget can't reach the computers in the house
- So the gadgets go faster
- Because gadgets don't understand WPA3
= Isolating what's least well protected limits the damage if something goes wrong.

@projet titre="Two VLANs, two switches, one cable" questions=4 tp=vlan,trunk
