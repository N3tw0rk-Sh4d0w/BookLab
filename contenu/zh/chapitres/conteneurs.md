# 容器网络

résumé: 容器以为自己有独立的网卡、独立的地址和独立的路由。实际上，它是宿主机上的一个进程，被关在一个网络命名空间里，通过一根虚拟网线（veth）和一个网桥与外界相连。你先用 ip netns 亲手搭出这一切，再在 Docker 里找到同样的部件：docker0、地址转换、端口发布、内置 DNS。最后简单看看 Kubernetes。

Dossou 负责开发办公室的网站。在他的笔记本上一切正常。在服务器 Bohicon 上，他不想再手工安装任何东西了：网站、一个小 API 和它们的工具，各自运行在一个**容器**里。一条命令，网站就上线了；再一条命令，它就消失得无影无踪。

启动一个容器，往里看：它有一块 `eth0` 网卡，一个 172.17.0.2 的地址，一条默认路由，一个属于自己的 `localhost`。它在 80 端口监听，而 Bohicon 自己的 Web 服务器也可以在 80 端口监听，谁也不碍着谁。看上去就像一台小机器。

但它不是。没有多出来的网卡，没有第二个系统，也没有网线。有的是 Linux 内核的三种机制，你会先亲手把它们组装起来，再交给 Docker 去做：**网络命名空间**、**veth 网线**和**网桥**。再加上一位老相识：地址转换。

