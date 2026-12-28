# Ports, UDP and TCP

résumé: How several programs share a single IP address thanks to ports, and the two ways of carrying their data: UDP, fast and promising nothing, and TCP, which guarantees everything and takes care not to clog the network.

Take a block of flats in Cadjèhoun with a single address, "street 12.345, house 18", and twenty flats. The courier arriving with a parcel needs one more piece of information: **the flat number**. Without it, the parcel gets left in the hall and everyone argues over whose it is.

Your computer is that block of flats. It has one IP address, and dozens of programs that want to receive post at the same time: the browser with its tabs, messaging, the system update, the video call. Layer 3 brings the packet to the machine. It then has to be handed to the **right program**. That's the job of **layer 4**, the transport layer, and its flat numbers: **ports**.

This lesson is the densest of the level. You'll see ports, then the Internet's two carriers: **UDP**, which drops off the parcel and leaves, and **TCP**, which asks for a signature, resends whatever got lost, and slows down when the road is congested.

!! [Before you start] You need to know what a client and a server are, and what "a program is listening" means. That's the lesson [Clients, servers and sockets](#/livre/application).

## From machine to machine, then from program to program

Remember the routing lesson: IP takes a packet **from one machine to another**, promising nothing. The packet can get lost, arrive twice, or arrive after the one that left just behind it. IP doesn't deal with it.

The transport layer adds what's missing, as needed:

- **always**, it hands the data to the right program, thanks to ports;
- **if asked to**, it guarantees that everything arrives, in order, without duplicates, and without swamping either the recipient or the network.

Everyone needs the first service. The second has a price: extra time and extra exchanges. That's why there are two transport protocols, and each application chooses its own.

## Ports, the flat numbers

A port is just a **16-bit** number, so between 0 and 65,535. It appears **twice** in every packet: the source port, that of the sending program, and the destination port, that of the program that should receive it.

When Sèna asks Ouidah for a page, her packet carries:

| | IP address | Port |
| Source | 192.168.0.10 (Sèna) | 52489 (her browser, port drawn at random) |
| Destination | 192.168.0.80 (Ouidah) | 80 (Apache) |

Ouidah's reply carries the same numbers, reversed. Sèna's system receives a packet for port 52489, looks at which program it lent that port to, and hands it over.

@anim ports

### Who gets which number?

The 65,536 ports are arranged in three families by **IANA**, the organisation that also keeps the IP address registries:

| Range | Name | Use |
| 0 to 1023 | Well-known ports | The big historic services. On Linux, you need administrator rights to listen on them. |
| 1024 to 49,151 | Registered ports | Less universal services: databases, games, business software. |
| 49,152 to 65,535 | Dynamic ports | Lent to clients for the length of a conversation. |

In practice, each system chooses its own range for clients' source ports. Windows follows IANA. Linux uses 32,768 to 60,999: the command `sysctl net.ipv4.ip_local_port_range` will confirm it.

Here are the ports you'll meet most often. No need to learn them all at once: you'll remember them from running into them.

| Port | Transport | Service |
| 22 | TCP | SSH, encrypted remote access |
| 25, 587 | TCP | SMTP, sending mail |
| 53 | UDP and TCP | DNS, domain names |
| 67, 68 | UDP | DHCP, handing out addresses |
| 80 | TCP | HTTP, the Web in clear text |
| 123 | UDP | NTP, the exact time |
| 443 | TCP and UDP | HTTPS: over TCP for HTTP/1.1 and HTTP/2, over UDP for HTTP/3 |
| 993 | TCP | Encrypted IMAP, reading mail |
| 3306, 5432 | TCP | The MariaDB and PostgreSQL databases |
| 3389 | TCP | Windows Remote Desktop |
| 51820 | UDP | WireGuard, a modern VPN |

On Linux, the file `/etc/services` holds the complete list. That's what `ss` and `tcpdump` read to show "http" instead of 80.

### A port can be visited

From Sèna, knock on several of Ouidah's doors. Watch in the "Cutaway" view at which floor each packet gets sorted.

