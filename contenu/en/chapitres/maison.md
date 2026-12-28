# Your home network

résumé: Router box, Wi-Fi, phones, TV, smart bulbs: who does what in your home, and how to see it from your own machine.

Count them up. The phones in the house, the laptop, the TV, the games console, maybe a speaker that listens for your orders, a printer, a camera, a watch, a bulb that changes colour… In plenty of homes you easily get past ten connected devices. They all talk at once, usually without anyone noticing.

Together they form a **network**. Before we go off exploring the Internet, let's take a tour of the house.

## What is a network?

A network is a set of devices **connected to each other** (by cables, by radio waves, by light in a fibre) that **exchange messages following shared rules**. No link, no network. No rules, no network either: two connected machines that don't speak the same language have nothing to say to each other.

Your home has its own little network, called a **local network**, or **LAN** (_Local Area Network_). It has a very clear border: the router box your provider gave you. On one side, your devices, talking among themselves. On the other side, the provider, then the rest of the world.

And the Internet? It's simply all of these networks joined together: yours, your neighbour's, your school's, a video site's, a bank's. Tens of thousands of networks that agree to pass on each other's messages. We'll come back to that in the next lesson.

## A tour of the house

The devices in your home don't all play the same part.

- **The clients.** Phone, computer, TV, console: they ask for things (a page, a video, an online game) and display the answer. They're the ones you actually use.
- **The smart devices.** Speaker, camera, thermostat, plug, bulb: small devices that often talk to a server at their manufacturer's, even when you haven't asked them anything.
- **The router box.** The conductor of the orchestra. We'll take a close look at it.
- **Sometimes, reinforcements.** A repeater or extra Wi-Fi access points to cover the whole house (a _mesh_ system), a small switch for more sockets, or adapters that carry the network over the electrical wiring (powerline).

Your home may also have a **printer** or a **NAS** (a shared disk): these receive requests from the other devices. In their small way, they act as **servers**.

ii [Client, server] A client asks, a server answers. It has nothing to do with size: your phone becomes a server when it shares its connection, and a huge data-centre computer is a client when it downloads an update. We'll come back to this in level 3.

## The router box, a Swiss army knife

A home router looks like a plain box with a few lights. In reality it hides at least five different devices, which businesses buy separately.

| The job | What it does in your home | You'll study it in |
|---|---|---|
| **Modem** | Translates the provider's signal (light in the fibre, an electrical signal on the phone line, 4G or 5G radio waves) into messages your devices understand | Level 1 |
| **Switch** | Connects the devices plugged into the sockets at the back | Level 1 |
| **Wi-Fi access point** | Connects the wireless devices | Level 1 |
| **Router** | Passes messages between the home and the Internet, in both directions | Level 2 |
| **DHCP server** | Gives an address to every device that arrives, without you having to set anything | Level 4 |
| **DNS relay** | Translates names like `www.wikipedia.org` into addresses, or passes the question further on | Level 4 |
| **Firewall and NAT** | Shares the home's address among all the devices, and blocks uninvited visitors | Levels 3 and 5 |

Add the landline phone and the TV, which today also go over the Internet, and you understand why the whole house stops when the box restarts.

!! When "the Internet isn't working", the fault isn't always where you think. The Wi-Fi can be fine while the modem has lost the line; the line can be fine while the name server has stopped answering. This whole course will teach you to work out **which** of these jobs has failed.

## Two kinds of address

For a message to arrive, it needs an address, just like a letter. Your network uses two kinds.

Inside the home, the box hands out **private addresses**. They often look like `192.168.1.23` or `192.168.0.50`. Your neighbour has exactly the same ones at home, and that's not a problem: these addresses never leave the house.

Towards the outside world, the whole household shows up with the box's **public address**, one single address for every device. The box remembers who asked for what, so it can send each reply back to the right device. With some providers, especially on mobile networks, even that public address is shared between several customers.

This sharing exists because the old generation of addresses, **IPv4**, had nearly all been handed out by the early 2010s. The new generation, **IPv6**, offers so many that every device can have its own, visible from anywhere in the world. Your box probably already hands them out: with many providers, a large share of traffic now goes over IPv6 without anyone noticing.

ii IPv6 addresses are long: `2a01:e0a:1f3:4c50::23`. Don't worry, a whole lesson is devoted to them in level 2.

