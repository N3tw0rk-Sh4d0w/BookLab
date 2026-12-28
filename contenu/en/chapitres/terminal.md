# The terminal, without fear

résumé: Opening a terminal, reading a command, getting help, and knowing the six network commands you'll use every day.

In films, the terminal is a black screen covered in scrolling green text, and someone typing at top speed muttering "I'm in". In reality it's much calmer: you write a sentence, the machine answers you. A conversation, one line at a time.

So why do network people love it so much, when everything exists in a version with buttons?

- **It's precise.** A command says exactly what it does, and its answer says exactly what is happening. No little wheel spinning with no explanation.
- **It's the same everywhere.** A server in a data centre has no screen and no mouse; a professional router or switch is often configured from the command line only. The terminal is the one window that opens onto every machine.
- **It can be repeated and automated.** A command can be copied, shared in a message, saved in a script that will replay it on a hundred machines.

In this course you're going to type a lot of commands. This lesson is here so that you can do it without any apprehension.

## Opening a terminal

| System | How to open it |
|---|---|
| Linux | The keys Ctrl+Alt+T, or the "Terminal" application |
| macOS | The "Terminal" application, in Applications then Utilities |
| Windows | Right-click the Start button, then "Terminal". It opens PowerShell; the old "Command Prompt" still exists |
| Here | Nothing to install: every simulated network has a terminal for each machine |

The Linux and macOS terminals look very much alike; the Windows one has its own commands. This course shows you both whenever it helps, but most servers and network devices run Linux, so that's our reference.

## The prompt: the machine is waiting

When the terminal is ready, it shows a **prompt**, then a blinking cursor. In the simulator it looks like this:

```
root@monpc:~#
```

Read it from left to right: you are the user `root`, on the machine `monpc`, in your home folder (`~`). The final `#` says you are the **administrator**. An ordinary user would have a `$` instead.

On Windows, the prompt shows the folder you're in instead: `PS C:\Users\ama>` in PowerShell.

!! In the simulator you're the administrator everywhere, to save time. On a real machine you work as an ordinary user, and only ask for administrator rights for the command that needs them, by putting `sudo` in front of it: `sudo ip link set eth0 up`. A mistake typed as administrator can cut the whole machine off the network.

## Anatomy of a command

A command is a short sentence with a very strict grammar. Let's take this one:

```
ping -c 3 192.168.0.254
```

| Piece | Its name | What it does |
|---|---|---|
| `ping` | the **program** | what you want to run |
| `-c 3` | an **option**, with its value | a detail about how to do it: here, only three requests |
| `192.168.0.254` | an **argument** | what to work on: here, the address to query |

A few rules worth knowing:

- **spaces separate the pieces.** `ping -c3` and `ping -c 3` both work, but `ping-c 3` is a program that doesn't exist;
- **short options** have one dash and a letter (`-c`), **long ones** two dashes and a word (`--count`). Many programs accept both;
- **on Linux, capitals matter**: `ping` works, `Ping` doesn't. Windows doesn't care, and many of its options are written with a slash, like `ipconfig /all` (others keep the dash, like `ping -n 3`).

## Getting help

Nobody remembers every option of every command. Professionals spend their time checking, and they have a few reflexes for it:

| The reflex | What it does |
|---|---|
| `man ping` | the command's full manual (press `q` to quit) |
| `ping --help`, or `ping /?` on Windows | a quick summary of the options |
| The **Tab** key | completes the name of a command or file you've started typing |
| The **↑** and **↓** arrows | bring back your previous commands: no need to retype everything |
| **Ctrl+C** | stops the command that's running, for example a `ping` that never ends |
| **Ctrl+L** | clears the screen |

The simulator adds two helpers that don't exist on a real machine: `help`, which lists the available commands, and `explain`, which picks a command apart before you run it. Try `explain ping -c 3 192.168.0.254`.

## The six everyday commands

You'll find them in almost every lesson. Each one answers **one** precise question.

