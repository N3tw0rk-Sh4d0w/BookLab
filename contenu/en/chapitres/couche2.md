# MAC addresses

résumé: Every network card has a 48-bit name. Learn to read it in binary and hexadecimal, to recognise its manufacturer, and to understand why your phone changes it on every Wi-Fi network.

At layer 1, a signal sent through a hub or through the air reaches everyone. That's fine for carrying, but it doesn't say **who** the message is for. Picture a classroom where every pupil receives every note passed around: you'd at least have to write the recipient's name on the folded paper.

That's layer 2's first job: giving every network card a name, so it knows whether a message is for it. That name is called the **MAC address** (_Media Access Control_), and it's only used on the local network, between directly connected devices.

## One address per card, not per machine

A MAC address belongs to the **network card**, not to the computer. A laptop often has a Wi-Fi card, an Ethernet card and a Bluetooth chip: three addresses. A server can have eight. Your box has one per port and per radio.

At the factory, every card gets an address written into its chip, sometimes called the **hardware address** or the "burned-in" address. It's **48 bits** long, that is **6 bytes**, and it's usually written like this:

```
08:00:27:3a:9f:c1
```

To read it, you first need to know how to count like a machine. Don't worry: it's simpler than it looks, and it'll come in handy all through the course, for IP addresses and masks.

## Counting like a computer

### Binary

We count in **base 10**: ten digits, 0 to 9. When we go past 9, we add a column on the left, the tens, then the hundreds. Each column is worth ten times the one before.

A computer counts in **base 2**: only two digits, 0 and 1, called **bits**. Each column is worth **twice** the one before: 1, 2, 4, 8, 16, 32, 64, 128… To read a binary number, add up the columns that have a 1.

```
  128  64  32  16   8   4   2   1
    0   0   1   0   1   1   0   1    =  32 + 8 + 4 + 1  =  45
```

A group of 8 bits is called a **byte** (network people also say **octet**). With 8 columns, the largest possible value is 128 + 64 + 32 + 16 + 8 + 4 + 2 + 1 = **255**. So a byte goes from 0 to 255: 256 values. Remember those two numbers, you'll run into them everywhere.

Click the boxes to switch bits on or off, or type a number and ask for the step-by-step: the animation shows you the method for going from decimal to binary.

@anim binaire

The step-by-step method, worth remembering: start from the largest column, 128. If it "fits" into the number, write a 1 and subtract it; otherwise write a 0. Move to the next column and repeat, down to 1.

### Hexadecimal

Binary is perfect for machines but tiresome to read: `00001000 00000000 00100111 00111010 10011111 11000001` is the address from earlier. So we use a more compact notation, **base 16**, or **hexadecimal**. It needs sixteen digits: take 0 to 9, then carry on with the letters a to f.

| Decimal | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Hexadecimal | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | a | b | c | d | e | f |
| Binary | 0000 | 0001 | 0010 | 0011 | 0100 | 0101 | 0110 | 0111 | 1000 | 1001 | 1010 | 1011 | 1100 | 1101 | 1110 | 1111 |

Hexadecimal's great advantage: **one hexadecimal digit is exactly 4 bits**. So a byte is always written with two hexadecimal digits, from `00` to `ff`. To convert, cut the byte into two 4-bit halves and look each half up in the table:

```
  1001 1111   →   9  f   →   9f   →   9 × 16 + 15  =  159
```

ii [Spotting hexadecimal] So that nobody confuses `10` (ten) with `10` (sixteen), programmers often write `0x10` for hexadecimal. You'll also see `0x0800` in frames, and `0x6` in some settings.

## Reading a MAC address

A MAC address, then, is six bytes, written in hexadecimal and separated by colons. It splits into two halves:

- the **first three bytes** identify the manufacturer. They're called the **OUI** (_Organizationally Unique Identifier_). The IEEE hands them out, for a fee, to each manufacturer: `08:00:27` belongs to VirtualBox, `b8:27:eb` to the Raspberry Pi Foundation, `00:00:0c` to Cisco. Big manufacturers own hundreds of them;
- the **last three** are a serial number, chosen by the manufacturer so that no two of its cards ever have the same address.

Depending on the system, the notation changes, but the address is the same:

| System | Notation |
|---|---|
| Linux, macOS | `08:00:27:3a:9f:c1` |
| Windows | `08-00-27-3A-9F-C1` |
| Cisco equipment | `0800.273a.9fc1` |

The first byte hides two special bits, the two rightmost ones:

- the last bit says whether the address means **a single card** (0) or **a group** (1);
- the one before it says whether the address was **assigned by the manufacturer** (0) or **chosen locally** (1), by a system, an administrator or a piece of software.

Tip: if the **second digit** of an address is 2, 6, a or e, the address was chosen locally. You'll see that's very common nowadays.

Type an address, or try the examples:

@anim mac

## To one, to a group, to everyone

A network card receives plenty of frames that have nothing to do with it. It looks at the destination address, and keeps the frame in only three cases.

| Type | Destination | Who keeps it | Example |
|---|---|---|---|
| **Unicast** | the address of a single card | that card only | nearly all traffic |
| **Multicast** | a group address | the cards that have joined that group | `01:00:5e:…` for IPv4 groups, `33:33:…` for IPv6, `01:80:c2:00:00:00` for spanning tree |
| **Broadcast** | `ff:ff:ff:ff:ff:ff` | every card on the local network | "Who has IP address 192.168.0.2?" (ARP), "Is there a DHCP server?" |

