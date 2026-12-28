# Speaking in layers

résumé: What a protocol is, why we split the network into layers, and how each layer slips the message into its own envelope.

Sending a photo to a friend on the other side of the world means solving a crowd of problems at once. Turning the photo into a string of 0s and 1s. Finding out where the friend is. Picking a path among thousands. Getting the 0s and 1s down a cable, then through the air, then through a fibre under the ocean. Checking nothing got lost on the way. And on arrival, handing the photo to the right application, not to the game running next to it.

Nobody knows how to write a program that does all of that in one go. So we do what people do everywhere else: we split the work up. It's the most important idea in this course, and it fits in one word: **layers**.

## What is a protocol?

Think of a phone call. Whoever picks up says "Hello?". The other person says who they are. You take turns speaking, you ask the other person to repeat when you didn't catch something, you say goodbye before hanging up. Nobody taught you these rules in writing, but everybody follows them, and they're what make the conversation work.

A **protocol** is exactly that, only much stricter: a set of rules two machines commit to following in order to understand each other. A protocol says:

- **who speaks first**, and what they must say;
- **the exact shape of the messages**: which piece of information sits where, over how many bytes;
- **what to do when something goes wrong**: a message lost, damaged, or never arriving.

Machines don't improvise. If a rule isn't followed to the byte, the message is ignored. That's why these rules are written down in black and white, in the RFCs we talked about in the previous lesson.

## Why layers?

Rather than one enormous protocol that does everything, we stack several, each responsible for **a single problem**. Each one relies on the one below and serves the one above, without worrying about the rest.

Take a letter. You write the contents without wondering whether it will travel by lorry or by plane. You put the address on the envelope without knowing which sorting offices it will go through. The sorting office chooses the route without opening the envelope. The driver drives without knowing what he's carrying. If tomorrow the post office replaces its lorries with trains, you write your letters exactly the same way.

Networks work the same way, and that's what has let the Internet survive sixty years without collapsing:

- your browser works the same over Wi-Fi, over a cable or over 5G: only the bottom layers change;
- moving from IPv4 to IPv6 means changing neither the cables nor the applications;
- when Wi-Fi 7 arrives, it replaces Wi-Fi 6 without TCP or the Web noticing.

## The OSI model: seven layers

In the 1980s, the International Organization for Standardization (ISO) described a reference split into **seven layers**: the **OSI model**. It's numbered from the bottom up. Click on each layer to see what it does.

@anim osi

In one sentence each:

| Layer | Name | The question it answers | What you'll meet there in 2026 |
|---|---|---|---|
| 7 | Application | What does the user want? | HTTP, DNS, SSH, email |
| 6 | Presentation | What form is the data in? | Text and image formats, compression |
| 5 | Session | How do we keep a conversation going over time? | Opening and resuming exchanges |
| 4 | Transport | Which application, and did everything arrive? | TCP, UDP, QUIC, ports |
| 3 | Network | How do we get from one network to another? | IPv4, IPv6, routers |
| 2 | Data link | How do I talk to my direct neighbour? | Ethernet, Wi-Fi, MAC addresses, switches |
| 1 | Physical | How do we move 0s and 1s? | Cables, fibre, radio waves |

ii [Remembering them in order] From the bottom up: **P**lease **D**o **N**ot **T**hrow **S**ausage **P**izza **A**way. Physical, Data link, Network, Transport, Session, Presentation, Application.

Layers 1 to 4 deal with **getting** messages there: they're the "network" layers, the heart of this course. Layers 5 to 7 deal with what the messages **mean**.

## The TCP/IP model, the one we actually use

The OSI model is a reference, a shared vocabulary. But the Internet wasn't built from it: TCP/IP already existed, with its own simpler split into **four layers**.

| TCP/IP model | Matches OSI layers | Examples |
|---|---|---|
| Application | 5, 6 and 7 | HTTP, DNS, SSH, TLS |
| Transport | 4 | TCP, UDP, QUIC |
| Internet | 3 | IPv4, IPv6, ICMP |
| Network access | 1 and 2 | Ethernet, Wi-Fi, fibre |

In real life, everyone mixes the two: protocols are described with the TCP/IP model, but people keep the OSI **numbers** to understand each other. A network administrator will talk about a "layer 2 switch", a "layer 1 problem" (an unplugged cable) or a "layer 7 load balancer". This course does the same: layers 1, 2, 3, 4 and 7, each with its own colour, the same everywhere.

