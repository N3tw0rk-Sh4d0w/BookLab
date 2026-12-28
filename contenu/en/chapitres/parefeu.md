# Firewalls

résumé: A server exposed to the Internet gets visits it never asked for. The kernel's firewall sorts packets before they reach programs: how it remembers conversations, how to write its rules with nftables, and how to shut the door without locking yourself out.

In the SSH lesson, Edem rented **Savalou**, a small server at a hosting company, and saw dozens of attempts from unknown machines scroll past in the log. Since then, Savalou only accepts keys: the noise goes on, but it no longer leads anywhere.

One question remains that the lesson left aside. Why can anyone, anywhere, even knock on Savalou's port 22? Edem is the only one who connects to it, and always from home. The website, on the other hand, has to stay open to everyone. Between the two, someone has to sort things out, before sshd or Apache even see anything go by. That's the job of the **firewall**.

!! [Before you start] This lesson builds on [the transport layer](#/livre/couche4) (ports, opening a TCP connection), on [NAT](#/livre/nat), which introduced conntrack and iptables, and on [SSH](#/livre/ssh), whose server it reuses.

## What a firewall sees

The word comes from building: a fire wall stops a fire spreading from one room to another. In networking, it means anything that decides, packet by packet, what's allowed through.

On Linux, this sorting is done by the kernel itself, when a packet arrives on a network card or is about to leave one. The firewall doesn't read the content of messages. It looks at the headers: the incoming interface, the source and destination IP addresses, the protocol, the ports. With these few pieces of information, it makes one of three decisions:

- **accept**: the packet continues on its way, to the program waiting for it or to the outgoing interface;
- **drop**: the packet disappears without a word, and the sender waits for a reply that will never come;
- **reject**: the packet is dropped, and the kernel warns the sender, with an ICMP message or a TCP RST segment. The other side gives up straight away.

These decisions are stored in **rules**, and the rules in **chains**. A chain is read from top to bottom: the **first** rule that matches the packet decides. If none matches, the chain's **policy** applies, *accept* by default.

A serious firewall reverses that default. Its policy is *drop*, and it only accepts what you've explicitly decided to open. That's the "everything closed, except…" principle: you don't try to foresee every danger, you draw up the short list of what's allowed.

### A firewall that remembers

Closing everything that comes in raises an immediate problem. When Savalou asks Kétou, the DNS resolver, for a name's address, the answer comes back from the Internet to a randomly chosen port, 41873 for example. No rule can open in advance a port you don't know. Should you open every port above 1024? That's what people did in the 1990s, and it was a sieve.

The solution is called **connection tracking**. The kernel remembers every conversation that passes through it: who talked to whom, on which ports, and how far the exchange has got. You've already met this memory in the NAT lesson, under the name **conntrack**. The firewall uses it to put each packet into a **state**:

| State | What it is |
| new | the first packet of a conversation the kernel doesn't know yet |
| established | the continuation of a conversation already accepted, in either direction |
| related | a packet linked to a known conversation without being part of it: an ICMP error message about it, for example |
| invalid | a packet tracking can't attach to anything (an acknowledgement for a connection that doesn't exist) |

With these states, a single rule is enough for every reply: "whatever is *established* or *related* gets through". Kétou's answer gets through because the question left from Savalou. A packet arriving out of nowhere on port 41873 is *new*, and the policy drops it. This is called a **stateful** firewall. The idea was popularised in the mid-1990s by commercial firewalls, and today it's the norm everywhere, from home routers to the cloud.

The animation sends five packets through Savalou's input chain, as Edem is about to write it. Watch them go down the list. Then replay it "without" the *established* line: only one packet's fate changes, and it's the one you'd least expect.

@anim parefeu

## Savalou, door wide open

Let's start by looking at Savalou as it is. To play the role of the Internet, the map has a new machine, the **Stranger**, somewhere on another network. There's nothing special about it, and that's exactly the problem: any machine in the world can do the same.

