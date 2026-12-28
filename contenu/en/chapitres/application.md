# Clients, servers and sockets

résumé: Who asks, who answers: the client, the server, the network socket that connects them, and the commands for seeing what's listening on a machine.

At the local eatery, the roles are clear. The waitress waits in the dining room. She doesn't know who's going to come in, or when, or what they'll order. She's simply **available**. You come in, sit down, order rice with groundnut sauce. She goes to the kitchen and brings you back the plate. You take the initiative, she answers.

On a network, almost every conversation follows this pattern. One program waits, another comes and asks it for something. The first is called the **server**, the second the **client**. This lesson is short, but it sets out the vocabulary for the rest of the level: listening, connecting, and the little network plug, the **socket**, that joins the two.

## Two roles, not two kinds of machine

The word "server" means two things, and that's a source of confusion:

- a **program** that waits for requests and answers them: Apache for web pages, sshd for remote access, a game server;
- by extension, the **machine** that runs that kind of program, often kept in a rack at a hosting company.

What matters is the first meaning. A machine isn't a server because it's big or has no screen. It's a server because a program on it is **listening**. Your laptop becomes a server as soon as you start sharing files on it. Your Wi-Fi printer is a server: it waits for people to send it documents. So is your smart TV, when your phone sends it a video.

The **client** is the program that takes the initiative. Your browser is a web client. Your bank's app is a client talking to one of the bank's servers. The game installed on your phone is a client of the game server.

The same machine often plays both roles at once. A web server that fetches data from a database is a server for you, and a client for the database.

!! [The right reflex] When something doesn't work, first ask yourself: **who's the client, and who's the server?** Then: is the server really listening? Does the client know where to find it? Half of all faults are solved with those two questions.

## The server listens

For a client to reach it, a server has to do three things, always in the same order:

1. Open a **socket**, that is, a network plug supplied by the operating system.
2. **Bind** it to an IP address and a **port** number. The port is the counter number: on the same machine, Apache waits at counter 80, sshd at counter 22. You'll see ports in detail in the next lesson.
3. Start **listening**: "I'm ready, put the clients in a queue".

On Linux, the command for seeing what's listening is **`ss`**, for *socket statistics*. Remember the combination `ss -tlnp`, which administrators type without thinking:

