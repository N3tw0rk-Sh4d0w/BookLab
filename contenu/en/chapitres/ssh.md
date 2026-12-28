# SSH, remote access

résumé: Taking control of a machine you'll never see: checking it's really the one you think, getting in with a key rather than a password, shutting the door on robots, reading what they leave in the log, then sending other connections through the encrypted tunnel.

Edem looks after the technical side of the little market. Until now, the application ran on Allada, a shared server at the hosting company. For the new version, Edem has rented a machine of his own: **Savalou**, a small virtual server (often called a VPS, *Virtual Private Server*) in a data centre. A few minutes after ordering, an email arrives: an IP address, an account name, a temporary password. No screen, no keyboard, no button. Everything Edem does on this machine will go through the network, and almost all of it through a single command: `ssh`.

It hasn't always been like this. In the 1980s, machines were administered remotely with telnet, rlogin or rsh, which sent everything in clear, password included. You saw it in the lesson on applications: a simple tcpdump on the right cable, and the password shows up. In 1995, a researcher at the Helsinki University of Technology, Tatu Ylönen, discovered that a spy program had harvested thousands of passwords on the university network. Ylönen promptly wrote an encrypted replacement, called *Secure Shell*. Four years later, the OpenBSD developers made a free version of it, **OpenSSH**. That's what runs today on nearly every Linux server, on routers, on Raspberry Pis, in containers, and even on Windows since 2018. When you push code to a Git forge, it's SSH at work again.