@labo parefeu vue=reseau node=robot titre="What the Stranger can reach"
robot: nc -z -v -w 3 savalou.reseau.fr 22 => port 22 answers the first machine that comes along
robot: nc -z -v -w 3 savalou.reseau.fr 80 => so does the website, and this time it's intended
savalou: ss -tln => what's listening on Savalou, and on which address
savalou: nft list ruleset => no rules: nothing is sorting

`ss -tln` shows three programs listening. Apache on port 80, sshd on 22, both on `0.0.0.0`, meaning on every address the machine has. And the market application on `127.0.0.1:8000`: it only accepts connections from Savalou itself. That one is already protected, by the way it was started. The firewall will take care of the other two.

`nft list ruleset` shows nothing at all. The kernel has no rules: everything that arrives is handed to the programs.

ii [nft or iptables?] Linux is on its fourth generation of firewall tools: ipfwadm, then ipchains in 1999, then iptables in 2001, and finally **nftables**, which entered the kernel in 2014. nftables has been Debian's default since 2019, and that of every mainstream distribution today. The `iptables` command still exists, because thousands of scripts and tutorials use it. But on Debian 13 it's just a front: it translates its rules and writes them into nftables.

The next lab shows it. A rule written with the old command immediately shows up in `nft list ruleset`, with a warning.

@labo parefeu vue=coupe node=savalou titre="An iptables rule, as nft sees it"
savalou: iptables -A INPUT -p tcp --dport 3306 -j DROP => the old syntax: drop whatever targets port 3306
savalou: iptables -L INPUT -n => iptables reads it back its own way
savalou: nft list ruleset => and nft shows it as it's really stored
savalou: iptables -D INPUT 1 => delete it: from now on we use nftables

Mixing the two on one machine works, but confuses everyone, starting with you. Pick one and stick to it. For a fresh installation, it's nftables.

## Tables, chains and hooks

nftables organises everything into three levels.

- A **table** is a binder. It has a **family**, which says which packets it sees: `ip` for IPv4, `ip6` for IPv6, and above all `inet`, which sees both. With `inet`, a single set of rules protects Savalou over IPv4 and IPv6, which avoids forgetting one of the two.
- A **chain** is a list of rules. For it to see packets go by, it has to be attached to a precise point on the packet's path through the kernel: a **hook**.
- A **rule** pairs criteria ("coming from…", "to port…") with a decision.

The hooks correspond to the moments in a packet's journey:

| Hook | Which packets | Usual purpose |
| prerouting | all those arriving, before the route is chosen | changing the destination (DNAT) |
| input | those meant for the machine itself | protecting a server |
| forward | those it relays from one interface to another | protecting a network behind a router |
| output | those it sends itself | limiting what a server is allowed to send |
| postrouting | all those leaving, once the route is chosen | changing the source (SNAT, masquerade) |

For Savalou, it's the **input** hook that counts. Unlike iptables, nftables creates nothing by default: no table, no chain. You write what you need yourself, and the names are up to you. A chain called `input` filters nothing until it's attached to `hook input`.

## Shutting the door… and staying outside

Here's the mistake every administrator makes at least once. Edem is in a hurry: he creates the input chain and immediately gives it the *drop* policy, telling himself he'll add the openings afterwards.

@labo parefeu vue=echelle node=edem titre="Too fast"
savalou: nft add table inet filter => a binder for IPv4 and IPv6
savalou: nft add chain inet filter input '{ type filter hook input priority filter; policy drop; }' => a chain attached to input, drop policy, and no rules
edem: ssh -o ConnectTimeout=5 admin@savalou.reseau.fr hostname => Edem can't get in any more
savalou: dig +short www.reseau.fr => and Savalou can't even resolve a name
savalou: nft flush ruleset => from the hosting company's console: wipe everything

The chain is empty, so everything falls through to the policy, and the policy drops. Edem's SSH connection doesn't get through. If he had been connected when typing the command, his session would have frozen solid: even packets from an already open connection are dropped, since no rule says to keep them.

Notice the `dig` too. Savalou sends its question, Kétou answers, and the answer is dropped on arrival. A server without DNS can no longer do its updates, send mail or check a certificate. It's exactly the situation in the animation, when you took out the *established* line.

