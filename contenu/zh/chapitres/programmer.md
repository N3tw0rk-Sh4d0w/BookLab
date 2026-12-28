# 网络编程

résumé: 到目前为止，你用的都是别人写的程序：curl、dig、ssh、nc。这一次，你要用 Python 写自己的程序。一个十五行的回显服务器和它的客户端，一个逐字节拼出来、通过 UDP 发送的 DNS 查询，一个手工解码的 IP 头部，最后是一个几个人可以同时说话的小聊天室。每一行代码都对应网络上某件确切的事，而你会亲眼看到它经过。

每个星期三下午，Porto-Novo 一所中学的一间教室就变成了编程社的工作坊。由 Akossiwa 主持。她把三台机器接到一台小交换机上，这台交换机以隔壁的市场命名，叫 Ouando：她自己的电脑，Sèdjro 的电脑，还有 Mariam 的笔记本，它走的是 Wi-Fi。

上星期，Sèdjro 提了个让人头疼的问题：“我们用过 tcpdump、ss、nc。可我打开 WhatsApp 的时候，背后并没有 nc 啊。一个真正的程序是怎么跟网络说话的？”

Akossiwa 答应用代码来回答。她准备了一个 `reseau` 文件夹（法语“网络”），里面有六个小脚本。没有一个超过六十行，合在一起，就把一个程序能向网络提出的要求过了一遍。