@labo serveur vue=coupe node=client titre="One address, several programs"
client: curl -sI http://192.168.0.80/ => port 80 without saying so: it's the default for http://
client: curl -sI http://192.168.0.80:80/ => the same thing, writing the port
client: nc -w 1 192.168.0.80 22 => port 22 introduces itself
client: nc -v 192.168.0.80 81 => port 81: nobody lives here

The SSH server introduces itself before anyone even speaks to it: `SSH-2.0-OpenSSH_10.0p2`. It's a good lesson. Moving a service to an unusual port, 2222 instead of 22 for example, avoids the laziest robots, but hides nothing: just knocking on the door tells you who lives there. A port is **not** protection. What protects you is a well-configured service and a firewall.

## Two carriers

Applications have a choice between two transport protocols. To compare them, think of two ways of letting a friend know something.

**UDP is a voice message left on an answering machine.** You speak, you hang up. You don't know whether they'll listen to it, or when. But it's immediate, and if you have something else to say, you leave another message.

**TCP is a phone call.** First your friend has to pick up. Then you make sure they're following: "can you hear me?", "say that again, it cut out". And at the end you say goodbye. It takes longer, but you're sure everything got through.

| | UDP | TCP |
| Before sending | Nothing: just send | A three-message handshake |
| If a packet is lost | Lost, too bad | Resent automatically |
| Order of arrival | Whatever the network gives | Always the order sent |
| Unit | Separate messages (datagrams) | A continuous stream of bytes |
| Header size | 8 bytes | 20 bytes minimum |
| If the network is congested | Does nothing | Slows down |
| Examples | DNS, DHCP, video calls, games, QUIC | Web, mail, SSH, file transfers |

## UDP, the bare minimum

UDP (*User Datagram Protocol*) fits in four fields. That's all.

@bande Source port:4 | Destination port:4 | Length:4 | Checksum:4 | Data:7

The two ports, the datagram's length, and a checksum that lets the recipient throw away a message damaged on the way. No sequence number, no acknowledgement, no connection.

This bareness isn't a flaw. It's exactly what some applications want:

- **Short questions.** A DNS request fits in a single packet, and so does the answer. Opening a TCP connection for that would take three times as many exchanges. If the answer doesn't come, the client just asks again.
- **Real time.** In a video call, a frame arriving half a second late is no use any more. Better to skip it and show the next one. TCP, on the other hand, would hold everything up waiting for it to be resent.
- **Protocols that want to do better than TCP.** QUIC, the transport for HTTP/3, and WireGuard are built on UDP. They have their own way of guaranteeing delivery. UDP just lets them get through everywhere.

@labo maison vue=trame node=moi titre="A DNS question: one packet, one answer"
moi: dig www.reseau.fr => open the frame: look for the 8 bytes of the UDP header, port 53

Ouidah runs a very old test service, **echo**, on port 7. It sends back everything it receives. Send it a datagram, then try a port where nobody's listening:

@labo serveur vue=echelle node=client titre="UDP: send it and see"
client: echo coucou | nc -u -w 1 192.168.0.80 7 => a datagram goes out, the same one comes back
client: echo coucou | nc -u -w 1 192.168.0.80 9 => port 9: the machine answers with an ICMP message

Notice in the "Timeline" view: no handshake, no goodbye. One packet goes, one packet comes back. On port 9, it's the network layer that answers, with an ICMP "port unreachable" message. UDP has no way of saying "nobody here".

ee ["UDP isn't reliable, so it loses packets"] No. UDP loses nothing more than TCP: it's the network that loses packets, whatever the transport. The difference is that TCP notices and resends them, whereas UDP leaves the application to cope. On a local network in good shape, UDP almost always arrives.

## TCP, guaranteed delivery

TCP (*Transmission Control Protocol*) dates from 1974, and its current description, RFC 9293, from 2022. It makes a strong promise: **what's sent at one end comes out at the other, complete, in order, exactly once**. For the application it's like writing into a pipe: it puts bytes in one end, they come out the other.

