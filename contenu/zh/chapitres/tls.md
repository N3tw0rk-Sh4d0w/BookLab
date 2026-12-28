# TLS 和证书

résumé: 弄懂那把小锁保证了什么：加密、签名、TLS 1.3 握手和证书链。然后用 Let's Encrypt 把一个真实的网站切换到 HTTPS，再看看窃听者还能看到什么。

上一课结束时，Fifamè 在阿拉达（Allada）的小市场上购物，她的会话编号以明文传输。和她共用小馆 Wi-Fi 的邻座、路由器、运营商，这些中间环节里的任何一个都能读到它、复制它，然后替她往购物车里装东西。更糟的是，还能改掉显示的价格。

Web 的头二十年就是这样过来的。只有银行和支付页面才加密。其余的都以明文传输，也没人太在意。后来几年间一切都变了：2013 年 Edward Snowden 揭露了大规模监控，浏览器开始把 HTTP 网站标为“不安全”，最重要的是 Let's Encrypt 出现了，从 2015 年起免费发放证书。如今，十个页面里有九个以上是加密送达的。

这种加密有个名字：**TLS**，即 *Transport Layer Security*，传输层安全。它插在 TCP 和 HTTP 之间，而且不只用于 Web：邮件、加密的 DNS、手机应用、联网设备也都在用。在这一课里，你会看到两台从未交谈过的机器，怎样在众目睽睽之下就一个秘密达成一致，以及其中一台怎样向另一台证明自己是谁。

