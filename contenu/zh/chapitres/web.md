# Web 和 HTTP

résumé: 读懂一段 HTTP 对话，理解 cookie 和协议的三个版本，然后搭建一台托管多个网站、并把一个应用放在反向代理后面的服务器。

当你在浏览器里输入一个网址时，发生的事情几乎有点让人失望。DNS 给出一个 IP 地址，TCP 打开一个连接，然后浏览器写下……几行文字。服务器也用同样的方式回答，用文字，末尾附上页面。

这就是 Tim Berners-Lee 1990 年在 CERN 发明的全部东西：一种向远方机器索要文档的简单方法，以及一种语言 HTML，用来编写带有指向其他文档链接的文档。三十五年后，手机支付、视频、银行应用、企业的数据看板，几乎全都通过这同一种交换进行。它被加速、加密、压缩过，但本质上没有变。

在这一课里，你会一行一行地阅读这些交换。然后你会换到另一边：安装一台服务器，让它托管好几个网站，再把一个真正的应用藏在它后面。

## 一场文字对话

先来听一听。网站 www.reseau.fr 托管在互联网上的一家服务商那里；你的电脑在家里，在路由器后面。加上 `-v` 选项，curl 会显示它发出和收到的所有内容：

@labo maison vue=trame node=moi titre="一字一句的 HTTP"
moi: curl -v http://www.reseau.fr/ => > 开头的行发往服务器，< 开头的行从服务器返回
moi: curl -I http://www.reseau.fr/cours => 只看响应的头部：一次重定向
moi: curl -i http://www.reseau.fr/inconnu => 一个不存在的页面

第一次尝试时看看“帧”视图：curl 的请求装在一个 TCP 报文段里。你可以在字节里直接读到明文。

HTTP 请求的形式总是一样的。首先是一行，说明要做什么、对什么做、用协议的哪个版本。然后是头部，每行一个，形式为 `名称: 值`。然后是一个空行，表示头部结束。如果有数据要发送，就跟在后面。

```
GET /cours/ HTTP/1.1
Host: www.reseau.fr
User-Agent: curl/8.14.1
Accept: */*

```

响应也遵循同样的模子。一个状态行（版本、三位数的状态码、一句简短的说明），一些头部，一个空行，然后是内容，叫做**正文**（body）。

```
HTTP/1.1 200 OK
Server: Apache/2.4.65 (Debian)
Content-Length: 351
Content-Type: text/html

<html>…
```

这种纯文本格式有一个巨大的优点：人只用一个终端就能读它、写它、调试它。一个想弄明白网站为什么报错的管理员，几乎总是从一条 `curl -v` 开始，正如你刚才做的那样。

ii [为什么要空一行？] TCP 交付的是一条没有任何分隔的字节流。服务器需要一个标记来知道请求已经完整：这就是空行。对于可能包含任何内容的正文来说，这个标记就不够用了。由 `Content-Length` 头部告知它的确切大小。

## 方法：你要什么

请求的第一个词是**方法**。GET 是迄今最常见的，但还有另外几种。它们赋予请求含义：读取、创建、替换、删除。

| 方法 | 含义 | 例子 |
| GET | 把这个资源给我 | 显示一个页面、一张图片 |
| HEAD | 和 GET 一样，但只要头部 | 检查一个文件是否存在，或者它的日期 |
| POST | 这是一些数据，拿去处理 | 提交表单、付款 |
| PUT | 把这个存到这个地址，替换原来的东西 | 上传一个文件 |
| PATCH | 修改这个资源的一部分 | 只改电话号码 |
| DELETE | 删除这个资源 | 清空购物车 |
| OPTIONS | 我在这里可以做什么？ | 浏览器在某些请求之前会用它 |

这张表背后藏着两个概念。GET 和 HEAD 被称为**安全**的：它们不应该改变服务器上的任何东西。搜索引擎的机器人可以放心地沿着网站上的所有链接走，因为链接永远只产生 GET。一个只要用 GET 访问 `/supprimer?id=12` 就删除文章的网站，等哪天机器人路过，下场会很惨。这不是笑话：真的发生过。

