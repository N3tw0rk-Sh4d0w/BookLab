# 防火墙

résumé: 暴露在互联网上的服务器，总会迎来一些不请自来的访问。内核的防火墙在数据包到达程序之前先把它们分拣一遍：它怎样记住每一段对话，怎样用 nftables 写规则，以及怎样关上门而不把自己也锁在门外。

在 SSH 那一课里，Edem 在一家托管商那里租了一台小服务器 **Savalou**，并在日志里看到几十次来自陌生机器的尝试。从那以后，Savalou 只接受密钥登录：噪音还在，但已经通不到任何地方。

那一课留下了一个问题没有回答。为什么任何人、在任何地方，都能来敲 Savalou 的 22 端口？连接它的只有 Edem 一个人，而且总是从家里连。网站则不同，必须对所有人开放。在这两者之间，需要有人在 sshd 或 Apache 看到任何东西之前先做分拣。这就是**防火墙**的工作。

!! [开始之前] 本课建立在[传输层](#/livre/couche4)（端口、TCP 连接的建立）、[NAT](#/livre/nat)（那里介绍过 conntrack 和 iptables）以及 [SSH](#/livre/ssh)（本课沿用它的服务器）的基础上。

## 防火墙看到的是什么

这个词来自建筑：防火墙是一堵阻止火从一个房间蔓延到另一个房间的墙。在网络里，它指的是逐个数据包决定什么可以通过的东西。

在 Linux 上，这项分拣由内核自己完成，时机是数据包到达某块网卡、或者即将从某块网卡发出的时候。防火墙不读消息的内容，它只看报头：进入的网卡、源和目的 IP 地址、协议、端口。凭这几条信息，它做出三种决定之一：

- **接受**（*accept*）：数据包继续上路，去往等着它的程序，或者去往出口网卡；
- **丢弃**（*drop*）：数据包一声不响地消失，发送方等着一个永远不会来的回复；
- **拒绝**（*reject*）：数据包被丢掉，同时内核用一条 ICMP 消息或一个 TCP RST 报文段通知发送方。对方立刻就会放弃。

这些决定写在**规则**里，规则又放在**链**里。链从上往下读：**第一条**与数据包匹配的规则做出决定。如果一条都不匹配，就按链的**策略**处理，默认是 *accept*。

一个认真的防火墙会把这个默认值反过来。它的策略是 *drop*，只接受明确决定要开放的东西。这就是“全部关闭，除了……”的原则：不去设想所有的危险，而是列出一张很短的允许清单。

### 有记忆的防火墙

把进来的东西全部关掉，马上就会遇到一个问题。Savalou 向 DNS 解析器 Kétou 查询某个名字的地址时，回答从互联网回到一个随机选出的端口，比如 41873。没有哪条规则能事先打开一个还不知道的端口。那要不要把 1024 以上的端口全部打开？1990 年代人们就是这么做的，结果防火墙漏得像筛子。

解决办法叫做**连接跟踪**。内核记住经过它的每一段对话：谁和谁说了话，用的哪些端口，交流进行到哪一步。你在 NAT 那一课已经见过这份记忆，名字叫 **conntrack**。防火墙用它把每个数据包归入一种**状态**：

| 状态 | 含义 |
| new | 一段内核还不认识的对话的第一个数据包 |
| established | 一段已被接受的对话的后续，方向不限 |
| related | 与一段已知对话有关、但不属于它的数据包，比如与它有关的 ICMP 错误消息 |
| invalid | 跟踪机制无法归到任何对话的数据包（比如对一个并不存在的连接的确认） |

有了这些状态，一条规则就能放行所有的回复：“*established* 或 *related* 的都放行”。Kétou 的回答能通过，是因为问题是从 Savalou 发出去的。而一个凭空到达 41873 端口的数据包是 *new*，会被策略丢弃。这叫做**有状态**（*stateful*）防火墙。这个想法在 1990 年代中期由商业防火墙推广开来，如今从家用路由器到云端，到处都是标准做法。

动画让五个数据包穿过 Savalou 的输入链，这条链和 Edem 待会儿要写的一模一样。看它们一条条往下走。然后去掉 *established* 那一行再播放一遍：只有一个数据包的命运改变了，而且恰恰是最想不到的那个。

@anim parefeu

## Savalou，门户大开

先来看看 Savalou 现在的样子。为了扮演互联网，地图上多了一台新机器：**陌生人**，位于另一个网络的某处。它没有任何特别之处，而这正是问题所在：世界上任何一台机器都能做同样的事。

@labo parefeu vue=reseau node=robot titre="陌生人能碰到什么"
robot: nc -z -v -w 3 savalou.reseau.fr 22 => 22 端口对随便哪台机器都有回应
robot: nc -z -v -w 3 savalou.reseau.fr 80 => 网站也是，这一次是有意为之
savalou: ss -tln => Savalou 上有什么在监听，监听的是哪个地址
savalou: nft list ruleset => 没有任何规则：没有人在分拣

`ss -tln` 显示有三个程序在监听。80 端口上的 Apache，22 端口上的 sshd，两者都在 `0.0.0.0` 上，也就是机器的所有地址上。还有市场应用，在 `127.0.0.1:8000` 上：它只接受来自 Savalou 自己的连接。这一个已经受到了保护，靠的是它的启动方式。另外两个交给防火墙。

`nft list ruleset` 什么也没显示。内核没有任何规则：到达的一切都直接交给程序。

ii [nft 还是 iptables？] Linux 的防火墙工具已经发展到第四代：ipfwadm，然后是 1999 年的 ipchains，2001 年的 iptables，最后是 2014 年进入内核的 **nftables**。nftables 从 2019 年起是 Debian 的默认方案，如今所有主流发行版也都如此。`iptables` 命令依然存在，因为成千上万的脚本和教程还在用它。但在 Debian 13 上，它只是一层外壳：它把自己的规则翻译后写进 nftables。

下面的实验可以证明这一点。用旧命令写的一条规则，立刻就出现在 `nft list ruleset` 里，还附带一条警告。

@labo parefeu vue=coupe node=savalou titre="一条 iptables 规则，在 nft 眼中"
savalou: iptables -A INPUT -p tcp --dport 3306 -j DROP => 老语法：丢弃发往 3306 端口的数据
savalou: iptables -L INPUT -n => iptables 用自己的方式读回它
savalou: nft list ruleset => nft 则显示它真正的存放方式
savalou: iptables -D INPUT 1 => 删掉它：接下来都用 nftables

在同一台机器上混用两者是行得通的，但会把所有人都搞糊涂，首先就是你自己。选定一个并坚持用下去。新装的系统，就用 nftables。

## 表、链和钩子

nftables 把一切分成三层。

- **表**是一个文件夹。它有一个**族**，说明它能看到哪些数据包：`ip` 对应 IPv4，`ip6` 对应 IPv6，最重要的是 `inet`，两者都能看到。用 `inet`，一套规则就能同时在 IPv4 和 IPv6 上保护 Savalou，不会漏掉其中一个。
- **链**是一串规则。要让它看到数据包经过，必须把它挂在数据包在内核中路径上的某个确定位置：一个**钩子**（*hook*）。
- **规则**把一些条件（“来自……”“去往……端口”）和一个决定联系起来。

钩子对应数据包旅程中的各个时刻：

| 钩子 | 哪些数据包 | 通常用途 |
| prerouting | 所有到达的数据包，在选择路由之前 | 修改目的地址（DNAT） |
| input | 发给本机自己的数据包 | 保护一台服务器 |
| forward | 本机从一块网卡转发到另一块网卡的数据包 | 保护路由器后面的网络 |
| output | 本机自己发出的数据包 | 限制服务器能发送什么 |
| postrouting | 所有发出的数据包，在路由选定之后 | 修改源地址（SNAT、masquerade） |

对 Savalou 来说，关键是 **input** 钩子。与 iptables 不同，nftables 默认什么都不创建：没有表，也没有链。需要什么自己写，名字随意。一条名叫 `input` 的链，在挂到 `hook input` 之前，什么也不过滤。

## 关上门……人却在门外

下面这个错误，每个管理员至少都会犯一次。Edem 很着急：他创建了输入链，立刻给它设了 *drop* 策略，心想开放的规则以后再加。

@labo parefeu vue=echelle node=edem titre="太快了"
savalou: nft add table inet filter => 一个同时管 IPv4 和 IPv6 的文件夹
savalou: nft add chain inet filter input '{ type filter hook input priority filter; policy drop; }' => 一条挂在 input 上的链，策略为 drop，没有任何规则
edem: ssh -o ConnectTimeout=5 admin@savalou.reseau.fr hostname => Edem 进不去了
savalou: dig +short www.reseau.fr => Savalou 甚至解析不了一个名字
savalou: nft flush ruleset => 从托管商的控制台：全部清除

链是空的，于是所有数据包都落到策略上，而策略是丢弃。Edem 的 SSH 连接建立不起来。如果他在敲这条命令时已经连着，会话会当场卡死：就连已经打开的连接的数据包也会被丢弃，因为没有规则说要留下它们。

再注意一下那个 `dig`。Savalou 发出问题，Kétou 作答，而回答一到达就被丢弃了。没有 DNS 的服务器无法更新系统，无法发邮件，也无法验证证书。这正是动画里你去掉 *established* 那一行时的情形。

这一次，Edem 靠托管商的**控制台**脱了身。那是一个直接在机器上打开、不经过网络的终端。所有托管商都提供控制台，但条件不一定好；如果是远处机房里的一台实体机器，有时还得派技术人员亲自跑一趟。几个习惯可以避免走到这一步：

- 先写好开放规则，**然后**再把策略改成 *drop*；
- 测试期间保持一个 SSH 会话不断开，关掉第一个之前先试着开第二个；
- 加载规则文件之前先用 `nft -c` 检查（后面会讲到）；
- 远程做有风险的修改时，预先安排五分钟后自动回滚，确认一切都有响应后再取消它。

## 按正确的顺序

重新来过，这次不慌不忙。写规则的这段时间里，策略保持 *accept*；规则的顺序遵循一个简单的逻辑：先写涉及数据包最多的，再写特殊情况。

@labo parefeu vue=coupe node=savalou titre="Savalou 的防火墙，一条一条来"
savalou: nft add table inet filter => 文件夹
savalou: nft add chain inet filter input '{ type filter hook input priority filter; policy accept; }' => 链，暂时还开着
savalou: nft add rule inet filter input ct state established,related accept => 1. 回复和后续
savalou: nft add rule inet filter input iif lo accept => 2. 机器自己和自己说话
savalou: nft add rule inet filter input tcp dport { 80, 443 } accept => 3. 网站，对所有人开放
savalou: nft add rule inet filter input ip saddr 82.238.22.47 tcp dport 22 accept => 4. SSH，只对 Edem 的地址开放
savalou: nft add chain inet filter input '{ policy drop; }' => 5. 直到现在，才把其余的关上
edem: ssh admin@savalou.reseau.fr hostname => Edem 进来了
robot: nc -z -v -w 3 savalou.reseau.fr 22 => 陌生人白等一场
savalou: dig +short www.reseau.fr => DNS 正常：回答属于 established
savalou: nft -a list chain inet filter input => 链，带规则编号
savalou: conntrack -L => 第 1 条规则所依赖的记忆

我们逐一看看这些选择。

1. 状态规则放在最前面，因为它用得最多。到达服务器的数据包，几乎都属于一段已经被接受的对话。把它们放在第一位，就省得它们走完整张列表。
2. `lo` 是回环网卡。很多程序通过 127.0.0.1 互相通信，比如 Apache 和市场应用。封掉 `lo` 会以非常难以理解的方式弄坏东西。
3. 网站对所有人开放：这是它存在的意义。
4. SSH 只对 `82.238.22.47` 开放。这不是 Edem 笔记本电脑的地址（那是私有地址），而是他家路由器的地址：借助 NAT，全家人都是以这个地址上互联网的。
5. 其余一切都落到 *drop* 策略上。

在最后的输出中，`conntrack -L` 显示了 Edem 那条 SSH 连接的记录，以及 Savalou 那次 DNS 查询的记录。陌生人的那条不在里面：被防火墙丢弃的数据包，不会在连接记忆中留下任何东西。

`nft -a` 显示每条规则的编号，即它的 **handle**。要删除某一条特定的规则，就靠它：`nft delete rule inet filter input handle 7`。要把规则放在末尾以外的位置，`nft insert rule` 把它放到最前面，而 `position 7` 把它放在 7 号规则的紧前面（配合 *insert*）或紧后面（配合 *add*）。

### 丢弃还是拒绝？

面对陌生人，Savalou 一声不吭。`nc` 等了三秒，以“Connection timed out”放弃。如果用 `reject`，它会立刻收到拒绝，就好像那个端口上没有人在监听。

沉默有一个小好处：扫描互联网的机器人要浪费时间等待，甚至不知道这台机器是否存在。它也有一个真正的坏处：当你自己在排查某样东西为什么不工作时，超时什么也说明不了，而拒绝至少在说“有人决定不回答你”。通常的做法是：面向互联网用 *drop*，在自己管理的网络内部用 *reject*，那里的同事值得得到一个快速的回答。

!! [不要丢弃所有 ICMP] 至今还能看到有些防火墙“为了安全”把整个 ICMP 协议都封掉。这是个错误。ICMP 承载着网络的错误消息，其中一些必不可少：当一个数据包对某条链路来说太大时，正是一条 ICMP 消息请求发送方减小尺寸。没有它，某些连接会在传输中途莫名其妙地卡住。*related* 规则会放行与已知连接有关的错误。ping（*echo-request*）可以限速。而在 IPv6 中，邻居消息（*nd-…*）和 IPv4 中的 ARP 一样不可或缺。

## 一个文件，先检查再加载

手工敲入的规则只存在于内核里，别无他处。Savalou 下次重启时，它们就消失了。正确的做法是把一切写进一个文件，由 **nftables** 服务在每次启动时加载：`/etc/nftables.conf`。

Edem 已经在控制台里准备好了自己的文件，名叫 `parefeu.nft`（*pare-feu* 是法语的“防火墙”）。它沿用了上一个实验的规则，又加了几条。投入使用之前，他用 `-c`（*check*）选项让 nft 通读一遍：nft 读完全部内容、检查全部内容，但什么也不改。

@labo parefeu vue=coupe node=savalou titre="通读、修正、加载"
savalou: cat parefeu.nft => 完整的防火墙，带注释
savalou: nft -c -f parefeu.nft => nft 读这个文件但不加载任何东西，发现了一个错误
savalou: sed -i 's/edm/edem/' parefeu.nft => 修正变量名
savalou: nft -c -f parefeu.nft => 没有意见了：文件没问题
savalou: cp parefeu.nft /etc/nftables.conf => 放到服务读取的位置
savalou: systemctl enable --now nftables => 现在加载，并且每次启动都加载
savalou: systemctl status nftables => 服务完成了它的工作
savalou: nft list ruleset => 生效的规则，变量已替换成它的值

文件里的几个细节：

- 开头的 `flush ruleset` 在重新加载前清空一切。没有它，重新加载文件会给每条规则多加一份副本。而且由于 nft 把一个文件作为一个整体来应用，机器不会有任何一刻处于无保护状态。
- `define edem = 82.238.22.47` 创建了一个变量。哪天 Edem 家的路由器换了地址，只需要改一行。
- `iifname "eth1" accept` 信任托管商的整个私有网络，也就是 Lokossa 所在的那个网络。
- `ct state invalid drop` 直接丢弃跟踪机制无法理解的数据包。
- `forward` 链的策略是 *drop*：Savalou 不是路由器，没有东西需要转发。

最重要的是那条错误消息。错误小得不起眼（把 `$edem` 写成了 `$edm`），但 nft 拒绝了**整个文件**，指出所在的行，并标出确切的那个词。与此同时，内核什么也没丢：`-c` 没有动任何东西。如果不做这次检查，`systemctl restart nftables` 也会以同样的方式失败，Savalou 会保留原来的规则，这倒不要紧。但另一些错误能通过检查，因为在 nft 看来它们完全正确：抄错的地址、漏掉的规则。正是这些错误会把你锁在门外。`-c` 检查的是语法，不是你的意图。

## 防火墙看到了什么

*drop* 策略是沉默的，对陌生人如此，对管理员也一样。为了知道是谁在敲门，文件的最后一条规则会在数据包落到策略之前，把它们记入**内核日志**。这条规则不做任何决定：`log` 写下一行，然后继续往下读。

@labo parefeu vue=coupe node=savalou titre="谁来敲过门？"
savalou: sed -i 's/edm/edem/' parefeu.nft => 和刚才一样的修正
savalou: nft -f parefeu.nft => 这次直接加载
robot: nc -z -w 3 savalou.reseau.fr 22 => 陌生人尝试 SSH
robot: nc -z -w 3 savalou.reseau.fr 3306 => 然后是 MySQL
savalou: journalctl -k => 内核记下了什么
savalou: nft list chain inet filter input => 最后一条规则的计数器变了

每一行都以选定的前缀 `nft-refus: `（法语“拒绝”）开头，这样用 `grep` 就能把它们找出来。接着是进入的网卡（`IN=eth0`）、地址、协议和端口。`SYN` 标志说明这是一次建立连接的尝试。

放在 `log` 前面的 `limit rate 10/minute` 是一项预防措施：一个执着的机器人每分钟可能产生成千上万行日志，把磁盘塞满。超过每分钟十条之后，数据包照样被丢弃，只是不再记录。计数器（`counter`）则全部都计。想知道某条规则有没有起作用，首先就看这里。

## 封禁一个地址

假设陌生人变得很烦人：它用请求轰炸网站。可以为每个要封禁的地址加一条规则，但列表很快就会乱得没法看。nftables 提供了更好的办法：**集合**（*sets*）。集合是一个有名字的列表，只由一条规则来查询，可以在不碰规则的情况下随时增删其中的内容。

@labo parefeu vue=reseau node=savalou titre="一份黑名单"
savalou: sed -i 's/edm/edem/' parefeu.nft => 修正
savalou: nft -f parefeu.nft => 加载完整的防火墙
savalou: nft add set inet filter bannis '{ type ipv4_addr; flags interval; }' => 一个 IPv4 地址集合，可以放整个网段（bannis 是法语“被封禁的”）
savalou: nft insert rule inet filter input ip saddr @bannis drop => 一条规则，放在最上面，查询这个集合
savalou: nft add element inet filter bannis '{ 198.51.100.0/24 }' => 陌生人的整个网络
robot: curl -s -m 3 -o /dev/null -w '%{http_code}\n' http://savalou.reseau.fr/ => 连网站都不理它了
savalou: nft list set inet filter bannis => 名单的内容
savalou: nft delete element inet filter bannis '{ 198.51.100.0/24 }' => 把它放出来
robot: curl -s -m 3 -o /dev/null -w '%{http_code}\n' http://savalou.reseau.fr/ => 网站又回应它了

这条规则被**插入**到最前面，甚至在状态规则之前：被封禁的地址连已经打开的连接也会失去。SSH 那一课提到的 **fail2ban** 做的正是这件事。它读取日志，当某个地址失败次数太多时，就把它加入这样一个集合，封上一段时间。借助 `timeout` 选项，集合甚至能让其中的元素自动过期。

## 路由器的防火墙

前面讲的都是保护一台机器。在路由器上，比如家里的路由器，目标是保护整个网络，干活的是 **forward** 钩子：它看到路由器从一块网卡转到另一块网卡的数据包。同一套语言也用于地址转换，写在 `nat` 类型的链里。

这是 NAT 那一课里 Sèna 家的路由器。当时用 `iptables -t nat` 写的东西，在 nftables 里是这样写的：

@labo nat vue=coupe node=box titre="路由器的 NAT，用 nftables 写"
box: nft add table ip nat => 一张用于地址转换的表，只管 IPv4
box: nft add chain ip nat postrouting '{ type nat hook postrouting priority srcnat; }' => 挂在数据包发出时
box: nft add rule ip nat postrouting oifname eth1 masquerade => 全家以路由器的地址上网
box: nft add chain ip nat prerouting '{ type nat hook prerouting priority dstnat; }' => 挂在数据包到达时
box: nft add rule ip nat prerouting iifname eth1 tcp dport 80 dnat to 192.168.0.80 => 路由器的 80 端口通往 Ouidah
pc1: ping -c 1 217.70.184.38 => Sèna 上了互联网
visiteur: curl -s http://82.238.22.47/ => Bio 看到了 Ouidah 的网站
box: nft list table ip nat => 两条链，一目了然

在 IPv6 中不再有地址转换，NAT 那一课已经说明了这意味着什么：没有防火墙，家里的每台机器都能从互联网直接访问。在那一课结尾的路由器上，当运营商提供 IPv6 时，在一张 `inet` 表里写几行，就能同时为两个 IP 版本解决问题：

@labo cgnat vue=coupe node=visiteur titre="Sèna 的路由器保护自己，IPv4 和 IPv6 都管"
box: nft add table inet filter => 一张同时管两个族的表
box: nft add chain inet filter forward '{ type filter hook forward priority filter; policy drop; }' => 路由器转发的东西：默认全部关闭
box: nft add rule inet filter forward ct state established,related accept => 回复可以回来
box: nft add rule inet filter forward meta l4proto ipv6-icmp accept => ICMPv6，IPv6 离不开它
box: nft add rule inet filter forward iifname eth0 accept => 从家里出去的一切
box: nft add rule inet filter forward ip6 daddr 2001:db8:cafe::80 tcp dport 80 accept => 唯一开着的门：Ouidah 的网站
visiteur: curl -s http://[2001:db8:cafe::80]/ => 网站仍然有回应
visiteur: nc -zv -w 2 2001:db8:cafe::80 22 => 但 SSH 不再回应

市面上所有路由器的防火墙，内容大致就是这样：家里可以出去，回复可以进来，其余的除非明确打开，否则一概进不来。

ee [2013 年以来的变化] 那时候，Linux 防火墙用 iptables 写 IPv4、用 ip6tables 写 IPv6：两套规则要并行维护，第二套还经常被忘掉。nftables 把两者合并进 `inet` 族，增加了集合和变量，并让加载变成原子操作。同一时期，大多数管理员不再手写规则：Ubuntu 上的 ufw、Fedora 和 Red Hat 上的 firewalld 是更简单的工具，替你写 nftables 规则。在云端，托管商的“安全组”起着同样的作用，而且在数据包到达机器之前就生效。它们同样跟踪连接状态。

cc [更进一步] 过滤**发出**的流量（output 钩子）比较少见，但很有用：Web 服务器没有理由去连接全世界的 25 端口。如果它这么做了，多半是被黑了，正在发垃圾邮件。超大流量则要更早过滤：XDP 和 eBPF 能让数据包一离开网卡就被丢弃，内核甚至还没真正读它。大型托管商就是这样抵御洪泛攻击的。最后，在 Windows 上，内置防火墙（Windows Defender 防火墙）可以通过图形界面或 PowerShell 的 `New-NetFirewallRule` 来配置，依据的是同样的思路：配置文件、入站和出站规则、状态。

## 动手试试

在这个练习中，你要从头到尾重做 Edem 的工作，不用现成的文件：先查看现状，最后把规则保存下来，供下次启动使用。

@tp parefeu

## 要点回顾

- 内核的防火墙依据报头（网卡、地址、协议、端口）分拣数据包，在它们到达程序之前。它接受、不作回应地丢弃（*drop*），或者通知对方后拒绝（*reject*）。
- 链从上往下读，第一条匹配的规则做决定，没有匹配时适用策略。真正的防火墙策略是 *drop*：全部关闭，除了你打开的。
- 借助连接跟踪，一条 `ct state established,related accept` 规则就能放行所有回复。没有它，机器连自己提问的回答都收不到。
- nftables 把规则放进表（`inet` 族同时管 IPv4 和 IPv6），再放进挂在钩子上的链：机器用 input，路由器用 forward，NAT 用 prerouting 和 postrouting。
- 先开放再关闭，保留一个备用会话，用 `nft -c -f` 检查。保存到以 `flush ruleset` 开头的 `/etc/nftables.conf`，并启用 nftables 服务。
- `log` 和 `counter` 告诉你防火墙看到了什么。集合（`@bannis`）可以随时修改。

## 项目

@quiz
? Savalou 有一条策略为 drop 的 input 链，只有一条规则：“tcp dport { 80, 443 } accept”。Savalou 查询 DNS 服务器时会发生什么？
- 问题发不出去
+ 问题发出去了，但回答一到达就被丢弃
- 一切正常，因为 DNS 不用 TCP
= input 链只看到进来的东西。问题顺利发出，因为没有东西过滤出去的流量；回答回到某个随机端口，而没有规则开放它。缺的是“ct state established,related accept”这条规则。
? Edem 通过 SSH 连着 Savalou，他应该按什么顺序操作？
- 先把策略改成 drop，再添加开放 SSH 的规则
+ 先添加开放 SSH 的规则（以及放行回复的规则），再把策略改成 drop
- 顺序无所谓，nft 会在最后统一生效
= 一条条敲入的 nft 命令会立即生效。先设 drop 策略，Edem 的会话就会在他敲完后面的命令之前卡死。只有用 nft -f 加载的文件才会整体应用。
? 机器人 198.51.100.23 尝试连接 Savalou 的 22 端口，被 drop 丢弃。机器人看到了什么？
- 一条“Connection refused”消息
- 一条 ICMP“管理员禁止”消息
+ 什么也没有：它一直等到放弃
= drop 丢弃而不回应。如果是 reject，会返回一个 RST（TCP）或一条 ICMP 消息，机器人会立刻放弃。
? 一条规则“log prefix "nft-refus: "”被放在 input 链的最前面。会有什么变化？
- 再也没有数据包能进来，因为 log 会丢弃它记录的东西
+ 所有到达的数据包都会被记录，包括之后会被接受的
- 没有变化，log 规则总是最后才读
= log 不做任何决定：它记录下来，然后继续往下读。放在链的最前面，它记录全部流量。放在策略之前的最后位置，它只记录没有被任何规则接受的东西。
? Edem 想同时保护 Savalou 的 IPv4 和 IPv6。他应该用什么？
- 两张表，ip 和 ip6，把同样的规则抄两遍
+ 一张 inet 族的表
- 不需要特别做什么：IPv6 不需要防火墙
= inet 族能看到两个 IP 版本。可以在里面混合通用规则（端口、状态）和各自专用的规则（ip saddr、ip6 saddr、icmpv6）。
? Edem 手工敲入规则，一切正常。第二天，Savalou 重启了。他的防火墙还剩下什么？
- 全部都在：内核会把规则保存在磁盘上
+ 什么也没有，除非规则写进了 /etc/nftables.conf，并且启用了 nftables 服务
- 只剩下 drop 策略
= 规则存在于内核的内存中。是 nftables 服务在启动时重新加载 /etc/nftables.conf，前提是它已经用 systemctl enable 启用。

@projet titre="保护 Savalou，又不把自己锁在门外" questions=6 tp=parefeu