To keep that promise on top of a network that promises nothing, TCP numbers the bytes, asks for acknowledgements and resends whatever's missing.

### The TCP header

@bande Source port:4 | Destination port:4 | Sequence number:6 | Acknowledgement number:6 | Header length:3 | Flags:3 | Window:4 | Checksum:4 | Urgent pointer:3 | Options:4 | Data:6

| Field | What it's for |
| Ports | As with UDP: which program is talking to which program. |
| **Sequence number** | The position of this segment's first byte in the stream. TCP counts **bytes**, not packets. |
| **Acknowledgement number** | "I've received everything up to here, I'm waiting for byte number…". |
| Header length | 20 bytes, plus options. |
| **Flags** | The segment's role: open, confirm, close, cut off… |
| **Window** | How many more bytes the recipient can take. |
| Checksum | To detect a damaged segment. |
| Options | Maximum segment size (MSS), window scaling, selective acknowledgements… |

The flags are six little switches. Four really matter:

| Flag | Meaning |
| **SYN** | "I want to open a connection. My starting number is…" |
| **ACK** | "This segment's acknowledgement number is valid." Almost every segment has it. |
| **FIN** | "I've finished sending." |
| **RST** | "I'm cutting everything off, right now" or "This connection doesn't exist". |
| PSH | "Hand this data to the application without waiting." |
| URG | An old urgent-data mechanism, hardly used any more. |

### Opening: the three-way handshake

Before a single useful byte, client and server come to an agreement. That's the **three-way handshake**:

1. **SYN**: the client sends "I want to talk, I'm numbering my bytes from 2,846,011". It also announces its maximum segment size, for example 1460 bytes.
2. **SYN-ACK**: the server replies "OK, I've noted your 2,846,011 (acknowledgement 2,846,012), and I'm starting from 917,334".
3. **ACK**: the client confirms "noted, I'm waiting for your byte 917,335".

The starting numbers are **drawn at random**. That's no detail: if they were predictable, an attacker could forge fake segments that would slip into your connection. With random 32-bit numbers, they'd have to guess among four billion possibilities.

@labo serveur vue=echelle node=client titre="Three segments to say hello"
client: nc -zv 192.168.0.80 80 => open a connection, then close it straight away, without saying anything
client: nc -zv 192.168.0.80 81 => and on a closed port: one SYN, one RST, and that's it

A handshake costs **one full round trip** before anything can be sent. With a server on another continent, a few thousand kilometres away, that's easily 100 milliseconds. Add the encryption negotiation on top, and you soon reach several round trips before the first image of a page. Keep that figure in mind: it explains why QUIC was invented.

### Sending: sequences and acknowledgements

Once the connection is open, each data segment carries its sequence number, and the recipient replies with **acknowledgements** (ACKs). An acknowledgement always says: "I've received everything up to such-and-such byte, I'm waiting for the next". So a single ACK can confirm several segments at once.

And if a segment gets lost? TCP has two ways of noticing:

- **The timeout.** With each send, the sender starts a timer, the RTO. It's calculated from the measured round-trip time, and never less than 200 ms on Linux. If the acknowledgement doesn't come in time, it resends the segment and doubles the timeout for next time.
- **Duplicate acknowledgements.** If segment 3 gets lost but segments 4, 5 and 6 arrive, the recipient repeats three times "I'm still waiting for 3". The sender understands without waiting for the timer, and resends 3 at once. That's **fast retransmit**.

With the **SACK** option (selective acknowledgements), negotiated in the SYN, the recipient can even say: "I'm missing 3, but I already have 4 to 6". The sender then only resends what's missing.

### Closing: the goodbyes

Each side closes **its own direction** of the conversation. The one that's finished sends a FIN, the other acknowledges it. Then the other sends its FIN when it's finished in turn, and the first acknowledges it. That makes four segments, often three, because the second FIN travels with the ACK of the first.

Whoever closed first then goes through the **TIME-WAIT** state, where it stays for 60 seconds on Linux. It keeps track of the connection in case a last segment arrives late, so that it isn't taken for a piece of a new conversation. That's why you often see TIME-WAIT lines in `ss -tan`.

