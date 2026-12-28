# Watching the network

résumé: "The Internet is slow" isn't a diagnosis. Measuring delay and throughput, finding where the delay appears, seeing who's filling the line, keeping a capture for Wireshark and reading a service's log: the method for getting from a complaint to a cause.

Monday, nine o'clock, at the market's office. Codjo opens the online accounting software and waits. The page eventually comes, but every click takes two or three seconds. Afi, on a video call with a supplier, gets a frozen picture one time in three. Nobody has changed anything since Friday. Edem gets the same message from everyone: "The Internet is slow."

It's very tempting to restart the router, then the other router, then the computers, hoping it goes away. Sometimes it does, by the way, and you'll never know why. This lesson takes the other path: **measure before you touch**. Each command that follows answers a precise question, and the answer tells you where to look next.

The office is small. Three computers (Codjo in accounts, Afi on online sales, Akouvi who photographs the products for the website), a switch, and **Couffo**, a small Debian router connecting it all to a 20 Mbit/s line.

!! [Before you start] This lesson builds on [ping and traceroute](#/livre/arp-icmp), on [TCP](#/livre/couche4) (windows, acknowledgements), on [NAT](#/livre/nat) and on [tcpdump](#/livre/pratique), which you've already come across several times.

## Slow, but slow how?

"Slow" covers two very different things, which people mix up all the time.

- **Delay** (or latency): the time a packet takes for the round trip. It's measured in milliseconds, with `ping`. It's what makes a web page hesitate before showing, a video call put voices out of step, an online game react late.
- **Throughput**: the amount of data getting through per second. It's measured in megabits per second. It's what makes a big file take two minutes or twenty.

A motorway makes a good picture. Throughput is the number of lanes; delay is how long one car takes for the journey. Adding lanes doesn't shorten the journey. And a jam at a toll booth lengthens everyone's journey, even for cars that have nothing to do with whoever caused it.

A web page needs dozens of round trips (DNS, the TCP connection, the TLS negotiation, then each file). So it suffers much more from bad delay than from average throughput. A download is the other way round.

### What Codjo sees

@labo bureau vue=echelle node=codjo titre="Putting numbers on slowness"
codjo: ping -c 4 www.reseau.fr => a round trip to a server on the Internet
codjo: ping -c 4 192.168.1.1 => the same to Couffo, the office router
codjo: mtr -r -c 5 -n www.reseau.fr => the delay, hop by hop
codjo: curl -so /dev/null -w 'DNS %{time_namelookup} s, connexion %{time_connect} s, premier octet %{time_starttransfer} s\n' https://www.reseau.fr/ => what that means for a real page (connexion = connection, premier octet = first byte)

More than 250 milliseconds to reach www.reseau.fr. A fixed line in good shape gives around twenty milliseconds for a server this close. The number doesn't yet say why, but it turns "it's slow" into a fact you can compare: before, after, elsewhere.

The ping to Couffo answers in less than a millisecond. So the office network, cables and switch included, has nothing to do with it. The problem lies further on.

`mtr` combines `traceroute` and `ping`: it queries each router on the path several times and averages the results. You read its report from top to bottom, looking for **the first line where the delay jumps**. Here, hop 1 (Couffo) is at 0.5 ms, and hop 2 (the Internet provider's first router) is already over 240 ms. The following hops add almost nothing. So all the delay builds up between Couffo and the provider: on the office line.

Finally, `curl -w` breaks down the loading of a page. Before the request can even be sent, there needs to be a DNS answer, then the connection opening, then the TLS negotiation: at 250 ms a round trip, more than a second has gone by before the page's first byte arrives.

ii [Reading mtr without getting it wrong] A router in the middle of the path showing losses or a huge delay, while the following ones are fine, isn't the culprit. Routers handle the packets they forward first, and answer probes when they have time, or not at all. Only what carries on to the last line counts. A loss that starts at hop 4 and is found at every following hop, on the other hand, is very real.

### The same office, on a normal day

To know what's abnormal, you need to know what normal looks like. Here are exactly the same measurements, on a morning when all was well.

@labo bureau opt=calme vue=echelle node=codjo titre="An uneventful morning"
codjo: ping -c 4 www.reseau.fr => around twenty milliseconds
codjo: mtr -r -c 5 -n www.reseau.fr => no jump: each hop adds a few milliseconds
codjo: curl -so /dev/null -w 'DNS %{time_namelookup} s, connexion %{time_connect} s, premier octet %{time_starttransfer} s\n' https://www.reseau.fr/ => the page arrives in a fraction of a second

Keep these numbers somewhere. In a real company, people write them down, or better, a monitoring tool measures them every minute and draws graphs. The day someone complains, you look at the graph and you know since when.

## A queue that overflows

This Monday, the line isn't broken: no packet is lost. But something is filling it. As soon as you try to send more through a line than it can carry, the extra packets queue up in the memory of the equipment placed before it. The longer the queue, the longer each packet waits. Codjo's packet is nothing special: it waits its turn, like everyone else.

@anim file

The phenomenon has a name: **bufferbloat**. Makers of routers and modems long used very long queues, so as never to lose a packet. But TCP, which always tries to send faster, only slows down when a packet is lost. With a huge queue, that loss comes very late, and meanwhile the queue stays permanently full. A single machine sending a big file is then enough to add hundreds of milliseconds to the whole office's traffic.

Notice where the queue is: in the operator's equipment that limits the line to 20 Mbit/s. That's why the jump appears just after Couffo in `mtr`.

## Measuring throughput

`ping` measures delay. For throughput, you have to send a lot of data and time it. Downloading a big file gives you an idea, but the result also depends on the server, the disk, the site. **iperf3** does the measurement properly: a server waits (`iperf3 -s`), a client sends it as much as it can for ten seconds, and each counts what got through. The www.reseau.fr server runs iperf3 all the time, as some Internet providers do for their customers.

@labo bureau vue=reseau node=codjo titre="iperf3, in both directions"
codjo: iperf3 -c www.reseau.fr -t 5 => Codjo sends: the upstream direction
codjo: iperf3 -c www.reseau.fr -t 5 -R => the server sends: the downstream direction
codjo: iperf3 -c www.reseau.fr -t 5 -u -b 5M => over UDP, at 5 Mbit/s
codjo: iperf3 -c www.reseau.fr -t 5 -u -b 30M => over UDP, more than the line can carry

Each line gives the interval, what was transferred, and the bitrate. Watch out for the units, which catch everyone out at least once.

- **Transfer** is in bytes, and iperf3 counts in base 1024: `1.13 MBytes` is 1.13 × 1,048,576 bytes.
- **Bitrate** is in bits per second, in base 1000: `9.49 Mbits/sec` is 9,490,000 bits per second.
- A byte is 8 bits. Internet providers always advertise bits (20 Mbit/s), browsers and download programs often show bytes (2.4 MB/s). It's the same thing.

The downstream direction gives almost 19 Mbit/s: the line's 20, minus the room taken by the Ethernet, IP and TCP headers. The upstream direction tops out at half that. Someone else is already sending, and TCP shares the line roughly fairly between the connections competing for it. The **Retr** column counts retransmitted segments: TCP loses them when the queue overflows, and that's how it knows it has reached the limit.

At the end, two totals: `sender`, what the client handed to TCP, and `receiver`, what actually arrived. It's the second that counts.

The two UDP tests show another side. At 5 Mbit/s, everything arrives. At 30 Mbit/s, more than one datagram in three is lost: UDP has no congestion control, it sends what it's asked to, and the line drops what it can't carry. During this test, incidentally, the upload that was filling the line is almost smothered: UDP doesn't give way.

!! [A measurement that gets in the way] For ten seconds, an iperf3 test saturates the line on purpose. The whole office suffers, and on a line billed by volume (on 4G, for example), it really uses up data. You don't run a throughput test in the middle of the day on a shared line without warning people, and never towards a server you aren't allowed to use.

## Who's filling the line?

The symptom is clear: someone is sending a lot to the Internet. Couffo sees all the office's traffic go by, so that's where to look.

@labo bureau vue=reseau node=couffo titre="Couffo's counters"
couffo: ip -s link show eth1 => the counters of the interface facing the line
couffo: sleep 10 => wait ten seconds…
couffo: ip -s link show eth1 => … and do it again
couffo: iftop -t -s 5 -n -i eth1 => who's talking to whom, on the line side
couffo: iftop -t -s 5 -n -i eth0 => and on the office side
couffo: conntrack -L -p tcp => the NAT table, connection by connection

The counters in `ip -s link` only ever go up from boot. A single reading tells you nothing, but two readings ten seconds apart give a throughput: the difference in the TX (bytes) line, multiplied by 8, divided by 10. Do the sum and you'll find about 19 Mbit/s going out. The line is full upstream, almost empty in the other direction. That's exactly what monitoring tools that draw traffic graphs do, continuously.

`iftop` goes further: it listens on the interface like tcpdump, but instead of showing each packet, it adds things up per pair of machines and ranks the pairs from most to least talkative. The arrow `=>` shows what the machine on the left sends, `<=` what it receives.

On the line side, `eth1`, a single pair takes up everything: 82.238.22.60, the office's public address, is sending nearly 20 Mbit/s to 203.0.113.30. But who, in the office? After NAT, every computer carries the same address. You have to listen on the other side of Couffo, on `eth0`, where each computer still has its own: **192.168.1.12**, Akouvi's computer.

`conntrack` confirms it: a single TCP connection to port 443 on 203.0.113.30, started from 192.168.1.12, and translated by NAT to 82.238.22.60.

ii [On a switch, you don't see everything] Couffo sees everything because it's on the path. Codjo's computer, however, would see nothing of Akouvi's traffic: a switch only sends each port what's meant for it. To watch other people's traffic from a machine placed alongside, managed switches offer **port mirroring** (*SPAN* at Cisco): everything going through one port is copied to another, where you plug in the listening machine.

## Keeping a record

The previous commands answer straight away, but leave nothing behind. When you want to study a problem calmly, show it to a colleague or attach it to a support request, you **save** the capture to a file.

@labo bureau vue=coupe node=couffo titre="A capture to take away"
couffo: tcpdump -n -c 200 -i eth0 -w /root/bureau.pcap => 200 frames, written to a file, nothing on screen
couffo: ls -l /root/bureau.pcap => the file
couffo: file /root/bureau.pcap => its format
couffo: tcpdump -n -r /root/bureau.pcap -c 5 => read it back, with each frame's time
couffo: tcpdump -n -r /root/bureau.pcap not host 192.168.1.12 => everything not involving Akouvi: nothing
couffo: wireshark /root/bureau.pcap => to open it in the real Wireshark

With `-w`, tcpdump no longer shows the packets: it writes them as they are, byte for byte, with the exact time they went by. The file is in **pcap** format, the one every analysis tool reads. `tcpdump -r` reads it back, accepting the same filters as live.

In the simulator, `wireshark` hands the file to your browser: it's a real pcap file, which you can open in **Wireshark** on your own computer. It's the best way to discover the tool, on a capture whose story you already know.

Wireshark shows the same packets as tcpdump, but in a window in three parts: the packet list, the detail of each header field by field (like this simulator's Frame view), and the raw bytes. Three menus are used all the time:

- **Statistics › Conversations**: the same ranking as iftop, but over the whole file;
- **Statistics › Protocol Hierarchy**: what share of the traffic is DNS, TLS, HTTP…;
- **Statistics › I/O Graphs**: throughput over time, to see when a problem starts.

Careful: Wireshark has two kinds of filter. The **capture filter**, tcpdump's (`host 192.168.1.12 and port 443`), decides what gets recorded. The **display filter**, specific to Wireshark, has another syntax (`ip.addr == 192.168.1.12 && tcp.port == 443`) and only hides lines of a file already recorded.

!! [A capture contains secrets] A pcap file contains everything that went by: addresses, site names, and in the clear everything that wasn't encrypted (passwords of old protocols, the content of HTTP pages, unencrypted emails). Treat it as a confidential document. And only capture on a network you're responsible for: listening to other people's traffic without permission is illegal almost everywhere.

## From the network to the program

We know which machine is sending, and where to. What's left is finding out **which program**, and why. Off to Akouvi's computer.

@labo bureau vue=coupe node=akouvi titre="On Akouvi's computer"
akouvi: ss -tnp => the connection to 203.0.113.30, and the program holding it
akouvi: ps aux => that program's full command line
akouvi: systemctl status sauvegarde-photos => it's a service, started at boot
akouvi: journalctl -u sauvegarde-photos -n 6 => what it says in the log
akouvi: cat /etc/systemd/system/sauvegarde-photos.service => and how it's configured

`ss -tnp` shows the connection and its program: **rclone**, a tool that synchronises folders with online storage. The **Send-Q** column shows more than a million bytes: that's the data rclone has already handed to TCP, waiting to leave. A send buffer that's permanently full is the signature of an upload limited by the network.

`ps aux` gives the command line, `systemctl status` shows a service (*sauvegarde-photos* means "photo backup") started when the computer booted, at eight o'clock, and the log tells the rest. Every minute, rclone writes how far it has got: a little over 8 GiB sent out of 18, at 2.37 MiB/s. Multiply by 8: 19.9 Mbit/s, the whole line. When she arrived, Akouvi emptied her camera's memory card into her Photos folder: a whole product shoot, 18 GiB. The service immediately set about sending it all to Dassa, the market's online storage.

Nothing is broken and nobody did anything wrong. The service is doing exactly what it's asked to, at full speed, because nothing tells it to do otherwise.

## Fixing it without depriving anyone

You could stop the service. The photos would stop going out, and someone would have to remember to restart it in the evening. Better to **cap** it. rclone has an option for that, `--bwlimit`, which the unit file doesn't use.

@labo bureau vue=reseau node=akouvi titre="Capping rclone"
akouvi: sudo sed -i 's/--transfers 4/--transfers 4 --bwlimit 1M/' /etc/systemd/system/sauvegarde-photos.service => add the cap to the ExecStart line
akouvi: sudo systemctl restart sauvegarde-photos => systemd warns: it still has the old version in memory
akouvi: sudo systemctl daemon-reload => make it reread the unit files
akouvi: sudo systemctl restart sauvegarde-photos => this time, with --bwlimit
akouvi: ps aux => the new command line
codjo: ping -c 4 www.reseau.fr => and at Codjo's desk?
codjo: iperf3 -c www.reseau.fr -t 5 => the share left for the others

The first `restart` is a classic trap. systemd reads unit files once and for all and keeps the result in memory. Editing the file isn't enough: without `daemon-reload`, it restarts the old version, and you spend an hour wondering why your change "doesn't work". Fortunately, it's polite enough to say so.

Another unit trap: for rclone, `--bwlimit 1M` means **1 MiB per second**, so bytes, or about 8.4 Mbit/s. People who write `--bwlimit 20M` thinking of their 20 Mbit/s are actually allowing 168 Mbit/s, which is to say no limit at all.

Codjo's ping drops back to around twenty milliseconds. The line is never full any more, the queue empties, and the photos keep going out at a little under half the speed. They'll take two hours longer. Nobody will notice.

Codjo's iperf3 test, on the other hand, pushes the delay back up while it runs: for five seconds, it's the one filling the line. A throughput measurement necessarily saturates what it measures.

### Giving priority: quality of service

Capping rclone shares the line more fairly. You can go further and say that some packets go **before** others: that's **quality of service**, or **QoS**. A voice call copes badly with 200 ms of waiting, whereas a backup arriving two seconds later bothers nobody.

QoS works in two steps. First **classify**: recognise the packets of voice, video or the tills, from their ports, their addresses, or the **DSCP** field in the IP header, which you met in the [Routing](#/livre/routage) lesson. One DSCP value, 46 (called EF), signals voice by convention. Then **serve**: the router keeps several queues and empties the highest-priority one first, keeping a share for the others so that none starves. Wi-Fi does the same with four traffic categories (WMM).

One limit worth knowing: QoS only works where you control the queue, that is, on your network, your router, and the business links you lease. On the Internet, operators mostly ignore DSCP markings, or wipe them. And on a small line, fair sharing such as fq_codel or CAKE is often enough: it keeps queues short, and voice, which sends little, naturally gets to the front.

ee [What has changed since 2013] The word bufferbloat dates from 2010; in 2013, the problem was everywhere and its solution was only just coming out of the labs. The queueing algorithms CoDel, then fq_codel (2012–2014), and later CAKE (added to Linux in 2018), keep queues short and give every conversation its chance. fq_codel is the default queue in most Linux distributions, as `ip link` shows (`qdisc fq_codel`), and recent routers often have a "QoS" or "SQM" option that does the same. On the tools side, Wireshark moved to the pcapng format (several interfaces and comments in one file), and monitoring has become widespread: from flow collectors (NetFlow, sFlow, IPFIX) to dashboards like Grafana, by way of eBPF probes that watch the kernel without slowing it down.

cc [Going further] Rather than configuring each program, you can configure the router once and for all. The trick: make the queue form at home, where you control it, by slightly throttling Couffo's output below the line's rate, with an algorithm that shares fairly between computers: `tc qdisc replace dev eth1 root cake bandwidth 19mbit`. That's what OpenWrt's SQM option does. rclone, for its part, accepts a timetable: `--bwlimit "08:00,1M 19:00,off"` throttles it during office hours and frees it in the evening. Finally, `iperf3 -c … -P 4` starts four connections in parallel, which helps fill a very fast or very distant line, where a single TCP connection doesn't always manage.

## Your turn

The exercise takes the investigation from the start, on the same Monday morning: put numbers on the symptom, locate the delay, measure, find the machine, then the program, and fix it without breaking anything.

@tp observer

## Key points

- Delay (ping, in milliseconds) and throughput (iperf3, in bits per second) are two different measurements. A web page suffers mostly from delay, a download mostly from throughput.
- In `mtr`, look for the first hop where the delay jumps and never comes back down. A single router answering badly isn't the culprit.
- A saturated line fills its queue, and everyone waits behind: that's bufferbloat. Nothing is broken, but everything is slow.
- iperf3 counts bytes in base 1024 and bitrates in base 1000; a byte is 8 bits. The `receiver` total is the one that counts.
- Two readings of `ip -s link` give a throughput; `iftop` says which pair of machines is using it. Behind NAT, listen on the local network side.
- `tcpdump -w` saves a capture in pcap format, `tcpdump -r` reads it back, Wireshark analyses it. A capture contains sensitive data.
- From the packet to the program: `ss -tnp`, `ps`, `systemctl status`, `journalctl -u`. After editing a unit file, `systemctl daemon-reload`.

## Project

@quiz
? Codjo's ping to the office router gives 0.5 ms, the one to www.reseau.fr 260 ms. What can you conclude?
- The www.reseau.fr server is overloaded
+ The delay builds up beyond the local network
- The office switch is faulty
= The local network, cables and switch included, is fast. The delay appears further on: mtr will say at exactly which hop.
? In an mtr report, hop 3 shows 40% loss, but hops 4, 5 and 6 (the destination) show none. What should you make of it?
- The path loses 40% of packets
+ The router at hop 3 answers probes badly, but forwards traffic normally
- The destination is lying about its losses
= Routers put forwarded traffic first and answer probes when they have time. A loss that doesn't carry on to the destination doesn't affect the traffic passing through.
? iperf3 shows "2.38 MBytes" transferred in one second. Roughly what throughput is that?
- 2.38 Mbit/s
+ About 20 Mbit/s
- About 2,380 Mbit/s
= 2.38 MiB = 2.38 × 1,048,576 bytes, or about 2.5 million bytes. Multiplied by 8 bits: about 20 million bits, in one second.
? On the router, iftop on the Internet side (eth1) shows only one address for the whole office. Why?
+ NAT has replaced each computer's address with the office's public address
- iftop only shows one line per interface
- Only one computer in the office is using the Internet
= After NAT, all packets go out with the public address. To find out which computer is talking, you have to listen on the office-side interface, or read the conntrack table.
? A colleague edits a service's ExecStart line, runs systemctl restart, and nothing changes. What are they missing?
- A reboot of the machine
+ systemctl daemon-reload, so that systemd rereads the file
- systemctl enable, to activate the new line
= systemd keeps in memory the version of the file it read. Without daemon-reload, restart relaunches the old command (and systemctl status points this out).
? Why is a single big upload enough to make browsing slow for a whole office, even if nobody else is sending big files?
- Because TCP gives priority to big files
+ Because the line's queue stays full, and every small packet has to wait its turn in it
- Because the big upload causes errors on the cable
= Small packets (DNS queries, connection openings, acknowledgements) go through the same queue as big ones. When it's full, each loses hundreds of milliseconds there, and a page that needs dozens of round trips becomes very slow.

@projet titre="The slow office" questions=6 tp=observer
