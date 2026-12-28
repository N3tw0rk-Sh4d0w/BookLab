# Mobile and satellite

résumé: Around the world, most people get onto the Internet through a phone, not a cable. You follow a packet's path from a 5G laptop: the antenna, the hidden tunnel to the core network, the SIM that proves the subscription, the address shared by the operator. Then you go up to 550 km, and to 35,786 km, to understand what a satellite does to latency. Four kinds of access, the same server, and measurements to settle it.

Fifamè works in Cotonou, on fibre. Koffi spends the day on the road between Cotonou and Porto-Novo and lives on a laptop's 5G. Sèna runs a shop in Malanville, far from any fibre, and has put the flat antenna of a low-orbit constellation on her roof. Ayaba runs a rural clinic in the bush, connected for the last ten years by a dish pointed at a geostationary satellite.

All four open the same web page. They all get an answer, but not at the same pace. For Ayaba, every click leaves a small blank, about half a second, which no pricier plan will ever make go away.

This lesson explains where these differences come from. Part of it is down to technology: radio, tunnels, address sharing. The rest is down to pure physics, the speed of light, and that's not up for negotiation.

!! [Before you start] You'll need address translation ([NAT](#/livre/nat)) and [IPv6](#/livre/ipv6). [Wi-Fi](#/livre/wifi) has already shown you radio on a small scale. For the end, keep in mind TCP and TLS round trips ([The transport layer](#/livre/couche4), [QUIC](#/livre/quic)).

## Four paths to the same server

This lesson's network connects the four people to the same simulated Internet, and to the same server, www.reseau.fr. Only the first stretch changes, the one called **access**: fibre to the home router for Fifamè, radio to the neighbourhood antenna for Koffi, radio to space for Sèna and Ayaba.

Start with the simplest measurement, a ping from each of them.

@labo acces vue=reseau node=fifame titre="The same ping, four kinds of access"
fifame: ping -c 5 www.reseau.fr => over fibre
koffi: ping -c 5 www.reseau.fr => over 5G
sena: ping -c 5 www.reseau.fr => via a low-orbit satellite
ayaba: ping -c 3 www.reseau.fr => via a geostationary satellite

Look at two numbers on the last line of each ping: the average (`avg`) and the deviation (`mdev`). Fibre answers in 18 ms, always the same. 5G takes a little longer, and the time moves from one packet to the next. Low orbit hovers around 50 ms, with bigger swings. Geostationary goes over half a second.

These two numbers measure two distinct things. **Latency** is the time of one round trip. **Jitter** is how much it varies. A video call copes quite well with a steady 50 ms, much less well with 30 ms jumping between 10 and 80, because playback then has to be delayed to wait for the late packets.

And throughput? It isn't in these measurements. You can have 200 Mb/s and 600 ms of latency, or 10 Mb/s and 15 ms. Adverts talk about throughput; for a web page, a call or a game, it's often latency that counts.

## The phone, the antenna, the core network

A mobile network breaks down into three pieces.

First, the **terminal**: the phone, or a laptop's modem. The standards call it the UE, for *User Equipment*.

Then the **radio access network**, the RAN. These are the antennas on masts and rooftops. In 4G, each site is called an eNodeB; in 5G, a gNodeB, or gNB. The antenna is only part of the site: at the foot of the mast, a cabinet does the radio work, and a fibre or a microwave link (those small dishes on masts) connects it to the rest of the network. This link is called **backhaul**.

@photo antennes-5g | The top of a mast: the big flat boxes are the antennas; the smaller finned boxes are the radios that feed them

Finally, the **core network**, in a few of the operator's data centres. In 5G, it's made of software functions with three-letter names. Three are worth remembering:

| Function | Its role |
|---|---|
| AMF | welcomes the phone when it switches on, authenticates it, follows it from antenna to antenna |
| SMF | opens data sessions, chooses the IP address, decides which way the packets will go |
| UPF | moves the packets themselves, between the antennas and the Internet |

The first two are the **control plane**: they talk, decide, but don't touch your packets. The third is the **user plane**: it carries. You saw the same split in routers, between the routing protocol that calculates and the table that forwards. In 5G, it's taken all the way: an operator can put a UPF near a big city to shorten the journey, without moving the rest of the core.

