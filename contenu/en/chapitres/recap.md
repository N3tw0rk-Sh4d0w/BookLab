# The great journey

résumé: The whole path of a web request, from the Enter key to the page on screen, layer by layer and machine by machine. Then a method for finding a fault without fumbling around, five faults to fix, and the level project: putting a service online.

You type `https://www.reseau.fr/` into your browser and press Enter. Less than a tenth of a second later, the page appears. In between, your machine has talked to about ten others. It has used more protocols than you have fingers. Your router lied about your address, routers relayed, DNS servers were queried, a certificate was checked… and none of it showed.

This lesson brings the first three levels together in a single journey. You'll follow it step by step in the simulator, watching each layer at work. Then you'll turn the question round: when the page **doesn't** appear, where do you start? You'll learn a method, and apply it to five faults.

!! [Before you start] This lesson reuses everything you've seen since the beginning. If a step seems hazy, the link to the original lesson is given each time. Don't hesitate to go back to it: now is the right moment.

## The setting

The network for the journey is the one from the lesson [Your home network](#/livre/maison), in a fuller version. Here are the machines that will play a part:

| Machine | Role | Address |
| --- | --- | --- |
| My PC | your computer, plugged into the router | 192.168.0.50, received by DHCP |
| Sô | the home router: routing, NAT, DNS relay, DHCP server | 192.168.0.254 on the home side, 82.238.22.47 on the Internet side |
| Ouémé | the Internet provider's router | 82.238.22.1 |
| Parakou | the Internet provider's DNS server | 82.238.0.53 |
| Niger | the core of the Internet, linking the providers | 10.255.0.2 |
| Abomey | a DNS root server | 198.41.0.4 |
| Porto-Novo | the DNS server for .fr | 194.0.9.1 |
| Djougou | the DNS server for reseau.fr | 203.0.113.1 |
| Mono | the hosting company's router | 203.0.113.254 |
| Ganvié | the web server www.reseau.fr | 203.0.113.6 |

Start by looking at what your PC already knows, before you even open the browser:

@labo maison vue=reseau node=moi titre="What your PC knows when it wakes up"
moi: ip -br a => its address, 192.168.0.50, given by the router
moi: ip r => its gateway: anything that isn't local goes to 192.168.0.254
moi: cat /etc/resolv.conf => who to ask about names: the router again
moi: ip neigh => the neighbours whose MAC address it already knows

## Step 0: waking up

At startup your PC knew nothing. It shouted on the network "is there a DHCP server?". The router answered with four pieces of information:
- an **address**;
- a **mask**, which says how far the local network extends;
- a **gateway**, the way out;
- a **DNS server**, who to ask about names.

With IPv6, the router announces its prefix on its own, and the machine builds itself an address.

Those three things (address, gateway, DNS) are the three pillars. If just one is missing, "the Internet doesn't work". Keep them in mind: the troubleshooting method will start with them. The details are in the lessons [IPv4 addresses](#/livre/couche3) and [IPv6 for real](#/livre/ipv6); the DHCP lesson, at the next level, will show the four messages in detail.

## Step 1: from name to address

An IP packet knows nothing about names, only addresses. So the browser first has to translate `www.reseau.fr` into an IP address. That's the job of **DNS**. It looks, in order:

1. **In the caches.** Does the browser already have the answer? The system? Does the `/etc/hosts` file have one?
2. **The resolver** given in `/etc/resolv.conf`. Here, it's the router. It has a small cache, and otherwise it passes the question on to Parakou, the Internet provider's resolver.
3. Parakou doesn't know the answer either. So it climbs the tree of names. It first asks a **root** server (Abomey): "who handles .fr?". Then the **.fr** server (Porto-Novo): "who handles reseau.fr?". Finally the **reseau.fr** server (Djougou): "what's the address of www?".
4. The answer, **203.0.113.6**, comes back down the chain. Each one keeps it in its cache for its lifetime (the TTL). Next time, it will be almost instant.

All this goes over **UDP**, port 53: one question, one answer, no connection. The DNS lesson, at the next level, will go through each message. For now, watch the race:

@labo maison vue=echelle node=moi titre="Finding the address of www.reseau.fr"
moi: dig +trace www.reseau.fr => from the root down to the reseau.fr server, just as Parakou does it
moi: dig www.reseau.fr => the same question, through the router: look at the response time
moi: dig www.reseau.fr => a second time: the answer comes out of the cache

ii [DNS has changed] Recent browsers can ask their DNS questions **encrypted**, inside an HTTPS connection (DNS over HTTPS) or a TLS one (DNS over TLS). Your Internet provider then no longer sees which names you look up. DNS can also announce that a site speaks HTTP/3, with the HTTPS record. You'll see all this in the lesson on DNS security.

## Step 2: the first hop

The browser now knows the address: 203.0.113.6. It asks the system to open a connection. The kernel then asks itself the question from the [routing lesson](#/livre/routage): is this address on my network?

It applies the mask. 203.0.113.6 isn't in 192.168.0.0/24. So the packet has to go to the **gateway**, 192.168.0.254. The IP packet keeps 203.0.113.6 as its destination: it's the Ethernet **frame** that carries it to the router.

To build that frame, it needs the router's MAC address. If the PC doesn't know it yet, it asks with **ARP**, as a broadcast: "who has 192.168.0.254?". The router answers with its MAC, and the PC remembers it (`ip neigh`). With IPv6, NDP does this job, without broadcast (lesson [ARP, NDP and ICMP](#/livre/arp-icmp)).

@labo maison vue=coupe node=moi titre="Where does the packet go?"
moi: ip route get 203.0.113.6 => the kernel does the sums: via the router, through eth0
moi: ip neigh => the router's MAC address, already known

## Step 3: connection and encryption

The address is found, and so is the path. The browser can now open its connection. It does so in several stages.

1. **TCP.** The PC picks an ephemeral port, for example 46055, and sends a **SYN** to the server's port 443. The server replies **SYN-ACK**, and the PC confirms with an **ACK**. That's one round trip (lesson [Ports, UDP and TCP](#/livre/couche4)).
2. **TLS 1.3.** The PC sends a **ClientHello**. In it, it announces the site name (SNI) and the HTTP versions it speaks (ALPN: h2 or http/1.1). The server replies with its **certificate**, signed by an authority the PC knows. The PC checks three things: the signature, that the name really matches www.reseau.fr, and that the date is valid. That's a second round trip. From there on, everything is encrypted.
3. **The request** goes out with the third round trip.

If the server speaks HTTP/3, the browser can do the first two stages in one, with QUIC, over UDP (lesson [QUIC and HTTP/3](#/livre/quic)).

## Step 4: the path, router after router

The first packet, the SYN, leaves the PC. Let's follow it.

- **In the router.** Sô receives the frame addressed to it. It strips the Ethernet header and reads the destination IP address. It looks in its routing table: the default route, towards Ouémé. But before sending the packet out, it applies its **NAT**: the source address 192.168.0.50:46055 becomes 82.238.22.47:46055, and the mapping is recorded in its table (lesson [NAT, CGNAT and port forwarding](#/livre/nat)).
- **At each router.** Ouémé, then Niger, then Mono do the same job. They decrement the **TTL**, look for the best route (the longest prefix), and build a **new frame** for the next link.
- **What changes, what stays.** The **MAC** addresses **change at every hop**: they're only valid on one link. The **IP** addresses **stay the same** end to end, except at the router, which translates them.
- **Between providers.** Routes are exchanged by **BGP**, and inside each provider by OSPF or IS-IS (lesson [Dynamic routing](#/livre/routage-dynamique)).

Finally, Mono delivers the packet onto the hosting company's network, to Ganvié.

@labo maison vue=coupe node=moi titre="The great journey"
moi: traceroute -n www.reseau.fr => the routers along the path, one by one, thanks to the TTL
moi: curl -s https://www.reseau.fr/ => the whole journey: DNS, TCP, TLS, HTTP, and back
box: conntrack -L => the router's memory: your connection, translated

In the "Cutaway" view, click on each stage of the journey. You'll see the layers stack up at the start and come apart at the end. You'll also see the MAC addresses change at every hop, and the source IP address change only once, at the router.

## Step 5: the request, the response, and everything else

The web server, Caddy, finally receives the request, decrypted by TLS:

```
GET / HTTP/2
Host: www.reseau.fr
User-Agent: curl/8.14.1
Accept: */*
```

It looks for the file and replies: a **200** code, headers (the content type, its size, its date), then the HTML page. The response makes the whole journey in reverse. Mono, Niger and Ouémé relay it. The router finds the line in its table, puts 192.168.0.50 back as the destination and delivers the response to the PC. TCP puts the pieces back in order and acknowledges them. TLS decrypts, and the browser reads the HTML.

It's not over. The HTML refers to other files: a stylesheet, scripts, images, fonts. Each one is a new request. An ordinary page often asks for several dozen, sometimes from other servers, each time with a new DNS lookup and a new connection. HTTP/2 and HTTP/3 send them through the same connection when they can. Finally, the `alt-svc` header tells the browser that next time it can use HTTP/3.

Where does the time go? curl can time it, step by step:

@labo maison vue=echelle node=moi titre="Timing the journey"
moi: curl -so /dev/null -w 'dns %{time_namelookup}\nconnexion %{time_connect}\nchiffrement %{time_appconnect}\npremier octet %{time_starttransfer}\ntotal %{time_total}\n' https://www.reseau.fr/ => each step, in seconds since the start (connexion = connection, chiffrement = encryption, premier octet = first byte)
moi: curl -so /dev/null -w 'dns %{time_namelookup}\nconnexion %{time_connect}\nchiffrement %{time_appconnect}\npremier octet %{time_starttransfer}\ntotal %{time_total}\n' https://www.reseau.fr/ => the same again: DNS is already in the cache

The first time, the DNS lookup weighs heavily: it had to go all the way up to the root. The second time, it costs almost nothing. What's left is the connection, the encryption and the request: three round trips, set by distance alone.

## The journey in one table

Each layer adds its header on the way out, and each layer removes it on arrival. Here's who does what, and how to see it:

| Layer | What it adds | Who reads it | To observe it |
| --- | --- | --- | --- |
| 7, application | the HTTP request: method, path, Host | the web server | `curl -v` |
| encryption | TLS: certificate, then encrypted data | the server, alone | `curl -v`, Frame view |
| 4, transport | the ports, the sequence numbers | both ends | `ss -tn`, `nc -zv` |
| 3, network | the IP addresses, the TTL | every router, and the home router that translates | `ip route get`, `traceroute` |
| 2, data link | the MAC addresses, error checking | every device on the same link | `ip neigh`, `tcpdump -e` |
| 1, physical | signals: light, waves, voltages | network cards and cables | `ip -br link`, `iw` |

Now make the journey yourself, with the questions that go with it:

@tp voyage

## The troubleshooting method

One day, the page won't appear. The classic mistake is to try everything at random: reboot, change a setting, then another… Networks are much easier to fix with a method. This one follows the layers.

### Five rules

1. **Describe the symptom exactly.** Who's affected: one machine, or all of them? Which site: just one, or all? Since when? What changed just before? "The Internet doesn't work" isn't a symptom. "Since this morning, no site opens on Ama's PC, but the phone works" is one.
2. **Climb the layers, from bottom to top.** There's no point blaming DNS if the cable is unplugged. Each layer rests on the one below: check them in order.
3. **Split in the middle to go faster.** Does a `ping` to an IP address on the Internet answer? Then layers 1 to 3 are fine all the way to the Internet: look higher. No answer? Look lower.
4. **One change at a time**, and write it down. Otherwise, when it works again, you won't know why, and you may have broken something else.
5. **Read the error message word for word.** It almost always tells you which layer the problem is in. The table further down teaches you how to read it.

### The questions, in order

| Question | Command | What you should see |
| --- | --- | --- |
| Is the card connected and active? | `ip -br link` | `UP`, and `LOWER_UP` in `ip link` |
| Do I have an address? | `ip -br a` | an address on the network, not 169.254.x.y |
| Do I have a gateway? | `ip r` | a `default via …` line |
| Does the gateway answer? | `ping -c 2 192.168.0.254` | replies |
| Does the Internet answer, without DNS? | `ping -c 2 203.0.113.6` | replies |
| Does DNS answer? | `dig www.reseau.fr`, `cat /etc/resolv.conf` | `status: NOERROR` and an address |
| Is the service's port open? | `nc -zv www.reseau.fr 443` | `succeeded` |
| Does the service answer properly? | `curl -v https://www.reseau.fr/` | a 200 code |
| On the server side, is everything in place? | `ss -tlnp`, `iptables -L -n -v`, the logs | the program is listening, nothing is blocking |

An IPv4 address in **169.254.x.y** means the machine got no reply from the DHCP server and gave itself a fallback address. So the problem is lower down, or in the DHCP server.

### What the error message says

| Message | Layer | What it means |
| --- | --- | --- |
| `Network is unreachable` | 3 | no route: no gateway, or a router that has none |
| `No route to host`, `Destination Host Unreachable` | 2 or 3 | nobody answers the ARP: machine switched off, wrong address, or a router reporting it |
| `Could not resolve host`, `Name or service not known` | DNS | the name wasn't translated: look at `/etc/resolv.conf`, then `dig` |
| `Connection refused` | 4 | the machine answers, but nothing is listening on that port (or a firewall set to REJECT) |
| `Connection timed out`, or nothing at all | 3 or 4 | the packets vanish: a firewall set to DROP, a machine switched off, or a reply that can't find its way back |
| `SSL certificate problem` | encryption | expired certificate, wrong name, or your machine's clock is wrong |
| `404 Not Found` | 7 | the whole network works, but the page doesn't exist |
| `502 Bad Gateway` | 7 | an intermediary (proxy) can't reach the application behind it |

One difference is worth learning by heart: **refused** or **timed out**.
- A refusal is a **reply**: someone at the other end said no. The network works.
- A timeout is a **silence**. Somewhere, a packet was dropped, on the way there or on the way back.

xx [Always think of the way back] Many faults only affect the **return**. The request arrives, but the reply gets lost: a wrong gateway on the server, a missing route, a firewall that won't let it back through. From the client's side, it's just silence. When the outward trip looks fine, always ask yourself: "and the reply, which way does it go back?".

ee [In the simulator, let it help you] Every line of every command can be explained with a click. And the `explain` command breaks down a command line before you even run it. The "Network", "Cutaway" and "Timeline" views show where a packet stopped, and why. On a real machine, `tcpdump` will play that role: you'll learn it in the lesson "Observing the network".

## Five faults to fix

Your turn. Each network below worked yesterday, and someone changed one thing in it. You don't know what. Apply the method: describe, climb the layers, read the messages. Each fault's help only gives a lead, not the answer.

**Fault 1.** Ama can no longer open the site from her PC. The rest of the house is fine.

@tp panne1

**Fault 2.** Kossi can no longer reach Afiavi, on the other side of the router. Yet he "didn't touch anything".

@tp panne2

**Fault 3.** The site hosted behind the router no longer answers visitors from the Internet. The server swears it's fine.

@tp panne3

**Fault 4.** Sèna reaches Codjo one time in two, for no obvious reason.

@tp panne4

**Fault 5.** The server answers ping, but the site stays silent. Yet Apache is running.

@tp panne5

## Level project: putting a service online

You now know the whole path. All that's left is to travel it the other way. This time, you're the host, and the Internet comes to you.

The Ouidah server has to become reachable from the Internet, through the router. The right way to go about it is the same as for troubleshooting: check each floor before climbing to the next.
1. Is the program listening, and on which addresses?
2. Does the service work from the local network?
3. Is the router forwarding?
4. Does the service finally work from the Internet?

At the end, you'll also open remote access, and fall into a classic trap.

@tp joignable

## Key points

- A web page starts with a **DNS** lookup (caches, then the resolver, then the tree: root, extension, domain), over UDP on port 53.
- Next comes **routing**: the address isn't local, so the packet goes to the gateway. **ARP** (or NDP) gives its MAC address.
- Then the **connection**: TCP (SYN, SYN-ACK, ACK), then TLS 1.3 (certificate checked, site name in the SNI), then the request. QUIC does the first two in one.
- At every hop, the **frame** changes, and so do the **MACs**. The **IP** addresses stay, except at the router, which translates the source with **NAT**.
- The response takes the reverse path. The page then triggers dozens of other requests.
- To troubleshoot: describe the symptom, **climb the layers** (card, address, gateway, Internet, DNS, port, service), one change at a time, and read the error message.
- **Refused** is a reply (nothing is listening), **timed out** is a silence (a packet was dropped). Always think of the **return** path.
- To put a service online, test in the same order: the machine, the local network, then the Internet.

## Check yourself

@quiz
? The browser wants to reach 203.0.113.6, and your PC is at 192.168.0.50/24. To which MAC address is the frame sent?
- To that of the server 203.0.113.6
+ To that of the gateway, the router
- To the broadcast address ff:ff:ff:ff:ff:ff
= The destination isn't on the local network. The IP packet keeps 203.0.113.6, but the frame goes to the gateway. MACs are only valid on one link.
? Between your PC and the server, what changes at each router?
+ The frame's MAC addresses, and the TTL
- The source and destination IP addresses
- The destination port
= Each link has its own frame. The IP addresses stay the same end to end, except where a NAT translates them.
? `ping 203.0.113.6` answers, but `curl https://www.reseau.fr/` shows "Could not resolve host". Where should you look?
- In the cable
- In the server's firewall
+ In DNS: /etc/resolv.conf, then dig
= Pinging by address proves layers 1 to 3 are fine all the way to the server. Only the name translation fails.
? What's the difference between "Connection refused" and "Connection timed out"?
+ Refused: the machine replied that nothing is listening; timed out: no reply, a packet was dropped somewhere
- None, they're two ways of saying the same thing
- Refused comes from DNS, timed out from the web server
= A refusal is a reply: the network works. A silence points to a firewall set to DROP, a machine switched off, or a return trip that gets lost.
? A machine shows the address 169.254.20.7. What can you conclude?
- It's behind CGNAT
+ It got no reply from the DHCP server and gave itself a fallback address
- It's a normal public address
= 169.254.0.0/16 is the fallback range (link-local). The fault is below DHCP: cable, Wi-Fi, or the DHCP server itself.
? The site hosted behind the router works from home, but not from the Internet. What's the right order to look in?
- Reinstall the web server, then look at the router
+ Check the forwarding on the router, then the server's gateway (the return path), then the firewall
- Change the site's port
= The service works locally, so the server is fine. What's left is the path between the Internet and it: the router on the way in, and the reply's route on the way back.

@projet titre="Putting a service online and troubleshooting it" questions=5 tp=joignable,voyage,panne1,panne2,panne3,panne4,panne5