There's also a brutal way to finish: the **RST**. It cuts everything off, with no goodbyes. A machine sends one when someone knocks on a closed port, or when a program crashes mid-conversation.

| State | What's happening |
| LISTEN | The server is waiting for clients. |
| SYN-SENT | The client has sent its SYN and is waiting for the reply. |
| SYN-RECV | The server has replied SYN-ACK and is waiting for the last ACK. |
| ESTAB | The connection is open: data is flowing. |
| FIN-WAIT-1, FIN-WAIT-2 | I've said goodbye, I'm waiting for the confirmation, then the other's goodbye. |
| CLOSE-WAIT | The other side has said goodbye. My program hasn't closed its side yet. |
| LAST-ACK | I've said goodbye in turn, I'm waiting for the last confirmation. |
| TIME-WAIT | It's over. I wait a little before forgetting the connection. |

xx [Hundreds of CLOSE-WAITs on a server] The other side has closed, but your program isn't closing its socket: that's a bug in the application, not the network. Each CLOSE-WAIT takes up memory, and eventually the server can't accept any more clients. `ss -tanp state close-wait` will tell you which program is to blame. Restarting it brings relief, but only fixing the code solves the problem.

### A complete connection

Open the "Frame" view and click on each segment. You'll see the sequence numbers advance by the size of the data, and the acknowledgements follow.

@labo serveur vue=trame node=client titre="A TCP connection, from SYN to the last ACK"
client: curl http://192.168.0.80/ => a web page: handshake, question, answer, goodbyes
client: nc -v 192.168.0.80 81 => compare with a closed port

Now it's your turn to take it apart step by step. You'll also speak HTTP by hand, then damage the cable to watch TCP repair the damage.

@tp tcp

## Swamping neither the recipient nor the network

Guaranteeing delivery isn't enough. If a fast server sends at full speed to a slow phone, or into a network that's already congested, everyone loses. So TCP brakes in two different situations.

### Flow control: not swamping the recipient

Each segment carries a **receive window**: "I have room left for so many bytes". The sender must never have more bytes in flight, meaning sent but not yet acknowledged, than that window. If the recipient's application reads slowly, the window shrinks, down to zero if need be. The sender then waits for it to open again.

The field is only 16 bits, so 64 KB at most. That's too little for modern links. An option negotiated in the SYN, *window scale*, lets that value be multiplied, up to 1 GB.

### Congestion control: not swamping the network

The recipient may have all the room in the world, but the network in between has limited capacity. And the sender doesn't know it. Nobody tells it "the satellite link is 20 Mbit/s and it's already half full".

TCP guesses it by feeling its way. It keeps a second window, the **congestion window** (*cwnd*). It starts small, grows as long as all goes well, and shrinks as soon as a packet is lost. Because on the Internet, a loss almost always means a router queue has overflowed somewhere.

Play with this window:

@anim congestion

You'll recognise the two phases of congestion control:

- **slow start**. The window doubles every round trip, up to a threshold. The name is misleading: the growth is very fast;
- **congestion avoidance**. Above the threshold, the window moves forward cautiously. At the first loss, it backs off.

**Reno**, the historic algorithm, moves forward one segment per round trip and halves the window at each loss. On fast, distant links it climbs back too slowly. **CUBIC** follows an S-shaped curve: it climbs back quickly towards the old maximum, slows as it gets close, then speeds up again. It's been the default algorithm on Linux since 2006, on Windows since 2017, and on macOS.

A third, **BBR**, published by Google in 2016, takes a different approach. Instead of waiting for losses, it constantly measures throughput and round-trip time, and sends just what the path can absorb. It's very effective on networks that lose packets without being congested, such as Wi-Fi or 4G.

On Linux, you can see what TCP knows about each connection with `ss -ti`:

@labo serveur vue=reseau node=client titre="What TCP knows about its connections"
client: nc 192.168.0.80 7 & => a connection that stays open, in the background
client: ss -tin => the algorithm, the round-trip time, the congestion window
client: sysctl net.ipv4.tcp_congestion_control => the machine's default algorithm
client: sysctl net.ipv4.tcp_available_congestion_control => the ones it can use

