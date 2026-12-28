# VPN

résumé: 一条加密隧道让两台相距遥远的机器以为自己在同一个网络里。WireGuard 怎样把一个数据包装进另一个数据包，为什么在它那里一把公钥同时取代了密码和路由表，以及怎样让隧道穿过一道关着的防火墙。

Edem 那个市场的备份存放在 **Lokossa** 上，这是在 Savalou 同一家托管商那里租的一台机器。Lokossa 没有公网地址。它待在一个小小的私有网络 10.0.0.0/24 里，只有 Savalou 通过第二块网卡能碰到它。这是有意为之：互联网连不到的机器，互联网也就攻击不了。

所以，Edem 想取回一个备份文件时，必须绕道 Savalou。先 SSH 登录 Savalou，再从那里登录 Lokossa，然后把文件复制两次。行得通，但很麻烦，而且每多一个工具（一个数据库、一个 Web 管理界面），就要多绕一次路。

他更希望的是：他放在家里、躲在路由器 Sô 后面的笔记本电脑，表现得**就像插在托管商机房里一样**。敲下 `ssh 10.0.0.2`，直接就到了 Lokossa。这正是 **VPN**（*Virtual Private Network*，虚拟专用网络）做的事。

!! [开始之前] 本课用到了很多已经学过的东西：[路由](#/livre/routage)（路由条目、网关）、路由器的 [NAT](#/livre/nat)、[UDP](#/livre/couche4)、在 [TLS](#/livre/tls) 和 [SSH](#/livre/ssh) 中见过的公钥原理，以及 Savalou 的[防火墙](#/livre/parefeu)。

## 包里套包

这个想法一句话就能说完：把一个完整的 IP 数据包（连同报头）加密，作为载荷塞进另一个懂得穿越互联网的数据包里。

Edem 发往 Lokossa 的数据包带的是私有地址 10.0.0.2。原样扔到互联网上，第一个碰到的路由器就会把它丢掉：那里没有人知道“10.0.0.2”在哪儿，而且成千上万个私有网络都在用这个地址。而包着它的那个数据包，是从 Edem 家的路由器（82.238.22.47）发往 Savalou（203.0.113.20），两个所有路由器都认识的公网地址。Savalou 拆开包装，取出原来的数据包，转发到它的私有网络上。

这叫做**隧道**。这个词有点误导，因为什么也没挖：既没有电缆，也没有预留的路径。包装好的数据包和其他人走同样的路。只是从两端看来，就好像有一根线把两台机器连在了一起。

@anim tunnel

有两个词总是出现。**封装**是包装这件事。**加密**是让包装变得不透明的东西。两者可以只有其一：有些隧道（GRE、VXLAN，在容器那一课还会遇到）只包装、不隐藏，仅仅是为了让一个网络架在另一个网络之上。今天所说的 VPN，两者都做。

### 窃听者看到什么

设想有人在 Edem 的路由器和 Savalou 之间的某处监听流量：互联网服务商、路上的某个路由器、酒店的 Wi-Fi。他能看到：

- 路由器的地址和 Savalou 的地址；
- UDP 目的端口（51820）；
- 每个数据包的大小和经过的时间。

他看不到 Lokossa 的地址，看不到里面用的协议和端口，当然也看不到内容。在他看来，Edem 在和 Savalou 说话，仅此而已。

ii [VPN 不会让你隐身] 加密保护的是在隧道里传输的东西，而不是两端发生的事。Savalou 能看到从隧道里出来的一切。有人向你推销“匿名用”的 VPN 时，请记住这一点：你只是把信任从互联网服务商转移给了运营 VPN 的公司。这可以是个好选择（比如在公共 Wi-Fi 上），但它是一个选择，而不是隐身斗篷。而且你访问的网站照样能通过 cookie 和账号认出你。

## IPsec、OpenVPN、WireGuard

VPN 领域主要有三大家族。

**IPsec** 最古老，也最标准化。它诞生于 1990 年代，与 IPv6 一同出现，后来又被移植到 IPv4。它在 IP 层本身加密：加密后的数据包有自己的协议号（ESP，协议 50），密钥通过另一个协议 IKE 在 UDP 500 端口上协商。企业路由器、商用防火墙和各家云都支持它，因此它仍然是连接两栋楼、或者把办公室连到云上的常用选择。不过它的名声是“庞然大物”：几十个选项，两边都要选算法，出了故障，错误消息几乎什么也不说明。

**OpenVPN** 于 2001 年发布，走了另一条路：一个普通程序，运行在内核之外，依靠 TLS，也就是 HTTPS 用的那套加密。它到哪儿都能通，甚至在某个网络封掉一切时，还能走 TCP 443 端口。很长时间里，它是个人和小机构的 VPN。代价是：每个数据包都要在内核和程序之间来回一趟，很耗处理器。

**WireGuard** 是后来者。Jason Donenfeld 在 2016 年发布了它，2020 年它进入 Linux 内核（5.6 版）。它的原则是：取消所有选择。只有一套算法，一次定死（Curve25519 用于密钥交换，ChaCha20-Poly1305 用于加密，BLAKE2s 用于摘要，全部按照 Noise 框架组装）。配置只要十行。代码也足够短，大约 4000 行，一个人就能从头读到尾，而 OpenVPN 和 IPsec 的实现动辄几十万行。

如果哪天它的某个算法出了漏洞，不会有任何协商：发布一个新版本，所有人一起换。这是一个赌注，而且是公开承认的赌注。我们要搭建的就是这种 VPN。

## 每台机器两把钥匙

WireGuard 没有账号，也没有密码。每台机器有一对**密钥**：一把私钥，自己留着；一把公钥，发给别人。两台机器要通信，各自必须知道对方的公钥。就这么简单。

@labo vpn vue=coupe node=savalou titre="生成密钥"
savalou: apt install wireguard-tools => WireGuard 模块已经在内核里了，缺的是配置它的工具 wg 和 wg-quick
savalou: wg genkey | tee /etc/wireguard/privatekey | wg pubkey | tee /etc/wireguard/publickey => 一把私钥，保存下来，再由它推出公钥
savalou: ls -l /etc/wireguard => 两个文件；私钥谁都能读
savalou: chmod 600 /etc/wireguard/privatekey => 从此只有 root 能读
savalou: cat /etc/wireguard/publickey => 这一把可以用邮件发送、公开发布、写在黑板上
edem: sudo apt install wireguard-tools => Edem 这边也一样
edem: wg genkey | sudo tee /etc/wireguard/privatekey | wg pubkey | sudo tee /etc/wireguard/publickey => 他自己的一对

一把 WireGuard 密钥有 32 个字节，用 base64 写成以 `=` 结尾的 44 个字符。`wg genkey` 随机生成它们。`wg pubkey` 由私钥算出公钥；反向计算则无法做到，正因如此，公开其中一把不必担心另一把。

`ls -l` 那一行暴露了一个常见的缺陷：私钥文件是用默认权限创建的，机器上任何账号都能读。顺便说一句，在真正的 Linux 上，`wg genkey` 会给出警告提醒你。通常的补救办法是在生成密钥之前先敲 `umask 077`，或者事后用 `chmod 600` 修正。

所以每台机器只凭密钥认出它的对端，别的一概不认。不认主机名，也不认地址。我们会看到，正是这一点让 WireGuard 在 Edem 的笔记本换网络时那么从容。

## 建立隧道

两台机器已经交换了公钥，各自写好了一个小文件 `/etc/wireguard/wg0.conf`。Savalou 的文件大意是：“我是 10.8.0.1，在 51820 端口监听，我认识一个对端，这是它的密钥，10.8.0.2 归它。”Edem 的文件是：“我是 10.8.0.2，我的对端在 203.0.113.20 的 51820 端口；10.8.0.0/24 和 10.0.0.0/24 经由它。”

10.8.0.0/24 这个网络是专门为此编的。它是**隧道**的网络：两端各一个地址。唯一的要求是不能和两边已有的网络重叠。

@labo vpn opt=pret vue=echelle node=edem titre="第一次接触"
savalou: cat /etc/wireguard/wg0.conf => [Interface] 描述 Savalou，[Peer] 描述 Edem
edem: sudo cat /etc/wireguard/wg0.conf => 同样的内容，从另一端看
savalou: wg-quick up wg0 => 每一行 [#] 都是 wg-quick 替你执行的一条命令
edem: sudo wg-quick up wg0 => 一块网卡、一个地址，还有几条路由
edem: ping -c 2 10.8.0.1 => 穿过隧道
edem: sudo wg => Edem 这边的隧道状态
savalou: wg => Savalou 那边：它现在知道路由器的地址了
edem: ip route => 有两条路由经过 wg0

第一次 ping 的时候，仔细看时序视图。在 ICMP 数据包之前，先交换了两条 WireGuard 消息：这就是**握手**。Edem 发出一条 148 字节的发起消息，Savalou 回复 92 字节，这次简短的交换就足以让双方证明自己持有预期的密钥，并生成一把会话密钥。数据随即跟上。

只要隧道还在用，大约每两分钟就重新握手一次，换一把全新的会话密钥。就算有人哪天偷到了一把会话密钥，也只能读到两分钟的流量。

### wg-quick、网卡和路由

`wg-quick` 只是一个图方便的脚本。以 `[#]` 开头的那些行显示了它实际做的事：

1. `ip link add wg0 type wireguard` 创建一块虚拟网卡。它没有电缆，也没有 MAC 地址；交给它的一切都进入隧道。
2. `wg setconf` 给它配上密钥、端口和对端（文件里 `wg` 工具能看懂的那部分）。
3. `ip address add` 给它配上 [Interface] 段里的地址。
4. `ip link set mtu 1420 up` 启用它，最大包长比平常小一点。后面会再讲。
5. 对 `AllowedIPs` 里列出的、还没被网卡地址覆盖的每个网络，添加一条通往 `wg0` 的路由。

`wg` 的输出要逐行看。最重要的是 `latest handshake`。只要它没出现，隧道就没有建立，不管 `ip link` 怎么说。而在 Savalou 这边，`endpoint` 显示了一个从没人告诉过它的地址：Edem 家路由器的地址，加上 NAT 选的端口。Savalou 是在收到第一个通过认证的数据包时学到的。

## AllowedIPs，核心思想

配置里有一行几乎包揽了全部工作：`AllowedIPs`。它双向起作用。

**发送时**，它是一张路由表。当一个发往 10.0.0.2 的数据包进入 `wg0`，WireGuard 查找哪个对端的 AllowedIPs 里有这个地址，然后为它加密。只有一个对端时，这个问题显得多余。有十个对端时（Edem 的笔记本、他妹妹的、科托努的办公室），就是它决定谁收到什么。

**接收时**，它是一道身份检查。一个数据包到达，用 Edem 的密钥解密；WireGuard 查看它的源地址。如果不在 Edem 的 AllowedIPs 里，数据包就被丢弃。所以 Edem 无法冒充隧道里的另一台机器，即使他篡改自己的数据包也不行。

WireGuard 的作者把这叫做**密钥路由**（*cryptokey routing*）。地址绑定到密钥，密钥绑定到地址。

@labo vpn opt=pret vue=echelle node=edem titre="一个对不上的地址"
savalou: wg-quick up wg0 => 重新建立隧道
edem: sudo wg-quick up wg0 => 两边都要
edem: ping -c 1 10.8.0.1 => 一切正常
savalou: wg set wg0 peer RXOyq88/JsUqfUeGUWl73hNISDgb/QwSQgM68TtNzqY= allowed-ips 10.8.0.99/32 => Savalou 不再把 10.8.0.2 分给 Edem 的密钥
edem: ping -c 2 -W 1 10.8.0.1 => 隧道还在，密钥也对，可是
savalou: wg show wg0 allowed-ips => Edem 的密钥，以及它被允许使用的地址

在时序视图中，加密的数据包确实到了 Savalou，它也解密了……然后一声不响地丢掉。`ping` 里什么也没有，日志里也什么都没有。头几次会让人摸不着头脑，但道理很清楚：数据包的源地址是 10.8.0.2，而 Edem 的密钥已经无权使用这个地址了。

当隧道已建立（握手很新）却什么也不通时，首先要复查的是两边的 AllowedIPs。

## 线上传的是什么

用 tcpdump 仔细看看 Edem 的网线上传的是什么，再看看隧道网卡上过的是什么。这一次，目标是 Savalou 后面的 Lokossa 本身。

@labo vpn opt=pret vue=trame node=edem titre="两次抓包，一个 ping"
savalou: sysctl -w net.ipv4.ip_forward=1 => Savalou 同意在网卡之间转发
savalou: wg-quick up wg0 => 托管商这端的隧道
edem: sudo wg-quick up wg0 => 家里这端
edem: sudo tcpdump -n -c 2 -i eth0 udp port 51820 & sleep 0.1; ping -c 1 10.0.0.2 => 在真实网卡上：只有 UDP
edem: sudo tcpdump -n -c 2 -i wg0 & sleep 0.1; ping -c 1 10.0.0.2 => 在隧道网卡上：ping，明文
edem: sudo tcpdump -n -X -c 1 -i eth0 udp port 51820 & sleep 0.1; ping -c 1 10.0.0.2 => 逐字节看内容：无法读懂
edem: ip link show wg0 => mtu 1420

在 `eth0` 上，只能看到一个发往 Savalou 的 128 字节 UDP 数据报，以及一个返回的。在 `wg0` 上，看到的是普通的 ping，从 10.8.0.2 到 10.0.0.2。这是同一个数据包，包装前和包装后。

这 128 个字节很好算。ping 数据包是 84 字节（20 字节 IP 报头，8 字节 ICMP，56 字节数据）。WireGuard 把它填充到下一个 16 的倍数，即 96，好稍微模糊一下大小。它再加上 16 字节报头（消息类型、会话编号、一个计数器）和 16 字节的校验标签，证明途中没有被改动。96 + 16 + 16 = 128。

### 为什么是 1420

每个进入隧道的数据包出来时都会变大：32 字节 WireGuard，8 字节 UDP，再加一个新的 IP 报头，IPv4 是 20 字节，IPv6 是 40 字节。最坏情况下多出 80 字节。而互联网上大多数链路每个包最多只接受 1500 字节。一个 1500 字节的数据包进入 `wg0`，包装后会变成 1580 字节，太大，过不去。

所以 wg-quick 把隧道网卡设成 1500 − 80 = 1420。使用它的程序按这个大小构造数据包，包装后正好放得进真实网络的 1500 字节。

在某些连接上（走 PPPoE 的光纤、4G、下面还有一层隧道），真实网络甚至提供不了 1500 字节。症状是一个经典问题：ping 通，SSH 能连上，但一个很重的网页或一次 `scp` 传到一半就卡住。这时就把 [Interface] 段里的 `MTU =` 调低到 1380 或 1280，直到能通为止。

### 回程

ping Lokossa 比 ping Savalou 多需要一行：`ip_forward`。没有它，Savalou 从 `wg0` 收到数据包，发现是发给另一台机器的，就把它丢掉，就像任何不是路由器的机器那样。练习里你会亲眼看到这个差别。

还有第二个条件，在这里没被注意到：Lokossa 必须知道怎么回复。它收到一个来自 10.8.0.2 的数据包，一个它不认识的地址，于是把回复发给自己的网关。碰巧它的网关就是 Savalou，而 Savalou 知道 10.8.0.0/24 在 `wg0` 后面。一切顺利。

如果在一家公司里，私有网络的网关是另一台路由器，回复就会发到那台路由器，而它对 10.8.0.0/24 一无所知，会把回复发往互联网。两种解决办法：在那台路由器上加一条路由“10.8.0.0/24 经由 VPN 机器”，或者让 VPN 机器做 NAT，让数据包看起来是它发出的。前者更干净，后者不用麻烦任何人。

## 密钥出了岔子

如果 Savalou 不认识 Edem 的密钥，会发生什么？可以通过删除这个对端来模拟。

@labo vpn opt=pret vue=echelle node=edem titre="对谁都不回应的端口"
savalou: wg-quick up wg0 => Savalou 在 51820 端口等着
savalou: wg set wg0 peer RXOyq88/JsUqfUeGUWl73hNISDgb/QwSQgM68TtNzqY= remove => 它忘掉了 Edem 的密钥
edem: sudo wg-quick up wg0 => Edem 什么都没改
edem: ping -c 2 -W 1 10.8.0.1 => 没有回应
edem: sudo wg => 没有“latest handshake”：发出 148 字节，什么也没收到
savalou: wg => 一个对端都没有了
savalou: tcpdump -n -c 1 -i eth0 udp port 51820 => Edem 的消息确实到了，每五秒一次

Savalou 收到发起消息，认不出密钥，于是**什么也不回**。没有错误消息，也没有“拒绝”。在 Edem 看来，Savalou 就像不存在一样。Edem 这边，WireGuard 每五秒重试一次，一分半钟后放弃，直到下一次有数据包要发。

这种沉默是有意的。在互联网上扫描开放端口的机器人，从 51820 端口得不到任何回应，无论后面有没有 WireGuard。它甚至无法知道那里运行着 VPN。对比一下 SSH，它会向任何连上来的人报出自己的版本。

排障时，记住这个症状：**“transfer: 0 B received”且没有握手**。可能的原因依次是：公钥抄错了（某一边）、防火墙封了 UDP 端口、`Endpoint` 写错了。说到防火墙，它正等着我们呢。

## 隧道与防火墙

上一课里，Savalou 有了一道默认关闭的防火墙。把它重新装上，看看它对隧道怎么想。

@labo vpn opt=pret vue=coupe node=savalou titre="给隧道开一扇门"
savalou: sed -i 's/edm/edem/' /root/parefeu.nft => 上一课的笔误，已修正
savalou: nft -f /root/parefeu.nft => Savalou 的防火墙，策略为 drop
savalou: wg-quick up wg0 => Savalou 这端的隧道
edem: sudo wg-quick up wg0 => Edem 那端
edem: ping -c 1 -W 2 10.8.0.1 => 没有
savalou: journalctl -k -n 2 => 防火墙丢弃了一个发往 51820 端口的数据报
savalou: nft insert rule inet filter input udp dport 51820 accept => 打开 WireGuard 的端口，放在链的最前面
edem: ping -c 4 10.8.0.1 => 下一次握手通过了；最初的几个数据包一直在等
edem: ssh -o ConnectTimeout=3 -o StrictHostKeyChecking=accept-new admin@10.8.0.1 hostname => 经隧道 SSH：没有任何回应
savalou: nft insert rule inet filter input iifname wg0 tcp dport ssh accept => 接受 SSH，前提是它从 wg0 进来
edem: ssh -o StrictHostKeyChecking=accept-new admin@10.8.0.1 hostname => 这次通了（Savalou 换了一个新地址被访问，它的密钥又被记录了一次）
savalou: nft list chain inet filter input => 两条新规则在最上面

两扇门，而不是一扇。

第一扇让发往 51820 的 UDP 数据报进来。把这个端口向全世界开放没什么可担心的，这和以前的 SSH 端口不同：WireGuard 只回应它认识的密钥，上一课的那个机器人从中什么也得不到。

第二扇更微妙。解密之后，Edem 的 SSH 数据包会**再过一遍防火墙**，就像它刚从 `wg0` 网卡进来一样，源地址是 10.8.0.2。而现有的 SSH 规则只接受 82.238.22.47，即路由器的地址。数据包落到策略上，被丢弃。所以才需要 `iifname wg0 tcp dport ssh accept` 这条规则。

这是个好消息：防火墙仍然掌控着从隧道里出来的东西。VPN 不是通行证，你可以为每个对端决定它有权访问什么。

要一路到达 Lokossa，还差 **forward** 链，它的策略也是 drop：这是练习的最后一步。

## 其他形式的 VPN

Edem 的搭建方式是**远程访问**：一台笔记本加入一个网络。还可以把两个完整的网络连起来，即**站点到站点**。设想市场在帕拉库开了一家分店，有自己的网络 192.168.20.0/24，用一台小 Linux 机器当路由器。它的配置会是这样：

```
[Interface]
Address = 10.8.0.3/24
PrivateKey = (帕拉库路由器的私钥)

[Peer]
PublicKey = (Savalou 的公钥)
Endpoint = savalou.reseau.fr:51820
AllowedIPs = 10.8.0.0/24, 10.0.0.0/24
PersistentKeepalive = 25
```

在 Savalou 那边，再加一个对端，`AllowedIPs = 10.8.0.3/32, 192.168.20.0/24`。帕拉库所有以这台路由器为网关的机器，不用装任何东西就能到达 Lokossa。这和 Edem 的配置几乎一样，只差一行：变化在于，对端后面是**一整个网络**。

### Keepalive：让门虚掩着

`PersistentKeepalive = 25` 这一行从一开始就在 Edem 的配置里。它的存在是因为 NAT。路由器 Sô 会记住经过它的每一次 UDP 交换，但只记几十秒。过了这段时间没有数据包，它就忘掉这个映射，Savalou 再发往路由器的数据包就找不到人了。

只要 Edem 先开口，就没问题。但如果 Savalou 需要主动联系 Edem，就得让这条通道一直开着。于是有了这个每 25 秒发送一次的小空包。像 Savalou 这样有公网地址的机器，就不需要它。

### 跟着笔记本走的隧道

合上笔记本，坐火车去科托努，连上一家咖啡馆的 Wi-Fi。Edem 的公网地址变了。对 IPsec 或 OpenVPN 来说，这往往意味着要重新协商一次连接。WireGuard 则毫不在意。下一个到达 Savalou 的已认证数据包带着新的源地址，Savalou 只需更新这个对端的 `endpoint`。出发前打开的 SSH 会话，可以一路坚持到目的地。

这也是密钥路由的一个结果：Savalou 凭密钥认出 Edem，而不是凭地址。

### 全部流量，还是一部分？

Edem 的隧道只承载发往 10.8.0.0/24 和 10.0.0.0/24 的流量。其余的（YouTube、银行、系统更新）仍然直接走路由器。这叫做**分离隧道**（*split tunnel*）。

反过来，用 `AllowedIPs = 0.0.0.0/0, ::/0`，**一切**都走隧道：商业 VPN 就是这样做的，企业 VPN 在雇主希望所有流量都经过自己的防火墙时也是这样。这时 wg-quick 就得耍点花招，因为指向 `wg0` 的默认路由会把发给 Savalou 本身的加密数据包也卷进去，隧道就会咬住自己的尾巴。它给自己的数据包打上标记，再加一张路由表，用规则（`ip rule`）按标记选择路由表。

ii [模拟器的一个局限] 模拟器还不支持这些路由规则。如果你用 wg-quick 尝试 `AllowedIPs = 0.0.0.0/0`，它会拒绝，并说明原因。在真正的 Linux 上，这是可行的。

### 网状网络

三四台机器时，密钥可以手工管理。五十台笔记本时，这就成了一份专门的工作。**Tailscale**、**NetBird** 或 **ZeroTier** 这样的服务（还有 **Headscale**，一个能在自己家里干 Tailscale 那份活的自由软件服务器）把一切都自动化了。每台机器用公司账号登录，一台中央服务器分发公钥，每台机器**直接**与其他每一台建立 WireGuard 隧道：这就是**网状**（*mesh*）网络，没有一台让所有流量都必须经过的服务器。

最巧妙的地方在别处：这些机器大多在 NAT 后面，有时是两层，谁也无法直接连到谁。这些工具用的是 NAT 那一课讲过的技巧：两边同时发一个数据包，互相为对方打开通道。失败时，就让加密流量经过一个中继。

### 多条链路，一个网络：SD-WAN

再看一家有总部和十几家分支机构的公司。每家分支都有光纤，还有另一家运营商的 4G 备用路由器，因为单独一条线路总会在某个月末结账日出问题。手工搭建并监控二十条隧道，每条还要走两条链路，工作量很大。

**SD-WAN**（*software-defined WAN*，软件定义广域网）把这项工作自动化了。在每个站点放一台盒子，或者就是一台普通机器。它通过**所有**可用的链路同时建立通往其他站点的加密隧道（IPsec 或 WireGuard）。它持续测量每条链路的延迟、丢包和抖动。然后按照在中央控制台上一次写好的规则，把每类流量送到当时最好的链路上：视频会议和收银走最稳定的链路，备份走最便宜的。光纤一断，几秒钟内一切切换到 4G，没人需要动手。

许多公司就这样用两家不同运营商的普通互联网接入，取代了昂贵的专线。商业产品常常再加上一些由云端提供的安全功能，这时就叫 **SASE**。标签之下没有任何魔法：隧道、路由表、测量和选择规则。全都是你已经知道的东西。

ee [2013 年以来的变化] 2013 年，企业 VPN 意味着一台 IPsec 或 OpenVPN 设备、一个要安装的客户端程序，以及没人看得懂的设置。个人用户还经常用 **PPTP**，这是微软的一个协议，其加密早在多年前就被攻破了；苹果在 2016 年把它从自己的系统中移除。同样在 2013 年，爱德华·斯诺登的揭秘掀起了大众 VPN 的热潮。WireGuard 在 2020 年进入 Linux，随后被 Windows、macOS、Android 和 iOS 采用，让一切都变简单了：几乎所有商业 VPN 都在用它，Cloudflare 把它作为 WARP 服务的基础，在许多公司里，网状网络取代了让所有流量都经过的“中央 VPN”。人们还谈到**零信任**（*zero trust*）：不再信任任何“在网络里”的人，而是在每次访问时、逐台机器地核实身份。

cc [更进一步] WireGuard 隧道既能承载 IPv6，也能承载 IPv4，它本身也可以通过 IPv6 传输：只需在 `Address` 和 `AllowedIPs` 中加入另一族的地址。**预共享密钥**（`PresharedKey`，用 `wg genpsk` 生成）增加了第二层保密，是为量子计算机能破解 Curve25519 的那一天准备的。要让隧道开机启动，`systemctl enable wg-quick@wg0` 就够了。文件里的 `PostUp` 和 `PreDown` 段可以在隧道启用和停用时执行一条命令（比如一条防火墙规则）。

## 动手试试

练习按真实的顺序把一切走一遍：先手工一块块搭好 Savalou，看清每条命令的作用；再用文件和 wg-quick 配置 Edem，就像平常那样；然后是转发到 Lokossa；最后是防火墙，要说服它放行隧道，又不多开任何东西。

@tp vpn

## 要点回顾

- VPN 把完整的 IP 数据包加密后，装进懂得穿越互联网的其他数据包里。从两端看，就像有根线连着两台机器；从互联网上看，只有两个公网地址在交换 UDP。
- WireGuard 用一对密钥识别每台机器。私钥永远不离开所在的机器（`chmod 600`），公钥复制到对端。
- `AllowedIPs` 在发送时（为哪个对端加密数据包）和接收时（该对端可以使用哪些源地址）都起作用。隧道建立了却什么都不通，问题常常出在它身上。
- `wg` 显示隧道的真实状态：没有 `latest handshake`，就没有建立。WireGuard 从不回应不认识的密钥，这让它对机器人隐身，但也让错误悄无声息。
- 隧道网卡的 MTU 是 1420，以便包装后放得进网络的 1500 字节。
- 要访问 VPN 服务器后面的机器，需要 `ip_forward`、一条回程路由，以及放行的防火墙：input 上放行隧道的 UDP 端口，并在 input 和 forward 上放行从隧道出来的流量。
- `PersistentKeepalive` 让 NAT 里的通道保持打开。分离隧道只承载列出的网络，完整隧道承载一切。

## 项目

@quiz
? Edem 通过隧道 SSH 连接 Lokossa 时，一个窃听者在 Edem 的路由器和 Savalou 之间监听。他能知道什么？
- Edem 在用 SSH 连接 10.0.0.2
+ 路由器和 Savalou 在 51820 端口交换 UDP 数据报，以及它们的大小
- 什么都不知道，连地址都看不到
= 原始数据包（包括地址和端口）被加密在载荷里。包装本身是一个普通的 UDP 数据报：它的地址、端口和大小仍然可见，否则就无法投递。
? 隧道已建立（wg 显示最近有“latest handshake”），但 ping 10.8.0.1 没有回应。首先该查哪里？
+ 两边的 AllowedIPs
- 公钥：肯定有一把是错的
- UDP 端口，一定被封了
= 握手成功证明密钥正确、端口开放。如果数据包到了却被悄悄丢弃，通常是因为它们的源地址不在对端的 AllowedIPs 里，或者目的地址没有分配给任何对端。
? Savalou 不认识 Edem 的公钥。Edem 尝试建立隧道时会收到什么？
- 一条“未知密钥”消息
- 一条 ICMP“端口不可达”消息
+ 什么也收不到
= WireGuard 从不回应无法认证的消息。正是这一点让它对扫描互联网的机器人隐身，也让这类错误悄无声息：只有缺少“latest handshake”才会暴露问题。
? 为什么 wg-quick 把 wg0 网卡的 MTU 设为 1420？
- 因为 WireGuard 加密不了超过 1420 字节的数据
+ 为了让数据包包装后（最多多出 80 字节）仍放得进网络的 1500 字节
- 为了给 TCP 报头留出空间
= 包装会加上 32 字节 WireGuard、8 字节 UDP 和 20 或 40 字节 IP。最坏情况 80 字节：1500 − 80 = 1420。
? Edem 能连到 10.8.0.1，却连不到 Savalou 后面的 Lokossa（10.0.0.2）。隧道和 AllowedIPs 都没问题。Savalou 上缺了什么？
- 给 Lokossa 的第二块 WireGuard 网卡
+ 转发数据包的许可（ip_forward），以及在 forward 链上放行的防火墙
- 什么也不缺，应该由 Lokossa 安装 WireGuard
= 出了隧道之后，发往 10.0.0.2 的数据包要像经过路由器一样穿过 Savalou。所以需要 net.ipv4.ip_forward=1、一条接受它的 forward 链，而且 Lokossa 要知道把回复发回 Savalou（这里 Savalou 就是它的网关）。
? 为什么 Edem 的笔记本配置里有“PersistentKeepalive = 25”，而 Savalou 不需要？
- 为了更频繁地更新密钥
+ 因为 Edem 在 NAT 后面，NAT 会忘掉太久没有流量的 UDP 通道
- 为了让 Savalou 知道 Edem 还开着机
= 路由器只把地址和端口的映射保留几十秒。每 25 秒一个空包让它保持打开，这样 Savalou 随时都能联系到 Edem。Savalou 有公网地址，没有这个问题。

@projet titre="一条通往备份的隧道" questions=6 tp=vpn