Here, Edem gets out of trouble thanks to the hosting company's **console**, a terminal opened directly on the machine, without going through the network. Every hosting company offers one, but not always in good conditions, and for a physical machine in a distant room, a technician sometimes has to go there in person. A few habits keep you from getting to that point:

- write the openings **before** switching the policy to *drop*;
- keep an SSH session open while testing, and test a second one before closing the first;
- check a rules file with `nft -c` before loading it (we'll come to that);
- for risky remote changes, schedule an automatic rollback in five minutes, and cancel it once you've checked that everything responds.

## In the right order

Let's start again, calmly. The policy stays on *accept* while the rules are written, and the order of the rules follows a simple logic: first what concerns the most packets, then the special cases.

@labo parefeu vue=coupe node=savalou titre="Savalou's firewall, rule by rule"
savalou: nft add table inet filter => the binder
savalou: nft add chain inet filter input '{ type filter hook input priority filter; policy accept; }' => the chain, still open
savalou: nft add rule inet filter input ct state established,related accept => 1. replies and continuations
savalou: nft add rule inet filter input iif lo accept => 2. the machine talking to itself
savalou: nft add rule inet filter input tcp dport { 80, 443 } accept => 3. the website, for everyone
savalou: nft add rule inet filter input ip saddr 82.238.22.47 tcp dport 22 accept => 4. SSH, for Edem's address only
savalou: nft add chain inet filter input '{ policy drop; }' => 5. only now do we close the rest
edem: ssh admin@savalou.reseau.fr hostname => Edem gets in
robot: nc -z -v -w 3 savalou.reseau.fr 22 => the Stranger waits for nothing
savalou: dig +short www.reseau.fr => DNS works: the answer is "established"
savalou: nft -a list chain inet filter input => the chain, with the rule numbers
savalou: conntrack -L => the memory that rule 1 relies on

Let's go over the choices one by one.

1. The state rule comes first because it's the one used most. Almost every packet arriving at a server belongs to a conversation already accepted. Putting them first saves them going all the way down the list.
2. `lo` is the loopback interface. Many programs talk to each other through 127.0.0.1, like Apache and the market application. Blocking `lo` breaks things in ways that are very hard to understand.
3. The website is open to everyone: that's its whole point.
4. SSH is only open to `82.238.22.47`. That's not the address of Edem's laptop, which is private, but that of his home router: it's under this address that the whole house goes out onto the Internet, thanks to NAT.
5. Everything else falls through to the *drop* policy.

In the last output, `conntrack -L` shows the line for Edem's SSH connection and the one for Savalou's DNS question. The Stranger's isn't there: a packet dropped by the firewall leaves nothing in the connection memory.

`nft -a` shows each rule's number, its **handle**. That's what you use to remove a specific rule: `nft delete rule inet filter input handle 7`. To place one somewhere other than at the end, `nft insert rule` puts it at the top, and `position 7` places it just before (with *insert*) or just after (with *add*) rule no. 7.

### Drop or reject?

Faced with the Stranger, Savalou says nothing. `nc` waits three seconds and gives up with "Connection timed out". With `reject`, it would have got a refusal straight away, as if nobody were listening on the port.

Silence has one small advantage: a robot sweeping the Internet wastes time waiting, and doesn't even know whether the machine exists. It has one real drawback: when you're the one trying to find out why something isn't working, a timeout tells you nothing, whereas a refusal says "someone decided not to answer you". Common practice: *drop* towards the Internet, *reject* inside a network you administer, where colleagues deserve a quick answer.

!! [Don't drop all ICMP] You still see firewalls blocking the whole ICMP protocol, "for security". That's a mistake. ICMP carries the network's error messages, and some are essential: when a packet is too big for a link, it's an ICMP message that asks the sender to reduce the size. Without it, some connections mysteriously freeze in the middle of a transfer. The *related* rule lets through errors about a known connection. Ping (*echo-request*) can be limited. And in IPv6, neighbour messages (*nd-…*) are as vital as ARP is in IPv4.

## A file, checked before loading

Rules typed by hand live in the kernel, and only there. The next time Savalou restarts, they'll be gone. The right method is to write everything in a file, which the **nftables** service loads at every boot: `/etc/nftables.conf`.

Edem has prepared his in the console, under the name `parefeu.nft` (*pare-feu* is French for firewall). It takes the rules from the previous lab and adds a few. Before putting it into service, he has nft read it through with the `-c` (*check*) option: nft reads everything, checks everything, and changes nothing.

@labo parefeu vue=coupe node=savalou titre="Read, fix, load"
savalou: cat parefeu.nft => the complete firewall, with its comments
savalou: nft -c -f parefeu.nft => nft reads the file without loading anything, and finds a mistake
savalou: sed -i 's/edm/edem/' parefeu.nft => fix the variable name
savalou: nft -c -f parefeu.nft => nothing more to say: the file is fine
savalou: cp parefeu.nft /etc/nftables.conf => into place, where the service reads it
savalou: systemctl enable --now nftables => loaded now, and at every boot
savalou: systemctl status nftables => the service has done its job
savalou: nft list ruleset => the rules in place, with the variable replaced by its value

A few details of the file:

- `flush ruleset` at the top wipes everything before reloading. Without it, reloading the file would add a second copy of every rule. And since nft applies a file in one block, there's no moment when the machine is left unprotected.
- `define edem = 82.238.22.47` creates a variable. The day Edem's router changes address, there's only one line to change.
- `iifname "eth1" accept` trusts the hosting company's whole private network, the one Lokossa is on.
- `ct state invalid drop` drops straight away the packets that tracking doesn't understand.
- The `forward` chain has a *drop* policy: Savalou isn't a router, it has nothing to relay.

The most important thing is the error message. The mistake is tiny (`$edm` instead of `$edem`), but nft refuses **the whole file**, shows the line and points to the exact word. Meanwhile the kernel has lost nothing: `-c` touched nothing. Without this check, `systemctl restart nftables` would have failed in the same way, and Savalou would have kept its old rules, which isn't serious. But other mistakes pass the check, because they're perfectly correct as far as nft is concerned: a wrongly copied address, a forgotten rule. Those are the ones that lock you out. `-c` checks the grammar, not your intentions.

## What the firewall saw go by

A *drop* policy is silent, for the Stranger as for the administrator. To find out who's knocking at the door, the file's last rule records packets in the **kernel log** before they fall through to the policy. It decides nothing: `log` writes a line, then reading carries on.

@labo parefeu vue=coupe node=savalou titre="Who knocked?"
savalou: sed -i 's/edm/edem/' parefeu.nft => the same fix as before
savalou: nft -f parefeu.nft => this time, load it directly
robot: nc -z -w 3 savalou.reseau.fr 22 => the Stranger tries SSH
robot: nc -z -w 3 savalou.reseau.fr 3306 => then MySQL
savalou: journalctl -k => what the kernel recorded
savalou: nft list chain inet filter input => the last rule's counters have moved

Each line starts with the chosen prefix, `nft-refus: ` (French for "refused"), which lets you find them with `grep`. Then come the incoming interface (`IN=eth0`), the addresses, the protocol and the ports. The `SYN` flag says it was an attempt to open a connection.

The `limit rate 10/minute` placed before `log` is a precaution: a persistent robot could produce thousands of lines a minute and fill the disk. Beyond ten a minute, packets are still dropped, but no longer recorded. The `counter`, on the other hand, counts everything. To find out whether a rule is doing anything, it's the first place to look.

## Banning an address

Suppose the Stranger becomes a nuisance: it bombards the site with requests. You could add one rule per address to ban, but the list would soon become unreadable. nftables offers something better: **sets**. A set is a named list, consulted by a single rule, which you can fill or empty on the fly without touching the rules.

@labo parefeu vue=reseau node=savalou titre="A blacklist"
savalou: sed -i 's/edm/edem/' parefeu.nft => fix it
savalou: nft -f parefeu.nft => and load the complete firewall
savalou: nft add set inet filter bannis '{ type ipv4_addr; flags interval; }' => a set of IPv4 addresses, whole networks allowed (bannis = banned)
savalou: nft insert rule inet filter input ip saddr @bannis drop => one rule, right at the top, that consults it
savalou: nft add element inet filter bannis '{ 198.51.100.0/24 }' => the Stranger's whole network
robot: curl -s -m 3 -o /dev/null -w '%{http_code}\n' http://savalou.reseau.fr/ => even the website no longer answers it
savalou: nft list set inet filter bannis => the list's contents
savalou: nft delete element inet filter bannis '{ 198.51.100.0/24 }' => set it free
robot: curl -s -m 3 -o /dev/null -w '%{http_code}\n' http://savalou.reseau.fr/ => the website answers it again

The rule is **inserted** at the top, even before the state rule: a banned address also loses the connections it had already opened. That's exactly what **fail2ban**, mentioned in the SSH lesson, does. It reads the logs and, when an address fails too often, adds it to a set like this one for a while. With the `timeout` option, a set can even expire its elements on its own.

## A router's firewall

Everything above protects one machine. On a router, like a home's box, the point is to protect a whole network, and it's the **forward** hook that does the work: it sees the packets the router passes from one interface to another. The same language is also used for address translation, in chains of type `nat`.

Here's the router from the NAT lesson, Sèna's. What you wrote with `iptables -t nat` is written like this in nftables:

@labo nat vue=coupe node=box titre="The router's NAT, in nftables"
box: nft add table ip nat => a table for translation, IPv4 only
box: nft add chain ip nat postrouting '{ type nat hook postrouting priority srcnat; }' => attached to packets leaving
box: nft add rule ip nat postrouting oifname eth1 masquerade => the house goes out under the router's address
box: nft add chain ip nat prerouting '{ type nat hook prerouting priority dstnat; }' => attached to packets arriving
box: nft add rule ip nat prerouting iifname eth1 tcp dport 80 dnat to 192.168.0.80 => the router's port 80 leads to Ouidah
pc1: ping -c 1 217.70.184.38 => Sèna goes out onto the Internet
visiteur: curl -s http://82.238.22.47/ => and Bio sees Ouidah's website
box: nft list table ip nat => both chains, readable at a glance

In IPv6 there's no more translation, and the NAT lesson showed what that implies: without a firewall, every machine in the house can be reached from the Internet. On the router at the end of that same lesson, when the provider offers IPv6, a few lines in an `inet` table settle the matter for both IP versions at once:

@labo cgnat vue=coupe node=visiteur titre="Sèna's router protects itself, over IPv4 and IPv6"
box: nft add table inet filter => a table for both families
box: nft add chain inet filter forward '{ type filter hook forward priority filter; policy drop; }' => what the router relays: everything closed by default
box: nft add rule inet filter forward ct state established,related accept => replies come back
box: nft add rule inet filter forward meta l4proto ipv6-icmp accept => ICMPv6, which IPv6 can't do without
box: nft add rule inet filter forward iifname eth0 accept => everything leaving the house
box: nft add rule inet filter forward ip6 daddr 2001:db8:cafe::80 tcp dport 80 accept => a single open door: Ouidah's website
visiteur: curl -s http://[2001:db8:cafe::80]/ => the website still answers
visiteur: nc -zv -w 2 2001:db8:cafe::80 22 => but SSH no longer does

That's more or less what the firewall of every router on the market contains: the house can go out, replies come back in, and nothing else gets in without being explicitly opened.

ee [What has changed since 2013] Back then, a Linux firewall was written with iptables for IPv4 and ip6tables for IPv6: two sets of rules to keep in parallel, and the second often forgotten. nftables brought the two together in the `inet` family, added sets and variables, and made loading atomic. Over the same period, most administrators stopped writing their rules by hand: ufw on Ubuntu and firewalld on Fedora and Red Hat are simpler tools that write nftables rules for you. And in the cloud, the hosting companies' "security groups" play the same role, before the packet even reaches the machine. They track connection states too.

cc [Going further] Filtering what **leaves** (output hook) is rarer but useful: a web server has no reason to open connections to port 25 all over the world. If it does, it has probably been hacked and is sending spam. Very high traffic volumes are filtered even earlier: XDP and eBPF make it possible to drop a packet as soon as it leaves the network card, before the kernel has really read it. That's how big hosting companies defend themselves against flood attacks. Finally, on Windows, the built-in firewall (Windows Defender Firewall) is set up through the graphical interface or with PowerShell, using `New-NetFirewallRule`, and rests on the same ideas: profiles, inbound and outbound rules, states.

## Your turn

In this exercise, you redo Edem's work from start to finish, without a prepared file, starting with a look at the current state and ending with rules saved for the next boot.

@tp parefeu

## Key points

- The kernel's firewall sorts packets on their headers (interfaces, addresses, protocol, ports) before they reach programs. It accepts, drops without answering (*drop*) or refuses with a warning (*reject*).
- A chain is read from top to bottom, the first matching rule decides, and the policy applies when none matches. A real firewall has a *drop* policy: everything is closed, except what you open.
- Thanks to connection tracking, a `ct state established,related accept` rule lets every reply through. Without it, a machine can't even receive the answers to its own questions.
- nftables stores its rules in tables (`inet` family for IPv4 and IPv6 together), then in chains attached to a hook: input for a machine, forward for a router, prerouting and postrouting for NAT.
- Open before you close, keep a backup session, and check with `nft -c -f`. Save to `/etc/nftables.conf`, which starts with `flush ruleset`, and enable the nftables service.
- `log` and `counter` tell you what the firewall sees go by. Sets (`@bannis`) can be changed on the fly.

## Project

@quiz
? Savalou has an input chain with a drop policy and a single rule: "tcp dport { 80, 443 } accept". What happens when Savalou queries a DNS server?
- The question can't leave
+ The question leaves, but the answer is dropped on arrival
- Everything works, since DNS doesn't use TCP
= The input chain only sees what arrives. The question goes out without trouble, since nothing filters what leaves; the answer comes back on some port that nothing opens. The "ct state established,related accept" rule is missing.
? In what order should Edem work, while connected to Savalou over SSH?
- Switch the policy to drop, then add the rule that opens SSH
+ Add the rule that opens SSH (and the one for replies), then switch the policy to drop
- The order doesn't matter, nft applies everything at the end
= nft commands typed one by one take effect immediately. Drop policy first, and Edem's session freezes before he can type the rest. Only a file loaded with nft -f is applied in one block.
? The robot 198.51.100.23 tries Savalou's port 22, which drops it. What does the robot see?
- A "Connection refused" message
- An ICMP "administratively prohibited" message
+ Nothing: it waits until it gives up
= drop discards without answering. reject would have sent back a RST (TCP) or an ICMP message, and the robot would have given up immediately.
? A rule "log prefix "nft-refus: "" is placed at the top of the input chain. What changes?
- No packet gets in any more, since log drops what it records
+ Every arriving packet is recorded, even those that will be accepted afterwards
- Nothing, a log rule is always read last
= log decides nothing: it records, and reading carries on. At the top of the chain, it records all traffic. Placed just before the policy, it only records what no rule accepted.
? Edem wants to protect Savalou's IPv4 and IPv6 at the same time. What should he use?
- Two tables, ip and ip6, with the same rules copied across
+ A table of the inet family
- Nothing special: IPv6 doesn't need a firewall
= The inet family sees both IP versions. You can mix shared rules (ports, states) with rules specific to one or the other (ip saddr, ip6 saddr, icmpv6).
? Edem types his rules by hand, and everything works. The next day, Savalou restarts. What's left of his firewall?
- Everything: the kernel keeps its rules on disk
+ Nothing, unless the rules were written to /etc/nftables.conf and the nftables service enabled
- Only the drop policy
= Rules live in the kernel's memory. It's the nftables service that reloads /etc/nftables.conf at boot, provided it was enabled with systemctl enable.

@projet titre="Protecting Savalou without locking yourself out" questions=6 tp=parefeu
