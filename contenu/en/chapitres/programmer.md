# Programming the network

résumé: Until now, you've used other people's programs: curl, dig, ssh, nc. This time you write your own, in Python. An echo server in fifteen lines, its client, a DNS question built byte by byte and sent over UDP, an IP header decoded by hand, then a small chat room where several people talk at once. Every line of code matches something precise on the network, and you'll watch it go by.

On Wednesday afternoons, a classroom at the Porto-Novo secondary school becomes the coding club's workshop. Akossiwa runs it. She has plugged three machines into a small switch nicknamed Ouando, after the market next door: her own, Sèdjro's, and Mariam's laptop, which connects over Wi-Fi.

Last week Sèdjro asked the awkward question: "We've done tcpdump, ss, nc. But when I open WhatsApp, there's no nc behind it. How does a real program talk to the network?"

Akossiwa promised an answer in code. She has prepared a `reseau` folder (French for "network") with six small scripts. None is longer than sixty lines, and together they cover everything a program can ask of the network.

!! [Before you start] You need to have ports and the difference between UDP and TCP in mind ([Ports, UDP and TCP](#/livre/couche4)), the format of a DNS question ([DNS](#/livre/dns)) and the table of calls `socket()`, `bind()`, `listen()`… seen in [Clients, servers and sockets](#/livre/application). Knowing how to program helps, but it isn't required: every script is commented, and the simulator explains each line it displays.

## What a program really asks for

A program almost never builds its own packets. It doesn't write an Ethernet header, it doesn't work out a TCP sequence number, it doesn't choose the route. All of that is the job of the **kernel**, the heart of the operating system. The program just sends it requests, through system calls:

- "Give me a network socket, for TCP": `socket()`.
- "Call 192.168.0.10, port 5000": `connect()`. The kernel sends the SYN, waits for the SYN-ACK, replies with ACK. The program just waits for the call to return.
- "Send these 15 bytes": `send()`. The kernel puts them in a buffer, cuts them into segments, numbers them, resends them if they get lost.
- "Give me what has arrived": `recv()`. The kernel hands back what it received, put back in order, without the headers.

It's a very comfortable division of labour. The program speaks in bytes and addresses; the kernel takes care of layers 2 to 4. It's also why the same calls exist in C, Python, Go, Rust and JavaScript: they're all wrappers around the same system interface.

Python is the club's language, and not by chance. Its `socket` module matches the system calls almost word for word, hiding nothing. Once you've understood it in Python, you'll recognise it everywhere.

@labo prog vue=reseau node=akossiwa titre="The club's folder"
akossiwa: cd reseau => the folder Akossiwa prepared
akossiwa: ls => six scripts and a set of instructions
akossiwa: cat LISEZMOI => what each script does (LISEZMOI is French for README)
akossiwa: python3 --version => the installed Python version

## A server in fifteen lines

Let's start with the simplest thing there is: a server that sends each client back whatever the client sent it. It's an **echo server**. It's useless in itself, but every server in the world, from websites to game servers, has the same skeleton.

@labo prog vue=reseau node=akossiwa titre="The echo server"
akossiwa: cd reseau => the club's folder
akossiwa: cat echo_serveur.py => the server's code
akossiwa: python3 echo_serveur.py & => run it in the background, to keep the prompt
akossiwa: ss -tlnp => the kernel confirms: python3 is listening on port 5000

Read the code from top to bottom, thinking about what the kernel does at each line.

`socket.socket(socket.AF_INET, socket.SOCK_STREAM)` asks for a socket. `AF_INET` means IPv4 (`AF_INET6` for IPv6), `SOCK_STREAM` means TCP (we'll see `SOCK_DGRAM`, UDP, further on). At this point, nothing goes out on the network. The kernel has only created an empty structure, and Python keeps its number: that's the `fd=3` you read in the `ss` output, for *file descriptor*. On Linux, a network socket is a file like any other, numbered after standard input, standard output and standard error (0, 1 and 2).

`bind(("", 5000))` attaches the socket to port 5000. The empty string means "every address on this machine", which `ss` displays as `0.0.0.0`. Had Akossiwa written `"127.0.0.1"`, only a program on her own machine could have connected. That's a security setting in its own right: many databases exposed on the Internet got there because someone left `0.0.0.0` where `127.0.0.1` would have done.

`listen()` puts the socket in the LISTEN state. From now on, if a SYN arrives on port 5000, the kernel answers it on its own with a SYN-ACK and completes the handshake, even if the program is busy elsewhere. The connections established this way wait in a queue. The Send-Q column of `ss` gives its size, here 128, the value Python picks when you don't specify one.

`accept()` takes the first connection from the queue. If there isn't one, the program sleeps until one arrives. That's where it's waiting right now, using no processor time.

Remember one thing that surprises everyone at first: `accept()` **returns a new socket**. The listening socket stays listening, ready for the next client; it's the new one, `conn`, that's used to talk to this particular client. A server with ten clients has eleven sockets open: one in LISTEN, ten in ESTAB.

## The client, and what goes down the cable

On the client side, there's less ceremony. No `bind()`: the kernel picks a random source port among the ephemeral ports. No `listen()` either. You connect, you talk, you hang up.

@labo prog vue=reseau node=sedjro titre="Sèdjro calls the server"
akossiwa: cd reseau => the club's folder
akossiwa: python3 echo_serveur.py & => the server waits
sedjro: cat reseau/echo_client.py => the client's code
sedjro: echo "Bonjour du club" | python3 reseau/echo_client.py 192.168.0.10 => the message is typed in advance, thanks to the pipe
sedjro: ss -tn => the connection is already closed: nothing to see

The client uses `socket.create_connection()`, a shortcut that does the `socket()` then the `connect()`, and that knows how to try several addresses one after another if a name has several (IPv6 then IPv4, for example). The `timeout=5` limits the wait: without it, a client whose server no longer answers could wait a very long time.

Open the Step by step tab. You'll find, in order:

1. the TCP handshake (SYN, SYN-ACK, ACK), triggered by `create_connection()`;
2. a 15-byte segment, the message ("Bonjour du club", French for "Hello from the club"), triggered by `sendall()`, and the same segment coming back;
3. the FINs on both sides, when the `with` block ends and closes the socket.

Meanwhile, in Akossiwa's terminal, the server has written three lines: the client's address and port, the bytes received, and "le client a raccroché" (the client hung up). That last line comes from a detail of the code you need to know: when the other side has closed, `recv()` returns an **empty** string. It's the only way of knowing the conversation is over. A server that forgets this test loops forever on empty reads.

### Bytes, not text

Look at the server's line: `reçu 15 octets : b'Bonjour du club'` ("received 15 bytes"). The little `b` before the quotes says these aren't characters but **bytes** (Python's `bytes` type). The network carries nothing but bytes. Text, with its accents, emojis and alphabets, must be **encoded** before it leaves, then **decoded** on arrival. Both sides must of course use the same encoding, and in 2026 that's almost always UTF-8.

@labo prog vue=reseau node=sedjro titre="Text and bytes"
sedjro: python3 -c 'print("é".encode("utf-8"), len("é"), len("é".encode()))' => one character, two bytes
akossiwa: cd reseau => the club's folder
akossiwa: python3 echo_serveur.py & => the server waits
sedjro: python3 -c 'import socket; socket.create_connection(("192.168.0.10", 5000)).sendall("salut")' => the classic mistake: sending text instead of bytes

The "é" takes two bytes in UTF-8 (`c3 a9`). Keep it in mind when you split a message: a 1024-byte limit can fall in the middle of a character, and decoding will fail on an incomplete piece. The chat room, further on, guards against this by sticking the pieces back together before decoding.

The second command fails with `TypeError: a bytes-like object is required, not 'str'`. Python refuses to guess the encoding for you. Notice that the connection itself was established: the error comes afterwards, at the moment of sending. It's the most common beginner's mistake, and the fix is one word: `"salut".encode()`.

## Reading a network error

A network program fails often, and not because it's badly written: the server is off, the cable unplugged, the port already taken. Python reports it with an **exception**, displayed as a *traceback*. That block of text is scary the first time, yet it can be read in ten seconds if you know where to look.

@labo prog vue=reseau node=sedjro titre="Three ways to fail"
sedjro: echo test | python3 reseau/echo_client.py 192.168.0.12 => Mariam's laptop isn't running a server
sedjro: python3 -c 'import socket; socket.create_connection(("192.168.0.99", 5000), timeout=3)' => an address where nobody lives
akossiwa: python3 -c 'import socket; s = socket.socket(); s.bind(("", 80))' => a reserved port, without being an administrator

A traceback is read **from the bottom up**. The last line gives the type of error and its message; it's almost always the only one that matters. The lines above tell the path: which file, which line, which function was calling which. The lines mentioning `/usr/lib/python3.13/socket.py` come from Python's own library. The error isn't there; it was only passed up from there. Look for the last line pointing at **your** file: that's your faulty line.

Each of these three errors tells you something precise about the network.

- **ConnectionRefusedError, errno 111.** Mariam's laptop is on and reachable, but nothing is listening on port 5000. Its kernel answered the SYN with a **RST**, and you can see it in Step by step. That's good news for troubleshooting: the machine answers, the path works, only the service is missing.
- **TimeoutError.** Nobody answered. Sèdjro's machine asked for the MAC address of 192.168.0.99 by ARP, again and again, without a reply. After three seconds, the delay set by `timeout=3`, Python gave up. A firewall that silently drops packets produces exactly the same symptom, and you can't tell the difference from the client.
- **PermissionError, errno 13.** On Linux, ports below 1024 are reserved for the administrator. A web server that wants port 80 therefore starts as root, or gets a special permission (`CAP_NET_BIND_SERVICE`), or hides behind another program. The network has nothing to do with it: it's the local kernel saying no.

The number, `errno`, comes from the kernel. It's the same in C, Go or Rust, and it's what you search the Internet for when the message has been translated into another language. Here are the ones you'll meet most.

| Python error | errno | What happened on the network |
|---|---|---|
| ConnectionRefusedError | 111 | The SYN got a RST: the machine answers, the port is closed |
| TimeoutError | 110 | Nothing came back in time: machine absent, or a firewall dropping |
| OSError "No route to host" | 113 | ARP without a reply on the local network, or an ICMP "host unreachable" from a router |
| OSError "Network is unreachable" | 101 | No route at all in the routing table |
| ConnectionResetError | 104 | The other side abruptly cut an established connection (RST) |
| BrokenPipeError | 32 | Writing to a connection the other side has already closed |
| OSError "Address already in use" | 98 | Another program is already listening on that port, or the previous socket is in TIME_WAIT |
| socket.gaierror | -2, -3 | The name couldn't be resolved: it's a DNS problem, not TCP |

The `Address already in use` line deserves a pause, because it will happen to you. Start the echo server twice, and the second copy complains. That's normal: only one program can listen on a given port. But the error also appears when you stop a server and restart it straight away: the connections it just closed stay in TIME_WAIT for a while, and the kernel cautiously refuses to hand the port out again. The `SO_REUSEADDR` option, which you'll see in the chat server, lifts this precaution for connections in TIME_WAIT, and only for them. Almost every server turns it on.

@labo prog vue=reseau node=akossiwa titre="The port is already taken"
akossiwa: cd reseau => the club's folder
akossiwa: python3 echo_serveur.py & => a first copy of the server
akossiwa: python3 echo_serveur.py => a second copy, on the same port

## TCP is a stream, not a series of messages

Here's the nastiest trap in network programming, because it doesn't show in testing and only turns up in production. TCP carries a **byte stream**, not messages. If the client does two `send()` calls of 10 bytes each, the server may get a single `recv()` of 20 bytes, or three `recv()` of 7, 7 and 6. TCP guarantees order and integrity, not the boundaries.

On the club's small network, everything arrives in one block and the problem doesn't show. On a busy mobile link, with losses and retransmissions, it will. So the program must always know where a message ends. There are two classic ways to do it.

The first is a **separator**. Each message ends with an agreed character, often the newline. The receiver accumulates the bytes and splits at each `\n`. That's what HTTP/1.1 does for its headers, SMTP too, and the club's chat room:

```
lignes = (restes[s] + donnees.decode("utf-8")).split("\n")
restes[s] = lignes.pop()      # the last piece may not be finished
```

The second is a **length prefix**. Each message starts with its size, on a fixed number of bytes, and the receiver first reads the size, then exactly that many bytes. It's the choice of almost every binary protocol: TLS, HTTP/2, Kafka or gRPC messages.

```
import struct

def envoyer(s, message):
    s.sendall(struct.pack("!I", len(message)) + message)    # 4 bytes of length, then the message

def recevoir_tout(s, n):
    morceaux = b""
    while len(morceaux) < n:
        bout = s.recv(n - len(morceaux))
        if not bout:
            raise ConnectionError("connection closed in the middle of a message")
        morceaux += bout
    return morceaux

def recevoir(s):
    (taille,) = struct.unpack("!I", recevoir_tout(s, 4))
    return recevoir_tout(s, taille)
```

(`envoyer` means "send", `recevoir` "receive", `morceaux` "pieces", `taille` "size".) Notice the loop in `recevoir_tout`. A single `recv(n)` may return fewer than `n` bytes, even in the middle of a message. It's for the same reason that sending uses `sendall()` and not `send()`: `send()` may send only part and return the number of bytes actually taken, leaving you to send the rest. `sendall()` does that loop for you.

UDP doesn't have this problem, but it has others. Each `sendto()` produces one datagram, and each `recvfrom()` returns exactly one, whole. On the other hand, a datagram can get lost, arrive twice or out of order, and nobody will warn you.

## A DNS question made by hand

Let's change scale. Until now, the message was text, and the kernel did all the rest. With UDP, nothing stops you building an entire protocol yourself, byte by byte. That's exactly what Mariam's script does: a DNS question, with no DNS library, no `dig`, only `socket` and `struct`.

@labo prog vue=reseau node=mariam titre="DNS without dig"
mariam: cd reseau => the folder, on Mariam's side
mariam: cat dns_a_la_main.py => the script
mariam: python3 dns_a_la_main.py www.reseau.fr => one question, one answer
mariam: python3 dns_a_la_main.py inexistant.reseau.fr => a name that doesn't exist

The `struct` module is the tool that turns numbers into bytes according to a format, and back. The format here starts with `!`, which means "network order": most significant byte first (*big-endian*). Every Internet protocol uses it. Your processor, on the other hand, probably stores numbers the other way round. Without the `!`, the number 1 would leave as `01 00` instead of `00 01`, and the server would read 256. The other letters give the size of each field: `B` for one byte, `H` for two, `I` for four, `4s` for four raw bytes.

The DNS header is made of six 16-bit numbers: `"!HHHHHH"`. The first is a randomly drawn **identifier**. The resolver copies it into its answer, and the script checks that it gets its own back. It's not a detail: a predictable identifier would let a third party send a fake answer that would be accepted. That's why real resolvers also pick the source port at random, which the kernel does for you here.

The name doesn't travel with its dots. Each piece is preceded by its length: `www.reseau.fr` becomes `03 77 77 77 06 72 65 73 65 61 75 02 66 72 00`, that is 3 "www", 6 "reseau", 2 "fr" and a final zero. Look at the query the script displays, you'll recognise it in the bytes.

In the answer, the name isn't repeated: in its place, two bytes starting with `c0`. It's a **pointer**, a small DNS compression trick meaning "same name as at byte 12", that is, the one in the question. The script detects it with `reponse[i] & 0xC0 == 0xC0`, and skips those two bytes.

For the non-existent name, the answer does arrive, but with return code 3 and zero answers. That's **NXDOMAIN**, "this name doesn't exist". It's the same code `dig` displayed in the `status` field, except this time you read it yourself in the last four bits of the header's second field.

!! [In real life] Writing your own DNS client is an excellent exercise and a bad idea in production. Serious libraries (dnspython, for example) handle truncation and falling back to TCP, EDNS, DNSSEC, chained pointers and a hundred twisted cases. The club's script trusts the resolver and reads the answer without precautions: a malicious server could send it reading outside the array. Checking every length before reading is the first reflex of a program that receives data from the network.

### Decoding an IP header

The last script goes the other way: it starts from bytes already captured, as `tcpdump -x` displays them, and cuts them into fields. Akossiwa has copied out the first twenty bytes of a ping from Sèdjro to her machine.

@labo prog vue=reseau node=akossiwa titre="An IP header, field by field"
akossiwa: cd reseau => the club's folder
akossiwa: cat entete_ip.py => the script
akossiwa: python3 entete_ip.py => the twenty bytes, read the way the kernel reads them

The format `"!BBHHHBBH4s4s"` follows exactly the layout of the IPv4 header you saw at [level 3](#/livre/couche3): one byte mixing version and header length, one byte for type of service, two bytes for total length, and so on up to the two four-byte addresses. When a field is smaller than a byte, you pull it out with bit operations: `v_ihl >> 4` keeps the four left-hand bits (the version, 4), `v_ihl & 0x0F` the right-hand ones (the length, 5 words of 4 bytes, so 20).

The end of the script checks the **checksum**. You add up the whole header in 16-bit words, folding the carries back in, and an intact header gives `0xFFFF`. Change a single digit of the capture, and the sum goes wrong: it's this calculation a router redoes on every packet before forwarding it, and redoes again after lowering the TTL.

## Several clients at once

The echo server has an annoying flaw: it serves its clients **one at a time**. While it's talking with Sèdjro, Mariam's connection is accepted by the kernel, but it waits in the queue with nobody answering. For an echo lasting a few milliseconds, it doesn't matter. For a chat room where everyone stays connected for an hour, it's unusable.

There are three main ways to serve several clients at the same time.

| Method | The idea | Good for |
|---|---|---|
| One *thread* per client | Each connection has its own thread of execution, which can wait without blocking the others | Few clients, code that's easy to read |
| `select()` | A single program asks the kernel: "which of these sockets have something to read?", and handles only those | Many clients, little computation |
| `asyncio` | The same idea as `select()`, dressed up so you write the code as if it were sequential (`async`, `await`) | The modern choice in Python, for servers and clients alike |

The club's chat room uses the first two. The server does everything with `select()`. The client needs two things at once, reading the keyboard and listening to the room: a thread looks after the network, the main program after the keyboard.

@labo prog vue=reseau node=akossiwa titre="The club's chat room"
akossiwa: cd reseau => the club's folder
akossiwa: cat chat_serveur.py => the server, with select()
akossiwa: python3 chat_serveur.py & => the room opens on port 6000
mariam: sleep 60 | python3 reseau/chat_client.py 192.168.0.10 Mariam & => Mariam comes in and stays connected for a minute
sedjro: echo "Bonjour tout le monde" | python3 reseau/chat_client.py 192.168.0.10 Sedjro => Sèdjro comes in, says hello to everyone, and leaves
akossiwa: ss -tnp => who's still connected, and to which program

In Akossiwa's terminal, the server tells the story: two connections, two names, one departure. In Mariam's, Sèdjro's message has arrived, preceded by the name in square brackets. The final `ss -tnp` shows a single established connection, Mariam's, held by the same python3 process as the listening socket, but with another file number (`fd=4`). That's the socket returned by `accept()`.

The heart of the server fits in one line:

```
lisibles, _, _ = select.select([serveur, *noms], [], [])
```

The program gives the kernel the list of all its sockets, the listening one plus each participant's (`lisibles` means "readable", `noms` "names"), and goes to sleep. The kernel wakes it as soon as at least one has something to read: a new client on the listening socket, a message on another, or a closure. No threads, no locks, a single program that never does anything but wait or answer. The big servers (nginx, Node.js, Redis) rest on this model, with faster variants of `select()`: `epoll` on Linux, `kqueue` on BSD and macOS.

The chat room has its limits too, and finding them is a good exercise. It trusts the name each client gives, so anyone can come in under Akossiwa's name. Nothing is encrypted: a `tcpdump` on Mariam's Wi-Fi shows every message in the clear. And if a slow client stops reading, `sendall()` will end up blocking the whole room for it. A real service would add TLS, authentication and non-blocking sends.

## The simulator's Python

The Python running in this course is a reimplementation, made for the simulator. It imitates Python 3.13 closely enough for the club's scripts to produce, character for character, what they'd produce on a real machine, error messages included. But it doesn't do everything, and you need to know that before writing your own scripts.

What works: the basic types, functions, classes and exceptions, comprehensions, f-strings, `with`, the interactive interpreter (type `python3` with no argument), and the modules `socket`, `struct`, `select`, `threading`, `json`, `time`, `sys`, `os`, `random`, `math`, `ipaddress`, `hashlib` (SHA-1), `base64`, as well as `python3 -m http.server` and `python3 -m json.tool`.

What's missing: `asyncio`, generators written with `yield`, integers larger than 2⁵³, the `ssl` module, and any library you'd have to install with `pip`. Tracebacks don't show the little `^^^^` underlines that Python 3.13 adds beneath the faulty part of a line either.

If your script needs one of these, test it on a real machine. Python is installed almost everywhere, and nothing you've learnt here changes.

### A web server in one command

Python comes with a small web server, very handy for sharing a folder for an afternoon.

@labo prog vue=reseau node=akossiwa titre="A quick-fix web server"
akossiwa: cd reseau => the folder to share
akossiwa: python3 -m http.server 8000 & => the whole folder, served on port 8000
sedjro: curl -s http://192.168.0.10:8000/ => the list of files, in HTML
sedjro: curl -sI http://192.168.0.10:8000/LISEZMOI => one file's headers
sedjro: curl -s http://192.168.0.10:8000/secret.txt => a file that doesn't exist

Each request leaves a line in Akossiwa's terminal, with the client's address and the response code. Note the version announced: `HTTP/1.0`. This server is deliberately minimal; it closes the connection after each response.

!! [Watch out] `http.server` serves **the whole** current folder and its subfolders, to the whole network, with no password and no encryption. Its own documentation advises against using it in production. Use it on a network you know, stop it with Ctrl+C as soon as the transfer is done, and never start it from your home folder, which may hold your SSH keys.

## Going further

The club's scripts use only the standard library, and that's on purpose: you now know what goes on beneath the tools. In real life, you rarely write a socket by hand; you lean on libraries that have already solved the traps.

- **To speak HTTP**, you use `requests` or `httpx`. The latter can do HTTP/2 and asynchronous code. One `httpx.get(url, timeout=5)` does the DNS resolution, the TCP connection, the TLS handshake, the request and the decoding, in one line.
- **To serve many clients**, you move to `asyncio`, and to frameworks like FastAPI (which you met in [The Web](#/livre/web)) or aiohttp.
- **To encrypt**, the `ssl` module wraps a TCP socket in TLS: `ssl.create_default_context().wrap_socket(s, server_hostname=nom)`. It checks the certificate by default. Never turn that check off "for testing" in code that will go to production.
- **To drive network equipment**, network administrators use Netmiko (SSH to routers and switches), NAPALM (one interface for several brands), ncclient for NETCONF, and gNMI for continuous telemetry. These are the building blocks tools like Ansible, seen in [Automating the network](#/livre/automatiser), use behind the scenes.
- **To build packets from scratch**, Scapy lets you write any header, field by field. It's a remarkable learning and testing tool, to be kept to your own lab: sending forged packets on a network that isn't yours can disrupt it, and it's against the law.

A few rules hold whatever the language. Always set a timeout, because a network that doesn't answer won't warn you. Treat every byte received as suspect: check lengths before reading, limit the size of what you accept, never execute what arrives. Listen on `127.0.0.1` as long as you don't need anything else. And close what you open, preferably with `with`.

## Exercises

Akossiwa wants every club member to go the whole way round: a server, a client, an error understood, a packet built by hand, and a real chat room with several people.

@tp programmer

## Key points

- A program doesn't build its packets. It asks the kernel, through a few calls (`socket`, `bind`, `listen`, `accept`, `connect`, `send`, `recv`, `close`), and the kernel does the work of layers 2 to 4.
- `accept()` returns a new socket for each client; the listening socket keeps listening. A `recv()` that returns an empty string means the other side has closed.
- The network carries nothing but bytes. Text must be encoded (UTF-8) before sending and decoded on arrival, and one character can take several bytes.
- A network error is read from its last line. Connection refused: a RST, the machine answers but nothing listens. Timed out: nothing came back. Permission denied: the local kernel refuses a reserved port.
- TCP is a stream: the way sends are split isn't kept. You need a separator or a length prefix to find the messages again.
- `struct` and the `!` format produce bytes in network order, the order of every Internet protocol.
- To serve several clients: one thread per client, `select()` or `asyncio`. Big servers use the second family.
- Always a timeout, always check what you receive, listen on `127.0.0.1` by default.

## Project

@quiz
? Akossiwa's server has three clients connected. How many TCP sockets does it have open?
- Just one, shared by all the clients
- Three, one per client
+ Four: the listening socket, plus one per client
= accept() creates a new socket for each client. The listening socket stays in LISTEN to welcome the next ones.
? Sèdjro's client gets "ConnectionRefusedError: [Errno 111]" when calling Mariam's laptop. What can you conclude?
- Mariam's laptop is switched off
+ The laptop answers, but no program is listening on that port
- A router is blocking the way
= The refusal comes from a RST sent by the machine itself. A switched-off machine or a firewall that drops would rather give a timeout.
? Sèdjro sends "Bonjour" then "ça va ?" with two successive sendall() calls. What can the server receive?
- Always two recv(): "Bonjour", then "ça va ?"
+ Any split: both messages stuck together, or cut somewhere else
- Only the first message, the second being lost
= TCP guarantees the order and integrity of the bytes, not the boundaries between sends. The protocol must provide a separator or a length prefix.
? Why does the struct format start with "!" in the DNS script?
- To flag urgent data
+ To write numbers in network order, most significant byte first
- So that Python checks the checksum
= Internet protocols are big-endian. Without "!", Python would use the processor's order, often the reverse, and the server would read wrong numbers.
? The DNS script receives an answer with return code 3 and zero answers. What does that mean?
- The resolver didn't answer in time
- The query was malformed
+ The name asked for doesn't exist (NXDOMAIN)
= The return code takes up the last four bits of the flags field. 0 means "all is well", 3 "this name doesn't exist".
? Akossiwa stops her server with Ctrl+C and restarts it straight away. It refuses to start: "Address already in use". Why?
- The Ctrl+C didn't really stop the program
+ The connections it has just closed are still in TIME_WAIT, and the kernel protects the port
- Another student took the port in the meantime
= The SO_REUSEADDR option, turned on before bind(), lets you take the port back despite the connections in TIME_WAIT. Almost every server turns it on.
? Mariam wants to share a folder with python3 -m http.server. Which precaution matters most?
- Choosing a port above 8000
+ Starting it from a folder that only holds what she wants to share, and stopping it afterwards
- Adding "https://" in front of the address
= http.server serves the whole current folder to the whole network, with no password or encryption. Starting it from her home folder would expose her keys and documents.

@projet titre="Your own chat room" questions=7 tp=programmer
