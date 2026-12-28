# Welcome aboard

résumé: What you'll be able to do by the end of the course, how a lesson works, and your very first network command.

While this page was loading, your device talked to a good dozen machines. It asked a directory for a server's address, knocked on that server's door, agreed on a secret code so nobody could read the conversation, then asked for the page, piece by piece. All of it in under a second, without you seeing a thing.

This course is about seeing all of that.

## What you're going to learn

To begin with, all you need is to know how to switch a computer on. By the end, you'll be able to:

- explain what happens, step by step, between the moment you press Enter and the moment the page appears;
- install and set up the network of a home or a small business: cables, Wi-Fi, addresses, VLANs;
- run the services that keep the Internet alive: handing out addresses, domain names, websites over HTTPS, email;
- protect a network with a firewall, connect it to another one through a VPN, and spot an attack;
- troubleshoot methodically, instead of restarting the router and crossing your fingers;
- find your way around today's networks: IPv6, Wi-Fi 7, HTTP/3, containers, cloud.

Whether you're aiming for a job (systems and network administrator, developer, cybersecurity, cloud), an exam, or simply an end to family arguments about the Wi-Fi that "isn't working", you're in the right place.

## How a lesson works

The course is a **path**: seven levels, from the very first step to the final project, and inside each level, **lessons** of 20 to 90 minutes. They follow one another in order, and each one builds on the ones before.

A lesson always has the same shape:

1. **At the top, the objectives.** What you'll be able to do when you finish. No surprises.
2. **The explanation**, with diagrams that unfold step by step. You go at your own pace and can step back whenever you like.
3. **Practice**, once you have something to practise on: a simulated network with real terminals, where you type the commands yourself.
4. **The lesson project**: questions and hands-on tasks that are checked automatically. Pass it and you get a star in the table of contents.

Each level also ends with a bigger project that pulls together everything you've just learned.

ii [The right pace] Three lessons a week is ideal: enough not to forget, few enough to digest. At that pace, you'll get through the whole thing in about four months. Nothing stops you going faster, but one lesson properly understood is worth more than three skimmed.

## The simulator

To understand a network, you need to see it working. On a real machine, though, you see almost nothing: one command, one line of output, and that's it. Here, every lesson that needs one contains a **simulated network**: machines, cables, switches, routers, a home router, and a terminal for each machine.

It isn't a cartoon. The machines build real frames, byte by byte, and follow the real rules of the protocols. If you get an address wrong, the packet really does get lost. And since everything happens inside your browser, nothing leaves your computer: break whatever you like, the reset button is there for exactly that.

Try it right now. Click the suggested command, or type it into the terminal yourself and press Enter.

@labo deux vue=coupe titre="Your first network"
koffi: ping -c 1 192.168.0.2 => "Are you there?", just once

Don't try to understand everything. Just watch the message go down inside the first machine, cross the cable, then climb back up inside the second one. Then the reply makes the return trip, and a line appears in the terminal.

That line has a story of its own. Click on it when it carries the **?** mark: the simulator explains each piece of it, and where it comes from. By the end of the course you won't need that any more. For now, make the most of it.

### Finding your way around the simulator

- The tabs on the right show the same command from different angles: **Step by step** tells it in pictures, **Cutaway** shows the inside of the machines, **Network** the map, **Timeline** the conversation over time, **Frame** the bytes, **Story** the steps in sentences.
- The playback bar slows down, pauses, and moves one step forward or back.
- The **Expert** setting adds the technical details. Leave it off at first.
- Each layer of the network has its own colour, the same everywhere in the course. You'll soon see what a layer is.

And if you feel like playing freely, the **Sandbox** (in the top menu) lets you pick from about thirty networks, with no instructions and no grades.

## The boxes

Three kinds of boxes come back throughout the course:

ii A useful extra, an order of magnitude, a tip.

!! A classic trap, or a mistake everybody makes at least once.

ee [Then / now] A technique that has changed. We keep the old one when it helps you understand, or when you're still likely to come across it, and we show what replaced it.

## Lesson project

Your first project only takes a few commands, but there's a lot hidden in them. The exercise below guides you step by step. Each step validates itself as soon as the network is really in the requested state: it doesn't matter how you get there.

@tp premiers-pas

@projet titre="Your first steps" tp=premiers-pas