The **broadcast** address is simply the address with all 48 bits set to 1. It's used when you don't yet know who to talk to, and it stops at the edge of the local network: a router never lets it through.

## Your phone changes its address

The MAC address was meant to be unique and fixed. That's exactly the problem. A phone searching for Wi-Fi networks regularly calls out its MAC address. For years, shops, stations and shopping centres installed sensors to follow visitors from one aisle to the next, from one day to the next, thanks to that address.

So since the early 2020s, Android, iOS, Windows and most Linux systems use **random MAC addresses**:

- while searching for networks, the address changes very often;
- for each known Wi-Fi network, the system makes up a **different** address and keeps it, so the box recognises the device from one visit to the next. Some systems even renew it regularly, every 24 hours or at each connection.

These addresses are "locally chosen": their second digit is 2, 6, a or e. On your box's screen, in the device list, you'll surely find addresses like `a6:3f:…` or `da:91:…` with no known manufacturer: that's them.

!! [What this changes] Parental controls or an address reservation on the box that rely on the MAC address can stop working when the phone changes it. In the phone's Wi-Fi settings you can, for a given network, go back to the device's own address (the "private address" option on iPhone, "device MAC" on Android).

xx [MAC address filtering] Some boxes offer to accept only authorised MAC addresses. It isn't security: addresses travel in clear text, and anyone can note one down and copy it onto their own card with a single command. Only a good WPA3 password protects your Wi-Fi.

## In practice

Here are three machines, **Sèna**, **Codjo** and **Afi**, connected by a switch. Look at their addresses, then change Sèna's and check that Codjo sees the new one.

@labo switch vue=trame node=pc1 titre="Reading and changing a MAC address"
pc1: ip link show eth0 => the card's address, on the link/ether line
pc1: ping -c 1 192.168.0.2 => Sèna talks to Codjo: in the Frame view, look at the addresses on each frame
pc2: ip neigh => Codjo has remembered Sèna's MAC address
pc1: sudo ip link set dev eth0 address 02:42:ac:11:00:07 => we make up a local address (second digit: 2)
pc1: ping -c 1 192.168.0.3 => Sèna talks to Afi with her new address
pc3: ip neigh => Afi only knows the new one

In the **Frame** view, every frame starts with two MAC addresses: the recipient's, then the sender's. The very first is sent to `ff:ff:ff:ff:ff:ff`: Sèna doesn't yet know which card holds Codjo's IP address, so she asks everyone. That's the ARP protocol, which you'll study in level 2.

### And on your real machine?

| System | See your MAC addresses | Change an address |
|---|---|---|
| Linux | `ip link` | `sudo ip link set dev eth0 address 02:…` (lost on reboot); with NetworkManager, the connection's "cloned MAC" setting |
| Windows | `getmac` or `ipconfig /all` (the "Physical Address" line) | Device Manager, the card's advanced properties, "Network Address"; for Wi-Fi, "random hardware addresses" in the settings |
| macOS | `ifconfig en0 ether` | each network's "private Wi-Fi address" setting |
| Android, iPhone | Settings, About, or the Wi-Fi network's details | each network's "private address" or "randomised MAC" option |

To find an address's manufacturer, look up its first three bytes in the IEEE's public list, or on an OUI lookup site.

## Key points

- A MAC address identifies a network card on the local network. It's 48 bits, or 6 bytes.
- In binary, each column is worth double the one before; a byte goes from 0 to 255. One hexadecimal digit is 4 bits; a byte is written with two.
- The first three bytes name the manufacturer (the OUI), the last three are a serial number.
- Unicast for one card, multicast for a group, broadcast (`ff:ff:ff:ff:ff:ff`) for the whole local network.
- Phones and computers use random addresses, different for each Wi-Fi network: second digit 2, 6, a or e.
- A MAC address can be changed with one command: it's neither proof of identity nor protection.

## Lesson project

Find the MAC addresses on this little network, then watch them travel inside frames with tcpdump.

@tp mac

@quiz
? What is the binary byte 1100 0000 in decimal?
- 96
+ 192
- 200
= 128 + 64 = 192. You'll see that number often in IP addresses.
? How many bytes are there in a MAC address?
- 4
+ 6
- 8
= 48 bits, written as six pairs of hexadecimal digits, like 08:00:27:3a:9f:c1.
? What do the first three bytes of a factory-assigned MAC address identify?
+ The card's manufacturer
- The machine's country
- The IP network
= That's the OUI, given to each manufacturer by the IEEE. The next three bytes are a serial number.
? In your box's list, a phone shows up with the address `da:91:4e:07:2b:10`. What do you conclude?
- It's a hacker
+ It's a random address the phone chose for this network
- The card is broken
= The second digit is an a: the "locally chosen" bit is set to 1. It's the phone protecting your privacy.
? A frame is sent to `ff:ff:ff:ff:ff:ff`. Who reads it?
- Only the box
+ Every card on the local network
- Every machine on the Internet
= It's the broadcast address. Routers don't pass it on: it stays inside the local network.
? Why doesn't MAC address filtering protect a Wi-Fi network?
- Because MAC addresses are too long
+ Because you can read an authorised address and copy it onto your card
- Because Wi-Fi doesn't use MAC addresses
= Addresses travel in clear text and can be changed with one command. Only WPA2 or WPA3 encryption protects you.

@projet titre="MAC addresses for real" questions=5 tp=mac
