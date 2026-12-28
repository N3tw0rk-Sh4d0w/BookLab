# DNS

résumé: 互联网的通讯录。像 www.reseau.fr 这样的名字，怎样从根一路查到权威服务器，变成一个地址。一个区里的各种记录（A、AAAA、CNAME、MX、NS、TXT、CAA、HTTPS……），缓存和它的 TTL，然后是你自己的区，配上一台主服务器和一台辅服务器。

在 Dantokpa 市场，没人会问“4172 号摊位”怎么走。人们问的是 Rékya 妈妈的布店，然后就有人带你过去。互联网也一样。机器之间靠数字找到彼此，可你输入的是名字。在两者之间，有一项低调的服务，每天做几十亿次翻译：**DNS**，即 *Domain Name System*，域名系统。

一个网页常常就要查十来次，网站本身、存放在别处的图片、字体、统计服务，各查一次。哪天 DNS 出了问题，网线没事，Wi-Fi 也没事，可就是什么都打不开。管理员们为此编了一首小诗：“不是 DNS。不可能是 DNS。好吧……就是 DNS。”

!! [开始之前] 你需要知道什么是 UDP 和 TCP（[端口、UDP 和 TCP](#/livre/couche4)那一课），以及你的机器怎样得到它的 DNS 服务器地址（[DHCP](#/livre/dhcp)那一课）。

## 在 DNS 之前，只有一个文件

20 世纪 70 年代初，互联网的前身只有几百台机器。它们的名字全都装在一个文本文件 HOSTS.TXT 里，由加州的研究机构 SRI 负责更新。每个站点定期下载它。要添加一台机器，得寄一封信，然后等下一个版本。

这样下去是不行的：文件越来越大，下载请求把服务器压垮了，还时常有两个人选了同一个名字。1983 年，Paul Mockapetris 提出了另一种思路。不再有中央文件，而是一棵名字**树**，每一根树枝由它的主人在自己的服务器上管理。最终的规则于 1987 年发布在 RFC 1034 和 1035 中，至今仍然有效。

那个老文件并没有消失。每台机器都保留着一个本地版本：Linux 和 macOS 上是 **/etc/hosts**，Windows 上是 `C:\Windows\System32\drivers\etc\hosts`。系统会在向 DNS 提出任何问题**之前**先读它。

在去看服务器之前，先看看当一个程序把名字交给你的电脑时，电脑内部发生了什么：

@labo maison vue=coupe node=moi titre="你的电脑在哪里找名字"
moi: cat /etc/hosts => 那个老文件，仍然最先被读取
moi: cat /etc/nsswitch.conf => 查找顺序：先文件，后 DNS
moi: cat /etc/resolv.conf => 要询问的 DNS 服务器，由路由器提供
moi: getent hosts localhost => 在文件里找到了：没有任何数据包发出
moi: getent hosts www.reseau.fr => 文件里没有：只好去问 DNS

ii [dig 还是 getent？] `dig` 直接询问 DNS 服务器：它不理会 hosts 文件。而 `getent hosts` 走的路和 `ping`、`curl` 或你的浏览器一样。如果某个程序“找不到”一个 `dig` 能找到的名字，先看看 hosts 文件：也许有人在那里留了一行旧记录。

## 一棵名字树

域名要**从右往左**读，从最笼统到最具体。两个点之间的每一段叫做一个**标签**（label）。最右边还有一个看不见的标签：**根**，用一个点表示。

@bande www:7 | reseau:4 | fr:3 | .（根）:1

- **根**认识所有的后缀。
- **后缀**，即顶级域（TLD，*Top Level Domains*），构成第一层。有国家后缀（.bj、.fr、.sn、.ca）、通用后缀（.com、.org、.net），以及 2013 年以来新增的几百个（.africa、.paris、.shop、.dev）。总共大约 1500 个。
- 接下来是每个人注册的**域名**：reseau.fr、wikipedia.org。
- 最后是所有者在自己的域名下随意创建的名字：www.reseau.fr、mail.reseau.fr，甚至 test.labo.reseau.fr。

一直写到根的完整名字，叫做 **FQDN**（*Fully Qualified Domain Name*，完全限定域名）：`www.reseau.fr.`，带着末尾的点。你的浏览器把它藏起来了，但它一直都在。在 DNS 配置文件里，这个点极其重要：后面你会明白为什么。

点击树底部的一台机器，沿着它的名字一直往上走到根：

@anim arbredns

大小写无关紧要：WWW.Reseau.FR 和 www.reseau.fr 是同一个名字。一个标签不超过 63 个字符，一个完整的名字不超过 253 个。那带重音的字母或中文呢？从 2003 年起就可以注册 café.fr 了，但 DNS 本身只认识不带重音的字母、数字和连字符。所以名字要乔装打扮后再上路，这种形式叫做 *punycode*：`xn--caf-dma.fr`。你的浏览器会悄悄地给它化装、卸妆。

### 委派：各管各的

DNS 建立在**委派**之上。没有哪台服务器认识整棵树。每台服务器只认识自己那一层，并且知道下一层该交给谁。

- **根**服务器不知道 www.reseau.fr 在哪里。它们只知道哪些服务器负责 .fr。
- **.fr** 的服务器也不知道 www.reseau.fr。它们只知道哪些服务器负责 reseau.fr。
- **reseau.fr** 的服务器才知道答案。我们说它们对 reseau.fr **具有权威**。

一台服务器负责的那一部分树叫做一个**区**（zone）。.fr 把 reseau.fr 这个区委派给它的所有者，所有者又可以把 labo.reseau.fr 委派给别人。

在现实中，谁管什么？

| 角色 | 谁 | 做什么 |
| --- | --- | --- |
| 根 | IANA，隶属于 ICANN | 维护所有后缀及其服务器的列表 |
| 根服务器 | 12 个组织 | 13 个名字，从 a.root-servers.net 到 m.root-servers.net，在全球分布着 1900 多个副本 |
| 注册局 | .fr 是 Afnic，.com 是 Verisign，.bj 是一个国家注册机构 | 维护其后缀下所有域名的列表 |
| 注册商 | OVHcloud、Gandi、Namecheap…… | 把域名租给你，并把你的 DNS 服务器告知注册局 |
| 你 | 域名持有人 | 自己或通过托管商管理你的区 |

ii [13 个名字，几百台服务器] 为什么只有 13 个名字？为了让这份列表能装进一个小小的 UDP 响应里，这是早期规则的要求。实际上，每个名字背后都有分布在世界各地的几十台机器，共用同一个 IP 地址。路由器会把你的问题送到最近的那一台：这就是**任播**（anycast）。离你几百公里的地方，很可能就有一台根服务器的副本。

## 一步一步看解析

一个 DNS 问题要经过好几道手。在我们的实验室里，分工是这样的：

| 角色 | 在实验室里 | 做什么 |
| --- | --- | --- |
| 客户端 | 我的电脑 | 只问一个问题，等待完整的答案 |
| 中继 | 路由器 Sô | 保存最近的答案，其余的转交出去 |
| 解析器 | Parakou，网络服务商的 DNS | 做全部的查找工作 |
| 权威服务器 | Abomey（根）、Porto-Novo（.fr）、Djougou（reseau.fr） | 各自回答自己那一层 |

客户端和解析器的工作方式不一样：

- 你的电脑发出的是**递归**查询：“帮我找到答案，怎么找我不管”。它发出去，然后等着；
- 解析器发出的则是**迭代**查询：它问根，根让它去找 .fr，.fr 又让它去找 reseau.fr。每台服务器都回答“我不知道，但你去那边问问”。这种回答叫做**转介**（*referral*）。

把同一个问题问两次，看看“时序”视图。第一次，解析器走完了全程。第二次，路由器立刻就回答了：它把答案记住了。最后，`+trace` 让 dig 自己一步一步地走一遍：

@labo maison vue=echelle node=moi titre="解析器包揽全部工作"
moi: dig www.reseau.fr => 第一次：根、.fr、reseau.fr，然后返回
moi: dig www.reseau.fr => 第二次：路由器凭记忆回答
moi: dig +trace www.reseau.fr => dig 自己走一遍

比较一下“Query time”那一行显示的时间。缓存不是锦上添花：正是它让 DNS 用得下去。没有它，根服务器就要接收每个网民的每一个问题。

### 手工操作，一台服务器接一台服务器

现在我们来做解析器的工作，一次问一个问题。`+norec` 选项告诉服务器：“别替我去找，只用你知道的来回答”。从根（198.41.0.4）开始，然后顺着转介走：

@labo maison vue=echelle node=moi titre="三台服务器，三个回答"
moi: dig @198.41.0.4 www.reseau.fr +norec => 根：“去问 .fr”
moi: dig @194.0.9.1 www.reseau.fr +norec => .fr：“去问 ns1 或 ns2.reseau.fr”
moi: dig @203.0.113.1 www.reseau.fr +norec => ns1.reseau.fr：答案，带着 aa 标志

前两个回答的 ANSWER 部分是空的。它们要说的放在 AUTHORITY 部分：下一层服务器的名字，以 NS 记录的形式给出。

紧接着，ADDITIONAL 部分给出了它们的地址。这避免了一个真正的难题：要联系 ns1.reseau.fr，就得知道它的地址，于是得去问……ns1.reseau.fr。这些预先提供的地址叫做**胶水记录**（*glue records*），这个名字起得很贴切。

最后看看标志。只有第三个回答带着 **aa**（*authoritative answer*，权威回答）：它来自真正管理 reseau.fr 的服务器。你的路由器和你的服务商从不设置这个标志，因为它们是凭记忆回答的。

?? 根要接收全世界的问题，为什么还能回答得这么快？

因为它几乎没什么可做的。它的区非常小，而且它从不替任何人查找。最重要的是，解析器几乎从不问它：它们会把 .fr 或 .com 的服务器列表缓存两天。

## 区里的记录

一个区就是一组条目，叫做**记录**（*resource records*，简称 RR）。每条记录有一个名字、一个生存时间（TTL）、一个类别（几乎总是 IN，表示互联网）、一个类型和一段数据。下面是你每天都会遇到的类型，以及 reseau.fr 里的例子：

| 类型 | 它说明什么 | reseau.fr 里的例子 |
| --- | --- | --- |
| A | 一个名字的 IPv4 地址 | www → 203.0.113.6 |
| AAAA | 一个名字的 IPv6 地址 | www → 2001:db8:113::6 |
| CNAME | “这个名字是另一个名字的别名” | blog → www.reseau.fr. |
| MX | 接收邮件的服务器，带优先级 | 10 mx1.reseau.fr.，20 mx2.reseau.fr. |
| NS | 这个区的权威服务器 | ns1.reseau.fr.，ns2.reseau.fr. |
| SOA | 区的身份证 | 主服务器、联系人、序列号、各种计时器 |
| TXT | 自由文本 | 邮件的 SPF 规则、所有权证明 |
| CAA | 可以签发证书的机构 | 0 issue "letsencrypt.org" |
| HTTPS | 怎样通过 HTTPS 访问网站，包括 HTTP 版本 | 1 . alpn="h3,h2" |
| PTR | 一个地址对应的名字（反向查询） | 203.0.113.6 → www.reseau.fr. |

还有别的类型：**SRV** 说明在哪台机器的哪个端口上能找到某项服务（SIP 电话和 Matrix 会用到它），**DS**、**DNSKEY** 和 **RRSIG** 用于给区签名（[加密和签名的 DNS](#/livre/dns-securite)那一课）。

查询 reseau.fr 的所有记录。`+short` 只保留数据部分，便于快速阅读或在脚本里使用：

@labo maison vue=coupe node=moi titre="reseau.fr 的所有记录"
moi: dig +short NS reseau.fr => 谁具有权威
moi: dig +short MX reseau.fr => 谁接收邮件
moi: dig +short AAAA www.reseau.fr => 网站的 IPv6 地址
moi: dig +short blog.reseau.fr => 一个别名，然后是它真名的地址
moi: dig +short TXT reseau.fr => SPF 规则
moi: dig +short TXT _dmarc.reseau.fr => DMARC 策略
moi: dig +short CAA reseau.fr => 谁可以签发证书
moi: dig +short HTTPS www.reseau.fr => 连接之前就宣布了 HTTP/3
moi: dig SOA reseau.fr +short => 区的身份证
moi: dig -x 203.0.113.6 +short => 从地址到名字

MX 常常让人意外：它给出的是名字，不是地址。给你发信的服务器还得再去问 mx1.reseau.fr 的地址。前面的数字是优先级，越小越优先。mx2 只在 mx1 不回应的日子里才派上用场。

CNAME 则很“霸道”。一个作为别名的名字不能再带任何别的记录，MX 和 TXT 都不行。所以不能给光秃秃的 reseau.fr 设 CNAME：这个名字已经带着 SOA 和 NS 了。很多托管商提供一种自创的假类型来绕过这条禁令，有的叫 ALIAS，有的叫 ANAME。

TXT 记录什么都能用。reseau.fr 的那些 TXT 记录保护邮件免遭冒充（SPF、DMARC 和一个 DKIM 密钥），讲邮件的那一课专门讲它们。哪天某个在线服务要你“添加一条 TXT 记录来验证你的域名”，你就知道该放在哪里了。

HTTPS 记录诞生于 2023 年。它在连接之前就告诉浏览器，这个网站支持 HTTP/3。浏览器于是直接尝试 QUIC，而不是先走 TCP（见 [QUIC 和 HTTP/3](#/livre/quic)那一课）。

### 反向查询

要从地址查到名字，DNS 用了一个巧妙的办法：把地址变成一个名字，放在一个特殊的域 **in-addr.arpa** 下面。各个字节倒着写，这样最笼统的部分就在右边，和所有域名一样。203.0.113.6 变成 `6.113.0.203.in-addr.arpa`，回答它的记录类型是 **PTR**。在 IPv6 中，这个域叫 ip6.arpa，地址按十六进制数字一位一位地拆开：32 个标签！

这些区由谁管理？不是名字的所有者，而是**地址**的所有者：你的托管商或网络服务商。所以你不能随意给自己的家用路由器设反向名称，这就是为什么 traceroute 会显示 client-47.fai.example 这样的名字。邮件服务器很看重这一点：没有一致反向名称的发件方，很快就会被当成垃圾邮件。

## 缓存和 TTL

每条记录都带有一个 **TTL**（*Time To Live*，生存时间），单位是秒。它是解析器可以把记录留在记忆里、不必重新询问的时长。在 reseau.fr 里，它是 86400 秒，也就是 24 小时。

看着它减少。查询这个名字，等 30 秒，再查一次：路由器凭记忆回答，TTL 正好少了 30。然后查一个不存在的名字：

@labo maison vue=echelle node=moi titre="缓存的倒计时"
moi: dig www.reseau.fr +noall +answer => 新鲜的答案，完整的 TTL
moi: sleep 30 => 等 30 秒
moi: dig www.reseau.fr +noall +answer => 同样的答案，少了 30 秒
moi: dig nexistepas.reseau.fr => NXDOMAIN，附带区的 SOA

“这个名字不存在”也会被缓存。这就是**否定缓存**。它的时长由 SOA 里的最后一个数字决定（这里是 86400 秒）。一个典型的后果：你在创建一个名字之前先输入了它，然后才创建，结果你的解析器一直坚持说它不存在。

缓存不只在一个地方。每一层都有：你的浏览器、你的系统、你的路由器、服务商的解析器。Windows 用 `ipconfig /displaydns` 显示自己的缓存。注意 `nslookup` 不用这个缓存：它总是直接询问服务器。要填充 Windows 的缓存，得通过一个普通的程序，比如 ping：

@labo maison vue=coupe node=win titre="Windows 的缓存"
win: ping -n 1 www.reseau.fr => ping 向系统要这个名字，系统把它记下来
win: ipconfig /displaydns => 缓存，以及剩余的 TTL
win: ipconfig /flushdns => 全部忘掉

ee [“DNS 传播”并不存在] 修改之后，人们常说：“得等它传播开”。实际上，什么也没有传播。你的服务器在同一秒就知道了新值。是世界各地的缓存还保存着旧值，直到它的 TTL 用完。迁移网站之前的正确做法：提前两天把 TTL 降到 300 秒，迁移，然后再调回来。

该选什么值？TTL 长，你的服务器可以歇歇，访问者能省几毫秒，但一个错误会流传很久。TTL 短，你能很快纠正，但服务器回答得频繁得多。实际上，从 5 分钟到一天的都有。

## 线路上：UDP、TCP 和响应大小

DNS 在 **53 端口**上监听，UDP 和 TCP 都用。

- **UDP** 用于几乎所有情况：一问一答，不用打开连接。如果答案没回来，客户端就过一会儿再问，或者去问另一台服务器。
- **TCP** 用于答案太大的时候。最初的 DNS 把 UDP 响应限制在 512 字节。一个扩展 **EDNS** 允许更大的响应：自 2020 年起，推荐值是 1232 字节，以保证数据包永不分片。如果响应超过这个大小，服务器会发送一个带 **tc** 标志的截断回答，客户端就改用 TCP 重新来过。
- **TCP** 还用于把整个区从一台服务器复制到另一台：**区传送**，即 AXFR。

在我们的小互联网里，ns1.reseau.fr 愿意把整个区交给任何人。试试看：

@labo maison vue=echelle node=moi titre="一次拿到整个区"
moi: dig AXFR reseau.fr @203.0.113.1 => 整个区，通过 TCP

!! [关上这扇门] 向所有人开放的区传送，会交出你所有机器的完整清单，包括那些你宁愿低调一点的机器（vpn、admin、备份……）。在 BIND 里，用 `allow-transfer { 203.0.113.2; };` 只允许你的辅服务器传送。

## 托管你自己的区

现在轮到你来管理一个区了。做这件事最普遍的软件叫 **BIND**（*Berkeley Internet Name Domain*），从 20 世纪 80 年代起由 ISC 维护。其他软件也能做同样的工作：注册局广泛使用的 NSD 和 Knot DNS，或者把区存在数据库里的 PowerDNS。

DNS 服务器可以干两种活。它可以**提供权威解答**，也就是为自己的区回答整个互联网的询问。它也可以**做解析**，也就是替自己的客户端查找答案并记住它们，像 Unbound、Knot Resolver 或 BIND 那样。最好把两者分开。特别是，权威服务器不应该为随便什么人做解析。一个对所有人开放的解析器会变成攻击者的武器：他们用伪造的源地址向它发送小小的问题，它就用大大的回答淹没受害者。在 BIND 里：在权威服务器上设置 `recursion no;`。

### 声明区

执行 `apt install bind9` 之后，配置在 /etc/bind 里。每个区在 **named.conf.local** 中声明：

```
zone "reseau.fr" {
    type primary;
    file "/etc/bind/db.reseau.fr";
};
```

`primary`（以前叫 `master`）表示这台服务器持有参考版本。在备用服务器上，写 `type secondary;`（以前叫 `slave`），后面跟着 `primaries { 192.168.0.1; };`：它从主服务器复制这个区。

### 编写区文件

区文件遵循一种已有四十年历史的格式，所有软件都认得。下面是实验室里的区文件，附有注释：

```
$TTL 604800                         ; 默认生存时间：7 天
@   IN  SOA  ns1.reseau.fr. admin.reseau.fr. (
             1        ; 序列号
             604800   ; 刷新：辅服务器每 7 天检查一次
             86400    ; 失败后重试：1 天
             2419200  ; 过期：辅服务器 28 天没有消息就放弃
             604800 ) ; 否定缓存的时长
    IN  NS   ns1.reseau.fr.
    IN  NS   ns2.reseau.fr.
ns1 IN  A    192.168.0.1
ns2 IN  A    192.168.0.2
www IN  A    192.168.0.6
blog IN CNAME www
```

这个文件有它的陷阱，每个人都至少掉进去过一次：

- **@** 表示“区本身的名字”：reseau.fr。
- **以空格开头的一行**沿用上一行的名字。所以两条 NS 记录都属于 reseau.fr。
- **联系人**用点代替 @：admin.reseau.fr. 表示 admin@reseau.fr。
- **末尾的点**决定一切。以点结尾的名字是完整的。没有末尾点的名字会被补上区的名字。`www` 变成 www.reseau.fr.，没问题。但 `ns1.reseau.fr` 没有点，就会变成 ns1.reseau.fr.reseau.fr.：这是 DNS 整个历史上最常见的错误。
- **序列号**每次修改都必须增大。否则辅服务器比较序列号，以为自己的副本是最新的，什么也不复制。习惯上把它写成日期形式：2026011201 表示 2026 年 1 月 12 日的第一个版本。

重启之前，一定要检查：`named-checkconf` 重新读一遍配置，`named-checkzone reseau.fr /etc/bind/db.reseau.fr` 重新读一遍区文件，并给出出错的行号。然后执行 `systemctl restart bind9`，或者用 `rndc reload` 在不中断服务的情况下重新加载。

### 辅服务器

一个域名至少要有两台服务器，最好在两个不同的网络里：如果唯一的服务器宕机，你的域名就从互联网上消失了，连邮件也一样。辅服务器会自己保持更新：

1. 启动时，以及每个刷新间隔到来时，它向主服务器索要 SOA，比较序列号；
2. 如果主服务器的序列号更大，它就复制整个区（AXFR，通过 TCP）；
3. 为了不让它干等，主服务器每次修改都会用一条小小的 **NOTIFY** 消息通知它。

开始干活。在这个练习里，Djougou 当 ns1，Nikki 当 ns2，客户端 Sèna 负责检查结果：

@tp dns

ii [没有自己的服务器呢？] 大多数域名所有者并不运行 BIND。他们在注册商的界面里，或者在专门的服务那里填写自己的记录。你刚学到的东西依然适用：同样的类型、同样的 TTL、同样的 SOA，只是以表单的形式呈现。

## 谁能看到你的问题？

你刚才问的所有问题都是通过 UDP **以明文**传输的。你的网络服务商、咖啡馆的 Wi-Fi，以及路上的任何设备，都能读到你访问过哪些网站。它们还能冒充真正的服务器来回答：很多网站屏蔽就是这样实现的，一些攻击也是。

你可以选择服务商之外的解析器：1.1.1.1（Cloudflare）、8.8.8.8（谷歌）、9.9.9.9（Quad9），或者你自己安装的解析器。但换解析器并不会加密任何东西。要加密，有 **DoT** 和 **DoH**；要保证回答没有被伪造，有 **DNSSEC**。这些是下一课的内容。

## 要点回顾

- DNS 把名字翻译成地址。系统先读 /etc/hosts，再询问 /etc/resolv.conf 里的服务器。
- 名字构成一棵树，从根开始，从右往左读。每一层把下一层委派出去。
- 你的机器向解析器发出递归查询。解析器发出迭代查询：根、后缀，然后是权威服务器（aa 标志）。
- 主要的记录：A、AAAA、CNAME、MX、NS、SOA、TXT、PTR，以及较新的 CAA 和 HTTPS。
- 每个回答都会在它的 TTL 期间被缓存。所谓“传播延迟”，只是缓存在过期。
- 区用一个文件来描述：注意末尾的点和序列号。
- 一个正规的域名至少有两台服务器。辅服务器借助 NOTIFY 和 AXFR 跟上主服务器。

## 本课项目

成为 reseau.fr 的主人。完成练习，然后确认你会读区文件，能跟上一次解析的全过程。

@quiz
? 要查找 www.reseau.fr，一个还什么都不知道的解析器首先会问……
+ 一台根服务器
- reseau.fr 的服务器
- .fr 的服务器
= 根转介到 .fr，.fr 转介到 reseau.fr，reseau.fr 给出答案。
? 在 reseau.fr 区里，你写了“www IN CNAME serveur.reseau.fr”，没有末尾的点。这个别名指向哪个名字？
- serveur.reseau.fr
+ serveur.reseau.fr.reseau.fr
- 没有：BIND 拒绝这一行
= 没有末尾的点，BIND 会用区的名字把它补全。这一行是合法的，但别名指向了虚空。
? 你一小时前改了 www 的地址。有些访问者还是到了旧服务器。为什么？
+ 他们的解析器在 TTL 用完之前一直保存着旧答案
- 修改在服务器之间慢慢传播
- 你的 DNS 服务器还没有重新读取区文件
= 什么也没有传播：是缓存在过期。迁移之前，要提前降低 TTL。
? 一个 DNS 回答带有 aa 标志。这意味着什么？
+ 它来自这个域名的权威服务器
- 它被加密了
- 它来自路由器的缓存
= aa = authoritative answer（权威回答）。解析器或路由器的回答不带这个标志。
? 你在主服务器的区里加了一条记录，重新加载了 BIND，可辅服务器还是不知道它。最可能忘了什么？
+ 序列号没有增大
- TTL 太长
- 辅服务器没有 hosts 文件
= 辅服务器比较序列号。如果主服务器的序列号没有增大，它就保留自己的副本。
? 哪种记录说明哪些服务器接收 reseau.fr 的邮件？
- NS
+ MX
- PTR
= MX 用于邮件，带优先级。NS 指的是区的 DNS 服务器，PTR 用于反向查询。

@projet titre="reseau.fr 的主人" questions=5 tp=dns
