# IPv4 addresses

résumé: The address that lets you leave home: how it's built, how its mask tells you who your neighbours are, which ranges are special, and why there are almost none left.

In level 1 you learnt to make machines on the same local network talk to each other, thanks to MAC addresses. That's perfect for the home. But to reach a server in Japan, a MAC address is useless. It doesn't say **where** the card is: `3c:22:fb:10:00:01` could be anywhere on the planet.

It's a bit like the serial number engraved on the back of your phone. It identifies it uniquely, but nobody could send you a letter with it. For post you need an address that reads from the general to the precise: a country, a town, a district, a street, a number. That's exactly what the **IP address** does, the star of layer 3.

## Leaving your network

Layer 3 has one job: getting messages **from one network to another**, step by step, all the way to their destination. The Internet is nothing but a huge assembly of networks linked by **routers**. To get from your home network to a hosting company's, you cross several networks in between, just as you cross several rooms to get from the living room to the garden.

@anim pieces

For this to work, every IP address is cut into two pieces:

- the **network part**, which says which network the machine is in (the district);
- the **host part**, which says which machine in that network (the house number).

The world's routers don't need to know every machine: they just need to know where to send each **network**. That's what lets the Internet hold together with billions of devices.

## What an IPv4 address looks like

An **IPv4** address (version 4 of the IP protocol, in service since 1983) is **32 bits** long, that is **4 bytes**. To make it easy to read, each byte is written in decimal, separated by dots:

```
   192   .   168   .    1    .   10
11000000  10101000  00000001  00001010
```

So each number goes from 0 to 255, like any byte. `192.168.1.10` is a valid address; `192.168.1.300` isn't.

With 32 bits you can write 2³², about **4.3 billion** addresses. That seemed enormous in 1981. It isn't any more: we'll come back to that.

## The mask: where the network part ends

Nothing in `192.168.1.10` says where the network part ends. You need a second piece of information: the **mask**. It's also a 32-bit number, starting with a run of **1s** (the network part's bits), followed by **0s** (the host part's bits).

```
Address   192.168.1.10      11000000.10101000.00000001.00001010
Mask      255.255.255.0     11111111.11111111.11111111.00000000
                            └─────── network part ─────┘└─host─┘
```

The mask can be written in two ways:

- in full, like an address: `255.255.255.0`;
- by counting its 1s: `/24`. The address and its mask are then written together: `192.168.1.10/24`. That's **CIDR notation**, the most common today.

The 1s always come first, with no gaps. So `255.0.255.0` isn't a mask. Slide the boundary, and watch the address split in two:

@anim masque ip=192.168.1.10 p=24

| Mask | CIDR | Host part | Possible machines |
|---|---|---|---|
| 255.0.0.0 | /8 | 24 bits | 16,777,214 |
| 255.255.0.0 | /16 | 16 bits | 65,534 |
| 255.255.255.0 | /24 | 8 bits | 254 |
| 255.255.255.128 | /25 | 7 bits | 126 |
| 255.255.255.192 | /26 | 6 bits | 62 |
| 255.255.255.252 | /30 | 2 bits | 2 |
| 255.255.255.255 | /32 | 0 bits | a single machine |

## Are we neighbours?

That's the question a machine asks itself **before every send**: is the destination on my network?

- **Yes**: it talks to it directly, over the local network. It needs the recipient's MAC address, which it asks for if necessary (that's the ARP protocol, two lessons from now).
- **No**: it hands the packet to its **gateway**, its network's router, which will take care of passing it on.

To answer, it keeps the network part of its own address, then that of the destination, **using its own mask**, and compares. In binary, "keeping the network part" is very simple: you do a logical **AND** between the address and the mask. A bit stays at 1 only if the address **and** the mask both have a 1 at that position; everything under the mask's 0s is wiped.

Take a machine, Koffi, with address `192.168.1.10/24`.

| Destination | Network part, with the /24 mask | Verdict |
|---|---|---|
| `192.168.1.200` | `192.168.1.0` | same network: send directly |
| `192.168.2.5` | `192.168.2.0` | other network: via the gateway |
| `8.8.8.8` | `8.8.8.0` | other network: via the gateway |

With a mask that falls exactly on a byte (/8, /16, /24), it's easy: you keep whole bytes. With the others, you have to go through binary, or let the tool do it.

## A network's range

All the addresses with the same network part form a **range**. In each range, two addresses are reserved:

- the **first**, with the whole host part set to 0: that's the **network address** itself. It's used to refer to the network, in routing tables for example;
- the **last**, with the whole host part set to 1: that's the **broadcast address**. A packet sent there is received by every machine on the network.

The addresses in between can be given to machines. For a network with an _n_-bit host part, that makes 2ⁿ − 2 usable addresses.

Example with `192.168.1.10/24`: network `192.168.1.0`, broadcast `192.168.1.255`, and 254 usable addresses, from `192.168.1.1` to `192.168.1.254`.

The most interesting cases are those where the boundary cuts a byte in two. Take `172.16.37.9/20`: the first 20 bits are the network part, so two whole bytes plus 4 bits of the third. The third byte, 37, is written `0010 0101`: keep `0010` and set the rest to 0 for the network (`0010 0000`, which is 32) or to 1 for the broadcast (`0010 1111`, which is 47). Result: from `172.16.32.0` to `172.16.47.255`, that's 4,094 machines.

Check with the tool, which this time shows the whole range:

