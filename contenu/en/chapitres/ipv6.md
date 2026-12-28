# IPv6 for real

résumé: 128-bit addresses, enough to give a public address to every grain of sand: how to read them and shorten them, how a machine makes its own all by itself, and where IPv6 stands in 2026.

IPv4 has been short of addresses for more than ten years. Engineers saw it coming: as early as 1995 they published the next version, **IPv6**. (Version 5 did exist, for an experimental protocol for streaming voice and video, so the number was already taken.)

IPv6 isn't just an extension of IPv4. It takes the opportunity to tidy up: no more broadcast, no more NAT, a machine that configures itself. Chances are your phone is using it right now, without you ever having noticed.

## 128 bits

An IPv6 address is **128 bits** long, four times as long as an IPv4 address. That gives 2¹²⁸ addresses, about 3.4 × 10³⁸: three hundred and forty undecillion. Enough to give billions of addresses to every human being, every object, and every object that doesn't exist yet.

It's written in **hexadecimal**, in eight groups of 16 bits (four digits) separated by colons:

```
2001:0db8:0000:0000:0000:0000:0000:0080
```

### Shortening it

That's long. Two rules let you shorten it:

1. in each group, you can **drop leading zeros**: `0db8` becomes `db8`, `0080` becomes `80`, `0000` becomes `0`;
2. once in the address, a **run of all-zero groups** can be replaced by `::`.

```
2001:0db8:0000:0000:0000:0000:0000:0080
2001:db8:0:0:0:0:0:80        (rule 1)
2001:db8::80                 (rule 2)
```

