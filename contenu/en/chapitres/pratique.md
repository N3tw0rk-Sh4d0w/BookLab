# Workshop: layer 2 on your machine

résumé: Getting your hands dirty: configuring your network card on Linux and Windows, listening to the frames going by, decoding a frame byte by byte, then the level project, a shared flat to put back in order.

Six lessons of theory and little labs: time to bring it all together. This workshop introduces almost nothing new. It has you practise, on simulated machines and then on your own, what you already know, until it becomes second nature. At the end, the level project is waiting for you.

## Your network card on Linux

Everything goes through the `ip` command, and in particular `ip link`, which handles layer 2. Here's what you'll ask it most often:

| To… | Command |
|---|---|
| list the cards, their state and their MAC address | `ip link` (or `ip -br link`, for short) |
| see the counters of frames received, sent, in error | `ip -s link show eth0` |
| find out the negotiated speed and the cable's state | `ethtool eth0` |
| turn a card off or back on | `sudo ip link set eth0 down` then `up` |
| change the MAC address | `sudo ip link set dev eth0 address 02:11:22:33:44:55` |
| change the MTU | `sudo ip link set eth0 mtu 9000` |

Try them on Koffi, connected straight to Ama by a cable:

@labo deux vue=trame node=koffi titre="Koffi's network card"
koffi: ip -br link => the short version: name, state, MAC address
koffi: ethtool eth0 => speed, duplex, and whether a cable is detected
koffi: ip -s link show eth0 => the card's counters
koffi: sudo ip link set dev eth0 address 02:11:22:33:44:55 => a made-up, locally chosen address
koffi: ping -c 1 192.168.0.2 => in the Frame view, the new address really is the sender
ama: ip neigh => Ama has learnt Koffi's new address

ii [eth0, enp3s0, wlp2s0…] In the simulator, cards are called `eth0` and `wlan0`, as in the old days. On a recent Linux you'll more likely see `enp3s0` (Ethernet, PCI bus 3, slot 0) or `wlp2s0` (Wi-Fi). These names describe where the card sits, so they don't change from one boot to the next. Just replace `eth0` with the name `ip link` gives you.

