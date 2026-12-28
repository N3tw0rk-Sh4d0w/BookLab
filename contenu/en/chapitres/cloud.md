# Networking in the cloud

résumé: In a cloud, the network isn't cabled, it's ordered. You discover a project's private network (the VPC), its subnets per zone, the router that translates addresses, the floating address nobody carries, the metadata service, security groups placed outside the machine and the load balancer with its health checks. Then you lose a zone, and the shop holds. Finally, CDNs and anycast, which bring a site closer to its visitors.

Dossou's shop has grown. The little office server is no longer enough, and a power cut in Cotonou mustn't take the site offline any more. So Dossou rents machines from a cloud provider: three instances, in two different data centres, behind a single public address.

He hasn't plugged in a single cable. He hasn't even seen the building. He typed commands, and an API created a network for him, subnets, a router, firewall rules. Everything you've learnt since the start of the course is there, under other names, and made entirely of software.

This lesson shows you these pieces one by one, in a simulated cloud project. It's driven with the real `openstack` client. OpenStack is the open-source software that runs many public and private clouds. Its ideas are those of all the big providers, and a table will give you the names they use.

!! [Before you start] The cloud basics (what you rent, regions, the bill) are in the previous lesson, [Cloud essentials](#/livre/cloud-bases). You'll also need address translation ([NAT](#/livre/nat)), the stateful firewall ([Firewalls](#/livre/parefeu)) and the virtual bridges and cables from [Container networking](#/livre/conteneurs). BGP routing ([Dynamic routing](#/livre/routage-dynamique)) will come back at the end, with anycast.

## A network you order

At a cloud provider, your virtual machines run on thousands of physical servers, connected by a physical network you'll never see. On top of it, the provider builds a **virtual** network for each customer, isolated from the neighbours'. Your packets travel in tunnels (VXLAN or Geneve) between the physical servers, exactly like a VPN's packets, and each physical server runs a software switch that plugs in its virtual machines' cards.

@photo datacenter-allee | An aisle in a data centre: on each side, cabinets of servers and switches. Your virtual machine runs somewhere in a room like this one

You don't cable this network: you **describe** it to an API, through a website, a command line or a file (the [Automating the network](#/livre/automatiser) lesson will come back to this). The vocabulary varies from one provider to another, but the pieces are the same.

| The idea | At Amazon (AWS) | At Azure | At Google Cloud | At OpenStack |
|---|---|---|---|---|
| A region of the world | Region | Region | Region | Region |
| A separate data centre within the region | Availability Zone | Availability Zone | Zone | Availability zone |
| Your private network | VPC | VNet | VPC network | Network |
| An address range of that network | Subnet | Subnet | Subnet | Subnet |
| The way out to the Internet | Internet gateway, NAT gateway | NAT gateway | Cloud NAT | Router (external gateway) |
| A fixed public address | Elastic IP | Public IP | Static external IP | Floating IP |
| A machine's firewall | Security group | Network security group | Firewall rules | Security group |
| The load balancer | ALB, NLB | Load Balancer | Cloud Load Balancing | Octavia |

"VPC" (*Virtual Private Cloud*) has become the everyday word. It's the one this lesson uses.

@labo cloud vue=reseau node=dossou titre="The inventory, through the API"
dossou: cat ~/.config/openstack/clouds.yaml => how the client knows whom to talk to, and with which credentials
dossou: openstack server list => the project's three instances
dossou: openstack network list => the project's private network, and the provider's public network
dossou: openstack subnet list => two private subnets, one per zone
dossou: openstack availability zone list => the two zones
dossou: openstack server list --long -c Name -c 'Availability Zone' => what runs where

Each `openstack` command is really an HTTPS request to the provider's API, which answers in JSON. The client lays the answer out as a table. Nothing you see here goes through the project's network: the API is a separate service, which the provider runs for all its customers.

## The VPC, cut into subnets

Dossou's project has a private network, `prive` (French for "private"), with two subnets:

- `prive-a`, 10.20.1.0/24, in zone A: the load balancer `lb-1` (10.20.1.10) and the server `app-a` (10.20.1.21);
- `prive-b`, 10.20.2.0/24, in zone B: the server `app-b` (10.20.2.21).

The choice of ranges isn't trivial. The whole VPC fits in 10.20.0.0/16, a private range that **overlaps** neither the office network (192.168.0.0/24) nor another VPC's. The day Dossou connects the office to the cloud through a VPN, or two VPCs together, two overlapping ranges would make routing impossible. Changing the range of a VPC in service is a major job. Better to think about it on day one.

In each subnet, the first address (.1) is the gateway: the leg of the **project router**, here Okpara. The provider also reserves a few addresses for its own services (Amazon keeps five per subnet). So don't count on the 254 addresses of a /24.

Two kinds of subnet are often distinguished:

| Public subnet | Private subnet |
|---|---|
| its machines can get a public address | its machines only have a private address |
| you put there what must be reachable from the Internet: the load balancer, a jump server | you put everything else there: application servers, databases |
| its default route leads to the Internet gateway | its default route leads to address translation, which lets things out without letting them in |

In Dossou's project, both subnets go out through Okpara, which translates addresses. Only `lb-1` has a public address.

## Getting in and out: the router's address translation

Okpara is a virtual router. In a real cloud, you can't log into it: the provider runs it, and you only drive it through the API. The simulator, though, lets you go backstage. What you'll find there is nothing exotic: `iptables` rules like those in the address translation lesson.

- **To go out**, an `SNAT` rule replaces the private address with the router's public address, 198.51.100.20. That's what lets `app-a` do its updates without being reachable from the Internet.
- **To come in**, the **floating address** 198.51.100.30 is a one-to-one translation: everything arriving for 198.51.100.30 is rewritten to 10.20.1.10, and everything leaving 10.20.1.10 goes out again with 198.51.100.30.

@labo cloud vue=reseau node=lb titre="A public address nobody carries"
lb: ip -br a => lb-1 only has its private address, 10.20.1.10
lb: curl -s http://169.254.169.254/latest/meta-data/public-ipv4 => and yet its public address exists
okpara: ip -br a => here it is: on the router's outside leg, as a /32
okpara: iptables -t nat -S => the one-to-one translation, and the whole VPC's way out
appa: curl -sI http://www.reseau.fr/ => app-a, with no public address, still gets out

The floating address is carried by the router, which answers outside ARP requests for it. The machine never sees it. It's a classic source of surprise: software that shows "my public address" by reading its interfaces will get it wrong. It has to ask the metadata service, or an outside site.

The word "floating" comes from the fact that you can **move** it: detach 198.51.100.30 from `lb-1` and attach it to another instance, in one command, without visitors changing address. It's a simple way to replace a failed machine.

## An address for talking about yourself: 169.254.169.254

An instance that boots knows almost nothing about itself: not its name, not its zone, not the SSH key to install, not its public address. It asks a special address, **169.254.169.254**, which all the big clouds use. The **cloud-init** program, present in almost every image, queries it at first boot and configures the machine.

This address is in the 169.254.0.0/16 range, that of "link-local" addresses. No machine carries it. In Dossou's project, the request goes to the gateway via the default route. Okpara intercepts it with a `REDIRECT` rule and hands it to a small relay. The relay recognises the instance by its source address and answers for it.

@labo cloud vue=reseau node=appa titre="What the instance learns about itself"
appa: curl -s http://169.254.169.254/latest/meta-data/ => the list of what you can ask for
appa: curl -s http://169.254.169.254/latest/meta-data/local-ipv4 => its private address
appa: curl -s http://169.254.169.254/latest/meta-data/placement/availability-zone => its zone
appa: curl -s http://169.254.169.254/openstack/latest/meta_data.json => the full record, OpenStack style
okpara: iptables -t nat -S PREROUTING => the rules that divert 169.254.169.254 to the relay

xx [A door attackers know about] The metadata service answers any program on the instance, without a password. At some providers, it also hands out **temporary credentials** giving access to other services in the account. If a web application can be talked into fetching an address supplied by a visitor (a flaw called SSRF), the attacker gets it to read 169.254.169.254 and walks off with those credentials. It has happened, on a large scale. The clouds have reacted: at Amazon, IMDSv2 first requires a token obtained through a `PUT` request, which these flaws can rarely send. Turn this protection on where it exists, and only give an instance the rights it needs.

## Security groups: a firewall outside the machine

A **security group** is a stateful firewall, like `nftables`, with three differences that change everything.

1. **It's not in the machine.** The provider applies it on the instance's virtual port, in the physical server's software switch. A refused packet never reaches it: `tcpdump` run in the instance doesn't see it, and `nft list ruleset` there is empty.
2. **It only has permissions.** No "deny" rule: whatever isn't allowed is dropped. Inbound, nothing is allowed to begin with. Outbound, everything is.
3. **It can target another group** rather than an address. "Allow port 80 from members of the `lb` group" stays true when a second load balancer is added, or when an instance changes address.

In the project, `lb-1` carries the `lb` group, and the two servers carry the `app` group. Neither allows anything inbound for now.

@labo cloud vue=reseau node=lb titre="A firewall the machine can't see"
dossou: openstack security group list => the project's three groups
dossou: openstack security group rule list app => only two rules, outbound
lb: curl -s -m 2 http://10.20.1.21/sante => lb-1 gets nothing from app-a
appa: nft list ruleset => and yet there's no firewall in app-a
dossou: openstack security group rule create --protocol tcp --dst-port 80 --remote-group lb app => open port 80 to members of the lb group
lb: curl -s http://10.20.1.21/sante => this time, app-a answers

In the "Network" view, follow the first `curl`. The packet crosses the subnet, reaches `app-a`'s port, and vanishes there. The simulator tells you who dropped it. In a real cloud, nobody would tell you: the symptom would be a timeout, nothing more. Flow logs, which providers offer as an option, are then the only way to prove it.

That doesn't rule out also having a firewall in the machine. The two complement each other: the security group protects even a badly configured instance, and the local firewall stays in place if the instance changes cloud.

ee [And subnet ACLs?] Some providers add a second filter, at the subnet level: Amazon's network ACLs, for example. They're **stateless**, like the very first iptables rules: to let a reply through, you need one rule for the way out and one for the way back, with the range of ephemeral ports. They're rarely used, for a "never, whatever happens" across a whole subnet.

## The load balancer

A **load balancer** receives visitors at a single address and spreads their requests across several servers. It brings two things: capacity (two servers serve twice as many people) and above all **resilience to failure**, if it can recognise a sick server.

Dossou's project uses **HAProxy**, the most widespread open-source load balancer. Providers' managed load balancers often rest on it, or on Envoy and nginx, under the bonnet. Its configuration fits in a few lines:

```
frontend boutique
	bind :80
	default_backend applis

backend applis
	balance roundrobin
	option httpchk GET /sante
	option forwardfor
	server app-a 10.20.1.21:80 check
	server app-b 10.20.2.21:80 check
```

- The **frontend** says where to listen: port 80 on every address.
- The **backend** says whom to pass things to, and how to choose: `roundrobin`, each in turn. `leastconn` would pick the least busy, `source` would always send the same visitor to the same server.
- `check` turns on **health checks**: every two seconds, HAProxy asks each server for `/sante` (French for "health"). After three failures in a row, the server leaves the rotation. After two successes, it comes back.
- `option forwardfor` adds the `X-Forwarded-For` header. Without it, the servers would only see `lb-1`'s address.

@labo cloud opt=pret vue=reseau node=dossou titre="Each in turn"
dossou: curl -s http://198.51.100.30/ => a first time…
dossou: curl -s http://198.51.100.30/ => …and a second: the other server answers
lb: journalctl -u haproxy => the start-up, then one line per request
appa: tail -n 4 /var/log/nginx/access.log => on the server side: the health checks, and a request from lb-1

`app-a`'s log is instructive. It never sees Dossou's address, only 10.20.1.10: as far as it's concerned, the visitor is the load balancer. The real address is in the `X-Forwarded-For` header, which nginx's default log format doesn't show. And every two seconds, a `GET /sante` line: the health checks keep the log well filled.

An HTTP load balancer like this one works at layer 7. It reads each request, can route `/api` to one group of servers and `/` to another, and it's often the one holding the TLS certificate. A layer 4 load balancer just passes on TCP connections or UDP datagrams without reading them. It's faster, but knows nothing about HTTP.

## Losing a zone

An **availability zone** is a separate data centre: its own power, cooling and network. The zones of a region are a few kilometres from each other, connected by fibres giving less than two milliseconds round trip. They're close enough to work together, and far enough apart not to fall together. A **region** is a group of zones, in a city or a country.

Spreading an application over two zones means accepting that a whole zone may disappear: a power cut, a fibre torn up, a configuration mistake. Let's see what happens when zone A loses `app-a`.

@labo cloud opt=pret vue=reseau node=dossou titre="Zone A goes dark"
dossou: openstack server stop app-a => cut app-a, like a power failure
dossou: curl -s http://198.51.100.30/ => the shop still answers, after a short delay
lb: sleep 8 => time for the health checks to notice the failure
lb: journalctl -u haproxy -n 4 => the slow request, then app-a leaves the rotation
dossou: curl -s http://198.51.100.30/ => from now on, an immediate answer from app-b
dossou: openstack server list -c Name -c Status => app-a is shut off

The first request took four seconds. HAProxy, which didn't yet know `app-a` had gone down, sent it there. It waited two seconds for the connection (`timeout connect 2s`), retried, then, thanks to `option redispatch`, tried its last chance on `app-b`. Without that option, the visitor would have got a 503 error. After that, the health checks removed `app-a`, and nobody waits for it any more.

One weakness remains visible in this project: `lb-1` is alone, in zone A. If it's the one that falls, everything falls. Providers' managed load balancers solve this by running in several zones at once. By hand, you double the load balancer and move the floating address to the survivor, with a tool like keepalived. And don't forget the data: two application servers in two zones are useless if the database only exists in one.

## As close as possible to visitors: CDN and anycast

Dossou's project is in a single region. So a visitor in Dakar or Paris crosses half a continent, or more, for every image. Two techniques bring the site closer to its visitors.

A **CDN** (*Content Delivery Network*) is a network of cache servers spread across hundreds of cities, the points of presence. The visitor talks to the nearest one, which serves what it already has in cache and only goes back to the real server, the **origin**, for the rest. The origin says what may be kept, and for how long, with the `Cache-Control` header seen in the web lesson. The CDN also often terminates TLS, and absorbs flood attacks before they reach the origin.

**Anycast** is the technique that sends each visitor to the nearest point of presence. The principle is surprising the first time: **the same IP address is announced from dozens of places at once**, over BGP. Each router on the Internet chooses, as always, the path it prefers to that address, and it's generally the nearest. There's no central switchboard: routing itself spreads the traffic.

| Who uses it | Why |
|---|---|
| The DNS root servers | thirteen names, but more than 1,900 servers around the world, all reachable at the same addresses |
| Public resolvers (9.9.9.9, 1.1.1.1, 8.8.8.8) | an easy-to-remember address, served close to you |
| CDNs | the visitor arrives at the nearest point of presence, with no detour |
| Protection against attacks | an attack from all over the world is diluted across all the sites |

Anycast suits short exchanges very well, like a DNS question over UDP. For a long TCP connection, there's a risk: if routes change mid-way, the following packets arrive at another site, which doesn't know the connection. CDNs watch their BGP announcements closely to keep this rare.

These techniques have changed the experience of Internet users, first of all those who live far from the big data centres. The exchange points (IXPs) of Frankfurt, São Paulo, Mumbai, Lagos or Nairobi, and the younger ones in many other cities, host caches of the big content providers. A much-watched video is then served from the neighbouring city, instead of crossing an ocean.

## Exercises

In the exercise, you start from a project where nothing gets through: HAProxy isn't configured, and the security groups are closed. You write the configuration, open just what's needed, then switch off a zone to check that the shop survives.

@tp cloud

## Key points

- In a cloud, the network is ordered through an API. The pieces are those of the course: private network (VPC), subnets, router, address translation, firewall, load balancer.
- Choose private ranges that overlap neither the office nor other VPCs.
- A floating address (or Elastic IP) is a one-to-one translation, carried by the router: the instance doesn't see it on its interfaces.
- 169.254.169.254 is the metadata service: the instance learns there who it is. Protect it against SSRF flaws.
- A security group is a stateful firewall, made only of permissions, applied **outside** the machine. A rule can target another group rather than an address.
- A load balancer only protects against failures if it checks its servers' health. Spread servers, load balancer and data over several zones.
- A CDN serves visitors from a nearby cache; anycast sends them there by announcing the same address from everywhere.

## Project

@quiz
? An instance has the floating address 198.51.100.30. Yet ip a doesn't show it anywhere. Why?
- The instance is badly configured
+ The address is carried by the project router, which translates it to the private address
- ip a doesn't show public addresses
= The floating address is a one-to-one translation. To find it from the instance, you query the metadata service.
? Dossou adds a security group that refuses everything inbound. He runs tcpdump in the instance while a friend tries to connect to it. What does he see?
- His friend's packets, marked as refused
+ Nothing: the security group drops the packets before they reach the instance
- The packets, then an RST sent by the instance
= The security group is applied on the virtual port, outside the machine. A refused packet doesn't exist as far as the machine is concerned.
? Why allow port 80 "from the lb group" rather than "from 10.20.1.10"?
- It's faster for the provider
+ The rule stays right if a load balancer is added or its address changes
- Private addresses are forbidden in rules
= A rule that targets a group follows its members, whatever their addresses.
? One of the two servers is switched off. The health checks haven't noticed yet. What spares the visitor a 503 error?
- balance roundrobin
+ The redispatch option, which tries the last chance on another server
- The forwardfor option
= Without redispatch, HAProxy retries on the same dead server, then gives up. forwardfor only passes on the visitor's address.
? The application servers' logs only show the load balancer's address. How do you find the visitors'?
- It's lost, it can't be recovered
+ In the X-Forwarded-For header the load balancer adds (option forwardfor)
- By looking at the load balancer's ARP table
= For the servers, the client is the load balancer. It has to pass on the original address in a header, and the log format has to show it.
? What is anycast?
- Sending the same packet to all the servers in a group
+ Announcing the same IP address from several places, so that routing takes everyone to the nearest
- A CDN caching protocol
= Routing, BGP first and foremost, does the work. The DNS root servers and public resolvers live by it.
? Why can an application spread over two zones still go down with a single zone?
- Because two zones always share the same power supply
+ Because one element exists in only one copy: a single load balancer, or a database in a single zone
- Because DNS only knows one zone
= Redundancy is checked element by element. The single link is often the load balancer or the data.

@projet titre="An application across two zones" questions=7 tp=cloud