@anim masque ip=172.16.37.9 p=20 plage=1

ii [Two useful exceptions] A **/31** has only two addresses, and keeps neither a network address nor a broadcast address: both are used, to link two routers without waste. A **/32** means a single machine: it's used in routing tables and firewall rules.

### The administrators' tool: ipcalc

On Linux, the `ipcalc` command does all these calculations, and shows the binary alongside. Try it, then check one or two results by hand.

@labo deux vue=reseau node=koffi titre="Working out a range with ipcalc"
koffi: ipcalc 192.168.1.10/24 => the simple case: the boundary falls on a byte
koffi: ipcalc 172.16.37.9/20 => the boundary cuts the third byte
koffi: ipcalc 10.20.30.40 255.255.240.0 => with the mask written in full
koffi: ipcalc 10.0.0.1/31 => two routers, two addresses
koffi: ip -br a => Koffi's address and mask, in CIDR notation

On Windows, `ipconfig` shows the address and the mask written in full ("Subnet Mask"). In PowerShell, `Get-NetIPAddress` gives them in CIDR notation ("PrefixLength"). On a phone, they're in the Wi-Fi network's details.

## Addresses unlike the others

Not all addresses are equal. Some ranges are reserved for specific uses, and you'll come across them often.

| Range | Use |
|---|---|
| `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16` | **Private addresses** (RFC 1918): free to use in any local network, never on the Internet |
| `127.0.0.0/8` | **Loopback**: `127.0.0.1` is your own machine |
| `169.254.0.0/16` | **Fallback** address a machine gives itself when no DHCP server answers. If you see one, DHCP is broken. |
| `100.64.0.0/10` | Reserved for **operators** for CGNAT: when an operator shares one public address among several subscribers |
| `224.0.0.0/4` | **Multicast**: a group of machines (Internet TV, device discovery) |
| `0.0.0.0` | "No address", or "all addresses", depending on context. `0.0.0.0/0` means the whole Internet, in routing tables. |
| `255.255.255.255` | Broadcast to the whole local network, whatever the range |
| `192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24` | Reserved for documentation **examples**. This course's "public" servers use them, so as not to point at any real machine. |

All the others are **public addresses**: they're unique worldwide, and routed on the Internet.

## The great shortage

4.3 billion addresses, minus the reserved ranges, for more than 5 billion Internet users and tens of billions of devices: the sums don't add up. IPv4 addresses are handed out by IANA to five regional registries, one per major region of the world (**AFRINIC** for Africa, RIPE for Europe, APNIC for Asia, ARIN for North America, LACNIC for Latin America), which allocate them to operators and companies.

- In 2011, IANA handed out its very last blocks.
- Between 2011 and 2020, the regional registries ran out one after another. AFRINIC, the last one with any left, now only hands out small blocks, a trickle at a time.
- Today, IPv4 addresses are bought and sold between companies, at several tens of dollars each.

Three workarounds keep things going:

1. **private addresses** and **NAT**, which let a whole household share a single public address (level 3);
2. **CGNAT**, which makes several subscribers share one public address, especially on mobile networks;
3. and above all **IPv6**, with its 128-bit addresses, which solves the problem for good. A whole lesson is devoted to it, right after subnetting.

## Key points

- An IPv4 address is 32 bits, written as four decimal bytes: `192.168.1.10`.
- The mask, in full (`255.255.255.0`) or in CIDR (`/24`), separates the network part from the host part.
- To know whether a destination is a neighbour, the machine compares network parts. Neighbour: send directly. Otherwise: gateway.
- In a range, the first address names the network and the last is for broadcast; 2ⁿ − 2 addresses remain for machines.
- Private addresses (10/8, 172.16/12, 192.168/16), loopback (127/8), fallback (169.254/16), CGNAT (100.64/10): learn to spot them at a glance.
- There are no new IPv4 addresses left: NAT, CGNAT and IPv6 take over.

## Lesson project

Koffi and Ama are plugged into the same cable, and yet they no longer talk to each other. Find out why with `ipcalc`, and fix it.

@tp masque

@quiz
? How many bits are there in an IPv4 address?
- 8
+ 32
- 48
= Four 8-bit bytes. It's the MAC address that has 48.
? What does /24 mean in `192.168.1.10/24`?
- That the machine is the 24th on the network
+ That the first 24 bits form the network part
- That the network contains 24 machines
= It's the number of 1s in the mask: 255.255.255.0.
? Koffi has address `192.168.1.10/24`. To reach `192.168.2.5`, what does he do?
- He sends straight to the machine
+ He hands the packet to his gateway
- He gives up
= 192.168.2.0 isn't his network, 192.168.1.0. He goes through the router.
? What is the broadcast address of the network `10.4.0.0/16`?
- 10.4.0.255
+ 10.4.255.255
- 10.255.255.255
= In /16, the host part is the last two bytes. All set to 1: 255.255.
? Your computer has the address `169.254.17.3`. What happened?
- It's connected directly to the Internet
+ No DHCP server answered, so it gave itself a fallback address
- It's on an operator's network
= The 169.254.0.0/16 range is a last resort. Check the cable, the Wi-Fi or the box.
? How many machines can you put in a /26 network?
- 64
+ 62
- 26
= 6-bit host part: 2⁶ = 64 addresses, minus the network address and the broadcast address.

@projet titre="Neighbours or not?" questions=5 tp=masque