!! [Changes don't last] What you set with `ip` disappears on reboot. For a permanent setting, go through the tool that manages the machine's network: NetworkManager (`nmcli`, or the graphical settings) on a desktop computer, `systemd-networkd` or Netplan on a server.

## Your network card on Windows

On Windows, the **Command Prompt** already gives you a lot:

- `ipconfig /all` shows, for each card, its description, its **physical address** (the MAC address, written with dashes), and the DHCP status;
- `getmac` lists the MAC addresses of every card, with their internal name.

@labo maison vue=reseau node=win titre="A Windows machine in the house"
win: ipconfig /all => the "Physical Address" line gives the MAC address
win: getmac => every MAC address, in one go
win: arp -a => the MAC addresses of the neighbours Windows already knows

In **PowerShell**, Windows' modern tool, commands are called _cmdlets_ and all follow the verb-noun pattern: `Get-NetAdapter` lists the cards with their MAC address, speed and state; `Get-NetAdapterStatistics` gives the counters; `Get-NetNeighbor` shows the known neighbours. You'll meet them again in the next level.

To change the MAC address on Windows, go through **Device Manager**: the card's properties, "Advanced" tab, "Network Address" setting (the name depends on the driver). For Wi-Fi, Windows offers "random hardware addresses" directly in each network's settings.

## Listening to the frames going by

`tcpdump` is the network administrator's stethoscope: it shows, one by one, the frames a card receives and sends. Its most useful options at level 1:

| Option | Effect |
|---|---|
| `-e` | shows the MAC addresses and type of each frame |
| `-n` | doesn't try to turn addresses into names (faster, easier to read) |
| `-c 10` | stops after 10 frames |
| `-x` | shows the contents, in hexadecimal |
| `arp`, `ether host 08:00:27:00:49:4d` | keeps only ARP, or only one card's frames |

On a switch, a machine only sees its own frames, and broadcasts. Check it: Afi listens while Sèna talks to Codjo.

@labo switch vue=reseau node=pc3 titre="What a machine sees on a switch"
pc3: tcpdump -e -n & => Afi starts listening
pc1: ping -c 2 192.168.0.2 => Sèna talks to Codjo
pc3: ip -s link show eth0 => Afi's counters: very few frames received

Afi only saw Sèna's ARP question go by, sent to everyone. The rest of the conversation never reached her: the switch sent her nothing else.

ii [Wireshark] On your real machine, the graphical tool **Wireshark** does the same as tcpdump, with a window where each frame unfolds field by field. It's free, for Linux, Windows and macOS. Naturally, you only use it on a network that's yours, or with the permission of whoever runs it.

## Decoding a frame by hand

Here, in hexadecimal, is a frame Koffi really sent, just as it went down the cable (without the preamble and without the final check):

```
ff ff ff ff ff ff  08 00 27 00 49 4d  08 06
00 01 08 00 06 04 00 01  08 00 27 00 49 4d  c0 a8 00 01
00 00 00 00 00 00  c0 a8 00 02
```

With what you know, you can already read the first line:

@bande ff:ff:ff:ff:ff:ff:2 | 08:00:27:00:49:4d:2 | 0806:2 | The rest: an ARP message:3

| Bytes | Value | What it means |
|---|---|---|
| 1 to 6 | `ff ff ff ff ff ff` | Recipient: everyone. It's a broadcast. |
| 7 to 12 | `08 00 27 00 49 4d` | Sender: Koffi's card (OUI `08:00:27`, a VirtualBox virtual machine) |
| 13 and 14 | `08 06` | Type: what follows is an **ARP** message |

And the rest? That's the ARP message itself, which you'll learn to read in level 2. But you can already spot things in it: Koffi's MAC address appears a second time, and the bytes `c0 a8 00 01` and `c0 a8 00 02`, converted to decimal, give `192.168.0.1` and `192.168.0.2`. Koffi is asking the whole network: "Who has address 192.168.0.2? Reply to 192.168.0.1."

Your turn. Ama (`08:00:27:00:68:8a`) replies to Koffi. Write the first 14 bytes of her frame: recipient, sender, type.

ii [Solution] `08 00 27 00 49 4d` (Koffi, and only him: Ama now knows his address, so the reply isn't a broadcast), then `08 00 27 00 68 8a` (Ama), then `08 06` (ARP again). Check with the "The frame, byte by byte" lab from the lesson on the Ethernet frame, or with `tcpdump -e -n` on Koffi.

## End-of-level exercises

Five little exercises to check the whole level has sunk in. Have a go before reading the solution.

**1. Conversions.** Write 172 in binary, then `0xa8` in decimal.

ii [Solution] 172 = 128 + 32 + 8 + 4, so `1010 1100`. And `0xa8` = 10 × 16 + 8 = 168. You'll recognise the start of a well-known private address: 192.168…

**2. The right address.** Of `3c:22:fb:10:00:01`, `33:33:00:00:00:01` and `72:9e:01:aa:bc:12`, which is a group address, which was chosen locally, and which comes from a manufacturer?

ii [Solution] `33:33:…` is a group address (IPv6 multicast): the first byte, 0x33, is odd. `72:…` was chosen locally: its second digit is a 2. `3c:22:fb:…` comes from a manufacturer: first byte even, second digit not 2, 6, a or e.

**3. The amnesiac switch.** A switch has just restarted. Kodjo sends a frame to Akouvi, then Akouvi replies. How many ports received the first frame? And the reply?

ii [Solution] The first goes out of every port except Kodjo's, since the switch doesn't know Akouvi yet. The reply only goes to Kodjo, whom the switch has just learnt.

**4. The neighbourhood.** Your box broadcasts on 2.4 GHz, channel 3. Your neighbours are on 1, 6 and 11. What do you recommend?

ii [Solution] Move to 1, 6 or 11, whichever is least crowded. On channel 3, the box overlaps both channels 1 and 6 and gets jammed by both.

**5. The storm.** After some rearranging, nothing works in the office any more, and the switch's lights are blinking non-stop. What's the first thing to look for?

ii [Solution] A loop: a cable connecting two ports of the same switch, or two switches connected to each other twice, without spanning tree. Unplug the last cable added.

## Level project: the shared flat

Four flatmates share a flat, a box **Sô** and a switch **Ganhi** in the living room. Tonight, nothing's right: Yao's console has stopped working, Afiavi has just moved in and has no Wi-Fi, and someone has plugged in a camera bought online that nobody knows the origin of. It's up to you to put things in order, with everything you've learnt in level 1.

@tp coloc

@quiz
? Which Linux command shows the speed a card agreed on with the switch?
- `ip route`
+ `ethtool eth0`
- `ip neigh`
= `ethtool` gives the speed, the duplex, and whether a cable is detected.
? On a switch, Afi runs `tcpdump`. Sèna and Codjo are chatting. What does Afi see?
- The whole conversation
+ Only the broadcasts, like the initial ARP question
- Nothing at all
= The switch only sends Afi what's meant for her, plus the frames meant for everyone.
? In a frame, bytes 13 and 14 are `08 00`. What is it carrying?
+ An IPv4 packet
- An ARP message
- An IPv6 packet
= 0x0800 announces IPv4, 0x0806 ARP, 0x86dd IPv6.
? You changed a Linux machine's MAC address with `ip link set`. What happens on reboot?
- The new address is kept forever
+ The card goes back to its original address
- The card stops working
= Settings made with `ip` aren't saved. To keep them, go through NetworkManager or the system configuration.

@projet titre="The shared flat" questions=4 tp=coloc
