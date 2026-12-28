# Subnetting

résumé: Your company gets a block of addresses. It's up to you to share it out between departments, without waste and without two networks treading on each other, and then to do it all in your head.

In the previous lesson, every network already had its address and mask. In real life, you're the one who chooses them. A company receives (or sets aside) a block, for example `10.0.0.0/21`, and has to share it out: a network for accounts, one for the workshop, one for guests, one for the cameras… Remember VLANs: each one will need its own IP network.

Subnetting correctly means meeting three constraints at once:

1. each subnet must be big enough for its machines;
2. two subnets must **never overlap**: the same address can't belong to two networks;
3. each subnet must **start in the right place**, or it simply doesn't exist.

The third is the one that trips everybody up. Let's take it slowly.

## How many addresses for how many machines?

A subnet always contains a **power of 2** addresses: 4, 8, 16, 32, 64, 128, 256, 512… That's the price for the boundary between network part and host part falling on a bit. And two addresses have to be taken away: the network address and the broadcast address. Don't forget the router either, which takes an address in every network.

The method: for _N_ machines, find the smallest power of 2 that's at least **N + 2**.

| Machines to fit (router included) | Addresses needed | Block size | Mask |
|---|---|---|---|
| up to 2 | 4 | 4 | /30 |
| up to 14 | 16 | 16 | /28 |
| up to 30 | 32 | 32 | /27 |
| up to 62 | 64 | 64 | /26 |
| up to 126 | 128 | 128 | /25 |
| up to 254 | 256 | 256 | /24 |
| up to 510 | 512 | 512 | /23 |
| up to 1,022 | 1,024 | 1,024 | /22 |

The mask follows from the size: a block of 2ⁿ addresses has an _n_-bit host part, so a mask of /(32 − _n_). 64 = 2⁶, so /26.

!! [Plan big] Companies grow. A network that's 95% full on the day it's installed will be full in six months, and changing the addressing plan means reconfiguring everyone. Allow at least a third extra, and prefer a /24 you'll never fill to a /26 that's too tight.

## The golden rule: start in the right place

A subnet of size _S_ **always starts at a multiple of _S_**, counting from the start of the range.

Why? Because the network address must have its whole host part at 0. So a block of 64 addresses (a 6-bit host part) can only start where the last 6 bits are 0: at .0, .64, .128 or .192. `192.168.1.100/26` isn't a network address: a machine doing the calculation will find that this address's network actually starts at `192.168.1.64`.

| Size | Possible starts within a byte |
|---|---|
| 128 (/25) | 0, 128 |
| 64 (/26) | 0, 64, 128, 192 |
| 32 (/27) | 0, 32, 64, 96, 128… |
| 16 (/28) | 0, 16, 32, 48… |

## The method: largest to smallest

Here's the method that works every time:

1. work out each subnet's block size;
2. **sort them from largest to smallest**;
3. place the first at the start of the range, the next one right after it, and so on.

The sorting does all the work: when the big blocks go first, the end of each block necessarily lands on a multiple of the size of the smaller ones that follow. Alignment is guaranteed, with no calculation.

An example. The company has `10.0.0.0/21`, that is 2,048 addresses, from `10.0.0.0` to `10.0.7.255`. It needs:

- the workshop: 900 machines, so a block of 1,024 (/22);
- sales: 200 machines, so a block of 256 (/24);
- management: 20 machines, so a block of 32 (/27).

Place them in order: the workshop at `10.0.0.0/22` (up to `10.0.3.255`), sales right after at `10.0.4.0/24`, management at `10.0.5.0/27`. There's room left for later, from `10.0.5.32` to `10.0.7.255`.

Drag the networks around, add some, and see what happens when the rule isn't respected:

@anim decoupe base=10.0.0.0 p=21 jeux="Workshop:22:0,Sales:24:1024,Management:27:1280"

### When things are badly placed

Here's another company, which received `192.168.164.0/23` and placed its networks in the order they were asked for: first sales, then management, then the secretaries. The result: the secretaries, a block of 128, were placed right after management, at an address that isn't a multiple of 128. Their real network spills over onto someone else's.

@anim decoupe base=192.168.164.0 p=23 jeux="Sales:24:0,Management:28:256,Secretaries:25:272" titre="The secretaries overlap someone"

Press "Sort from largest to smallest": everything fits, with no overlap.

## Doing it in your head: the magic number

