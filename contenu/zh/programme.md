# 课程大纲

无论你现在是什么水平，哪怕是零基础，这门课都会带你走到很高的水平：能够设计、保护并排查一个真实网络的水平。课程分为若干**阶段**，每个阶段又分为若干节短小的**课**。一节课只讲一个概念：先讲解，再画图，然后动手。

每周学三节课，四个月就能学完全部内容。每节课最后都有一个自动检查的小项目，每个阶段最后还有一个把所学内容串起来的大项目。

<!--
contenu/programme.md 的中文翻译。格式标记保持原样（outils/construire.py 会读取它们）：
  ## Niveau N · 标题           « id: … · durée: … »           « Pratique : … »           « Projet du niveau : … »
课程、id 和顺序都与法语文件相同，只翻译文字。
-->

## Niveau 0 · 起步
> 不需要任何基础。你将了解什么是网络、互联网从哪里来，并学会自如地使用终端。

### 欢迎上车
id: intro · durée: 20 分钟
- 了解这门课怎么学：课程、模拟器、项目
- 运行你的第一条网络命令，看着它出发
Pratique : 你的第一个 `ping`，从内部看

### 你家里的网络
id: maison · durée: 30 分钟
- 认出你网络里的每一台设备：光猫路由器、Wi-Fi、手机、电视、智能设备
- 弄清家用路由器到底在做什么（它至少身兼五职）
- 在 Linux 和 Windows 上找到你电脑的地址
Pratique : 用 `ip a` 和 `ipconfig` 清点家里的网络

### 从 ARPANET 到你的口袋
id: histoire · durée: 30 分钟
- 讲清楚互联网是怎样诞生的，以及它为什么像一张网
- 知道今天是谁在让互联网运转：IETF、ICANN、注册局、运营商、海底光缆、交换中心
Pratique : 用 `traceroute` 跟随一个数据包去往地球的另一端

### 分层说话
id: osi · durée: 45 分钟
- 理解什么是协议
- 把每样东西放进它所在的层：OSI 模型和 TCP/IP 模型
- 看懂封装：每一层都会加上自己的信封
Pratique : 逐字节查看一个真实数据包的层层信封

### 不怕终端
id: terminal · durée: 40 分钟
- 在 Linux、macOS 和 Windows（PowerShell）上打开终端
- 读懂一条命令：程序、选项、参数；借助 `man`、Tab 键和历史记录
- 认识每天都会用到的六条命令：`ip`、`ping`、`ss`、`curl`、`dig`、`traceroute`
Pratique : 终端里的寻宝游戏

## Niveau 1 · 局域网
> 同一个家或同一间办公室里设备之间发生的一切：网线、无线电波、MAC 地址和交换机。

### 网线、光纤和无线电波
id: couche1 · durée: 60 分钟
- 理解 0 和 1 怎样在铜线、光纤或空气中传输
- 选择网线：5e 类到 8 类、1 到 10 Gbit/s 的速率、通过网线供电（PoE）
- 从第 1 层的角度认识光纤到户（FTTH）和 Wi-Fi
- 分清带宽和延迟
Pratique : 先用集线器（老祖宗）搭一个网络，再用交换机搭同一个网络

### 今天的 Wi-Fi
id: wifi · durée: 60 分钟
- 了解从 Wi-Fi 4 到 Wi-Fi 7 的各代标准，以及每一代带来了什么
- 理解 2.4、5 和 6 GHz 频段、信道和干扰
- 知道设备怎样连接并保护自己：SSID、WPA2、WPA3
- 理解 Mesh 网络，以及设备如何从一个接入点切换到另一个
Pratique : 在拥挤的公寓楼里选出合适的信道

### MAC 地址
id: couche2 · durée: 45 分钟
- 读懂 MAC 地址，知道网卡是谁生产的
- 分清发给一个、发给一组和发给所有人（单播、组播、广播）
- 理解为什么你的手机在每个 Wi-Fi 网络上都会换一个 MAC 地址
Pratique : 找到并修改一台机器的 MAC 地址

