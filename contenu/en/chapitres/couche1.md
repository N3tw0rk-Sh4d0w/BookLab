# Cables, fibre and radio waves

résumé: How a 0 and a 1 travel down a copper wire, through a strand of glass or through the air, which cable to choose in 2026, and why speed isn't everything.

Welcome to the very bottom of the stack: layer 1. Down here nobody talks about addresses, websites or passwords. We talk about **current**, **light** and **waves**. Layer 1 has a single job: getting bits from one end of a medium to the other. It has no idea what they mean, and it doesn't try to find out.

Think of a courier who never reads the parcels. And yet, if the courier breaks down, everything stops: the finest application in the world can't push anything through an unplugged cable.

## What does a bit look like?

A computer only knows 0s and 1s. To send them, it has to turn them into something physical that can travel:

- in a **copper wire**, an electrical voltage: for example, a high voltage for 1 and a low voltage for 0;
- in an **optical fibre**, light: a flash for 1, darkness for 0 (simplifying a lot);
- through **the air**, a radio wave whose pitch, timing or strength is altered.

The receiver has to read the signal at the right moment. Both ends agree on a rhythm, a **clock**: "I look at the wire every billionth of a second". Read too early or too late and you read the wrong bit.

The real enemy is **noise**: a motor, a fluorescent tube, a nearby power cable, another Wi-Fi network. Anything that adds small disturbances to the signal. As long as the signal stays on the right side of the reading threshold, all is well; if it crosses it, a 0 becomes a 1. Try it.

@anim signal

With two levels, you send one bit per clock tick. With four levels, you send two. Fast networks push this trick hard: gigabit over copper juggles five levels, 10 gigabit sixteen. The price is the one the animation shows: the closer together the levels, the less noise it takes to get it wrong, and the better the cable has to be. So network cards add **error-correcting codes**: a few extra bits, computed from the others, that let the receiver repair a small error on arrival.

## Throughput and latency: two different speeds

"My connection is fast." Fast how? In networking, speed has two faces, and people mix them up all the time.

- **Throughput** (or bandwidth) is how much data passes each second: 100 Mbit/s, 1 Gbit/s. It's the **width** of the road, the number of lanes.
- **Latency** is how long a bit takes to get from one end to the other. It's the **length** of the road. It's measured in milliseconds (ms).

A ten-lane motorway between two distant cities has enormous throughput, but the trip will always take hours. To download a big file, throughput is what counts. For an online game, a video call or a web page made of a hundred little pieces, latency is what counts.

Latency has a limit nobody will ever beat: the speed of light. In a fibre, light covers about **200,000 km per second**, so 1 ms per 200 km. Cotonou and Paris are nearly 4,800 km apart as the crow flies, and cables take detours: a round trip between the two will never drop below fifty or so milliseconds, however good your subscription.

| The link | Typical latency (round trip) |
|---|---|
| Cable inside the house | under 1 ms |
| Wi-Fi in the same room | 2 to 10 ms |
| Fibre, to a server in the same country | 5 to 20 ms |
| 4G | 30 to 60 ms |
| 5G | 10 to 30 ms |
| Low-orbit satellites (Starlink and its rivals) | 25 to 60 ms |
| Geostationary satellite, 36,000 km up | 600 ms and more |

!! [Bits and bytes] Network speeds are counted in **bits** per second (Mbit/s, small b). Files are measured in **bytes** (MB, capital B). A byte is 8 bits. So a 1 Gbit/s fibre downloads 125 MB per second at best, and more like 110 once the message headers are counted.

The `ping` command, which you already know, measures exactly that: latency. And `ethtool` asks the network card what speed it agreed on with the device at the other end.

@labo maison vue=reseau node=moi titre="Link speed and latency"
moi: ethtool eth0 => the speed the card and the box agreed on
moi: ping -c 3 192.168.0.254 => latency to the box: one hop, next to nothing
moi: ping -c 3 www.reseau.fr => latency to a server on the Internet: much more

## Copper: twisted pair

The cable you plug into the back of the box or a computer is called a **twisted-pair cable**. People often call it an "Ethernet cable", after the family of standards that uses it. Open one up: eight thin wires, twisted together in twos.

@photo paires-torsadees | An Ethernet cable with its sheath removed: four pairs, each with a coloured wire and a white wire striped in the same colour

### Why twist?

Each pair carries the same signal twice: once the right way up, once upside down. The receiver doesn't look at each wire, but at the **difference** between the two. If interference hits the cable, it hits both wires the same way, since they're wound around each other; in the difference, it vanishes. Push the interference, then pull the wires apart and see what happens.

