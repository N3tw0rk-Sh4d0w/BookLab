# Final project: a small business network

résumé: A company in Cotonou, eighteen people, a branch in Dassa-Zoumè, and a network held together with sticky tape. You're going to rebuild it entirely: the addressing plan, three VLANs behind a single cable, DHCP, a firewall that refuses anything not written down, an internal DNS, an intranet over HTTPS, the tunnel to the branch, IPv6, and a probe watching over it all. Each step draws on a lesson of the course; here, they all have to work together.

Kanvô sells and installs solar kits. The head office is in Cotonou, in a two-storey building near the Saint-Michel crossroads: accounts, the sales team, the manager, a small room where customers wait for their quotes. The Dassa-Zoumè branch has four people and a warehouse.

Nobody really designed the current network. It grew on its own, purchase by purchase. Everyone is plugged into the provider's box, on a single network. The Wi-Fi password is posted up in the waiting room, which means any customer sitting there is on the same network as the file server. That server, by the way, is an old PC sitting under the accountant's desk. As for the branch, it sends its delivery notes by WhatsApp, for want of anything better.

Fifamè, the manager, ended up hiring someone to sort it out: Yélian, who took a course very much like this one. He has already written the plan and bought the equipment. All that's left is to set it all up, and you're going to do it with him.

