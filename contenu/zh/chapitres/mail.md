# 电子邮件

résumé: 从头到尾跟踪一封电子邮件：指向正确服务器的 DNS，你可以自己敲出来的 SMTP 对话，用 IMAP 收信，然后是揭穿冒充者的三道检查：SPF、DKIM 和 DMARC。几乎总能揭穿。

Ablavi 住在大波波（Grand-Popo），在潟湖和大海之间。她在小市场订了三块缠腰布（pagne），正在等确认邮件。她的地址 ablavi@lagune.example 由一家本地的小邮件服务商托管，服务器以城市命名：**Grand-Popo**。在市场那边，回复顾客的是 Fifamè。reseau.fr 的邮件经由 **Bohicon**，也就是服务器 mx1.reseau.fr。

在两者之间运行的，是一个已有四十多年历史的协议。1971 年，BBN 公司的工程师 Ray Tomlinson 从 ARPANET 的一台机器向另一台发送了一条消息。他需要一个符号来分隔人名和机器名。他选了 @，当时没人在名字里用它。1982 年，Jon Postel 在 RFC 821 中描述了 **SMTP**（*Simple Mail Transfer Protocol*，简单邮件传输协议）。那时网络上只有几百台机器，由彼此认识的大学和实验室管理。没人打算核实是谁在写信。服务器报上自己的名字、发件人和收件人的名字，别人就照单全收。

然而，第一封群发的广告邮件早在 1978 年就出现了：DEC 公司的一名销售人员邀请了几百位 ARPANET 研究人员参加一场产品演示，结果遭到了严厉的斥责。如今，流通的邮件中很大一部分是垃圾邮件，大多数网络诈骗都是从一封邮件开始的。这一课也会讲述，人们是怎样在一个本来没有任何检查的协议上，一层一层地加上检查的。