第二个概念是，有些方法可以重复执行而不会造成损害。GET、PUT 和 DELETE 发送两次，结果一样。专业术语叫“幂等”。POST 不是：把付款表单提交两次，就是付了两次钱。所以当你刷新一个通过 POST 得到的页面时，浏览器会提醒你。

一台只托管普通文件的服务器接受的东西不多。问问它：

@labo maison vue=coupe node=moi titre="服务器接受什么"
moi: curl -i -X OPTIONS http://www.reseau.fr/ => 允许的方法列表，在 Allow 头部里
moi: curl -i -X DELETE http://www.reseau.fr/ => 拒绝：405

还好如此。一台允许任何人用 DELETE 删掉首页的 Web 服务器，问题可就大了。

## 状态码

响应第一行的数字概括了发生的事情。它不是随便选的：第一位数字表示类别。

| 类别 | 含义 | 最常见的 |
| 1xx | 信息，请继续 | 101：切换协议（WebSocket） |
| 2xx | 成功 | 200 OK、201 已创建、204 成功但没有内容返回 |
| 3xx | 重定向，去别处看 | 301 和 308 永久，302 和 307 临时，303 去看另一个页面，304 你的副本是最新的 |
| 4xx | 客户端错误 | 400 无法理解请求、401 请表明身份、403 禁止、404 找不到、405 方法被拒绝、429 请求太多 |
| 5xx | 服务器错误 | 500 程序崩溃了、502 和 504 中间环节没有得到回应、503 不可用 |

网站出问题时，这第一位数字告诉你该往哪边找。4xx：是请求有问题（地址错了、没有权限）。5xx：请求没问题，但服务器没能回答。如果连状态码都没有，问题就在更下面：DNS、路由、防火墙。这门课的前半部分就是为这种情况准备的。

回到第一个实验。`/cours` 末尾没有斜杠，它是一个文件夹：Apache 回答 301，并在 `Location` 里给出正确的地址 `/cours/`。浏览器会自己跟着重定向走；curl 只有在加上 `-L` 时才会这么做。

ee [401 还是 403？] 两者的区别很微妙，也常常被用错。401 的意思是“我不知道你是谁，请表明身份”。403 的意思是“我知道你是谁，答案是不行”。

## 头部

头部承载着既不是请求本身、也不是内容的一切。头部有几十种，但掌握十来个就足以读懂大部分交换。

| 头部 | 出现在 | 作用 |
| Host | 请求 | 想访问的网站名称（HTTP/1.1 起为必需） |
| User-Agent | 请求 | 发出请求的软件 |
| Accept | 请求 | 客户端能读懂的格式 |
| Cookie | 请求 | 客户端送回的 cookie |
| Content-Type | 两者 | 正文的性质：text/html、application/json、image/png…… |
| Content-Length | 两者 | 正文的大小，以字节计 |
| Location | 响应 | 重定向时要去的地方 |
| Set-Cookie | 响应 | 一个要保存的 cookie |
| Cache-Control | 响应 | 副本可以保存多久 |
| Server | 响应 | 服务器的软件 |

头部名称不区分大小写：`Content-Type`、`content-type` 和 `CONTENT-TYPE` 是一回事。有些服务器全部用小写，HTTP/2 甚至强制要求小写。你会在后面看到。

列表里最重要的头部大概是 `Host`。在 Web 早期，一台服务器只托管一个网站，IP 地址就足以指明它。到了 HTTP/1.1，浏览器会说明它想要哪个网站，于是一台机器可以托管几百个网站。没有 `Host`，每个小网站都需要自己的 IPv4 地址，地址早就不够用了。

自己验证一下：机器 203.0.113.6 托管着两个网站。请求同一个 IP 地址，只改变这个头部：