!! [开始之前] 你需要学过 [Web 和 HTTP](#/livre/web) 那一课：你会再次见到 Apache、反向代理和小市场应用。

## 小锁的承诺

TLS 同时提供三项服务，值得把它们区分清楚，因为人们常常混为一谈。

- **机密性**：路上的任何人都读不到传输的内容。
- **完整性**：任何人都无法在途中篡改消息而不被发现。
- **真实性**：你确信自己在和真正的服务器对话，而不是和冒充它的人。

第三点最微妙，也正是它需要证书这一整套机制。如果你是在为错误的人加密，再完美的加密也毫无用处。想象一个黑客守在小馆的 Wi-Fi 上，冒充市场来回答：你会得到一条完美加密的隧道……一直通到他那里。

在深入细节之前，先看看区别。动画展示了同一个请求先用 HTTP、再用 HTTPS 发送时，在 Fifamè 和服务器眼中，以及在两者之间的某个人眼中，分别是什么样子：

@anim tls

ii [小锁不是信誉标签] 小锁保证你确实在和地址栏里那个名字的网站对话，而且没人在偷听。它对这个网站是否诚实只字未提。一个位于 `paiement-mobile-securise.com` 的钓鱼页面完全可以有小锁：它为自己的名字拿到了证书，只是那不是你的运营商的名字。正因如此，Chrome 在 2023 年把小锁换成了一个中性的图标。

## 两种密钥

TLS 的全部密码学都建立在两类工具之上，各有一个缺陷，正好由对方弥补。

### 对称加密

这是最古老、也最直观的。同一把密钥既用来加密，也用来解密，就像一把两人都知道密码的密码锁。现在的算法叫 **AES** 和 **ChaCha20**。它们非常快：一部普通的手机每秒能加密几百兆字节，这往往要归功于处理器里专门为此设计的电路。

这些算法已经不只是加密了。现代的模式，比如 AES 的 **GCM**，或者 ChaCha20 配合的 **Poly1305**，会给每条消息附上一个用密钥计算出来的标签。哪怕途中只改了一个比特，标签就对不上，消息就会被拒绝。这就是完整性。

缺陷显而易见：双方必须知道同一把密钥。Fifamè 和阿拉达的服务器之间说的每一句话都在窃听者眼皮底下经过，他们怎么商定一把密钥？

### 非对称加密

在这里，每一方都有一**对密钥**，两者由数学联系在一起。**公钥**可以给任何人。**私钥**永远不离开它的主人。一把钥匙做的事，只有另一把能验证或者还原。

这对密钥能做两件非常有用的事。

**签名**。所有者计算消息的指纹（用 SHA-256 这样的哈希函数），然后用自己的私钥对它进行变换。任何人拿着公钥，都能验证签名确实出自他手，而且消息一个标点都没改过。这就是数字世界里一枚无法仿造的印章。

**密钥交换**。双方各自随机生成一对临时密钥，把公钥那一半发给对方。各自把自己的私钥和收到的那一半公钥组合起来，就得到同一个数，而窃听者算不出来：他缺少两把私钥。这是 Diffie 和 Hellman 在 1976 年发表的思想。TLS 如今使用它的椭圆曲线版本 **X25519**。

非对称加密的缺陷是慢：比 AES 慢几百倍。所以 TLS 的做法和大家一样：开始时用非对称加密商定一把密钥、证明彼此的身份，然后切换到对称加密处理其余的一切。

cc [那量子计算机呢？] 一台足够强大的量子计算机能够破解 RSA 和椭圆曲线。它现在还不存在，但窃听者可以今天就把加密的对话录下来，等到能读的那一天。为了防范这种“先收集，后解密”，浏览器和 OpenSSL 3.5 已经把 X25519 和 **ML-KEM** 结合起来使用，后者是一种专为抵御量子计算机而设计的算法。这种混合交换的名字 X25519MLKEM768，从 2024 年起就出现在通往大型网站的连接里。模拟器则只用 X25519。

## TLS 1.3 握手

现在来看这些工具怎样工作。在传送任何一个 HTTP 字节之前，客户端和服务器要交换几条消息：这就是**握手**（*handshake*）。从 2018 年标准化的 TLS 1.3 起，握手只需要一个往返。

@labo maison vue=trame node=moi titre="一次 TLS 1.3 握手"
moi: curl -v https://www.reseau.fr/ => 每一行“TLSv1.3”都是一条握手消息
moi: openssl s_client -connect www.reseau.fr:443 -brief < /dev/null => 同样的过程，由 OpenSSL 简要显示

在 curl 的输出里，一条一条地跟着这些消息看。

**Client hello。** curl 以明文发送它所知道的 TLS 版本和密码套件列表、它那一半的密钥交换公钥、它想访问的网站名称（**SNI** 扩展），以及它会说的 HTTP 版本（**ALPN** 扩展）。它在第一条消息里就把密钥发了出去，赌服务器会接受 X25519。这个赌几乎总能赢，省下的就是一个往返。

**Server hello。** 服务器选定一个套件，送回它自己那一半的密钥交换。从这里开始，双方算出同一个秘密。之后的一切都是加密的。

**Encrypted Extensions、Certificate、CERT verify、Finished。** 在同一批发送中，服务器还附上它的设置、它的证书，以及用私钥对整个对话所做的签名。最后这一点是决定性的。冒充者完全可以出示真网站的证书，因为证书是公开的。但没有私钥，他就无法做出这个签名。最后，Finished 消息里装着整个交换的加密摘要：如果有人在途中改过任何一条消息，双方算出的摘要就会不一样。

**客户端的 Finished。** curl 检查证书、签名和摘要，然后也结束握手。它可以紧接着发出 HTTP 请求。

ee [为什么 TLS 1.2 仍被容忍] TLS 1.2（2008 年）需要两个往返，而且接受一些老方法：比如用 RSA 交换密钥，客户端用服务器的密钥加密秘密。一旦这把密钥哪天泄露，所有录下来的对话就会一下子全都能读。TLS 1.3 把这些都删掉了，只接受用完即弃的临时密钥交换。这叫**前向保密**。TLS 1.2 仍然被接受，是因为老设备只会这个，但只要配置得当，它也只使用这些临时方法。TLS 1.0 和 1.1 从 2021 年起已被全面禁止。

OpenSSL 的简短版本用几行就给出了同样的信息：版本（TLSv1.3）、套件（`TLS_AES_256_GCM_SHA384`，即 GCM 模式下使用 256 位密钥的 AES）、临时密钥（X25519），最重要的是 `Verification: OK`。`< /dev/null` 给 OpenSSL 一个空的输入：没有它，OpenSSL 会一直开着连接，等你输入请求。

## 证书：一把有担保人的公钥

回到真实性的问题。服务器用它的私钥给交换签了名，curl 用收到的公钥验证了签名。可是谁来告诉 curl，这把公钥确实属于 www.reseau.fr，而不是属于一个自己生成了密钥对的冒充者？

这就是**证书**的作用。一张证书就是一把公钥、一个名字、有效日期，全部由一个**证书颁发机构**（*CA*）**签名**，由它为密钥和名字之间的关联作担保。这种格式叫 X.509，诞生于 1988 年；此后一直被修修补补、不断扩展，但至今仍在使用。

@labo maison vue=coupe node=moi titre="阅读一张证书"
moi: openssl s_client -connect www.reseau.fr:443 -showcerts < /dev/null => 完整的证书链，就是服务器发送的样子
moi: openssl s_client -connect www.reseau.fr:443 < /dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates -ext subjectAltName => 网站证书的要点
moi: openssl s_client -connect www.reseau.fr:443 < /dev/null 2>/dev/null | openssl x509 -noout -text => 整张证书，翻译成可读的文字

在最后的显示里，找出重要的部分。

- **Subject**：持有者。CN（*Common Name*）字段长期以来都写着网站名称。
- **X509v3 Subject Alternative Name**：证书覆盖的名字列表。如今浏览器查看的就是它，而且只看它。一张证书可以覆盖多个名字，或者一个通配符，比如 `*.reseau.fr`，它覆盖 `www.reseau.fr`，但不覆盖 `a.b.reseau.fr`。
- **Validity**：起止日期。
- **Subject Public Key Info**：公钥，问题的核心。
- **Issuer** 和 **Signature Value**：谁签的名，以及签名本身。
- **Basic Constraints: CA:FALSE**：这张证书无权给别的证书签名。没有这一行，任何证书的持有者都能给自己造一张 google.com 的证书。

### 信任链

www.reseau.fr 证书的签发者叫 E6。可谁来为 E6 担保？看看 `-showcerts` 的输出：服务器发来了两张证书。第二张是 E6 的，由 **ISRG Root X2** 签名。而 ISRG Root X2 没有任何人发送：它早就在 Fifamè 的机器上了。

每个系统、每个浏览器都保存着一份它默认信任的**根**证书颁发机构列表：**信任库**。在 Debian 上，它是 `ca-certificates` 软件包，采用 Mozilla 的列表，大约一百五十个根，存放在 `/etc/ssl/certs/ca-certificates.crt` 里。模拟器只保留了两个。Windows、macOS、Android 和 Chrome 各有自己的列表。

验证一张证书，就是沿着链往上走：网站证书由中间证书签名，中间证书由根签名，而根在信任库里。在每一环上，都要检查签名和日期。最后，检查请求的名字是否出现在网站证书的列表里。`openssl s_client` 输出里 `depth=2`、`depth=1`、`depth=0` 这几行，说的正是这件事。

为什么要有中间证书，而不直接用根？因为根的私钥太珍贵了，不能天天用。它躺在一个离线的安全设备里，每两三年才用一次，签发少数几张中间证书。万一某张中间证书被攻破，可以吊销它，而不必动那几十亿台信任这个根的设备。

xx [当证书机构背叛时] 2011 年，荷兰的证书机构 DigiNotar 被黑客入侵。入侵者伪造了五百多张假证书，其中一张是 google.com 的，被用来监视伊朗的网民。所有浏览器在几天之内就把 DigiNotar 从信任库里删除了，这家公司一个月内就破产了。从那以后，签发的每一张证书都必须公布在公开的登记簿上，也就是 **Certificate Transparency**（证书透明度）日志。任何人都能在里面查找为自己的域名签发的证书（比如在 crt.sh 上），发现那张自己没有申请过的证书。

## 验证失败的时候

一张证书被拒绝，原因不外乎几种，工具会说得很清楚，只要你会读。

@labo maison vue=coupe node=moi titre="名字对不上"
moi: curl https://203.0.113.6/ => 用 IP 地址代替名字：证书不覆盖它
moi: curl -v https://203.0.113.6/ => 细节：证书有效，但它是给 www.reseau.fr 的
moi: curl -k -s -o /dev/null -w "%{http_code}\n" https://203.0.113.6/ => -k 让验证闭嘴

下面是你最常遇到的几种拒绝。

- **self-signed certificate**（错误 18）：证书是自己给自己签的。没有人为它担保。服务器安装时生成的证书，或者通过网页管理的设备（路由器、打印机、摄像头）都是这种情况。
- **unable to get local issuer certificate**（错误 20）：证书链追溯不到任何已知的根。很多时候，是服务器只发送了网站证书，没有附上中间证书。浏览器有时能应付（它们会记住中间证书），curl 和应用程序就不行了：网站“在我这儿能用”，在别处不行。
- **certificate has expired**（错误 10）：已经过了截止日期。
- **no alternative certificate subject name matches**：一切都好，只有名字不对。

xx [curl -k 和 --no-check-certificate] 这些选项会关闭验证。连接仍然是加密的，但再也没有什么能证明对面是谁了：一个站在中间的冒充者可以毫不费力地混过去。在你自己的机器上快速测试时它很有用，但绝不能用在生产环境中运行的脚本里。如果你发现自己为了“让它能用”而加上它，那说明有一个真正的问题需要解决。

### 自建的证书机构

在内部网络上，面对别人不会访问的机器，并不总是需要公共的证书机构。你可以建立自己的机构：一对密钥加一张根证书，然后把它装进每台机器的信任库。企业就是这样为内部服务器做的。

@labo tls vue=coupe node=marche titre="建立你自己的证书机构"
marche: openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -noenc -keyout ca.key -out ca.crt -days 3650 -subj "/CN=Autorite du marche" => 一个根：一张自签名证书，带 CA:TRUE
marche: openssl req -new -newkey ec -pkeyopt ec_paramgen_curve:P-256 -noenc -keyout caisse.key -out caisse.csr -subj /CN=caisse.marche.lan -addext subjectAltName=DNS:caisse.marche.lan => 为收银台（caisse）生成一个证书请求（CSR）
marche: openssl x509 -req -in caisse.csr -CA ca.crt -CAkey ca.key -days 365 -copy_extensions copy -out caisse.crt => 证书机构签署这个请求
marche: openssl verify caisse.crt => 被拒绝：这个机构不在信任库里
marche: cp ca.crt /usr/local/share/ca-certificates/marche.crt => 放入根证书
marche: update-ca-certificates => 重建信任库
marche: openssl verify caisse.crt => 接受

证书请求，即 **CSR**，包含公钥和想要的名字，并用对应的私钥签了名。它可以放心地传来传去：私钥留在它生成的地方。这正是你要发给公共证书机构的东西。

!! `-copy_extensions copy` 选项可不是小细节。默认情况下，`openssl x509 -req` 不会复制请求里的扩展，签出来的证书就没有 subjectAltName 列表。即使 CN 是正确的名字，浏览器也会拒绝它。

自建证书机构的缺点是，必须把它的根装到每一个地方：每台服务器、每台工作站、每部手机，有时还要装进每个浏览器，因为浏览器可能有自己的信任库。而且，持有 `ca.key` 的人可以为这些机器接受的任何名字制造证书。它必须像公共的根一样被小心保管。

## Let's Encrypt 和 ACME 协议

对于公开的网站，需要一个已经存在于世界上所有信任库里的证书机构。在 2015 年之前，这得花钱买：每个名字每年几十欧元，填一张表，收一封确认邮件，然后手工把文件拷到服务器上。很多网站干脆不用，付了钱的又常常忘记续期。

**Let's Encrypt** 是一家非营利的证书机构，它改变了一切：免费的证书，几秒钟内签发，由程序完成，无需人工干预。让这种自动对话成为可能的协议叫 **ACME**（*Automatic Certificate Management Environment*，自动证书管理环境，RFC 8555）。如今其他证书机构也支持它。

### 挑战：证明你控制着这个名字

在为 marche.reseau.fr 签发证书之前，证书机构必须确认申请者确实控制着这个名字。它会给申请者出一道**挑战**。最常见的 **HTTP-01** 是这样进行的：

1. ACME 客户端（最有名的是 certbot）申请 marche.reseau.fr 的证书；
2. 证书机构回复一个随机令牌；
3. certbot 把这个令牌连同它账户密钥的指纹，放在地址 `http://marche.reseau.fr/.well-known/acme-challenge/<令牌>` 上；
4. 证书机构在 DNS 里查找 marche.reseau.fr，从互联网上读取这个地址，检查内容；
5. 如果一切吻合，它就签发证书。

还有另外两种挑战。**DNS-01** 要求在区里发布一条 TXT 记录：只有它能签发通配符证书，也只有它适用于无法从互联网访问的机器。**TLS-ALPN-01** 在 443 端口上进行，适合无法开放 80 端口的情况。

甚至在挑战之前，证书机构就会查看一条特殊的 DNS 记录 **CAA**，它说明哪些证书机构有权为这个域名签发证书。reseau.fr 只允许 Let's Encrypt：

@labo tls vue=echelle node=marche titre="当证书机构说不"
marche: dig +short CAA reseau.fr => 只有 letsencrypt.org 可以为 reseau.fr 签发证书
marche: apt install certbot => ACME 客户端
marche: certbot certonly --webroot -w /var/www/html -d boutique.reseau.fr -m admin@reseau.fr --agree-tos -n => 这个名字在 DNS 里不存在
marche: certbot certonly --webroot -w /var/www/html -d www.panne-dnssec.fr => 一个签名有问题的区：证书机构读不到它的 CAA
marche: certbot certonly --webroot -w /var/www/html -d marche.reseau.fr => 名字存在，但代理把挑战送给了应用

三次拒绝各有原因，certbot 把证书机构的回答一字不差地照抄出来。第一次来自 DNS：`boutique.reseau.fr` 不存在。第二次也来自 DNS，只是方式不同：证书机构的解析器会验证 DNSSEC，panne-dnssec.fr 这个区签名有问题，解析器回答 SERVFAIL，证书机构拿不准，于是拒绝。

第三次最有启发性。名字存在，服务器也回应了，但回应的是 404 错误。回想一下上一课：在 Allada 上，Apache 用 `ProxyPass /` 把一切都转给应用。所以 certbot 放在 `/var/www/html` 里的文件根本不会被提供，证书机构的请求跑到了 uvicorn 那里，而 uvicorn 不认识它。两种解决办法：在那条通用规则之前加上 `ProxyPass /.well-known/ !`，让 Apache 自己提供这个路径；或者用 certbot 的 `--apache` 模块，让它来处理 Apache。在练习里你会这么做。

### 越来越短的证书

一张 Let's Encrypt 证书的有效期是 90 天。这不是技术限制，而是一种选择。有效期短，密钥泄露时损失就有限，更重要的是，它逼着人们实现自动化：没有人能每三个月手工续期一次而永远不忘。

整个行业都在朝同一个方向走。2025 年，聚集在 CA/Browser 论坛的证书机构和浏览器投票通过了一份时间表，缩短所有公共证书的最长有效期：

| 从 | 最长有效期 |
|---|---|
| 2026 年 3 月 15 日 | 200 天 |
| 2027 年 3 月 15 日 | 100 天 |
| 2029 年 3 月 15 日 | 47 天 |

Let's Encrypt 已经向有需要的人提供六天期的证书，并宣布到 2028 年它的普通证书将缩短到 45 天。信息很明确：证书不再是装上去的，而是自己续期的。为此，certbot 会安装一个 systemd 定时器，每天检查两次，看剩余时间是否不足三十天；`certbot renew --dry-run` 可以让你预演这个操作，确保到时候它能正常工作。

## HSTS，以及仍然可见的东西

网站切换到 HTTPS 之后，还剩一个弱点：第一次访问。当 Fifamè 输入 `marche.reseau.fr`，前面什么也不加时，她的浏览器会先尝试 HTTP，收到指向 HTTPS 的 301 重定向，然后跟过去。这第一个请求是以明文发出的，站在中间的黑客可以截获它，把 Fifamè 留在 HTTP 上，由他自己转发一切。

**HSTS** 头部（*HTTP Strict Transport Security*，HTTP 严格传输安全）关上了这扇门。一个回应 `Strict-Transport-Security: max-age=31536000` 的网站，命令浏览器在一年之内再也不要通过 HTTP 访问它。即使用户输入的是 http://，即使他点的是一个旧链接，浏览器也会在发出任何东西之前自动纠正。至于第一次访问，浏览器内置了一份已经登记的网站列表，叫做 *preload* 列表。

!! HSTS 可不容易撤销。如果你启用了它，然后证书过期了，访问者就再也进不来了：浏览器拒绝退回 HTTP，也拒绝忽略证书错误。先用一个很短的 `max-age`，几分钟就好，等自动续期经受住考验之后再延长。

一切就绪之后，窃听者还能看到什么？不多了，但也不是什么都没有。

- 两端的 **IP 地址**，这是必然的：数据包总得送到地方。
- **网站名称**，在 ClientHello 的 SNI 里以明文发送。**ECH** 扩展（*Encrypted Client Hello*）会把它也加密：Firefox 和 Chrome 已经支持，但提供它的服务器还很少。
- 之前的 **DNS 查询**，除非它也是加密的（见[加密和签名的 DNS](#/livre/dns-securite)那一课）。
- 交换的**大小**和**时间**。这看起来无关紧要，但足以猜出某人在看哪个视频，或者在网站的哪个页面上。

这比 HTTP 少多了，在 HTTP 下他什么都能看到。内容、页面的确切地址、表单、cookie：这一切现在都不在他的掌握之中了。

@tp tls

## 要点回顾

TLS 保证三件事：机密性、完整性和真实性。它结合了临时密钥交换（X25519，很快会混入 ML-KEM）来生成共享秘密，用签名来证明服务器的身份，再用快速的对称加密（AES-GCM 或 ChaCha20）处理其余的一切。TLS 1.3 在传数据之前只需要一个往返。

证书在证书机构的签名下把公钥和名字联系在一起。客户端沿着证书链一直追溯到信任库里的一个根，检查每个签名、日期，然后检查 subjectAltName 列表里的名字。Let's Encrypt 和 ACME 协议免费签发这些证书，前提是通过一道证明你控制着名字的挑战；证书的有效期越来越短，短到只有自动续期才跟得上。HSTS 阻止退回 HTTP。窃听者现在只能看到地址、网站名称和交换的数据量。

## 本课项目

@quiz
? 一个黑客复制了 marche.reseau.fr 的证书，装到他自己的服务器上。Fifamè 连接上去时会发生什么？
- 没有任何东西保护她：证书是有效的
+ 握手失败：黑客没有私钥，无法给交换签名
- 浏览器显示一个警告，但连接能用
= 证书是公开的，谁都能复制。证明身份的是 CERT verify 消息里的签名，它要用私钥来做，而私钥从不离开真正的服务器。
? 为什么 TLS 不在整个对话中都使用非对称加密？
- 因为它不如对称加密安全
+ 因为它太慢了
- 因为公钥人人都知道
= 非对称加密用在开始，商定一个秘密、证明彼此的身份。然后由快几百倍的 AES 或 ChaCha20 接手。
? curl 在你的网站上显示“unable to get local issuer certificate”，而你的浏览器什么也没说。最可能的原因是什么？
+ 服务器没有发送中间证书：它用的是 cert.pem 而不是 fullchain.pem
- 证书过期了
- 网站名称对不上
= 浏览器常常在别的网站上见过这张中间证书，记在了内存里。curl 没有。服务器发送的证书链必须始终是完整的。
? 签发证书之前，Let's Encrypt 怎样确认你控制着 marche.reseau.fr？
- 它给你发一封邮件
- 它检查你的身份证件
+ 它要求你发布一个令牌，然后自己从互联网上去读取（在网站上，或者在 DNS 里）
= 这就是 ACME 挑战。用 HTTP-01 时，令牌在 /.well-known/acme-challenge/ 地址上读取；用 DNS-01 时，在一条 TXT 记录里读取。
? 在一个 HTTPS 连接的路径上，窃听者还能看到什么？
- 什么也看不到
- 访问的页面和表单的内容
+ IP 地址、网站名称（SNI）和交换的大小
= 内容和页面的确切地址都是加密的。网站名称在 ClientHello 里仍然可读，除非使用 ECH。
? Strict-Transport-Security 头部有什么用？
- 给 cookie 加密
+ 禁止浏览器再通过明文 HTTP 访问这个网站
- 自动续期证书
= 没有 HSTS，访问一个网站的第一个请求会走 HTTP，黑客可以在重定向之前截获它。有了 HSTS，浏览器直接用 HTTPS。

@projet titre="市场切换到 HTTPS" questions=5 tp=tls