Why only once? Because with two `::`, you could no longer tell how many zeros each one stands for. And when there are several runs of zeros, you shorten the longest (and the first, if they're equal).

| Full address | Shortened |
|---|---|
| `fe80:0000:0000:0000:0a00:27ff:fe00:494d` | `fe80::a00:27ff:fe00:494d` |
| `2001:0db8:0001:0000:0000:0000:0000:0001` | `2001:db8:1::1` |
| `0000:0000:0000:0000:0000:0000:0000:0001` | `::1` |
| `2001:0db8:0000:0000:0001:0000:0000:0001` | `2001:db8::1:0:0:1` |

ii [In a web address] The colons in an IPv6 address get mixed up with the one that introduces the port. So in a browser or with curl, the address goes in square brackets: `http://[2001:db8::80]:8080/`.

### Prefix and mask

As in IPv4, an IPv6 address splits into a network part and a host part, and the length of the network part is written after a slash: `2001:db8:1::1/64`. No more masks written in full, only CIDR notation.

And in IPv6, almost every local network is a **/64**: 64 bits for the network, 64 bits for the machine. So a single local network holds 2⁶⁴ addresses, eighteen quintillion. It seems absurd, and it's deliberate: with that much room, a machine can pick its address at random with no risk of a clash.

Your Internet provider doesn't give you a /64 but a bigger block: often a **/56** (256 /64 networks) or a **/48** (65,536 networks). Enough for a network for the house, one for guests, one for connected gadgets, without counting.

## Families of addresses

An IPv6 machine almost always has **several addresses** at once. You need to be able to tell them apart:

| Prefix | Name | Use |
|---|---|---|
| `2000::/3` (start with 2 or 3) | **Global** | Unique worldwide, reachable on the Internet. The equivalent of a public address. |
| `fe80::/10` | **Link-local** | Every IPv6 card has one, made by itself at start-up. It's only used on the local network, and never crosses a router. |
| `fd00::/8` | **Unique local** (ULA) | For an internal network that mustn't be reachable from the Internet. The equivalent of private addresses, but drawn at random to avoid duplicates. |
| `::1/128` | Loopback | Your own machine, like `127.0.0.1` |
| `ff00::/8` | **Multicast** | A group: `ff02::1` (all machines on the link), `ff02::2` (all routers on the link) |
| `::/128` | Unspecified | "No address yet" |
| `2001:db8::/32` | Documentation | Reserved for examples. The ones in this course are among them. |

!! [No more broadcast] IPv6 has **no** broadcast address. What used to be sent "to everyone" in IPv4 is now sent to a specific multicast group, which only disturbs the machines concerned. The ARP protocol, which shouted "Who has this address?" to the whole network, is replaced by **NDP**: you'll see how it works in the lesson "ARP, NDP and ICMP".

## An address without asking: SLAAC

In IPv4, a machine arriving on a network asks a DHCP server for an address. In IPv6, it can **make one itself**. That's **stateless address autoconfiguration**, or **SLAAC**. Here's what happens when your laptop joins the Wi-Fi:

1. the card first makes itself a **link-local** address, in `fe80::`. It checks that nobody else is using it (this is called duplicate address detection);
2. with that address, it calls out to the all-routers group, `ff02::2`: "Is there a router here?";
3. the router replies with an **advertisement** (_Router Advertisement_): "I'm the gateway, and this network's prefix is `2001:db8:1::/64`";
4. the machine sticks **64 bits of its choosing** after that prefix. It has a global address and a gateway. Done.

Routers also send these advertisements on their own, regularly: a machine that listens patiently ends up getting the information without asking.

### How to choose the 64 bits?

The first versions built the host part from the card's **MAC address**: cut the MAC in two, slip `ff:fe` into the middle, and flip one bit. That's the **EUI-64** method. In the simulator you'll recognise its tell-tale `ff:fe`: `fe80::a00:27ff:fe00:494d` comes from the MAC `08:00:27:00:49:4d`.

The problem: the host part became the same on every network, at home, at work, at the café. A website could recognise you everywhere. So modern systems dropped that method in favour of two others:

- a **stable but secret** address, drawn at random for each network, which doesn't change as long as you stay on that network;
- **temporary** addresses, renewed regularly (often daily), used for outgoing connections to the Internet.

That's why `ip -6 a` or `ipconfig` on your real machine often shows three or four IPv6 addresses at once.

ii [What about DHCPv6?] There's also a DHCP for IPv6, which companies use to keep control over the addresses handed out. It's the router's advertisement that tells machines whether to use it. Android, for example, only partly supports it: so most consumer networks rely on SLAAC.

## Your turn: an IPv6 network

Here's a small all-IPv6 network. **Kossi** and **Assiba** are plugged into the switch **Ganhi**; the router **Ouémé** connects them to the server **Ganvié**. Kossi hasn't been configured at all.

@labo ipv6 vue=coupe node=pc1 titre="An address without asking"
pc1: ip -6 a => only the link-local address, in fe80, exists for now
pc1: rdisc6 eth0 => Kossi solicits the router, which gives him the prefix
pc1: ip -6 a => a global address has appeared, built on the prefix
pc1: ip -6 route => the gateway is given by its fe80 address
pc1: ping -c 2 2001:db8:2::80 => and the server answers, over IPv6
pc2: ip -6 a => Assiba heard the same advertisement and configured herself too

Click the lines of `rdisc6`: each one is explained. You'll see the flags that say whether a DHCPv6 server is needed or not, and the address's lifetime.

## IPv4 and IPv6 side by side

IPv6 isn't replacing IPv4 overnight: the two live side by side, probably for a long time yet. The most common approach is called **dual stack**: each machine has both an IPv4 address and one or more IPv6 addresses, and uses one or the other depending on what the recipient understands.

When you open a website, your machine asks DNS for both its addresses: the **A** record (IPv4) and the **AAAA** record (IPv6). Then it starts a race: it tries IPv6, and if the answer is a few tens of milliseconds late, it tries IPv4 in parallel and keeps whichever answers first. This method is called **Happy Eyeballs**, and it's why a badly configured IPv6 network doesn't stop you browsing.

Some networks go further and use **only** IPv6, especially mobile operators. To reach sites that are still IPv4-only, the operator translates along the way: those are the **NAT64**, **DNS64** and **464XLAT** techniques. Your phone copes without asking you anything.

### Where do things stand in 2026?

According to figures published by Google, roughly **half** its users worldwide connect over IPv6. The gaps between countries are huge: over 70% in France, Germany or India, barely a few percent in other countries, many of them in Africa, where deployment is advancing mainly through mobile networks. The big sites (search engines, social networks, video platforms) have almost all been reachable over IPv6 for a long time.

!! [No NAT, so a firewall] In IPv6, every device in the house has a global address, reachable in theory from the whole Internet. So what protects your devices is no longer NAT, but the box's **firewall**, which by default blocks anything arriving from outside that wasn't asked for. Every serious box does this. You'll learn to write these rules in level 5.

### And on your real machine?

| System | See your IPv6 addresses | Test |
|---|---|---|
| Linux | `ip -6 a`, `ip -6 route` | `ping -6 google.com`, `curl -6 https://…` |
| Windows | `ipconfig` ("IPv6 Address", "Temporary IPv6 Address") | `ping -6 google.com` |
| macOS | `ifconfig`, or the network's details | `ping6 google.com` |
| All | — | IPv6 test websites tell you whether your connection supports it |

## Key points

- An IPv6 address is 128 bits, in eight hexadecimal groups. Leading zeros are dropped, and one single run of zero groups becomes `::`.
- A local network is almost always a /64; a home often receives a /56 or a /48.
- Global (2000::/3), link-local (fe80::/10), unique local (fd00::/8), multicast (ff00::/8), loopback (::1): a machine has several at once.
- No broadcast in IPv6: multicast instead, and NDP instead of ARP.
- With SLAAC, the router advertises a prefix and each machine makes its own address. Modern systems draw it at random and change it regularly.
- IPv4 and IPv6 live side by side (dual stack, Happy Eyeballs). Without NAT, it's the box's firewall that protects the home.

## Lesson project

Kossi has no configuration. Let him make himself an address, reach the server over IPv6, and find out who replaced ARP.

@tp ipv6

@quiz
? How do you shorten `2001:0db8:0000:0000:0000:0000:0000:0001`?
- 2001:db8:0:1
+ 2001:db8::1
- 2001:db8::0::1
= Drop the leading zeros, and replace the run of zero groups with ::, just once.
? A machine has the address `fe80::a00:27ff:fe00:494d`. What do you conclude?
- It's reachable from the Internet
+ It's its link-local address, valid only on its local network
- It has no network card
= Every IPv6 card has one in fe80. It never crosses a router.
? How does an IPv6 machine get its global address with SLAAC?
- It asks a DHCP server for it
+ The router advertises the prefix, and the machine adds 64 bits of its choosing
- It takes the box's address
= That's stateless autoconfiguration: no server keeps a list of addresses.
? Why don't modern systems use the MAC address to build their IPv6 address any more?
+ Because it would let the device be recognised on every network
- Because the MAC address is too short
- Because IPv6 forbids MAC addresses
= The host part would have been the same everywhere. So it's drawn at random and changed regularly.
? In IPv6, what protects the devices in the house from connections coming from the Internet?
- The box's NAT
+ The box's firewall
- The fe80 address
= There's no NAT in IPv6. The box's firewall blocks anything arriving that wasn't asked for.

@projet titre="A network with no DHCP and no NAT" questions=4 tp=ipv6