!! [Before you start] This lesson builds on [TLS and certificates](#/livre/tls): key exchange, public and private keys, signatures. SSH uses exactly the same building blocks, put together a little differently.

## What happens when you type ssh

An SSH connection is built in three layers, one on top of the other, over a TCP connection to port 22.

1. **Transport.** The two machines agree on a secret, as in TLS, and the server proves its identity with its host key. By the end of this layer, everything is encrypted.
2. **Authentication.** Now it's your turn to prove who you are: with a password, or better, with a key.
3. **Connection.** Once inside, you open channels within the tunnel: a shell, a command, a file copy, a tunnel to another service. Several at once if needed, over the same TCP connection.

The `-v` option makes ssh talk at every step. The `admin` account has the temporary password `motdepasse`:

@labo ssh vue=echelle node=edem titre="A first connection, chattily"
edem: ssh -v admin@savalou.reseau.fr hostname => each debug1 line is a step of the negotiation; answer yes, then give the password

The start of the conversation is in clear. Each side sends a **banner**: `SSH-2.0-OpenSSH_10.0p2 Debian-7`. This line gives the protocol version, the software version, and even the distribution. Anyone can read it simply by connecting to port 22: that's why OpenSSH is kept up to date, since a version that's too old can be spotted from afar.

Next comes the key exchange, with two `KEXINIT` messages in which each side lists what it can do. Then the choice: `kex: algorithm: mlkem768x25519-sha256`. This rather barbaric name hides a very topical precaution. You've known X25519 since the TLS lesson. ML-KEM 768 is a so-called **post-quantum** algorithm, standardised by NIST in 2024: as far as we know, it resists a quantum computer. SSH combines the two, so that both would have to be broken to recover the secret. It's been the default since OpenSSH 10.0, released in April 2025.

cc [Why protect yourself against a machine that doesn't exist yet?] Nobody today knows how to build a quantum computer capable of breaking X25519. But someone recording your encrypted traffic can keep it for ten years, and decrypt it the day that machine exists. Specialists call this "harvest now, decrypt later". For an administration session, carrying passwords and configuration secrets, the risk is real. Since OpenSSH 10.1, ssh even shows a warning when the connection doesn't use a post-quantum key exchange.

In the same reply, the server sends its **host key**: `Server host key: ssh-ed25519 SHA256:…`. It goes in clear, and that's not a problem, since a public key isn't secret. What matters is the question it raises: is this really Savalou's?

## Who's at the other end?

In TLS, the answer comes from a certificate authority: the server presents a certificate, signed by someone your browser already knows. In SSH, there's usually nobody to vouch for it. The first time you connect to a machine, ssh tells you so frankly:

```
The authenticity of host 'savalou.reseau.fr (203.0.113.20)' can't be established.
ED25519 key fingerprint is SHA256:uI25pEOopeste7j/VYA5VorlNF3hG3GdIbn9nhQ8FDE.
This key is not known by any other names.
Are you sure you want to continue connecting (yes/no/[fingerprint])?
```

In plain words: "I don't know this machine; here's its key's fingerprint; it's up to you to judge". The **fingerprint** is a summary of the key (a SHA-256 hash, written in base64), short enough to compare by eye. Where do you find the right value? Not over the same channel, obviously: someone intercepting your connection would show you their own fingerprint. You need another source. With a hosting company, it's usually the server's web console, or the boot log shown in the dashboard. In a company, the administrator can send it by some other means.

@labo ssh vue=coupe node=edem titre="Check the fingerprint, then remember it"
savalou: ssh-keygen -l -f /etc/ssh/ssh_host_ed25519_key.pub => on the machine itself (here, the hosting company's console): its key's fingerprint
edem: ssh admin@savalou.reseau.fr => compare the two fingerprints before answering yes; then exit
edem: cat ~/.ssh/known_hosts => what ssh has remembered

Once you've said "yes", the key is stored in `~/.ssh/known_hosts`. On later connections, ssh compares it silently. This principle has a name: **TOFU**, for *Trust On First Use*. All the security rests on that first contact. If you checked it, an impostor will never be able to slip in without ssh noticing.

The machine name in `known_hosts` looks like gibberish: `|1|qyod6Buq…=|a38OcqRz…=`. Debian turns on `HashKnownHosts`, which replaces the name with a hash. If your laptop is ever stolen, this file won't give away the list of servers you have access to. ssh redoes the calculation at each connection to find the right line.

### When the key changes

Imagine that one morning the key isn't the same any more. ssh then flatly refuses, with a message you won't forget:

@labo ssh vue=coupe node=edem titre="Savalou's key has changed"
edem: ssh -o StrictHostKeyChecking=accept-new admin@savalou.reseau.fr hostname => a first connection, the key is remembered (password: motdepasse)
savalou: rm /etc/ssh/ssh_host_ed25519_key /etc/ssh/ssh_host_ed25519_key.pub => simulate a reinstall: the host key disappears…
savalou: ssh-keygen -A => … and a new one is made
savalou: systemctl restart ssh => the server starts again with its new identity
edem: ssh admin@savalou.reseau.fr => the alert
edem: ssh-keygen -R savalou.reseau.fr => once you're sure the change is normal: forget the old key

The message considers two explanations, and it's right to start with the worse one. Either someone has placed themselves between you and the server and is presenting their own key. Or the server really has changed its key: it was reinstalled, or the hosting company gave you a new machine with the same address. The second case is by far the more common, especially in the cloud, where IP addresses pass from one customer to another. But only the person who manages the server can confirm it.

xx [The reflex to avoid] Deleting the known_hosts line as soon as the alert appears, "to make it work", means switching off the only protection ssh offers you. First check the new fingerprint another way, exactly as on the first day. And when you're the one reinstalling a server, warn the people who connect to it and give them the new fingerprint.

For a large fleet of machines, comparing fingerprints by hand quickly becomes unmanageable. There are two solutions. The first publishes the fingerprint in DNS (**SSHFP** records), which only makes sense with a zone signed with DNSSEC. The second works as in TLS: an internal authority signs the servers' keys (**SSH certificates**), and clients only need to know a single key, the authority's. Large companies and cloud providers use this method a lot.

To fetch a server's key without connecting to it, there's `ssh-keyscan savalou.reseau.fr`. Handy for preparing a known_hosts file in a script, but beware: ssh-keyscan fetches a key, it doesn't prove it's genuine. The fingerprint still has to be checked.

## Keys rather than passwords

Edem got in with a password. It works, and the password travelled encrypted. So where's the problem? It's on the server side. An SSH server visible on the Internet receives connection attempts constantly, day and night, from robots trying common accounts and passwords. You'll see traces of them a little further on. A password can be guessed, reused elsewhere, glimpsed over a shoulder, or typed into a fake page. A key can't.

The principle is the one from the TLS lesson. You make a **key pair**. The **private** key stays on your computer and never leaves it. The **public** key is placed on the server. To connect, ssh uses the private key to sign data specific to this session, and the server checks the signature with the public key. The private key doesn't travel: there's nothing to intercept, and a stolen signature would be useless for another session.

@labo ssh vue=coupe node=edem titre="Making a key and placing it"
edem: ssh-keygen -C edem@portable => Enter to keep the suggested name, then a passphrase (twice)
edem: cat ~/.ssh/id_ed25519.pub => the public key: a single line, nothing secret
edem: ssh-copy-id admin@savalou.reseau.fr => answer yes if asked, then give the password one last time
edem: ssh admin@savalou.reseau.fr => now you're asked for the key's passphrase, no longer the password; then exit
savalou: cat /home/admin/.ssh/authorized_keys => on the server side: one line per key allowed into the admin account
savalou: ls -la /home/admin/.ssh => the folder is only readable by its owner

A few words on what just happened.

**The key type.** With no option, ssh-keygen makes an **Ed25519** key, the default since OpenSSH 9.5. It's short (the public key fits in 68 characters), fast and strong. RSA is still accepted everywhere, provided you use at least 3072 bits. As for DSA, it was removed from OpenSSH 10: too weak. If you come across an old tutorial recommending it, move on.

**The passphrase.** It encrypts the private key on disk. If someone steals the file, it's useless without it. We say "phrase" rather than "word" because it can be long, and it should be. On your own computer, a small program called **ssh-agent** keeps the key unlocked during your session: you type the phrase once in the morning, not at every connection. A key without a passphrase is acceptable for an automated script on a well-guarded server, not on a laptop that travels.

**What ssh-copy-id did.** Nothing magic: it connected with your password, then had the server run `mkdir -p ~/.ssh`, `chmod 700 ~/.ssh` and append your public key to the end of `~/.ssh/authorized_keys`. Look in the Step by step view: it's an ordinary "exec" channel, just like when you type `ssh machine command`.

The `authorized_keys` file is the list of keys that open this account. To remove access, you delete the matching line. Each line can also start with restrictions: `from="82.238.22.47"` to accept the key only from one address, `command="…"` to allow only a single command (handy for an automated backup), `restrict` to turn off tunnels and the rest. And sshd is fussy about permissions: if `~/.ssh` or `authorized_keys` can be modified by anyone other than the owner, it ignores the keys, in case an intruder could have added their own.

ii [Keys in a device] Keys of type `ed25519-sk` live in a USB or NFC security key (a FIDO2 key). The secret part never leaves the device, not even to your computer, and you have to touch the device at each connection. So spyware on the laptop can't copy it. For the most sensitive accounts, it's the best there is today.

## Shutting the door on passwords

The key works. But as long as the server also accepts passwords, the robots can keep trying. Now you need to tell **sshd**, the server, not to accept any at all. Its settings are in `/etc/ssh/sshd_config`. Open it, and read the first meaningful line carefully:

@labo ssh vue=coupe node=savalou titre="Where sshd reads its settings"
savalou: cat /etc/ssh/sshd_config => lines starting with # give the default values
savalou: ls /etc/ssh/sshd_config.d/ => the folder of extra files
savalou: cat /etc/ssh/sshd_config.d/50-cloud-init.conf => left there by the hosting company's image
savalou: sshd -T | grep -i -e passwordauth -e permitroot => what sshd actually applies

Two rules explain almost all of sshd's configuration mysteries. First, `Include /etc/ssh/sshd_config.d/*.conf` is placed right at the top: the files in that folder are read **before** the rest, in alphabetical order. Second, for any given option, the **first value read wins**. Later ones are ignored without a word.

Now, the hosting company's system image left `50-cloud-init.conf`, which says `PasswordAuthentication yes`. If Edem added `PasswordAuthentication no` at the end of sshd_config, nothing would change. It's a classic trap on rented servers, and the `sshd -T` command is there to foil it: it shows the final values, after reading every file. The right method is to create your own file in the folder, with a name that comes before the others. In this lab, Edem's key is already installed on Savalou, as at the end of the previous part:

@labo ssh opt=cle vue=coupe node=savalou titre="Hardening sshd without locking yourself out"
savalou: echo 'PasswordAuthentication no' > /etc/ssh/sshd_config.d/00-durcir.conf => the file starts with 00: it's read first
savalou: echo 'PermitRootLogin no' >> /etc/ssh/sshd_config.d/00-durcir.conf => root can no longer log in at all
savalou: sshd -t => check the syntax before applying
savalou: systemctl reload ssh => sshd rereads its configuration; open sessions aren't cut off
savalou: sshd -T | grep -i -e passwordauth -e permitroot => the check
edem: ssh -o PubkeyAuthentication=no admin@savalou.reseau.fr => without a key, no way in
edem: ssh admin@savalou.reseau.fr hostname => with the key, all is well

The refusal fits in one line: `Permission denied (publickey).` In brackets, the methods the server still accepts. There's only one left.

xx [Don't saw off the branch you're sitting on] Changing sshd on a machine you can only reach over SSH is working without a safety net. Three habits prevent disaster. Run `sshd -t` before every restart: a typo in an option name stops sshd from starting, and you'd be locked out. Keep a session open while testing, and test in a second window before closing the first. Finally, know where your hosting company's rescue console is, the one that gives access to the machine without going through the network.

Here are the options most often set:

| Option | Effect | What's usually chosen |
|---|---|---|
| `PasswordAuthentication` | accept passwords or not | `no`, once the keys are in place |
| `PermitRootLogin` | can root log in directly? | `no` (default: `prohibit-password`, key only) |
| `PubkeyAuthentication` | accept keys | `yes` |
| `AllowUsers` | list of allowed accounts | the administrators' accounts, and nobody else |
| `MaxAuthTries` | attempts per connection before hanging up | 3 to 6 |
| `AllowTcpForwarding` | allow tunnels | `no` if nobody needs them |
| `Port` | the listening port | 22; changing it reduces noise, without protecting anything more |

## Reading the log

Savalou has only been online for a few hours. What has happened on its port 22 in that time? sshd's log tells you. On Debian 13 there's no longer a `/var/log/auth.log` file by default: everything is in the systemd journal.

@labo ssh vue=coupe node=savalou titre="What the robots leave behind"
savalou: journalctl -u ssh -n 25 => the SSH server's last lines
savalou: journalctl -u ssh | grep 'Invalid user' => the accounts asked for that don't exist
savalou: journalctl -u ssh | grep -c 'Failed password' => how many passwords were refused

Each attempt leaves several lines, all marked with the same number in square brackets. Since OpenSSH 9.8, each connection is handled by a separate process, `sshd-session`, and that number is the process's. You just follow it to reconstruct a connection's story:

- `Invalid user oracle from 198.51.100.23`: someone asked for an account that doesn't exist here. The names tried say a lot: `root`, `admin`, `ubuntu`, `test`, `oracle`, `postgres`, `pi`… these are the accounts found by default on common systems or software.
- `pam_unix(sshd:auth): authentication failure`: PAM, the system that checks passwords on Linux, records the failure and the source address (`rhost`).
- `Failed password for root from …`: refusal. For `root`, refusal was certain anyway, since root was never allowed in with a password.
- `Connection closed by … [preauth]`: the client hangs up before being authenticated.
- A line `client sent invalid protocol identifier "GET / HTTP/1.1"`: a program spoke HTTP to port 22. A scanner going round the ports, no doubt.

Dozens of lines like this in a few hours are the norm for any machine exposed on the Internet. It's not a targeted attack against Edem: these are robots sweeping every address, hoping to hit a weak password. Since Savalou now only accepts keys, this noise has become harmless. It clutters the log, but it can no longer succeed.

By contrast, a successful connection looks like this: `Accepted publickey for admin from 82.238.22.47 port 43075 ssh2: ED25519 SHA256:2oiZ…`. The log records the fingerprint of the key used. When several people share an account, that's how you know who got in, and when. And if one day an "Accepted" line comes from an address you don't recognise, that's the time to worry seriously.

cc [Going further against the noise] Several tools read these same lines to react. **fail2ban** counts failures per address and, above a threshold, adds a firewall rule that bans the address for a while. Since version 9.8, sshd itself does something similar: the `PerSourcePenalties` option, on by default, refuses addresses that fail too often for a while. Finally, the firewall can open port 22 only to the team's addresses: you'll learn how in the firewall lesson.

## Tunnels

An SSH connection can carry something other than a shell. It's one of its most useful features, and the least known to beginners.

On Savalou, the little market application runs behind port 8000, but it only listens on `127.0.0.1`: only the machine itself can talk to it. That's deliberate, since the application doesn't need to be exposed directly on the Internet (in the Web lesson, Apache relayed it). Yet Edem would like to try it from his laptop, without opening anything. Here again, the key is already in place:

@labo ssh opt=cle vue=reseau node=edem titre="A tunnel to the application"
edem: curl -s http://127.0.0.1:8000/api/produits => nothing: on the laptop, nobody listens on this port
edem: ssh -f -N -L 8000:127.0.0.1:8000 admin@savalou.reseau.fr => the tunnel, in the background
edem: ss -tlnp => it's ssh that's now listening on 127.0.0.1:8000
edem: curl -s http://127.0.0.1:8000/api/produits => the product list, from Savalou through the tunnel

Read `-L 8000:127.0.0.1:8000` from left to right: "listen on my port 8000; whatever arrives there, send it to Savalou, which will deliver it to **its own** 127.0.0.1, port 8000". The second `127.0.0.1` is interpreted by the server, not by your machine: it's the number one source of confusion with tunnels. `-N` tells ssh not to run any command, and `-f` to go into the background once connected.

In the Step by step view, follow a request. curl talks to ssh on the laptop; ssh puts the request into the encrypted channel; on Savalou, sshd takes it out and opens a connection to 127.0.0.1:8000. The application thinks it's talking to the machine itself. On the Internet, all you see is one more SSH connection.

The same principle exists in the other direction with `-R`, which opens a port on the server and leads it back to you, for example to show a colleague an application running on your laptop. And `-D` turns ssh into a small SOCKS relay, through which a browser can send all its connections. These possibilities are powerful, and they also make it possible to get round a network's rules. An administrator can turn them off with `AllowTcpForwarding no`: a tunnel opened without saying so isn't a good idea at work.

### Hopping through a server

The hosting company has also set up **Lokossa** for Edem: the backup machine. It only has a private address, `10.0.0.2`, on a network that only links it to Savalou. From the Internet, it can't be reached. It can only be reached by going through Savalou, which plays the role of **bastion**: the single, well-guarded way in.

@labo ssh opt=cle vue=reseau node=edem titre="Reaching Lokossa through Savalou"
edem: ssh admin@10.0.0.2 => a private address: the Internet doesn't know how to route it
edem: ssh -J admin@savalou.reseau.fr admin@lokossa => two connections, one inside the other; type hostname, then exit
edem: ssh -J admin@savalou.reseau.fr admin@lokossa ls /var/backups/marche => a single command, on Lokossa

With `-J` (*ProxyJump*), ssh first connects to Savalou, then asks it to open a channel to Lokossa, port 22. A second, complete SSH connection goes through that channel: checking Lokossa's key, authentication, end-to-end encryption. Savalou relays bytes it can't read. Notice too that the name `lokossa` is translated by Savalou, thanks to its `/etc/hosts` file, and not by your laptop, which has never heard of it.

After typing these options a few times, you end up writing them once and for all in `~/.ssh/config`:

@labo ssh opt=cle vue=coupe node=edem titre="Shortcuts in ~/.ssh/config"
edem: mkdir -p ~/.ssh => the folder, if it doesn't exist yet
edem: printf 'Host savalou\n    HostName savalou.reseau.fr\n    User admin\n\nHost lokossa\n    User admin\n    ProxyJump savalou\n' >> ~/.ssh/config => two Host blocks
edem: cat ~/.ssh/config => read it back
edem: ssh lokossa hostname => the hop, the account, the real name: everything is worked out from the file

As with sshd, the first value found wins. So the most specific blocks go at the top, and any `Host *` block for shared settings right at the bottom.

## Copying files

To send a file to the server, or bring one back, the simplest command is `scp`. It's written like `cp`, with `machine:` in front of the remote path.

@labo ssh opt=cle vue=coupe node=edem titre="Sending and fetching"
edem: echo "Liste des fournisseurs de gari" > fournisseurs.txt => a small file to send (a list of gari suppliers)
edem: scp fournisseurs.txt admin@savalou.reseau.fr: => to admin's home folder (nothing after the colon)
edem: scp fournisseurs.txt admin@savalou.reseau.fr:/var/www/ => refused: admin isn't allowed to write there
edem: scp admin@savalou.reseau.fr:/etc/hostname . => the other way: from the server to the laptop

The command imitates the old `rcp` from the 1980s, but the inside has changed. Since OpenSSH 9.0, scp uses the **SFTP** protocol under the hood, safer than rcp's old protocol. For bigger or repeated copies (backing up a folder every night, for example), you use `rsync`, which also goes through SSH and only sends what has changed. And scp's capital `-P` option sets the port, where ssh uses a lower-case `-p`: a historical inconsistency that catches everyone out at least once.

## Your turn

@tp cles

## Key points

- SSH encrypts everything from the start, and is used for much more than opening a shell: commands, copies, tunnels, hops.
- The host key proves the server's identity. On the first connection, you check its fingerprint another way; after that, `known_hosts` remembers it. A "HAS CHANGED" alert gets checked, not lightly deleted.
- You log in with an Ed25519 key protected by a passphrase. The private key never leaves your machine; the public one goes into `~/.ssh/authorized_keys` on the server.
- For sshd, the first value read wins, and `sshd_config.d/` is read first. `sshd -t` before restarting, `sshd -T` to see the truth.
- Once the keys are in place: `PasswordAuthentication no`, `PermitRootLogin no`. The robots' noise in the log then becomes harmless.
- `-L` brings to you a service that only listens on the server; `-J` goes through a bastion to a private machine.

## Project

@quiz
? Edem connects to a new server for the first time, and ssh shows a fingerprint. What should he do?
- Answer yes: the connection is encrypted, so it's safe
+ Compare this fingerprint with one obtained through another channel, for example the hosting company's console
- Delete ~/.ssh/known_hosts and try again
= Encryption is useless if you're encrypting for an impostor. Only a fingerprint obtained another way tells you you're talking to the right machine.
? Which part of the key pair goes to the server with ssh-copy-id?
+ The public key, appended to ~/.ssh/authorized_keys
- The private key, so the server can recognise you
- Both, in separate files
= The private key never leaves your machine. The server only needs the public one to check your signatures.
? Edem added "PasswordAuthentication no" at the end of /etc/ssh/sshd_config, reloaded sshd, and passwords still work. Why?
- The machine needed rebooting
+ A file in sshd_config.d/, read earlier, says "yes", and the first value read wins
- The option only applies to new accounts
= Include is at the top of sshd_config: the files in sshd_config.d/ come first. sshd -T shows the value actually applied.
? In the log, dozens of lines "Invalid user test from …" appear every hour. What does that mean?
- Someone has stolen Edem's password
+ Robots are trying common accounts on every address on the Internet
- The DNS server is badly configured
= It's the background noise of any exposed machine. With key-only authentication, these attempts can't succeed.
? What does ssh -L 8000:127.0.0.1:8000 admin@savalou.reseau.fr do?
+ It listens on the laptop's port 8000 and leads the connections to port 8000 on Savalou itself
- It opens Savalou's port 8000 to the whole Internet
- It copies Savalou's application to the laptop
= The second 127.0.0.1 is interpreted by the server. Nothing is opened on the Internet: everything goes through the SSH connection.
? Lokossa only has a private address, reachable only from Savalou. Which command gets you in from the laptop?
- ssh admin@10.0.0.2 -p 2222
+ ssh -J admin@savalou.reseau.fr admin@lokossa
- ssh -L 22:lokossa:22 admin@lokossa
= -J goes through Savalou: a first connection to the bastion, then a second, encrypted end to end, to Lokossa.

@projet titre="Administering Savalou without touching it" questions=5 tp=cles