In the simulator, the antenna is drawn as a simple relay, and the router **Zou** plays the operator's entire core network on its own. The real division is finer, but the packet's journey is the same: phone, antenna, core, Internet.

## The tunnel you can't see

Run an `mtr` from Koffi.

@labo acces vue=reseau node=koffi titre="Koffi's first hop"
koffi: ip -br a => a single network interface, wwan0
koffi: ip route => everything goes to 100.78.12.33
koffi: mtr -r -c 3 www.reseau.fr => the first hop is already the core network

The first router to answer is 100.78.12.33, at the operator. The antenna doesn't appear, nor the kilometres of backhaul behind it. This isn't a simplification by the simulator: on a real phone, it's the same.

The reason is a tunnel. When your packet reaches the antenna, the antenna doesn't route it: it wraps it in another packet, addressed to the UPF, with a small header saying which subscriber it belongs to. This protocol is called **GTP-U** (*GPRS Tunnelling Protocol*, it dates from 2G), and it travels over UDP, port 2152.

@bande IP from the antenna to the UPF:3 | UDP, port 2152:4 | GTP-U, tunnel number (TEID):4 | IP from Koffi to the server:3 | TCP:4 | The web request:7

For the backhaul routers, it's just a UDP packet between two of the operator's machines. Your packet is inside, intact, and only comes out at the UPF. Hence that first hop which seems immediate: from IP's point of view, the phone is plugged straight into the core network, like a computer at the end of a VPN.

This tunnel solves a real problem: mobility. Koffi is on the move. Every few minutes, the device switches from one antenna to the next (a *handover*). If the IP address depended on the antenna, each switch would cut the connections. With the tunnel, only the antenna-side end changes; the UPF keeps Koffi's address and redirects the tunnel to the new antenna. WhatsApp calls carry on, and so do downloads.

## The subscription in a chip: SIM and eSIM

Two numbers identify a phone on the network, and they're often confused.

The **IMEI** is the device's serial number, fifteen digits burnt into the modem. It follows the phone, even if you change SIM. It's what you report when a phone is stolen.

The **IMSI** identifies the subscriber. It's written in the SIM and starts with the country code (the MCC, for example 616 for Benin, 234 for the United Kingdom, 460 for China) and the operator's code (MNC). It's what the network bills.

