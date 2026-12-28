# Container networking

résumé: A container believes it has its own network card, its own address and its own routes. In reality, it's a process of the host shut inside a network namespace, connected to the rest by a virtual cable (veth) and a bridge. You build all of this by hand with ip netns, then find the same pieces in Docker: docker0, address translation, port publishing, the built-in DNS. And a glimpse of Kubernetes.

Dossou develops the office website. On his laptop, everything works. On Bohicon, the server, he doesn't want to install anything by hand any more: the site, a small API and their tools each run in a **container**. One command, and the site is online; another, and it vanishes without a trace.

Start a container and look inside: it has an `eth0` interface, an address in 172.17.0.2, a default route, a `localhost` of its own. It listens on port 80, and yet Bohicon's web server could also listen on port 80 without anyone treading on anyone's toes. It looks like a little machine.

It isn't one. There's no extra network card, no second system, no cable. There are three mechanisms of the Linux kernel, which you'll put together yourself before letting Docker do it for you: the **network namespace**, the **veth cable** and the **bridge**. Plus an old acquaintance, address translation.

!! [Before you start] This lesson reuses a lot of what you already know: the switch that learns MAC addresses ([The switch](#/livre/commutateur)), address translation ([NAT](#/livre/nat)) and iptables chains ([Firewalls](#/livre/parefeu)). If `MASQUERADE` or `FORWARD` seem hazy, reread those passages first.

## A container isn't a little machine

A virtual machine simulates a whole computer. It has its own kernel, which boots, and its network cards are emulated by the hypervisor. A container simulates nothing. It's a group of ordinary processes on the host, running on the same kernel. The kernel simply shows them a restricted version of the world.

This restricted view is called a **namespace**. Linux has several kinds: one for the process list (the container only sees its own), one for mounted files, one for the machine's name, and so on. The one we're interested in is the **network** namespace. On top of these views come *cgroups*, which limit memory and processor.

A network namespace has its own copy of everything you've learnt to look at since the start of the course:

| It has its own | What that changes |
|---|---|
| Network interfaces (including `lo`) | an interface belongs to only one namespace at a time |
| IP addresses | two namespaces can carry the same address without conflict |
| Routing table | each has its own default route |
| ARP table (neighbours) | each learns its own neighbours |
| Firewall rules | iptables and nftables are specific to each namespace |
| Listening ports | two namespaces can each listen on port 80 |
| Network `sysctl` settings | `ip_forward` can be whatever you like, namespace by namespace |

On the other hand, it shares the kernel, the clock and, unless someone gives it another, the disk.

At boot, the whole machine lives in a single namespace, the host's. Creating a namespace is like opening an empty room next to the main one.

## An empty room: `ip netns`

The `ip netns` command creates, lists and deletes network namespaces. `ip netns exec NAME command` runs a command inside one, and `ip -n NAME …` is a shortcut for `ip` commands themselves.

@labo conteneurs vue=reseau node=bohicon titre="An empty room"
bohicon: ip netns add rouge => a brand new room (rouge = red), which appears on the diagram next to Bohicon
bohicon: ip netns => the list of named namespaces
bohicon: ip netns exec rouge ip a => seen from inside: a single interface, lo, and it's down
bohicon: ip netns exec rouge ping -c 1 127.0.0.1 => even talking to yourself is impossible
bohicon: ip -n rouge link set lo up => switch lo on
bohicon: ip netns exec rouge ping -c 1 127.0.0.1 => this time, it answers
bohicon: ip netns exec rouge ip r => no routes, so no way out
bohicon: ip netns exec rouge ss -tln => no open ports: Bohicon's SSH server is invisible from here

The last line deserves a pause. Bohicon listens on port 22, and yet `ss` shows nothing in `rouge`. Listening ports belong to the namespace: a program started in `rouge` could listen on port 22 in turn without the two getting in each other's way.

That's exactly what Docker relies on: ten containers can each listen on port 80 in their own room.

ee [In the simulator] Each namespace becomes a machine on the diagram, with a cube icon, linked to its host. Click it to open its terminal: that's the equivalent of `ip netns exec rouge bash`, which the simulator doesn't play as such. On a real Linux, `ip netns add` also creates a file in `/run/netns/`, which keeps the namespace alive even when no process is running in it.

## A cable with two ends: veth

A room with no door is useless. To connect it, Linux provides **veth** (*virtual Ethernet*): a pair of network interfaces linked to each other like the two ends of a cable. Whatever goes in one end comes out the other, with no delay and no loss. You put one end in the room, the other on the host.

@labo conteneurs vue=reseau node=bohicon titre="One cable, two ends"
bohicon: ip netns add rouge => the room
bohicon: ip link add veth-r type veth peer name eth0 netns rouge => a cable: veth-r stays on Bohicon, its other end is called eth0 and goes into rouge
bohicon: ip link show veth-r => @if2: the other end is interface number 2 in the other room; link-netns says which room
bohicon: ip -n rouge link show eth0 => and seen from the other side: eth0@if5, the reverse path
bohicon: ip addr add 10.0.0.1/24 dev veth-r => an address on the host side
bohicon: ip link set veth-r up => switch this end on
bohicon: ip -n rouge addr add 10.0.0.2/24 dev eth0 => an address in the room
bohicon: ip -n rouge link set eth0 up => and switch the other end on
bohicon: ping -c 2 10.0.0.2 => Bohicon talks to the room, through the cable

Look at `ip link show veth-r` just after it's created: the interface is marked `NO-CARRIER`, state `DOWN`. A veth cable only has a "carrier" if **both** its ends are up. It's the most common fault when building these cables by hand: one end up, the other forgotten.

The `@if5` suffix is there to match pairs up. On a server running thirty containers, `ip link` shows thirty `veth…` interfaces with unreadable names. To find out which leads to which container, look at the number after `@if` inside the container, then find the interface with that number on the host.

## A switch in the kernel: the bridge

A cable connects two ends, not three. With several rooms, you need a meeting point: that's the job of the Linux **bridge**. A bridge is a software switch, exactly the one from the switch lesson. It has ports, it learns which MAC address is behind which port, and it floods whatever it doesn't yet know where to send.

An interface plugged into a bridge becomes one of its ports: it's said to have the bridge as its **master** (`master br0`). It then loses its role as an IP interface. The bridge itself, however, can have an address: that's the interface through which the host plugs into its own switch, and it's the one that will serve as the rooms' gateway.

| Office switch | Linux bridge |
|---|---|
| a box with sockets | `ip link add br0 type bridge` |
| a cable plugged into socket 3 | `ip link set veth-r master br0` |
| the MAC table | `bridge fdb show br br0` |
| the list of sockets and their state | `bridge link` |
| the switch's management address | the IP address set on `br0` |

@labo conteneurs vue=reseau node=bohicon titre="A switch in the kernel"
bohicon: ip netns add rouge => first room
bohicon: ip netns add bleu => second room (bleu = blue)
bohicon: ip link add br0 type bridge => the switch
bohicon: ip addr add 10.0.0.1/24 dev br0 => the host plugs into it with this address
bohicon: ip link set br0 up => switch it on
bohicon: ip link add veth-r type veth peer name eth0 netns rouge => rouge's cable
bohicon: ip link add veth-b type veth peer name eth0 netns bleu => bleu's cable
bohicon: ip link set veth-r master br0 => rouge's host end becomes a port on the bridge
bohicon: ip link set veth-b master br0 => same for bleu
bohicon: ip link set veth-r up => switch the host ends on
bohicon: ip link set veth-b up => (the far ends are still down)
bohicon: ip -n rouge addr add 10.0.0.2/24 dev eth0 => rouge's address
bohicon: ip -n rouge link set eth0 up => rouge switches its end on
bohicon: ip -n bleu addr add 10.0.0.3/24 dev eth0 => bleu's address
bohicon: ip -n bleu link set eth0 up => bleu too
bohicon: ip netns exec rouge ping -c 1 10.0.0.3 => rouge talks to bleu, through the bridge
bohicon: bridge link => both ports, in forwarding state
bohicon: bridge fdb show br br0 => what the bridge has learnt: which MAC behind which port

In the "Network" view, follow the ping. `rouge`'s ARP request reaches the bridge, which floods it to all its ports, including towards Bohicon. `bleu`'s reply comes back, and the bridge notes where each one is along the way. Not a single byte has left Bohicon.

## The door to the outside

`rouge` talks to `bleu` and to the host. To go further, it needs what any local network needs: a gateway, a router willing to forward packets, and address translation, since 10.0.0.2 doesn't exist on the Internet. Nothing new: it's been the home router's job since level 3. Bohicon is simply going to play home router for its own rooms.

1. In the room, a default route to the host: `ip -n rouge route add default via 10.0.0.1`.
2. On the host, packet forwarding must be on: `net.ipv4.ip_forward = 1`.
3. On the host, a `MASQUERADE` rule for what comes from 10.0.0.0/24 and isn't heading back to the rooms.

On Bohicon, a surprise is waiting for you.

@labo conteneurs vue=reseau node=bohicon titre="The door, and who had closed it"
bohicon: ip netns add rouge => the room
bohicon: ip link add veth-r type veth peer name eth0 netns rouge => a direct cable, no bridge, to keep it short
bohicon: ip addr add 10.0.0.1/24 dev veth-r => the host end, the future gateway
bohicon: ip link set veth-r up => up
bohicon: ip -n rouge addr add 10.0.0.2/24 dev eth0 => the room's end
bohicon: ip -n rouge link set eth0 up => up too
bohicon: ip -n rouge route add default via 10.0.0.1 => everything that isn't local goes through Bohicon
bohicon: sysctl net.ipv4.ip_forward => already at 1: Docker turned it on when it was installed
bohicon: iptables -t nat -A POSTROUTING -s 10.0.0.0/24 -o eth0 -j MASQUERADE => address translation towards the office
bohicon: ip netns exec rouge ping -c 1 -W 2 9.9.9.9 => nothing comes back
bohicon: iptables -L FORWARD -v -n => the policy is DROP, and the counter has just moved
bohicon: iptables -I DOCKER-USER -i veth-r -j ACCEPT => let out what comes from the room
bohicon: iptables -I DOCKER-USER -o veth-r -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT => and let the replies back in
bohicon: ip netns exec rouge ping -c 1 9.9.9.9 => the room gets out onto the Internet

xx [Docker got there before you] When it's installed, Docker sets the `FORWARD` chain's policy to `DROP`. It only lets through what concerns its own bridges. It's a reasonable security choice, but it silently breaks anything that was forwarding packets on the machine: your hand-made namespaces, a bridged virtual machine, a router running on the same server. Docker provides a `DOCKER-USER` chain, traversed before its own rules, for you to put yours in. Don't put them directly in `FORWARD`: Docker rewrites it at every restart.

At this point, you've built a complete container network: a room, a cable, a switch, a gateway, address translation. Docker does nothing more. It does it in one command, with random names, and tidies everything away when the container stops.

## Docker, under the magnifying glass

Docker is already installed on Bohicon. When it was installed, it created a bridge, `docker0`, with the address 172.17.0.1/16, and the address translation that goes with it. Let's start a web server and look for what it has set up.

@labo conteneurs vue=reseau node=bohicon titre="What Docker set up"
bohicon: ip -br a => docker0 already exists, 172.17.0.1/16, and it's DOWN: nothing is plugged into it
bohicon: docker run -d --name web nginx => an nginx container, in the background
bohicon: docker ps => it's running
bohicon: ip -br link => a new veth… interface on the host, and docker0 goes UP
bohicon: bridge link => the host end of the cable is a port on docker0
bohicon: docker exec web ip a => in the container: eth0, 172.17.0.2/16
bohicon: docker exec web ip r => the default route goes through docker0
bohicon: docker exec web cat /etc/resolv.conf => a copy of Bohicon's
bohicon: iptables -t nat -S POSTROUTING => address translation for all of 172.17.0.0/16
bohicon: ip netns => empty: Docker doesn't keep its rooms where ip netns looks

The last line often misleads people. `ip netns` only lists namespaces registered in `/run/netns/`, and Docker keeps its own elsewhere (in `/var/run/docker/netns/`). To get into a container's network from the host, you use `docker exec`, or `nsenter` with the number of its main process.

The container's MAC address, `02:42:ac:11:00:02`, isn't picked at random in classic versions of Docker. The `02` says "locally administered address". The last four bytes, `ac:11:00:02`, are the IP address written in hexadecimal: 172.17.0.2.

## Publishing a port: `-p 8080:80`

The `web` container listens on its port 80, at address 172.17.0.2. Nobody outside Bohicon knows this address, and address translation only works one way: it lets things out, not in. For it to be reachable from the office, it has to be **published**.

`docker run -p 8080:80` means: "whatever arrives on the host's port 8080, send it to the container's port 80". It's port forwarding, exactly like the home router's in level 3, set up by Docker in the `nat` table:

- in `PREROUTING`, any packet addressed to one of Bohicon's addresses jumps to the `DOCKER` chain;
- in `DOCKER`, a `DNAT` rule replaces the destination 192.168.0.20:8080 with 172.17.0.2:80;
- in the `filter` table, a rule in the `DOCKER` chain accepts this traffic when it crosses to `docker0`.

@labo conteneurs vue=reseau node=bohicon titre="A door open onto the office"
bohicon: docker run -d --name web -p 8080:80 nginx => an nginx published on port 8080
bohicon: docker port web => a reminder of the publication
bohicon: iptables -t nat -S PREROUTING => what's addressed to Bohicon goes through the DOCKER chain
bohicon: iptables -t nat -S DOCKER => the forwarding itself
bohicon: iptables -S DOCKER => and the permission to cross
dossou: curl -s http://192.168.0.20:8080/ => Dossou opens the site from his laptop
bohicon: docker logs web => nginx sees Dossou's address, not Bohicon's
bohicon: ss -tlnp => docker-proxy is also listening on port 8080

Two details in this lab.

nginx sees Dossou's real address. `DNAT` only changes the destination, the source stays intact. That's handy for logs, and it's a difference from an application-level relay.

There's also that `docker-proxy` in `ss`. `DNAT` rules only apply to packets that *arrive* at Bohicon. A `curl http://localhost:8080/` run on Bohicon itself doesn't go through `PREROUTING`. So Docker starts a small relay that really listens on the port, for those cases.

xx [The firewall Docker bypasses] You've put a firewall on Bohicon, refusing all inbound traffic except SSH. You publish `-p 8080:80`. The site is reachable anyway, from the whole network. The `DNAT` happens in `PREROUTING`, **before** the routing decision: the packet is no longer "for Bohicon", it's "for 172.17.0.2", and it goes through `FORWARD`, never through `INPUT`. Inbound rules, including ufw's, don't see it. If a service should only serve the machine itself, publish it on the loopback address: `-p 127.0.0.1:8080:80`. To filter what's published, put your rules in `DOCKER-USER`.

## The networks you create

The `docker0` bridge is the default network, and it has two flaws. Every container started without further detail ends up there together. And they can only reach each other by IP address, which changes from one start to the next.

Modern practice is to create one network per application, with `docker network create`. Docker then creates a new bridge, named `br-` followed by the start of its identifier, in a new subnet (172.18.0.0/16, then 172.19…). Above all, it adds a **built-in DNS**: on these networks, each container can be reached by its name.

This DNS answers at the address `127.0.0.11`, in every container. It knows the names of the containers on the same network. For everything else, it passes the question on to the host's DNS servers.

@labo conteneurs vue=reseau node=bohicon titre="Names between containers"
bohicon: docker network create appli => a new network, so a new bridge
bohicon: docker network ls => bridge (docker0), host, none, and appli
bohicon: docker run -d --name api --network appli traefik/whoami => a small web service, plugged into appli
bohicon: docker run --rm --network appli alpine cat /etc/resolv.conf => the container's DNS is 127.0.0.11
bohicon: docker run --rm --network appli alpine wget -qO- http://api/ => api is found by its name
bohicon: docker run --rm alpine wget -qO- http://api/ => on the default network, the name is unknown
bohicon: docker run --rm alpine ping -c 1 -W 1 172.18.0.2 => and even by address, the way is closed
bohicon: iptables -S DOCKER-ISOLATION-STAGE-2 => the rule that separates the networks

`whoami`'s reply reads like an identity card. `Hostname` is the start of its identifier, the `IP` lines are its addresses, and `RemoteAddr` is the address of the throwaway container querying it, in 172.18.0.x: same bridge, no translation.

The last two lines show the isolation between networks. A container on the default bridge can't reach `api`, even knowing its address. Docker installs `DOCKER-ISOLATION-STAGE-1` and `-2` chains that drop any packet coming in through one of its bridges and going out through another.

This division is your first security tool: the database is only plugged into the API's network, and the public web server can't see it.

## The other modes: `host` and `none`

Two networks exist from the start alongside `bridge`.

**`--network host`** removes the room: the container shares the host's namespace, its interfaces, addresses and ports. There's no veth, no bridge, no translation, so no performance loss, but no separation either. An nginx started this way listens directly on Bohicon's port 80, and `-p` no longer makes sense. It's kept for tools that need to see the real network, such as a monitoring probe or a DHCP server.

**`--network none`** gives a room with no door: just `lo`. It's useful for processing that has no reason to talk to the network.

@labo conteneurs vue=reseau node=bohicon titre="Three ways to plug in"
bohicon: docker run --rm alpine ip -br a => bridge: lo and eth0, in its own room
bohicon: docker run --rm --network host alpine ip -br a => host: exactly Bohicon's interfaces
bohicon: docker run --rm --network none alpine ip -br a => none: lo, and nothing else

## And Kubernetes?

When containers number in the hundreds, spread over dozens of servers, their placement is handed to an orchestrator. In 2026, that's almost always **Kubernetes**. Its networking rests on the same pieces you've just handled, with a few extra ideas. The simulator doesn't play it, but you'll read it without difficulty.

- **The pod.** Kubernetes doesn't place containers but *pods*: one or more containers sharing **a single** network namespace, so one address and one `localhost`. Two containers in the same pod talk to each other over `127.0.0.1`.
- **One address per pod, and no translation between pods.** It's Kubernetes's basic rule: each pod has its own address, and any pod can reach any other pod, on any server, without NAT. It's the opposite of Docker's model, where each host hides its containers behind its own address.
- **The network plugin (CNI).** Kubernetes doesn't say *how* to keep this promise. A plugin takes care of it: Flannel encapsulates packets between servers (VXLAN), Calico announces pod routes over BGP (the [Dynamic routing](#/livre/routage-dynamique) lesson), Cilium does everything with eBPF, programs loaded into the kernel.
- **The Service.** Pods die and are reborn with a new address. A Service gives them a stable virtual address (*ClusterIP*) that no interface carries: translation rules, set up by kube-proxy with iptables or nftables, or by eBPF, replace it on the fly with the address of a living pod. It's Docker's `DNAT`, with load balancing.
- **The cluster DNS.** CoreDNS gives each Service a name like `api.boutique.svc.cluster.local`, like Docker's built-in DNS.
- **The way in.** To receive traffic from the Internet, you put a load balancer and an HTTP router in front. The historical object is called Ingress; its successor, the **Gateway API**, is now recommended.
- **NetworkPolicies.** By default, every pod talks to every pod. A NetworkPolicy is a firewall between pods, described by labels: "only `api` pods may reach `base` pods on port 5432".

| In Docker | In Kubernetes |
|---|---|
| one container, one namespace | one pod, one namespace for several containers |
| `docker0` and translation to the outside | the CNI plugin, with no translation between pods |
| `-p 8080:80` | a Service (NodePort or LoadBalancer) |
| the built-in DNS, `127.0.0.11` | CoreDNS and names ending in `.svc.cluster.local` |
| networks separated by isolation | NetworkPolicies |

cc Going further. **Podman** runs containers without being root. Without the right to create real interfaces on the host, it goes through **pasta**, which relays the container's traffic from user space. **macvlan** and **ipvlan** give a container an address directly on the physical network, with no bridge or translation. On the security side, bear in mind that the kernel is shared: a container isolates a network well, much less well than a virtual machine when faced with a kernel flaw.

## Exercises

The exercise goes through the whole lesson in order. You build two containers, a bridge and a door by hand, then find these pieces in Docker, right up to names between containers.

@tp conteneurs

## Key points

- A container is a group of the host's processes, placed in a **network namespace**: its own interfaces, addresses, routes, neighbours, ports and firewall rules.
- A **veth** is a cable with two ends, one in the room, one on the host. It only has a carrier if both ends are up.
- A Linux **bridge** is a switch in the kernel; its IP address serves as the containers' gateway.
- To get out, you need a default route, `ip_forward` and address translation. Docker sets all that up, and sets the `FORWARD` policy to `DROP`: your own rules go in `DOCKER-USER`.
- `-p 8080:80` is a `DNAT` in `PREROUTING`. It goes through `FORWARD`, not `INPUT`, and so bypasses an inbound firewall. For a local service, publish on `127.0.0.1`.
- Create one network per application: it brings the built-in DNS (`127.0.0.11`) and isolation between networks.
- Kubernetes gives each pod an address, with no translation between pods. Services are translated virtual addresses, and NetworkPolicies filter between pods.

## Project

@quiz
? Two containers each listen on port 80, on the same server. Why is there no conflict?
- Docker secretly changes the port of one of them
+ Each listens in its own network namespace, which has its own ports
- The kernel shares the port between them in turn
= Listening ports belong to the namespace. A conflict only appears if both are published on the same host port.
? You've just created a veth cable. The host-side end is up, but ip link shows it with NO-CARRIER. What's missing?
- An IP address on this end
+ Switching on the other end, in the namespace
- Plugging the cable into a bridge
= A veth only has a carrier if both its ends are UP. An address or a bridge changes nothing.
? On a server where Docker is installed, your hand-made namespaces reach the host but not the Internet. The default route and MASQUERADE are in place. Where do you look?
- In the container's ARP table
+ In the FORWARD chain, which Docker has set to DROP
- In /etc/resolv.conf
= Docker sets the FORWARD policy to DROP. iptables -L FORWARD -v -n shows the counter climbing. The fix goes in DOCKER-USER.
? A firewall on the host refuses all inbound traffic except SSH. You run docker run -p 8080:80 nginx. Can the site be reached from the network?
- No, the INPUT chain blocks it
+ Yes: the DNAT happens before routing, and the packet goes through FORWARD, not INPUT
- Only from the host itself
= It's a classic trap. Publish on 127.0.0.1 if the service is local, and filter in DOCKER-USER.
? On Docker's default network, one container can't find the other by its name. What do you do?
- You add the name to the host's /etc/hosts
+ You create a network with docker network create and plug both containers into it
- You publish both containers with -p
= Only the networks you create have the built-in DNS (127.0.0.11). The default bridge only knows addresses.
? Why doesn't ip netns show Docker containers?
- Because containers don't have a network namespace
+ Because Docker registers its namespaces somewhere other than /run/netns
- Because you have to be root to see them
= The namespaces do exist. To get into them from the host, you use docker exec, or nsenter with the container's process number.
? In Kubernetes, how does pod networking differ from Docker's on a single host?
- Pods don't have an IP address
- Each pod is hidden behind its server's address
+ Each pod has its own address, and any pod reaches any other pod without translation
= It's Kubernetes's basic rule. The CNI plugin implements it, by encapsulation, by BGP or with eBPF.

@projet titre="Two containers, a bridge, a door" questions=7 tp=conteneurs
