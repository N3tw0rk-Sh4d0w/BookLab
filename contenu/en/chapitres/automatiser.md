# Automating the network

résumé: Configuring one machine by hand is easy. Configuring ten without forgetting one, and being able to do it again tomorrow exactly the same way, is another job. You describe the desired state of your servers in files, deploy them with Ansible on ten machines at once, and discover what really goes on behind: SSH connections, small programs sent down the tunnel, replies in JSON. You also drive a router through its RESTCONF API, without ever typing a line in its console.

Houéfa runs the servers of an IT services company. Nine machines in the head office's server room, a tenth in the Natitingou branch, at the other end of the country, and a single person to do it all.

One Monday morning, a security bulletin lands: SSH login by password must be forbidden, everywhere. On one machine, it takes two minutes: open the file, change a line, restart the service. On ten, those two minutes have to be repeated ten times without a single mistake. She also has to remember it the day an eleventh machine arrives, and be able to prove to the auditor that it's done.

Houéfa doesn't want to work like that any more. She wants to write once what a server should be, and let a program make it true everywhere.

!! [Before you start] You'll need SSH and keys ([SSH](#/livre/ssh)), because Ansible does nothing but use them. Web APIs ([The Web](#/livre/web)) and HTTPS ([TLS](#/livre/tls)) come back with the router. The [Networking in the cloud](#/livre/cloud) lesson has already shown you a network you order through an API.

## The trouble with hand-made machines

A machine configured by hand always ends up unique. Someone installed a package to fix something, edited a file one evening during an outage, forgot to carry the fix over to the machine next door. After a year, two servers that are supposed to be identical aren't any more, and nobody knows exactly how. Administrators have a name for these machines: **snowflakes**. Each one is beautiful, but no two are alike, and they melt as soon as you touch them.

The answer is called **Infrastructure as Code**. You write the desired state in files: "this package is installed, this file contains this, this service is running". A tool compares that state with reality and corrects the difference. The files are kept in Git, like an application's code: you know who changed what, when, and you can go back.

Two ways of writing these files are often set against each other.

| Approach | You write… | Example |
|---|---|---|
| Imperative | the commands to run, in order | `apt install chrony`, then `echo … >> /etc/motd` |
| Declarative | the expected result | "chrony is present", "/etc/motd contains this text" |

The second is safer. A script that appends a line to a file appends it on every run: run twice, it writes it twice. A description saying "this line must be present" can be applied a hundred times without harm. It's said to be **idempotent**, and that's the main quality expected of an automation tool.

## The tools of the trade

Several tools share the work. They don't all do the same thing.

| Tool | What it does | How it acts |
|---|---|---|
| Ansible | configures machines that already exist | agentless: it connects over SSH from the administrator's computer |
| Puppet, Chef, Salt | same role as Ansible | an agent installed on each machine fetches its configuration |
| Terraform, OpenTofu | creates the resources themselves: virtual machines, networks, DNS records | through the cloud providers' APIs |
| cloud-init | prepares a machine at its first boot | reads the cloud's metadata (the previous lesson) |
| Nornir, Netmiko | automate network equipment in Python | over SSH or through their APIs |

A common sequence: Terraform creates ten virtual machines in a cloud, then Ansible configures them. This lesson looks at the second step, with Ansible, the most widespread tool for it, and at how you talk to modern network equipment.

## Ansible in three files

Houéfa's computer has an `infra` folder. The whole project fits inside it.

@labo auto vue=reseau node=houefa titre="Houéfa's project"
houefa: cd infra => the project folder
houefa: ls => three files and a folder
houefa: cat ansible.cfg => the settings
houefa: cat hosts.ini => the inventory: the machines, sorted into groups
houefa: ansible-inventory --graph => the same inventory, as Ansible sees it

The first file, `ansible.cfg`, sets Ansible up for this folder: which inventory to read, how many machines to handle at once (`forks`), how long to wait for a silent machine. Ansible looks for it in the current folder, which explains the `cd infra` at the start.