@labo maison vue=coupe node=moi titre="一个地址，两个网站"
moi: curl http://203.0.113.6/ => 不指定名称：主网站
moi: curl -H "Host: blog.reseau.fr" http://203.0.113.6/ => 同一个地址、同一个端口，另一个网站

## HTTP 什么也记不住

这是 HTTP 的一个先天缺陷。每个请求都被当作第一个请求来处理。服务器对上一个请求毫无记忆，哪怕它只是一秒钟前、通过同一个连接到来的。我们说这个协议是**无状态**的。

这对服务器来说很方便，它什么也不用记，可以应付几百万访问者。但一旦需要购物车、账户、持续的登录，就麻烦了。解决办法诞生于 1994 年的网景公司：**cookie**。

原理很简单。服务器在响应里加一个头部 `Set-Cookie: session=a8b0c045c037f9a5`。浏览器把这个标签存起来，之后每次向同一个网站发请求，都会主动把它送回去：`Cookie: session=a8b0c045c037f9a5`。服务器认出这个编号，就找到了它对你的了解。

要看到这一点，需要一个真正的应用。在这个小网络的服务器 Ganvié 上，运行着“le petit marché”（小市场），一个用 Python 和 FastAPI 写成的迷你网店。它只在机器本身的 127.0.0.1 地址、8000 端口上监听。在 Ganvié 上购物吧：

@labo web vue=coupe node=serveur titre="购物车和 cookie"
serveur: curl http://127.0.0.1:8000/api/produits => 商品列表，JSON 格式
serveur: curl -i -c biscuits.txt -d article=gari http://127.0.0.1:8000/panier => 一个 POST：加一份 gari（木薯粉），并保存收到的 cookie
serveur: curl http://127.0.0.1:8000/panier => 没带 cookie：一个陌生人，购物车是空的
serveur: curl -b biscuits.txt http://127.0.0.1:8000/panier => 带上 cookie：认出你了
serveur: cat biscuits.txt => curl 存下了什么
serveur: curl -i -X DELETE -b biscuits.txt http://127.0.0.1:8000/panier => 清空购物车：服务器也删掉了 cookie

这些响应里有几处值得注意。

POST 之后，应用没有返回一个页面：它回答 **303 See Other**，带着 `location: /`。这是一个好习惯。提交表单之后，重定向到一个用 GET 获取的普通页面。如果用户刷新，刷新的是这个页面，而不是表单，就不会下两次单。

cookie 里装的不是购物车，只是一个随机抽取的编号。购物车本身留在服务器上。这是通常的做法：客户端无法在内容或价格上作弊，它手里只有一把钥匙。但这把钥匙很值钱。偷到它的人，在会话持续期间可以冒充你，根本不需要知道你的密码。所以 cookie 带着一些属性：

| 属性 | 它对浏览器的要求 |
| HttpOnly | 页面里的脚本不能读取这个 cookie |
| Secure | 只通过 HTTPS 发送它 |
| SameSite=Lax | 从别的网站提交表单时不要带上它 |
| Max-Age、Expires | 它的有效期；没有这两个属性，浏览器关闭时它就消失 |
| Path、Domain | 把它送回哪些地址 |

我们的小市场漏掉了 `Secure`，这是有原因的：它还不会说 HTTPS。以明文传输时，会话编号穿过网络，谁都能读到。在下一课之前，请记住这个缺陷。

ii [那些 cookie 横幅呢？] 你所访问的网站设置的 cookie，主要是为了让你保持登录。有问题的是所谓“第三方”cookie，由出现在成千上万个网站上的广告公司设置：它们可以在网站之间跟踪一个人。个人数据保护法（欧洲的 GDPR、贝宁的《数字法典》）要求这类跟踪必须征得同意，于是就有了那些著名的横幅。浏览器这边，也越来越多地默认屏蔽第三方 cookie。