@anim paire

At 100 Mbit/s, two pairs are enough: one to talk, one to listen. From gigabit upwards, **all four pairs** are used at once, in both directions at the same time. In practice, this means a cable with one damaged wire doesn't necessarily fail: it drops back to 100 Mbit/s. If `ethtool` shows `Speed: 100Mb/s` on gigabit equipment, change the cable first.

The maximum length of a copper Ethernet cable is **100 metres**. Beyond that, the signal is too weak to be read.

@photo cable-dans-l-iss | Even aboard the International Space Station, Ethernet cables are run by hand

### Choosing a cable in 2026

Printed in small letters on the sheath, you'll find the cable's **category**. That's what tells you how far it can go.

| Category | Speed over 100 m | Good for |
|---|---|---|
| Cat 5e | 1 Gbit/s (often 2.5 Gbit/s) | The minimum today, enough for most homes |
| Cat 6 | 1 Gbit/s, 10 Gbit/s up to about 55 m | An ordinary new installation |
| Cat 6A | 10 Gbit/s | The right choice for wiring a new home or office |
| Cat 7 | 10 Gbit/s | Of little use: a European standard with its own connectors and no real advantage over 6A |
| Cat 8 | 25 or 40 Gbit/s, over 30 m only | Data centres, between two neighbouring racks |

Standard names follow a pattern: **speed**, **BASE**, then the **medium**. `1000BASE-T` is 1000 Mbit/s over twisted pair (T for _twisted pair_). `10GBASE-T` is 10 Gbit/s. In between, `2.5GBASE-T` and `5GBASE-T` let you go faster over cables already in the walls: that's why recent fibre boxes have 2.5 or 10 Gbit/s ports.

### The RJ45 plug

At the end of the cable sits a transparent plastic plug with eight contacts: the **RJ45**. It has a little latch that clicks when you plug it in, and snaps off when you pull the cable instead of pressing it.

@photo prise-rj45 | An RJ45 plug on the end of its cable: the eight gold contacts at the front, the plastic latch on top

Cables are often sold ready-made, but installers cut them to length and fit the plugs themselves. It's a workshop skill you can pick up in an afternoon:

1. strip two or three centimetres of sheath, without nicking the wires;
2. untwist the pairs, then line up the eight wires in a precise order. The most common, called **T568B**, is: white-orange, orange, white-green, blue, white-blue, green, white-brown, brown;
3. cut the wires straight across, and push them right to the end of the plug;
4. **crimp**: a tool squeezes the plug, and each gold contact pierces the insulation of its wire;
5. test, with a little box that lights up the eight wires one by one, at each end.

@photo fils-dans-l-ordre | The eight wires untwisted and lined up in order, ready to go into the plug

@photo pince-a-sertir | The crimping tool squeezes the plug onto the wires

@photo testeur-de-cable | The tester: the lights come on in the same order at both ends if all eight wires are properly connected

The order you choose doesn't matter, as long as it's the same at both ends. A swapped wire can't be seen with the naked eye, and it's exactly the kind of fault that drops a gigabit link to 100 Mbit/s.

xx [The "RJ45 cable"] You hear people talk about an "RJ45 cable" everywhere. Strictly speaking it's wrong: RJ45 is the name of the plug, not the cable. The cable is twisted pair, and its category matters far more than the plug. A Cat 5e cable and a Cat 6A cable have exactly the same plug.

### The cable that brings power too

A camera on the ceiling, a Wi-Fi access point in a corridor, a desk phone: running a network cable AND a power cable to each of them is twice the work. **PoE** (_Power over Ethernet_) sends power down the same wires as the data.

| Standard | Power available | Examples |
|---|---|---|
| PoE (802.3af) | 15 W | phone, small camera |
| PoE+ (802.3at) | 30 W | Wi-Fi access point, motorised camera |
| PoE++ (802.3bt) | 60 to 90 W | Wi-Fi 7 access point, screen, lighting, small computer |

The switch supplying the power first checks, with a small measurement, that the device on the other end actually wants it. Plugging an ordinary computer into a PoE port does it no harm.

### Straight or crossover?

In a cable, one wire is for sending and another for receiving. So one side's transmit has to land on the other side's receive. In the old days you had to choose between two wirings: **straight-through** to connect a computer to a switch, **crossover** to connect two computers directly. Try the combinations.

@anim cables

ee [Today] Every gigabit network card can detect the problem and swap its pairs on its own: that's **auto-MDIX**. You can connect anything to anything with a straight cable, the kind you'll find in any shop.

### A bit of history: coaxial cable