!! [Before you start] This lesson builds on everything else. The most useful: [VLANs](#/livre/vlan), [Routing](#/livre/routage), [DHCP](#/livre/dhcp), [Firewalls](#/livre/parefeu) and [NAT](#/livre/nat), [DNS](#/livre/dns) and [Encrypted and signed DNS](#/livre/dns-securite), [TLS](#/livre/tls), [VPNs](#/livre/vpn), [IPv6](#/livre/ipv6) and [Programming the network](#/livre/programmer). Allow three hours for the exercises. Nothing forces you to do them in one go.

## The method, before the first cable

Everyone wants to start with the switch. It's concrete, it blinks. But a network built without a plan always ends up like Kanvô's: it works, nobody knows why, and the first outage costs a day.

Yélian followed an approach you can reuse as it is.

1. **Listen to the needs.** Who works where, with what, on which services? What absolutely mustn't go down? Who is allowed to go where? At Kanvô, the answers fit on one page: accounts and sales need the file server and the intranet; passing customers want the Internet and nothing else; the branch must see the server as if it were at head office; and Fifamè wants to know all is well without having to ask.
2. **Write the plan.** The networks, the addresses, the names, the switch ports, the rules for crossing. On paper, or better in a text file, because it will live as long as the network.
3. **Build layer by layer, from the bottom up.** The switch, then routing, then addresses, filtering, names, services. Each step rests on the one before. If DNS doesn't answer, there's no point searching the zone until you're sure the packet reaches Savè.
4. **Check at every step.** A ping, a `dig`, a `curl`. You only move on once the step is validated. It's exactly the approach of [The troubleshooting method](#/livre/depannage), applied in reverse: you build in the order you'd look for faults.
5. **Write the acceptance test before you start.** The list of what must work, and of what must fail. We'll come back to it at the end.

One constraint weighs on everything else, as in many countries: electricity. Power cuts happen, sometimes several times a week. So Yélian has planned a UPS for the switch, the router and the server, and wants everything to restart on its own, in the right state, when the power comes back. A configuration typed by hand and never saved doesn't survive a power cut.

Here's the ground on the day Yélian starts. The plan is already sitting on Zou, the future router.

@labo pme vue=reseau node=zou titre="The ground, before the work"
zou: cat /root/plan.txt => Yélian's plan: networks, addresses, ports, rules
zou: ip -br a => eth1 is connected to the provider, eth0 to the switch has nothing yet
missebo: show vlan => all the switch's ports are still in VLAN 1
mekrou: wg show => at the branch, Mékrou is already calling head office, with no answer
senan: ping -c 1 -W 2 10.10.20.10 => the branch can't reach the server

Mékrou, the branch router, was prepared in advance by Yélian on a visit to Dassa-Zoumè. It sends its calls to head office every twenty-five seconds, and nobody picks up yet. That's normal: the tunnel exists on one side only.

## The addressing plan

The plan starts with a choice that looks harmless: `10.10.0.0/16` for head office, rather than the `192.168.1.0/24` every box offers.

The reason is the tunnel. When a Kanvô salesperson works from home, their box will very probably give them an address in `192.168.1.x` or `192.168.0.x`. If the office network uses the same range, their computer will no longer be able to tell "my living room" from "the office", and the VPN won't work. By choosing a less common range, you avoid that conflict for years.

Then comes the reading rule: **the third byte is the VLAN number**. Office VLAN 10 has the network `10.10.10.0/24`, servers VLAN 20 has `10.10.20.0/24`, guests VLAN 30 `10.10.30.0/24`. When Yélian reads an address in a log two years from now, he'll know at a glance where the packet came from.

A `/24` for fourteen people is generous: 254 addresses. That's deliberate. Phones, printers, cameras, new staff will end up arriving. A range that's too tight means renumbering everything one day, and renumbering a network in service is one of the worst chores of the trade.

The branch has its own network, `10.20.0.0/24`. The choice isn't random: all of head office fits in `10.10.0.0/16`, which lets Mékrou have **a single** route to head office, however many VLANs are added there. It's the route summarisation seen in [Routing](#/livre/routage). The tunnel itself has its own small network, `10.99.0.0/24`, set apart.

For IPv6, Kanvô's provider assigns a `/48`. That's enormous: enough for 65,536 networks of size `/64`, the standard size of an IPv6 local network. Yélian used the same convention as in IPv4: VLAN 10 gets `2001:db8:4b0:10::/64`, VLAN 20 `2001:db8:4b0:20::/64`. Careful, in IPv6 these digits are hexadecimal, and `10` there is sixteen. It doesn't matter: here it isn't a calculation, it's a label that reads the same in both versions.

!! [Documentation addresses] The prefix `2001:db8::/32` is reserved for documentation, like `198.51.100.0/24` in IPv4. These addresses don't exist on the Internet, which is why books use them. In a real project, you'd put in their place the prefix your provider assigns you, often by automatic delegation (DHCPv6-PD).

Guests have no IPv6 for now. It's not an oversight: Yélian wants a working network first, and will add IPv6 for guests once the rest is stable. A plan can, and even should, note what's been put off till later.

What's left is the layout inside each network. Infrastructure equipment takes the first addresses: Zou is `.1` everywhere. Servers have low fixed addresses, Savè is `10.10.20.10`. DHCP hands out from `.100`. None of this is imposed by a standard, but a convention written down and kept to beats no convention at all.

## Three VLANs on a single cable

Why split? Because today, the customer waiting for a quote can see the file server. If their computer is infected, which is nothing exceptional, the server is within reach. Separating the networks means making sure that any crossing from one group to another goes through a router, and therefore a firewall.

Three groups, three VLANs:

- **10, the offices**: the staff's computers. They're allowed to go everywhere.
- **20, the servers**: Savè, and whatever joins it one day. They serve, they don't go fetching.
- **30, the guests**: the Wi-Fi access point in the waiting room. The Internet, and nothing else.

Missèbo, the switch, has eight ports. The first goes to Zou and carries all three VLANs at once: it's a **trunk**, every frame travels on it with its 802.1Q tag. Ports 2, 3 and 4 are in **access** mode, each in a single VLAN: the computer plugged into one never sees a tag and doesn't need to know it exists. Ports 5 to 8, free for now, are **shut down**. A visitor who found a loose cable in the corridor and plugged it into a laptop would land nowhere.

On Zou's side, a single card, `eth0`, connected to the trunk. You create one sub-interface per VLAN on it: `eth0.10`, `eth0.20`, `eth0.30`. Each gets its gateway address, and for the kernel, they're three separate cards. This setup is called a **router on a stick**. It has two weaknesses worth knowing. All traffic between VLANs goes through the same cable twice, there and back: with a gigabit and eighteen people, Kanvô has room to spare. And Zou becomes the point everything must pass through: if it goes down, nobody can talk from one VLAN to another any more. We'll come back to that at the end.

@labo pme vue=reseau node=zou titre="The first VLAN"
missebo: configure terminal => enter configuration mode
missebo: vlan 20 => the servers VLAN
missebo: interface Fa0/1 => Zou's port…
missebo: switchport mode trunk => … now carries tagged frames
missebo: interface Fa0/3 => Savè's port…
missebo: switchport access vlan 20 => … joins VLAN 20
missebo: end => back to normal mode
missebo: show vlan => VLAN 20 and its ports
zou: ip link add link eth0 name eth0.20 type vlan id 20 => a sub-interface for VLAN 20
zou: ip addr add 10.10.20.1/24 dev eth0.20 => the servers' gateway
zou: ip link set eth0.20 up => switch it on
zou: ip -br a => eth0.20@eth0: a virtual card sitting on the real one
save: ping -c 1 10.10.20.1 => Savè reaches its gateway, across the trunk
zou: ip neigh => Zou has learnt Savè's MAC address, on eth0.20

Switch to the **Frame** view during the ping: between Missèbo and Zou, the frame carries tag 20; between Missèbo and Savè, it carries none. The switch adds the tag when the frame leaves for Zou, and removes it when it goes back out to Savè.

### Making it survive a power cut

`ip` commands only change the kernel's state in memory. At the next reboot, and at Kanvô there will be some, the sub-interfaces will have vanished. So they have to be written into the system's configuration.

On a recent Debian, the cleanest way goes through systemd-networkd. A small file describes each VLAN:

```
# /etc/systemd/network/eth0.10.netdev
[NetDev]
Name=eth0.10
Kind=vlan

[VLAN]
Id=10
```

Another attaches them to the physical card:

```
# /etc/systemd/network/eth0.network
[Match]
Name=eth0

[Network]
VLAN=eth0.10
VLAN=eth0.20
VLAN=eth0.30
```

And a last one, per VLAN, gives the addresses:

```
# /etc/systemd/network/eth0.10.network
[Match]
Name=eth0.10

[Network]
Address=10.10.10.1/24
Address=2001:db8:4b0:10::1/64
```

Routing is kept in `/etc/sysctl.d/`, in a file of your own, for example `90-routeur.conf`, with the two lines `net.ipv4.ip_forward = 1` and `net.ipv6.conf.all.forwarding = 1`. The simulator never reboots, which is why the exercises stick to `ip` commands; but on a real machine, a step is only finished once it's written to disk. On the switch, `write memory` plays that role.

## Addresses for everyone

Now a DHCP server is needed for the offices and for the guests. The servers keep their fixed addresses.

For twenty years, the default choice on Linux was ISC's DHCP server, `isc-dhcp-server`. Its publisher stopped maintaining it at the end of 2022 and recommends its successor, **Kea**, more modern, driven through an API, but also heavier to set up. For a network the size of Kanvô's, Yélian preferred **dnsmasq**: a single small configuration file, and a program already running on millions of boxes and routers.

dnsmasq can serve several networks at once. When a request arrives, it looks at which card it came in on, and picks the range matching that card's network. A request received on `eth0.10` falls in the range `10.10.10.100` to `.199`, a request received on `eth0.30` in the guests' range. Nothing more to specify.

But the options must differ: the gateway isn't the same, and above all neither is the DNS server. The offices will query Savè, which knows the internal names; the guests, a public resolver. For this, dnsmasq uses **tags**. `set:bureaux` in the range line sticks the tag "bureaux" (offices) on every machine served by that range; `tag:bureaux` in an option line reserves it for the machines carrying that tag.

Two lines at the top of the file deserve an explanation. `port=0` switches off dnsmasq's built-in DNS server. By default, it starts one, and Yélian doesn't want two name servers that could contradict each other: names are Savè's job. `dhcp-authoritative` tells dnsmasq it's the only DHCP server on these networks. When a laptop comes back from a weekend with an old lease dnsmasq doesn't know, it answers straight away instead of leaving it waiting.

Leases last two hours. For the offices, it's a cautious choice; for the guests, it's a necessity. A customer who spends twenty minutes in the waiting room mustn't keep their address all day, or the range ends up running dry.

!! [Guest Wi-Fi] Putting the access point in a separate VLAN isn't enough. You also need **client isolation** on the access point itself, so that two guests can't see each other, and real encryption: WPA3 preferably, WPA2 at the very least. A password posted on the wall is still a password: it encrypts what goes through the air, even if everyone knows it. See [Wi-Fi today](#/livre/wifi).

## The firewall: anything not written down is refused

This is the heart of the project. All the VLAN splitting is worthless if Zou lets everything through from one network to another.

Before writing a single rule, Yélian drew up the **flow matrix**: for each source, what it's allowed to reach.

| From ↓ to → | Offices | Servers | Guests | Internet | Zou itself |
|---|---|---|---|---|---|
| Offices | yes | yes | yes | yes | SSH, DHCP, ping |
| Branch (tunnel) | yes | yes | yes | yes | SSH, ping |
| Servers | no | — | no | yes | ping |
| Guests | no | no | — | yes | DHCP, ping |
| Internet | no | no | no | — | WireGuard, ping |

The firewall is nothing but the translation of this table. If a rule doesn't match any cell, it has no business being there. If a cell has no rule, it's refused.

The file `/etc/nftables.conf` starts with `flush ruleset`, which wipes everything that existed. The file thus describes the complete state of the firewall, not a change to the previous state. Next come four `define`s, names for the cards. Writing `$INVITES` (guests) rather than `"eth0.30"` makes the rules readable, and if the card is renamed one day, you only change it in one place.

The table `inet filtre` handles IPv4 and IPv6 in one go. It's one of nftables' big advances over iptables, which needed two separate rule sets, with the very real risk of forgetting the second. It has two chains, both on `policy drop`.

The **input** chain deals with what's meant for Zou itself. First it accepts replies to connections already open (`ct state established,related`): that's what lets Zou receive the replies to its own requests. It drops what connection tracking judges inconsistent (`invalid`), accepts the loopback and ICMP. Then come the precise openings: SSH from the offices and the tunnel only, DHCP from the offices and guests, WireGuard from the Internet. Everything else is counted, logged with the prefix `zou-entree-refusee` ("zou-input-refused"), and dropped.

Why accept ICMP to Zou? Because blocking ping is false security. It mostly gets in the way of troubleshooting, and rejecting all ICMP messages would break useful things, like neighbour discovery in IPv6, which runs entirely over ICMPv6.

The **forward** chain deals with what crosses Zou from one network to another. The offices and the tunnel can go everywhere. Servers and guests can only go out to the Internet, via `eth1`. A guest who tries to reach Savè, even with a simple ping, is refused and leaves a `zou-passage-refuse` ("zou-crossing-refused") trace in the log. ICMP error messages linked to an allowed connection still get through thanks to `related`: path MTU discovery keeps working.

Why aren't servers allowed to go to the offices? Because a server almost never initiates anything towards the computers. It answers. If Savè were ever compromised, it couldn't attack the staff's computers. Its replies go back without trouble: they belong to connections opened from the offices, and the first rule lets them through.

The second table, `ip nat`, holds a single rule: everything going out through `eth1` takes Zou's public address (`masquerade`). It exists only in IPv4. In IPv6, every machine has a public address, there's no translation, and it's the forward chain, with its `drop` policy, that stops the Internet from coming in.

!! [Don't lock yourself out] A `policy drop` firewall loaded remotely over SSH can cut you off from the machine at the slightest mistake. Always check the syntax first, with `nft -c -f /etc/nftables.conf`. If you're working remotely, keep a local console within reach, or schedule an automatic rollback a few minutes later, which you cancel once the connection is confirmed. Yélian is on site, with a keyboard plugged into Zou: that's the safest solution.

## A DNS for the house

Typing `10.10.20.10` to open the intranet is something nobody will do for long. Names are needed, and so an internal domain.

The choice of name has a history. For years, everyone invented their own: `.local`, `.lan`, `.corp`, `.home`. It was fragile. `.local` is reserved for the multicast DNS (mDNS) of printers and phones, and using it for real DNS causes odd conflicts. As for the others, nothing guaranteed they wouldn't one day be sold as real domains. In 2024, ICANN finally settled it: **`.internal` is reserved for private networks** and will never exist on the Internet. So Kanvô will have `kanvo.internal`.

The other good option is a subdomain of a domain the company already owns, for example `int.kanvo.bj`. It has an advantage we'll see with HTTPS. But it assumes you've bought that domain, and Kanvô hasn't yet.

Savè, running BIND, will play **two roles**. It's **authoritative** for `kanvo.internal`: it holds the zone, it's the one that knows the answer. And it's the **resolver** for the staff: for any other name, it fetches the answer from the Internet, checks it, keeps it in cache.

The file `named.conf.options` sets up that second role. The line `acl personnel` (staff) defines a named list: the offices, the servers, the branch, the tunnel and the IPv6 prefix. Then `allow-recursion { personnel; }` reserves resolution for that list. This is essential. A resolver open to anyone sooner or later gets used for amplification attacks: someone sends it small questions while posing as their victim, and the server drowns the victim in large answers. See [Encrypted and signed DNS](#/livre/dns-securite). Here, the firewall already shields Savè from the Internet, but one protection is never enough: you put in two.

`forwarders { 9.9.9.9; }` sends the questions through a public resolver rather than starting from the root every time. And `dnssec-validation auto` makes Savè check the DNSSEC signatures of every answer. If someone, somewhere along the way, forged a signed answer, Kanvô's computers would get an error rather than a false address.

The zone file `db.kanvo.internal` holds the names themselves. The SOA at the top gives the serial number, which has to be increased at every change. The convention of the date followed by a counter, `2026011201`, tells you when the last change was made. Next come the name server, Savè's addresses in IPv4 (A record) and IPv6 (AAAA), and the most interesting line: `intranet IN CNAME save`. The intranet has no address of its own; it's another name for Savè. The day it moves to another machine, you'll change that one line, and all the staff's bookmarks will keep working.

Before restarting BIND, two checks: `named-checkconf` for the configuration, `named-checkzone` for the zone. One forgotten semicolon in a BIND file, and the server refuses to start. Better to find out before you've stopped it.

## The intranet over HTTPS, even inside

You sometimes hear that inside the network, HTTPS is pointless. That's wrong, for at least three reasons. The office Wi-Fi carries passwords, and an internal network isn't a trusted network. Browsers mark HTTP pages as "not secure", which teaches staff to ignore warnings, the worst habit there is. And many modern web features (the clipboard, the camera, installable apps) only work on an HTTPS page.

The problem is the certificate. Let's Encrypt and the other public authorities only sign for names that exist on the Internet. `intranet.kanvo.internal` isn't one, and never will be.

There are two solutions. The first: have a real domain (the famous `int.kanvo.bj`) and obtain a public certificate through the DNS-01 challenge, which proves you control the domain by publishing a record, without the server needing to be reachable from the Internet. The second: have **your own certificate authority**, and get the company's computers to recognise it.

Yélian takes the second, and Caddy makes it almost invisible. The line `tls internal` in the Caddyfile is enough. On first start, Caddy makes a root authority valid for ten years, an intermediate authority valid for seven days, and signs with it a twelve-hour certificate for the intranet. It renews all of this on its own, well before expiry. Certificates this short are a protection in themselves: a stolen key is only good for a few hours.

What remains is trusting the root. On a Debian or Ubuntu computer, you copy its certificate into `/usr/local/share/ca-certificates/` and run `update-ca-certificates`. On Windows, a group policy installs it on every computer in a domain; on phones, the device management tool (MDM) takes care of it. Firefox, which has its own certificate store, can be set to read the system's.

!! [The root's key] Any machine that trusts Kanvô's root will accept **any** certificate signed by it, for any name, including that of the manager's bank. The private key of this root is therefore the most precious secret on the network. It must never leave Savè, and only Caddy should be able to read it. Some internal authorities can restrict their root to a specific domain (X.509 *name constraints*); when the tool allows it, it's a very good precaution.

## The branch, through a tunnel

Dassa-Zoumè is two hundred kilometres away. Laying a cable is out of the question, and so is renting a dedicated line, which costs a fortune. Each site has its own Internet connection: you're going to build an encrypted tunnel between their two routers, with WireGuard, as in [VPNs](#/livre/vpn).

It's a **site-to-site** VPN. Unlike the VPN of an employee on the road, the branch's computers install nothing: their gateway, Mékrou, sends into the tunnel everything meant for `10.10.0.0/16`, and Zou does the same in the other direction for `10.20.0.0/24`. For Sènan, at the branch, Savè is simply a reachable machine, a little further away than the others.

@labo pme vue=reseau node=mekrou titre="A tunnel waiting"
mekrou: cat /etc/wireguard/wg0.conf => the branch's configuration, prepared by Yélian
mekrou: wg show => packets sent, none received: nobody answers at head office
mekrou: ip route => the route to all of head office already goes through wg0
senan: ping -c 1 -W 2 10.10.20.10 => the packet enters the tunnel… and is lost

Look at Mékrou's configuration. `Endpoint` gives Zou's public address: Mékrou is the one calling. `PersistentKeepalive = 25` makes it send a small packet every twenty-five seconds, so that the tunnel stays open even when nobody's using it, and the boxes or firewalls along the way don't forget the association. On Zou's side, there'll be no `Endpoint`: Zou will learn Mékrou's address from the first authentic packet it receives, and will follow it if it changes, for example after the branch's connection drops.

The `AllowedIPs` play their double role. Going out, they say which destinations to send into the tunnel: `wg-quick` automatically derives from them the route you've just seen. Coming in, they say which source addresses to accept: Zou will only let in from the tunnel what comes from `10.99.0.2` or from `10.20.0.0/24`. A branch machine can't pass itself off as a head-office computer.

Note too what Mékrou **doesn't send** into the tunnel: the rest of the Internet. When Sènan visits a website, the request goes straight out through the branch's connection. This *split tunnel* avoids routing all the branch's traffic through Cotonou, which would load the head office connection for nothing.

Last point: the keys. Each router has its own, and the private key never leaves its machine. Only public keys are exchanged. They're not secret at all, but they must be **authentic**: if someone swapped Mékrou's key for their own during the exchange, it's with them that Zou would open the tunnel. Yélian copied them out in person, on site. Failing that, a phone call to read back the last few characters is enough.

## IPv6 in the offices

The office computers will get an IPv6 address, with no DHCP server. It's the SLAAC mechanism seen in [IPv6](#/livre/ipv6): Zou regularly announces on VLAN 10 "I'm a router, and this network's prefix is `2001:db8:4b0:10::/64`". Each computer adds 64 bits of its own choosing and makes up its address.

On Linux, it's **radvd** that sends these announcements. Its file says which card to announce on, which prefix, and two flags: `AdvOnLink` (machines with this prefix are neighbours, they talk directly) and `AdvAutonomous` (they can make up their address on their own). The `RDNSS` line adds the DNS server's address to the announcement, here Savè in IPv6.

Why not DHCPv6, closer to what we know in IPv4? Because Android, which runs most phones, has never accepted it for getting an address. SLAAC works everywhere, so you start with that.

A point that often surprises: with SLAAC, computers often have **several** IPv6 addresses. One, stable, is for being reached; others, temporary and changing, are for going out on the Internet without being tracked from one site to the next. It's normal: on a real computer, `ip -6 a` often shows two or three.

The firewall needs no changes. The `inet` table already filters IPv6 like IPv4, with the same rules. That was the whole point of writing it that way.

## Monitoring: a probe

There's a simple rule in running networks: the first person to learn of an outage should never be the customer, or the manager. The machine has to say so first.

Yélian wrote a small probe in Python, `/root/sonde.py` (*sonde* is French for "probe"). It checks four things: does the internal DNS answer? Does the intranet accept HTTPS connections? Can the branch be reached through the tunnel? Does the Internet answer? For DNS, it builds its own question, byte by byte, exactly as in [Programming the network](#/livre/programmer). For the rest, a simple TCP connection is enough: if the port answers, the service is alive.

The most important part is in its last line: `sys.exit(pannes)` (*pannes*: failures). The **exit code** is the number of services down. Zero means all is well. It's the convention of all Unix, and it's what lets you plug the probe into anything.

@labo pme vue=reseau node=zou titre="The probe, before the work"
zou: cat /root/sonde.py => four checks, one line each
zou: python3 /root/sonde.py => before the work, almost everything is down
zou: echo $? => the exit code: the number of failures

On a real machine, you'd run it every five minutes with a systemd timer, two small files:

```
# /etc/systemd/system/sonde.service
[Unit]
Description=Kanvô network probe

[Service]
Type=oneshot
ExecStart=/usr/bin/python3 /root/sonde.py
```

```
# /etc/systemd/system/sonde.timer
[Unit]
Description=Run the probe every five minutes

[Timer]
OnBootSec=2min
OnUnitActiveSec=5min

[Install]
WantedBy=timers.target
```

After a `systemctl enable --now sonde.timer`, each run leaves its result in the journal (`journalctl -u sonde`). What's left is to warn someone on failure: an `OnFailure=` line in the service can trigger sending a message.

To go beyond a script, there's no shortage of free tools. **Uptime Kuma** offers a ready-made dashboard and sends alerts by email, SMS or messaging app. **Prometheus** with its *blackbox exporter* does the same at large scale, with graphs in Grafana. **LibreNMS** queries switches and routers over SNMP and draws their traffic. One precaution holds for all of them: a probe at head office can't warn you that all of head office is down. A second one, at the branch, watching head office through the tunnel, covers that case.

## The acceptance test

In French the word is *recette*, borrowed from construction: it's the walkthrough where you check, list in hand, that the work does what was planned. For a network, the acceptance test has two columns, and the second matters as much as the first.

What **must work**: an office computer gets an address, resolves `intranet.kanvo.internal`, opens the intranet over HTTPS with no warning, goes out to the Internet. A guest phone gets an address and goes out to the Internet. Sènan, at the branch, reaches Savè and resolves internal names. Comlan has an IPv6 address and reaches Savè over IPv6. The probe shows four OKs.

What **must fail**: a guest can't reach Savè, by ping or by HTTPS. A guest can't use Savè as a resolver. Nobody on the Internet can open an SSH connection to Zou. A free switch port gives access to nothing.

Negative tests are the ones people forget. A firewall that lets everything through passes every test in the first column perfectly. It's by checking what must be refused, and finding the trace of the refusal in the log (`journalctl -k`) and in the rule's counter, that you know it's doing its job.

## Document, back up, keep it going

A network doesn't stop on acceptance day. It lives, it changes, and someone other than Yélian will have to look after it one day, if only during his holidays.

**The plan stays up to date.** The file `/root/plan.txt` isn't a building-site draft; it's the reference document. Every new machine with a fixed address, every new rule goes into it. A diagram, even hand-drawn and photographed, usefully complements the text.

**Configurations go into Git.** On Linux machines, the `etckeeper` tool automatically records `/etc` in a repository on every change: you can always see what changed, when, and go back. Better still, you describe the whole network in an Ansible repository, as in [Automating the network](#/livre/automatiser). The day Zou gives up the ghost, a new machine and one command are enough to recreate it.

**Backups follow the 3-2-1 rule.** Three copies of the data, on two different media, one of them off site. For Kanvô: the files on Savè, a copy every night to a disk at the branch, through the tunnel, and an external disk Fifamè takes home once a week. A backup you've never tried to restore is only a hope: Yélian plans a restore test every quarter.

**Access is named.** One account per administrator, SSH keys rather than passwords, and the few shared secrets (the switch, the Wi-Fi access point) in a password manager. And the provider's support number, with the contract reference, somewhere you'll find it during an outage.

## What's still missing

Kanvô's network is clean, but it isn't complete, and it's better to know that than to find out.

- **Zou is alone.** If it goes down, everything stops. A second machine with keepalived and the VRRP protocol could take over its address in a few seconds. For a small business, a spare machine, configured and stored in a cupboard, plus the configurations in Git, is often a reasonable compromise.
- **A single Internet connection.** A 4G dongle or router as backup, with automatic failover, would keep at least the branch and email online during a provider outage.
- **The staff Wi-Fi** would deserve WPA3-Enterprise: each employee connects with their own credentials, checked by a RADIUS server (802.1X), and someone leaving no longer means changing everyone's password.
- **The time.** Certificates, logs and authentication depend on it. An NTP client like chrony must run everywhere, and Zou can serve the time to the others.
- **Updates.** `unattended-upgrades` applies security fixes on its own on Debian machines. The firmware of the switch and the access point has to be watched by hand.
- **The recovery plan.** Write down, in black and white, what you do if Savè burns, and how long it takes to get going again.

None of these lines is urgent on day one. All of them will become so one day.

## What now?

If you've made it this far, you know things that many people who work in IT don't. You know what a frame contains and why a switch forwards it where it does. You can read a routing table, follow a TCP handshake, explain what a box does when it translates addresses. You know what a browser checks before showing a padlock, and what a tunnel hides, or doesn't. And you've just built, from end to end, the network of a real small company.

What comes next is up to you, but a few paths have proved themselves.

**Build a lab.** An old PC with a hypervisor, a few virtual machines, or tools like containerlab that launch dozens of virtual routers on a laptop. Rebuild Kanvô for real, break it, fix it.

**Read the sources.** The RFCs, which you've come across throughout the course, are less dry than people say, and they're the reference. The documentation for nftables, BIND and WireGuard is excellent.

**Watch the packets go by.** Wireshark on your own machine, during an ordinary day, will still teach you things. It's what the simulator has tried to show you with every command.

**Aim for a certification if your job requires it.** The big manufacturers and the organisations of the Linux world offer them at every level. They don't replace practice, but they open doors.

And one day, someone will ask you why the Internet is slow, why the Wi-Fi isn't working, or how to connect two offices. You'll know where to start.

## Exercises

Here's the complete build, in nine steps. Each draws on a section of this lesson, and each is checked before moving on to the next, as Yélian did at Kanvô.

@tp projet-final

## Key points

- A network is designed before it's cabled: the needs, the plan, then building layer by layer, checking each step.
- A good addressing plan can be read: an uncommon range to avoid conflicts with VPNs, a byte that repeats the VLAN number, networks that summarise into one route.
- VLANs separate the groups; a router on a stick connects them over a single cable, and its firewall decides what gets through.
- The firewall is the translation of a flow matrix. Anything not written down is refused, and an `inet` table covers IPv4 and IPv6 at once.
- An internal DNS uses `.internal` or a subdomain you own. It only resolves for the staff, and it checks DNSSEC.
- HTTPS has its place inside too. An internal authority with short certificates makes it possible, provided you distribute its root and guard its key well.
- A site-to-site tunnel connects two whole networks; the AllowedIPs filter on the way in and route on the way out.
- A probe with a reliable exit code, an acceptance test that also checks what must fail, configurations in Git and tested backups make a network last.

## Project

@quiz
? Why did Yélian choose 10.10.0.0/16 rather than 192.168.1.0/24 for head office?
- Because 192.168 addresses are reserved for boxes
+ To avoid a conflict with the box network of an employee connecting from home over the VPN
- Because a /24 can't contain VLANs
= Most boxes use 192.168.0.x or 192.168.1.x. If the office uses the same range, a computer connected over the VPN no longer knows which addresses are local and which are at the office.
? A customer plugs a laptop into port 6 of Missèbo, in the corridor. What happens?
- It lands in VLAN 1, the default
- It lands in the guest VLAN
+ Nothing: the port is shut down
= Unused ports are closed with shutdown. You switch them back on one by one, when you plug something in, putting them in the right VLAN.
? A guest phone tries to open https://intranet.kanvo.internal. Where does its attempt stop?
- On the switch, which refuses to pass from VLAN 30 to VLAN 20
+ In Zou's forward chain, which has no rule from guests to servers
- On Savè, whose Caddy refuses guests
= The switch never connects two VLANs: any crossing from one VLAN to another goes through Zou. Its forward chain, on policy drop, only allows guests out to eth1, the Internet. The refusal leaves a "zou-passage-refuse" line in the log.
? Why does the dnsmasq file contain "port=0"?
- So that dnsmasq picks its own port
+ To switch off its built-in DNS server: names are Savè's job
- To disable DHCP on the switch's free ports
= By default, dnsmasq also starts a DNS server. Here, Zou only does DHCP, and DNS stays in the hands of a single server, Savè.
? Savè agrees to resolve Internet names for the staff, but not for just anyone. Why this restriction?
- To save the head office connection
+ A resolver open to all can be used for amplification attacks
- Because DNSSEC only works with an acl
= By spoofing a victim's address, an attacker gets the resolver to send large answers to that victim. allow-recursion { personnel; } limits the service to Kanvô's networks.
? Comlan sees a certificate error on the intranet, even though Caddy is running fine. What's the most likely cause?
- The twelve-hour certificate has expired
+ Comlan's computer doesn't yet trust the root of Caddy's internal authority
- Names in .internal can't have a certificate
= Caddy renews its certificates itself well before expiry. But no computer knows the authority it created out of the box: its root has to be installed on each one (update-ca-certificates on Debian).
? On Zou, the WireGuard configuration has no Endpoint line for Mékrou. How does Zou know where to send its packets?
- It sends them to the Internet's broadcast address
- It queries DNS to find Mékrou
+ It learns Mékrou's address from the first authentic packet received from it, and follows it if it changes
= Mékrou is the one calling, with PersistentKeepalive to keep the way open. WireGuard remembers the address the last valid packet from each peer came from.

@projet titre="Kanvô's network" questions=7 tp=projet-final