!! [开始之前] 你需要用到 [DNS](#/livre/dns)（MX 和 TXT 记录）以及 [TLS 和证书](#/livre/tls)（STARTTLS、签名）。

## 谁做什么

一封电子邮件几乎从不直接从发件人到达收件人。它像包裹一样，在许多人手中传递：你把它交给快递员，快递员把它送到收件人所在的邮局，收件人再去那里取。

- **邮件客户端**用来写信和读信：Thunderbird、手机上的邮件应用、网页邮箱。它也叫 MUA，即 *Mail User Agent*（邮件用户代理）。
- 客户端把邮件交给它所在域的**发信服务器**。这叫**提交**，需要密码，走 587 或 465 端口。
- 发信服务器在 DNS 里查找谁负责接收收件人所在域的邮件：**MX** 记录（*Mail eXchanger*）。它在 25 端口上联系对方。这叫**中继**，从一台服务器到另一台。这些服务器叫 MTA（*Mail Transfer Agent*，邮件传输代理）：Postfix、Exim，或者大型服务商自己开发的软件。
- 接收服务器把邮件放进收件人的邮箱。
- 收件人用客户端通过 IMAP **收取**邮件。

| 步骤 | 谁和谁说话 | 协议 | 端口 |
| 提交 | 客户端对它的服务器 | SMTP，带密码 | 587（STARTTLS）或 465（一开始就用 TLS） |
| 中继 | 一台服务器对另一台 | SMTP | 25 |
| 收取 | 客户端对它的服务器 | IMAP | 993（一开始就用 TLS） |

在这里，Bohicon 扮演市场的发信服务器，Grand-Popo 替 Ablavi 收信。动画跟踪一封从 Fifamè 到 Ablavi 手机的邮件。另外两个按钮留到后面再用。

@anim courrier

所以 Bohicon 的第一步是向 DNS 提问：

@labo mail vue=reseau node=ablavi titre="谁接收谁的邮件？"
ablavi: dig +short MX lagune.example => 为 lagune.example 收信的服务器，前面是它的优先级
ablavi: dig +short MX reseau.fr => reseau.fr 的收信服务器
ablavi: dig +short A mx.lagune.example => 要联系的地址

名字前面的数字是**优先级**。一个域可以发布多条 MX 记录：先试数字最小的，它不回应再试后面的。大型邮件服务商会发布好几条，以保证永远不会“失聪”。没有 MX 的域不一定收不到信：没有 MX 时，会尝试它的 A 记录地址。不想收任何邮件的域会发布一条“空 MX”，`0 .`，服务器们就不会再坚持了。

## 手工说 SMTP

SMTP 是一种可读的文本对话，你可以自己敲出来。总是由服务器先开口，第一行以 220 开头。然后客户端一次发一条命令，等待回答。下面是 Fifamè 给 Ablavi 写信时，Bohicon 对 Grand-Popo 说的话。以数字开头的行是服务器说的：

```
220 mx.lagune.example ESMTP Postfix (Debian/GNU)
EHLO mx1.reseau.fr
250-mx.lagune.example
250-PIPELINING
(…)
250 CHUNKING
MAIL FROM:<fifame@reseau.fr>
250 2.1.0 Ok
RCPT TO:<ablavi@lagune.example>
250 2.1.5 Ok
DATA
354 End data with <CR><LF>.<CR><LF>
From: Fifame <fifame@reseau.fr>
To: Ablavi <ablavi@lagune.example>
Subject: Your order is on its way

Hello Ablavi, this message was typed letter by letter.
.
250 2.0.0 Ok: queued as 2C6D69174B
QUIT
221 2.0.0 Bye
```

现在由你来扮演 Bohicon：

@labo mail vue=echelle node=mx1 titre="一封手工敲出来的信"
mx1: nc -C mx.lagune.example 25 => 一行一行地输入上面的对话，每次都等服务器回答
lagune: tail -n 18 /var/mail/ablavi => 在 Grand-Popo 上：邮件放进 Ablavi 邮箱后的样子

每个回答的第一位数字就足以跟上对话：2，同意；3，我在等后面的内容；4，现在不行，稍后再试；5，不行，别再坚持了。后面的三个数字（2.1.5、5.7.1……）给程序说明具体原因。`EHLO` 介绍客户端，服务器用它会做的事情列表来回答。这是 20 世纪 90 年代初出现的“扩展”版 SMTP：老的 `HELO` 只能换来一声问好。

输入的文字里没有重音字母，也没有中文，这不是偷懒。SMTP 生于 ASCII 时代。头部里的非 ASCII 字符必须编码（`=?UTF-8?Q?Fifam=C3=A8?=`），这是邮件程序的工作，不是你的。Ablavi 的邮箱里还缺了 `Date:` 和 `Message-Id:`。真正的邮件软件总会写上它们。Postfix 只为在自己机器上产生的邮件补全这些头部，而这封邮件是从外面来的。

### 信封和信纸

仔细看：Ablavi 的地址出现了两次。一次在 `RCPT TO` 里，一次在 `To:` 里。Fifamè 的地址也一样。这不是重复，而是两样不同的东西。

`MAIL FROM` 和 `RCPT TO` 构成**信封**。服务器用它来投递邮件，然后就扔掉：到达目的地后，信封只留下一个痕迹，即 `Return-Path` 头部。`DATA` 之后的一切是**信纸**：一些头部（`From:`、`To:`、`Subject:`），一个空行，然后是正文。你的邮件应用显示的就是它。

没有什么要求两者必须一致，这是有意为之。当你密送某人时，他的地址在信封里，信纸上却哪儿都没有。邮件列表保留作者的 `From:`，却把自己的地址放进信封，以便代替作者接收错误通知。坏处显而易见：`From:` 只是一行文字，谁都可以在里面写任何东西。这一课的整个后半部分都围绕着这个问题。

ii [为什么用 nc -C？] SMTP 用两个字符 <CR><LF> 结束每一行，这是电传打字机留下的遗产。Linux 只发送一个，<LF>，很长时间里服务器都容忍了，各有各的容忍方式。2023 年底，研究人员证明，这些细小的差异可以用来在第一封邮件里藏进第二封带着假发件人的邮件。这被称为“SMTP 走私”（*SMTP smuggling*）。从 3.9 版起，Postfix 只认一种邮件结束标记，也就是真正的那种：<CR><LF>.<CR><LF>。`-C` 选项让 nc 发送这两个字符。没有它，你最后的那个点什么也结束不了，服务器会一直等下去。试试看。

## Postfix 怎样处理一封邮件

Fifamè 当然不会用 nc 写信。在 Bohicon 上，用 `mail` 命令就够了，其余的交给 Postfix：

@labo mail vue=reseau node=mx1 titre="Postfix 眼中的一封邮件"
mx1: echo "Vos pagnes partent demain." | mail -s "Votre commande" ablavi@lagune.example => Fifamè 给 Ablavi 写信（“您的订单”：您的缠腰布明天发货）
mx1: journalctl -u postfix -u opendkim -n 10 => Postfix 和 OpenDKIM 对这封邮件做了什么
mx1: mailq => 邮件队列

Postfix 不是一个程序，而是一个团队。Wietse Venema 于 1998 年在 IBM 这样设计它，是为了应对 Sendmail 接二连三的安全漏洞：好几个小程序，每个都只拥有尽可能少的权限。

- **pickup** 拾取 `mail` 放下的邮件。
- **cleanup** 把它补全：加上 `Message-Id`、`Date`，以及一个带有 Fifamè 全名的 `From:`，全名取自机器的账户列表。
- **OpenDKIM** 顺手签名。它是一个 *milter*，即 Postfix 会把每封邮件拿给它看的外部程序。
- **qmgr**，队列管理器，把邮件存好，交给正确的投递程序。
- **smtp** 找到 lagune.example 的 MX，打开连接，切换到 TLS，然后投递。

代码 `46F9FA02EE`（你的会不一样）是这封邮件的**队列 ID**。它把与这封邮件有关的所有行串在一起：`journalctl -u postfix | grep 46F9FA02EE` 会讲述它的全部经历。看看 `status=sent` 那一行的末尾：“queued as 67CE349BD5”，这是 Grand-Popo 给它的 ID。当两位管理员寻找一封丢失的邮件时，他们交换的就是这两个代码。

`delays=0.02/0.01/0.33/0.41` 把花费的时间拆开：进入队列之前、在队列里、建立连接（DNS、TCP、TLS），然后是传输。而 `status` 说明结局如何。`sent`：已投递。`deferred`：对方服务器回答了 4xx，或者根本没回答；邮件留在队列里，Postfix 会重试，间隔越来越长，默认持续五天。`bounced`：永久拒绝（5xx），一封退信通知会发回给发件人。`mailq` 显示队列：这里是空的，因为一切都发出去了。

## 收取邮件

现在邮件躺在 Grand-Popo 上的一个文件 `/var/mail/ablavi` 里。剩下的就是从手机上读它。

很久以前，人们用 POP3：客户端把一切都下载下来，然后清空服务器。只有一台电脑时这样还行。有了手机和笔记本电脑，就是一场噩梦。Mark Crispin 于 1986 年设计的 IMAP 把邮件留在服务器上。客户端只是查看、整理、标记“已读”，所有客户端看到的都一样。如今几乎所有邮件服务都是这样做的。

@labo mail vue=coupe node=ablavi titre="手工收信"
ablavi: nc mx.lagune.example 143 => 输入“a LOGIN ablavi Lagune2026”：Dovecot 拒绝了，并说明原因；然后输入“b LOGOUT”
ablavi: openssl s_client -connect mx.lagune.example:993 -crlf -quiet => 这次是加密的：a LOGIN ablavi Lagune2026、b SELECT INBOX、c FETCH 1:* (FLAGS BODY.PEEK[HEADER.FIELDS (FROM SUBJECT)])、d LOGOUT
ablavi: curl -s imaps://mx.lagune.example/INBOX -u ablavi:Lagune2026 => curl 也会说 IMAP

在 IMAP 中，每条命令都带着一个由客户端选择的标签：`a`、`b`、`c`，或者 `A001`，都可以。以 `*` 开头的行是信息，最后的回答会重复这个标签。所以客户端可以连续发送好几条命令，而不会把回答弄混。`BODY.PEEK` 只读不碰：没有 `.PEEK`，邮件就会被标记为已读。

在 143 端口上，以明文传输时，Dovecot 拒绝了密码。但再读一遍它的那句话：“If anyone was listening, the password was exposed”（如果有人在偷听，密码已经泄露了）。拒绝来得太晚，密码已经穿过了网络。真正的保护，是把客户端设置成永远不在 TLS 之外发送任何东西。

ii [STARTTLS 还是一开始就用 TLS？] 在 143 和 587 端口上，连接以明文开始，然后应请求切换到 TLS（STARTTLS）。路上的某个人可以把服务器回答里的 STARTTLS 通告抹掉：一个过于迁就的客户端就会继续用明文。所以从 2018 年起（RFC 8314），推荐使用一开始就启用 TLS 的端口：IMAP 用 993，提交用 465。IMAP 还有一个现代的继任者 JMAP（2019 年），它通过 HTTPS 说 JSON。用它的邮件服务还很少，但正在推广。

## 从家里发信

Ablavi 想回信。她的手机必须经过她的服务器 Grand-Popo。我们用 swaks 试两种方式，swaks 是邮件管理员的瑞士军刀：

@labo mail vue=echelle node=ablavi titre="提交一封邮件，带密码或不带密码"
ablavi: swaks --to fifame@reseau.fr --server mx.lagune.example => 在 25 端口上，不表明身份
ablavi: swaks --to fifame@reseau.fr --from ablavi@lagune.example --server mx.lagune.example --port 587 --tls --auth PLAIN --auth-user ablavi --auth-password Lagune2026 => 在提交端口上，加密，带密码
ablavi: echo AGFibGF2aQBMYWd1bmUyMDI2 | base64 -d => AUTH PLAIN 那一行里装的是什么

第一次尝试：`454 Relay access denied`。在 25 端口上，Grand-Popo 接受任何人发**给** lagune.example 的邮件。它拒绝替陌生人把邮件转发到别处。20 世纪 90 年代，很多服务器会替所有人中继。它们被称为**开放中继**，垃圾邮件发送者对它们爱不释手。如今，一个开放中继几个小时之内就会上遍所有黑名单。

第二次尝试，在 587 端口上。swaks 的箭头在 `STARTTLS` 之后变了：`->` 变成了 `~>`，一切都加密了。注意，服务器在隧道建好之后才通告 `AUTH`。`AUTH PLAIN` 那一行看起来像乱码。它只是 base64 编码，第三条命令不用任何密钥就把它还原了：一个空字节、用户名、一个空字节、密码。再说一次，起保护作用的是 TLS，不是编码。

ee [“我要在家里架邮件服务器”] 服务器能跑起来，但你的邮件哪儿也到不了。很多运营商会封锁家庭宽带的 25 端口出站流量，因为被感染的电脑曾经用它发送垃圾邮件。而且大型邮件服务对住宅地址心存戒备：这些地址常常在封锁名单上，运营商也很少允许你设置反向 DNS。邮件服务器住在托管商那里，有一个固定地址，其反向名称与之对应（你在头部里见过 `mx1.reseau.fr [203.0.113.3]`）。

## 谁有权以 reseau.fr 的名义写信？

我们已经看到，`From:` 只是一行文字。为了防范这一点，人们在 2006 年到 2015 年间加入了三种机制。它们都把规则发布在发件域的 DNS 里。接收服务器去查询它们。

@labo mail vue=coupe node=ablavi titre="reseau.fr 发布了什么"
ablavi: dig +short TXT reseau.fr => SPF：谁有权发信
ablavi: dig +short TXT 2026._domainkey.reseau.fr => DKIM：公钥，放在选择器“2026”之下
ablavi: dig +short TXT _dmarc.reseau.fr => DMARC：要执行的规则，以及报告发往何处

### SPF：授权机器的名单

`v=spf1 mx -all` 从左往右读：reseau.fr 的 MX 服务器有权发送它的邮件，其他人都不行（`-all`）。也可以列出地址（`ip4:203.0.113.0/24`），或者包含某个服务商的名单（`include:` 后面跟发送新闻简报的公司的域名）。用 `~all` 时，拒绝就变成了单纯的警告。

SPF 有两个弱点。它检查的是**信封**（`MAIL FROM`）的域，而不是收件人读到的 `From:`。而且邮件一被转发，它就失效了：如果 Ablavi 把邮件转发到另一个邮件服务，那个服务看到的是 Grand-Popo，而它并不是 reseau.fr 的服务器。

### DKIM：邮件里的签名

Bohicon 用一把私钥给每封外发邮件签名，公钥在 DNS 里等着，位于 `2026._domainkey.reseau.fr`。“2026”是**选择器**。它让你可以同时拥有好几把密钥，更换密钥时不会弄坏任何东西。你在 Ablavi 的邮箱里见过这个签名，在 `DKIM-Signature` 头部里：

- `d=reseau.fr` 和 `s=2026` 说明去哪里找密钥；
- `h=From:To:Subject:Date:Message-Id` 列出被签名的头部；
- `bh=` 是邮件正文的指纹；
- `b=` 是签名本身。

只要有人改动正文或主题中的一个词，验证就会失败。只要没人修改邮件，DKIM 在转发后依然有效。在主题前加上“[列表名]”的邮件列表则会破坏它。

### DMARC：把这一切和 From 联系起来

SPF 和 DKIM 各自检查**一个**域，但不一定是读者看到的那个。DMARC 提出了真正要紧的问题：SPF 或 DKIM 是否**针对 From 的域**成功了？这叫做**对齐**。它还说明失败时怎么办：`p=none`（什么也不做，只观察）、`p=quarantine`（放进垃圾邮件）或 `p=reject`（拒收）。最后，`rua=` 给出一个地址，世界各地的邮件服务每天都会往那里发一份报告：“以下是以你的名义发过邮件的机器”。正是靠这些报告，人们才能在切换到 `p=reject` 之前，发现那台被遗忘、还在发送发票的老服务器。

这些设置长期以来是可选的，如今对大量发信者已成为强制要求：从 2024 年 2 月起，Gmail 和 Yahoo 要求每天向它们发送超过 5000 封邮件的发件人具备 SPF、DKIM 和一条 DMARC 记录，微软在 2025 年也跟进了。

### 检验防线

Grand-Popo 执行这些规则。我们从 Ablavi 的手机上检验一下：以市场的名义给 Ablavi 本人写信。这是在一个练习网络里、对她自己邮箱的测试；换个地方，对别人的邮箱这样做，就是冒用身份。

@labo mail vue=echelle node=ablavi titre="冒充市场……然后失败"
ablavi: swaks --to ablavi@lagune.example --from commandes@reseau.fr --server mx.lagune.example => 一个以 reseau.fr 名义的信封，从家庭宽带发出
ablavi: swaks --to ablavi@lagune.example --server mx.lagune.example --header "From: Le petit marché <commandes@reseau.fr>" => 信封里不再提 reseau.fr：只有 From 这样声称
lagune: journalctl -u postfix -u opendmarc -n 12 => 在 Grand-Popo 上：从内部看两次拒绝

两次拒绝，发生在两个不同的时刻。第一次在 `RCPT TO` 时就来了，代码 5.7.23：信封声称来自 reseau.fr，而 SPF 知道 82.238.22.47 不是它的机器。第二次通过了 SPF，因为信封提到的域什么也没发布。它也通过了 `DATA`，但读完邮件后，OpenDMARC 发现没有任何检查是针对 reseau.fr 的，而后者的策略是 `p=reject`。拒收，代码 5.7.1。

两次拒绝都发生在对话过程中，这很重要。发件人立刻就知道了，Grand-Popo 也不必把错误通知发回一个本来就是假的地址。

cc [策略不会自己执行] `p=reject` 是一个请求，不是命令。做决定的是接收服务器。默认设置下，OpenDMARC 只是把它的判决加进头部，然后放行邮件。Grand-Popo 的管理员在 `/etc/opendmarc.conf` 里设置了 `RejectFailures true`，让它真正拒收。有些大型邮件服务则会把规则要求拒收的邮件放进垃圾邮件箱。

## 阅读邮件头

每经过一台服务器，它就会在其他行的**上面**加一行 `Received:`。所以邮件头要从下往上读，按旅程的顺序。Fifamè 的邮件被 Grand-Popo 存放后，从底部开始讲述了这样一个故事：

```
Return-Path: <fifame@reseau.fr>                        ← 信封，到达时记录
Authentication-Results: mx.lagune.example; dmarc=pass (p=reject dis=none) header.from=reseau.fr
Authentication-Results: mx.lagune.example;
	dkim=pass (256-bit key; unprotected) header.d=reseau.fr (…)
Received-SPF: Pass (mailfrom) identity=mailfrom; client-ip=203.0.113.3; (…)
Received: from mx1.reseau.fr (mx1.reseau.fr [203.0.113.3])  ← Grand-Popo 从 Bohicon 接收
	(using TLSv1.3 with cipher TLS_AES_256_GCM_SHA384 (256/256 bits) (…)
	by mx.lagune.example (Postfix) with ESMTPS id 67CE349BD5 (…)
DKIM-Signature: v=1; a=ed25519-sha256; c=relaxed/simple; d=reseau.fr; (…)
Received: by mx1.reseau.fr (Postfix, from userid 1001)  ← 最底部：Fifamè 提交邮件
From: Fifamè Hounkpè <fifame@reseau.fr>
```

有一条规则价值千金：只相信你自己的服务器写下的东西。最上面的几行来自 Grand-Popo，是可靠的。下面的一切都可能是发件人写的，包括用来混淆视听的假 `Received:` 行。所以 `Authentication-Results` 以做检查的服务器名称 `mx.lagune.example` 开头。一个正规的邮件服务会删掉从外面带进来的现成 `Authentication-Results`。

今天早上，Ablavi 收到了两封来自她银行的邮件。至少看起来是这样：

@labo mail vue=coupe node=ablavi titre="银行，两次"
ablavi: curl -s 'imaps://mx.lagune.example/INBOX;UID=1;SECTION=HEADER' -u ablavi:Lagune2026 => 月度对账单，06:58 到达
ablavi: curl -s 'imaps://mx.lagune.example/INBOX;UID=2' -u ablavi:Lagune2026 => 08:41 的那封“紧急”邮件，完整内容
lagune: journalctl -u postfix -u opendmarc | grep -i dmarc => 在 Grand-Popo 上：今早以来 DMARC 的各项决定

第一封是真的。SPF、DKIM 和 DMARC 对 banque.example 都显示 `pass`，邮件来自 203.0.113.7，它的反向名称确实是 banque.example。

第二封也处处显示 `pass`。读一读每一行后面的内容：`header.from=banque-exemple.fr`。这个域不是银行的，只是和它很像。其余的也证实了这一点：

- 发件服务器没有反向名称（`unknown [192.0.2.66]`）；
- 显示的名称“Banque Exemple - Service Sécurité”和其他内容一样，是随便写的文字；
- `Reply-To` 把回复发往一个免费邮箱，和银行毫无关系；
- 正文催你（“24 小时之内”）、威胁你（“冻结账户”），还给了一个不是银行网站的链接。

Grand-Popo 的日志讲述了故事的开头。07:35，同一台机器 192.0.2.66 用 `From: banque.example` 试过一次。DMARC 拒绝了它，Ablavi 对此一无所知。一小时后，骗子换了手法：买了一个仿冒的域名，并把它配置得规规矩矩。用“冒充者”再播放一遍开头的动画，然后用“仿冒者”：那天早上发生的正是这样的事。

xx [处处都是“pass”，却是假的] SPF、DKIM 和 DMARC 只回答一个问题：是哪个域发了这封邮件？从不回答这个问题：这个域诚实吗？一个域名只要几欧元，没有什么能阻止骗子把它配置得和银行一样好。对付仿冒域名，最后一道防线是读者。读地址，而不是显示的名字。逐个字母比对域名。警惕紧迫感。永远不要点击要求你“确认身份”的邮件里的链接：像平常一样，自己打开银行的网站或应用。

cc [更进一步] 在服务器之间，STARTTLS 是“机会主义”的：如果对方没有通告它，或者有人抹掉了通告，邮件就会以明文发出。**MTA-STS**（2018 年）让一个域可以通过 HTTPS 发布“我的 MX 是这几台，而且必须用 TLS”。**DANE** 在 DNS 里做同样的事，由 DNSSEC 签名。**ARC**（2019 年）让邮件列表和转发者在修改邮件之前，记下它们检查过的内容。**BIMI** 在一个品牌经过认证的邮件旁边显示它的标志，前提是它的 DMARC 设为 `quarantine` 或 `reject`。最后，我们的 DKIM 密钥是 Ed25519 类型（RFC 8463），简短而现代。并非所有收件方都能验证它：实际上，人们会签两次名，一次用 2048 位的 RSA 密钥，一次用 Ed25519 密钥。

## 轮到你了

在市场那边，接收订单的应用跑在 Allada 上，由它自己发送确认邮件。这几天，有些顾客收不到确认邮件了。由你来找出原因，并在不削弱 reseau.fr 保护的前提下修好它。

@tp courrier

## 要点回顾

- 一封电子邮件要转好几次手：带密码的提交（587 或 465）、服务器之间的中继（25）、用 IMAP 收取（993）。域的 MX 指向接收服务器。
- SMTP 是一种文本对话。信封（`MAIL FROM`、`RCPT TO`）引导传输，信纸（`From:`、`To:`）是收件人读到的东西。没有什么要求两者必须一致。
- 在 Postfix 的日志里，队列 ID 把一封邮件的所有步骤串在一起。`sent`、`deferred` 或 `bounced` 说明它的结局。
- SPF 列出有权发信的机器。DKIM 给邮件签名。DMARC 要求两者之一针对 From 的域成功，并说明否则怎么办。
- 邮件头从下往上读，只相信你自己的服务器写下的那些。
- 三个 `pass` 证明的是邮件从哪里来，而不是它是否诚实。永远要看域名。

## 检验一下

@quiz
? Bohicon 怎么知道把发给 ablavi@lagune.example 的邮件送到哪台服务器？
- 它读取邮件的 To: 头部，里面有服务器的 IP 地址
+ 它向 DNS 查询 lagune.example 的 MX 记录
- 它把邮件发给它认识的所有服务器
= MX 指明接收一个域的邮件的一台或多台服务器，并带有优先级。没有 MX 时，退而使用该域本身的地址。
? 一封邮件的信封是 MAIL FROM:<rebonds@envois.example>，头部是 From: info@banque.example。Ablavi 在邮件应用里看到的发件人是哪个地址？
+ info@banque.example
- rebonds@envois.example
- 两个都有，一个在另一个下面
= 邮件应用显示信纸上的 From:。信封只留下一个不起眼的痕迹，即 Return-Path 头部。DMARC 正是为了把检查和 From: 联系起来而存在的。
? 在 Bohicon 的日志里，一封邮件显示“status=deferred (connect to mx.lagune.example[198.51.100.25]:25: Connection timed out)”。Postfix 会怎么做？
- 立刻给发件人发回一封退信通知
+ 把邮件留在队列里，间隔越来越长地重试，持续好几天
- 删掉这封邮件
= deferred 是暂时性失败。Postfix 默认会重试五天，只有在这段时间结束后才给发件人发通知。
? 为什么 Ablavi 用 587（或 465）端口而不是 25 端口发信？
- 25 端口更慢
+ 提交要求提供她的密码和 TLS，而 25 端口用于服务器之间，不需要表明身份
- 587 端口不经过 DNS
= 在 25 端口上，Grand-Popo 只接受发给 lagune.example 的邮件。要往别处发，就得证明自己是谁，何况很多运营商本来就封锁了家庭用户的 25 端口出站流量。
? reseau.fr 发布了“v=spf1 mx -all”。Allada（203.0.113.8）不是 reseau.fr 的 MX，却亲自把一封来自 commandes@reseau.fr 的邮件送到 Grand-Popo。SPF 会怎么回答？
- pass，因为邮件确实有市场的签名
+ fail，因为只有 reseau.fr 的 MX 有权以它的名义发信
- none，因为 SPF 只针对个人用户
= -all 的意思是“其他人都不行”。要么让 Allada 的邮件经由 Bohicon 发出，要么把 Allada 加进 SPF 规则。第一种办法往往最干净。
? Ablavi 那封“紧急”邮件显示 SPF pass、DKIM pass 和 DMARC pass。这证明了什么？
- 邮件确实来自她的银行
+ 它确实是由 banque-exemple.fr 这个域发出的，仅此而已
- 它里面的链接是安全的
= 这些检查认证的是域，而不是意图。任何人都能买一个仿冒域名并把它配置正确：要看的是地址。

## 第 4 阶段项目：reseau.fr 的网店

这个阶段带你走过了互联网上一切事物所依赖的服务：通过 DHCP 获得的地址、由 DNS 翻译的名字、通过 HTTP 提供并受 TLS 保护的页面、通过 SSH 管理的机器、由 SMTP 承载的邮件。这个项目把它们首尾相连，就像一次真正的上线。

小市场周一要在 boutique.reseau.fr 开张网店。当天早上会通过电子邮件发出公告。在那之前，需要：

1. 在已签名的 reseau.fr 区里发布这个名字；
2. 让网站以这个新名字通过 HTTPS 回应，证书要覆盖两个名字；
3. 从 Allada 发出公告，不削弱 SPF 和 DMARC，并确保回复有地方可去；
4. 像一位谨慎的顾客那样，从外部检查一切。

这一次，指引只给目标，不给命令。如果卡住了，有提示可看，每一步都会指向你学过它的那一课。

@tp lancement

@projet titre="从头到尾托管 reseau.fr" questions=5 tp=courrier,lancement