| Option | Meaning |
| `-t` | TCP sockets |
| `-l` | only the ones that are listening |
| `-n` | numbers, not names: 22 rather than "ssh" |
| `-p` | the program holding each socket (you need to be root to see other people's) |

Ouidah is a small Debian server. Sèna is a client PC, plugged into the same switch. Go and see what's listening on Ouidah, then come and knock on its door from Sèna.

@labo serveur vue=reseau node=serveur titre="What's listening on Ouidah?"
serveur: ss -tlnp => five programs listening, one of them only for itself
client: curl -sI http://192.168.0.80/ => Sèna asks Apache for a page (port 80)
client: ss -tan => on the client side: the connection has just closed
client: nc -zv 192.168.0.80 22 => knocking on port 22: sshd answers
client: nc -zv 192.168.0.80 3306 => knocking on port 3306: refused, even though MariaDB is running

### 0.0.0.0, 127.0.0.1: who the server opens its door to

Look at the *Local Address* column of `ss -tlnp`. It doesn't just give the port. It also says **which address** the program is listening on, and that changes everything:

| Listening address | Who can connect |
| `0.0.0.0` | Everyone, through any of the machine's network cards. In IPv6 you see `[::]`. |
| `127.0.0.1` | Only the machine itself. In IPv6, `[::1]`. |
| `192.168.0.80` | Only clients arriving at that specific address. |

Ouidah's MariaDB database listens on `127.0.0.1:3306`. It's running, but Sèna gets a refusal. That's deliberate: the database only serves Apache, on the same machine. Nobody else has any reason to talk to it, so its door isn't even opened. That's a server's first security rule: **only listen where it's needed**.

xx ["Connection refused" even though the service is running] It's almost always this case: the service is listening on 127.0.0.1, and you're trying to reach it from another machine. `ss -tlnp` shows it at a glance. To open it to the network, change the listening address in its configuration (for MariaDB, the `bind-address` line in the file `/etc/mysql/mariadb.conf.d/50-server.cnf`), then restart it. And only if you really need to.

ee ["The port is closed, so the service is stopped"] Not necessarily. "Refused" (*Connection refused*) means the machine answered, but nobody is listening on that address and port. "Nothing at all" followed by a timeout (*timed out*) means no answer came back: the machine is off, the route is wrong, or a firewall is dropping the packets. They're two different faults, and you don't look for them in the same place.

## The client connects

On the client side there's no binding and no listening. The client opens a socket and asks the system: "connect me to 192.168.0.80, port 80". The system picks a free **source port** by itself, at random from a large range, for example 52489. It's an **ephemeral port**: it only lives as long as the conversation.

So a conversation is identified by four numbers: the client's address and port, the server's address and port. That combination is unique. It's thanks to it that Apache can talk to a thousand clients at once on the same port 80 without ever mixing up the replies.

| | Client (Sèna) | Server (Ouidah) |
| Address | 192.168.0.10 | 192.168.0.80 |
| Port | 52489, drawn at random | 80, known to everyone |
| Who starts | It does | Never: it waits |

In `ss -tan`, a connection goes through several **states**. You'll see them in detail with TCP, but three come up all the time:

- **LISTEN**: a server is waiting for clients;
- **ESTAB** (*established*): a conversation is under way;
- **TIME-WAIT**: a conversation has just ended. The system keeps a trace of it for a while, in case a late packet still turns up.

cc [Your turn] In the lab, run `curl -sI http://192.168.0.80/` again from Sèna, then `ss -tan` twice in a row. Does the source port change from one connection to the next? Yes: for each new connection the system draws a new one. That stops an old packet from the previous conversation being taken for a piece of the new one.

## Build your own server

You don't need Apache to understand. The **`nc`** (*netcat*) tool, nicknamed "the Swiss army knife of networking", can play both roles. With `-l` it becomes a server: it listens on the port of your choice and displays everything it receives. Without `-l` it becomes a client: it connects and sends whatever you type.

@labo serveur vue=echelle node=serveur titre="A server in one line"
serveur: nc -lv -p 5000 & => Ouidah listens on port 5000 (in the background, with &)
serveur: ss -tln => port 5000 has appeared in the list
client: echo "Bonjour Ouidah, ici Sèna" | nc 192.168.0.80 5000 => Sèna connects and sends a sentence
client: nc -zv 192.168.0.80 5001 => on a port where nobody is listening: refused

In the "Timeline" view, watch what goes by: three packets to set up the connection, the sentence, then a few packets to close it. In two commands you've just done what every server in the world does. They listen, they accept, they read, they answer.

ii [On Windows] The traditional command is `netstat -ano`. It shows the same columns, with the process number (PID) last. `tasklist /fi "pid eq 1076"` then gives you the program's name. In PowerShell, `Get-NetTCPConnection -State Listen` does both at once, and `Test-NetConnection 192.168.0.80 -Port 22` replaces `nc -zv`.

@labo maison vue=reseau node=win titre="What's listening on a Windows PC?"
win: netstat -ano => eight ports listening, on a freshly installed Windows
win: tasklist /fi "pid eq 812" => who is process 812?
win: powershell Get-NetTCPConnection -State Listen => the same list, in PowerShell

You may be surprised: a brand-new desktop PC is already listening on eight ports. Port 135 and ports 49664 and up are for Windows' internal services. Port 445 is file sharing. That's why the Windows firewall blocks these ports from the Internet by default, and why the most famous computer worms, like WannaCry in 2017, came in that way.

## The socket, from the programmer's side

Everything you've just seen corresponds to a few functions, the same in almost every language since the 1980s. They're called the **socket API**.

| Server side | Client side | What it does |
| `socket()` | `socket()` | Open a network plug |
| `bind()` | | Bind it to an address and a port |
| `listen()` | | Start listening (LISTEN state) |
| `accept()` | `connect()` | Wait for a client / call the server |
| `recv()`, `send()` | `recv()`, `send()` | Read and write, in both directions |
| `close()` | `close()` | Hang up |

Here's a complete server, in Python. It does exactly what `nc -l` did:

```
import socket
s = socket.socket()                 # a TCP socket
s.bind(("0.0.0.0", 5000))           # all addresses, port 5000
s.listen()                          # LISTEN
client, address = s.accept()        # wait for Sèna
print(address, client.recv(1024))   # show what she sends
client.close()
```

You don't need to program to follow this course. But remember there's no magic: a browser, a messaging app, a game server, all of them make these calls, and `ss` shows you the result. You'll come back to this in [Programming the network](#/livre/programmer), where you'll write your own tools.

## Beyond client-server

The client-server pattern dominates the Internet, but it has a few variants worth knowing.

**The server is rarely a single machine.** When you open a big video platform, "the server" is actually thousands of machines. A **load balancer** receives your connection and hands it to one of them. A **CDN** (*Content Delivery Network*) keeps copies of videos and images in data centres close to you, sometimes in Lagos, Accra or Abidjan, so they don't have to cross the ocean. From your browser's point of view nothing changes: it talks to an address, and someone is listening there.

**Apps talk to APIs.** The weather app on your phone doesn't download web pages. It sends small requests to an **API**, an entrance designed for programs, and receives raw data, often in JSON format. It's still client-server, usually over HTTPS.

**Peer-to-peer** (P2P) mixes up the roles. Each participant is both client and server. BitTorrent works like this: you download pieces of files from others and send pieces out at the same time. Video calls also try to go directly from one phone to the other, using a technique called **WebRTC**, to be faster. A server is then only used to introduce them to each other at the start.

ii [When the server needs to call] Sometimes a server needs to alert you: a new message, a notification. But your phone isn't listening on any port reachable from the Internet, for reasons you'll see with NAT. The solution: your phone opens a connection to the server and **keeps it open**. The server uses it to push its messages whenever it wants. The original roles don't change: it's still the client that called.

## Telnet and SSH: two clients, two ways of talking

To finish, here's a client-server you'll use for your whole life as an administrator: remote access. You'll connect to a machine in two ways. First with **telnet**, a protocol from 1969 that sends everything in clear text. Then with **SSH**, its replacement, which encrypts everything. A third computer, on the same network, listens to what goes by.

@tp ssh

The telnet server and the SSH server do the same job: they give you a remote terminal. But a telnet client hands your password to the whole network, whereas the SSH client and server first agree on a secret key. On a network, **anything that isn't encrypted can be read** by those on the path. You'll meet this idea again with HTTPS, with encrypted DNS and with VPNs.

## Key points

- The **server** waits, the **client** takes the initiative. These are roles of programs: one machine can play both.
- A server opens a **socket**, binds it to an address and a port (`bind`), then starts **listening** (`listen`).
- `ss -tlnp` (Linux) or `netstat -ano` (Windows) show what's listening, on which address, on which port, and which program.
- **0.0.0.0**: open to all. **127.0.0.1**: only to the machine itself. Only listen where it's needed.
- The client starts from an **ephemeral port** drawn at random. A conversation is identified by four numbers: two addresses, two ports.
- **Refused** means "nobody's listening here". **Timed out** means "no answer": machine missing, wrong route or firewall.
- `nc -l` makes a server in one line, `nc` a client, `nc -zv` a port test.

## Check yourself

@quiz
? What makes a machine a server?
+ A program on it waits for requests: it's listening
- It's more powerful than a desktop computer
- It has no screen or keyboard
= Any machine becomes a server as soon as a service is listening on it. Your Wi-Fi printer is one.
? `ss -tlnp` shows `127.0.0.1:3306`. Who can connect to this service?
- The whole Internet
- The machines on the local network
+ Only the machine itself
= 127.0.0.1 is the machine's address for itself. Others get "Connection refused".
? Sèna connects twice in a row to Ouidah's port 80. What changes between the two connections?
- The server's port
+ Sèna's source port, drawn at random
- Sèna's IP address
= The server always listens on 80. The client takes a new ephemeral port for each connection.
? `nc -zv 10.0.0.5 22` answers "Connection refused". What can you conclude?
+ Machine 10.0.0.5 answered, but nothing is listening on port 22 at that address
- The machine is switched off
- A firewall is dropping your packets
= To refuse, you need a machine that's on and answering. A switched-off machine or a dropping firewall gives a timeout.
? In a video call between two phones, what is the server mainly for?
- Carrying all the video
+ Introducing the two phones to each other, after which the video goes directly if possible
- Nothing, it's all peer-to-peer from the start
= That's the principle of WebRTC. When a direct path is impossible, an intermediate server relays the video.

@projet titre="Client and server" questions=4 tp=ssh