最后一个细节：应用的头部全是小写（`content-type`、`set-cookie`）。运行它的 Python 服务器 uvicorn 就是这样写的。curl 不在乎，现在你也知道为什么了。

## 同一种语言的三个版本

从 1997 年起，HTTP 的含义几乎没变：方法、状态码、头部。变的是承载这一切的方式。网站变得越来越重：一个新闻页面轻轻松松就有一百个文件（图片、样式、脚本、字体）。每个版本都在设法更快地把它们送到。

| 版本 | 年份 | 带来了什么 |
| HTTP/0.9 | 1991 | 一行请求，回复一个页面，别的什么都没有 |
| HTTP/1.0 | 1996 | 头部、状态码、图片 |
| HTTP/1.1 | 1997 | 连接复用、Host 头部 |
| HTTP/2 | 2015 | 二进制格式，几十个文件在一个连接里并行传输 |
| HTTP/3 | 2022 | 同样的东西，跑在 QUIC 上，也就是跑在 UDP 上 |

**HTTP/1.1** 在两个请求之间保持 TCP 连接打开，这样每张图片就不用重新握手。但在一个连接上，响应只能一个接一个、按顺序通过。一张大图会把后面的小文件堵住。为了绕过这个问题，浏览器对每个网站最多并行打开六个连接。这样能用，但只是权宜之计。

**HTTP/2** 把每次交换切成编了号的二进制小帧，称为流。多个文件的帧在一个连接里交织在一起，谁也不用排队等了。头部在一个请求和下一个请求之间重复得很厉害，所以会被压缩。含义没有变：curl 会帮你把一切重新写成文字，头部名称是小写的，这是这个版本的要求。还剩一个缺陷，是从 TCP 继承来的。只要丢了一个报文段，TCP 就会扣住它后面的所有东西，直到重传完成，于是所有的流都得等。

所以 **HTTP/3** 离开了 TCP，改用你在讲 UDP 时见过的 QUIC。QUIC 自己处理丢包，一个流一个流地处理：一张损坏的图片不会再拖累其他图片。握手和加密同时进行，只要一个往返。而且 QUIC 连接能挺过网络切换：你走出家门时手机从 Wi-Fi 切换到 4G，视频照样播放。

浏览器怎么知道一个网站支持 HTTP/3？有三个线索。在加密协商中，客户端和服务器商定一个版本（这个机制叫 ALPN）。在响应中，`alt-svc` 头部宣布：“我也会说 h3，在 UDP 443 端口”。最近，DNS 还能在第一次连接之前就用一条 HTTPS 类型的记录告诉浏览器。

@labo maison vue=trame node=moi titre="HTTP 的三个版本"
moi: curl -sI https://www.reseau.fr/ => HTTP/2，以及 alt-svc 宣告
moi: curl --http3 -sI https://www.reseau.fr/ => 同样的内容，走 UDP
moi: dig +short www.reseau.fr HTTPS => DNS 早就说过了
moi: curl -s -o /dev/null -w "%{http_version} %{time_connect} %{time_appconnect} %{time_total}\n" --http1.1 https://www.reseau.fr/ => 先 TCP 再 TLS：两个步骤
moi: curl -s -o /dev/null -w "%{http_version} %{time_connect} %{time_appconnect} %{time_total}\n" --http3 https://www.reseau.fr/ => QUIC：连接和加密一步完成

比较最后两行。用 HTTP/1.1，加密（`time_appconnect`）比 TCP 连接（`time_connect`）晚一个往返。用 HTTP/3，两个时间完全相同，页面也明显到得更早。在移动网络上，每个往返要花一百毫秒甚至更多，这就是页面立刻显示和让人干等之间的差别。

cc 实际上，HTTP/2 和 HTTP/3 只在加密时存在：浏览器拒绝用明文说这两种版本。所以 reseau.fr 的服务器在 80 端口上用 HTTP/1.1 回答，只有在 HTTPS 下才用 HTTP/2 或 HTTP/3。机器们对此适应得很好，而且加密反正已经成了常态。