### 以太网帧和交换机
id: commutateur · durée: 60 分钟
- 逐个字段读懂以太网帧
- 理解交换机怎样学会谁插在哪个端口，以及它为什么这么快
Pratique : 看着交换机一帧接一帧地填满它的表

### VLAN
id: vlan · durée: 45 分钟
- 把一台交换机分成几个相互隔离的网络
- 理解 802.1Q 标签、Access 端口和 Trunk 链路
- 把访客和智能设备与家里的其他设备隔开
Pratique : 两台交换机上的两个 VLAN，只用一根网线相连

### 环路与生成树
id: boucles · durée: 45 分钟
- 理解广播风暴，以及为什么一个环路就能让网络瘫痪
- 知道生成树（STP、RSTP）怎样自动切断环路
- 把两根网线合并成一条更快的链路（链路聚合，LACP）
Pratique : 制造一个环路，看着网络崩溃，然后修好它

### 动手：在你自己的机器上玩转第 2 层
id: pratique · durée: 60 分钟
- 在 Linux（`ip link`）和 Windows 上查看并设置网卡
- 监听经过的帧（`tcpdump -e`）
- 手工写出一个帧
Pratique : 从集线器到交换机，以及本阶段的结业练习
Projet du niveau : 合租公寓的网络，有线、Wi-Fi，并划分 VLAN

## Niveau 2 · 从一个网络到另一个网络
> IPv4 和 IPv6 地址、网络的划分，以及把整个互联网连在一起的路由。

### IPv4 地址
id: couche3 · durée: 60 分钟
- 读懂 IPv4 地址和子网掩码，包括传统写法和 CIDR 写法（/24）
- 判断两台机器是否在同一个网络里
- 认识私有地址、公有地址和特殊地址，包括运营商使用的地址（CGNAT）
Pratique : 用解码器计算地址范围

### 划分子网
id: decoupage · durée: 75 分钟
- 把一个地址范围划分成大小不同、互不重叠的子网
- 掌握一种能心算的快速方法
Pratique : 为一家公司做地址规划，外加做不完的练习

### 真正用起来的 IPv6
id: ipv6 · durée: 75 分钟
- 读懂并缩写 IPv6 地址
- 认识各类地址：全球地址、链路本地地址、唯一本地地址（ULA）
- 理解机器怎样自己给自己分配地址（SLAAC），以及它为什么会不断更换地址
- 了解 2026 年 IPv6 的发展现状，以及它如何与 IPv4 共存（双栈）
Pratique : 搭建一个 IPv6 网络并让它通起来

### 路由
id: routage · durée: 75 分钟
- 读懂路由表，找出被选中的路由（最长前缀优先）
- 理解默认网关的作用
- 用 `ip route` 添加静态路由
Pratique : 连接两个网络，然后是四个

### ARP、NDP 和 ICMP
id: arp-icmp · durée: 60 分钟
- 理解怎样从 IP 地址找到 MAC 地址（IPv4 用 ARP，IPv6 用 NDP）
- 读懂网络的错误消息：ICMP
- 用 `ping`、`traceroute` 和 `mtr` 弄清一条路径
Pratique : 听听邻居在说什么，再故意让数据包“死掉”

### 动态路由
id: routage-dynamique · durée: 60 分钟
- 理解为什么大型网络不靠手工配置
- 认识 OSPF：它在一个网络内部找出最佳路径
- 理解 BGP：它连接着互联网上的 75 000 个网络，以及它出错时会发生什么
Pratique : 一台路由器宕机，网络自己找到另一条路
Projet du niveau : 用 IPv4 和 IPv6 连接三个站点

## Niveau 3 · 传输与应用
> 多个应用怎样共用同一个地址，TCP、UDP 和 QUIC 怎样传输数据，以及家用路由器怎样共享它的连接。