Before twisted pair, the first Ethernet networks, in the 1980s, used **coaxial cable**, like a TV aerial lead: a wire in the centre, surrounded by a metal braid that shields it. Every machine plugged into the same cable, which ran from one office to the next. You needed terminators at each end, and if the cable was cut anywhere, nobody could talk any more. You'll soon see why.

@photo cable-coaxial | Coaxial cables stripped in steps: the copper core in the centre, the white insulation, the metal shield, then the sheath. These thick ones connect antennas today

## Optical fibre

An optical fibre is a thread of glass thinner than a hair. Light goes in at one end and bounces off the walls without ever escaping, like a slide with perfectly mirrored sides. It carries light, not current: electrical interference can't reach it, it barely weakens, and a single strand can carry hundreds of gigabits.

@photo fibres-fines | Twelve optical fibres, each with its coloured coating, next to a paper clip. The glass itself is only 125 micrometres thick

There are two main families:

- **multimode fibre**, with a wider core (50 micrometres): light can take several paths through it, some longer than others. Cheaper, it's used over a few hundred metres, in a building or a server room;
- **single-mode fibre**, with a tiny core (9 micrometres): only one path is possible. This is the fibre that links cities and continents, and the one that reaches your home.

Why does the number of paths matter? Send a flash, and make the fibre longer.

@anim fibre

"Mode" means path, not colour: in both cases the light used is infrared, invisible, and a single colour.

@photo fibre-sortie-modes | Light leaving a single-mode fibre (left) forms a smooth, even spot. Leaving a multimode fibre (right), the paths mix into a grainy spot

In practice a fibre never travels bare: it's protected by a sheath and finished with connectors you plug in like an RJ45.

@photo fibre-jarretiere | A fibre patch cord, the fibre lead you plug between two pieces of equipment. The yellow sheath means single-mode; the black caps keep dust off the connectors

@photo fibre-connecteur-sc | Two SC connectors and the adapter that lines them up. Green means an angled polish (APC), the kind used on fibre into homes


xx [Never look into a fibre] The light is invisible, but it's there, and a fibre laser can damage the retina. If a fibre end is unplugged, you don't look at it to "see if there's light": you use a measuring device, or a phone camera, which can see infrared.

### Fibre to the home

When people say they "have fibre", they mean **FTTH** (_Fibre To The Home_): single-mode fibre runs all the way into the home. Most often it's **shared**: in the street, a small passive box with no power splits the light of one fibre into 32 or 64, one per subscriber. This setup is called a **PON** (_Passive Optical Network_). The most common standards:

| Standard | Shared speed, down / up | Where |
|---|---|---|
| GPON | 2.5 / 1.25 Gbit/s | Most fibre subscriptions |
| XGS-PON | 10 / 10 Gbit/s | Recent multi-gigabit offers |
| 50G-PON | 50 Gbit/s | The first networks, from 2026 |

The fibre's route is made of very real hardware. You dig, or follow the ducts and poles that already exist; in the street, sealed boxes hold the splices between fibres; at the end, a small optical socket on the wall of the home.

@photo fibre-travaux | Laying fibre: a narrow trench in the road, and the coiled duct about to be laid in it

@photo fibre-boitier-rue | A splice enclosure fixed to the wall of a tunnel. Inside, each fibre of one cable is fused to a fibre of the other

@photo fibre-prise-murale | The optical socket in the home: this is where you plug in the fibre that goes to the box

At home, the fibre ends in a box that turns light into an electrical signal: the **ONT** (_Optical Network Terminal_), sometimes built into the box. And at the scale of the planet, more than 500 undersea cables, adding up to over a million kilometres of fibre, carry almost all the traffic between continents. They come ashore on coasts all over the world.

ee [Copper is going away] In many countries, the old copper telephone network that carried ADSL is being taken down. Fibre is replacing it for homes, and 4G, 5G or satellite where fibre doesn't reach yet.

## Radio waves, seen from layer 1

Wi-Fi, 4G, 5G, Bluetooth, satellites: they all carry bits through the air, as radio waves. For layer 1, air has two quirks:

- **it's shared**. Everyone transmitting on the same frequency in the same place gets in each other's way. So there have to be rules for taking turns;
- **it's temperamental**. The signal fades with distance, walls block it, water absorbs it (human bodies included), reflections scramble it.

The next lesson is entirely about Wi-Fi, and level 6 covers mobile networks.

## Connecting several machines

Two machines, one cable: easy. But to connect ten, a hundred, a thousand? You have to choose a **topology**, meaning the shape of the network.

