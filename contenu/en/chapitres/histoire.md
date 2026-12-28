# From ARPANET to your pocket

résumé: Why the Internet looks like a web, how it was born, and who keeps it running today.

The Internet has no owner. It has no headquarters, no giant central computer, no master switch. And yet it works, day and night, for six billion people. How can something so enormous stay standing without anyone in charge?

The answer lies in a handful of very simple ideas, born some sixty years ago. Let's go back in time.

## The problem of the 1960s

Back then, the big network was the telephone. When you called someone, telephone exchanges reserved a continuous wire for you, end to end, for the whole length of the call. This is called **circuit switching**. It's simple and works well for voice, but it raises two problems:

- **everything goes through exchanges.** If an exchange breaks down, or is destroyed, a whole region is cut off;
- **the reserved wire is often empty.** During silences it carries nothing, and nobody else can use it.

At the same time, computers were rare, huge and outrageously expensive. American researchers wanted to use other universities' machines remotely and share their results. They needed a different kind of network.

## Two ideas that changed everything

### First idea: the mesh

In the early 1960s, the engineer Paul Baran proposed connecting machines **like the threads of a net**, each one to several neighbours, with no centre. If one point disappears, messages take a detour along another path.

Try it yourself: click on points to destroy them, first in the centralised network, then in the mesh.

@anim maille

The centralised network collapses as soon as you touch the centre. The mesh takes the losses and always finds a path, as long as one is left.

### Second idea: packets

Baran, and independently the British scientist Donald Davies (who gave them their name), also proposed **cutting every message into small pieces**, called **packets**. Each packet carries the recipient's address and travels on its own, hop by hop. On arrival, they are put back in order.

Think of moving house. With a single lorry, you have to book the road from start to finish. With lots of small numbered cars, each one takes whichever road is clearest when it sets off, and if a street is jammed, the next ones go another way. And on the same road, cars from several house moves mix without getting in each other's way: nobody books anything.

| | Circuit switching (the old telephone) | Packet switching (the Internet) |
|---|---|---|
| Before speaking | a complete path is reserved | no waiting, you just send |
| The path | the same for the whole conversation | each packet can take its own |
| If a point fails | the call is cut off | the next packets take a detour |
| Silences | waste the reserved line | leave room for other people's packets |

These two ideas, the mesh and packets, are still at the heart of the Internet. Everything else in this course follows from them.

## ARPANET: four machines and a crash

The American defence research agency, ARPA, funded the first network of this kind: **ARPANET**.

On 29 October 1969, a student at the University of California, Los Angeles, tried to log in to a computer at the Stanford Research Institute (SRI), more than 500 kilometres away. He typed `L`, then `O`… and the system crashed. So the very first message on the Internet was "LO". An hour later, the connection worked.

It wasn't the computers themselves that formed the network. Next to each one sat a cabinet the size of a fridge, the **IMP** (_Interface Message Processor_), whose job was to cut up, send and steer the packets: the very first router.

@photo imp-arpanet | The front panel of an IMP, now on display at the Computer History Museum in California

In December 1969, ARPANET connected **four machines** at four universities in the western United States. The network grew quickly, and in 1971 its star application appeared: email, with its famous `@` separating the person's name from their machine's.

## The network of networks

In the early 1970s, ARPANET was no longer alone. Radio and satellite networks appeared, and in France, Louis Pouzin's team built **Cyclades**. Cyclades introduced a decisive idea: the network simply carries independent packets, guaranteeing nothing, and it's **the machines at both ends** that check everything has arrived properly. A simple network in the middle, intelligence at the edges.

The problem: all these networks were incompatible. In 1974, Vint Cerf and Bob Kahn, inspired among others by Cyclades, described a common language to connect them: it would become **TCP/IP**. IP takes care of getting packets from one network to another; TCP, at both ends, checks that nothing is missing and puts everything back in order.

On **1 January 1983**, every machine on ARPANET switched to TCP/IP on the same day. That is the official birth date of the **Internet**, literally "between networks". The same year saw the birth of **DNS**, the directory that lets us write names instead of numbers. It's still here, and you'll meet it in level 4.

ii Many of the protocols you're going to study date from that era: IP, TCP, UDP, ARP, Ethernet and DNS all come from the 1970s and 1980s. They've been improved and extended, and some have a successor, but their ideas haven't changed.

## Along comes the Web

In 1989, at CERN near Geneva, Tim Berners-Lee was looking for a way to share documents between physicists. He invented three things: a page format with links (**HTML**), a way to ask a server for a page (**HTTP**), and an address for every page (the **URL**). The **Web** was born. In 1993, CERN made it freely available to everyone, and the first mainstream browser able to display images, Mosaic, came out the same year.

@photo next-cube | A cube-shaped NeXT computer: Tim Berners-Lee wrote the first web server and the first web browser on a machine of this model

From then on, the Internet left the laboratories. In 1995 the network went commercial, Internet service providers multiplied, and the general public arrived.

!! **The Internet and the Web are not the same thing.** The Internet is the network that carries packets. The Web is just one of the applications that use it, like email, video calls, online games or your phone's messaging app.

## The Internet in your pocket

Since then, the Internet hasn't changed its principles, but it has changed its face.

