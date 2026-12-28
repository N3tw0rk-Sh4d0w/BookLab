# SSH：远程访问

résumé: 掌控一台你永远见不到的机器：确认它就是你以为的那台，用密钥而不是密码登录，把机器人挡在门外，读懂它们在日志里留下的痕迹，再让别的连接穿过这条加密隧道。

Edem 负责小市场的技术工作。到目前为止，应用一直跑在托管商的共享服务器 Allada 上。为了新版本，Edem 租了一台自己的机器：**Savalou**，数据中心里的一台小型虚拟服务器（常称 VPS，*Virtual Private Server*）。下单几分钟后，一封邮件来了：一个 IP 地址、一个账户名、一个临时密码。没有屏幕，没有键盘，没有按钮。Edem 在这台机器上做的一切都要经过网络，而几乎一切都要经过同一条命令：`ssh`。

从前可不是这样。在 20 世纪 80 年代，人们用 telnet、rlogin 或 rsh 远程管理机器，它们把一切都以明文发送，连密码也不例外。你在讲应用的那一课里见过：在合适的网线上随便跑一个 tcpdump，密码就显示出来了。1995 年，赫尔辛基理工大学的研究员 Tatu Ylönen 发现，一个间谍程序在大学网络上收集了几千个密码。Ylönen 随即写了一个加密的替代品，取名 *Secure Shell*。四年后，OpenBSD 的开发者们做出了它的自由软件版本 **OpenSSH**。如今几乎所有 Linux 服务器、路由器、树莓派、容器里跑的都是它，从 2018 年起连 Windows 上也有了。你把代码推送到 Git 代码托管平台时，干活的也是 SSH。