The second, the **inventory**, lists the machines. Each line gives a name, the one you'll type in commands, and the address to reach it at (`ansible_host`). The names in square brackets are groups: `siege` (French for "head office") for the nine head-office servers, `nord` ("north") for the Natitingou one, and `serveurs` ("servers"), a group made of the other two (`:children`). The `[serveurs:vars]` section gives the whole group a variable: you connect as `root`. In a bigger infrastructure, you'd connect with a dedicated account and become administrator with `become`, but the principle stays the same.

The third, the **playbook**, describes what the servers should be. We'll come to it right after.

There's nothing to install on the servers. Ansible only needs two things on them: an SSH server that accepts Houéfa's key, and Python. Both are there on almost every Linux distribution.

## What happens when Ansible works

First command, the simplest: ask all the machines whether Ansible can work on them.

@labo auto vue=reseau node=houefa titre="Who answers?"
houefa: cd infra => the project folder
houefa: ansible serveurs -m ping => the ping module, on the serveurs group
houefa: ansible natitingou -m ping -vvv => with the details, for a single machine
houefa: ansible allada -m setup -a 'filter=ansible_default_ipv4' => what Ansible knows about Allada

Nine "pong" replies, and an error for Natitingou. Before dealing with it, look in the Step by step tab at what went over the network, because Ansible's "ping" has nothing to do with ICMP's.

For each machine, Ansible opened a full **SSH** connection: key exchange, checking the server's key in `known_hosts`, authentication with Houéfa's key. Then, inside that tunnel, it started `python3` on the server and sent it a small program: the `ping` **module**, packaged with its arguments. The module ran on the server and answered in JSON: `"ping": "pong"`. Ansible read the reply and displayed it.

