# DHCP

résumé: How a machine that knows nothing gets its address, gateway and DNS server in a second. The four messages, the lease, your own server, the relay that serves several networks, the security pitfalls, and how IPv6 manages without it.

You walk into a café or a maquis, ask for the Wi-Fi password, and your phone connects. It asked for nothing, yet it immediately receives an IP address, the gateway's address and the DNS server's. It can use them for a few hours. Nobody configured it by hand.

The protocol that does this job is called **DHCP**, for *Dynamic Host Configuration Protocol*. It runs in your home router, in the maquis router, in company servers. Without it, every device would have to be set up by hand, and sooner or later two devices would end up with the same address.

!! [Before you start] You need to know what an IP address, a mask and a gateway are (lesson [IPv4 addresses](#/livre/couche3)), and what UDP is (lesson [Ports, UDP and TCP](#/livre/couche4)). DHCP uses all of them.

## What a machine needs

To talk on an IP network, a machine needs to know four things:

| Information | Example | What it's for |
| --- | --- | --- |
| Its address | 192.168.0.50 | being reachable, signing its packets |
| Its mask | 255.255.255.0 (/24) | knowing who is a direct neighbour and who isn't |
| Its gateway | 192.168.0.254 | getting out of the local network |
| A DNS server | 192.168.0.254 | translating names into addresses |

A DHCP server can hand out many more: a local domain name, a time server, the address of a boot server for diskless machines… Each piece of information is an **option**, identified by a number. The gateway is option 3, the DNS server option 6.

ii [A bit of history] Before DHCP there was RARP, then BOOTP (1985), which was mainly used to boot diskless workstations. DHCP was born in 1993, reusing the BOOTP format. That's why its messages still contain old-fashioned-looking fields, like the boot file name, which hardly anyone uses.

## The four messages

The starting problem is an amusing one: the machine wants an address, but doesn't have one. How do you send a question with no source address, to a server whose address you don't know? Answer: by shouting to everyone. The client sends from the address 0.0.0.0, to the broadcast address 255.255.255.255. Every device on the local network receives the message. Only DHCP servers pay attention to it.

DHCP goes over **UDP**: the client talks from port 68, the server listens on port 67. A complete exchange has four messages, often remembered by their initials, **DORA**:

1. **DISCOVER** (the client, to everyone): "Is there a DHCP server? I need an address." The client includes its MAC address and a randomly chosen transaction number, so it can recognise the replies.
2. **OFFER** (the server): "I can offer you 192.168.0.50, with this gateway and this DNS, for twelve hours."
3. **REQUEST** (the client, to everyone): "I accept the offer from 192.168.0.254." This message is broadcast too. If there were several servers, the others learn this way that their offer was turned down, and withdraw it.
4. **ACK** (the server): "Noted, 192.168.0.50 is yours." The client then configures its network card.

If the requested address is no longer available, the server replies **NAK**, and the client starts again from scratch.

Watch the exchange between your PC and the router in the "Timeline" view. Then open one of the messages in the "Frame" view: you'll find the offered address (the "your IP address" field), the client's MAC address and the list of options.

@labo maison vue=echelle node=moi titre="Your PC asks for an address again"
moi: dhclient -r eth0 => give the address back: the RELEASE message
moi: dhclient -v eth0 => ask for one: DISCOVER, OFFER, REQUEST, ACK
moi: ip -br a => the new address is in place
box: journalctl -u dnsmasq => the same exchange, as the router sees it

Before using the address it received, a careful client checks that nobody else is using it: it sends an ARP request for that address. If someone answers, it refuses the address (DECLINE message) and starts again.

## The lease

A DHCP address is never given away, it's **lent**, for a period called the **lease**. The server records in a file who received which address, and until when. The client, for its part, keeps an eye on the clock:

- **Halfway** through the lease, it asks the server to extend it. It's a simple REQUEST, sent directly to the server rather than broadcast. The server replies ACK, and the counter restarts.
- At **seven eighths** of the lease, if the server still hasn't answered, the client broadcasts the request to any server.
- At the **end** of the lease, with no reply, it gives up the address.

When a machine shuts down cleanly, it can give its address back (RELEASE). Most don't, and the address stays reserved until the lease ends.

What length to choose? A home can afford twelve hours or a day: devices don't change much. An airport Wi-Fi, which sees thousands of visitors go by, prefers an hour or less, so as not to run out of addresses.

Look at the leases on the router's side, then on the Windows side:

@labo maison vue=reseau node=box titre="The router's leases"
box: cat /etc/dnsmasq.conf => the router's DHCP configuration: a range, a duration, a gateway
box: cat /var/lib/misc/dnsmasq.leases => who got what, and until when
win: ipconfig /all => on the Windows side: the DHCP server, the lease, the DNS
win: ipconfig /release => Windows gives its address back
win: ipconfig /renew => and asks for one again

The router here uses **dnsmasq**, a small program found in a large share of home routers. It acts as both the DHCP server and the DNS relay. Since it knows the name of every machine it lends an address to, it can also answer DNS questions about those names: from your PC, `ping ama` works.

## Your own DHCP server

In companies, a separate DHCP server is often installed. For a long time the best known on Linux was **isc-dhcp-server**, from the ISC organisation. Its configuration lives in `/etc/dhcp/dhcpd.conf`, and is easy to read:

```
default-lease-time 600;
max-lease-time 7200;
authoritative;

subnet 192.168.0.0 netmask 255.255.255.0 {
  range 192.168.0.100 192.168.0.200;
  option routers 192.168.0.254;
  option domain-name-servers 192.168.0.1;
}

host imprimante {
  hardware ethernet 08:00:27:aa:bb:cc;
  fixed-address 192.168.0.20;
}
```

- The first two lines set the lease length: ten minutes by default, two hours at most.
- `authoritative` says this server is the only one in charge of the network. If it sees a client claim an address that matches nothing, it replies NAK straight away.
- The `subnet` block describes a network, with the range to hand out and the options. Every line ends with a semicolon: miss one and the server refuses to start.
- The `host` block is a **reservation**: the printer (imprimante), recognised by its MAC address, will always get 192.168.0.20. That's the right way to give a device a fixed address, without setting anything on the device itself.

Set up your server, and watch the four messages go by:

@tp dhcp

ee [isc-dhcp-server has retired] ISC stopped maintaining isc-dhcp-server at the end of 2022. Its successor is called **Kea**. It's configured in JSON, keeps its leases in a file or a database, and is driven through an API. The messages on the wire are exactly the same: what you learn here still applies. On a small installation, dnsmasq does the job very well.

## One server for several networks: the relay

The DISCOVER is broadcast. But a router **never** forwards a broadcast from one network to another: otherwise a single shout would travel round the world. So a DHCP server only serves the network it's plugged into.

Should a company with ten networks (one per floor, one for visitor Wi-Fi, one for phones…) install ten servers? No. On each router, you turn on a **DHCP relay**:

1. The relay listens for DHCP broadcasts on the clients' network.
2. It writes **its own address** on that network into a field of the message, called **giaddr**, then passes the message to the server, in unicast. A unicast message crosses routers without any trouble.
3. The server reads giaddr. That tells it which network the request comes from, and it picks from the right range.
4. It replies to the relay, which hands the reply to the client, on its network.

The server, though, has to know that network. Otherwise it just writes "unknown network segment" in its log, and doesn't reply.

@labo dhcp opt=relais vue=echelle node=pc2 titre="Akouvi's shout stops at the router"
pc2: dhclient -v eth0 => Akouvi shouts, but Pendjari doesn't forward broadcasts
r1: apt install isc-dhcp-relay => the relay installs, but it doesn't know the server yet
r1: printf 'SERVERS="192.168.0.1"\nINTERFACES="eth0 eth1"\n' > /etc/default/isc-dhcp-relay => give it the server, and the interfaces to listen on
r1: systemctl restart isc-dhcp-relay => the relay starts
pc2: dhclient -v eth0 => the request reaches the server… which doesn't reply
serveur: journalctl -u isc-dhcp-server => why: it doesn't know Akouvi's network

Finish the job: describe the second network to the server, and Akouvi will get her address.

@tp relais

On Cisco routers and many others, the command that turns on the relay is called `ip helper-address`. The principle is exactly the same.

## When nobody answers

If no server answers, the client tries again several times, spacing out its requests. Then it gives up. Windows, macOS and many devices then give themselves a fallback address, picked at random in **169.254.0.0/16**. It lets them talk to direct neighbours, but never get out of the network, since there's no gateway.

So an address in 169.254 is a clear signal, one you need to recognise when troubleshooting: **DHCP didn't answer**. The problem is in the cable, the Wi-Fi, or the DHCP server itself.

## DHCP and security

DHCP was designed for networks where everyone trusts everyone. It has no authentication: a client accepts the first offer that arrives. That opens the door to two classic attacks.

- **The rogue DHCP server.** Someone plugs a machine into the network that answers faster than the real server. It hands out correct addresses, but names itself as the gateway, or as the DNS server. All the victims' traffic then goes through it. It also happens by accident: an employee plugs an old home router in the wrong way round, and half the floor gets nonsense addresses.
- **Starvation.** A machine sends thousands of DISCOVERs, each with a fake MAC address. The server lends out its whole range, and the real clients are left with nothing.

xx [The defence: DHCP snooping] Company switches can filter DHCP. You tell them which ports the real servers are on, and they drop any DHCP reply arriving through another port. They can also limit the number of requests per port. Finally, they remember which address was given to which socket, which is then used to block address spoofing. On a public network, never trust the network itself: it's encryption (HTTPS, VPN) that protects you.

## What about IPv6?

IPv6 took a different route. An IPv6 machine doesn't need a server to get an address: that's **SLAAC** (*Stateless Address Autoconfiguration*), which you saw in the lesson [IPv6 for real](#/livre/ipv6). The router regularly announces the network prefix, for example 2001:db8:1::/64, and each machine builds the end of its address itself.

The router's announcement contains two flags that say whether the machine should also ask a **DHCPv6** server for something:

| M flag | O flag | What the machine does |
| --- | --- | --- |
| 0 | 0 | SLAAC alone. The DNS server is given in the announcement itself (RDNSS option). |
| 0 | 1 | SLAAC for the address, DHCPv6 only for other information, such as DNS. This is called "stateless" DHCPv6. |
| 1 | — | The address comes from a DHCPv6 server, which keeps a register of leases, as with IPv4. |

DHCPv6 has its own ports (546 for the client, 547 for the server), and it replaces broadcast with a multicast address reserved for DHCP servers. It's also used for something very important: **prefix delegation**. That's how your home router asks the provider for the block of addresses for the whole house, for example a /56, before announcing a slice of it on each network.

@labo ipv6 vue=echelle node=pc1 titre="The router's announcement, and its flags"
pc1: rdisc6 eth0 => "Stateful address conf.: No": the M flag is 0, no DHCPv6 server for the address
pc1: ip -6 a => the address the machine built itself, from the announced prefix

Not every system follows these flags in the same way. Android, for instance, doesn't take its address from a DHCPv6 server, and relies on SLAAC. That's why IPv6 networks almost always announce their prefix for SLAAC, even when they have a DHCPv6 server.

## Key points

- DHCP gives a machine its **address**, its **mask**, its **gateway** and its **DNS server**, plus other options if needed.
- It goes over **UDP**, from port 68 (client) to port 67 (server), by **broadcast** as long as the client has no address.
- Four messages: **DISCOVER**, **OFFER**, **REQUEST**, **ACK** (DORA). NAK refuses, RELEASE gives the address back.
- The address is lent for a **lease**. The client renews it halfway through, directly with the server.
- A **reservation** always gives the same address to a machine, recognised by its MAC.
- A router doesn't forward broadcasts: to serve several networks, you set up a **relay**. It writes its address in **giaddr**, and the server picks the range for the right network.
- An address in **169.254** means no DHCP server answered.
- DHCP has no authentication: rogue servers and starvation are fought with switches' **DHCP snooping**.
- In IPv6, the machine builds its own address with **SLAAC**. **DHCPv6** is used depending on the announcement's M and O flags, and for **prefix delegation** to home routers.

## Check yourself

@quiz
? Why is the first DHCP message broadcast, to 255.255.255.255?
- To go faster
+ Because the client doesn't have an address yet and doesn't know the server's
- Because DHCP uses TCP
= With no address and no known server, the only option is to shout to the whole network. The client sends from 0.0.0.0, port 68, to port 67.
? Why is the REQUEST broadcast as well?
- Because of a mistake in the protocol
+ So that the other servers know their offer wasn't chosen
- Because the client has lost the server's address
= If there are several servers, each one sees the client's choice, and withdraws its offer if it wasn't picked.
? A machine's lease lasts 12 hours. When does it first ask to extend it?
- After 12 hours
+ After 6 hours, directly with its server
- Every minute
= Halfway through the lease, in unicast. It only switches to broadcast at seven eighths, if its server doesn't answer.
? A DHCP server has to serve a network located behind a router. What's needed?
- Nothing, the router forwards DISCOVERs
+ A DHCP relay on the router, and a subnet block for that network in the server's configuration
- A second DHCP server on that network, necessarily
= The relay forwards in unicast and writes its address in giaddr. The server recognises the network from that address, provided it knows it.
? A Windows PC shows the address 169.254.31.8. What do you conclude?
+ It got no DHCP reply
- It's behind CGNAT
- It has a public address
= That's the fallback address a system gives itself when nobody answers its DISCOVERs. Look at the cable, the Wi-Fi or the DHCP server.

@projet titre="Handing out addresses on two networks" questions=4 tp=dhcp,relais
