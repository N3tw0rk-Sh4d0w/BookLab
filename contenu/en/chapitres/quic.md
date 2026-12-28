# QUIC and HTTP/3

résumé: The transport of the modern Web: why QUIC was built on top of UDP, how it saves a round trip on every connection, why one lost file no longer holds up the others, and how your video call survives the switch from Wi-Fi to 4G.

You're at the maquis, on the Wi-Fi, on a video call with your cousin in Lyon. Once the bill is paid, you hop on a zémidjan. Thirty metres down the road the maquis Wi-Fi no longer reaches, and the phone switches to 4G. So its IP address changes. Ten years ago the call would have dropped. Today the picture freezes for half a second, then everything carries on.

This small miracle, and many others, comes from a fairly recent transport protocol: **QUIC**. It now carries a large share of the traffic of YouTube, Google, Facebook and Instagram, and about a third of websites through **HTTP/3**. Your browser uses it without telling you. This lesson shows you what it changes, and you'll watch it go by in the simulator.

!! [Before you start] You need to know TCP's handshake, acknowledgements and congestion window: that's the lesson [Ports, UDP and TCP](#/livre/couche4). The previous lesson ended on TCP's three weaknesses. This one answers them.

## What slows the Web down with TCP

Let's go back over the three flaws, with numbers. With a server on another continent, a round trip (the **RTT**, for *round-trip time*) often takes around 100 milliseconds. That time is set by the distance and the speed of light in fibre. No technical progress will bring it down much.

1. **Three round trips before the page.** First the TCP connection has to be opened, then encryption negotiated with TLS 1.3, and finally the page requested. With the older TLS 1.2 it was even four. That's 300 ms of pure waiting before the first useful byte.
2. **Head-of-line blocking.** HTTP/2 sends several files over a single TCP connection. But TCP only sees one stream of bytes. If a packet is lost, everything that arrived after it waits for the resend, even files that have nothing to do with it.
3. **A connection tied to addresses.** TCP identifies a connection by two addresses and two ports. If one of them changes, the connection dies.

Compare the two transports in each of these situations:

@anim quic

## Why build on UDP?

The obvious fix would have been to correct TCP, or to invent a new transport protocol with its own number in the IP header, next to TCP (6) and UDP (17). Both paths run into the same wall.

**The network has "ossified".** Between you and a server sit routers doing NAT, corporate firewalls and operator boxes. This equipment knows TCP and UDP, and often throws away what it doesn't know. A new transport protocol would get through almost nowhere. Even a small novelty in TCP sometimes gets blocked by a box that "fixes" headers it doesn't understand. Protocols like SCTP, well designed as they are, never took off on the Internet for that reason.

**TCP lives in the kernel.** Changing TCP means updating the operating system of billions of devices, many of which are never updated.

QUIC gets round both obstacles. It travels inside **UDP** datagrams, which get through almost everywhere. And it's implemented **in the application**, the browser or the server, which updates every few weeks. So that the boxes in the middle can't ossify it in turn, QUIC encrypts almost everything, including its own packet numbers.

ii [A bit of history] Google started experimenting with QUIC in 2012, between Chrome and its servers. The IETF, the body that standardises the Internet, turned it into an open standard and reworked it heavily along the way: QUIC version 1 is RFC 9000, published in May 2021. HTTP/3, which runs the Web over QUIC, followed in June 2022 (RFC 9114).

## What QUIC does differently

QUIC redoes everything TCP does: connections, numbering, acknowledgements, retransmission, flow and congestion control. But it redoes it with fifty years of experience behind it.

### Encryption is part of the transport

With TCP, encryption is a separate layer, TLS, which only starts once the connection is open. QUIC builds TLS 1.3 straight into its handshake. The client's very first packet, called **Initial**, carries both the connection request and the TLS ClientHello. The server answers with its parameters and its certificate. By the client's second message the connection is open and encrypted, and the HTTP request goes along with it. **One round trip** instead of two.

There's no such thing as unencrypted QUIC. Everything after the handshake is encrypted, including packet numbers and acknowledgements. An observer on the path only sees the addresses, the ports and a **connection ID**.

When connecting to a server it has already visited, QUIC can do even better: **0-RTT**. The client reuses a key from last time and sends its request in the very first packet. But an eavesdropper could record that first packet and replay it later. So 0-RTT is kept for requests with no side effects, like showing a page, never for paying or sending a message.

### Independent streams

A QUIC connection carries many **streams** in parallel, numbered 0, 4, 8… Each stream has its own numbering and delivers its data in order. But the streams are independent of one another. If a packet from stream 0 is lost, streams 4 and 8 carry on. HTTP/3 puts each request in its own stream. A lost image no longer holds up the stylesheet.

### A connection that follows the device

Each QUIC connection is identified by **connection IDs**, chosen by each side and written in every packet. The server doesn't look at the IP address a packet comes from to know which conversation it belongs to. It looks at the ID.

When your phone moves from Wi-Fi to 4G, it keeps sending its packets with the same ID, from its new address. The server checks that it really can reach it there: it sends a challenge (PATH_CHALLENGE), and the phone sends it back (PATH_RESPONSE). Then the conversation carries on. This is **connection migration**.

### Congestion control, still

QUIC isn't a free pass to flood the network. It applies the same rules as TCP: slow start, congestion window, backing off on loss. Since it lives in the application, each program can choose its own algorithm. Many use CUBIC, and Google uses BBR.

| | TCP + TLS 1.3 + HTTP/2 | QUIC + HTTP/3 |
| Transport | TCP, in the kernel | QUIC, in the application, over UDP |
| Before the first request | 2 round trips | 1, or even 0 for a server already visited |
| Encryption | Optional, added by TLS | Mandatory and built in |
| A lost packet | Holds up the whole connection | Only holds up its own stream |
| Address change | The connection dies | The connection carries on |
| What an eavesdropper sees | Full TCP header, then TLS | Addresses, ports, connection ID |
| Port | TCP 443 | UDP 443 |

## HTTP/3 for real

On the simulator's little Internet, the site www.reseau.fr is served over HTTPS by **Caddy**, a modern web server that gets its own certificates and speaks all three versions of HTTP. It listens on TCP port 443, for HTTP/1.1 and HTTP/2, and on UDP port 443, for HTTP/3.

How does the browser know it can try HTTP/3? The server tells it. On a first visit over HTTP/2, every response carries an **Alt-Svc** header: "I also speak h3, on port 443". The browser makes a note of it and tries QUIC next time. A DNS record of type **HTTPS** can also announce it in advance, before the very first connection.

@labo maison vue=echelle node=moi titre="The same page, over HTTP/2 then HTTP/3"
moi: curl -sI https://www.reseau.fr/ => HTTP/2 over TCP: look at the alt-svc header
moi: curl -sI --http3 https://www.reseau.fr/ => HTTP/3 over QUIC: no more SYN, just UDP datagrams
moi: curl -so /dev/null -w '%{http_version} %{time_appconnect} %{time_starttransfer}\n' https://www.reseau.fr/ => time HTTP/2
moi: curl -so /dev/null -w '%{http_version} %{time_appconnect} %{time_starttransfer}\n' --http3 https://www.reseau.fr/ => time HTTP/3

Compare the two timings. `time_appconnect` marks the end of the handshake, transport and encryption included. `time_starttransfer` marks the arrival of the page's first byte. Over HTTP/3, each one comes a round trip earlier.

Now open the first QUIC packet in the "Frame" view. It holds exactly 1200 bytes of UDP data. That's no accident: the client pads its first packet for two reasons. It checks that the path lets packets of that size through. And it stops a cheat from using the server as an amplifier, because a QUIC server may not answer with more than three times what it received until the client has proved its address.

@labo maison vue=trame node=moi titre="Inside a QUIC packet"
moi: curl -so /dev/null --http3 https://www.reseau.fr/ => click the first packet: Initial, 1200 bytes, and the site name in clear
www: ss -tulnp => Caddy listens twice on port 443: over TCP and over UDP
www: cat /etc/caddy/Caddyfile => the whole site configuration fits in a few lines

xx [The site name visible in the first packet] The Initial packet is protected with a key anyone can work out, because it is derived from the connection ID written in the header. The ClientHello inside it, with the site name (the SNI), can therefore be read by your Internet provider, exactly as with TLS over TCP. The **ECH** extension (*Encrypted Client Hello*), now being rolled out, encrypts that name for good. You'll come back to it in the TLS lesson.

## When QUIC can't get through

Not every server speaks HTTP/3. And some networks block UDP, or just UDP port 443. That's the case for corporate networks whose firewalls want to inspect traffic, or for old equipment. So every browser has a plan B. It tries QUIC and, at the same time or just after, a classic TCP connection. Whichever succeeds first wins. The user sees nothing, except sometimes a slightly slower load.

@labo maison vue=echelle node=moi titre="No QUIC? Fall back to TCP"
moi: curl -sv --http3 -o /dev/null https://banque.example/ => the bank doesn't listen on UDP: instant refusal, then TCP
moi: iptables -A OUTPUT -p udp --dport 443 -j DROP => a firewall blocks QUIC
moi: curl -so /dev/null -w '%{http_version}\n' --http3 https://www.reseau.fr/ => QUIC fails: the page arrives over HTTP/2

Two very different failures. At the bank, nothing is listening on UDP port 443. So the machine replies with an ICMP "port unreachable" message, and curl switches to TCP straight away. With the firewall, the packets vanish without a reply. curl waits a while, resends, then gives up on QUIC.

Now run the race yourself, from the first `curl` to the firewall:

@tp quic

ii [The downside of QUIC] QUIC takes a bit more computing than TCP, because all the work the kernel does for TCP happens here in the application, with encryption on top. Big servers cope with it. And since everything is encrypted, an administrator can no longer observe closely what goes by, for instance to diagnose slowness with `tcpdump`. Some companies block QUIC for that reason, and so force a fallback to TCP.

## Key points

- **QUIC** is a modern transport protocol, built on **UDP** and implemented in applications. It has been a standard since 2021 (RFC 9000).
- It builds **TLS 1.3** into its handshake: the connection is open and encrypted in **one round trip**, or even zero for a server already visited (0-RTT, kept for harmless requests).
- It carries several independent **streams**: a loss only holds up its own stream, so there's no more head-of-line blocking.
- Its **connection IDs** let you change IP address without dropping the connection: this is connection migration.
- It keeps TCP's **congestion control**.
- **HTTP/3** is HTTP over QUIC, on **UDP port 443**. The server announces it with the **Alt-Svc** header or through DNS (HTTPS record).
- If UDP is blocked, browsers and tools fall back to **TCP** (HTTP/2 or HTTP/1.1).
- `curl --http3`, `curl -w '%{http_version} %{time_starttransfer}\n'` and `ss -tulnp` let you check all of it.

## Check yourself

@quiz
? Why is QUIC built on UDP rather than as a new protocol alongside TCP?
- Because UDP is faster than TCP
+ Because routers and firewalls let UDP through, whereas they would block an unknown protocol
- Because UDP guarantees delivery
= UDP is just a passport through the equipment along the path. All the reliability is handled by QUIC itself.
? On a first visit, how many round trips are needed, at minimum, before the first byte of a page over HTTP/3?
- Three
+ Two: one to open the encrypted connection, one for the request and its response
- Zero
= The QUIC and TLS handshake takes one round trip, and the request goes out with the last message. Over HTTP/2 on TCP, it takes three.
? Over HTTP/2, an image is lost on the way. What happens to the other files on the same connection?
+ They all wait for the image to be resent, because TCP delivers everything in order
- Nothing, they're in separate streams
- They're lost too
= That's TCP's head-of-line blocking. Over HTTP/3, each file has its own QUIC stream: only the image's stream waits.
? How does a QUIC server recognise a connection after the phone has changed IP address?
- It doesn't, everything has to start again
- Thanks to the source port, which never changes
+ Thanks to the connection ID written in every packet
= The addresses change, the ID stays. The server just checks it can reach the new address.
? `curl --http3` shows "HTTP/2 200". What most likely happened?
- The server lied
+ QUIC didn't get through (UDP blocked, or a server without HTTP/3), and curl fell back to TCP
- curl can't do HTTP/3
= With --http3, curl tries QUIC then falls back to TCP. With --http3-only, it would have failed.

@projet titre="The HTTP/2 versus HTTP/3 race" questions=4 tp=quic