Every task follows this pattern. Installing a package, writing a file, restarting a service: each time, a module goes down the SSH tunnel, runs on the machine, and answers in JSON with what it did. The connection stays open from one task to the next (that's the job of `ControlPersist`, which you can see in the `-vvv` output), so the key exchange doesn't have to be redone each time.

The machines aren't handled one at a time: Ansible takes five at once (`forks = 5`), then the next five. The replies are displayed in the order they arrive, not necessarily in inventory order.

As for Natitingou, the message is clear: `connect to host 10.1.20.11 port 22: Network is unreachable`. The router Sota has no route to the branch. Ansible says so in its own words: the machine is **UNREACHABLE**, which is different from a failed task. The problem isn't on the server, it's on the way there.

## Driving a device through its API

For years, routers and switches were configured by typing commands in their console, over Telnet then SSH. To automate them, people wrote scripts that typed these commands in place of a human and read what came up on screen. It worked, until the day an update changed a word in the output and broke all the scripts.

Recent devices offer better: an **API**, exchanging structured data instead of text for humans. Three protocols dominate:

| Protocol | Transport | Format | Note |
|---|---|---|---|
| NETCONF | SSH, port 830 | XML | the oldest, very widespread among the big manufacturers |
| RESTCONF | HTTPS | JSON or XML | the same data as NETCONF, with the web's methods |
| gNMI | gRPC (over HTTP/2) | Protobuf | also designed for continuous telemetry |

All three describe the data with the same language, **YANG**. A YANG model says, for example, that an interface has a name, a description, a desired state (`enabled`), an observed state (`oper-status`) and addresses. The IETF has published common models, such as `ietf-interfaces`, which many manufacturers offer alongside their own. The OpenConfig group, backed by big operators, publishes others.

Sota, Houéfa's router, has a RESTCONF API. Let's ask it about its eth2 interface, the one leading to Natitingou.

@labo auto vue=reseau node=houefa titre="The router's API"
houefa: curl -s https://sota/restconf/data/ietf-interfaces:interfaces/interface=eth2 => without credentials
houefa: curl -s -u admin:sota-api-2026 https://sota/restconf/data/ietf-interfaces:interfaces/interface=eth2 => with
houefa: curl -s -u admin:sota-api-2026 -X PATCH -H 'Content-Type: application/yang-data+json' -d @/root/infra/api/eth2.json https://sota/restconf/data/ietf-interfaces:interfaces/interface=eth2 -w '%{http_code}\n' => bring the interface back up
houefa: curl -s -u admin:sota-api-2026 https://sota/restconf/data/ietf-interfaces:interfaces/interface=eth2 => check
sota: journalctl -u restconf => what the router logged

The address reads like a path through the model: `/restconf/data/` for the data, `ietf-interfaces:interfaces` for the interfaces container, `interface=eth2` for the list entry whose name is eth2.

The first reply is a refusal, `access-denied`, with HTTP code 401. The second describes the interface in JSON. Two fields look alike and don't say the same thing: `enabled` is the state **wanted** by the administrator, `oper-status` the state **observed**. Here, someone has shut eth2 down: `"enabled": false`.

To bring it back up, you send, with the **PATCH** method, a piece of JSON containing only what changes. It's stored in `api/eth2.json`, with a description for the next person who looks. The API answers **204 No Content**: it's done, and there's nothing to send back. The methods mean the same as in any web API:

| Method | Effect |
|---|---|
| GET | read |
| PATCH | change only the fields sent |
| PUT | replace the whole entry with what's sent |
| POST | create a new entry |
| DELETE | delete |

!! [Credentials in the command] Typing a password in a command leaves it in the shell history and shows it to the machine's other users (in the process list). It's acceptable for learning, not in production. These secrets go in an encrypted vault: `ansible-vault` for Ansible, or a dedicated secrets manager. And the API should only listen on the management network, never on the Internet.

## The playbook: describing the desired state

Natitingou answers again. Over to the playbook.

@labo auto vue=reseau node=houefa titre="The playbook"
houefa: cd infra => the project folder
houefa: cat socle.yml => the servers' common baseline
houefa: ansible-playbook socle.yml -l siege => deploy it on the nine head-office servers

The file (*socle* is French for "baseline") is written in **YAML**, a format where indentation is the structure. A dash starts a list item; `key: value` stores a value under a name; anything indented two more spaces belongs to the line above. Here, the playbook is a list of a single **play**, which pairs the `serveurs` group with four tasks.

Each task has a name, which will be shown during the run, and a **module** with its parameters:

- `apt` makes sure the packages chrony (keeping the clock right, essential for logs and certificates) and prometheus-node-exporter (which publishes the machine's metrics, load, memory, traffic, on port 9100, for a Prometheus server to collect) are installed. If they already are, it does nothing.
- `copy` writes the welcome message `/etc/motd`. Its content contains **variables** in double braces: `{{ inventory_hostname }}`, the machine's name in the inventory, and `{{ ansible_default_ipv4.address }}`, its address, taken from the **facts** gathered at the start. The Jinja engine replaces them machine by machine, so that each server gets its own text.
- `lineinfile` makes sure a precise line is in `sshd_config`, without touching the rest of the file. The expression `^#?PasswordAuthentication` finds the line, commented out or not, and replaces it.
- `service` checks that the exporter is running and will start at the next boot.

The SSH task has one more line: `notify: Relancer SSH` ("Restart SSH"). Changing SSH's configuration is pointless until the service has reread it. But restarting it on every run would be useless. A **handler** settles this dilemma: it's a task set aside, played only once at the end, and only on the machines where a task notified it because it really changed something.

The output follows the same plan: `TASK [Gathering Facts]`, collecting the facts, then a section per task, with one line per machine. **ok** means "already compliant, nothing touched". **changed**, "I modified it". At the end, `RUNNING HANDLER` restarts SSH where needed, then `PLAY RECAP` totals everything up.

## Replaying without fear

Rerunning an installation script is often risky. Rerunning a playbook is normal: it's even how you check it's well written.

@labo auto vue=reseau node=houefa titre="The second time"
houefa: cd infra => the project folder
houefa: ansible-playbook socle.yml -l siege => the first run makes changes
houefa: ansible-playbook socle.yml -l siege => the second changes nothing
houefa: sed -i 's/Toute modification à la main sera écrasée./Les changements se font dans le dépôt infra./' socle.yml => change a single value
houefa: ansible-playbook socle.yml -l siege --diff => only the task concerned moves, and --diff shows what

On the second run, everything is **ok** and the recap shows `changed=0` everywhere. The handler doesn't run: nobody notified it. Each module compared the desired state with the real state and found nothing to do. `copy`, for example, calculates the SHA-1 sum of the desired content and compares it with that of the file in place.

Then the text of the `message` variable is changed (from "Any manual change will be overwritten." to "Changes are made in the infra repository."). On the next run, a single task is **changed**, on every machine, and the `--diff` option shows the line removed (`-`) and the line added (`+`). That's how you work: edit the file, reread the difference, deploy.

Two options are worth knowing before touching real machines:

- `--check` plays the playbook as a "dry run": each module says what it would do, without doing it.
- `--limit` (or `-l`) restricts the run to part of the inventory: one machine to try, then all of them.

`--check` mode has its limits. Try it on brand new servers: the `apt` task announces it would install the packages, but doesn't install them. When it reaches the `service` task, Ansible therefore looks for a service that doesn't exist yet and fails. It's not a flaw in the playbook, it's a prediction depending on a step that didn't happen. Keep `--check` for checking a change on machines already in place.

@labo auto vue=reseau node=houefa titre="The limits of a dry run"
houefa: cd infra => the project folder
houefa: ansible-playbook socle.yml -l siege --check => on brand new servers, the last task fails

## The errors you'll meet

Ansible checks the whole playbook before acting. A typo in a module or slipped indentation, and nothing is started: no machine is left half configured.

@labo auto vue=reseau node=houefa titre="Two mistakes, two messages"
houefa: cd infra => the project folder
houefa: sed -i 's/ansible.builtin.copy:/ansible.builtin.cpy:/' socle.yml => a typo in a module name
houefa: ansible-playbook socle.yml => Ansible refuses to start
houefa: sed -i 's/ansible.builtin.cpy:/ansible.builtin.copy:/' socle.yml => fix it
houefa: sed -i 's/^    - name: Écrire/  - name: Écrire/' socle.yml => a task shifted by two spaces
houefa: ansible-playbook socle.yml => the YAML no longer parses

In both cases, Ansible gives the file, line and column, then copies out the passage with a `^` under the faulty spot. The real problem is sometimes one line higher: indentation is judged relative to the neighbouring lines.

Other messages come up often:

| Message | What it means |
|---|---|
| `UNREACHABLE! … Connection timed out` or `Network is unreachable` | the machine can't be reached: network, firewall, machine switched off |
| `UNREACHABLE! … Permission denied (publickey,password)` | SSH refuses the key: it isn't in `authorized_keys`, or it's the wrong account |
| `UNREACHABLE! … Host key verification failed` | the machine's key isn't in `known_hosts`, or it has changed. Check this before anything else |
| `FAILED! … No package matching 'x' is available` | the package doesn't exist under that name |
| `'x' is undefined` | a variable used in braces doesn't exist |

The third line deserves a comment. You often find advice on the Internet to turn off key checking (`host_key_checking = False`). That makes the message go away, but also the protection it provides: a machine passing itself off as one of your servers would happily receive your modules and your files. Better to fill `known_hosts` properly, for example with `ssh-keyscan`, checking the fingerprints.

## Further: Git, review, the pipeline

An `infra` folder on one person's computer is a start. A team goes further:

- The folder is a **Git** repository. Every change goes through a merge request that a colleague reviews, as for code.
- A continuous integration **pipeline** runs automatic checks on every proposal: `yamllint` for form, `ansible-lint` for bad practices, then `ansible-playbook --check --diff` on a test machine.
- Playbooks grow and are split into **roles** (a "web server" role, a "monitoring" role), which are shared and reused. Extra modules arrive as **collections** (`ansible-galaxy`), for example to drive a given manufacturer's devices.
- The inventory is no longer typed by hand, it's drawn from a **source of truth**: a tool like NetBox, which records machines, addresses, cables and racks.

In the container world, the same idea goes by another name, **GitOps**: the state of a Kubernetes cluster is described in a Git repository, and a program in the cluster constantly makes it match the repository's content.

## Exercises

In the exercise, you take Houéfa's situation from the start: check who answers, repair the northern link through the router's API, deploy the baseline on the ten servers, replay it, then change a value and redeploy.

@tp auto

## Key points

- You describe the desired state in files, kept in Git. A tool compares that state with reality and corrects the difference. A description that can be applied several times without harm is idempotent.
- Ansible needs no agent: one SSH connection per machine, a Python module sent down the tunnel, a reply in JSON. All it needs is SSH, an accepted key, and Python.
- An Ansible project fits in three files: `ansible.cfg` (the settings), the inventory (the machines and their groups), the playbook (the tasks).
- ok: already compliant; changed: modified; UNREACHABLE: the connection itself failed. A handler only runs at the end, if a task notified it.
- `--check` does a dry run, `--diff` shows the changes, `--limit` restricts to the chosen machines.
- Modern network devices are driven through APIs (NETCONF, RESTCONF, gNMI), with data described in YANG. You read with GET, change with PATCH.
- Don't turn off SSH key checking, and don't leave passwords lying around in commands.

## Project

@quiz
? Houéfa runs the same playbook twice in a row. The second time, the recap shows changed=0 on every machine. What does that mean?
- The second run failed without saying so
+ The machines were already in the described state: no module needed to act
- Ansible couldn't connect
= That's the expected behaviour of an idempotent playbook. A failed connection would show in the unreachable column.
? What has to be installed on a server for Ansible to manage it?
- An Ansible agent running all the time
+ Nothing special: an SSH server that accepts the key, and Python
- The ansible package
= Ansible works from the administrator's computer. It sends its modules over SSH and has them run by the machine's Python.
? The command module always shows "CHANGED". Why?
- Because it always modifies the machine
+ Because it can't know whether the command it ran changed anything
- Because it runs as root
= A module like apt or copy compares the desired state with the real state. With an arbitrary command, Ansible doesn't know what it does: prefer a dedicated module whenever one exists.
? A task modifies sshd_config and notifies the "Relancer SSH" handler. On which machines does the handler run?
- On every machine in the group, on every run
+ Only on those where the task really changed the file, once, at the end of the play
- Right after the task, on every machine
= A handler is set aside and played at the end, only where a "changed" task notified it. On the second run, it runs nowhere.
? Natitingou shows up as UNREACHABLE. Where do you start?
- Fix the playbook
+ Find out why the machine can't be reached: network, route, firewall, SSH
- Rerun with --check
= UNREACHABLE means the SSH connection failed. The playbook has nothing to do with it. Here, an interface on the router was shut down.
? In the RESTCONF reply, an interface has "enabled": true and "oper-status": "down". How do you read it?
- The API is contradicting itself
+ The administrator wants the interface up, but it isn't working: an unplugged cable, for example
- The interface has been shut down by the administrator
= enabled is the desired state, oper-status the observed state. The gap between them is exactly what you look for when troubleshooting.
? Why is host_key_checking = False discouraged?
- Because it slows Ansible down
+ Because Ansible would then send its files and commands to any machine passing itself off as a server
- Because SSH then refuses every connection
= Checking the machine's key protects against impersonation. Fill known_hosts properly rather than switching it off.

@projet titre="The same configuration on ten servers" questions=7 tp=auto