- **The bus**: a single long cable, with every machine plugged into it. That's the coaxial cable from earlier.
- **The ring**: each machine is connected to the next, and the last to the first. Messages go round.
- **The star**: each machine has its own cable, running to a central box.

Choose a topology, send a message, then cut a cable.

@anim topologies

The verdict is clear: in a bus or a ring, a single cut cable can isolate everyone. In a star, only the machine concerned is affected. Every installation today, from the home to the data centre, is a star, or a star of stars.

### The hub, the ancestor

At the centre of the star you need a box. The very first one was called a **hub**. A hub reads nothing: it receives a signal on one port and **repeats it on all the others**. If Sèna talks to Codjo, Afi receives everything too, and has to throw away whatever isn't meant for her.

@photo hub-ethernet | A five-port hub, the kind still sold in the early 2000s. The COL light, next to the port numbers, comes on at every collision

@labo hub vue=reseau titre="The hub repeats everything to everyone"
pc1: ping -c 1 192.168.0.2 => Sèna talks to Codjo… and Afi receives everything too
pc3: ip -s link => Afi really did receive frames that weren't meant for her

A hub is a bit dim, but it works. Even so, it has vanished from the shops, replaced by the **switch**, which can read addresses and sends each message only to the right recipient. From the outside, the two look exactly alike. You'll compare them for real in the end-of-level workshop.

@photo switch-24-ports | A twenty-four-port switch, made to be bolted into a rack. From the outside, nothing tells it apart from a hub

### One cable for everyone: CSMA/CD

On a bus, or behind a hub, everyone shares the same medium. If two machines talk at once, their signals mix: that's a **collision**, and both messages are lost. Early Ethernet had a rule for dealing with it, **CSMA/CD**:

1. listen before talking, and wait until the cable is free;
2. talk while still listening;
3. if there's a collision, stop, then wait a random time before trying again. The more collisions, the longer the range the wait is drawn from.

Randomness is the key: if everyone started again at the same instant, they'd collide again, forever.

@anim csma

ee [Today] With a switch, each machine has a cable all to itself, and talks and listens at the same time (that's **full duplex**). There are no more collisions, and CSMA/CD is no longer used on wired networks. Wi-Fi still shares the air, though: it uses a variant, CSMA/CA, which you'll meet in the next lesson.

## Key points

- Layer 1 carries bits, as current, light or radio waves. It knows nothing of what they mean.
- Throughput is the width of the road, latency its length. The speed of light sets a minimum latency.
- Twisted pair cancels interference; gigabit and above use all four pairs; 100 metres maximum.
- For new wiring, Cat 6A gives you 10 Gbit/s. RJ45 is the name of the plug, not the cable. PoE brings power through the same cable.
- Fibre carries light: no interference, huge distances. Fibre to the home is often shared (PON).
- The star network won. A hub repeats everything to everyone; the switch replaced it.

## Lesson project

A layer 1 fault is the dumbest kind, and by far the most common: a cable unplugged, damaged, or a plug not pushed all the way in. The cable in this little network has been unplugged; investigate, starting from the bottom.

@tp cable

@quiz
? Your computer, plugged into a gigabit box, now only shows 100 Mbit/s in `ethtool`. What do you check first?
+ The cable: one of its four pairs is probably damaged
- The computer's IP address
- The Wi-Fi password
= At 100 Mbit/s two pairs are enough; gigabit needs all four. A damaged wire makes the speed drop.
? Your fibre connection runs at 1 Gbit/s. At best, how long does it take to download a 1,000 MB file?
- 1 second
+ About 8 seconds
- About 1 minute
= 1,000 MB is 8,000 Mbit. At 1,000 Mbit/s that takes 8 seconds, a little more in practice.
? Why can an online game "lag" on a 2 Gbit/s connection?
- The throughput is too high for the game
+ The game suffers from high latency, which throughput doesn't fix
- Games don't use fibre
= Throughput is the width of the road; a game exchanges small messages and mostly needs them to arrive fast. Latency is what counts.
? Why twist the wires together in pairs?
- To make the cable more flexible
- To make the signal go faster
+ So both wires pick up the same interference, which then cancels out
= The receiver only reads the difference between the two wires: shared interference disappears.
? Three machines are connected by a hub. Sèna talks to Codjo. Who receives the signal?
- Only Codjo
+ Codjo and Afi
- Nobody, you need a switch
= A hub doesn't read addresses: it repeats everything on all its ports.
? On a star network, one machine's cable is cut. What happens?
+ Only that machine is cut off; the others carry on
- The whole network goes down
- The other machines slow down by half
= That's the great strength of the star, and the reason it won.

@projet titre="The unplugged cable" questions=5 tp=cable