With a little practice, you no longer need binary. The secret fits in one number, the **magic number**:

1. find **the byte where the mask's boundary falls** (for a /20, it's the third: `255.255.240.0`);
2. work out **256 minus the mask's value in that byte**: 256 − 240 = **16**. That's the magic number;
3. in that byte, networks start at every multiple of the magic number: 0, 16, 32, 48, 64…

To find the network of `172.16.37.9/20`, look for which block of 16 contains 37: between 32 and 48. So the network is `172.16.32.0` and the broadcast `172.16.47.255` (the next block, minus one). Exactly what binary gave, in two seconds.

Two easy cases to remember: when the boundary falls between two bytes (/8, /16, /24), there's nothing to calculate; and for the last byte, the magic number is simply the block size (/26: 256 − 192 = 64).

Try the method on your own addresses:

@anim magique

## Exercises galore

Nothing beats practice. Choose a kind of exercise; the addresses are drawn at random each time, and the correction explains the method in detail.

@anim exos

## A real addressing plan

In a company, subnetting isn't just a calculation: it's a document everyone refers to for years. A few professional habits:

- **a readable convention**: for example `10.<site>.<VLAN>.0/24`. Without even opening the document, `10.2.30.0/24` is then site 2, VLAN 30. It wastes addresses, but in private space you have millions;
- **avoid `192.168.0.0/24` and `192.168.1.0/24`** at the office: they're the networks most home boxes use. The day an employee connects through a VPN from home, both networks have the same address, and nothing works any more;
- **small blocks to link routers**: a /31 (or a /30) per link is enough;
- **an up-to-date table**, or better, an address management tool (known as IPAM, like the free software NetBox), saying which network is used for what and which address is given to whom.

| Network | VLAN | Use | Gateway |
|---|---|---|---|
| `10.1.10.0/24` | 10 | Accounts | `10.1.10.1` |
| `10.1.20.0/24` | 20 | Workshop | `10.1.20.1` |
| `10.1.30.0/24` | 30 | Guests (Wi-Fi) | `10.1.30.1` |
| `10.1.40.0/24` | 40 | Cameras and connected devices | `10.1.40.1` |
| `10.1.99.0/24` | 99 | Managing switches and access points | `10.1.99.1` |
| `10.1.255.0/31` | — | Link between the site's router and head office's | — |

### The other way round: grouping

Subnetting also helps you **group**. The networks `10.1.0.0/24`, `10.1.1.0/24`, `10.1.2.0/24` and `10.1.3.0/24` follow one another and together form an aligned block of 1,024 addresses: `10.1.0.0/22`. A distant router needs just that one line to reach all four. That's **route aggregation** (or summarisation), and it's thanks to it that Internet routers have "only" a million lines, not billions. You'll come back to it in the lesson on routing.

## Key points

- A subnet contains a power of 2 addresses; you need at least N + 2 for N machines.
- A subnet of size S always starts at a multiple of S.
- The safe method: sort from largest to smallest, then place one after another.
- The magic number (256 minus the mask byte where the boundary falls) gives network starts without going through binary.
- A good addressing plan is readable, leaves room, and is documented.

## Lesson project

Put two machines in the right subnet, then move one of them. And practise until you get eight exercises right first time.

@tp plan

@quiz
? How many addresses do you need to set aside for a network of 50 machines (router included)?
- 50
- 52
+ 64
= You need 52 addresses (50, plus network and broadcast). The next power of 2 is 64, so a /26.
? Is `192.168.1.96/27` a valid network address?
+ Yes, 96 is a multiple of 32
- No, it would have to be 192.168.1.64
- No, a /27 always starts at .0
= A block of 32 starts at 0, 32, 64, 96, 128… 96 is fine.
? What is the magic number for a /21 mask?
- 4
+ 8
- 21
= /21 is 255.255.248.0. The boundary falls in the third byte: 256 − 248 = 8.
? Which network is `10.0.77.5/21` in?
- 10.0.64.0/21
+ 10.0.72.0/21
- 10.0.77.0/21
= The blocks of 8 in the third byte: 64, 72, 80… 77 is between 72 and 80.
? Why place the biggest subnets first?
- Because they're more important
+ So that each following network automatically starts on a multiple of its size
- To save broadcast addresses
= Big blocks always end on a boundary that smaller ones can use as is.

@projet titre="Subnetting without treading on toes" questions=4 tp=plan defis=exos:8