!! [开始之前] 这一课建立在 [TLS 和证书](#/livre/tls)的基础上：密钥交换、公钥和私钥、签名。SSH 用的正是同样的积木，只是搭法稍有不同。

## 输入 ssh 时发生了什么

一个 SSH 连接分三层搭建，一层叠一层，建立在通往 22 端口的 TCP 连接之上。

1. **传输层。** 两台机器商定一个秘密，和 TLS 一样，服务器用它的主机密钥证明自己的身份。这一层结束时，一切都已加密。
2. **认证层。** 轮到你证明自己是谁了：用密码，或者更好，用密钥。
3. **连接层。** 进去之后，你在隧道内部打开通道：一个 shell、一条命令、一次文件复制、一条通往其他服务的隧道。需要的话可以同时开好几个，都在同一个 TCP 连接里。

`-v` 选项让 ssh 在每一步都说话。`admin` 账户的临时密码是 `motdepasse`：

@labo ssh vue=echelle node=edem titre="第一次连接，话很多"
edem: ssh -v admin@savalou.reseau.fr hostname => 每一行 debug1 都是协商的一步；回答 yes，然后输入密码

对话的开头是明文的。双方各自发送一行**横幅**：`SSH-2.0-OpenSSH_10.0p2 Debian-7`。这一行说明了协议版本、软件版本，甚至发行版。任何人只要连上 22 端口就能读到它：所以 OpenSSH 要保持更新，因为太旧的版本老远就能被认出来。

接着是密钥交换，双方各发一条 `KEXINIT` 消息，列出自己会的东西。然后是选择：`kex: algorithm: mlkem768x25519-sha256`。这个有点拗口的名字背后，藏着一项非常及时的预防措施。X25519 你从 TLS 那一课就认识了。ML-KEM 768 是一种所谓的**后量子**算法，2024 年由 NIST 标准化：据目前所知，它能抵御量子计算机。SSH 把两者结合起来，要恢复秘密就得把两个都破解。从 2025 年 4 月发布的 OpenSSH 10.0 起，这是默认选择。

cc [为什么要防范一台还不存在的机器？] 如今谁也不知道怎么造出能破解 X25519 的量子计算机。但录下你加密流量的人可以把它保存十年，等那台机器出现的那一天再解密。专家们称之为“先收集，后解密”。对于一次管理会话来说，里面传着密码和配置机密，风险是实实在在的。从 OpenSSH 10.1 起，如果连接没有使用后量子密钥交换，ssh 甚至会显示一条警告。

在同一个回复里，服务器发来它的**主机密钥**：`Server host key: ssh-ed25519 SHA256:…`。它是明文传输的，这没有问题，因为公钥没什么可保密的。重要的是它提出的问题：这真的是 Savalou 的密钥吗？

## 线那头是谁？

在 TLS 中，答案来自证书颁发机构：服务器出示一张证书，由你的浏览器早已认识的某个机构签名。在 SSH 中，通常没有人来担保。你第一次连接一台机器时，ssh 会坦白地告诉你：

```
The authenticity of host 'savalou.reseau.fr (203.0.113.20)' can't be established.
ED25519 key fingerprint is SHA256:uI25pEOopeste7j/VYA5VorlNF3hG3GdIbn9nhQ8FDE.
This key is not known by any other names.
Are you sure you want to continue connecting (yes/no/[fingerprint])?
```

翻译过来就是：“我不认识这台机器；这是它密钥的指纹；你自己判断吧”。**指纹**是密钥的摘要（一个 SHA-256 哈希，用 base64 写出），短到可以用眼睛比对。去哪里找正确的值？显然不能通过同一个通道：截获你连接的人会给你看他自己的指纹。你需要另一个来源。在托管商那里，通常是服务器的网页控制台，或者控制面板里显示的启动日志。在企业里，管理员可以通过别的途径发给你。

@labo ssh vue=coupe node=edem titre="核对指纹，然后记住它"
savalou: ssh-keygen -l -f /etc/ssh/ssh_host_ed25519_key.pub => 在机器本身上（这里是托管商的控制台）：它密钥的指纹
edem: ssh admin@savalou.reseau.fr => 回答 yes 之前比对两个指纹；然后 exit
edem: cat ~/.ssh/known_hosts => ssh 记住了什么

一旦你回答了“yes”，密钥就被存进 `~/.ssh/known_hosts`。以后每次连接，ssh 都会默默地比对。这个原则有个名字：**TOFU**，即 *Trust On First Use*，首次使用时信任。全部的安全都建立在这第一次接触上。只要你核对过了，冒充者就再也无法在 ssh 不察觉的情况下混进来。

`known_hosts` 里的机器名看起来像乱码：`|1|qyod6Buq…=|a38OcqRz…=`。Debian 启用了 `HashKnownHosts`，用一个哈希值代替名字。哪天你的笔记本电脑被偷了，这个文件也不会泄露你能访问哪些服务器。ssh 每次连接时都会重新计算，找到正确的那一行。

### 当密钥变了

假设某天早上，密钥变了。ssh 会断然拒绝，并显示一条让人难忘的消息：

@labo ssh vue=coupe node=edem titre="Savalou 的密钥变了"
edem: ssh -o StrictHostKeyChecking=accept-new admin@savalou.reseau.fr hostname => 第一次连接，密钥被记住了（密码：motdepasse）
savalou: rm /etc/ssh/ssh_host_ed25519_key /etc/ssh/ssh_host_ed25519_key.pub => 模拟一次重装：主机密钥消失了……
savalou: ssh-keygen -A => ……又生成了一把新的
savalou: systemctl restart ssh => 服务器带着新身份重新启动
edem: ssh admin@savalou.reseau.fr => 警报
edem: ssh-keygen -R savalou.reseau.fr => 确认变化正常之后：忘掉旧密钥

这条消息考虑了两种解释，而它从最坏的一种说起是对的。要么有人插在你和服务器之间，向你出示他自己的密钥。要么服务器真的换了密钥：它被重装了，或者托管商给了你一台地址相同的新机器。第二种情况要常见得多，尤其是在云上，IP 地址会从一个客户转给另一个客户。但只有管理服务器的人才能确认。

xx [不该有的条件反射] 警报一出现就删掉 known_hosts 里的那一行，“好让它能用”，等于关掉了 ssh 给你的唯一保护。先通过别的途径核对新指纹，就像第一天那样。而如果是你自己重装了服务器，就要通知连接它的人，把新指纹告诉他们。

对于一大批机器，手工比对指纹很快就变得不可能。有两种解决办法。第一种是把指纹发布在 DNS 里（**SSHFP** 记录），这只有在区经过 DNSSEC 签名时才有意义。第二种和 TLS 一样：由内部的证书机构给服务器的密钥签名（**SSH 证书**），客户端只需要认识一把密钥，也就是证书机构的那一把。大企业和云服务商大量使用这种方法。

要在不连接的情况下获取一台服务器的密钥，可以用 `ssh-keyscan savalou.reseau.fr`。在脚本里准备 known_hosts 文件时很方便，但要注意：ssh-keyscan 只是获取一把密钥，并不能证明它是真的。指纹仍然需要核对。

## 用密钥代替密码

Edem 是用密码登录的。这样能用，而且密码是加密传输的。那问题在哪里？问题在服务器那边。一台在互联网上可见的 SSH 服务器会不断地收到连接尝试，日日夜夜，来自那些尝试常见账户和密码的机器人。稍后你会看到它们的痕迹。密码可能被猜中、在别处重复使用、被人从背后瞄到，或者被输入到假冒的页面上。密钥则不会。

原理就是 TLS 那一课讲的。你生成一**对密钥**。**私钥**留在你的电脑上，永远不离开。**公钥**放到服务器上。连接时，ssh 用私钥对本次会话特有的一段数据签名，服务器用公钥验证签名。私钥不会传输：没有什么可截获的，而偷来的签名对另一个会话毫无用处。

@labo ssh vue=coupe node=edem titre="生成密钥并放到服务器上"
edem: ssh-keygen -C edem@portable => 按回车保留建议的文件名，然后输入密码短语（两次）
edem: cat ~/.ssh/id_ed25519.pub => 公钥：只有一行，没有任何秘密
edem: ssh-copy-id admin@savalou.reseau.fr => 如果问你就回答 yes，然后最后一次输入密码
edem: ssh admin@savalou.reseau.fr => 现在要你输入的是密钥的密码短语，不再是密码了；然后 exit
savalou: cat /home/admin/.ssh/authorized_keys => 服务器这边：每一行是一把允许进入 admin 账户的密钥
savalou: ls -la /home/admin/.ssh => 这个文件夹只有它的所有者能读

简单说说刚才发生了什么。

**密钥类型。** 不加选项时，ssh-keygen 生成一把 **Ed25519** 密钥，这是 OpenSSH 9.5 以来的默认选择。它很短（公钥只有 68 个字符），速度快，也很牢靠。RSA 仍然到处都被接受，前提是至少 3072 位。至于 DSA，它已经从 OpenSSH 10 中移除了：太弱。如果你碰到推荐它的老教程，绕道走。

**密码短语。** 它给磁盘上的私钥加密。如果有人偷走了这个文件，没有密码短语也用不了。之所以叫“短语”而不叫“密码”，是因为它可以很长，也应该很长。在你自己的电脑上，有一个叫 **ssh-agent** 的小程序会在你的会话期间让密钥保持解锁：你早上输入一次短语就行，不用每次连接都输。没有密码短语的密钥，用在一台看管严密的服务器上的自动脚本里是可以接受的，用在到处带着走的笔记本电脑上就不行。

**ssh-copy-id 做了什么。** 没什么神奇的：它用你的密码连上去，然后让服务器执行 `mkdir -p ~/.ssh`、`chmod 700 ~/.ssh`，并把你的公钥追加到 `~/.ssh/authorized_keys` 的末尾。在“逐步”视图里看看：这是一个普通的“exec”通道，就像你输入 `ssh 机器 命令` 时一样。

`authorized_keys` 文件就是能打开这个账户的密钥列表。要撤销访问权限，就删掉对应的那一行。每一行还可以以限制条件开头：`from="82.238.22.47"` 表示只接受来自某个地址的这把密钥，`command="…"` 表示只允许执行一条命令（用于自动备份很方便），`restrict` 表示关掉隧道等功能。而且 sshd 对权限很挑剔：如果 `~/.ssh` 或 `authorized_keys` 可以被所有者以外的人修改，它就会忽略这些密钥，以防入侵者往里面加了自己的密钥。

ii [装在设备里的密钥] `ed25519-sk` 类型的密钥存放在 USB 或 NFC 安全密钥（FIDO2 密钥）里。秘密部分永远不离开这个设备，连你的电脑都碰不到，而且每次连接都要碰一下设备。所以笔记本电脑上的间谍软件无法复制它。对于最敏感的账户，这是如今最好的做法。

## 对密码关上大门

密钥能用了。但只要服务器还接受密码，机器人就可以继续尝试。现在要告诉服务器程序 **sshd**，完全不再接受密码。它的设置在 `/etc/ssh/sshd_config` 里。打开它，仔细读第一行有效的内容：

@labo ssh vue=coupe node=savalou titre="sshd 从哪里读取设置"
savalou: cat /etc/ssh/sshd_config => 以 # 开头的行给出默认值
savalou: ls /etc/ssh/sshd_config.d/ => 补充文件所在的文件夹
savalou: cat /etc/ssh/sshd_config.d/50-cloud-init.conf => 由托管商的镜像放进来的
savalou: sshd -T | grep -i -e passwordauth -e permitroot => sshd 实际应用的设置

有两条规则几乎能解释 sshd 配置的所有谜团。首先，`Include /etc/ssh/sshd_config.d/*.conf` 放在最上面：这个文件夹里的文件会**先于**其余部分被读取，按字母顺序。其次，对同一个选项，**最先读到的值胜出**。后面的值会被悄无声息地忽略。

而托管商的系统镜像放了一个 `50-cloud-init.conf`，里面写着 `PasswordAuthentication yes`。如果 Edem 在 sshd_config 的末尾加上 `PasswordAuthentication no`，什么也不会改变。这是租用服务器上的经典陷阱，而 `sshd -T` 命令就是用来识破它的：它显示读完所有文件之后的最终值。正确的做法是在这个文件夹里创建你自己的文件，起一个排在其他文件前面的名字。在这个实验里，Edem 的密钥已经装在 Savalou 上了，就像上一部分结束时那样：

@labo ssh opt=cle vue=coupe node=savalou titre="加固 sshd，又不把自己关在门外"
savalou: echo 'PasswordAuthentication no' > /etc/ssh/sshd_config.d/00-durcir.conf => 文件名以 00 开头：最先被读取
savalou: echo 'PermitRootLogin no' >> /etc/ssh/sshd_config.d/00-durcir.conf => root 再也不能登录了
savalou: sshd -t => 应用之前检查语法
savalou: systemctl reload ssh => sshd 重新读取配置；已打开的会话不会被切断
savalou: sshd -T | grep -i -e passwordauth -e permitroot => 验证
edem: ssh -o PubkeyAuthentication=no admin@savalou.reseau.fr => 没有密钥，进不去了
edem: ssh admin@savalou.reseau.fr hostname => 有密钥，一切正常

拒绝只有一行：`Permission denied (publickey).` 括号里是服务器仍然接受的方法。只剩下一种了。

xx [别锯掉自己坐的树枝] 在一台只能通过 SSH 访问的机器上修改 sshd，就像不系安全绳在高空作业。三个习惯可以避免灾难。每次重启之前运行 `sshd -t`：选项名里的一个拼写错误就会让 sshd 无法启动，你就会被关在门外。测试期间保持一个会话打开，在第二个窗口里测试，然后再关闭第一个。最后，要知道你的托管商的救援控制台在哪里，它可以不经过网络访问机器。

下面是最常设置的选项：

| 选项 | 作用 | 通常的选择 |
|---|---|---|
| `PasswordAuthentication` | 是否接受密码 | 密钥就位后设为 `no` |
| `PermitRootLogin` | root 能否直接登录？ | `no`（默认是 `prohibit-password`，只允许密钥） |
| `PubkeyAuthentication` | 接受密钥 | `yes` |
| `AllowUsers` | 允许登录的账户列表 | 管理员的账户，别人都不行 |
| `MaxAuthTries` | 每个连接挂断前允许尝试的次数 | 3 到 6 |
| `AllowTcpForwarding` | 允许隧道 | 没人需要就设为 `no` |
| `Port` | 监听端口 | 22；改掉它能减少噪音，但并不能多保护什么 |

## 阅读日志

Savalou 上线才几个小时。这段时间里它的 22 端口上发生了什么？sshd 的日志会告诉你。在 Debian 13 上，默认已经没有 `/var/log/auth.log` 文件了：一切都在 systemd 的日志里。

@labo ssh vue=coupe node=savalou titre="机器人留下的痕迹"
savalou: journalctl -u ssh -n 25 => SSH 服务器的最后几行
savalou: journalctl -u ssh | grep 'Invalid user' => 被请求但不存在的账户
savalou: journalctl -u ssh | grep -c 'Failed password' => 有多少次密码被拒绝

每次尝试都会留下好几行，都标着方括号里的同一个编号。从 OpenSSH 9.8 起，每个连接都由一个单独的进程 `sshd-session` 处理，这个编号就是进程号。顺着它就能还原一个连接的经过：

- `Invalid user oracle from 198.51.100.23`：有人请求了一个这里不存在的账户。尝试过的名字很能说明问题：`root`、`admin`、`ubuntu`、`test`、`oracle`、`postgres`、`pi`……这些都是常见系统或软件里默认存在的账户。
- `pam_unix(sshd:auth): authentication failure`：PAM，也就是 Linux 上负责验证密码的系统，记下了失败和来源地址（`rhost`）。
- `Failed password for root from …`：拒绝。对 `root` 来说，拒绝是注定的，因为 root 从来就不允许用密码登录。
- `Connection closed by … [preauth]`：客户端在通过认证之前就挂断了。
- 一行 `client sent invalid protocol identifier "GET / HTTP/1.1"`：某个程序对 22 端口说了 HTTP。大概是一个挨个扫描端口的扫描器。

几个小时里出现几十行这样的记录，对任何暴露在互联网上的机器来说都很正常。这不是针对 Edem 的定向攻击：而是扫遍所有地址、指望碰上弱密码的机器人。自从 Savalou 只接受密钥之后，这些噪音就变得无害了。它们把日志弄得乱糟糟的，但再也不可能得逞。

相比之下，一次成功的连接是这样的：`Accepted publickey for admin from 82.238.22.47 port 43075 ssh2: ED25519 SHA256:2oiZ…`。日志记下了所用密钥的指纹。当好几个人共用一个账户时，靠它就能知道是谁、在什么时候登录的。如果哪天有一行“Accepted”来自你不认识的地址，那就是该认真担心的时候了。

cc [进一步对付噪音] 有好几个工具会读取这些日志行并作出反应。**fail2ban** 按地址统计失败次数，超过阈值后就添加一条防火墙规则，把这个地址封禁一段时间。从 9.8 版起，sshd 自己也做了类似的事：默认启用的 `PerSourcePenalties` 选项会在一段时间内拒绝失败次数过多的地址。最后，防火墙可以只对团队的地址开放 22 端口：你会在讲防火墙的那一课学到怎么做。

## 隧道

一个 SSH 连接能承载的不只是 shell。这是它最有用的功能之一，也是初学者最不了解的功能。

在 Savalou 上，小市场应用跑在 8000 端口后面，但它只在 `127.0.0.1` 上监听：只有机器本身能和它说话。这是有意的，因为应用不需要直接暴露在互联网上（在 Web 那一课里，是 Apache 替它转发的）。可 Edem 想在自己的笔记本电脑上试试它，又不想开放任何东西。这里密钥同样已经就位：

@labo ssh opt=cle vue=reseau node=edem titre="一条通往应用的隧道"
edem: curl -s http://127.0.0.1:8000/api/produits => 什么也没有：在笔记本电脑上，没人在这个端口监听
edem: ssh -f -N -L 8000:127.0.0.1:8000 admin@savalou.reseau.fr => 隧道，在后台运行
edem: ss -tlnp => 现在是 ssh 在 127.0.0.1:8000 上监听
edem: curl -s http://127.0.0.1:8000/api/produits => 商品列表，从 Savalou 穿过隧道而来

从左往右读 `-L 8000:127.0.0.1:8000`：“在我的 8000 端口上监听；到达那里的一切，都发给 Savalou，由它交给**它自己的** 127.0.0.1 的 8000 端口”。第二个 `127.0.0.1` 是由服务器解释的，不是由你的机器：这是隧道最容易让人糊涂的地方。`-N` 让 ssh 不执行任何命令，`-f` 让它连上之后转入后台。

在“逐步”视图里跟着一个请求看。curl 对笔记本电脑上的 ssh 说话；ssh 把请求放进加密通道；在 Savalou 上，sshd 把它取出来，打开一个通往 127.0.0.1:8000 的连接。应用以为自己在和机器本身说话。在互联网上，只能看到又多了一个 SSH 连接。

同样的原理也可以反过来用 `-R`：它在服务器上打开一个端口，并把它引到你这边，比如给同事看一个跑在你笔记本电脑上的应用。而 `-D` 会把 ssh 变成一个小小的 SOCKS 中继，浏览器可以让它的所有连接都从中经过。这些功能很强大，也可以用来绕过一个网络的规则。管理员可以用 `AllowTcpForwarding no` 把它们关掉：在工作中偷偷开隧道可不是个好主意。

### 经由一台服务器跳转

托管商还给 Edem 装了 **Lokossa**：存放备份的机器。它只有一个私有地址 `10.0.0.2`，所在的网络只把它和 Savalou 连在一起。从互联网上无法访问它。只能经过 Savalou 才能到达它，Savalou 扮演着**堡垒机**的角色：唯一的、严加看守的入口。

@labo ssh opt=cle vue=reseau node=edem titre="经由 Savalou 到达 Lokossa"
edem: ssh admin@10.0.0.2 => 一个私有地址：互联网不知道怎么把数据包送过去
edem: ssh -J admin@savalou.reseau.fr admin@lokossa => 两个连接，一个套着一个；输入 hostname，然后 exit
edem: ssh -J admin@savalou.reseau.fr admin@lokossa ls /var/backups/marche => 只在 Lokossa 上执行一条命令

用 `-J`（*ProxyJump*），ssh 先连上 Savalou，然后请它打开一个通往 Lokossa 22 端口的通道。第二个完整的 SSH 连接从这个通道里通过：核对 Lokossa 的密钥、认证、端到端加密。Savalou 转发的是它读不懂的字节。还要注意，`lokossa` 这个名字是由 Savalou 借助它的 `/etc/hosts` 文件翻译的，而不是由你的笔记本电脑，后者从没听说过它。

这些选项打多了，最后就会把它们一次性写进 `~/.ssh/config`：

@labo ssh opt=cle vue=coupe node=edem titre="~/.ssh/config 里的快捷方式"
edem: mkdir -p ~/.ssh => 文件夹，如果还不存在的话
edem: printf 'Host savalou\n    HostName savalou.reseau.fr\n    User admin\n\nHost lokossa\n    User admin\n    ProxyJump savalou\n' >> ~/.ssh/config => 两个 Host 块
edem: cat ~/.ssh/config => 再读一遍
edem: ssh lokossa hostname => 跳转、账户、真实名字：一切都从这个文件推断出来

和 sshd 一样，最先找到的值胜出。所以最具体的块放在最上面，用于公共设置的 `Host *` 块（如果有的话）放在最下面。

## 复制文件

要把文件发到服务器上，或者取回一个文件，最简单的命令是 `scp`。它的写法和 `cp` 一样，只是在远程路径前面加上 `机器:`。

@labo ssh opt=cle vue=coupe node=edem titre="发送和取回"
edem: echo "Liste des fournisseurs de gari" > fournisseurs.txt => 一个要发送的小文件（木薯粉供应商名单）
edem: scp fournisseurs.txt admin@savalou.reseau.fr: => 发到 admin 的主文件夹（冒号后面什么也不写）
edem: scp fournisseurs.txt admin@savalou.reseau.fr:/var/www/ => 被拒绝：admin 无权在那里写入
edem: scp admin@savalou.reseau.fr:/etc/hostname . => 反方向：从服务器到笔记本电脑

这条命令模仿 20 世纪 80 年代的老 `rcp`，但内部已经变了。从 OpenSSH 9.0 起，scp 在底层使用 **SFTP** 协议，比 rcp 的老协议更安全。对于更大或重复的复制（比如每晚备份一个文件夹），要用 `rsync`，它也通过 SSH，而且只发送有变化的部分。还有，scp 用大写的 `-P` 指定端口，而 ssh 用小写的 `-p`：这个历史遗留的不一致，每个人都至少会被坑一次。

## 轮到你了

@tp cles

## 要点回顾

- SSH 从一开始就加密一切，用途远不止打开一个 shell：命令、复制、隧道、跳转。
- 主机密钥证明服务器的身份。第一次连接时，通过别的途径核对它的指纹；之后，`known_hosts` 会记住它。“HAS CHANGED”警报要去核实，而不是随手删掉。
- 用一把受密码短语保护的 Ed25519 密钥登录。私钥永远不离开你的机器；公钥放进服务器上的 `~/.ssh/authorized_keys`。
- 对 sshd 来说，最先读到的值胜出，而 `sshd_config.d/` 最先被读取。重启前用 `sshd -t`，用 `sshd -T` 看真实情况。
- 密钥就位后：`PasswordAuthentication no`、`PermitRootLogin no`。这样日志里机器人的噪音就变得无害了。
- `-L` 把一个只在服务器上监听的服务带到你这边；`-J` 穿过堡垒机到达一台私有机器。

## 项目

@quiz
? Edem 第一次连接一台新服务器，ssh 显示了一个指纹。该怎么做？
- 回答 yes：连接是加密的，所以是安全的
+ 把这个指纹和通过另一个渠道（比如托管商的控制台）得到的指纹进行比对
- 删掉 ~/.ssh/known_hosts 再试一次
= 如果是在为冒充者加密，加密就毫无用处。只有通过别的途径得到的指纹，才能让你知道自己在和正确的机器对话。
? 用 ssh-copy-id 时，密钥对的哪一部分被发到服务器上？
+ 公钥，追加到 ~/.ssh/authorized_keys 里
- 私钥，好让服务器认出你
- 两个都发，放在不同的文件里
= 私钥永远不离开你的机器。服务器只需要公钥来验证你的签名。
? Edem 在 /etc/ssh/sshd_config 的末尾加了“PasswordAuthentication no”，重新加载了 sshd，可密码还是能用。为什么？
- 需要重启机器
+ sshd_config.d/ 里有一个更早被读取的文件写着“yes”，而最先读到的值胜出
- 这个选项只对新账户生效
= Include 在 sshd_config 的最上面：sshd_config.d/ 里的文件排在前面。sshd -T 会显示实际应用的值。
? 日志里每小时都出现几十行“Invalid user test from …”。这意味着什么？
- 有人偷了 Edem 的密码
+ 机器人在互联网上的所有地址上尝试常见的账户
- DNS 服务器配置错了
= 这是任何暴露在外的机器的背景噪音。只允许密钥认证时，这些尝试不可能成功。
? ssh -L 8000:127.0.0.1:8000 admin@savalou.reseau.fr 做了什么？
+ 它在笔记本电脑的 8000 端口上监听，把连接引到 Savalou 自己的 8000 端口
- 它把 Savalou 的 8000 端口向整个互联网开放
- 它把 Savalou 上的应用复制到笔记本电脑上
= 第二个 127.0.0.1 由服务器解释。互联网上什么也没有开放：一切都走 SSH 连接。
? Lokossa 只有一个私有地址，只能从 Savalou 访问。用哪条命令可以从笔记本电脑登录它？
- ssh admin@10.0.0.2 -p 2222
+ ssh -J admin@savalou.reseau.fr admin@lokossa
- ssh -L 22:lokossa:22 admin@lokossa
= -J 经过 Savalou：先建立一个到堡垒机的连接，再建立第二个端到端加密的连接，一直到 Lokossa。

@projet titre="不碰机器也能管理 Savalou" questions=5 tp=cles
