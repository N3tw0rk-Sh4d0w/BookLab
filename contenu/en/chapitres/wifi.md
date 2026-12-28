# Wi-Fi today

résumé: Radio waves, channels, access points shouting their name ten times a second, and a handshake that proves you know the password without ever saying it.

Wi-Fi is an invisible cable. You can't see it, you don't plug it in, and yet a good half of Internet traffic finishes its journey over it. Even on a phone, most data arrives over Wi-Fi rather than 4G or 5G.

That comfort comes at a price. A cable belongs to you; the air is shared with the whole house, the neighbours, the café downstairs, the neighbour's remote control and sometimes the microwave. This lesson teaches you to read what's happening in that air, and to get the best out of it.

## Wi-Fi is radio

Your box contains a small radio transmitter, like a miniature FM station. Instead of broadcasting music on 100 MHz, it broadcasts bits on 2.4, 5 or 6 **gigahertz**, billions of oscillations per second. The Wi-Fi part of the box is called an **access point**.

@photo routeur-wifi | A Wi-Fi router with its antennas. At the back, the Ethernet cables: radio is just one of the ways into the same network

Three words keep coming up:

- **the SSID**, the network's name, the one your phone shows: `Sô`, `Box-7F21`, `Corner-Cafe`;
- **the BSSID**, the MAC address of the radio broadcasting that name. A box that broadcasts on 2.4 and 5 GHz has two radios, so two BSSIDs, for one SSID;
- **the channel**, the precise frequency the access point transmits on.

There's one fundamental difference from a cable: on a given channel, **only one voice at a time**. If two devices transmit at once, their waves mix and nobody understands anything. So Wi-Fi applies a rule of politeness: listen before you speak, and if someone is already talking, wait a short random time. Every frame received is immediately confirmed with an acknowledgement; no acknowledgement, try again. This rule is called **CSMA/CA** (_Collision Avoidance_: collisions are avoided, since they can't be detected while transmitting).