!! [开始之前] 你得记得端口以及 UDP 和 TCP 的区别（[端口、UDP 与 TCP](#/livre/couche4)），DNS 查询的格式（[DNS](#/livre/dns)），还有在[客户端、服务器与套接字](#/livre/application)里见过的 `socket()`、`bind()`、`listen()`…… 这些调用的表格。会编程有帮助，但不是必需的：每个脚本都有注释，模拟器也会解释它显示的每一行。

## 程序真正要求的是什么

程序几乎从不自己制造数据包。它不写以太网头部，不计算 TCP 序列号，也不选择路由。这些都是**内核**的工作，内核是操作系统的核心。程序只是通过系统调用向它提出请求：

- “给我一个网络套接字，用 TCP”：`socket()`。
- “呼叫 192.168.0.10，端口 5000”：`connect()`。内核发出 SYN，等待 SYN-ACK，再回 ACK。程序呢，只管等这个调用返回。
- “发送这 15 个字节”：`send()`。内核把它们放进缓冲区，切成报文段，编上号，丢了就重发。
- “把收到的东西给我”：`recv()`。内核交出它收到并排好顺序的数据，不带头部。

这种分工非常舒服。程序用字节和地址说话；内核负责第 2 到第 4 层。这也是为什么 C、Python、Go、Rust 和 JavaScript 里都有同样的调用：它们都是对同一个系统接口的包装。

Python 是编程社的语言，这不是偶然。它的 `socket` 模块几乎逐字对应系统调用，什么也不隐藏。在 Python 里弄懂了，到哪里你都认得出来。

@labo prog vue=reseau node=akossiwa titre="编程社的文件夹"
akossiwa: cd reseau => Akossiwa 准备的文件夹
akossiwa: ls => 六个脚本和一份说明
akossiwa: cat LISEZMOI => 每个脚本做什么（LISEZMOI 是法语的 README）
akossiwa: python3 --version => 安装的 Python 版本

## 十五行的服务器

先从最简单的开始：一个服务器，客户端发给它什么，它就原样发回什么。这叫**回显服务器**。它本身没什么用，但世界上所有的服务器，从网站到游戏服务器，骨架都一样。

@labo prog vue=reseau node=akossiwa titre="回显服务器"
akossiwa: cd reseau => 编程社的文件夹
akossiwa: cat echo_serveur.py => 服务器的代码
akossiwa: python3 echo_serveur.py & => 放到后台运行，好继续使用终端
akossiwa: ss -tlnp => 内核确认：python3 正在 5000 端口监听

从上往下读代码，边读边想内核在每一行做了什么。

`socket.socket(socket.AF_INET, socket.SOCK_STREAM)` 请求一个套接字。`AF_INET` 表示 IPv4（IPv6 用 `AF_INET6`），`SOCK_STREAM` 表示 TCP（后面会见到 `SOCK_DGRAM`，即 UDP）。此时网络上什么也没发出去。内核只是建了一个空结构，Python 记下它的编号：就是你在 `ss` 输出里看到的 `fd=3`，即*文件描述符*（file descriptor）。在 Linux 下，网络套接字和别的文件没什么两样，编号排在标准输入、标准输出和标准错误（0、1、2）之后。

`bind(("", 5000))` 把套接字绑定到 5000 端口。空字符串表示“本机的所有地址”，`ss` 把它显示为 `0.0.0.0`。如果 Akossiwa 写的是 `"127.0.0.1"`，就只有她自己机器上的程序能连上来。这本身就是一项安全设置：很多暴露在互联网上的数据库，就是因为有人在 `127.0.0.1` 就够用的地方留了个 `0.0.0.0`。

`listen()` 让套接字进入 LISTEN 状态。从此，只要有 SYN 到达 5000 端口，内核就会自己回一个 SYN-ACK，完成握手，哪怕程序正在忙别的。这样建立的连接在一个队列里等着。`ss` 的 Send-Q 列给出队列的大小，这里是 128，也就是不指定时 Python 选的值。

`accept()` 从队列里取出第一个连接。如果没有，程序就睡着，直到有一个到来。它此刻正是在这里等待，不占用处理器。

记住一件一开始让所有人意外的事：`accept()` **返回一个新的套接字**。监听套接字继续监听，等着下一个客户端；用来和这个客户端说话的，是新的那个 `conn`。一个有十个客户端的服务器开着十一个套接字：一个处于 LISTEN，十个处于 ESTAB。

## 客户端，以及线缆里传的东西

客户端这边，礼节少一些。没有 `bind()`：内核会从临时端口里随机挑一个源端口。也没有 `listen()`。连上，说话，挂断。

@labo prog vue=reseau node=sedjro titre="Sèdjro 呼叫服务器"
akossiwa: cd reseau => 编程社的文件夹
akossiwa: python3 echo_serveur.py & => 服务器在等待
sedjro: cat reseau/echo_client.py => 客户端的代码
sedjro: echo "Bonjour du club" | python3 reseau/echo_client.py 192.168.0.10 => 借助管道，消息事先就输入好了
sedjro: ss -tn => 连接已经关闭：什么也看不到

客户端用的是 `socket.create_connection()`，一个先做 `socket()` 再做 `connect()` 的快捷方式，而且如果一个名字对应多个地址（比如先 IPv6 后 IPv4），它会挨个尝试。`timeout=5` 限制了等待时间：没有它，一个服务器不再回应的客户端可能会等上很久。

打开“逐步”标签页。你会依次看到：

1. TCP 握手（SYN、SYN-ACK、ACK），由 `create_connection()` 触发；
2. 一个 15 字节的报文段，也就是那条消息（“Bonjour du club”，法语“编程社向你问好”），由 `sendall()` 触发，以及原样返回的同一个报文段；
3. 双方的 FIN，在 `with` 块结束、关闭套接字时发出。

与此同时，在 Akossiwa 的终端里，服务器写了三行：客户端的地址和端口，收到的字节，还有 “le client a raccroché”（客户端挂断了）。最后这一行来自代码里一个必须知道的细节：当对方关闭后，`recv()` 返回一个**空**字符串。这是得知对话结束的唯一办法。忘了做这个判断的服务器，会在空读取上无限循环。

### 是字节，不是文本

看服务器的那一行：`reçu 15 octets : b'Bonjour du club'`（“收到 15 个字节”）。引号前那个小小的 `b` 说明这些不是字符，而是**字节**（Python 的 `bytes` 类型）。网络只运送字节。文本，连同它的重音符号、表情符号和各种文字，在发出之前必须**编码**，到达后再**解码**。双方当然得用同一种编码，而在 2026 年，几乎总是 UTF-8。

@labo prog vue=reseau node=sedjro titre="文本与字节"
sedjro: python3 -c 'print("é".encode("utf-8"), len("é"), len("é".encode()))' => 一个字符，两个字节
akossiwa: cd reseau => 编程社的文件夹
akossiwa: python3 echo_serveur.py & => 服务器在等待
sedjro: python3 -c 'import socket; socket.create_connection(("192.168.0.10", 5000)).sendall("salut")' => 经典错误：发送文本而不是字节

“é” 在 UTF-8 里占两个字节（`c3 a9`）。汉字通常占三个。切分消息时要记住这一点：1024 字节的界限可能正好落在一个字符中间，对不完整的片段解码就会失败。后面的聊天室会先把片段拼回去再解码，以此防范。

第二条命令失败了：`TypeError: a bytes-like object is required, not 'str'`。Python 拒绝替你猜编码。注意，连接本身是建立成功的：错误发生在之后，发送的那一刻。这是初学者最常犯的错误，改起来只要一个词：`"salut".encode()`。

## 读懂网络错误

网络程序经常出错，而且不是因为写得不好：服务器关了，网线拔了，端口被占了。Python 用一个**异常**来报告，显示成一段 *traceback*（回溯）。第一次见会觉得吓人，可只要知道看哪里，十秒钟就能读懂。

@labo prog vue=reseau node=sedjro titre="三种失败方式"
sedjro: echo test | python3 reseau/echo_client.py 192.168.0.12 => Mariam 的笔记本上没有运行服务器
sedjro: python3 -c 'import socket; socket.create_connection(("192.168.0.99", 5000), timeout=3)' => 一个没有任何机器的地址
akossiwa: python3 -c 'import socket; s = socket.socket(); s.bind(("", 80))' => 一个保留端口，而自己并不是管理员

traceback 要**从下往上**读。最后一行给出错误类型和消息；几乎总是只有它要紧。上面的各行讲的是路径：哪个文件，哪一行，哪个函数调用了哪个函数。提到 `/usr/lib/python3.13/socket.py` 的那些行来自 Python 自己的库。错误不在那里；只是从那里被传了上来。找出最后一行指向**你自己**文件的：那就是出错的那一行。

这三个错误，每一个都说明了网络上的某件确切的事。

- **ConnectionRefusedError，errno 111。** Mariam 的笔记本开着，也连得上，但 5000 端口上没有任何程序在监听。它的内核用一个 **RST** 回应了 SYN，你能在“逐步”里看到。对排障来说这是好消息：机器有回应，路径是通的，只是缺了服务。
- **TimeoutError。** 没有任何回应。Sèdjro 的机器通过 ARP 一遍又一遍地询问 192.168.0.99 的 MAC 地址，没有回答。三秒之后，也就是 `timeout=3` 设定的期限，Python 放弃了。一个悄悄丢弃数据包的防火墙会造成一模一样的症状，从客户端这边无法区分。
- **PermissionError，errno 13。** 在 Linux 下，1024 以下的端口保留给管理员。所以想用 80 端口的 Web 服务器要么以 root 身份启动，要么获得一项特殊权限（`CAP_NET_BIND_SERVICE`），要么躲在另一个程序后面。这和网络无关：是本机内核拒绝了。

那个编号 `errno` 来自内核。在 C、Go 或 Rust 里都一样，当消息被翻译成别的语言时，上网搜的就是它。下面是你最常碰到的几个。

| Python 错误 | errno | 网络上发生了什么 |
|---|---|---|
| ConnectionRefusedError | 111 | SYN 收到了 RST：机器有回应，端口是关闭的 |
| TimeoutError | 110 | 期限内什么都没回来：机器不在，或者防火墙在丢包 |
| OSError “No route to host” | 113 | 本地网络上 ARP 没有回应，或者路由器发回 ICMP “主机不可达” |
| OSError “Network is unreachable” | 101 | 路由表里根本没有路由 |
| ConnectionResetError | 104 | 对方粗暴地切断了已建立的连接（RST） |
| BrokenPipeError | 32 | 往对方已经关闭的连接里写数据 |
| OSError “Address already in use” | 98 | 已有另一个程序在这个端口监听，或者之前的套接字处于 TIME_WAIT |
| socket.gaierror | -2、-3 | 名字无法解析：这是 DNS 问题，不是 TCP 问题 |

`Address already in use` 这一行值得停下来说说，因为你一定会遇到。把回显服务器启动两次，第二个副本就会抱怨。这很正常：一个端口只能有一个程序监听。但停掉服务器后立刻重启，也会出现这个错误：它刚关闭的连接还会在 TIME_WAIT 状态停留一会儿，内核谨慎地拒绝再次分配这个端口。`SO_REUSEADDR` 选项（你会在聊天服务器里看到）对处于 TIME_WAIT 的连接取消这项预防措施，也仅对它们取消。几乎所有服务器都会开启它。

@labo prog vue=reseau node=akossiwa titre="端口已被占用"
akossiwa: cd reseau => 编程社的文件夹
akossiwa: python3 echo_serveur.py & => 服务器的第一个副本
akossiwa: python3 echo_serveur.py => 第二个副本，同一个端口

## TCP 是流，不是一条条消息

这是网络编程里最阴险的陷阱，因为测试时看不出来，到了生产环境才发作。TCP 运送的是**字节流**，不是消息。如果客户端做了两次 `send()`，每次 10 字节，服务器可能只做一次 `recv()` 就收到 20 字节，也可能分三次 `recv()`，收到 7、7、6 字节。TCP 保证顺序和完整，不保证边界。

在编程社的小网络上，一切都整块到达，问题显不出来。在繁忙的移动链路上，有丢包有重传，它就会显出来。所以程序必须始终知道一条消息在哪里结束。有两种经典的做法。

第一种是**分隔符**。每条消息都以一个约定的字符结尾，通常是换行符。接收方把字节攒起来，每遇到一个 `\n` 就切一刀。HTTP/1.1 的头部是这样做的，SMTP 也是，编程社的聊天室也是：

```
lignes = (restes[s] + donnees.decode("utf-8")).split("\n")
restes[s] = lignes.pop()      # 最后一段可能还没结束
```

第二种是**长度前缀**。每条消息都以它的长度开头，占固定的字节数，接收方先读长度，再读恰好那么多字节。几乎所有二进制协议都这样选：TLS、HTTP/2、Kafka 或 gRPC 的消息。

```
import struct

def envoyer(s, message):
    s.sendall(struct.pack("!I", len(message)) + message)    # 4 字节的长度，然后是消息

def recevoir_tout(s, n):
    morceaux = b""
    while len(morceaux) < n:
        bout = s.recv(n - len(morceaux))
        if not bout:
            raise ConnectionError("消息传到一半连接就关闭了")
        morceaux += bout
    return morceaux

def recevoir(s):
    (taille,) = struct.unpack("!I", recevoir_tout(s, 4))
    return recevoir_tout(s, taille)
```

（`envoyer` 意为“发送”，`recevoir` 意为“接收”，`morceaux` 意为“片段”，`taille` 意为“大小”。）注意 `recevoir_tout` 里的循环。一次 `recv(n)` 可能返回少于 `n` 个字节，哪怕是在一条消息中间。发送时用 `sendall()` 而不用 `send()`，也是同样的道理：`send()` 可能只发出一部分，并返回实际接收的字节数，剩下的得你自己再发。`sendall()` 替你做了这个循环。

UDP 没有这个问题，但有别的问题。每次 `sendto()` 产生一个数据报，每次 `recvfrom()` 恰好返回一个完整的数据报。可是数据报可能丢失、重复或乱序到达，而没有人会通知你。

## 手工打造的 DNS 查询

换个尺度。到目前为止，消息都是文本，其余的全由内核包办。有了 UDP，没有什么能阻止你自己一个字节一个字节地搭起一整个协议。Mariam 的脚本做的正是这件事：一个 DNS 查询，不用 DNS 库，不用 `dig`，只用 `socket` 和 `struct`。

@labo prog vue=reseau node=mariam titre="不用 dig 的 DNS"
mariam: cd reseau => Mariam 这边的文件夹
mariam: cat dns_a_la_main.py => 脚本
mariam: python3 dns_a_la_main.py www.reseau.fr => 一个问题，一个回答
mariam: python3 dns_a_la_main.py inexistant.reseau.fr => 一个不存在的名字

`struct` 模块是按某种格式把数字变成字节、或者反过来的工具。这里的格式以 `!` 开头，意思是“网络字节序”：高位字节在前（*大端序*，big-endian）。所有互联网协议都用它。而你的处理器很可能是反过来存放数字的。没有 `!`，数字 1 会以 `01 00` 而不是 `00 01` 的形式发出去，服务器读到的就是 256。其余字母说明每个字段的大小：`B` 是一个字节，`H` 是两个，`I` 是四个，`4s` 是四个原始字节。

DNS 头部由六个 16 位数字组成：`"!HHHHHH"`。第一个是随机抽取的**标识符**。解析器会把它抄进回复里，脚本则核对自己拿回来的是不是自己那个。这不是小事：可预测的标识符会让第三方有机会发送一个会被接受的伪造回复。所以真正的解析器还会随机选择源端口，这里由内核替你做了。

名字在传输时不带点号。每一段前面加上它的长度：`www.reseau.fr` 变成 `03 77 77 77 06 72 65 73 65 61 75 02 66 72 00`，即 3 “www”、6 “reseau”、2 “fr”，再加一个结尾的零。看看脚本显示的查询，你能在字节里认出它来。

在回复里，名字没有重复出现：取而代之的是两个以 `c0` 开头的字节。这是一个**指针**，DNS 的一种小压缩手法，意思是“与第 12 个字节处的名字相同”，也就是问题里的那个名字。脚本用 `reponse[i] & 0xC0 == 0xC0` 识别它，并跳过这两个字节。

对于那个不存在的名字，回复确实来了，但返回码是 3，回答数为零。这就是 **NXDOMAIN**，“这个名字不存在”。和 `dig` 在 `status` 字段里显示的是同一个代码，只不过这次是你自己从头部第二个字段的最后四位里读出来的。

!! [现实中] 自己写 DNS 客户端是很好的练习，用在生产环境却是个坏主意。正经的库（比如 dnspython）会处理截断和回退到 TCP、EDNS、DNSSEC、链式指针以及上百种刁钻情况。编程社的脚本信任解析器，读取回复时不加防范：恶意服务器可能诱使它读到数组之外。读之前先检查每个长度，是接收网络数据的程序的第一反应。

### 解码 IP 头部

最后一个脚本走的是反方向：它从已经捕获的字节出发，就是 `tcpdump -x` 显示的那种，把它们切成字段。Akossiwa 抄下了 Sèdjro 向她的机器发出的一个 ping 的前二十个字节。

@labo prog vue=reseau node=akossiwa titre="逐个字段看 IP 头部"
akossiwa: cd reseau => 编程社的文件夹
akossiwa: cat entete_ip.py => 脚本
akossiwa: python3 entete_ip.py => 这二十个字节，按内核的读法来读

格式 `"!BBHHHBBH4s4s"` 完全按照你在[第 3 层](#/livre/couche3)见过的 IPv4 头部结构：一个字节混合了版本和头部长度，一个字节的服务类型，两个字节的总长度，以此类推，直到两个四字节的地址。字段不足一个字节时，就用位运算取出来：`v_ihl >> 4` 保留左边四位（版本，4），`v_ihl & 0x0F` 保留右边四位（长度，5 个 4 字节的字，即 20）。

脚本最后检查**校验和**。把整个头部按 16 位一组相加，把进位折回来，完好的头部结果是 `0xFFFF`。把捕获内容改动一个数字，和就不对了：路由器在转发每个数据包之前都会重算这个值，降低 TTL 之后还会再算一次。

## 同时服务多个客户端

回显服务器有个恼人的毛病：它**一个一个地**服务客户端。它和 Sèdjro 交谈时，Mariam 的连接已被内核接受，却只能在队列里干等，没人理会。对于几毫秒的回显，这无所谓。对于一个每人都要连上一小时的聊天室，就没法用了。

同时服务多个客户端主要有三种方式。

| 方法 | 原理 | 适合 |
|---|---|---|
| 每个客户端一个线程（*thread*） | 每个连接有自己的执行线程，可以等待而不阻塞别人 | 客户端少，代码易读 |
| `select()` | 一个程序问内核：“这些套接字里哪些有东西可读？”，只处理那些 | 客户端多，计算少 |
| `asyncio` | 原理与 `select()` 相同，但包装得让你可以像写顺序代码一样写（`async`、`await`） | Python 里的现代选择，服务器和客户端都适用 |

编程社的聊天室用了前两种。服务器全靠 `select()`。客户端需要同时做两件事，读键盘和收听聊天室：一个线程管网络，主程序管键盘。

@labo prog vue=reseau node=akossiwa titre="编程社的聊天室"
akossiwa: cd reseau => 编程社的文件夹
akossiwa: cat chat_serveur.py => 服务器，用了 select()
akossiwa: python3 chat_serveur.py & => 聊天室在 6000 端口开张
mariam: sleep 60 | python3 reseau/chat_client.py 192.168.0.10 Mariam & => Mariam 进来，保持连接一分钟
sedjro: echo "Bonjour tout le monde" | python3 reseau/chat_client.py 192.168.0.10 Sedjro => Sèdjro 进来，向大家问好，然后离开
akossiwa: ss -tnp => 谁还连着，连的是哪个程序

在 Akossiwa 的终端里，服务器讲述了经过：两个连接，两个名字，一次离开。在 Mariam 的终端里，Sèdjro 的消息到了，前面是方括号括起来的名字。最后的 `ss -tnp` 只显示一个已建立的连接，Mariam 的，由与监听套接字相同的 python3 进程持有，但文件编号不同（`fd=4`）。这就是 `accept()` 返回的套接字。

服务器的核心只有一行：

```
lisibles, _, _ = select.select([serveur, *noms], [], [])
```

程序把它所有的套接字列表交给内核，监听套接字加上每个参与者的套接字（`lisibles` 意为“可读的”，`noms` 意为“名字”），然后睡去。只要至少有一个套接字有东西可读，内核就会唤醒它：监听套接字上来了新客户端，另一个套接字上来了消息，或者有连接关闭。没有线程，没有锁，只有一个除了等待和回应什么都不做的程序。大型服务器（nginx、Node.js、Redis）都建立在这个模型上，用的是 `select()` 更快的变体：Linux 上的 `epoll`，BSD 和 macOS 上的 `kqueue`。

聊天室也有它的局限，找出它们是个好练习。它相信每个客户端报上的名字，所以谁都可以冒用 Akossiwa 的名字进来。什么都没有加密：在 Mariam 的 Wi-Fi 上跑一下 `tcpdump`，所有消息一览无余。还有，如果一个慢吞吞的客户端不再读取，`sendall()` 最终会因为它而卡住整个聊天室。一个真正的服务会加上 TLS、身份认证和非阻塞发送。

## 模拟器里的 Python

本课程里运行的 Python 是为模拟器重新实现的。它对 Python 3.13 模仿得足够像，让编程社的脚本能逐字符地产生与真实机器上相同的输出，包括错误消息。但它不是什么都能做，在写自己的脚本之前，你得知道这一点。

能用的：基本类型、函数、类和异常、推导式、f-string、`with`、交互式解释器（不带参数输入 `python3`），以及模块 `socket`、`struct`、`select`、`threading`、`json`、`time`、`sys`、`os`、`random`、`math`、`ipaddress`、`hashlib`（SHA-1）、`base64`，还有 `python3 -m http.server` 和 `python3 -m json.tool`。

缺少的：`asyncio`、用 `yield` 写的生成器、大于 2⁵³ 的整数、`ssl` 模块，以及任何需要用 `pip` 安装的库。traceback 也不会显示 Python 3.13 在一行出错部分下面加的那些 `^^^^` 小标记。

如果你的脚本需要其中某一样，就在真实机器上测试。Python 几乎到处都装着，你在这里学到的一切都不会变。

### 一条命令搭起 Web 服务器

Python 自带一个小小的 Web 服务器，想临时共享一个文件夹一个下午，非常方便。

@labo prog vue=reseau node=akossiwa titre="应急用的 Web 服务器"
akossiwa: cd reseau => 要共享的文件夹
akossiwa: python3 -m http.server 8000 & => 整个文件夹，在 8000 端口上提供
sedjro: curl -s http://192.168.0.10:8000/ => 文件列表，HTML 格式
sedjro: curl -sI http://192.168.0.10:8000/LISEZMOI => 一个文件的头部
sedjro: curl -s http://192.168.0.10:8000/secret.txt => 一个不存在的文件

每个请求都会在 Akossiwa 的终端里留下一行，记着客户端的地址和响应码。注意它宣告的版本：`HTTP/1.0`。这个服务器有意做得极简，每次响应后都关闭连接。

!! [注意] `http.server` 会把当前文件夹及其子文件夹**全部**提供给整个网络，没有密码，也不加密。它自己的文档都不建议在生产环境使用。在你了解的网络上用它，传完就按 Ctrl+C 停掉，千万不要在你的个人文件夹里启动它，那里可能放着你的 SSH 密钥。

## 更进一步

编程社的脚本只用了标准库，这是有意为之：现在你知道工具底下发生了什么。现实中，人们很少手写套接字，而是依靠已经解决了这些陷阱的库。

- **说 HTTP**，用 `requests` 或 `httpx`。后者支持 HTTP/2 和异步。一句 `httpx.get(url, timeout=5)` 就完成了 DNS 解析、TCP 连接、TLS 握手、请求和解码。
- **服务大量客户端**，就转向 `asyncio`，以及 FastAPI（你在 [Web](#/livre/web) 里见过）或 aiohttp 这样的框架。
- **加密**，`ssl` 模块把 TCP 套接字包进 TLS：`ssl.create_default_context().wrap_socket(s, server_hostname=nom)`。它默认校验证书。在要上生产的代码里，永远不要“为了测试”关掉这项校验。
- **操控设备**，网络管理员用 Netmiko（SSH 连到路由器和交换机）、NAPALM（多个品牌用同一套接口）、用于 NETCONF 的 ncclient，以及用于持续遥测的 gNMI。这些正是 Ansible 之类的工具（见[网络自动化](#/livre/automatiser)）在幕后使用的积木。
- **从零制造数据包**，Scapy 让你逐个字段写出任意头部。它是出色的学习和测试工具，只能在你自己的实验环境里用：在不属于你的网络上发送伪造的数据包可能会扰乱它，而且是违法的。

有几条规则，不管用哪种语言都适用。永远设置超时（`timeout`），因为不回应的网络不会通知你。把收到的每个字节都当作可疑的：读之前检查长度，限制接收的大小，永远不要执行收到的东西。只要没有别的需要，就在 `127.0.0.1` 上监听。还有，打开的东西要关上，最好用 `with`。

## 练习

Akossiwa 希望每位社员都走完一整圈：一个服务器，一个客户端，一个弄懂了的错误，一个手工搭建的数据包，以及一个多人参与的真正聊天室。

@tp programmer

## 要点回顾

- 程序不制造自己的数据包。它通过几个调用（`socket`、`bind`、`listen`、`accept`、`connect`、`send`、`recv`、`close`）向内核提出请求，由内核完成第 2 到第 4 层的工作。
- `accept()` 为每个客户端返回一个新的套接字；监听套接字继续监听。`recv()` 返回空字符串，表示对方已经关闭。
- 网络只运送字节。文本发送前必须编码（UTF-8），到达后解码，一个字符可能占好几个字节。
- 网络错误看最后一行。连接被拒绝：一个 RST，机器有回应但没人监听。超时：什么都没回来。权限被拒绝：本机内核拒绝了保留端口。
- TCP 是流：发送时的切分不会被保留。需要分隔符或长度前缀才能找回一条条消息。
- `struct` 加上 `!` 格式，按网络字节序产生字节，这是所有互联网协议使用的顺序。
- 服务多个客户端：每个客户端一个线程、`select()` 或 `asyncio`。大型服务器用的是第二类。
- 永远设置超时，永远检查收到的东西，默认在 `127.0.0.1` 上监听。

## 项目

@quiz
? Akossiwa 的服务器连着三个客户端。它开着多少个 TCP 套接字？
- 只有一个，所有客户端共用
- 三个，每个客户端一个
+ 四个：监听套接字，加上每个客户端一个
= accept() 为每个客户端创建一个新的套接字。监听套接字保持 LISTEN，迎接后来的客户端。
? Sèdjro 的客户端呼叫 Mariam 的笔记本时收到 “ConnectionRefusedError: [Errno 111]”。能得出什么结论？
- Mariam 的笔记本关机了
+ 笔记本有回应，但没有程序在这个端口监听
- 有路由器挡住了去路
= 拒绝来自机器本身发出的 RST。关机的机器或丢包的防火墙，更可能导致超时。
? Sèdjro 用连续两次 sendall() 先发 “Bonjour”，再发 “ça va ?”。服务器可能收到什么？
- 总是两次 recv()：先 “Bonjour”，再 “ça va ?”
+ 任何切分方式：两条消息粘在一起，或者在别处被切开
- 只有第一条消息，第二条丢了
= TCP 保证字节的顺序和完整，不保证每次发送之间的边界。协议必须提供分隔符或长度前缀。
? 为什么 DNS 脚本里 struct 的格式以 “!” 开头？
- 为了标记紧急数据
+ 为了按网络字节序写数字，高位字节在前
- 为了让 Python 检查校验和
= 互联网协议都是大端序。没有 “!”，Python 会用处理器的字节序，往往正好相反，服务器读到的数字就错了。
? DNS 脚本收到一个返回码为 3、回答数为零的回复。这是什么意思？
- 解析器没有及时回应
- 查询格式有误
+ 查询的名字不存在（NXDOMAIN）
= 返回码占标志字段的最后四位。0 表示“一切正常”，3 表示“这个名字不存在”。
? Akossiwa 用 Ctrl+C 停掉服务器，然后马上重启。它拒绝启动：“Address already in use”。为什么？
- Ctrl+C 并没有真正停掉程序
+ 它刚关闭的连接还处于 TIME_WAIT，内核在保护这个端口
- 另一个学生趁机占用了这个端口
= 在 bind() 之前开启 SO_REUSEADDR 选项，就能在存在 TIME_WAIT 连接时重新使用端口。几乎所有服务器都会开启它。
? Mariam 想用 python3 -m http.server 共享一个文件夹。哪项预防措施最重要？
- 选一个高于 8000 的端口
+ 在一个只装着她想共享的内容的文件夹里启动它，用完就停掉
- 在地址前面加上 “https://”
= http.server 把整个当前文件夹提供给整个网络，没有密码也不加密。在她的个人文件夹里启动，会暴露她的密钥和文档。

@projet titre="你自己的聊天室" questions=7 tp=programmer