## 搭建一台 Web 服务器

换到另一边。几种大型 Web 服务器瓜分了互联网的大部分。**nginx** 快速又节省资源，如今最为普及。**Apache** 是老前辈（1995 年），依然随处可见，配置非常丰富，有成千上万个模块。**Caddy** 比较新，能自己搞定 HTTPS 证书。reseau.fr 的服务器其实两者都在跑：Apache 负责 80 端口，Caddy 负责 HTTPS。在这里你会用 Apache：它的文件易读，它的逻辑在别处也通用。

接下来的小网络有两台机器：客户端 Sèna，以及一台全新的 Debian 服务器 Ganvié。

@labo web vue=coupe node=serveur titre="你的 Web 服务器"
client: curl http://192.168.0.80/ => 80 端口上没人监听：被拒绝
serveur: apt install apache2 => 安装后服务立即启动
client: curl -i http://192.168.0.80/ => 默认页面
serveur: ls /etc/apache2 => 配置文件
serveur: ls -l /etc/apache2/sites-enabled => 指向 sites-available 的链接
serveur: cat /etc/apache2/sites-available/000-default.conf => 默认网站
serveur: tail -n 2 /var/log/apache2/access.log => Sèna 的访问被记录下来了

在 Debian 上，Apache 的配置分布在几个文件和文件夹里，值得一次性记住：

| 文件或文件夹 | 内容 |
| apache2.conf | 总体设置，以及读取其他文件的顺序 |
| ports.conf | Apache 监听的端口（Listen 80） |
| mods-available、mods-enabled | 现有的模块，以及已启用的模块 |
| sites-available、sites-enabled | 已描述的网站，以及正在服务的网站 |
| conf-available、conf-enabled | 公共设置，原理相同 |

available / enabled 这一对是 Debian 的发明。你在 `available` 文件夹里写一个文件，然后在 `enabled` 里创建一个指向它的链接来启用它。Apache 只读第二个文件夹。要关掉一个网站，就删掉链接，文件原封不动留着以后用。有命令代劳：网站用 `a2ensite` 和 `a2dissite`，模块用 `a2enmod` 和 `a2dismod`。

这些命令都不会立即生效。Apache 在启动时读取配置，之后只在被要求时才重新读取。先用 `apache2ctl -t` 检查，再用 `systemctl reload apache2` 重新加载。重新加载不会打断任何人：正在进行的访问会用旧配置完成。

页面的默认文件夹是 `/var/www/html`。请求 `http://192.168.0.80/cours/plan.html`，就是请求文件 `/var/www/html/cours/plan.html`。如果请求的是一个文件夹，Apache 会去找 `DirectoryIndex` 指定的首页，通常是 `index.html`。找不到的话，它会显示文件列表（如果 `Indexes` 选项允许），或者回答 403。

!! Apache 以 `www-data` 用户的身份运行，这个用户在机器上几乎没有任何权限。这是有意为之：万一哪天黑客控制了 Web 服务器，他也不会成为整个系统的主人。出于同样的原因，`www-data` 读不了的文件，即使确实存在，也会得到 403。

## 一个地址上的多个网站

回到 `Host` 头部。在服务器这边，每个网站用一个 `<VirtualHost>` 块来描述，即“虚拟主机”：

```
<VirtualHost *:80>
    ServerName toto.com
    DocumentRoot /var/www/toto
</VirtualHost>
```

`*:80`：这个网站在机器的所有地址的 80 端口上回应。`ServerName` 给出它的名字，`ServerAlias` 给出其他可能的名字（比如 www.toto.com）。`DocumentRoot` 说明它的页面在哪里。

每来一个请求，Apache 就把 `Host` 头部和它所有网站的名字作比较，选出匹配的那个。如果一个都不匹配，或者是用 IP 地址访问的，它就选列表里的第一个，按文件名的字母顺序排列。所以默认网站叫 `000-default.conf`：凭着三个零，它排在所有网站前面。`apache2ctl -S` 会显示 Apache 认识的网站，以及它考虑它们的顺序。