ii [Why Wi-Fi crawls when there's a crowd] An access point's throughput is shared among everyone using it, and every slow device (far away, old, behind three walls) hogs the airtime for longer to send the same amount of data. A single old phone at the bottom of the garden can slow down the whole house.

## Six generations in twenty-five years

Wi-Fi standards have barbaric names (802.11n, 802.11ax…). Since 2018 they've also had a number, much easier to remember.

| Generation | Standard | Arrived | Bands | Theoretical maximum | What it brought |
|---|---|---|---|---|---|
| Wi-Fi 4 | 802.11n | 2009 | 2.4 and 5 GHz | 600 Mbit/s | Several antennas transmitting in parallel (MIMO) |
| Wi-Fi 5 | 802.11ac | 2014 | 5 GHz | 3.5 Gbit/s | Much wider channels, up to 160 MHz |
| Wi-Fi 6 | 802.11ax | 2019 | 2.4 and 5 GHz | 9.6 Gbit/s | Serving several devices in the same instant (OFDMA), saving battery |
| Wi-Fi 6E | 802.11ax | 2021 | + 6 GHz | 9.6 Gbit/s | A brand-new, almost empty band |
| Wi-Fi 7 | 802.11be | 2024 | 2.4, 5 and 6 GHz | 46 Gbit/s | 320 MHz channels, and several bands used at once (MLO) |

!! [The speeds on the box] The figures in this table are lab maximums: every antenna, the widest channel, the device right next to the access point, nobody else around. In real life, a Wi-Fi 6 phone a few metres from the box gets more like 300 to 800 Mbit/s, and that's shared. Compare the generations with each other, not with your subscription.

Wi-Fi 6's biggest step forward isn't speed, it's **organisation**. Before, the access point talked to one device, then another, then a third. With OFDMA it slices its channel into small pieces and serves several devices in the same instant, like a bus dropping several passengers at the same stop instead of making a round trip for each one. In a house full of connected gadgets sending tiny messages, the difference is huge.

ee [In 2026] Wi-Fi 7 now comes in high-end boxes and recent phones. The next one, 802.11bn, which will probably be called Wi-Fi 8, is being standardised: its goal is no longer speed but **reliability**, with fewer dropouts and steadier latency.

## Three bands, and channels

A **band** is a range of frequencies the law sets aside for Wi-Fi and low-power devices. Each band is cut into **channels**. The three bands have very different personalities.

- **2.4 GHz, the old country road.** The waves travel far and go through walls well. But the band is narrow: 13 channels in Europe, spaced 5 MHz apart while a channel takes up 20. Only channels **1, 6 and 11** don't tread on each other. On top of that, it's shared with Bluetooth, baby monitors and microwave ovens, which heat water at around 2.45 GHz, of all places.
- **5 GHz, the city street.** Many more channels, enough to glue several together into 80 or 160 MHz channels. The range is shorter and walls stop it more. On some channels (52 to 144), the box has to check that no weather radar is transmitting, and give way if one appears: that's **DFS**.
- **6 GHz, the brand-new motorway.** Opened to Wi-Fi in 2020 and 2021, reserved for Wi-Fi 6E and 7 devices, it's still quiet. Its range is short: often the room the access point is in, the next room at best. Not every country has opened it the same way: the whole band in the United States, only the lower half in Europe.

A **wider** channel carries more data, just as a four-lane road moves more cars than a one-lane road. But it takes up more room, so it's more likely to spill over onto the neighbour's.

Two very different situations can arise:

- **same channel as the neighbour**: the two boxes hear each other, understand they're both talking, and wait their turn. Time is shared, but cleanly;
- **a channel that half overlaps**: the two boxes don't understand each other; each takes the other's waves for noise. That's the worst case. You're better off right on channel 6 with three neighbours than on channel 4, straddling them.

Your turn. You're in a block of flats: choose a band, a width and a channel for your box, and see who you're disturbing.

@anim canaux

Three lessons to take from the animation:

1. on 2.4 GHz, stay at 20 MHz, on 1, 6 or 11;
2. on 5 GHz, an 80 MHz channel is a good compromise; 160 MHz only makes sense if nobody is around;
3. on 6 GHz, you can spread out: there's room for everyone.

## Reading the airwaves from your machine

Here's a simulated flat. **Sèna** is a laptop connected over Wi-Fi to the box **Sô**. **Afi**, the television, is plugged in with a cable. A second access point, **Nokoué**, extends the Wi-Fi to the back bedroom, where **Codjo** is waiting, not connected. The neighbours broadcast their own networks.

@labo wifi vue=reseau node=sena titre="A flat on Wi-Fi"
sena: nmcli device wifi list => the networks the card can hear around it
sena: iw dev wlan0 link => the radio link in detail: access point, frequency, signal, speed
sena: nmcli => the state of each network card, and the addresses obtained
codjo: nmcli => the laptop in the back bedroom isn't connected to anything
sena: ping -c 2 192.168.0.254 => over the air, the box answers just as it would over a cable

`nmcli` is the tool for **NetworkManager**, the service that manages the network on most desktop Linux distributions. `iw` talks straight to the Wi-Fi card's driver, and tells you more about the radio.

The most useful figure is **signal strength**, measured in **dBm**. The scale is negative and misleading: the closer the number is to zero, the better the signal. And it's logarithmic: every 3 dBm lost halves the power received.

| Signal | What it means |
|---|---|
| -30 to -50 dBm | Excellent: you're near the access point |
| -50 to -67 dBm | Good: video calls and games, no problem |
| -67 to -75 dBm | Fair: it works, but speed drops fast |
| -75 to -85 dBm | Weak: dropouts, slow pages |
| below -85 dBm | Barely usable |

The `SIGNAL` column in `nmcli` turns that figure into a score out of 100, and the little bars do the same job as the icon on your phone.

### And on your real machine?

| System | List networks | Link details |
|---|---|---|
| Linux | `nmcli device wifi list` | `iw dev wlan0 link` (the card's name may differ: `iw dev` tells you) |
| Windows | `netsh wlan show networks mode=bssid` | `netsh wlan show interfaces` |
| macOS | the Wi-Fi menu while holding the Option key | `system_profiler SPAirPortDataType` |
| Android | Settings, Wi-Fi, then the connected network | Wi-Fi analyser apps show the channels |

## Connecting: name, password and handshake

When you tap "Sô" on your phone and type the password, a little conversation takes place, in a fraction of a second:

1. the access point **announces** its name, about ten times a second, in a **beacon**;
2. the phone **identifies itself** and asks to join the network (**association**);
3. the two **prove** they know the same password, and derive encryption keys from it;
4. Wi-Fi is up: for the rest of the network, it's as if a cable had just been plugged in. The phone then asks DHCP for an address, exactly as on Ethernet.

The key point is step 3: **the password never travels over the air**. Each side does a calculation from the password and some random numbers, then shows the other that it gets the right result. The whole difference between WPA2 and WPA3 lies in how that calculation is done. Follow the exchange message by message, and watch what an eavesdropper recording everything gets.

@anim association

### Security, from worst to best

| Security | Verdict |
|---|---|
| **Open**, no password | Wi-Fi encrypts nothing. Only HTTPS and a VPN protect you. |
| **WEP** (1999) | Broken since 2001: a few minutes is enough. Avoid. |
| **WPA** (2003) | A patch on WEP, also abandoned. |
| **WPA2** (2004) | Still very common. Solid with a long password, but an eavesdropper who records a connection can try passwords at home, without limit. |
| **WPA3** (2018) | The current standard. The **SAE** handshake prevents offline guessing, and a password discovered later can't decrypt the past. Mandatory on 6 GHz. |

In cafés and stations, a variant encrypts even a network with no password: **Enhanced Open** (or OWE). Everyone gets their own key, and the person at the next table can no longer read their traffic.

In companies and universities, nobody shares a common password: each person logs in with their own credentials (that's **WPA3-Enterprise**, with **802.1X**). When someone leaves, their account is disabled, without changing everyone's password. The **eduroam** network, found in thousands of universities around the world, works this way.

xx [The WPS button] Many boxes have a "WPS" button or PIN code to connect a device without typing the password. PIN mode has a design flaw that lets it be guessed in a few hours. Turn it off in the box's settings.

### Your phone changes its address

While searching, a phone regularly calls out "Is there a network I know around here?". For years it did so with its real MAC address, which let shopping centres follow visitors from one shop to the next. Today, Android, iOS and Windows use a **made-up MAC address**, different for each network. We'll come back to this in the lesson on MAC addresses.

## Several access points: repeater and mesh

One box doesn't always cover the whole house. There are two solutions.

- **A repeater** picks up the box's signal and rebroadcasts it. Simple and cheap, but if it has only one radio, it has to listen and then repeat on the same channel: throughput is at least halved.
- **A mesh system**: several access points working together, under **a single network name**. They talk to each other over a dedicated radio (or better, a cable), and help devices move from one to the next as you walk around, thanks to the 802.11k, v and r standards. Moving across like this is called **roaming**.

@photo borne-plafond | A Wi-Fi access point fixed to an office ceiling, connected by a single Ethernet cable. That cable often brings it power too (PoE)

In the simulated flat, Nokoué is a mesh access point. In the network list you saw "Sô" three times: two BSSIDs for the box (2.4 and 5 GHz) and one for Nokoué. When Codjo connects from the back of the flat, it will pick the radio it hears best on its own.

ii [The best Wi-Fi is a cable] Anything that doesn't move (TV, console, desktop computer, mesh access point) almost always does better on a cable. Every device plugged in frees up airtime for the ones that can't be.

## Good habits

Is your building crowded? Here's the order to work in.

1. **Place the box** up high, in the middle of the home, out of cupboards and away from the microwave and big metal objects. It's free, and it's often what makes the biggest difference.
2. **Look at the channels** in use around you (`nmcli device wifi list`, or an analyser app on your phone) before touching any settings.
3. **On 2.4 GHz**, keep 20 MHz, on 1, 6 or 11, whichever is least crowded. This band is mostly for connected gadgets and distant rooms.
4. **Prefer 5 and 6 GHz** for everything close to the access point.
5. **Turn on WPA3** (or WPA2/WPA3 if old devices need it), with a long password: a phrase of four or five words beats eight complicated characters.
6. **Create a guest network** for visitors and connected gadgets: they'll get Internet without seeing your computers. The lesson on VLANs will show you how it's done.
7. **Wire up** whatever you can.

## Key points

- Wi-Fi is radio: on a channel, one voice at a time, and airtime shared between everyone.
- A network is a name (SSID) carried by one or more radios (BSSIDs), on a channel, in a band.
- 2.4 GHz reaches far but is crowded (channels 1, 6, 11); 5 GHz is fast; 6 GHz is roomy but short-range.
- Signal is measured in dBm: -50 is very good, -80 is weak.
- WPA3 protects the password even against an eavesdropper recording everything. WEP, WPA and the WPS PIN are out.
- A mesh system is several access points under one name, helping devices move from one to another.

## Lesson project

The laptop in the back bedroom has no Internet. Read the airwaves, find the password, connect it, and find out which access point it latches onto.

@tp wifi

@quiz
? Your phone shows the same network name, "Sô", three times, with three different access point addresses. What's going on?
- A hacker has copied the network twice
+ Several radios carry the same name: the box on 2.4 and 5 GHz, and perhaps a mesh access point
- The phone has a display bug
= An SSID can be carried by several radios, each with its own BSSID. The device picks the one it hears best.
? On 2.4 GHz, one neighbour is on channel 1 and another on channel 6. Which channel do you pick?
- Channel 3, in the middle, so as not to bother anyone
+ Channel 1, 6 or 11: sharing a channel is better than straddling two neighbours
- Channel 13, as far away as possible, always
= On the same channel, boxes hear each other and take turns. Straddling two channels, they jam each other without understanding each other.
? `iw` shows "signal: -78 dBm". What do you make of it?
- Excellent, since the number is big
+ It's weak: move closer to the access point or add another one
- It's the card's transmit power
= The scale is negative: the closer to 0, the better the signal. -78 dBm will mean low speed and dropouts.
? Why is WPA3 safer than WPA2 against an eavesdropper who records the connection?
- WPA3 sends the password encrypted, WPA2 in clear text
+ With WPA3, what's recorded can't be used to try passwords at home
- WPA3 hides the network name
= With WPA2, a recorded handshake lets you test billions of passwords offline. WPA3's SAE handshake prevents that. In both cases the password itself never travels.
? What is Wi-Fi 6's main contribution?
- It doubles the box's range
+ The access point serves several devices in the same instant instead of one after another
- It replaces MAC addresses with IP addresses
= Thanks to OFDMA, Wi-Fi 6 copes much better with a house full of devices.

@projet titre="The flat's Wi-Fi" questions=4 tp=wifi