ii [Bloated queues] Congestion control relies on losses to know when to slow down. But many boxes have enormous queues: instead of dropping packets, they keep them waiting. The result: when someone sends a big video, the queue fills up, and every packet waits hundreds of milliseconds. Your online game becomes unplayable even though throughput is fine. This problem is called *bufferbloat*. The remedies are called **fq_codel** and **CAKE**. They're queue managers that keep queues short and serve each conversation in turn. Linux offers them, and good boxes turn them on.

## What TCP can't do

TCP has run the Internet for fifty years, but it has three weaknesses that have become awkward with the modern Web and phones:

1. **The wait at the start.** A TCP handshake, then an encryption negotiation: two or three round trips before the first useful data.
2. **Head-of-line blocking.** TCP delivers everything in order. If a segment is lost, everything arriving behind it waits, even unrelated data, like the next image on a page.
3. **The connection tied to addresses.** A connection is identified by two addresses and two ports. When your phone switches from Wi-Fi to 4G, its address changes, and all its TCP connections die.

To fix these three flaws without waiting for the Internet's billions of devices to change their TCP, engineers built a new transport on top of UDP: **QUIC**. That's the subject of the next lesson.

## Key points

- The transport layer hands data to the **right program**, thanks to **ports** (16 bits, from 0 to 65,535). Each packet carries a source port and a destination port.
- Servers listen on known ports (22, 53, 80, 443…). Clients start from an ephemeral port lent by the system.
- **UDP**: 8-byte header, no connection, no guarantee. Ideal for short questions (DNS), real time (voice, video, games), and as a base for QUIC.
- **TCP**: a connection opened by SYN, SYN-ACK, ACK, numbered bytes, acknowledgements, resends. Everything arrives, in order, exactly once.
- A connection is closed by FINs from both sides, and whoever closes first goes through TIME-WAIT. RST cuts off abruptly.
- The **receive window** protects the recipient. The **congestion window** protects the network: slow start, then caution, and backing off at each loss. CUBIC by default, BBR as an alternative.
- `ss -tan` shows the states, `ss -ti` the internal details, `nc -u` and `nc -zv` test a UDP or TCP port.

## Check yourself

@quiz
? Your browser has three tabs open on the same site. How does the system tell the replies apart?
- By each tab's IP address
+ Each connection has its own source port, and the replies come back to that port
- It doesn't: the browser sorts them out
= Same address, same server, same port 80 or 443: only the client's ephemeral port changes. That's enough to make each conversation unique.
? Why does a video call prefer UDP to TCP?
- Because UDP loses fewer packets
+ Because a late frame is no use any more, and TCP would hold everything up to resend it
- Because TCP can't carry video
= In real time, it's better to skip a frame than to freeze the call. UDP lets the application decide.
? In a TCP handshake, the client sends SYN with number 5000. What does the acknowledgement in the server's SYN-ACK contain?
- 5000
+ 5001
- A random number
= The SYN counts as one byte. The server says "I'm waiting for the next byte", so 5001. Its own sequence number is drawn at random.
? The recipient repeats the same acknowledgement three times. What does the sender understand?
+ A segment got lost while the following ones arrived: it resends it at once
- The recipient has broken down
- It should double its congestion window
= That's fast retransmit: no need to wait for the timer to run out. The congestion window, for its part, will go down.
? What does the congestion window do during slow start?
- It grows by one segment per round trip
+ It doubles every round trip
- It stays fixed waiting for a loss
= Each acknowledgement adds a segment, so the window doubles each round. Above the threshold, it only gains one segment per round with Reno.
? A server is piling up hundreds of connections in CLOSE-WAIT. Where should you look?
- In the routing table
- On the clients' side, since they don't close
+ In the server's application, which isn't closing its sockets
= CLOSE-WAIT means: the other side said goodbye, and my program hasn't hung up yet.

@projet titre="Ports and connections" questions=5 tp=tcp