练习一下，在 Ganvié 上托管两个网站：

@tp apache

注意客户端上修改 `/etc/hosts` 文件的那一步。这两个名字没有 DNS，这是在网站发布之前测试它的最快办法。开发者每天都在用。

## 反向代理

你刚才提供的页面是放在磁盘上的文件。但如今大多数网站都是程序：它们在每次访问时，根据数据库和你的身份临时生成页面。这些程序用 Python、JavaScript（Node）、PHP、Java、Go……写成，每一个都自带一个小小的 HTTP 服务器，就像小市场的 uvicorn。

人们几乎从不把它们直接暴露在互联网上。而是让它们在本地监听，在它们前面放一台可靠的 Web 服务器，由它接待访问者、转交请求。这就是**反向代理**，英文叫 *reverse proxy*。之所以说“反向”，是因为传统代理代表客户端行事，而这一个代表的是服务器。

这种架构有很多好处。前面的服务器把 HTTPS、压缩、静态文件和日志一次性处理好，所有应用一起受益。它可以把访问者分配给应用的多个副本。它挡住缓慢或恶意的连接，应用永远不直接接触互联网。像 Cloudflare 这样保护着几百万个网站的服务，说到底就是分布在全球的巨型反向代理。

用 Apache 需要两个模块：会转发的 `proxy`，以及会用 HTTP 转发的 `proxy_http`。然后在网站描述里写两行：

```
<VirtualHost *:80>
    ServerName marche.example
    ProxyPass / http://127.0.0.1:8000/
    ProxyPassReverse / http://127.0.0.1:8000/
</VirtualHost>
```

`ProxyPass` 的意思是：凡是以 `/` 开头的，都不在磁盘上找，而是去问应用。`ProxyPassReverse` 负责回程。如果应用回答一个指向 `http://127.0.0.1:8000/某处` 的重定向，Apache 会用网站的公开名称改写这个地址，否则访问者会收到一个他无法访问的地址。

@labo web vue=coupe node=serveur titre="Apache 站在小市场前面"
serveur: ss -tlnp => uvicorn 在 127.0.0.1 的 8000 端口上监听
client: curl http://192.168.0.80:8000/ => 从网络上无法访问
serveur: apt install apache2 => 未来的代理
serveur: a2enmod proxy proxy_http => 代理的两个模块
serveur: printf '<VirtualHost *:80>\n    ServerName marche.example\n    ProxyPass / http://127.0.0.1:8000/\n    ProxyPassReverse / http://127.0.0.1:8000/\n</VirtualHost>\n' > /etc/apache2/sites-available/marche.conf => 网站描述
serveur: a2ensite marche => 启用网站
serveur: systemctl reload apache2 => 重新读取配置
client: echo "192.168.0.80 marche.example" >> /etc/hosts => 不用 DNS 的名字
client: curl -i http://marche.example/ => 网店，经过 Apache
serveur: journalctl -u marche => 应用只看到 127.0.0.1
serveur: systemctl stop marche => 应用停止了……
client: curl -i http://marche.example/ => ……Apache 回答 503
serveur: tail -n 2 /var/log/apache2/error.log => 并记下了原因

有三个细节值得停下来看看。

在 Sèna 收到的响应里，`Server` 头部写的是 `uvicorn`，不是 Apache。可请求确实是到达了 80 端口上的 Apache。Apache 转发响应时，会保留应用的 `Server` 和 `Date` 头部。交换中没有任何东西能真正告诉你，在你和生成页面的程序之间有多少个中间环节。

在应用的日志里，所有访问都来自 127.0.0.1。这很正常：在它看来，提出请求的是 Apache。如果它需要真实访问者的地址，用于日志或请求限制，就必须读取 Apache 转发时加上的 `X-Forwarded-For` 头部。而且只有当这个头部来自它自己的代理时才能相信它，否则谁都可以给自己编一个地址。

