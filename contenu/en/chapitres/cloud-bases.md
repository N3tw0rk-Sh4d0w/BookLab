# Cloud essentials

résumé: Before going into a cloud's network, you need to know what you're renting. This lesson lays the foundations: the five traits that make a cloud, what you really buy with IaaS, PaaS, SaaS and serverless, where responsibilities stop, regions and what distance costs your users, wherever they are, the bill and its traps, then the ways of connecting a business to its cloud. You measure five hosting locations from Dossou's shop, and join a cloud's private network through a tunnel.

Dossou's shop sells motorbike spare parts in Cotonou, and for the last two years it has also sold online. The site runs on an old PC under the counter. It has held up, with a few scares: a power cut one Saturday morning, a disk that started making noises, and a promotion evening when the site took thirty seconds to show each page.

His nephew keeps telling him he needs to "move to the cloud". The accountant has heard that "the cloud is expensive". A customer who works in IT told him, laughing, that "the cloud is just someone else's computer".

All three are partly right. This lesson untangles it all, without needless jargon, so that you can advise Dossou, or yourself, with arguments rather than slogans. The next lesson, [Networking in the cloud](#/livre/cloud), will then go into the network details: VPC, subnets, security groups, load balancer.

!! [Before you start] You'll need the TCP handshake ([Ports, UDP and TCP](#/livre/couche4)) and the TLS one ([TLS and certificates](#/livre/tls)), address translation ([NAT, CGNAT and port forwarding](#/livre/nat)) and the WireGuard tunnel ([VPNs](#/livre/vpn)). The containers from the previous lesson ([Container networking](#/livre/conteneurs)) will come up along the way.

## Someone else's computer?

The customer's joke is right on one point: a cloud is very real computers, in very real buildings, plugged into the mains and into cables. Nothing floats in the sky. But renting a machine from a hosting company has existed since the early days of the web, and nobody called it the cloud. What changed is the **way** of renting.

In 2011, the US standards institute, NIST, proposed a definition that's still the reference. A service deserves the name cloud when it has these five traits:

1. **You serve yourself, on demand.** A machine, a disk or a database is created in a few seconds, from a website or a command, without calling anyone or signing a purchase order.
2. **Everything goes through the network.** You manage and use your resources remotely, with standard tools: a browser, a terminal, an API over HTTPS.
3. **Resources are pooled.** The same physical servers run the machines of hundreds of customers, isolated from one another. You don't know, and don't need to know, which precise server yours runs on.
4. **It grows and shrinks quickly.** Ten more machines for the promotion evening, then back to two the next day. From the customer's side, capacity seems limitless.
5. **Everything is measured.** Every hour of computing, every gigabyte stored, every gigabyte going out is counted, and that's what's billed. You pay for what you use, like water or electricity.

Dossou's old PC ticks none of them. A server rented by the month from a traditional host ticks two or three. A real cloud ticks all five, and it's the fourth, elasticity, that would have saved the promotion evening.

### What's under the bonnet

In a cloud data centre, thousands of physical servers sit in racks, connected by a very fast and very redundant network. On each server runs a **hypervisor**, often KVM on Linux. It's what carves the physical machine into virtual machines, each with its own processors, memory and virtual network cards.

The disks are rarely in the server itself. They're on storage arrays, and your virtual machine's disk travels over the network. That's why you can stop a machine, restart it on another physical server, and find its files intact.

On top of it all, orchestration software receives customers' requests ("create me a 4 GB machine in such-and-such zone"), picks a server with room, starts the machine there, plugs its cards into the right virtual network, and bills. OpenStack, which you'll handle in the next lesson, is one such program, and it's open source. The big providers have their own.

The containers from the previous lesson have found their place in this landscape: many cloud services start your containers for you, on virtual machines they manage themselves.

## What you're really renting

"Being in the cloud" means nothing until you've said what you're renting. Three main levels of service are usually distinguished, plus a fourth, more recent one. The difference between them comes down to one question: **what's still your job?**

Take a comparison a motorbike parts seller will relate to. To get from Cotonou to Porto-Novo, you can buy a motorbike, rent one, take a motorbike taxi, or hand your parcel to a delivery service.

- Buying the motorbike is the server under the counter: it's all yours, the purchase, the upkeep, the fuel, the breakdowns.
- **Renting a motorbike is IaaS** (*Infrastructure as a Service*). The rental firm provides the machine in working order. You ride, you choose the route, you fill the tank, and if you fall off, that's your business. In the cloud: you rent virtual machines, disks and a network. The operating system, updates, the machine's firewall and the application are yours.
- **Taking a motorbike taxi is PaaS** (*Platform as a Service*). You say where you're going, the rider takes care of the rest. In the cloud: you drop off your code or your container, and the platform runs it, manages the machines, system updates, scaling. You no longer see a server, only your application.
- **Handing the parcel to a courier is SaaS** (*Software as a Service*). You don't travel at all, you use a finished service. In the cloud: email, an office suite, accounting or till software, used in the browser. You manage neither machine nor code, only your accounts and your data.

The fourth level is called **serverless**, or FaaS (*Function as a Service*). You write a simple function, for example "when an order comes in, send the delivery rider a text", and the provider runs it only when the event happens. No orders, no machine switched on, no bill. A thousand orders at once, a thousand runs in parallel. The name is misleading: there are servers, but you never see them. The flip side is the **cold start**: a function that hasn't been used for a while takes a little longer to answer the first time.

These labels aren't watertight boxes. A "managed" database, which the provider installs, backs up and updates for you, sits somewhere between IaaS and PaaS. So does a managed Kubernetes service. Above all, remember the question to ask of every offer: what do I still manage myself?

## Who answers for what

This question has a name at every provider: the **shared responsibility model**. The provider answers for what it manages, you answer for the rest. The table shows where the line falls.

| Who takes care of it? | Server at your place | IaaS | PaaS | SaaS |
|---|---|---|---|---|
| Building, power, air conditioning | you | provider | provider | provider |
| Physical servers, physical network | you | provider | provider | provider |
| Virtualisation | you | provider | provider | provider |
| Operating system, updates | you | **you** | provider | provider |
| Virtual network, machines' firewall | you | **you** | shared | provider |
| Application, its code, its settings | you | **you** | **you** | provider |
| Data | you | **you** | **you** | **you** |
| Accounts, passwords, access rights | you | **you** | **you** | **you** |

Look at the last two lines: they never change column. Whatever the service, **your data and your access remain your business**. If the admin account's password leaks, if an employee who left keeps their access, if someone deletes a database without a backup, the provider can do nothing about it and isn't to blame.

In fact, most security incidents in the cloud don't come from a flaw at the provider. They come from file storage left open to the whole Internet, an access key forgotten in published code, or an account without two-factor authentication. Configuration mistakes, not clever attacks.

For Dossou, this gives a very concrete list, whatever he chooses:

- turn on two-factor authentication on the provider account, and don't use the main account day to day;
- give everyone named accounts, with only the rights they need, and close them when someone leaves;
- keep backups, at least one of them **outside** this provider: you don't put your only copy in the house that might burn down;
- know where your data is, and who can read it.

## Public, private, hybrid

Dossou's cloud will no doubt be **public**: a provider rents its resources to any customer, who shares them unknowingly with thousands of others. That's the most common case.

A large organisation can also build its own **private** cloud: same principles (self-service, API, elasticity, metering), but on its own servers, for its own services only. A bank, a ministry or a university does it with OpenStack or Proxmox, for example. You keep control over everything, but you also keep the electricity bills and the team that goes with them.

In between, many companies are **hybrid**: part at home, part in a public cloud, connected by the network. The till and the printers stay in the shop, the website moves to the cloud. And some are **multicloud**: several providers at once, out of caution, for price, or because each service was chosen separately.

One precaution applies in all these cases: think about the way out from the start. A service very specific to one provider, with its in-house tools, can be very handy, but it makes moving out costly. This is called **lock-in**. Standard building blocks (Linux machines, containers, open-source databases) move much more easily.

### Where does the data go?

A public cloud has data centres in some countries and not in others. So your data is stored somewhere, and that somewhere has laws.

Every country has its rules. In the European Union, the **GDPR** governs personal data and its transfer outside the Union. In Benin, it's the **Digital Code**, overseen by the **APDP**, the personal data protection authority. Most countries now have a comparable law, with its own supervisory authority; in the United Kingdom, it's the UK GDPR, overseen by the ICO. Dossou's customer file, with names, phone numbers and delivery addresses, is exactly this kind of data. Before sending it to a data centre abroad, you need to know what your country's law requires, and be able to show it. Health, banking and public administrations often have stricter obligations still.

People talk about data **sovereignty** when they want it to stay under the law, and sometimes on the soil, of a given country. It's one of the reasons national data centres and clouds are springing up almost everywhere, in Europe as in Africa or Asia.

## Regions and zones: geography matters

Each big provider divides the world into **regions**: a region is a set of data centres in the same geographical area, for example around Paris, Johannesburg or Virginia. In each region there are several **availability zones**: data centres a few kilometres apart, with their own power supply and their own network, so that a fire or a flood only hits one. The next lesson will have you lose a zone, on purpose.

When you create a machine, you choose its region. That choice has three consequences: which law applies (as we've just seen), the price (it varies from region to region), and above all the **distance** between your users and your machines.

The big providers each have several dozen regions, very unevenly spread: many in North America, Europe and Asia, far fewer in Africa, the Middle East or South America. National hosts and regional clouds fill in the map almost everywhere, and it changes fast. The day you choose, look at the up-to-date list. And above all, measure.

### Measure rather than look at the map

On a map, the nearest region seems obvious. But packets don't fly in a straight line: they follow cables and agreements between operators. From Lyon, a region in Paris or Frankfurt answers in about ten milliseconds, and the choice is quickly made. From a less well-connected city, traffic sometimes takes long detours, and the "neighbouring" region isn't necessarily the fastest.

Dossou's shop is a good example. On a map, Johannesburg looks closer to Cotonou than Paris, and much closer than Virginia, on the east coast of the United States. But a good share of West African traffic still goes up the submarine cables to Europe, to Portugal or France, before heading off elsewhere.

The simulated network in this lesson reproduces this situation with realistic orders of magnitude. Replace Cotonou with your city and the destinations with the ones that matter to you: the method is the same. From Dossou's shop in Cotonou, five destinations: a local host, a CDN point of presence in Lagos, and three regions of the same cloud provider, in Paris, Johannesburg and Virginia. Tage, the router, stands for where the cables land in Lisbon.

@labo regions vue=reseau node=dossou titre="Five hosting locations, five distances"
dossou: ping -c 3 cotonou.hebergeur.example => a host in the city
dossou: ping -c 3 lagos.cdn.example => the big neighbouring city
dossou: ping -c 3 paris.nuage.example => at the end of the submarine cables
dossou: ping -c 3 virginie.nuage.example => on the other side of the Atlantic
dossou: ping -c 3 johannesburg.nuage.example => on the same continent, and yet
dossou: mtr -r -c 3 johannesburg.nuage.example => where the path goes

Note the averages: about 17 ms for Cotonou, 27 ms for Lagos, 100 ms for Paris, 160 ms for Virginia, and 240 ms for Johannesburg. `mtr` gives the explanation: at hop 4, Tage, in Lisbon, nearly 80 ms have already been spent. The packet for South Africa first went up to Europe.

These numbers aren't a universal truth. Cables run along the whole African coast, from Europe to the Cape, and some operators use them to go straight south. With them, Johannesburg can drop well below 240 ms. It all depends on agreements between operators, which change. The same phenomenon exists everywhere: two neighbouring countries whose operators don't exchange traffic directly sometimes talk to each other through a third. The only measurement that counts is the one you make from your real users' network, with their operator, today.

### Why 100 ms more is noticeable

A hundred milliseconds is a tenth of a second. For a single exchange, nobody notices. But a web page needs several round trips before showing anything: the DNS question, the TCP handshake, the TLS one, then the request itself. The [Mobile and satellite](#/livre/mobile) lesson will time this phenomenon over a satellite link, where it becomes dramatic. A real page then loads dozens of files.

Five round trips at 240 ms is more than a second of waiting before the first pixel. At 27 ms, it's barely more than a tenth. That's where **CDNs** come in: networks of cache servers spread around the world, which keep a copy of a site's files as close as possible to visitors. The shop can live in Paris, and its spare-part photos be served from Lagos.

@labo regions vue=reseau node=dossou titre="The same page, near and far"
dossou: curl -s -o /dev/null -w '%{time_connect} %{time_total}\n' http://lagos.cdn.example/ => the CDN's copy, in Lagos
dossou: curl -s -o /dev/null -w '%{time_connect} %{time_total}\n' http://lagos.cdn.example/ => a second time: the name is already known
dossou: curl -s -o /dev/null -w '%{time_connect} %{time_total}\n' http://paris.nuage.example/ => the original, in Paris
dossou: curl -s -o /dev/null -w '%{time_connect} %{time_total}\n' http://paris.nuage.example/ => a second time

The first number is when the TCP connection is established, the second when the page has fully arrived, both counted from when the command was started. The first try for each destination includes the DNS lookup, hence a longer time. On the second, the gap between the two numbers gives the HTTP request's round trip: three hundredths of a second from Lagos, a tenth from Paris. On a page of fifty files, the gap is counted in seconds.

A CDN doesn't fix everything. It serves things that don't change often very well: images, stylesheets, scripts, videos. A customer's basket, real-time stock or payment still have to go all the way to the origin server. That's why the choice of region still matters, even with a CDN.

## The bill, and its traps

"The cloud is expensive," said the accountant. "The cloud is cheaper," says the nephew. Both can be true, depending on how you use it.

The principle is **pay-as-you-go**. A virtual machine is paid by the hour, often by the second. A disk is paid per gigabyte per month, whether full or empty. A public IPv4 address is increasingly charged for too, because IPv4 addresses have become scarce. Managed services have their own pricing, and serverless is paid per run.

Three ways of buying computing often coexist:

- **On demand**: you switch on, switch off, and pay for the time used. The most flexible and the most expensive per hour.
- **With a commitment**: you promise to use a certain amount for one or three years, in exchange for a big discount. Worthwhile for things that run all the time, like Dossou's site.
- **Surplus capacity** (*spot*, *preemptible*): the provider's unused machines, at rock-bottom prices, but which it can take back at very short notice. Perfect for computations that can be interrupted, unusable for an online shop.

### The exit trap

The item beginners almost always forget is **outbound traffic**. At most big providers, bringing data into the cloud is free, but every gigabyte going out to the Internet is billed, often between 5 and 12 US cents per gigabyte, after a small monthly allowance. Traffic between two regions, or sometimes between two zones, is charged too.

Do the sum for the shop. A product page with its photos weighs 2 MB. The site serves 30,000 pages a day during promotions. That's 60 GB a day, about 1.8 TB a month. At 9 cents a gigabyte, that's around 160 dollars a month just for outbound traffic, perhaps more than the machines themselves. With a CDN, much of these gigabytes is served from the cache, often at a lower rate, and much of it doesn't even leave the origin region any more.

This item on the bill also has a less visible effect: it makes leaving expensive. Getting terabytes of data back to switch provider used to cost a great deal. Since 2024, pushed in particular by European regulation, the biggest providers no longer charge for this exit to a customer who's leaving for good, provided they ask. Day-to-day outbound traffic is still paid for.

### Three reflexes against nasty surprises

1. **A budget alert** from day one: an email when the month's spending goes over a threshold. Every provider offers it, few beginners turn it on.
2. **Switch off what isn't in use**: forgotten test machines, detached disks, public addresses reserved and unused keep costing money.
3. **Compare over a year**, not over a month. A server running all the time, with a steady load, often works out cheaper at a traditional host, or even at home. The cloud is unbeatable when the load varies a lot, when you're starting out without knowing how many customers will come, or when you have nobody to look after machines.

## Connecting the business to its cloud

Dossou isn't going to put everything in the cloud. The till, the delivery-note printer and the small file server stay at the shop. But the site, in the cloud, has to read the stock, and the till needs to know what was sold online. So the two worlds have to be connected. There are three ways, from the simplest to the heaviest.

**Over the Internet, with HTTPS.** The site exposes an API, the shop calls it, everything is encrypted by TLS. It's the most common solution, and often the right one. But the API has to be exposed on the Internet, and therefore seriously protected.

**Through a VPN tunnel.** The shop's network and the cloud's private network are joined by an encrypted tunnel, IPsec or WireGuard, going over the Internet. The cloud machines no longer need a public address: they stay in their private range, and you reach them through the tunnel as if they were at the back of the shop. Every provider offers a managed VPN gateway. You can also run your own, on a small Linux machine, as in the exercise.

**Through a dedicated interconnect.** A real private link, leased from an operator, between the business and a point of presence of the provider. The traffic no longer goes over the Internet at all: latency is stable, bandwidth guaranteed, and outbound traffic often cheaper. Each big provider has its offer, under a different brand name. Depending on where you are, the nearest point of presence is in a data centre in the same city, or hundreds of kilometres away, and then the link has to be leased all the way there. It's a matter for banks, large companies and operators, rarely for a shop.

In all three cases, one rule is worth its weight in gold: **address ranges must not overlap**. If the shop uses 10.40.0.0/24 and the cloud's private network does too, the tunnel won't know which side to send packets to. Choose your cloud ranges as you'd choose them for a new branch.

In the simulated network, the Paris region hosts Dossou's private network. The VPC gateway is waiting for a WireGuard tunnel. Behind it, app-1 holds the stock, with a single address: 10.40.0.20, a private address.

@labo regions vue=reseau node=dossou titre="A private network, at the end of the world"
dossou: ping -c 1 -W 2 10.40.0.20 => a private address, from the Internet
paris: cat /etc/wireguard/wg0.conf => the gateway expects a single peer
paris: wg show => the tunnel is ready, nobody has called yet
dossou: cat /etc/wireguard/passerelle.pub => the gateway's public key, already on the laptop (passerelle = gateway)

The ping fails, and that's intended: the "Destination Net Unreachable" reply comes from the heart of the Internet, which doesn't know where 10.40.0.0/24 is. No machine on the Internet can reach app-1. On the gateway's side, the configuration knows only two things about Dossou's laptop: its public key and the address it will have in the tunnel. It doesn't know where it will call from: the first handshake will tell it, through the shop's router.

## When the cloud isn't the answer

The cloud is a tool, not a destination. A few situations where you should think twice:

- **The connection is fragile.** If the whole business depends on a service in the cloud, an Internet outage stops everything. Submarine cables are damaged several times a year somewhere in the world. In 2024, for example, cables were cut in the Red Sea in February, then off Côte d'Ivoire in March; for hours, sometimes days, the Internet in several countries was badly slowed or cut. A digger tearing up a fibre in the street has the same effect, on the scale of a neighbourhood. A shop that keeps a till able to work offline, and two Internet connections from two different operators, gets through days like that much better.
- **The load is stable and predictable.** A server running day and night at the same rate is often cheaper bought, or rented by the month.
- **The data mustn't leave.** The law, a contract or caution may require certain data to be kept in the country, or on the premises.
- **Latency matters above all.** A machine controlling industrial equipment, or a real-time service for users all in the same city, gains from being right next to them.

Conversely, the cloud shines when you're starting out without knowing how many customers will come, when the load has peaks, when you want copies in several countries, or simply when nobody in the business wants to be woken at night because a disk has died.

For Dossou, the most sensible answer is probably hybrid: the site and its photos in the cloud, behind a CDN, in the region the measurements point to; the till and the reference stock at the shop, able to last a day without the Internet; and a tunnel between the two.

## Exercises

In the exercise, you measure the five hosting locations from the shop, find where the time goes on the way to Johannesburg, time the page served by the CDN and by the original, then set up the WireGuard tunnel between Dossou's laptop and the cloud's private network, all the way to opening app-1's internal page.

@tp cloud-bases

## Key points

- A cloud is real servers, rented in a particular way: self-service, over the network, pooled, elastic and metered.
- IaaS: you rent machines and manage everything on them. PaaS: you drop off your application. SaaS: you use a finished service. Serverless: you drop off a function, run only when needed.
- Whatever the model, data and access remain your responsibility. Most incidents come from configuration mistakes.
- Public, private, hybrid, multicloud: think about the way out from the start, and prefer standard building blocks where possible.
- Data has an address, and that address has laws: the GDPR in Europe, the Digital Code in Benin, and comparable rules almost everywhere.
- A region is chosen by measuring from the users' network: packets follow cables, not the map.
- Outbound traffic is paid for, often dearly. A CDN brings content closer to visitors and lightens that bill.
- To connect a business to its cloud: HTTPS, a VPN tunnel or a dedicated interconnect. Never overlapping address ranges.
- If everything depends on the cloud, the Internet connection becomes the critical link: have a plan for doing without it.

## Project

@quiz
? Dossou rents a virtual machine and installs Linux, nginx and his shop on it himself. Which model is this?
+ IaaS
- PaaS
- SaaS
= The provider supplies the machine, the disk and the network. The system, the web server and the application are Dossou's job.
? An employee leaves the shop keeping the password to the cloud provider account. Who is responsible for this risk?
- The provider, since it's their service
+ Dossou: accounts and access always remain the customer's job
- Nobody, the password will expire by itself
= In the shared responsibility model, access management never changes sides. Named accounts, two-factor authentication, closing access when someone leaves.
? From Dossou's shop in Cotonou, Johannesburg answers in 240 ms and Paris in 100 ms. What's the most likely explanation?
- The Johannesburg servers are slower
+ The traffic first goes up to Europe via the submarine cables, then comes back down to South Africa
- Ping is blocked in Johannesburg
= mtr shows it: the time is lost before even leaving Europe. Packets follow cables and agreements between operators, not the map.
? On the monthly bill, which item do beginners forget most often?
- Traffic coming into the cloud
+ Traffic going out to the Internet
- The number of commands typed
= Inbound is generally free, outbound is paid per gigabyte. A site heavy with photos can pay more for its outbound traffic than for its machines.
? Why might Dossou's site seem faster with a CDN, even if its server stays in Paris?
- The CDN compresses pages harder
+ Images and static files are served from a cache close to visitors, with much shorter round trips
- The CDN removes the DNS lookup
= Every round trip saved counts, and a page needs many. The basket and payment still go all the way to the origin.
? The shop uses 10.40.0.0/24, and so does the cloud's private network. What happens when a tunnel is set up between the two?
- Nothing serious, the tunnel adapts
+ The routes contradict each other: the machine doesn't know which side to send a packet for 10.40.0.20
- The tunnel refuses to start
= The tunnel may come up, but routing becomes inconsistent. You choose cloud ranges like those of a new branch: with no overlap.
? Which of these cases suits the cloud best?
- A server running day and night, always at the same load, for five years
+ A shop launching a big promotion that doesn't know how many customers will come
- Data the law requires to be kept on the company's premises
= Elasticity is the cloud's strong point: ten machines for the evening, two the next day, and you only pay for what you used.

@projet titre="Choosing a region, then connecting to it" questions=7 tp=cloud-bases
