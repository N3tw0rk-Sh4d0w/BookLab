# VPNs

résumé: An encrypted tunnel makes two distant machines believe they share the same network. How WireGuard wraps one packet inside another, why a public key replaces both the password and the routing table, and how to get the tunnel through a closed firewall.

The backups of Edem's market sleep on **Lokossa**, a machine rented from the same hosting company as Savalou. Lokossa has no public address. It lives on a small private network, 10.0.0.0/24, which only Savalou reaches through its second network card. That's deliberate: a machine the Internet can't reach is a machine the Internet can't attack.

So the day Edem wants to fetch a backup file, he has to go through Savalou. SSH into Savalou, from there into Lokossa, then copy the file twice. It works, but it's tedious, and every new tool (a database, a web admin interface) calls for another detour.

What he'd rather have is his laptop, at home behind the Sô router, behaving **as if it were plugged in at the hosting company's server room**. Type `ssh 10.0.0.2` and land on Lokossa, directly. That's exactly what a **VPN** (*Virtual Private Network*) does.

!! [Before you start] This lesson reuses a lot: [routing](#/livre/routage) (a route, a gateway), the router's [NAT](#/livre/nat), [UDP](#/livre/couche4), the public-key idea seen with [TLS](#/livre/tls) and [SSH](#/livre/ssh), and Savalou's [firewall](#/livre/parefeu).

## A packet inside a packet

The idea fits in one sentence: take a whole IP packet, header included, encrypt it, and slip it as the payload into another packet, one that knows how to cross the Internet.

Edem's packet to Lokossa carries a private address, 10.0.0.2. Released as is onto the Internet, it would be dropped by the first router it met: nobody out there knows where "10.0.0.2" is, and thousands of private networks use that very address. The packet wrapping it, on the other hand, goes from Edem's router (82.238.22.47) to Savalou (203.0.113.20), two public addresses every router knows. Savalou opens the wrapping, finds the original packet and passes it on to its private network.

This is called a **tunnel**. The word is misleading, because nothing is dug: there's no cable and no reserved path. The wrapped packets take the same routes as everyone else. It's only, seen from both ends, as if a wire connected the two machines.

@anim tunnel

Two words come up all the time. **Encapsulation** is the wrapping. **Encryption** is what makes the wrapping opaque. You can have one without the other: some tunnels (GRE, VXLAN, which we'll meet again with containers) wrap without hiding anything, simply to carry one network on top of another. A VPN, in today's sense of the word, does both.

### What an eavesdropper sees

Imagine someone listening to the traffic somewhere between Edem's router and Savalou: the Internet provider, a router along the way, a hotel's Wi-Fi. They see:

- the router's address and Savalou's;
- the UDP destination port (51820);
- the size of each packet and the time it goes by.

They don't see Lokossa's address, or the protocol used inside, or the ports, and certainly not the content. As far as they're concerned, Edem is talking to Savalou, and that's all.

ii [A VPN doesn't make you invisible] Encryption protects what travels through the tunnel, not what happens at either end. Savalou sees everything that comes out of the tunnel. Remember that when someone sells you a VPN "for anonymity": you're moving your trust from your Internet provider to the company running the VPN. That can be a good choice (on public Wi-Fi, for example), but it's a choice, not a cloak of invisibility. And the sites you visit still recognise you by your cookies and your account.

## IPsec, OpenVPN, WireGuard

Three families of VPN share the field.

**IPsec** is the oldest and the most standardised. It was born in the 1990s alongside IPv6, then adapted to IPv4. It encrypts at the level of IP itself: its encrypted packets carry their own protocol number (ESP, protocol 50), and keys are negotiated by a separate protocol, IKE, on UDP port 500. Enterprise routers, commercial firewalls and clouds all speak it, which still makes it the usual choice for linking two buildings, or an office to a cloud. Its reputation, though, is that of a monster: dozens of options, algorithms to choose on both sides, and failures whose error messages say next to nothing.

**OpenVPN**, released in 2001, took the other path: an ordinary program, running outside the kernel and relying on TLS, the same encryption as HTTPS. It gets through anywhere, even over TCP on port 443 when a network blocks everything else. For a long time it was the VPN of individuals and small organisations. The downside: every packet makes a round trip between the kernel and the program, which is expensive in processor time.

**WireGuard** is the newcomer. Jason Donenfeld presented it in 2016, and it entered the Linux kernel in 2020 (version 5.6). Its principle: remove every choice. A single suite of algorithms, fixed once and for all (Curve25519 for key exchange, ChaCha20-Poly1305 for encryption, BLAKE2s for hashes, all put together following the Noise framework). A configuration that fits in ten lines. And code short enough, about 4,000 lines, for one person to read it all, whereas OpenVPN and the IPsec implementations run to hundreds of thousands.

If a flaw ever hits one of its algorithms, there'll be nothing to negotiate: a new version will come out, and everyone will switch. It's a bet, and an openly stated one. This is the VPN we're going to set up.

## Two keys per machine

WireGuard has no accounts and no passwords. Each machine has a **key pair**: a private key, which it keeps, and a public key, which it hands out. For two machines to talk, each must know the other's public key. That's all.

@labo vpn vue=coupe node=savalou titre="Making your keys"
savalou: apt install wireguard-tools => the WireGuard module is already in the kernel; what's missing are the tools to configure it, wg and wg-quick
savalou: wg genkey | tee /etc/wireguard/privatekey | wg pubkey | tee /etc/wireguard/publickey => a private key, saved, then the public key derived from it
savalou: ls -l /etc/wireguard => the two files; the private key is readable by everyone
savalou: chmod 600 /etc/wireguard/privatekey => from now on only root can read it
savalou: cat /etc/wireguard/publickey => this one you can send by email, publish, write on the board
edem: sudo apt install wireguard-tools => same on Edem's side
edem: wg genkey | sudo tee /etc/wireguard/privatekey | wg pubkey | sudo tee /etc/wireguard/publickey => his own pair

A WireGuard key is 32 bytes, written in base64 as 44 characters ending in `=`. `wg genkey` draws them at random. `wg pubkey` computes the public key from the private one; the reverse calculation is out of reach, and that's what lets you publish one without fearing for the other.

The `ls -l` line shows a classic flaw: the private key file was created with the default permissions, readable by any account on the machine. On a real Linux, `wg genkey` would have pointed this out with a warning, by the way. The usual remedy is to type `umask 077` before making the key, or to fix it afterwards with `chmod 600`.

Each machine therefore recognises its peers by their key, and by nothing else. No host name, no address. We'll see that this is what makes WireGuard so relaxed when Edem's laptop changes network.

## Bringing the tunnel up

The two machines have now exchanged their public keys, and each has written a small file, `/etc/wireguard/wg0.conf`. Savalou's says, in substance: "I'm 10.8.0.1, I listen on port 51820, and I know one peer, here's its key, which owns 10.8.0.2". Edem's: "I'm 10.8.0.2, and my peer is at 203.0.113.20, port 51820; 10.8.0.0/24 and 10.0.0.0/24 go through it".

The 10.8.0.0/24 network is made up for the occasion. It's the **tunnel's** network: one address for each end. It just mustn't overlap the networks that already exist on either side.

@labo vpn opt=pret vue=echelle node=edem titre="First contact"
savalou: cat /etc/wireguard/wg0.conf => [Interface] describes Savalou, [Peer] describes Edem
edem: sudo cat /etc/wireguard/wg0.conf => the same thing, seen from the other end
savalou: wg-quick up wg0 => each [#] line is a command wg-quick runs for you
edem: sudo wg-quick up wg0 => an interface, an address, and routes
edem: ping -c 2 10.8.0.1 => through the tunnel
edem: sudo wg => the tunnel's state, on Edem's side
savalou: wg => and on Savalou's: it now knows the router's address
edem: ip route => two routes go through wg0

Watch the Timeline view closely at the moment of the first ping. Even before the ICMP packet, two WireGuard messages are exchanged: that's the **handshake**. Edem sends a 148-byte initiation, Savalou answers with 92 bytes, and this short exchange is enough for both sides to prove they hold the expected keys and to make a session key. The data follows straight away.

The handshake is redone about every two minutes while the tunnel is in use, with a brand new session key. If someone ever managed to steal a session key, they'd only read two minutes of traffic.

### wg-quick, the interface and the routes

`wg-quick` is just a convenience script. The lines starting with `[#]` show what it really does:

1. `ip link add wg0 type wireguard` creates a virtual network interface. It has no cable and no MAC address; anything you hand it goes into the tunnel.
2. `wg setconf` gives it the keys, the port and the peers (the part of the file the `wg` tool understands).
3. `ip address add` gives it the address from the [Interface] section.
4. `ip link set mtu 1420 up` brings it up, with a maximum packet size a little smaller than usual. We'll come back to that.
5. For each network listed in `AllowedIPs` that isn't already covered by the interface's address, a route to `wg0`.

The output of `wg` is read line by line. The most important is `latest handshake`. As long as it doesn't appear, the tunnel isn't up, whatever `ip link` says. And on Savalou's side, `endpoint` shows an address nobody ever gave it: that of Edem's router, with the port chosen by NAT. Savalou learnt it on receiving the first authenticated packet.

## AllowedIPs, the key idea

In the configuration, one line does almost all the work: `AllowedIPs`. It works in both directions.

**When sending**, it's a routing table. When a packet enters `wg0` heading for 10.0.0.2, WireGuard looks for the peer that has this address in its AllowedIPs, and encrypts the packet for it. With a single peer, the question seems silly. With ten (Edem's laptop, his sister's, the Cotonou office), it's what decides who gets what.

**When receiving**, it's an identity check. A packet arrives, decrypted with Edem's key; WireGuard looks at its source address. If it isn't among Edem's AllowedIPs, the packet is dropped. So Edem can't pass himself off as another machine in the tunnel, even by tampering with his own packets.

WireGuard's authors call this **cryptokey routing**. An address is bound to a key, and a key to an address.

@labo vpn opt=pret vue=echelle node=edem titre="An address that no longer matches"
savalou: wg-quick up wg0 => bring the tunnel back up
edem: sudo wg-quick up wg0 => on both sides
edem: ping -c 1 10.8.0.1 => all is well
savalou: wg set wg0 peer RXOyq88/JsUqfUeGUWl73hNISDgb/QwSQgM68TtNzqY= allowed-ips 10.8.0.99/32 => Savalou no longer assigns 10.8.0.2 to Edem's key
edem: ping -c 2 -W 1 10.8.0.1 => the tunnel holds, the key is right, and yet
savalou: wg show wg0 allowed-ips => Edem's key and what it's allowed to use

In the Timeline view, the encrypted packets do reach Savalou, which decrypts them… then drops them, without a word. Nothing in `ping`, nothing in a log. It's baffling the first few times, but it makes sense: the packet carries the source 10.8.0.2, which Edem's key is no longer allowed to use.

When a tunnel is up (recent handshake) but nothing gets through, the first thing to reread is the AllowedIPs on both sides.

## What goes over the wire

Let's take a closer look, with tcpdump, at what Edem's cable carries, then at what goes over the tunnel interface. This time we're aiming at Lokossa itself, beyond Savalou.

@labo vpn opt=pret vue=trame node=edem titre="Two captures, one ping"
savalou: sysctl -w net.ipv4.ip_forward=1 => Savalou agrees to relay from one interface to another
savalou: wg-quick up wg0 => the tunnel at the hosting end
edem: sudo wg-quick up wg0 => and at home
edem: sudo tcpdump -n -c 2 -i eth0 udp port 51820 & sleep 0.1; ping -c 1 10.0.0.2 => on the real interface: UDP, nothing else
edem: sudo tcpdump -n -c 2 -i wg0 & sleep 0.1; ping -c 1 10.0.0.2 => on the tunnel interface: the ping, in the clear
edem: sudo tcpdump -n -X -c 1 -i eth0 udp port 51820 & sleep 0.1; ping -c 1 10.0.0.2 => the content, byte by byte: unreadable
edem: ip link show wg0 => mtu 1420

On `eth0`, all you see is one 128-byte UDP datagram to Savalou, and another coming back. On `wg0`, you see the ordinary ping, from 10.8.0.2 to 10.0.0.2. It's the same packet, before and after wrapping.

The 128 bytes are easy to account for. The ping packet is 84 bytes (20 of IP header, 8 of ICMP, 56 of data). WireGuard pads it to the next multiple of 16, 96, to blur the sizes a little. It adds 16 bytes of header (the message type, the session number, a counter) and 16 bytes of tag proving nothing was altered on the way. 96 + 16 + 16 = 128.

### Why 1420

Every packet entering the tunnel comes out bigger: 32 bytes of WireGuard, 8 of UDP, and a new IP header, 20 bytes in IPv4, 40 in IPv6. At worst, 80 bytes more. Yet most Internet links accept no more than 1,500 bytes per packet. A 1,500-byte packet entering `wg0` would give a 1,580-byte wrapped packet, too big to get through.

So wg-quick sets the tunnel interface to 1500 − 80 = 1420. Programs using it build packets of that size, and the wrapping fits in the real network's 1,500.

On some connections (fibre over PPPoE, 4G, another tunnel underneath), the real network doesn't even offer 1,500 bytes. The symptom is a great classic: ping works, SSH connects, but a heavy web page or an `scp` freezes halfway. You then lower the `MTU =` line in the [Interface] section, to 1380 or 1280, until it works.

### The way back

The ping to Lokossa needed one more line than the ping to Savalou: `ip_forward`. Without it, Savalou receives the packet on `wg0`, sees it's meant for another machine, and drops it, like any machine that isn't a router. The exercise will let you see the difference.

There's a second condition, which goes unnoticed here: Lokossa has to know how to answer. It receives a packet from 10.8.0.2, an address it doesn't know, and sends the reply to its gateway. As it happens, its gateway is Savalou, which knows that 10.8.0.0/24 is behind `wg0`. All is well.

In a company where the private network's gateway was another router, the reply would go to that router, which would have no idea about 10.8.0.0/24 and would send it towards the Internet. Two solutions: add a route on that router, "10.8.0.0/24 via the VPN machine", or have the VPN machine do NAT, so that the packets seem to come from it. The first is cleaner, the second asks nothing of anyone.

## A key gone wrong

What happens when Savalou doesn't know Edem's key? We can simulate it by removing the peer.

@labo vpn opt=pret vue=echelle node=edem titre="The port that answers nobody"
savalou: wg-quick up wg0 => Savalou waits on port 51820
savalou: wg set wg0 peer RXOyq88/JsUqfUeGUWl73hNISDgb/QwSQgM68TtNzqY= remove => it forgets Edem's key
edem: sudo wg-quick up wg0 => Edem hasn't changed anything
edem: ping -c 2 -W 1 10.8.0.1 => no reply
edem: sudo wg => no "latest handshake": 148 bytes sent, nothing received
savalou: wg => no peer at all any more
savalou: tcpdump -n -c 1 -i eth0 udp port 51820 => Edem's message does arrive, every five seconds

Savalou receives the initiation, doesn't recognise the key, and answers **nothing**. No error message, no "refused". From Edem's point of view, it's as if Savalou didn't exist. On Edem's side, WireGuard retries every five seconds, then gives up after a minute and a half until the next packet to send.

This silence is intended. A robot sweeping the Internet for open ports gets no reply from port 51820, whether there's a WireGuard behind it or not. It can't even tell a VPN is running there. Compare with SSH, which announces its version to anyone who connects.

For troubleshooting, remember the symptom: **"transfer: 0 B received" and no handshake**. The likely causes, in order: a wrongly copied public key (on one side or the other), a firewall blocking the UDP port, a wrong `Endpoint`. The firewall, as it happens, is waiting for us.

## The tunnel and the firewall

In the previous lesson, Savalou got a firewall closed by default. Let's put it back, and see what it thinks of the tunnel.

@labo vpn opt=pret vue=coupe node=savalou titre="A door for the tunnel"
savalou: sed -i 's/edm/edem/' /root/parefeu.nft => the typo from the previous lesson, fixed
savalou: nft -f /root/parefeu.nft => Savalou's firewall, drop policy
savalou: wg-quick up wg0 => the tunnel on Savalou's side
edem: sudo wg-quick up wg0 => on Edem's side
edem: ping -c 1 -W 2 10.8.0.1 => nothing
savalou: journalctl -k -n 2 => the firewall dropped a datagram for port 51820
savalou: nft insert rule inet filter input udp dport 51820 accept => open WireGuard's port, at the top of the chain
edem: ping -c 4 10.8.0.1 => the next handshake gets through; the first packets were waiting
edem: ssh -o ConnectTimeout=3 -o StrictHostKeyChecking=accept-new admin@10.8.0.1 hostname => SSH through the tunnel: nothing answers
savalou: nft insert rule inet filter input iifname wg0 tcp dport ssh accept => SSH accepted, if it arrives through wg0
edem: ssh -o StrictHostKeyChecking=accept-new admin@10.8.0.1 hostname => this time it works (Savalou is reached at a new address, so its key is remembered a second time)
savalou: nft list chain inet filter input => the two new rules at the top

Two doors, not one.

The first lets in UDP datagrams to 51820. Opening this port to the whole world is nothing to worry about, unlike the old SSH port: WireGuard only answers keys it knows, and the robot from the previous lesson would get nothing out of it.

The second is subtler. Once decrypted, Edem's SSH packet **goes through the firewall again**, as if it had just arrived on the `wg0` interface, with 10.8.0.2 as its source. But the existing SSH rule only accepts 82.238.22.47, the router's address. The packet falls through to the policy and is dropped. Hence the rule `iifname wg0 tcp dport ssh accept`.

That's good news: the firewall keeps control over what comes out of the tunnel. A VPN isn't a free pass, and you can decide, for each peer, what it's entitled to.

To get as far as Lokossa, the **forward** chain is still missing, and it has a drop policy too: that's the last step of the exercise.

## Other kinds of VPN

Edem's setup is **remote access**: a laptop joining a network. You can also link two whole networks, **site to site**. Imagine the market opens a branch in Parakou, with its own network, 192.168.20.0/24, and a small Linux machine acting as router. Its configuration would look like this:

```
[Interface]
Address = 10.8.0.3/24
PrivateKey = (the Parakou router's private key)

[Peer]
PublicKey = (Savalou's public key)
Endpoint = savalou.reseau.fr:51820
AllowedIPs = 10.8.0.0/24, 10.0.0.0/24
PersistentKeepalive = 25
```

And on Savalou's side, one more peer, with `AllowedIPs = 10.8.0.3/32, 192.168.20.0/24`. All the machines in Parakou, whose gateway is that router, reach Lokossa without installing anything. It's the same configuration as Edem's, give or take a line: what changes is that a **whole network** sits behind the peer.

### Keepalive: keeping the door ajar

The line `PersistentKeepalive = 25` has been in Edem's configuration from the start. It's there because of NAT. The Sô router remembers every UDP exchange going through it, but only for a few dozen seconds. After that long without a packet, it forgets the mapping, and a packet Savalou sent to the router would find nobody.

As long as Edem speaks first, no problem. But if Savalou had to reach Edem on its own, it would need the passage to stay open. Hence this small empty packet, sent every 25 seconds. A machine with a public address, like Savalou, doesn't need it.

### A tunnel that follows the laptop

Close the laptop lid, take the train to Cotonou, connect to a café's Wi-Fi. Edem's public address has changed. For IPsec or OpenVPN, that often means a new connection to negotiate. WireGuard doesn't care. The next authenticated packet reaching Savalou carries a new source address, and Savalou simply updates that peer's `endpoint`. An SSH session opened before leaving can survive the journey.

That's another consequence of cryptokey routing: Savalou recognises Edem by his key, not by his address.

### All the traffic, or only part of it?

Edem's tunnel only carries what's heading for 10.8.0.0/24 and 10.0.0.0/24. Everything else (YouTube, the bank, updates) keeps going directly through the router. That's what's called a **split tunnel**.

With `AllowedIPs = 0.0.0.0/0, ::/0`, on the other hand, **everything** goes through the tunnel: that's what commercial VPNs do, and company VPNs when the employer wants all traffic to go through its firewall. wg-quick then has to be clever, since the default route to `wg0` would also swallow the encrypted packets meant for Savalou itself, and the tunnel would chase its own tail. It marks its own packets and adds a second routing table, with rules (`ip rule`) that pick the table according to the mark.

ii [A limit of the simulator] The simulator doesn't handle these routing rules yet. If you try `AllowedIPs = 0.0.0.0/0` with wg-quick, it refuses, and says so. On a real Linux, it works.

### Mesh networks

With three or four machines, you manage the keys by hand. With fifty laptops, it becomes a job in itself. Services like **Tailscale**, **NetBird** or **ZeroTier** (and **Headscale**, a free server that does Tailscale's job at home) automate everything. Each machine logs in with the company account, a central server hands out the public keys, and each machine sets up a WireGuard tunnel **directly** to every other: that's a **mesh** network, with no server everything has to go through.

The cleverest part is elsewhere: most of these machines are behind NAT, sometimes two layers of it, and none can reach the other directly. These tools use the technique seen with NAT, where both sides send a packet at the same time to open the way for each other. And when that fails, they pass the encrypted traffic through a relay.

### Several links, one network: SD-WAN

Now take a company with a head office and a dozen branches. Each branch has fibre, and a backup 4G router with another operator, because a single line always ends up failing on a month-end closing day. Setting up and watching twenty tunnels over two links each, by hand, is a lot.

**SD-WAN** (*software-defined WAN*) automates this work. A box, or just a machine, is placed at each site. It sets up encrypted tunnels (IPsec or WireGuard) to the other sites, over **all** available links at once. It constantly measures each one's latency, loss and jitter. Then it sends each type of traffic over the best link of the moment, following rules written once, on a central console: video calls and the tills on the most stable link, backups on the cheapest. When the fibre goes down, everything switches to 4G within seconds, without anyone touching a thing.

Many companies have replaced expensive leased lines this way with ordinary Internet connections from two different operators. Commercial offerings often add security functions delivered from the cloud; that's then called **SASE**. Under the label, nothing magic: tunnels, routing tables, measurements and selection rules. All things you already know.

ee [What has changed since 2013] In 2013, a company VPN meant an IPsec or OpenVPN box, a client program to install and settings nobody understood. Individuals still often used **PPTP**, a Microsoft protocol whose encryption had been broken for years; Apple removed it from its systems in 2016. Edward Snowden's revelations, that same year 2013, set off the fashion for consumer VPNs. WireGuard, which entered Linux in 2020 and was then adopted by Windows, macOS, Android and iOS, simplified everything: almost all commercial VPNs use it, Cloudflare made it the basis of its WARP service, and in many companies mesh networks have replaced the "central VPN" everything went through. People also talk about **zero trust**: instead of trusting anyone who's "on the network", identity is checked at every access, machine by machine.

cc [Going further] A WireGuard tunnel can carry IPv6 as well as IPv4, and can itself travel over IPv6: just add addresses of the other family in `Address` and `AllowedIPs`. A **pre-shared key** (`PresharedKey`, made with `wg genpsk`) adds a second layer of secrecy, intended for the day quantum computers can break Curve25519. To start the tunnel at boot, `systemctl enable wg-quick@wg0` is enough. And the `PostUp` and `PreDown` sections of the file let you run a command (a firewall rule, for example) when the tunnel goes up and down.

## Your turn

The exercise goes through everything in the real order: Savalou set up by hand, piece by piece, to see what each command does; Edem with a file and wg-quick, as you'd normally do it; then the relay to Lokossa, and finally the firewall, which has to be persuaded to let the tunnel through without opening anything more.

@tp vpn

## Key points

- A VPN wraps whole IP packets, encrypted, inside other packets that know how to cross the Internet. Seen from both ends, it's as if a wire connected the machines; seen from the Internet, there are only two public addresses exchanging UDP.
- WireGuard identifies each machine by a key pair. The private key never leaves its machine (`chmod 600`), the public key is copied to the peer.
- `AllowedIPs` is used when sending (which peer to encrypt a packet for) and when receiving (which source addresses that peer may use). A tunnel that's up but lets nothing through is often down to it.
- `wg` shows the tunnel's real state: without `latest handshake`, it isn't up. WireGuard never answers an unknown key, which makes it invisible to robots, but also makes mistakes silent.
- The tunnel interface has an MTU of 1420, so the wrapping fits in the network's 1,500 bytes.
- To reach the machines behind the VPN server, you need `ip_forward`, a return route, and a firewall that lets things through: the tunnel's UDP port on input, and what comes out of the tunnel, on input as well as forward.
- `PersistentKeepalive` keeps the passage through NAT open. A split tunnel only carries the listed networks, a full tunnel carries everything.

## Project

@quiz
? An eavesdropper listens to the traffic between Edem's router and Savalou while Edem connects over SSH to Lokossa through the tunnel. What can they find out?
- That Edem is using SSH to 10.0.0.2
+ That the router and Savalou are exchanging UDP datagrams on port 51820, and their size
- Nothing at all, not even the addresses
= The original packet, addresses and ports included, is encrypted in the payload. The wrapping is an ordinary UDP datagram: its addresses, port and size remain visible, otherwise it couldn't be delivered.
? The tunnel is up (wg shows a recent "latest handshake") but the ping to 10.8.0.1 doesn't come back. Where should you look first?
+ In the AllowedIPs on both sides
- In the public keys: one of them must be wrong
- In the UDP port, which must be blocked
= A successful handshake proves the keys are right and the port is open. If packets arrive but are silently dropped, it's usually because their source address isn't among the peer's AllowedIPs, or the destination isn't assigned to any peer.
? Savalou doesn't know Edem's public key. What does Edem receive when he tries to bring the tunnel up?
- An "unknown key" message
- An ICMP "port unreachable" message
+ Nothing at all
= WireGuard never answers a message it can't authenticate. That's what makes it invisible to robots sweeping the Internet, and it's also what makes this kind of error silent: only the missing "latest handshake" gives it away.
? Why does wg-quick set the wg0 interface to an MTU of 1420?
- Because WireGuard can't encrypt more than 1,420 bytes
+ So that the packet, once wrapped (up to 80 bytes more), fits in the network's 1,500 bytes
- To leave room for the TCP header
= Wrapping adds 32 bytes of WireGuard, 8 of UDP and 20 or 40 of IP. At worst 80: 1500 − 80 = 1420.
? Edem can reach 10.8.0.1, but not Lokossa (10.0.0.2), which is behind Savalou. The tunnel and the AllowedIPs are correct. What's missing on Savalou?
- A second WireGuard interface for Lokossa
+ Permission to relay packets (ip_forward), and a firewall that accepts this in the forward chain
- Nothing, it's Lokossa that has to install WireGuard
= Out of the tunnel, the packet to 10.0.0.2 has to cross Savalou like a router. So you need net.ipv4.ip_forward=1, a forward chain that accepts it, and Lokossa has to know how to send the reply back to Savalou (here, it's its gateway).
? Why does Edem's laptop have "PersistentKeepalive = 25" in its configuration, when Savalou doesn't need it?
- To renew the keys more often
+ Because Edem is behind NAT, which forgets a UDP passage left too long without traffic
- So that Savalou knows Edem is still switched on
= The router only keeps the address-port mapping for a few dozen seconds. An empty packet every 25 seconds keeps it open, so that Savalou can always reach Edem. Savalou, which has a public address, doesn't have this problem.

@projet titre="A tunnel to the backups" questions=6 tp=vpn