- **Wi-Fi** appeared in 1997; today most devices don't even have a socket for a cable any more.
- **Broadband** replaced the modems that whistled down the phone line: ADSL in the 2000s, then **fibre**, which carries light right into people's homes.
- **The smartphone**, from 2007 onwards, put the Internet in every pocket. In much of the world, in Africa, South Asia or Latin America, most people discover the Internet on a phone, over the mobile network, without ever going through a computer.
- **The address shortage.** In 2011, the body that hands out IPv4 addresses gave away its last blocks: there were no longer enough for everyone. Its successor, **IPv6**, has been rolling out ever since.
- **Video and the cloud.** Video now makes up most of the traffic, and much of what you use runs in vast data centres.
- **Encryption everywhere.** Fifteen years ago, most pages travelled in the clear; today almost all of them are encrypted (HTTPS).
- **New protocols.** The modern Web uses **HTTP/3** and **QUIC**, published in 2021 and 2022, designed for phones that keep switching between Wi-Fi and 4G or 5G.
- **Space.** Thousands of satellites in low orbit bring the Internet to places no cable reaches.

@anim croissance

## Who keeps the Internet running today?

Nobody owns the Internet. But many players keep it alive, each in its own place.

| Who | Their role |
|---|---|
| **The networks** (operators, hosting companies, universities, large companies) | More than 75,000 independent networks, each with its own rules, that agree to exchange traffic. Each one is an **autonomous system**. |
| **Internet exchange points** | Buildings where hundreds of networks plug into one another to exchange their traffic directly: in Paris, Frankfurt or Amsterdam, but also in Lagos, Nairobi or Johannesburg. |
| **Submarine cables** | A few hundred cables laid on the ocean floor, carrying the vast majority of traffic between continents. When a ship's anchor tears one out, whole countries slow down. |
| **Data centres and CDNs** | The servers of websites and apps, plus copies of popular content placed close to you so it arrives faster. |
| **The IETF** | An open community of engineers that writes the rules of the protocols, published in free documents called **RFCs**. Anyone can take part. |
| **The IEEE and the W3C** | The rules for Ethernet and Wi-Fi for the first, for the Web for the second. |
| **ICANN, IANA and the five regional registries** | Handing out addresses and domain names. Addresses are divided by continent: **AFRINIC** for Africa, the RIPE NCC for Europe and the Middle East, ARIN for North America, APNIC for Asia-Pacific, LACNIC for Latin America. |

ii About six billion people use the Internet, roughly three humans out of four (International Telecommunication Union estimate, 2025). But the gaps remain huge: more than nine people in ten in rich countries, about one in three in the least developed countries. And connected machines (cameras, sensors, cars, watches…) now far outnumber humans.

## Seeing the world from your terminal

Enough history: let's look at the real Internet. The `traceroute` command shows the routers a packet passes through on its way to its destination. Each line is one stage of the journey.

@labo maison vue=reseau node=moi titre="The stages of a journey"
moi: traceroute -n www.reseau.fr => each line is a router crossed

Read the lines from top to bottom: first the box, then the provider's routers, then the Internet's, and finally the server. The time shown on the right grows at each step: it's the time for a round trip to that router.

On your own machine, try `traceroute` on Linux and macOS, or `tracert` on Windows, towards a faraway site. You'll often see ten to twenty steps, and a big jump in time when the packet crosses an ocean.

ii [The speed of light matters] In a fibre, light travels about 200,000 km per second. Paris and New York are nearly 6,000 km apart: the outward trip alone takes at least 30 milliseconds, and the round trip at least 60. No subscription, however expensive, will do better. That's why the big services put servers on every continent.

## Key points

- The Internet rests on two ideas: a **mesh** network with no centre, and messages cut into **packets** that each travel their own way.
- ARPANET (1969) is its ancestor; the Internet was born on 1 January 1983, when everyone switched to TCP/IP.
- The Web (1989-1993) is just one Internet application among others.
- The Internet is made of tens of thousands of independent networks, joined by exchange points and submarine cables.
- The rules are written in the open (the IETF's RFCs); addresses and names are handed out by ICANN and five regional registries, one per major region of the world.

## Lesson project

No tricks here, just the essentials to remember for what comes next.

@quiz
? What does a mesh network offer compared with a centralised one?
+ If one point fails, messages can take another path
- It needs fewer cables
- It no longer needs communication rules
= In a net, no single point is essential: that's what makes the Internet so robust.
? What does "packet switching" mean?
- A complete line is reserved before speaking
+ Messages are cut into pieces that each travel their own way
- Messages are compressed so they go faster
= Nobody reserves anything: everyone's packets share the same cables.
? What happened on 1 January 1983?
- The first web page went online
+ Every machine on ARPANET switched to TCP/IP
- The first smartphone came out
= It's the official birth of the Internet. The Web arrived six years later.
? Which sentence is correct?
- The Internet and the Web are two names for the same thing
+ The Web is an application that uses the Internet, like email or video calls
- The Web is older than the Internet
= The Internet carries packets; the Web is just one of the things we do with it.
? Who writes the rules of Internet protocols such as TCP or HTTP?
- The United States government
- The company that makes routers
+ The IETF, an open community, in public documents called RFCs
= Anyone can read the RFCs, and even help write them.
? Why does a round trip between Paris and New York never go below about 60 milliseconds?
- Because American routers are slow
+ Because even light takes time to travel 6,000 km of fibre
- Because submarine cables are made of copper
= About 200,000 km per second in fibre: 30 ms out, as much back, at the very least.
? Who hands out IP addresses to the operators of a continent?
- The IETF
+ A regional registry, such as the RIPE NCC in Europe or AFRINIC in Africa
- The W3C
= Addresses are divided between five regional registries, one per major region of the world.

@projet titre="From ARPANET to your pocket" questions=5
