# The Ethernet frame and the switch

résumé: Layer 2's envelope, field by field, and the little box that replaced the hub: a switch that works out on its own who is plugged in where.

You now know how to give every network card a name. What's left is agreeing on the shape of the message: where to write the recipient, where to write the sender, where to put the content, and how to tell whether it arrived intact. That agreement is called a **protocol**, and the one that rules the world's cables is called **Ethernet**.

At layer 2, the message itself is called a **frame**. And the device that steers frames from one cable to another is called a **switch**.

## The Ethernet frame

A frame looks like an envelope: a few fixed fields at the front, the content in the middle, a check at the end.

@bande Recipient (MAC):2 | Sender (MAC):2 | Type:2 | Data, 46 to 1500 bytes:7 | Check (FCS):2

| Field | Size | Role |
|---|---|---|
| Recipient's MAC address | 6 bytes | Who the frame is for |
| Sender's MAC address | 6 bytes | Who sent it |
| Type (EtherType) | 2 bytes | What the data contains: `0x0800` for IPv4, `0x86dd` for IPv6, `0x0806` for ARP |
| Data | 46 to 1,500 bytes | The content, supplied by layer 3 |
| Check, or FCS | 4 bytes | A number calculated over the whole frame, to detect errors |

Why the **recipient first**? Because a network card receives plenty of frames that have nothing to do with it. By reading the first six bytes, it already knows whether to keep the frame or ignore it, without wasting time reading the rest.

The **Type** field is the label on the parcel: it tells the receiving machine which layer 3 service to hand the content to. Thanks to it, one cable carries IPv4, IPv6 and ARP at once without anyone getting mixed up.

### The check at the end

Interference on the cable can flip a bit along the way. To notice, the sender does a calculation over every byte of the frame and puts the result in the last 4 bytes. That calculation is called a **CRC** (_Cyclic Redundancy Check_), and the field holding it is the **FCS** (_Frame Check Sequence_). On arrival, the card redoes the calculation: if it doesn't get the same number, the frame is damaged, and it **throws it away**, without telling anyone.

The CRC is very good at detecting: it catches every one- or two-bit error, and almost all the others. But it can't **repair**. If a piece is missing, it's up to the layers above, TCP in particular, to notice and ask for it again. Damage the frame yourself:

@anim trame

### Small frame, big frame

An Ethernet frame is at least **64 bytes** and at most **1,518 bytes**, headers and check included. If the data is too short, the card pads it with zeros to reach the minimum. If it's too long, it's up to layer 3 to cut it into pieces.

That maximum of **1,500 bytes of data** has a name you'll come across often: the **MTU** (_Maximum Transmission Unit_). It's the `mtu 1500` that `ip link` shows.

ii [Two exceptions] A frame carrying a VLAN tag (next lesson) gains 4 bytes and can reach 1,522 bytes. And in data centres or storage networks, cards are often set to accept 9,000-byte "jumbo frames", for less work per byte carried.

Before the frame, the card also sends 8 bytes of **preamble**: a regular run of 1s and 0s that lets the card at the other end sync its clock, then a byte announcing "the frame starts now". Tools like tcpdump don't show them, because the card strips them off as soon as it receives them.

Look at a real frame, byte by byte. **Koffi** sends a ping to **Ama**: in the Frame view, hover over each field.

@labo deux vue=trame titre="The frame, byte by byte"
koffi: ping -c 1 192.168.0.2 => hover over the fields to see their bytes
koffi: tcpdump -e -n -c 4 & sleep 0.1; ping -c 1 192.168.0.2 => tcpdump -e shows the MAC addresses and the type of each frame

With `tcpdump -e`, each line starts with the sender's address, then the recipient's, then the type: `ethertype ARP (0x0806)` or `ethertype IPv4 (0x0800)`.

## The switch, the signalman

The hub from the layer 1 lesson repeated everything to everyone. A **switch** reads each frame's destination address, and sends it **only out of the port where the recipient is**.

@photo switch-cables | A switch and its cables. Each one goes to a single machine; the colours mean nothing technically, they just help you find your way

To do that, it needs a table that maps each MAC address to a port. It's called the **MAC address table**, or **CAM table** (after the special memory that holds it). The remarkable thing is that nobody fills it in: the switch **learns on its own**.

### How it learns

The switch applies two very simple rules to every frame that arrives.

1. **Learn**: it looks at the **sender's** address, and notes that it's behind the port the frame came in on.
2. **Forward**: it looks up the **recipient's** address in its table.
   - If it finds it, it sends the frame out of that port only.
   - If it doesn't, it sends it out of **every other port**, like a hub. This is called **flooding**. The recipient is bound to answer sooner or later, and its answer will teach the switch where it is.
   - If it's a broadcast frame (`ff:ff:ff:ff:ff:ff`), it sends it everywhere too, by definition.

Take three machines, **Sèna**, **Codjo** and **Afi**, plugged into ports 1, 2 and 3 of a brand-new switch with an empty table.