| The question | Linux and macOS | Windows |
|---|---|---|
| What's my address, and which way do I go out? | `ip a`, `ip route` | `ipconfig`, `route print` |
| Can this machine be reached? | `ping` | `ping` |
| Which path do my packets take? | `traceroute` | `tracert` |
| Which programs are listening or talking on the network? | `ss` | `netstat` |
| Which address is hiding behind this name? | `dig` (or `host`) | `nslookup` |
| What does this web server answer? | `curl` | `curl` |

Run them one by one in the simulated house. For each line marked **?**, click: the simulator tells you what it means and where it comes from. Keep the **Step by step** tab open to see what each command really does on the network.

@labo maison vue=film node=moi titre="Six commands, six questions"
moi: ip -br a => my address
moi: ip route => my way out
moi: ping -c 2 192.168.0.254 => is the box there?
moi: traceroute -n www.reseau.fr => which way do we go?
moi: dig www.reseau.fr => which address for this name?
moi: curl -I http://www.reseau.fr/ => what does the web server answer?
www: ss -tlnp => who is listening on the server?

Notice the difference: `ip a`, `ip route` and `ss` send out **no** packets at all. They just read what the machine already knows. `ping`, `traceroute`, `dig` and `curl`, on the other hand, send messages and wait for answers.

ee [Then / now] You'll still often come across `ifconfig`, `route`, `netstat` and `nslookup` on Linux, in old tutorials. They work, but they're no longer installed by default and they know less than their replacements: `ip` for the first two, `ss` for `netstat`, `dig` for `nslookup`. On Windows, PowerShell also offers its own commands, longer but very thorough, such as `Get-NetIPConfiguration` or `Test-NetConnection`.

## Reading an error without panicking

An error message isn't a failure: it's a clue, often a very precise one. The four most common each say something different.

| The message | What it means | Where to look |
|---|---|---|
| `Name or service not known` | the name couldn't be translated into an address | the name is misspelt, or the name server isn't answering |
| `Network is unreachable` | the machine doesn't even know which way to send the packet | no address, or no default gateway |
| `Connection refused` | the machine was found and it answered… to say nobody is listening at that door | the server program is stopped, or it's the wrong port |
| No answer, then `timeout` | nobody answered at all | the machine is off, the path is cut, or a firewall is dropping the packets |

Above all, remember the difference between the last two: a **refusal** proves the network works all the way to the machine; **silence** proves nothing at all. You'll see in level 5 that this nuance saves hours of troubleshooting.

## Key points

- The terminal is a conversation: you type a command, the machine answers.
- A command is made of a program, options and arguments, separated by spaces.
- `man`, `--help`, Tab, the arrows and Ctrl+C are your best friends.
- Six commands for six questions: `ip`, `ping`, `traceroute`, `ss`, `dig`, `curl` (and their Windows equivalents).
- An error message is a clue: "refused" and "timeout" mean completely different things.

## Lesson project

A treasure hunt, to round off level 0 in style.

@tp terminal

@quiz
? In the command `ping -c 3 192.168.0.254`, what is `-c 3`?
- The program
+ An option and its value
- The destination address
= -c says how many requests to send. The address is the argument.
? What does the `#` at the end of the prompt `root@monpc:~#` mean?
- That the previous command failed
+ That you are the administrator
- That you're on Windows
= An ordinary user has a $ instead.
? A `ping` won't stop. How do you interrupt it?
- By typing exit
+ With Ctrl+C
- By turning off the Wi-Fi
= Ctrl+C stops the running command, on Linux, macOS and Windows.
? `curl` says "Connection refused". What do you conclude?
+ The machine was reached, but no program is listening on that port
- The cable is unplugged
- The site's name is misspelt
= To refuse, the machine must have received the request: the path works.
? Which command shows the programs listening on a Linux machine?
- `ping`
- `dig`
+ `ss`
= ss -tlnp: the listening ports, and the program behind each one.
? Which of these commands sends no packets out onto the network?
+ `ip route`
- `traceroute`
- `curl`
= ip route simply reads the routing table the machine keeps in memory.

@projet titre="The terminal, without fear" questions=5 tp=terminal