### 客户端、服务器和套接字
id: application · durée: 40 分钟
- 理解客户端和服务器各自的角色
- 查看一台机器上有哪些程序在监听（`ss -tlnp`）
Pratique : 用两种不同的方式连接一台服务器

### 端口、UDP 和 TCP
id: couche4 · durée: 75 分钟
- 理解端口，以及为什么每次对话都需要两个端口
- 比较 UDP（快，但不保证送达）和 TCP（可靠）
- 完整跟随一次 TCP 连接：握手、数据、确认、关闭
- 了解 TCP 怎样避免把网络堵死（拥塞控制）
Pratique : 一次 TCP 连接，从 SYN 到 FIN

### QUIC 和 HTTP/3
id: quic · durée: 45 分钟
- 理解是什么让 TCP 和 TLS 在开始时变慢
- 认识 QUIC：建立在 UDP 之上的现代 Web 传输协议
- 知道为什么手机从 Wi-Fi 切换到 5G 时视频通话不会中断
Pratique : 比较同一个页面用 HTTP/2 和 HTTP/3 加载的情况

### NAT、CGNAT 和端口转发
id: nat · durée: 60 分钟
- 理解一个公网地址怎样服务一整个家庭
- 为一台机器打开端口（端口转发），并知道什么时候行不通（CGNAT）
- 理解为什么 IPv6 不需要 NAT，以及那时又是什么在保护家庭网络
Pratique : 先是没有 NAT 的路由器，再加上 NAT，最后让一台服务器可以从外面访问

### 大旅程
id: recap · durée: 90 分钟
- 从按下回车键一直到页面显示，逐层跟随一个 Web 请求
- 运用一套故障排查方法
Pratique : 先走一遍大旅程，再修好五个故障
Projet du niveau : 让一项服务可以从互联网访问

## Niveau 4 · 互联网服务
> 没有它们什么都转不起来的服务：自动分配地址、域名、Web、加密、远程访问和电子邮件。

### DHCP
id: dhcp · durée: 45 分钟
- 理解给一台机器分配地址的四条消息
- 搭建一台 DHCP 服务器，以及在两个网络之间的中继
- 了解 IPv6 的不同做法（SLAAC、DHCPv6）
Pratique : 你自己的 DHCP 服务器

### DNS
id: dns · durée: 75 分钟
- 理解域名树和解析过程，从根一直到答案
- 读懂各类记录：A、AAAA、CNAME、MX、NS、TXT
- 理解缓存和 TTL
- 托管你自己的区域
Pratique : 成为 reseau.fr 的主人

### 加密和签名的 DNS
id: dns-securite · durée: 45 分钟
- 理解为什么传统 DNS 既“话多”又容易被伪造
- 认识 DNS over HTTPS 和 DNS over TLS，以及它们改变了什么
- 理解 DNSSEC：从根开始的签名链
Pratique : 看一个被伪造的 DNS 应答，再看受到保护的同一个应答

### Web 与 HTTP
id: web · durée: 75 分钟
- 读懂 HTTP 请求和响应：方法、状态码、头部、Cookie
- 认识 HTTP/1.1、HTTP/2 和 HTTP/3
- 安装 Web 服务器，在同一个地址上托管多个网站，并配置反向代理
Pratique : 一台服务器上的两个网站，然后把一个应用放在反向代理后面

### TLS 与证书
id: tls · durée: 60 分钟
- 理解加密、签名和 TLS 1.3 握手
- 读懂证书及其信任链
- 免费、自动地获取证书（Let's Encrypt、ACME）
Pratique : 把网站切换到 HTTPS，并对比切换前后窃听者能看到什么

### SSH：远程访问
id: ssh · durée: 45 分钟
- 连接到远程机器，并确认它到底是谁
- 用密钥（ed25519）而不是密码登录
- 让一个连接穿过隧道
Pratique : 管理一台服务器，却从不碰它一下