| Step | Frame | The switch learns | It sends the frame to |
|---|---|---|---|
| 1 | Sèna → Codjo | Sèna is on port 1 | ports 2 and 3 (it doesn't know Codjo) |
| 2 | Codjo → Sèna | Codjo is on port 2 | port 1 only |
| 3 | Sèna → Codjo | nothing new | port 2 only |

So Afi received just one frame that wasn't for her, the very first, and threw it away. After that, nothing.

!! [Flooding isn't broadcasting] At step 1 the frame goes out of every port, but its recipient is still Codjo's address. Afi receives it, sees it isn't for her, and ignores it. A broadcast frame, on the other hand, is addressed to `ff:ff:ff:ff:ff:ff`, and every card keeps it.

Your turn: run a ping, then look at the table of the switch, **Ganhi**. Clear it, and start again.

@labo switch vue=reseau titre="A switch that learns"
sw: show mac address-table => at the start, the table is empty
pc1: ping -c 1 192.168.0.2 => watch the frames on the map: the first one goes everywhere
sw: show mac address-table => the switch has learnt where Sèna and Codjo are
pc1: ping -c 1 192.168.0.2 => this time, Afi receives nothing
sw: clear mac address-table => we make it forget everything

### A memory that fades

A machine can be unplugged, moved to another port, or switched off for good. The switch can't keep its entries forever. So every line in the table has a **lifetime**, usually **5 minutes**: if the switch sees no frame from that address in that time, it forgets it. If the machine shows up again, it will learn it again in passing, just like on day one.

And if an address suddenly appears on another port, the switch simply updates its table: that's what happens when you unplug your laptop in an office and plug it back in in the meeting room.

### What the switch changed

The switch didn't just improve on the hub; it changed the nature of the network.

- **No more collisions.** Each machine has its own cable, all the way to the switch. It can talk and listen at the same time: that's **full duplex**. The CSMA/CD from the layer 1 lesson is no longer of any use.
- **Throughput is no longer shared.** On a 100 Mbit/s hub, every machine shared those 100 Mbit/s. On a 24-port gigabit switch, each port has its own gigabit, in each direction, at the same time as the others.
- **More privacy.** A machine no longer receives other people's traffic. It isn't real security (you'll see attacks that fool the switch), but it's already a lot better.

The switch does all this very fast. Most often it receives the whole frame, checks it, then sends it on (_store and forward_). Some very fast switches even start sending it on as soon as they've read the recipient's address (_cut-through_), a few hundred nanoseconds after it arrives.

ii [The bridge, the switch's cousin] You'll come across the word **bridge**. Historically it was a two-port switch joining two network segments. Today the word mostly means the software switch living inside a computer: it's what connects containers and virtual machines to one another. You'll meet it again in level 6.

### Two families of switches

- The **unmanaged switch**, the one at home: a box with ports and no settings. It learns and forwards, nothing more. The ones sold in 2026 often have 2.5 Gbit/s ports, and sometimes PoE to power a camera or a Wi-Fi access point.
- The **managed switch**, the one in companies: you connect to it (on the command line or through a web page) to configure each port, create VLANs, limit the number of addresses per port, monitor traffic. The one in the simulator is one of these, and you'll be administering it from the next lesson on.

@photo armoire-rangee | In a company rack, switches alternate with patch panels: the office cables land on the panel, and short leads connect them to the switch

xx [Filling the table until it overflows] An address table has a limited size, a few thousand or tens of thousands of lines. An attacker plugged into a port can send thousands of frames with made-up sender addresses: the table fills up, the switch has no room left for the real machines, and starts flooding all their frames, like a hub. Managed switches have a defence: limiting the number of addresses learnt on each port (_port security_).

### And on a real machine?

A Linux computer can act as a switch itself: that's the software bridge we mentioned. There, `bridge fdb show` displays the table of learnt addresses, and `ip -s link` the frame counters for each card. On a managed switch from a shop, the command looks like the simulator's: `show mac address-table` on Cisco and many others.

## Key points

- An Ethernet frame contains the recipient's address, the sender's address, the type of content, the data, and a check (CRC) that detects errors without correcting them.
- The data is at most 1,500 bytes: that's the MTU.
- The switch learns the sender's address of every frame, and sends a frame only to the recipient's port. If it doesn't know it, it floods.
- Entries in its table are erased after a few minutes of silence.
- With a switch, each port has its own throughput, in full duplex, with no collisions.

## Lesson project

Watch the switch fill its table frame by frame, then compare it with the hub: that's the "From hub to switch" exercise.

@tp hub-switch

@quiz
? Why is the recipient's address placed first in the frame?
+ So every card knows straight away whether to read the rest
- Because it's the longest field
- So the cable knows where to go
= If the address isn't its own, the card ignores the frame without wasting time.
? A card receives a frame whose check (CRC) is wrong. What does it do?
- It repairs it
- It asks the sender to try again
+ It throws it away without a word
= The CRC detects but doesn't correct. TCP, at layer 4, will notice that something is missing.
? A brand-new switch receives a frame from Sèna for Codjo, whom it doesn't know yet. What does it do?
- It throws it away
+ It notes Sèna's port, and sends the frame out of every other port
- It asks Codjo where he is
= It learns the sender and floods, for want of anything better. Codjo's reply will teach it his port.
? What does the Type field contain in a frame carrying an IPv6 packet?
- 0x0800
+ 0x86dd
- 0x0806
= 0x0800 announces IPv4, 0x0806 ARP, 0x86dd IPv6.
? Why are there no more collisions on a switched network?
- Because switches are faster than hubs
+ Because each machine has its own cable to the switch and talks in full duplex
- Because frames are smaller
= Nobody shares the medium any more: each link is private, in both directions.

@projet titre="The switch that learns" questions=4 tp=hub-switch