The SIM also contains a secret key, shared with the operator's subscriber database, which nobody ever reads, not even the phone. To check who you are, the network sends a challenge, a random number. The SIM mixes it with the key and sends back the result. The network does the same calculation on its side and compares. The key never travels. The network, too, proves it knows the key: that's what stops a fake antenna passing itself off as the operator in 4G and 5G (2G didn't have this protection the other way round, one more reason to switch it off).

5G even hides the IMSI. The phone encrypts it with its operator's public key before sending it, so that a spy antenna can no longer harvest the identities of every phone in the neighbourhood.

@photo carte-sim | A new SIM card, still in its credit-card-sized holder. You pop the chip out with its little plastic frame

The **eSIM** does all this without a plastic card. The chip is soldered into the phone, and the subscription (the "profile") is downloaded from an operator server, often by scanning a QR code. One chip can keep several profiles: the home country's, one for a trip, one for work. For the operator, nothing changes, it's still a SIM with its key; for you, no more need to go into a shop.

!! [Your number is a key] Many services still send a code by SMS to log you in. Someone who gets a duplicate of your SIM, by fooling a shop with a fake ID, receives these codes instead of you. Two simple protections: a PIN code on the SIM, and, for important accounts (bank, email, mobile money), an authenticator app or a passkey rather than SMS.

## What the modem says

Koffi's laptop has a built-in 5G modem. On Linux, the **ModemManager** service drives it, and the `mmcli` command lets you query it.

@labo acces vue=reseau node=koffi titre="Querying the modem"
koffi: mmcli -L => the list of modems
koffi: mmcli -m 0 => everything the modem knows about itself and the operator
koffi: mmcli -m 0 --signal-get => the real radio measurements
koffi: mmcli -b 0 => the data session, and the address received

In `mmcli -m 0`, three lines deserve a pause.

`access tech: lte, 5gnr`: the device is using 4G and 5G at the same time. That's the most common case in 2026, so-called **non-standalone** 5G (NSA): 4G keeps control, the signalling, and 5G brings extra capacity. **Standalone** 5G (SA), with its own core network, is spreading, but not every operator is there yet.

`state: connected`: registered on the network and with a data session open. A phone can be registered without a session: it receives calls, but not the Internet.

`signal quality: 74%`: a percentage the modem calculates its own way. To know what's really going on, `--signal-get` gives the measurements technicians use.

| Measurement | What it says | Good | Average | Poor |
|---|---|---|---|---|
| RSRP | the power received from the antenna | above -80 dBm | -90 to -100 dBm | below -110 dBm |
| RSRQ | the quality, which drops when the antenna is busy or jammed | above -10 dB | -10 to -15 dB | below -20 dB |
| SINR (s/n) | the signal compared with the noise | above 20 dB | 0 to 13 dB | below 0 dB |

With -92 dBm and 14 dB, Koffi is in an ordinary situation: reception is decent, no more. A weak signal doesn't necessarily cut the connection, it slows it down: the modem switches to a more robust modulation, which carries fewer bits at each instant.

Finally, `mmcli -b 0` shows the data session, the *bearer*. It contains the **APN**, the name of the "door" the device asked for. "internet" is the one for the general public. A company can get its own APN, which takes its phones straight into its private network, without going through the Internet. And it contains the address.

## A shared address, and IPv6

Koffi's address is 100.78.12.34. It starts with something between 100.64 and 100.127: that's the 100.64.0.0/10 range, reserved for one specific use, **CGNAT** (*Carrier-Grade NAT*).

It isn't a public address. The operator doesn't have enough IPv4 addresses for its millions of subscribers, so it does what your home router does, on another scale: thousands of phones share a handful of public addresses, and the core network translates. The 100.64.0.0/10 range was created on purpose, so as not to clash with the 192.168 and 10.x of home networks.

The consequences are felt every day.

- You can't host a server on a phone or a 4G router: nobody outside can open a connection to you. Apps that need it go through a relay.
- You share your public address with strangers. If one of them gets banned from a site, or triggers too many checks, you suffer the effects: the famous "Are you a robot?" prompts that multiply on mobile.
- A connection left idle too long is forgotten by the CGNAT. Messaging apps regularly send small packets to keep their entry in the table.

IPv6 solves all of this, and mobile is where it has made the most progress. Many operators give each phone its own /64 prefix. Some, in India and the United States in particular, have gone further and now only hand out IPv6. To reach sites still on IPv4 only, the phone makes up a small internal IPv4 address, translates its packets into IPv6 (that's the "CLAT", on the phone), and the operator translates them back into IPv4 on the way out (NAT64). The whole thing is called **464XLAT**. Apps see none of it.

## Where jitter comes from

On fibre, a packet always takes the same time to get through, give or take a few microseconds. On radio, every packet waits its turn.

The antenna shares time and frequencies between all the phones in its sector. Every fraction of a millisecond, its scheduler decides who speaks and on which frequencies. A phone that wants to send must first ask, then wait to be given a slot. If a piece of a message arrives damaged, the radio resends it itself, without waiting for TCP. Add a bus passing in front of the antenna, a change of antenna, rush hour: every packet has its own story.

@labo acces vue=reseau node=koffi titre="Measuring jitter"
koffi: ping -c 20 www.reseau.fr => look at mdev
fifame: ping -c 20 www.reseau.fr => the same, over fibre

The "1 ms" of 5G, often quoted, exists in the standard, for very particular industrial uses and networks tuned for it. On a consumer network, expect rather 20 to 40 ms to a nearby server on 5G, 30 to 60 ms on 4G. That's good, but fibre does better, and above all more steadily.

## Satellites: a question of distance

A radio signal travels at the speed of light, about 300,000 km per second. That's very fast, but the distance to some satellites is such that the delay ends up counting.

A **geostationary** satellite orbits 35,786 km above the equator. At that altitude, it goes round the Earth in exactly one day: seen from the ground, it doesn't move. That's why a fixed dish is enough, and why a single satellite covers a third of the planet. But let's do the sums for one of Ayaba's pings:

- from the dish to the satellite: 35,786 km at the very least;
- from the satellite to the teleport, the big ground station: the same again;
- then the reply makes the same journey in reverse.

That's at least 143,000 km, or 477 ms for the light alone. The satellite is almost never directly overhead, the real distances are a little longer, and the equipment adds its processing time: you end up at 550 or 650 ms. No technology will do better as long as the satellite is at that height.

A **low Earth orbit** satellite (LEO) flies much closer, around 550 km for the biggest current constellation, 1,200 km for others. The same calculation gives a few milliseconds. In practice, you measure 25 to 60 ms, because the packet still has to reach a ground station, then the operator's point of presence, then the Internet.

The price to pay is movement. At 550 km, a satellite races along at 7.6 km per second and goes round the Earth in 95 minutes. It only stays above Sèna for a few minutes. So thousands are needed for one always to be in view, and Sèna's antenna, a flat electronically steered antenna with no motor, switches from one to the next all the time. Published measurements show regular latency jumps, roughly every fifteen seconds, when the network reassigns the satellites. It's these changes, plus the shared radio, that make Sèna's jitter.

@labo acces vue=reseau node=sena titre="Where the time goes"
fifame: mtr -r -c 3 www.reseau.fr => each hop adds a few milliseconds
sena: mtr -r -c 3 www.reseau.fr => the jump happens between the terminal and the ground station
ayaba: mtr -r -c 3 www.reseau.fr => half a second, all at once

Compare the `Avg` columns. For Ayaba, hop 1 (the dish, right next door) answers in 0.2 ms, hop 2 (the Mékrou teleport) in 500 ms. Everything happens between the two, in space. The following routers add almost nothing. `mtr` is the ideal tool for this kind of question: it doesn't just say "it's slow", it says **where**.

| Access | Distance of the first stretch | Typical latency | Jitter | Note |
|---|---|---|---|---|
| Fibre | a few kilometres | 1 to 10 ms to the ISP | almost none | light travels at 200,000 km/s in it, slower than in a vacuum, but the journey is short |
| 5G, 4G | under 10 km to the antenna | 20 to 60 ms | medium | radio scheduling adds waiting |
| Low-orbit satellite | 550 to 1,200 km, twice | 25 to 60 ms | medium to high | the satellites keep passing |
| Geostationary satellite | 35,786 km, twice | 550 to 650 ms | low | nothing to be done against physics |

Two new developments are changing the landscape again. Recent satellites talk to each other by **laser**: a packet can hop from satellite to satellite over an ocean or a desert, where there's no ground station. And satellites are starting to talk **directly to ordinary phones**, with no special antenna, for texts first, then a little data. The 5G standard has provided for these "non-terrestrial" networks for a few years now.

All over the world, from the African bush to mountain villages in Europe and Canada's far north, low-orbit constellations have opened up access to areas neither fibre nor mobile masts reached, with permits that vary from country to country. Geostationary hasn't disappeared for all that: it's still useful for television, and for links where a few hundred milliseconds bother nobody.

## What latency costs a web page

Half a second per round trip sounds bearable. The trouble is that a page needs several before showing anything.

@labo acces vue=reseau node=ayaba titre="Timing a page"
ayaba: curl -s -o /dev/null -w '%{time_namelookup} %{time_connect} %{time_total}\n' http://www.reseau.fr/ => three times, in seconds
ayaba: curl -s -o /dev/null -w '%{time_namelookup} %{time_connect} %{time_total}\n' http://www.reseau.fr/ => a second time, the name is already known
sena: curl -s -o /dev/null -w '%{time_namelookup} %{time_connect} %{time_total}\n' http://www.reseau.fr/ => the same page, in low orbit

The first try is the slowest: the DNS resolver still has to look the name up, and each piece of equipment along the way discovers its neighbours. On the second, the three numbers climb in regular steps of about 0.53 s: one round trip for the DNS question, one for the TCP handshake, one for the HTTP request itself. With HTTPS, TLS 1.3 adds one more. Four round trips, more than two seconds, for a page of a few kilobytes. And a real page then loads images, stylesheets and scripts, sometimes from other servers, each with its own DNS lookup and connection.

So you can see why every round trip saved counts:

- **QUIC**, under HTTP/3, merges the transport handshake and the encryption one: one round trip fewer. For a returning visitor, it can even send the request in the very first packet.
- A nearby **DNS cache** avoids asking for the address every time.
- A **connection kept open** serves several requests.

There's also an effect on throughput. TCP only sends a certain amount of data before waiting for an acknowledgement. To fill a 50 Mb/s link when the acknowledgement takes 0.55 s to come back, more than 3 MB have to be in flight all the time. Modern systems know how to enlarge their window, but an old system or a badly tuned server tops out well below that. Geostationary operators long installed boxes that "split" TCP connections in two to speed things up, a trick QUIC's encryption makes impossible. That choice is still debated.

## Exercises

In the exercise, you take the measurements yourself, one person after another: fibre as the reference, Koffi's modem, low orbit, the dish. Finally, `mtr` points to the stretch where the time goes.

@tp acces

## Key points

- Latency, jitter and throughput are three different measurements. For anything interactive, latency and jitter often count more than throughput.
- A mobile network is a terminal, antennas (the RAN) and a core network. In the core, control (AMF, SMF) is separate from carrying packets (UPF).
- Between the antenna and the core, your packets travel in a GTP-U tunnel. That's what lets you change antenna without changing address, and that's why traceroute doesn't show the antenna.
- The IMEI identifies the device, the IMSI the subscriber. The SIM (or eSIM) proves the subscription by challenge and response, without ever giving away its key.
- An address in 100.64.0.0/10 signals CGNAT: no server possible at home, a shared public address. IPv6, often with 464XLAT, is the real way out.
- A geostationary satellite imposes more than half a second per round trip, whatever you do. Low orbit brings latency close to 4G's, at the cost of jitter caused by the satellites passing overhead.
- To find where the time goes, `mtr`: the hop where latency jumps points to the guilty stretch.

## Project

@quiz
? Koffi's ping shows avg 33 ms and mdev 2 ms. Fifamè's, avg 18 ms and mdev 0.2 ms. What does mdev measure?
- The connection's throughput
+ The variation in round-trip time from one packet to the next, in other words the jitter
- The number of packets lost
= mdev is the average deviation around the mean. Fibre is steady; radio makes each packet wait a longer or shorter time.
? Why is the first hop of a traceroute, on a 5G phone, already a router in the core network?
- Because the antenna refuses to answer traceroutes
+ Because the antenna isn't an IP router for your packets: it wraps them in a GTP-U tunnel all the way to the UPF
- Because phones don't have a gateway
= For IP, the phone is plugged straight into the core network, as if at the end of a VPN. The antenna and the backhaul are hidden in the tunnel.
? Koffi changes SIM but keeps the same phone. What stays the same?
+ The IMEI
- The IMSI
- The phone number
= The IMEI is the device's number. The IMSI and the phone number come with the subscription, so with the SIM.
? A 4G router gets the address 100.71.4.9. Its owner wants to host a camera on it that can be reached from outside. What's the snag?
- The address is outside the IPv4 ranges
+ It's a CGNAT address: it isn't public, and the translation happens at the operator, out of the owner's reach
- 4G routers don't have a firewall
= 100.64.0.0/10 is reserved for CGNAT. You'd need a reachable IPv6 address, a public address option from the operator, or a relay.
? Why can't a geostationary satellite get below 480 ms round trip?
- Because its transmitters are slow
- Because the sun interferes with the link
+ Because the signal has to travel at least 4 times 35,786 km, and light goes no faster than 300,000 km/s
= Up, down, and the same journey for the reply: at least 143,000 km. It's physics, not equipment.
? Where does the jitter of a low-orbit connection mainly come from?
- From the distance, greater than with geostationary
+ From the satellites passing: the antenna regularly changes satellite, and the path changes with it
- From packet encryption
= A satellite at 550 km only stays in view for a few minutes. At each change, the path, and so the delay, changes a little.
? At Ayaba's, curl shows about 0.53 s, 1.06 s and 1.59 s. What does each step represent?
- Three connection attempts, two of which failed
+ One round trip each: the DNS question, the TCP handshake, then the HTTP request
- The download time of three pieces of the page
= Each step waits for an answer before moving on to the next. On a 530 ms link, every round trip is visible to the naked eye. QUIC saves one.

@projet titre="Fibre, 5G or satellite?" questions=7 tp=acces