### 电子邮件
id: mail · durée: 45 分钟
- 跟随一封电子邮件从发件人到收件人：SMTP、IMAP、MX
- 理解怎样对付冒充发件人：SPF、DKIM、DMARC
Pratique : 读懂一封真实邮件的头部，并识别伪造邮件
Projet du niveau : 完整托管 reseau.fr（DNS、HTTPS 网站、电子邮件）

## Niveau 5 · 安全与排障
> 保护网络，安全地远程连接网络，观察网络，并有条理地修复它。

### 防火墙
id: parefeu · durée: 60 分钟
- 理解有状态过滤
- 用 nftables 编写规则（并能读懂旧的 iptables 规则）
- 实施“默认全部关闭，除了……”的策略
Pratique : 保护一台服务器，又不让它无法访问

### VPN
id: vpn · durée: 60 分钟
- 理解什么是加密隧道
- 在两个站点之间搭建 WireGuard VPN
- 了解 IPsec 和私有 Mesh 网络
Pratique : 穿过防火墙，把 Edem 的笔记本电脑接入托管商的私有网络

### 观察网络
id: observer · durée: 60 分钟
- 用 tcpdump 和 Wireshark 抓取并过滤流量
- 测量路径（`mtr`）和吞吐量（`iperf3`）
- 读懂服务的日志
Pratique : 找出是谁占满了带宽

### 攻击与防御
id: attaques · durée: 60 分钟
- 识别常见攻击：ARP 欺骗、伪造的 DHCP 服务器、DNS 伪造、端口扫描、拒绝服务
- 了解防御手段：网络分段、802.1X、交换机防护、零信任
Pratique : 在模拟器里观察一次攻击，发现它，然后阻止它

### 排障方法
id: depannage · durée: 60 分钟
- 一层一层地排查，不慌不乱
- 每一步都用对命令
Pratique : 十个真实故障，从最简单到最刁钻
Projet du niveau : 保护一家小公司的网络

## Niveau 6 · 今天的网络
> 容器、云、移动网络、自动化和编程：2026 年从事网络工作会遇到的东西。

### 容器网络
id: conteneurs · durée: 60 分钟
- 理解网络命名空间和虚拟网线（veth）
- 看 Docker 怎样把容器彼此连接起来，并连到外部世界
- 对 Kubernetes 里的网络有个初步认识
Pratique : 两个容器、一座网桥、一扇通往外部的门

### 云计算入门
id: cloud-bases · durée: 45 分钟
- 弄清你到底租的是什么：IaaS、PaaS、SaaS 和无服务器，以及各方分别负责什么
- 通过实测来选择区域，读懂云账单，别忘了出站流量
- 了解把企业连接到云的几种方式
Pratique : 实测比较五种托管方案，然后通过 WireGuard 加入云上的私有网络

### 云中的网络
id: cloud · durée: 60 分钟
- 理解云上的虚拟私有网络（VPC）、它们的子网和安全组
- 了解负载均衡、CDN 和任播（anycast）
Pratique : 把一个应用部署在负载均衡器后面的两个可用区

### 移动网络与卫星
id: mobile · durée: 45 分钟
- 理解 4G、5G 和 eSIM 的工作原理
- 了解低轨卫星网络带来了哪些变化
Pratique : 比较光纤、5G 和卫星的延迟

### 网络自动化
id: automatiser · durée: 60 分钟
- 用文件来描述网络，而不是手工配置
- 一次配置多台机器，并通过 API 控制设备
Pratique : 把同一份配置部署到十台机器上

### 网络编程
id: programmer · durée: 75 分钟
- 用 Python 的套接字编写客户端和服务器
- 手工构造并解析一个数据包
Pratique : 你自己的小型聊天服务器

### 最终项目：一家中小企业的网络
id: projet-final · durée: 3 小时
- 设计一个完整的网络，从一张白纸到正式上线
- IPv4 和 IPv6 地址规划、VLAN、路由、DHCP、DNS、HTTPS 网站、VPN、防火墙、监控
Pratique : 大项目，一步一步检查