## Seeing all this from your machine

Enough theory: let's read a machine's network ID card. Here is a simulated home, with a Linux PC, a Windows PC and a router box connected to the Internet. Click on the commands, one at a time.

@labo maison vue=reseau node=moi titre="The house, seen from inside"
moi: ip -br a => the address of each network card, short version
moi: ip route => which way messages go out
moi: cat /etc/resolv.conf => who translates names into addresses
win: ipconfig => the same information, on the Windows side
moi: ping -c 1 192.168.0.254 => is the box there?

What should you read in all that?

- **`ip -br a`** lists the network cards. `lo` is an imaginary card that lets the machine talk to itself. `eth0` is the real card, and you can read its address: `192.168.0.50`. The other address, starting with `fe80::`, is an IPv6 address the card gives itself.
- **`ip route`** says which way messages leave. The line `default via 192.168.0.254` means: "for anything that isn't inside the house, go through the box". The box is called the **default gateway**.
- **`/etc/resolv.conf`** gives the server to ask for the address behind a name. Here again, it's the box.
- **`ipconfig`**, on Windows, gathers everything: the IPv4 address, the mask (we'll see what it's for), and the default gateway.

Click on the lines marked **?** in the terminal: the simulator tells you where each piece of information comes from.

### And on your real machine?

The same commands work at home:

| System | To see the address | To see the gateway |
|---|---|---|
| Linux | `ip a` | `ip route` |
| Windows (Command Prompt or PowerShell) | `ipconfig` | `ipconfig` |
| macOS | `ipconfig getifaddr en0` | `route -n get default` |
| Android, iPhone | Settings, Wi-Fi, then the connected network | same place |

Compare with the simulator: you'll probably find a private address starting with `192.168…` or `10…`, and the box as the gateway.

ee [Then / now] For a long time, Linux used `ifconfig` and `route`. Those commands still exist, but most systems no longer install them by default, and they ignore part of what the system can do. Their replacement, `ip`, does everything, and it's the one we'll use.

## Cable or Wi-Fi?

Your computer can join the network by cable or over Wi-Fi. For addresses and for the Internet, the result is the same. The difference is in the quality of the link:

- a **cable** is stable, fast, and nobody shares it with you: it's the choice for consoles, desktop computers and anything that needs to respond quickly;
- **Wi-Fi** is convenient, but the air is shared between all the devices, and between you and your neighbours. Walls, distance and the microwave all get involved.

@photo prise-box | An Ethernet cable plugged into one of the numbered sockets on a router box

Level 1 will explain why, and how to get the best out of both.

## Key points

- A network is a set of connected devices exchanging messages according to shared rules.
- The home forms a local network; the Internet is all the networks joined together.
- The box does several jobs at once: modem, switch, Wi-Fi, router, DHCP, DNS relay, firewall.
- Inside, private addresses; outside, the box's public address. With IPv6, every device can have its own public address.
- `ip a`, `ip route` and `ipconfig` give a machine's network ID card.

## Lesson project

Take stock of the simulated house, on Linux and then on Windows. Then answer the questions.

@tp inventaire

@quiz
? Which of the box's jobs gives your phone an address when it joins the Wi-Fi?
- The modem
+ The DHCP server
- The DNS relay
= DHCP hands out addresses. The modem only talks to the provider.
? Your neighbour also has the address 192.168.1.23 at home. Is that a problem?
- Yes, two machines can't have the same address
+ No, these are private addresses: they never leave each home
- Yes, but only if they have the same provider
= Towards the Internet, each home shows up with its own box's public address.
? In the output of `ip route`, what does "default via 192.168.0.254" mean?
- That the machine's address is 192.168.0.254
+ That anything not staying inside the house goes through the box
- That Wi-Fi is turned off
= It's the default gateway, the way out of the local network.
? Why does an online game often run better over a cable than over Wi-Fi?
- The cable gives a different address
+ The air is shared and disturbed; the cable isn't
- Wi-Fi doesn't use the Internet
= With a cable, the link is stable and reserved for your machine: less waiting and fewer losses.
? Which command replaces `ifconfig` on Linux today?
- `ipconfig`
+ `ip`
- `netsh`
= `ipconfig` is the Windows command. On Linux, `ip a` and `ip route` do all the work.

@projet titre="Taking stock of the house" questions=4 tp=inventaire