应用停止时，访问者收到 **503 Service Unavailable**。Apache 本身好好的。这是故障排查的经典情形：代理返回的 502 或 503，几乎总是意味着问题在它后面，在应用里。所以要读的是应用自己的日志，或者 Apache 的日志，它会说明是谁没有回应。

ii [用 nginx] 同样的架构在 nginx 里只要几行，写在一个 `server` 块中：`server_name marche.example;`，然后是 `location / { proxy_pass http://127.0.0.1:8000; }`。用词变了，思路不变。

轮到你从安装一直搭到购物车了：

@tp marche

## 那加密呢？

这一课里你看到的一切都是明文传输的：页面、表单，还有小市场的会话编号。路上的任何设备都能读到它们，甚至篡改它们，而没有人会察觉。如今的 Web 已经不是这样工作了。几乎每个页面都通过 HTTPS 到达，也就是把 HTTP 放进一条加密隧道 TLS 里。

这就是[下一课](#/livre/tls)的主题：这条隧道是怎样建起来的，什么是证书，以及怎样免费获得一张证书，把 Apache 和你的小市场保护起来。

## 要点回顾

HTTP 是一场文字对话：一个请求（方法、路径、头部，可能还有正文），然后一个响应（状态码、头部、正文）。状态码的第一位数字告诉你该往哪一边找故障。`Host` 头部让一个 IP 地址能托管几百个网站。这个协议什么也记不住，cookie 弥补了这一点：它交给客户端一个服务器认得出的编号。这个编号和密码一样重要。

HTTP/2 让几十个文件走同一个连接，HTTP/3 离开 TCP 改用 QUIC，让一次丢包不再拖住任何文件。在服务器这边，每个网站一个虚拟主机；在应用前面，一个反向代理保护它们，替它们和外界打交道。

## 本课项目

@quiz
? 当多个网站共用同一个 IP 地址时，Apache 怎么知道该显示哪个网站？
- 根据客户端的源端口
+ 根据客户端发送的 Host 头部
- 根据客户端的 MAC 地址
= 这是 HTTP/1.1 最有用的贡献。没有它，每个网站都需要自己的 IPv4 地址。
? 一个网站回答你 404。你能得出什么结论？
- 网络断了
+ 网络和服务器都正常，但这个地址上什么也没有
- 服务器宕机了
= 要回答 404，DNS、路由、TCP 和服务器都必须正常工作。只是请求的路径不对。
? 用 POST 提交表单之后，为什么要用 303 重定向来回答，而不是直接返回一个页面？
- 为了更快
+ 为了让刷新页面时不会再提交一次表单
- 因为 POST 不能接收页面
= 浏览器用 GET 跟随重定向。如果用户刷新，重做的是这个 GET，订单就不会下两次。
? 网店的会话 cookie 里通常装着什么？
- 购物车的内容和价格
- 用户的密码
+ 一个随机抽取的编号，让服务器能找到对应的会话
= 购物车留在服务器上。但偷到这个编号的人就能冒充你：所以要有 HttpOnly、Secure 和 HTTPS。
? 和 HTTP/2 相比，HTTP/3 带来了什么？
- 它终于给交换加密了
+ 它跑在 QUIC 上，丢一个数据包不再会同时拖住所有文件
- 它允许一个 IP 地址上有多个网站
= HTTP/2 实际上已经加密了。HTTP/3 的进步来自传输层：QUIC 按流处理丢包，而且连接得更快。
? 在反向代理后面，一个应用给访问者回答 503。首先该往哪里找？
- DNS
- 浏览器的配置
+ 应用那边：它启动了吗？它在正确的地方监听吗？
= 代理是正常的，因为它回答了。没有回应的，是它要联系的那一方。它的错误日志写得一清二楚。

@projet titre="一台服务器，多个网站，一个应用" questions=5 tp=apache,marche