!! Models are maps, not the territory. Some modern protocols spill out of the boxes: QUIC, for example, does both the transport work and the encryption, and travels on top of UDP. That isn't a mistake: the split is there to help you understand, not to forbid things.

## Two golden rules

Layering only works if everybody sticks to two rules.

1. **On the same machine, a layer only talks to its neighbours above and below.** The browser (layer 7) never deals with the cable: it hands its message to layer 4, which hands it to layer 3, and so on.
2. **From one machine to another, each layer only talks to the same layer opposite.** Layer 4 on your computer addresses layer 4 on the server; layer 3 talks to layer 3. To talk to each other, each writes in **its own header**, which only its twin on the other side will read.

## Encapsulation: envelopes inside envelopes

Here's how these two rules work together. When sending, the message goes **down** the layers, and each one adds its header in front of it, like an envelope slipped around the previous one:

1. the application prepares its data (a web request, for example);
2. layer 4 adds a header with the **ports**: which application it's for;
3. layer 3 adds a header with the **IP addresses**: from which machine to which machine;
4. layer 2 adds a header with the **MAC addresses**: towards which direct neighbour, plus a small checksum at the end to detect errors;
5. layer 1 turns the whole thing into a signal: electricity, light or radio waves.

On arrival, the message goes back **up**: each layer reads the header that concerns it, removes it, and passes the rest to the layer above. That's **decapsulation**.

@anim encaps

Each stage has its own name, and you'll hear them often:

| Layer | What the message is called |
|---|---|
| 7 | data |
| 4 | a **segment** (TCP) or a **datagram** (UDP) |
| 3 | a **packet** |
| 2 | a **frame** |
| 1 | **bits** |

And the devices along the way? They only open the envelopes they need. A **switch** reads the layer 2 envelope to pick the right socket, and looks no further. A **router** opens up to layer 3 to pick the next network, then puts on a new layer 2 envelope for the next neighbour. Only the two machines at the ends open everything.

## Seeing the envelopes for real

In the simulator, the **Frame** tab shows a real message, byte by byte, with each layer's colour. Run the `ping`, then click on a frame: you'll see the layer 2 envelope around the layer 3 one, around the message itself.

@labo deux vue=trame titre="The envelopes of a real message"
koffi: ping -c 1 192.168.0.2 => one question, one answer

Then switch to the **Step by step** tab and run the command again: you'll see each layer add its envelope on the first machine, then remove them one by one on the second.

## Key points

- A protocol is a set of strict rules so that two machines can understand each other.
- The work is split into layers: each one solves a single problem, and you can change one without touching the others.
- The OSI model has seven layers; the TCP/IP model, the Internet's, has four. We keep the OSI numbers when talking.
- On a machine, a layer only talks to its neighbours; from one machine to another, each layer only talks to its twin, through its header.
- When sending, each layer adds its envelope (encapsulation); on arrival, each one removes its own (decapsulation).

## Lesson project

First challenge: put everything in its layer. You'll need this in every lesson that follows, so you might as well make it a reflex.

@anim ranger

@quiz
? What is a protocol?
- A program that speeds up the Internet
+ A set of rules two machines follow to understand each other
- A special cable for joining two networks
= Who speaks first, the exact shape of the messages, what to do if something goes wrong: it's all written down.
? What does layer 2 do?
- Joins different networks together
+ Lets the devices on the same local network communicate
- Picks the right program on the machine
= Joining networks is layer 3. Picking the program is layer 4.
? Why is it so useful that the layers are independent?
- So that messages go faster
+ So you can replace one without touching the others
- To encrypt the data
= From Wi-Fi 6 to Wi-Fi 7, from IPv4 to IPv6: you change one layer and the rest stays put.
? When sending a message, in what order are the layers crossed?
+ From layer 7 down to layer 1
- From layer 1 up to layer 7
- In any order
= Down when sending, up when receiving.
? What does each layer do to the message the layer above hands it?
- It encrypts it
+ It adds its own header around it, without touching the rest
- It cuts it into one-byte pieces
= Envelopes inside envelopes: on arrival, each layer opens only its own.
? Up to which layer does a router open the envelopes?
- Up to layer 2
+ Up to layer 3
- Up to layer 7
= It reads the IP address to choose the next network. The contents are none of its business.

@projet titre="Everything in its layer" questions=5 defis=ranger:10
