# 网络自动化

résumé: 手动配置一台机器很容易。配置十台而一台不漏，明天还能原样再来一遍，就是另一门手艺了。你会把服务器应有的状态写进文件，用 Ansible 一次部署到十台机器上，再看看幕后真正发生了什么：一条条 SSH 连接，顺着隧道送过去的小程序，以 JSON 写成的回复。你还会通过 RESTCONF API 操控一台路由器，全程不在它的控制台上敲一行命令。

Houéfa 负责一家 IT 服务公司的服务器。总部机房里有九台，第十台在国家另一头的 Natitingou 分部，而里里外外只有她一个人。

一个星期一早上，来了一份安全通告：所有地方都必须禁止用密码登录 SSH。一台机器上，这只要两分钟：打开文件，改一行，重启服务。十台机器，就得把这两分钟重复十遍，一次都不能出错。等第十一台机器到来的那天，还得记得再做一次，并且能向审计人员证明已经做到了。

Houéfa 不想再这样干活了。她想把一台服务器应该是什么样子写一次，然后交给一个程序，让它在所有地方变成现实。

!! [开始之前] 你需要 SSH 和密钥（[SSH](#/livre/ssh)），因为 Ansible 做的无非就是使用它们。Web API（[Web](#/livre/web)）和 HTTPS（[TLS](#/livre/tls)）会随着路由器再次出现。[云中的网络](#/livre/cloud)这一课已经让你见过一个通过 API 下单的网络。

## 手工打造的机器的问题

手动配置的机器，最后总会变得独一无二。有人为了救急装了个软件包，某个故障之夜改了一个文件，忘了把修正同步到隔壁那台。一年之后，本应一模一样的两台服务器已经不一样了，而谁也说不清差在哪里。管理员给这类机器起了个名字：**雪花**。每一片都很漂亮，却没有两片相同，而且一碰就化。

解决办法叫作**基础设施即代码**（*Infrastructure as Code*）。把期望的状态写进文件：“这个软件包已安装，这个文件包含这些内容，这个服务正在运行”。由一个工具把这个状态和现实比较，并纠正差异。这些文件像应用程序的代码一样存放在 Git 里：谁在什么时候改了什么，一清二楚，还能回退。

编写这些文件有两种常被拿来对比的方式。

| 方式 | 写的是…… | 示例 |
|---|---|---|
| 命令式 | 要执行的命令，按顺序 | `apt install chrony`，然后 `echo … >> /etc/motd` |
| 声明式 | 期望的结果 | “chrony 已存在”，“/etc/motd 包含这段文字” |

第二种更可靠。一个往文件里追加一行的脚本，每运行一次就追加一次：运行两遍，就写两遍。而“这一行必须存在”这样的描述，应用一百次也不会出问题。我们说它是**幂等的**，这正是人们对自动化工具最主要的要求。

## 行业里的工具

好几种工具分担这份工作，它们做的事情并不相同。

| 工具 | 做什么 | 怎么做 |
|---|---|---|
| Ansible | 配置已经存在的机器 | 无代理：从管理员的电脑通过 SSH 连接 |
| Puppet、Chef、Salt | 与 Ansible 角色相同 | 每台机器上装一个代理，主动去取自己的配置 |
| Terraform、OpenTofu | 创建资源本身：虚拟机、网络、DNS 记录 | 通过云服务商的 API |
| cloud-init | 在机器首次启动时做准备 | 读取云的元数据（上一课） |
| Nornir、Netmiko | 用 Python 自动化网络设备 | 通过 SSH 或设备的 API |

常见的流程是：Terraform 在云里创建十台虚拟机，然后 Ansible 配置它们。这一课关注第二步，用的是这方面最普及的 Ansible，同时也看看如何与现代网络设备对话。

## 三个文件搞定 Ansible

Houéfa 的电脑上有个 `infra` 文件夹，整个项目都在里面。

@labo auto vue=reseau node=houefa titre="Houéfa 的项目"
houefa: cd infra => 项目文件夹
houefa: ls => 三个文件和一个文件夹
houefa: cat ansible.cfg => 设置
houefa: cat hosts.ini => 清单：机器，按组归类
houefa: ansible-inventory --graph => 同一份清单，Ansible 眼中的样子

第一个文件 `ansible.cfg` 为这个文件夹设置 Ansible：读哪份清单，一次处理多少台机器（`forks`），等一台没反应的机器等多久。Ansible 会在当前文件夹里找它，所以开头要先 `cd infra`。

第二个是**清单**（inventory），列出所有机器。每一行给出一个名字，也就是你在命令里要敲的那个，以及连接它的地址（`ansible_host`）。方括号里的名字是组：`siege`（法语“总部”）是总部的九台服务器，`nord`（法语“北方”）是 Natitingou 那一台，`serveurs`（法语“服务器”）则是由前两组组成的组（`:children`）。`[serveurs:vars]` 一节为整个组设置一个变量：以 `root` 身份连接。在更大的基础设施里，会用专门的账号连接，再通过 `become` 提权为管理员，但原理不变。

第三个是 **playbook**，描述服务器应该是什么样子。我们马上就讲到它。

服务器上什么都不用装。Ansible 只需要它们具备两样东西：一个接受 Houéfa 密钥的 SSH 服务器，以及 Python。几乎所有 Linux 发行版上两者都有。

## Ansible 干活时发生了什么

第一条命令，也是最简单的：问问所有机器，Ansible 能不能在它们上面工作。

@labo auto vue=reseau node=houefa titre="谁在回应？"
houefa: cd infra => 项目文件夹
houefa: ansible serveurs -m ping => ping 模块，作用于 serveurs 组
houefa: ansible natitingou -m ping -vvv => 只针对一台机器，带详细信息
houefa: ansible allada -m setup -a 'filter=ansible_default_ipv4' => Ansible 对 Allada 了解些什么

九个 “pong”，外加 Natitingou 的一个错误。先别急着处理它，去“逐步”标签页看看网络上传了些什么，因为 Ansible 的 “ping” 跟 ICMP 的那个毫无关系。

对每台机器，Ansible 都建立了一条完整的 **SSH** 连接：密钥交换，在 `known_hosts` 里核对服务器的密钥，用 Houéfa 的密钥认证。然后在这条隧道里，它在服务器上启动 `python3`，并给它发去一个小程序：`ping` **模块**，连同参数打包在一起。模块在服务器上运行，用 JSON 回复：`"ping": "pong"`。Ansible 读取回复并显示出来。

所有任务都遵循这个模式。安装软件包、写文件、重启服务：每一次，都是一个模块顺着 SSH 隧道过去，在机器上执行，再用 JSON 报告它做了什么。连接在任务之间保持打开（这是 `ControlPersist` 的作用，你能在 `-vvv` 的输出里看到它），免得每次都重做密钥交换。

机器不是一台接一台处理的：Ansible 一次拿五台（`forks = 5`），然后是下五台。回复按到达的先后显示，不一定按清单的顺序。

至于 Natitingou，消息说得很明白：`connect to host 10.1.20.11 port 22: Network is unreachable`。路由器 Sota 没有通往分部的路由。Ansible 用它自己的话说出来：这台机器 **UNREACHABLE**（不可达），这和任务失败是两回事。问题不在服务器上，而在路上。

## 通过 API 操控设备

多年来，人们配置路由器和交换机，都是在它们的控制台里敲命令，先用 Telnet，后来用 SSH。为了自动化，人们写脚本代替人去敲这些命令，再读取屏幕上的显示。这一直行得通，直到某天一次更新改了输出里的一个词，所有脚本都坏了。

新近的设备提供了更好的办法：**API**，交换的是结构化数据，而不是给人看的文字。主流的有三种协议：

| 协议 | 传输 | 格式 | 备注 |
|---|---|---|---|
| NETCONF | SSH，830 端口 | XML | 最老的一种，在大厂商中非常普及 |
| RESTCONF | HTTPS | JSON 或 XML | 与 NETCONF 数据相同，用的是 Web 的方法 |
| gNMI | gRPC（基于 HTTP/2） | Protobuf | 也为持续遥测而设计 |

三者都用同一种语言描述数据：**YANG**。比如，一个 YANG 模型规定：一个接口有名称、描述、期望状态（`enabled`）、实际状态（`oper-status`）和地址。IETF 发布了一些通用模型，比如 `ietf-interfaces`，很多厂商在自家模型之外也提供它们。由大型运营商支持的 OpenConfig 组织则发布了另外一些。

Houéfa 的路由器 Sota 有一个 RESTCONF API。我们来问问它的 eth2 接口，就是通往 Natitingou 的那个。

@labo auto vue=reseau node=houefa titre="路由器的 API"
houefa: curl -s https://sota/restconf/data/ietf-interfaces:interfaces/interface=eth2 => 不带凭据
houefa: curl -s -u admin:sota-api-2026 https://sota/restconf/data/ietf-interfaces:interfaces/interface=eth2 => 带凭据
houefa: curl -s -u admin:sota-api-2026 -X PATCH -H 'Content-Type: application/yang-data+json' -d @/root/infra/api/eth2.json https://sota/restconf/data/ietf-interfaces:interfaces/interface=eth2 -w '%{http_code}\n' => 重新启用接口
houefa: curl -s -u admin:sota-api-2026 https://sota/restconf/data/ietf-interfaces:interfaces/interface=eth2 => 检查
sota: journalctl -u restconf => 路由器记下了什么

这个地址读起来就像模型里的一条路径：`/restconf/data/` 表示数据，`ietf-interfaces:interfaces` 是接口的容器，`interface=eth2` 是列表中名为 eth2 的那一项。

第一个回复是拒绝，`access-denied`，HTTP 状态码 401。第二个用 JSON 描述了这个接口。有两个字段看起来很像，说的却不是一回事：`enabled` 是管理员**期望**的状态，`oper-status` 是**实际观察到**的状态。这里，有人把 eth2 关掉了：`"enabled": false`。

要重新启用它，就用 **PATCH** 方法发送一小段 JSON，只包含要改的内容。它存放在 `api/eth2.json` 里，还附了一段描述，留给下一个来看的人。API 回复 **204 No Content**：已经办好，没有什么要返回的。这些方法的含义和任何 Web API 里一样：

| 方法 | 作用 |
|---|---|
| GET | 读取 |
| PATCH | 只修改发送的字段 |
| PUT | 用发送的内容替换整个条目 |
| POST | 创建新条目 |
| DELETE | 删除 |

!! [命令里的凭据] 在命令里敲密码，会把它留在 shell 历史里，还会让这台机器上的其他用户看到（在进程列表里）。学习时可以接受，生产环境不行。这些机密应当放进加密的保险库：Ansible 用 `ansible-vault`，或者用专门的密钥管理工具。另外，API 只应在管理网络上监听，绝不能暴露在互联网上。

## playbook：描述期望的状态

Natitingou 又能回应了。轮到 playbook 出场。

@labo auto vue=reseau node=houefa titre="playbook"
houefa: cd infra => 项目文件夹
houefa: cat socle.yml => 服务器的共同基线
houefa: ansible-playbook socle.yml -l siege => 部署到总部的九台服务器上

这个文件（*socle* 在法语里是“基座、基线”）用 **YAML** 写成，这种格式靠缩进来表达结构。短横线开始一个列表项；`键: 值` 把一个值存在一个名字下；凡是多缩进两个空格的，都属于上面那一行。这里的 playbook 是只含一个 **play** 的列表，它把 `serveurs` 组和四项任务对应起来。

每项任务都有一个名字，执行时会显示出来，还有一个带参数的**模块**：

- `apt` 确保软件包 chrony（让时钟准确，对日志和证书必不可少）和 prometheus-node-exporter（在 9100 端口发布机器的各项指标，负载、内存、流量，供 Prometheus 服务器来采集）已经安装。如果已经装了，它什么也不做。
- `copy` 写入欢迎信息 `/etc/motd`。内容里有用双花括号括起来的**变量**：`{{ inventory_hostname }}` 是机器在清单里的名字，`{{ ansible_default_ipv4.address }}` 是它的地址，取自开头收集的**事实**（facts）。Jinja 引擎逐台机器替换它们，于是每台服务器都收到属于自己的文字。
- `lineinfile` 确保 `sshd_config` 里有某一行，而不动文件的其余部分。表达式 `^#?PasswordAuthentication` 找到这一行，不管有没有被注释，然后替换掉。
- `service` 检查 exporter 正在运行，并且下次开机时会自动启动。

SSH 那项任务多了一行：`notify: Relancer SSH`（“重启 SSH”）。修改 SSH 的配置，在服务重新读取之前毫无作用。可是每次都重启它又是白费功夫。**handler** 解决了这个两难：它是一项被放在一边的任务，只在最后执行一次，而且只在那些有任务通知了它的机器上执行，因为那些任务确实改动了东西。

输出也按同样的结构展开：`TASK [Gathering Facts]`，收集事实，然后每项任务一节，每台机器一行。**ok** 表示“已经符合，没动”。**changed** 表示“我改了”。最后，`RUNNING HANDLER` 在需要的地方重启 SSH，然后 `PLAY RECAP` 做总结。

## 放心地重跑

重新运行一个安装脚本往往有风险。重新运行一个 playbook 却很正常：这甚至就是检验它写得好不好的方法。

@labo auto vue=reseau node=houefa titre="第二次"
houefa: cd infra => 项目文件夹
houefa: ansible-playbook socle.yml -l siege => 第一次运行会做修改
houefa: ansible-playbook socle.yml -l siege => 第二次什么也不改
houefa: sed -i 's/Toute modification à la main sera écrasée./Les changements se font dans le dépôt infra./' socle.yml => 只改一个值
houefa: ansible-playbook socle.yml -l siege --diff => 只有相关的任务有变化，--diff 显示变了什么

第二次运行时，一切都是 **ok**，总结里处处是 `changed=0`。handler 没有运行：没有谁通知它。每个模块都把期望状态和实际状态做了比较，发现无事可做。比如 `copy` 会计算期望内容的 SHA-1 校验和，再和现有文件的校验和比较。

接着我们修改 `message` 变量的文字（从“任何手动修改都会被覆盖。”改成“修改请在 infra 仓库里进行。”）。下一次运行时，只有一项任务是 **changed**，在所有机器上都是如此，`--diff` 选项会显示删掉的那行（`-`）和加上的那行（`+`）。工作就该这样做：修改文件，审阅差异，部署。

在动真正的机器之前，有两个选项值得了解：

- `--check` 以“空跑”方式执行 playbook：每个模块说出它会做什么，但并不真做。
- `--limit`（或 `-l`）把执行范围限制在清单的一部分：先拿一台机器试，再推广到全部。

`--check` 模式有它的局限。在全新的服务器上试试：`apt` 任务声称会安装软件包，但并没有安装。到了 `service` 任务，Ansible 于是去找一个还不存在的服务，结果失败了。这不是 playbook 的毛病，而是一个预测依赖了一个没有真正发生的步骤。`--check` 应留给在已就位的机器上检验某项改动。

@labo auto vue=reseau node=houefa titre="空跑的局限"
houefa: cd infra => 项目文件夹
houefa: ansible-playbook socle.yml -l siege --check => 在全新服务器上，最后一项任务失败

## 常见的错误

Ansible 在动手之前会检查整个 playbook。模块名打错一个字，或者缩进歪了，就什么都不会执行：不会有机器被配置到一半。

@labo auto vue=reseau node=houefa titre="两处错误，两条消息"
houefa: cd infra => 项目文件夹
houefa: sed -i 's/ansible.builtin.copy:/ansible.builtin.cpy:/' socle.yml => 模块名里一个拼写错误
houefa: ansible-playbook socle.yml => Ansible 拒绝开始
houefa: sed -i 's/ansible.builtin.cpy:/ansible.builtin.copy:/' socle.yml => 改正
houefa: sed -i 's/^    - name: Écrire/  - name: Écrire/' socle.yml => 一项任务错位了两个空格
houefa: ansible-playbook socle.yml => YAML 无法解析了

两种情况下，Ansible 都会指出文件、行号和列号，然后把那段内容抄出来，在出错的位置下面标一个 `^`。真正的问题有时在上一行：缩进是相对于相邻行来判断的。

还有一些消息经常出现：

| 消息 | 含义 |
|---|---|
| `UNREACHABLE! … Connection timed out` 或 `Network is unreachable` | 无法连到机器：网络、防火墙、机器关机 |
| `UNREACHABLE! … Permission denied (publickey,password)` | SSH 拒绝了密钥：它不在 `authorized_keys` 里，或者账号不对 |
| `UNREACHABLE! … Host key verification failed` | 机器的密钥不在 `known_hosts` 里，或者变了。首先要核实这一点 |
| `FAILED! … No package matching 'x' is available` | 没有这个名字的软件包 |
| `'x' is undefined` | 花括号里用到的变量不存在 |

第三行值得多说一句。网上经常能看到这样的建议：关掉密钥检查（`host_key_checking = False`）。这样消息是消失了，可它提供的保护也一起消失了：一台冒充你服务器的机器会照单全收你的模块和文件。更好的做法是好好填写 `known_hosts`，比如用 `ssh-keyscan`，并核对指纹。

## 更进一步：Git、评审、流水线

一个人电脑上的 `infra` 文件夹只是个开始。一个团队会走得更远：

- 这个文件夹是一个 **Git** 仓库。每次改动都通过合并请求（*merge request*），由一位同事审阅，就像对待代码一样。
- 一条持续集成**流水线**（pipeline）在每次提交时运行自动检查：`yamllint` 管格式，`ansible-lint` 管不良做法，然后在一台测试机上运行 `ansible-playbook --check --diff`。
- playbook 越写越大，就拆分成**角色**（role）（一个“Web 服务器”角色，一个“监控”角色），大家共享、复用。额外的模块以**集合**（collection）的形式引入（`ansible-galaxy`），比如用来操控某个厂商的设备。
- 清单不再手工输入，而是从一个**事实来源**（source of truth）中生成：比如 NetBox 这样的工具，它登记了机器、地址、线缆和机柜。

在容器的世界里，同样的思路换了个名字，叫 **GitOps**：Kubernetes 集群的状态描述在一个 Git 仓库里，集群中的一个程序持续让集群与仓库内容保持一致。

## 练习

在练习中，你将从头接手 Houéfa 的处境：检查谁在回应，通过路由器的 API 修复通往北方的链路，把基线部署到十台服务器上，重跑一遍，然后改一个值再重新部署。

@tp auto

## 要点回顾

- 把期望状态写进文件，存放在 Git 里。由工具把这个状态与现实比较，并纠正差异。可以多次应用而不出问题的描述是幂等的。
- Ansible 不需要代理：每台机器一条 SSH 连接，一个 Python 模块顺着隧道送过去，一个 JSON 回复。它只需要 SSH、一把被接受的密钥和 Python。
- 一个 Ansible 项目由三个文件组成：`ansible.cfg`（设置）、清单（机器及其分组）、playbook（任务）。
- ok：已经符合；changed：已修改；UNREACHABLE：连接本身失败。handler 只在最后运行，前提是有任务通知了它。
- `--check` 空跑，`--diff` 显示改动，`--limit` 限定到选定的机器。
- 现代网络设备通过 API（NETCONF、RESTCONF、gNMI）操控，数据用 YANG 描述。用 GET 读取，用 PATCH 修改。
- 不要关掉 SSH 密钥检查，也不要把密码随手留在命令里。

## 项目

@quiz
? Houéfa 连续两次运行同一个 playbook。第二次，总结显示所有机器都是 changed=0。这说明什么？
- 第二次运行失败了，却没有报错
+ 机器已经处于描述的状态：没有任何模块需要动手
- Ansible 没能连上
= 这正是幂等 playbook 应有的表现。连接失败会体现在 unreachable 一栏里。
? 要让 Ansible 管理一台服务器，需要在上面安装什么？
- 一个持续运行的 Ansible 代理
+ 没什么特别的：一个接受密钥的 SSH 服务器，以及 Python
- ansible 软件包
= Ansible 从管理员的电脑上工作。它通过 SSH 发送模块，让机器上的 Python 执行。
? command 模块总是显示 “CHANGED”。为什么？
- 因为它总会修改机器
+ 因为它无法知道所执行的命令是否改动了什么
- 因为它以 root 身份运行
= 像 apt 或 copy 这样的模块会比较期望状态和实际状态。而对于一条任意命令，Ansible 不知道它做了什么：只要有专门的模块，就优先用模块。
? 一项任务修改了 sshd_config，并通知 handler “Relancer SSH”。handler 会在哪些机器上运行？
- 组里所有机器，每次运行都会
+ 只在任务确实改动了文件的那些机器上，运行一次，在 play 结束时
- 紧跟在任务之后，在所有机器上
= handler 被放在一边，在最后执行，而且只在有 “changed” 任务通知它的地方执行。第二次运行时，它哪里都不会运行。
? Natitingou 显示为 UNREACHABLE。从哪里入手？
- 修改 playbook
+ 查明机器为什么连不上：网络、路由、防火墙、SSH
- 用 --check 重跑
= UNREACHABLE 表示 SSH 连接失败了。这和 playbook 无关。这里是路由器的一个接口被关掉了。
? 在 RESTCONF 的回复里，一个接口是 "enabled": true，而 "oper-status": "down"。怎么理解？
- API 自相矛盾
+ 管理员希望接口开启，但它不工作：比如网线被拔了
- 接口被管理员关掉了
= enabled 是期望状态，oper-status 是实际状态。两者之间的差距，正是排障时要找的东西。
? 为什么不建议设置 host_key_checking = False？
- 因为它会拖慢 Ansible
+ 因为这样一来，Ansible 会把文件和命令发给任何冒充服务器的机器
- 因为那样 SSH 会拒绝所有连接
= 核对机器的密钥可以防止冒充。应当好好填写 known_hosts，而不是把检查关掉。

@projet titre="十台服务器，同一套配置" questions=7 tp=auto
