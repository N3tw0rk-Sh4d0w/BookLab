# The troubleshooting method

résumé: Troubleshooting a real network means running an investigation: narrow it down, look for what changed, form a hypothesis, put it to a test that can say no, fix, check, then write it up. With the right tools at each layer, the tests that lie, and ten faults taken from real life. Then the level project: securing the Calebasse's network.

In level 3, you learnt to climb the layers: the interface, the address, the gateway, the Internet, DNS, the port, the service. That ladder is enough for an unplugged cable or a mistyped DNS entry, and it will remain your first reflex.

The trouble is, real-life faults rarely present themselves so neatly. They come with a story, often a false one ("I didn't touch anything"). They affect one machine in three, only in the mornings, or "since the power cut". Sometimes two small defects add up. And sometimes a test succeeds while everything is broken, which is far worse than a test that fails.

This lesson gives you three things. First, a method that holds up even when the story is wrong. Then, at each layer, the tool that **proves** rather than suggests. Finally, ten faults, ordered from the simplest to the sneakiest. The level project closes the lesson: you'll take over the Calebasse's network and make it solid.

!! [Before you start] Keep the table of error messages from the [recap](#/livre/recap) lesson to hand. You'll also need `tcpdump` ([Watching the network](#/livre/observer)), nftables ([Firewalls](#/livre/parefeu)) and the switch's protections ([Attacks and defences](#/livre/attaques)).

## A fault is an investigation

A good troubleshooter is less like a mechanic than a detective. They don't start by taking the engine apart: they listen to the witness, go and see the scene, then look for what changed. Here's the sequence, which you'll apply ten times in this lesson.

1. **See it for yourself.** What you're told is testimony, not fact. Reproduce the symptom, on the machine with the problem, with a precise command. Note the exact message.
2. **Narrow it down.** Who's affected, and who isn't? What exactly? Since when? This step eliminates half the suspects in two minutes.
3. **Look for what changed.** A network that worked yesterday and doesn't today has undergone a change. Find it, and you often have the cause.
4. **Form a hypothesis.** Just one, and precise: "the default route has gone", not "it's the network".
5. **Put it to a test that can say no.** A good test doesn't confirm what you believe: it could prove you wrong. If it doesn't, the hypothesis stands.
6. **Fix the cause**, one change at a time.
7. **Check from the user's seat**, with the test from the start. Then check that the fix will survive the next reboot.
8. **Write down what happened**, in a few lines, for next time.

Steps 2 and 3 are the ones people skip, and they're the ones that save the most time.

## Narrow it down before you search

A fault's scope says a lot. Before typing a single diagnostic command, ask the questions in this table. Each answer points to a likely culprit.

| What you observe | Where to look first |
|---|---|
| Only one machine is affected, its neighbours are fine | that machine: its configuration, its cable, its switch port |
| All the machines on one switch or one VLAN | the switch, the VLAN, that network's gateway |
| Everyone, but only towards the Internet | the router, its address translation, the line, the operator |
| It works by IP address, not by name | DNS |
| One site opens, another doesn't | that site, or that name's DNS record |
| From inside yes, from the Internet no | the port forwarding, the inbound firewall, public DNS |
| Slow the first time, fast after that | DNS (a dead server at the top of the list) |
| One time in two, with no apparent logic | two devices fighting over an address, or two paths one of which is broken |
| Since a reboot | a setting made by hand and never saved |
| Since a move, or a new device | the socket, its VLAN, the device just plugged in |

The single most profitable move in all troubleshooting is this: **compare with a machine that works**. If Afi's computer works and Codjo's doesn't, put their settings side by side. The difference jumps out much faster than an error you're searching for blindly.

@labo bureau opt=calme vue=reseau node=codjo titre="Two computers side by side"
codjo: ip -br a => Codjo's address
afi: ip -br a => Afi's: same network, different number
codjo: ip r => Codjo's routes
afi: ip r => Afi's: they should match line for line
codjo: cat /etc/resolv.conf => whom Codjo asks his DNS questions
afi: cat /etc/resolv.conf => and Afi

Here both computers are healthy, and their outputs differ only in the address. Remember this picture: the day an extra line, or a missing one, appears on one of them, you'll spot it in ten seconds.

## What changed?

"I didn't touch anything." It's often true, and it doesn't mean nothing changed. Networks change by themselves, or at someone else's hand:

- **a power cut**, and machines restart with what's written on their disk, not with what was in memory;
- **a DHCP lease** that renews and brings new settings;
- **a lifetime that expires**: a cached DNS record, a certificate, an ARP entry;
- **an update** that replaces a configuration file;
- **a colleague** who "tidies up", plugs in their own Wi-Fi access point or changes desk;
- **a script** found on a forum or a USB stick, run "just to see".

Logs are your most reliable witnesses, because their memory doesn't play tricks. `journalctl -k` shows the kernel's messages: an interface going down, a duplicate address, a packet refused by the firewall. `journalctl -u ssh` (or `dnsmasq`, or `apache2`) tells a service's life story. And `uptime` answers a question people always forget to ask: how long has this machine been running? If the answer is "4 minutes", you know what changed.

xx [The test that fixes things] Some diagnostic commands change what they're looking at. A `dhclient` asks for an address again, a `systemctl restart` empties a cache, an `ip neigh flush` forgets the neighbours. If the fault disappears afterwards, you'll never know what the cause was. Record the state first (`ip a`, `ip r`, `ip neigh`, the log), act afterwards.

## A test that can say no

Suppose Codjo has lost the Internet and you suspect DNS. If you run `ping www.reseau.fr` and it fails, that proves nothing: it would fail just as well if the route had disappeared. Run `ping 203.0.113.6` instead. If it answers, routing is fine and your hypothesis stands. If it doesn't, the hypothesis falls, and you know where to look. That test could have proved you wrong, and that's why it's useful.

A few commands are made for settling things this way.

`ip route get` asks the kernel the only question that matters: "this packet, which way would you send it?". Reading the routing table isn't always enough, because you need to know which line wins. The kernel knows.

@labo bureau opt=calme vue=reseau node=codjo titre="Which way would this packet go?"
codjo: ip route get 203.0.113.6 => to the Internet: via the gateway 192.168.1.1
codjo: ip route get 192.168.1.11 => to a neighbour: directly, without a gateway
codjo: arping -c 2 192.168.1.1 => who really answers for the gateway's address?
codjo: ip neigh => the cards Codjo now knows, with their MAC addresses

`arping` looks like `ping`, but it asks the ARP question: "who has this IP address?". It shows every reply. One MAC address is normal. Two different MAC addresses for the same IP address is a conflict, and you'll see it in one of the faults.

The most powerful technique is to **capture on both sides**. When a packet gets lost in a box (a router, a firewall), you listen at that box's entrance and exit. Only three cases are possible:

| In | Out | Conclusion |
|---|---|---|
| the packet goes by | nothing | the box drops it or doesn't know where to send it: routing, `ip_forward`, firewall |
| the packet goes by | it goes by, but nothing comes back | the problem is further on, or the packet went out under an address nobody can reach |
| the packet goes by | it goes by, the reply comes back on the out side, but not on the in side | the box blocks the return: stateful firewall, address translation |

@labo bureau opt=calme vue=echelle node=couffo titre="Both ends of the wire"
codjo: ping -c 6 203.0.113.6 > /dev/null & => Codjo sends pings, in the background
couffo: sudo tcpdump -n -i eth0 -c 2 icmp => office side: Codjo's private address
couffo: sudo tcpdump -n -i eth1 -c 2 icmp => Internet side: the same conversation, under Couffo's public address

Compare the two captures. On the way in, the ping comes from 192.168.1.10. On the way out, it comes from 82.238.22.60: Couffo has translated the source address, and the reply takes the reverse path. The day you see 192.168.1.10 go out as is on eth1, you'll know address translation has disappeared.

## Tests that lie

A failing test puts you on a trail. A test that wrongly succeeds leads you away from it, and that's far more dangerous. Here are the ones that mislead most often.

**The ping that answers, but from the wrong machine.** `ping 192.168.1.1` only says that *someone* has this address. If a laptop has given itself the router's address, the ping answers very quickly, and the Internet connection doesn't work. Check **who** answered: the MAC address in `ip neigh`, or `arping`.

**ARP answers, and the ping doesn't come back.** Linux answers ARP questions for all its addresses, on all its interfaces. So a machine plugged into the wrong VLAN can get the router's MAC, then wait in vain for the reply to its ping, which left by another path.

**The cache.** A DNS answer, an ARP entry, a page in the browser: anything kept in memory can be out of date. `dig www.reseau.fr` asks your usual resolver, which may have an old answer stored. `dig @9.9.9.9 www.reseau.fr` asks someone else the same question. If the two answers differ, the cache is your suspect.

**"It works at my place."** At your place, it's not the same DNS resolver, not the same route, sometimes not the same IP version. `curl -4` and `curl -6` force one or the other. A machine going over IPv6 while the other goes over IPv4 doesn't take the same path.

**The ping gets through, and the rest breaks.** A firewall can let ICMP through and drop TCP. A link can carry small packets and lose big ones (an MTU problem). Test with the protocol and size you actually care about: `nc -zv` for a port, `curl` for a site.

ee [In the simulator] The "Network" and "Timeline" views show who answered what. When a ping succeeds while nothing else works, replay it and look at the machine sending the reply: that's often where everything unravels.

## The tools, layer by layer

The level 3 table asked simple questions. This one adds the tools that let you prove things, and those for the switch, the firewall and services.

| Layer | What you want to know | Tool |
|---|---|---|
| 1 | Does the interface see a signal? At what speed? | `ip -br link`, `ethtool eth0` |
| 1-2 | Lost or damaged frames? | `ip -s link show eth0` (the `errors` and `dropped` columns) |
| 2 | Which port is this card on? In which VLAN? Shut down? | `show mac address-table`, `show vlan`, `show interfaces status` |
| 2-3 | Who has this IP address? Several cards? | `ip neigh`, `arping -c 2` |
| 3 | Which address, which route, which one wins? | `ip -br a`, `ip r`, `ip route get` |
| 3 | How far does the packet get? | `ping`, `traceroute -n`, `mtr` |
| 3 | Does this machine route? | `sysctl net.ipv4.ip_forward` |
| filter | What's dropped, and by which rule? | `nft list ruleset` (the counters), `iptables -L -n -v`, `journalctl -k` |
| translation | Is the address translated? | `iptables -t nat -L -n -v`, `conntrack -L` |
| 4 | Who's listening, and on which address? | `ss -tulnp` |
| 4 | Is this port reachable from here? | `nc -zv`, and `nmap` from outside |
| DNS | Whom am I asking, and what do they answer? | `cat /etc/resolv.conf`, `dig`, `dig @other`, `dig +trace` |
| 7 | What does the service answer, and why? | `curl -v`, `openssl s_client`, `journalctl -u service` |
| everywhere | What's really happening on the wire? | `tcpdump -n -i …`, on both sides |

Notice the `ss -tulnp` row: `0.0.0.0:53` and `127.0.0.1:53` don't mean the same thing. The first listens on all interfaces, the second only on the machine itself. A lot of "it works locally, not from the network" can be read right there.

## Fix, check, write

**Fix the cause, not the symptom.** If a Wi-Fi access point brought from home is handing out wrong addresses, unplugging it restores service straight away. But the real fix is preventing it from happening again (DHCP snooping), and explaining to the access point's owner what it caused.

**Check with the test from the start**, from the user's machine, not from yours. A fix only checked from the router isn't checked.

**Make the fix last.** A command typed at the keyboard lives in memory. At the next reboot it's wiped, and the fault comes back, often at night and often when you're far away. For each setting, there's a place to write it:

| Setting made by hand | What makes it last |
|---|---|
| `ip addr add`, `ip route add` | the network configuration: `/etc/network/interfaces`, NetworkManager or systemd-networkd |
| `sysctl -w` | a line in `/etc/sysctl.conf` or in a file in `/etc/sysctl.d/` |
| `iptables …` | `iptables-save` into `/etc/iptables/rules.v4`, read back by the iptables-persistent package |
| `nft …` | `/etc/nftables.conf`, and `systemctl enable nftables` |
| a service started by hand | `systemctl enable` |
| a switch's configuration | `write memory` (or `copy running-config startup-config`) |

@labo bureau opt=calme vue=reseau node=couffo titre="What will survive the next power cut"
couffo: uptime => how long Couffo has been running
couffo: sysctl net.ipv4.ip_forward => is Couffo routing, right now?
couffo: grep ip_forward /etc/sysctl.conf => and at the next boot?
couffo: sudo iptables-save -t nat => address translation, as it would be saved

**Write it down.** Five lines are enough, in a shared file or a notebook. They'll save you an hour next time, and they'll help whoever replaces you.

```
Date      : 13 January, 9:40
Symptom   : no Internet at the office, except on Couffo
Cause     : ip_forward at 0 after the overnight power cut (set by hand in 2025, never saved)
Fix       : sysctl -w, then the line uncommented in /etc/sysctl.conf
So it doesn't happen again : check sysctl.conf after every change on Couffo
```

This report doesn't look for someone to blame. It describes what happened and what's being changed so it doesn't happen again. Teams that work well call this a blameless *post-mortem*: if everyone fears being accused, nobody says what they touched any more, and every investigation drags on.

**Tidy and label the cables.** It's the same discipline, applied to hardware. In a cabinet where nobody has noted which cable goes where, finding an office's socket takes an hour, and sometimes the wrong one gets unplugged. In a tidy cabinet, each cable has a label, the same at both ends, and the plan is taped to the inside of the door.

@photo armoire-en-desordre | A cabinet everyone has changed and nobody has documented

@photo panneau-de-brassage | The same thing, cabled with care: the cables are bundled and all follow the same path

cc Going further. **nftrace** follows a packet rule by rule through nftables: add `meta nftrace set 1` to a rule, then run `nft monitor trace`. **dropwatch** and **pwru** tell you where in the Linux kernel a packet was dropped. Wireshark has an "Expert Information" panel that flags retransmissions, full windows and replies without a question. Finally, look up "PMTUD black hole": it's the fault where small packets get through and big ones vanish, because a firewall drops the ICMP "Fragmentation needed" messages. It's one of the hardest to diagnose.

## A week of faults

Here are ten faults. They're all taken from situations that really happen, in small networks like the ones in this course. Each has a goal and a hint, and you can always show the solution. Try without it first: narrow it down, look for what changed, then test a hypothesis.

**Fault 6.** Monday, at the market's office. Afi wanted to turn her Wi-Fi off, picked the wrong interface, then turned it back on. The interface is back, and yet nothing works.

@tp panne6

**Fault 7.** Last night, a power cut restarted the whole office. This morning, nobody has the Internet, except Couffo, the router itself. Think of the question "since when?".

@tp panne7

**Fault 8.** Yesterday evening, someone "tidied up" Couffo's firewall. Routing works, the packets go out. But nothing comes back. Time to capture on both sides.

@tp panne8

**Fault 9.** Codjo isn't complaining about a fault, but about slowness: every new site takes three seconds to open, and then everything is fast. A single machine, a symptom that only affects the first access: reread the scope table.

@tp panne9

**Fault 10.** At the maquis this time. A site moved to a new host yesterday evening. Everywhere else, it works. At Sèna's, it can't be found. Compare two resolvers.

@tp panne10

**Fault 11.** Codjo ran an old script found on a USB stick. He can reach Couffo, but not the Internet any more. The routing table says it all, provided you know which of its lines wins.

@tp panne11

**Fault 12.** In another building, the one with the VLANs: Assiba, from accounts, has changed desk. Same laptop, same address, same cable. Nothing works any more. What `ip neigh` shows is strange, and that's exactly a clue.

@tp panne12

**Fault 13.** On Savalou, Edem's rented server. The firewall put in yesterday lets visitors in, sure enough. But this morning, the server can't ask for anything itself any more, not even a name.

@tp panne13

**Fault 14.** At the Calebasse. Some members have nothing at all, others are doing fine. There's no intruder this time, just someone who wanted to help.

@tp panne14

**Fault 15.** Back at the office. Afi followed some advice found on a forum and set her computer to a "fixed address". Since then, it's Codjo who has no Internet. And his gateway answers ping, very quickly in fact. Too quickly?

@tp panne15

If you've done all ten, reread your notes. You'll see that three questions were enough almost every time: who's affected, what changed, and who really answered.

## Level project: the Calebasse, for good

Since the business with the intruder, the Calebasse has handed you its network. The manager isn't asking you to redo everything; he wants to make sure what happened can't happen again, and that nothing else is left lying around. It's the job you do on arriving at any small business, and it always follows the same order.

**Look from outside.** What does a stranger on the Internet see of you? You'll ask `nmap`, from a machine of yours, outside your premises. What it finds is exactly what the robots sweeping the Internet day and night find.

**Look from inside.** What's listening, on which interface, and what's filtering? A service that only needs the local network shouldn't listen on the Internet-facing interface. You fix that at the source, in its configuration, before even thinking about the firewall.

**Closed by default.** An "everything closed except…" firewall, on the router this time. A router filters two things: what's meant for it (the *input* chain) and what passes through it (the *forward* chain). Both deserve a `drop` policy.

**Protect the sockets.** What you learnt facing the intruder, applied once and for all: DHCP snooping, ARP inspection, port security, and unused ports shut down.

**Make it all last, then check it all again.** Every setting saved, every user tested from their seat, and the outside view replayed at the end.

xx [A trap, named in advance] On a recent Debian, `iptables` stores its rules in nftables. The file `/etc/nftables.conf` usually starts with `flush ruleset`, which empties all of nftables, including address translation set up with iptables. If you load a firewall that forgets it, the whole Calebasse loses the Internet at once. So describe address translation in the same file as everything else.

@tp securiser

This project doesn't make the Calebasse invulnerable. It closes what was wide open. What comes next would go in this order:
- SSH keys instead of passwords, on Sota as on Dogbo;
- a WireGuard VPN for members working from home, rather than port forwarding;
- backups of Dogbo stored off the premises;
- a VLAN for guests, separate from the members';
- updates, and monitoring that warns you when something changes.

## Key points

- Troubleshooting is an investigation. First **see it for yourself**, **narrow it down** (who, what, since when), then **look for what changed** before looking for what's broken.
- Comparing with a machine that works is often the shortest path.
- A good test can prove you wrong. `ip route get`, `arping`, `dig @other` and a capture on both sides of a box settle things instead of suggesting.
- Be wary of tests that succeed: a ping can be served by the wrong machine, an answer can come from a cache, and an "it works at my place" doesn't take the same path.
- Record the state before acting, fix the cause, check from the user's seat.
- What's typed at the keyboard is wiped at reboot: `sysctl.conf`, `nftables.conf` + `systemctl enable`, `write memory`.
- Write five lines after every fault, without looking for someone to blame.

## Project

@quiz
? Every machine in an office has lost the Internet since a power cut. The router itself browses without trouble. What's the most likely cause?
- The Internet line's cable is damaged
+ A router setting made by hand and never saved, such as packet forwarding (ip_forward)
- The operator's DNS server is down
= The router reaches the Internet: the line and DNS are fine. What it no longer does is pass on other machines' packets. A symptom appearing after a reboot almost always points to a setting that only existed in memory.
? A computer opens every new site with a three-second delay, then everything is fast. The other computers are fine. Where do you look first?
- The computer's cable
+ The computer's list of DNS servers, in /etc/resolv.conf
- The router's routing table
= Only one computer affected: it's its configuration. A delay on first access only: it's what is used only once per name, DNS resolution. A dead server at the top of the list makes every new question wait.
? A computer has two default routes, one with metric 100 to the right router, the other with no metric to an address that no longer exists. What does the kernel do?
- It tries both, in turn
- It takes the most recent
+ It takes the one with the lowest metric, here the one with no metric (which counts as 0)
= A route without a metric counts as 0, the lowest possible. Everything goes to the vanished address. ip route get shows it in one line.
? Codjo has no Internet. Yet his ping to the gateway 192.168.1.1 answers. arping -c 2 192.168.1.1 gets replies from two different MAC addresses. What do you conclude?
- The gateway has two interfaces, that's normal
+ Another machine has the same address as the gateway, and it may be the one answering
- The switch is duplicating frames
= Two cards for a single IP address: it's a conflict. The ping was answering, but not necessarily from the router. Always check who answered.
? You're capturing on a router. The office's pings do arrive on its office-side interface, and leave on its Internet-side interface with source address 192.168.1.10. No reply comes back. What's missing?
- A default route on the computer
+ Address translation (MASQUERADE) on the Internet-side interface
- Opening port 80 in the firewall
= A private address can't be reached by anyone on the Internet: the reply can't come back. Without translation, the packet goes out fine, but nothing comes back.
? You want to know what a stranger on the Internet sees of the Calebasse's network. Where do you run nmap from?
- From Sota, the router itself
- From Sèna's computer, inside the space
+ From a machine of yours, located outside the Calebasse
= From inside, you'd see what a member sees, not what the Internet sees: the firewall doesn't treat what arrives on eth0 and what arrives on eth1 the same way. And never scan a network that isn't yours without permission.
? The router's /etc/nftables.conf file starts with flush ruleset. NAT, though, was set up with iptables. What happens when you load this file, if it doesn't describe address translation?
- Nothing: iptables and nftables are independent
+ The MASQUERADE rule disappears with the rest, and the network loses the Internet
- nft refuses to load the file
= On a recent Debian, iptables stores its rules in nftables. So flush ruleset wipes them too. Describing NAT in the same file avoids the surprise.

@projet titre="The Calebasse, for good" questions=7 tp=securiser,panne6,panne7,panne8,panne9,panne10,panne11,panne12,panne13,panne14,panne15