!! [开始之前] 本课大量用到你已经学过的东西：学习 MAC 地址的交换机（[交换机](#/livre/commutateur)）、地址转换（[NAT](#/livre/nat)）和 iptables 的链（[防火墙](#/livre/parefeu)）。如果 `MASQUERADE` 或 `FORWARD` 对你来说还有些模糊，先回去重读那几段。

## 容器不是一台小机器

虚拟机模拟的是一整台计算机。它有自己的内核，要启动，它的网卡由虚拟机管理程序模拟出来。容器则什么也不模拟。它是宿主机上的一组普通进程，运行在同一个内核上。内核只是给它们看一个受限版本的世界。

这种受限的视图叫做**命名空间**（*namespace*）。Linux 有好几种命名空间：一种管进程列表（容器只看得到自己的进程），一种管挂载的文件，一种管机器名，等等。我们关心的是**网络**命名空间。在这些视图之上，还有 *cgroups*，用来限制内存和处理器。

一个网络命名空间拥有你从课程开始以来学会查看的一切，而且都是它自己的一份：

| 它有自己的 | 这意味着什么 |
|---|---|
| 网卡（包括 `lo`） | 一块网卡同一时间只属于一个命名空间 |
| IP 地址 | 两个命名空间可以用同一个地址而不冲突 |
| 路由表 | 各有各的默认路由 |
| ARP 表（邻居） | 各自学习自己的邻居 |
| 防火墙规则 | iptables 和 nftables 在每个命名空间里各自独立 |
| 监听的端口 | 两个命名空间可以各自在 80 端口监听 |
| 网络相关的 `sysctl` 设置 | `ip_forward` 可以逐个命名空间随意设置 |

反过来，它与宿主机共享内核、时钟，以及（如果没人给它另一个的话）磁盘。

开机时，整台机器都生活在一个命名空间里，即宿主机的命名空间。创建一个命名空间，就像在主房间旁边打开一间空房间。

## 一间空房：`ip netns`

`ip netns` 命令用来创建、列出和删除网络命名空间。`ip netns exec 名字 命令` 在其中运行一条命令，`ip -n 名字 …` 则是 `ip` 命令本身的快捷写法。

@labo conteneurs vue=reseau node=bohicon titre="一间空房"
bohicon: ip netns add rouge => 一间新房间（rouge 是法语“红”），出现在示意图上 Bohicon 的旁边
bohicon: ip netns => 已命名空间的列表
bohicon: ip netns exec rouge ip a => 从里面看：只有一块网卡 lo，而且是关着的
bohicon: ip netns exec rouge ping -c 1 127.0.0.1 => 连跟自己说话都做不到
bohicon: ip -n rouge link set lo up => 打开 lo
bohicon: ip netns exec rouge ping -c 1 127.0.0.1 => 这次有回应了
bohicon: ip netns exec rouge ip r => 没有路由，所以没有出口
bohicon: ip netns exec rouge ss -tln => 没有开放的端口：从这里看不到 Bohicon 的 SSH 服务器

最后一行值得停下来想想。Bohicon 在 22 端口监听，可在 `rouge` 里 `ss` 什么也没显示。监听的端口属于命名空间：在 `rouge` 里启动的程序也可以在 22 端口监听，两者互不干扰。

Docker 利用的正是这一点：十个容器可以各自在自己房间的 80 端口上监听。

ee [在模拟器里] 每个命名空间在示意图上都会变成一台带立方体图标的机器，连在它的宿主机上。点击它就能打开它的终端：这相当于 `ip netns exec rouge bash`，模拟器不会原样执行这条命令。在真正的 Linux 上，`ip netns add` 还会在 `/run/netns/` 下创建一个文件，即使没有任何进程在里面运行，它也能让命名空间一直存在。

## 两头的网线：veth

没有门的房间毫无用处。为了把它连起来，Linux 提供了 **veth**（*virtual Ethernet*，虚拟以太网）：一对互相连接的网卡，就像一根网线的两头。从一头进去的东西从另一头出来，没有延迟，没有丢失。一头放进房间，另一头留在宿主机上。

@labo conteneurs vue=reseau node=bohicon titre="一根网线，两个头"
bohicon: ip netns add rouge => 房间
bohicon: ip link add veth-r type veth peer name eth0 netns rouge => 一根网线：veth-r 留在 Bohicon 上，另一头叫 eth0，放进 rouge
bohicon: ip link show veth-r => @if2：另一头是另一个房间里编号为 2 的网卡；link-netns 说明是哪个房间
bohicon: ip -n rouge link show eth0 => 从对面看：eth0@if5，反过来的路径
bohicon: ip addr add 10.0.0.1/24 dev veth-r => 宿主机这一头的地址
bohicon: ip link set veth-r up => 打开这一头
bohicon: ip -n rouge addr add 10.0.0.2/24 dev eth0 => 房间里的地址
bohicon: ip -n rouge link set eth0 up => 再打开另一头
bohicon: ping -c 2 10.0.0.2 => Bohicon 通过网线和房间说话

刚创建完就看看 `ip link show veth-r`：这块网卡被标记为 `NO-CARRIER`，状态为 `DOWN`。veth 网线只有在**两头**都打开时才有“载波”。这是手工搭这种网线时最常见的故障：一头开了，另一头忘了。

`@if5` 这个后缀用来配对。在一台运行着三十个容器的服务器上，`ip link` 会显示三十块名字难以辨认的 `veth…` 网卡。要知道哪一块通向哪个容器，就在容器里看 `@if` 后面的编号，然后在宿主机上找这个编号的网卡。

## 内核里的交换机：网桥

一根网线只能连两头，连不了三头。房间多了，就需要一个汇合点：这就是 Linux **网桥**（*bridge*）的作用。网桥是一台软件交换机，和交换机那一课里讲的完全一样。它有端口，会学习哪个 MAC 地址在哪个端口后面，还会把不知道往哪里发的东西泛洪出去。

插到网桥上的网卡就成了它的一个端口：我们说它以网桥为**主设备**（`master br0`）。这时它就不再充当 IP 网卡了。而网桥本身可以有地址：那是宿主机接入自己这台交换机所用的网卡，也是各个房间要用的网关。

| 办公室的交换机 | Linux 网桥 |
|---|---|
| 一个带插口的盒子 | `ip link add br0 type bridge` |
| 一根插在 3 号插口上的网线 | `ip link set veth-r master br0` |
| MAC 表 | `bridge fdb show br br0` |
| 插口列表及其状态 | `bridge link` |
| 交换机的管理地址 | 设置在 `br0` 上的 IP 地址 |

@labo conteneurs vue=reseau node=bohicon titre="内核里的交换机"
bohicon: ip netns add rouge => 第一个房间
bohicon: ip netns add bleu => 第二个房间（bleu 是法语“蓝”）
bohicon: ip link add br0 type bridge => 交换机
bohicon: ip addr add 10.0.0.1/24 dev br0 => 宿主机用这个地址接入
bohicon: ip link set br0 up => 打开它
bohicon: ip link add veth-r type veth peer name eth0 netns rouge => rouge 的网线
bohicon: ip link add veth-b type veth peer name eth0 netns bleu => bleu 的网线
bohicon: ip link set veth-r master br0 => rouge 在宿主机这头成为网桥的一个端口
bohicon: ip link set veth-b master br0 => bleu 也一样
bohicon: ip link set veth-r up => 打开宿主机这一头
bohicon: ip link set veth-b up => （对面那头还关着）
bohicon: ip -n rouge addr add 10.0.0.2/24 dev eth0 => rouge 的地址
bohicon: ip -n rouge link set eth0 up => rouge 打开自己那头
bohicon: ip -n bleu addr add 10.0.0.3/24 dev eth0 => bleu 的地址
bohicon: ip -n bleu link set eth0 up => bleu 也打开
bohicon: ip netns exec rouge ping -c 1 10.0.0.3 => rouge 通过网桥和 bleu 说话
bohicon: bridge link => 两个端口，都处于 forwarding 状态
bohicon: bridge fdb show br br0 => 网桥学到的东西：哪个 MAC 在哪个端口后面

在“网络”视图里跟着 ping 走。`rouge` 的 ARP 请求到达网桥，网桥把它泛洪到所有端口，包括通往 Bohicon 的那个。`bleu` 的回复回来时，网桥顺便记下了每个人的位置。没有一个字节离开过 Bohicon。

## 通往外界的门

`rouge` 能和 `bleu`、和宿主机说话。要走得更远，它需要任何局域网都需要的东西：一个网关，一台愿意转发数据包的路由器，还有地址转换，因为 10.0.0.2 在互联网上并不存在。没什么新鲜的：从第三阶段起，这就是家用路由器的工作。Bohicon 只是要为自己的房间们扮演家用路由器。

1. 在房间里，加一条指向宿主机的默认路由：`ip -n rouge route add default via 10.0.0.1`。
2. 在宿主机上，必须打开数据包转发：`net.ipv4.ip_forward = 1`。
3. 在宿主机上，为来自 10.0.0.0/24、且不是发回各房间的流量加一条 `MASQUERADE` 规则。

在 Bohicon 上，有个意外在等着你。

@labo conteneurs vue=reseau node=bohicon titre="那扇门，以及是谁关上了它"
bohicon: ip netns add rouge => 房间
bohicon: ip link add veth-r type veth peer name eth0 netns rouge => 一根直连的网线，不用网桥，简短起见
bohicon: ip addr add 10.0.0.1/24 dev veth-r => 宿主机这一头，将来的网关
bohicon: ip link set veth-r up => 打开
bohicon: ip -n rouge addr add 10.0.0.2/24 dev eth0 => 房间那一头
bohicon: ip -n rouge link set eth0 up => 也打开
bohicon: ip -n rouge route add default via 10.0.0.1 => 所有非本地的流量都走 Bohicon
bohicon: sysctl net.ipv4.ip_forward => 已经是 1：Docker 安装时打开了它
bohicon: iptables -t nat -A POSTROUTING -s 10.0.0.0/24 -o eth0 -j MASQUERADE => 通往办公室网络的地址转换
bohicon: ip netns exec rouge ping -c 1 -W 2 9.9.9.9 => 什么也没回来
bohicon: iptables -L FORWARD -v -n => 策略是 DROP，计数器刚刚动了
bohicon: iptables -I DOCKER-USER -i veth-r -j ACCEPT => 放行来自房间的流量
bohicon: iptables -I DOCKER-USER -o veth-r -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT => 并让回复进来
bohicon: ip netns exec rouge ping -c 1 9.9.9.9 => 房间连上了互联网

xx [Docker 比你先到一步] Docker 在安装时会把 `FORWARD` 链的策略设为 `DROP`。它只放行与它自己的网桥有关的流量。这是一个合理的安全选择，但它会悄无声息地弄坏这台机器上所有原本在转发数据包的东西：你手工建的命名空间、桥接的虚拟机、跑在同一台服务器上的路由器。Docker 提供了一条 `DOCKER-USER` 链，它在 Docker 自己的规则之前被遍历，供你放自己的规则。不要直接放进 `FORWARD`：Docker 每次重启都会重写它。

到这一步，你已经搭建了一个完整的容器网络：一个房间、一根网线、一台交换机、一个网关、一次地址转换。Docker 做的不比这更多。它只是用一条命令完成，用随机的名字，并在容器停止时把一切收拾干净。

## 放大镜下的 Docker

Bohicon 上已经装好了 Docker。安装时，它创建了一个网桥 `docker0`，地址是 172.17.0.1/16，还有配套的地址转换。我们启动一个 Web 服务器，找找它都布置了些什么。

@labo conteneurs vue=reseau node=bohicon titre="Docker 布置了什么"
bohicon: ip -br a => docker0 已经存在，172.17.0.1/16，状态 DOWN：还没有任何端口插上
bohicon: docker run -d --name web nginx => 一个 nginx 容器，在后台运行
bohicon: docker ps => 它在运行
bohicon: ip -br link => 宿主机上多了一块 veth… 网卡，docker0 变成 UP
bohicon: bridge link => 网线在宿主机这一头是 docker0 的一个端口
bohicon: docker exec web ip a => 容器里：eth0，172.17.0.2/16
bohicon: docker exec web ip r => 默认路由经过 docker0
bohicon: docker exec web cat /etc/resolv.conf => Bohicon 那份的副本
bohicon: iptables -t nat -S POSTROUTING => 整个 172.17.0.0/16 的地址转换
bohicon: ip netns => 空的：Docker 没把它的房间放在 ip netns 查看的地方

最后一行常常让人误解。`ip netns` 只列出注册在 `/run/netns/` 里的命名空间，而 Docker 把自己的放在别处（`/var/run/docker/netns/`）。要从宿主机进入一个容器的网络，用 `docker exec`，或者用 `nsenter` 加上它主进程的编号。

在经典版本的 Docker 里，容器的 MAC 地址 `02:42:ac:11:00:02` 并不是随机生成的。`02` 表示“本地管理的地址”。最后四个字节 `ac:11:00:02` 就是用十六进制写的 IP 地址：172.17.0.2。

## 发布端口：`-p 8080:80`

`web` 容器在 172.17.0.2 这个地址的 80 端口上监听。Bohicon 之外没有人知道这个地址，而地址转换只在一个方向上起作用：它让流量出去，不让流量进来。要让办公室网络里的人能访问它，就必须**发布**它。

`docker run -p 8080:80` 的意思是：“到达宿主机 8080 端口的东西，转给容器的 80 端口。”这就是端口转发，和第三阶段家用路由器上的一模一样，由 Docker 设置在 `nat` 表里：

- 在 `PREROUTING` 中，任何发往 Bohicon 某个地址的数据包都跳转到 `DOCKER` 链；
- 在 `DOCKER` 中，一条 `DNAT` 规则把目的地址 192.168.0.20:8080 换成 172.17.0.2:80；
- 在 `filter` 表中，`DOCKER` 链里的一条规则在这些流量穿往 `docker0` 时予以接受。

@labo conteneurs vue=reseau node=bohicon titre="一扇向办公室敞开的门"
bohicon: docker run -d --name web -p 8080:80 nginx => 一个发布在 8080 端口的 nginx
bohicon: docker port web => 发布情况的提示
bohicon: iptables -t nat -S PREROUTING => 发往 Bohicon 的流量都经过 DOCKER 链
bohicon: iptables -t nat -S DOCKER => 转发规则本身
bohicon: iptables -S DOCKER => 以及允许穿过的规则
dossou: curl -s http://192.168.0.20:8080/ => Dossou 从笔记本上打开网站
bohicon: docker logs web => nginx 看到的是 Dossou 的地址，而不是 Bohicon 的
bohicon: ss -tlnp => docker-proxy 也在 8080 端口监听

这个实验里有两个细节。

nginx 看到的是 Dossou 的真实地址。`DNAT` 只改目的地址，源地址保持不变。这对日志很方便，也是它和应用层中继的一个区别。

`ss` 里还有那个 `docker-proxy`。`DNAT` 规则只作用于*到达* Bohicon 的数据包。在 Bohicon 自己上面运行的 `curl http://localhost:8080/` 不经过 `PREROUTING`。所以 Docker 为这些情况启动了一个小中继，真正在这个端口上监听。

xx [Docker 绕过的防火墙] 你在 Bohicon 上装了防火墙，除 SSH 外拒绝一切入站流量。你发布了 `-p 8080:80`。网站照样能从整个网络访问。`DNAT` 发生在 `PREROUTING` 中，在路由决策**之前**：数据包不再是“发给 Bohicon 的”，而是“发给 172.17.0.2 的”，它走的是 `FORWARD`，从不经过 `INPUT`。入站规则，包括 ufw 的规则，都看不到它。如果某个服务只应该服务于本机，就把它发布在回环地址上：`-p 127.0.0.1:8080:80`。要过滤已发布的服务，把规则放进 `DOCKER-USER`。

## 你自己创建的网络

`docker0` 网桥是默认网络，它有两个缺点。所有不加说明就启动的容器都挤在一起。而且它们只能通过 IP 地址互相访问，而地址每次启动都会变。

现在的做法是为每个应用创建一个网络，用 `docker network create`。Docker 会新建一个网桥，名字是 `br-` 加上它标识符的开头部分，放在一个新的子网里（172.18.0.0/16，然后是 172.19……）。最重要的是，它还加上了**内置 DNS**：在这些网络里，每个容器都可以用名字访问。

这个 DNS 在每个容器里都以 `127.0.0.11` 这个地址应答。它知道同一网络中各容器的名字。其他一切问题，它都转给宿主机的 DNS 服务器。

@labo conteneurs vue=reseau node=bohicon titre="容器之间用名字"
bohicon: docker network create appli => 一个新网络，也就是一个新网桥
bohicon: docker network ls => bridge（docker0）、host、none，以及 appli
bohicon: docker run -d --name api --network appli traefik/whoami => 一个小 Web 服务，接在 appli 上
bohicon: docker run --rm --network appli alpine cat /etc/resolv.conf => 容器的 DNS 是 127.0.0.11
bohicon: docker run --rm --network appli alpine wget -qO- http://api/ => 用名字找到了 api
bohicon: docker run --rm alpine wget -qO- http://api/ => 在默认网络上，这个名字不认识
bohicon: docker run --rm alpine ping -c 1 -W 1 172.18.0.2 => 就算用地址，路也是封死的
bohicon: iptables -S DOCKER-ISOLATION-STAGE-2 => 把各个网络隔开的规则

`whoami` 的回复读起来像一张身份证。`Hostname` 是它标识符的开头部分，`IP` 那几行是它的地址，`RemoteAddr` 是正在查询它的那个一次性容器的地址，在 172.18.0.x 里：同一个网桥，没有任何转换。

最后两行显示了网络之间的隔离。默认网桥上的容器访问不到 `api`，即使知道它的地址也不行。Docker 设置了 `DOCKER-ISOLATION-STAGE-1` 和 `-2` 两条链，丢弃所有从它的一个网桥进来、又从另一个网桥出去的数据包。

这种划分是你的第一件安全工具：数据库只接在 API 的网络上，公开的 Web 服务器看不到它。

## 其他模式：`host` 和 `none`

除了 `bridge`，还有两个网络是一开始就存在的。

**`--network host`** 取消了房间：容器共享宿主机的命名空间、网卡、地址和端口。没有 veth，没有网桥，没有转换，所以没有性能损失，但也没有任何隔离。这样启动的 nginx 直接在 Bohicon 的 80 端口上监听，`-p` 也就没有意义了。它留给那些需要看到真实网络的工具，比如监控探针或 DHCP 服务器。

**`--network none`** 给的是一间没有门的房间：只有 `lo`。适合那些完全没有理由和网络打交道的处理任务。

@labo conteneurs vue=reseau node=bohicon titre="三种接入方式"
bohicon: docker run --rm alpine ip -br a => bridge：lo 和 eth0，在它自己的房间里
bohicon: docker run --rm --network host alpine ip -br a => host：和 Bohicon 的网卡一模一样
bohicon: docker run --rm --network none alpine ip -br a => none：只有 lo

## 那 Kubernetes 呢？

当容器成百上千、分布在几十台服务器上时，就要把它们的部署交给一个编排器。到 2026 年，这几乎总是 **Kubernetes**。它的网络建立在你刚刚操作过的那些部件之上，再加上几个新想法。模拟器不演示它，但你读起来不会有困难。

- **Pod。** Kubernetes 部署的不是容器，而是 *pod*：一个或多个容器，共享**同一个**网络命名空间，因此共用一个地址和一个 `localhost`。同一个 pod 里的两个容器通过 `127.0.0.1` 互相通信。
- **每个 pod 一个地址，pod 之间不做转换。** 这是 Kubernetes 的基本规则：每个 pod 都有自己的地址，任何 pod 都能访问任何其他 pod，无论在哪台服务器上，都不经过 NAT。这与 Docker 的模型正好相反，在 Docker 里每台宿主机都把自己的容器藏在自己的地址后面。
- **网络插件（CNI）。** Kubernetes 不规定*怎样*兑现这个承诺。由插件负责：Flannel 在服务器之间封装数据包（VXLAN），Calico 用 BGP 通告 pod 的路由（见[动态路由](#/livre/routage-dynamique)那一课），Cilium 用 eBPF（加载到内核中的程序）完成一切。
- **Service。** Pod 会死亡，再以新的地址重生。Service 给它们一个稳定的虚拟地址（*ClusterIP*），没有任何网卡持有这个地址：由 kube-proxy 用 iptables 或 nftables、或者由 eBPF 设置的转换规则，会即时把它换成某个活着的 pod 的地址。这就是 Docker 的 `DNAT`，外加负载均衡。
- **集群 DNS。** CoreDNS 给每个 Service 一个形如 `api.boutique.svc.cluster.local` 的名字，就像 Docker 的内置 DNS。
- **入口。** 要接收来自互联网的流量，就在前面放一个负载均衡器和一个 HTTP 路由器。传统的对象叫 Ingress；它的继任者 **Gateway API** 如今是推荐的做法。
- **NetworkPolicy。** 默认情况下，任何 pod 都能和任何 pod 通信。NetworkPolicy 是 pod 之间的防火墙，用标签来描述：“只有 `api` pod 可以访问 `base` pod 的 5432 端口。”

| 在 Docker 中 | 在 Kubernetes 中 |
|---|---|
| 一个容器，一个命名空间 | 一个 pod，多个容器共用一个命名空间 |
| `docker0` 以及通往外部的转换 | CNI 插件，pod 之间不做转换 |
| `-p 8080:80` | 一个 Service（NodePort 或 LoadBalancer） |
| 内置 DNS，`127.0.0.11` | CoreDNS 和以 `.svc.cluster.local` 结尾的名字 |
| 通过隔离分开的网络 | NetworkPolicy |

cc 更进一步。**Podman** 可以不用 root 运行容器。由于无权在宿主机上创建真正的网卡，它借助 **pasta** 在用户空间中转发容器的流量。**macvlan** 和 **ipvlan** 让容器直接在物理网络上获得地址，不用网桥，也不用转换。在安全方面，要记住内核是共享的：容器能很好地隔离网络，但面对内核漏洞时，它的隔离远不如虚拟机。

## 练习

练习按顺序把整节课走一遍。你先亲手搭出两个容器、一个网桥和一扇门，再在 Docker 里找到这些部件，一直到容器之间用名字互访。

@tp conteneurs

## 要点回顾

- 容器是宿主机上的一组进程，被放在一个**网络命名空间**里：有它自己的网卡、地址、路由、邻居、端口和防火墙规则。
- **veth** 是一根两头的网线，一头在房间里，一头在宿主机上。只有两头都打开时它才有载波。
- Linux **网桥**是内核里的交换机；它的 IP 地址充当容器的网关。
- 要出去，需要默认路由、`ip_forward` 和地址转换。Docker 会把这些都设置好，并把 `FORWARD` 的策略设为 `DROP`：你自己的规则要放进 `DOCKER-USER`。
- `-p 8080:80` 是 `PREROUTING` 中的一条 `DNAT`。它经过 `FORWARD` 而不是 `INPUT`，因此会绕过入站防火墙。本地服务要发布在 `127.0.0.1` 上。
- 每个应用创建一个网络：它带来内置 DNS（`127.0.0.11`）和网络之间的隔离。
- Kubernetes 给每个 pod 一个地址，pod 之间不做转换。Service 是经过转换的虚拟地址，NetworkPolicy 在 pod 之间进行过滤。

## 项目

@quiz
? 同一台服务器上，两个容器各自在 80 端口监听。为什么没有冲突？
- Docker 偷偷改掉了其中一个的端口
+ 每个容器都在自己的网络命名空间里监听，命名空间有自己的端口
- 内核让它们轮流使用这个端口
= 监听的端口属于命名空间。只有把两者发布到宿主机的同一个端口上时，才会出现冲突。
? 你刚创建了一根 veth 网线。宿主机这一头已经打开，但 ip link 显示它是 NO-CARRIER。缺了什么？
- 这一头的 IP 地址
+ 打开命名空间里的另一头
- 把网线插到网桥上
= veth 只有两头都是 UP 时才有载波。地址或网桥都改变不了这一点。
? 在一台装了 Docker 的服务器上，你手工建的命名空间能访问宿主机，却上不了互联网。默认路由和 MASQUERADE 都已就位。你该看哪里？
- 容器的 ARP 表
+ FORWARD 链，Docker 把它设成了 DROP
- /etc/resolv.conf
= Docker 把 FORWARD 的策略设为 DROP。iptables -L FORWARD -v -n 能看到计数器在上涨。修正要放在 DOCKER-USER 里。
? 宿主机上的防火墙除 SSH 外拒绝一切入站流量。你运行 docker run -p 8080:80 nginx。从网络上能访问这个网站吗？
- 不能，INPUT 链会拦住它
+ 能：DNAT 发生在路由之前，数据包经过的是 FORWARD 而不是 INPUT
- 只能从宿主机本身访问
= 这是一个经典陷阱。如果服务是本地的，就发布在 127.0.0.1 上，并在 DOCKER-USER 里过滤。
? 在 Docker 的默认网络上，一个容器用名字找不到另一个容器。你怎么办？
- 把名字加到宿主机的 /etc/hosts 里
+ 用 docker network create 创建一个网络，把两个容器都接上去
- 用 -p 发布两个容器
= 只有你自己创建的网络才有内置 DNS（127.0.0.11）。默认网桥只认地址。
? 为什么 ip netns 看不到 Docker 容器？
- 因为容器没有网络命名空间
+ 因为 Docker 把它的命名空间注册在 /run/netns 以外的地方
- 因为要 root 才能看到
= 命名空间确实存在。要从宿主机进去，用 docker exec，或者用 nsenter 加上容器进程的编号。
? 在 Kubernetes 中，pod 的网络和单台宿主机上 Docker 的网络有什么不同？
- pod 没有 IP 地址
- 每个 pod 都藏在所在服务器的地址后面
+ 每个 pod 都有自己的地址，任何 pod 访问任何其他 pod 都不需要转换
= 这是 Kubernetes 的基本规则。CNI 插件来实现它，可以用封装、BGP 或 eBPF。

@projet titre="两个容器，一个网桥，一扇门" questions=7 tp=conteneurs
