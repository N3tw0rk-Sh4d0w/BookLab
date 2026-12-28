# DNS

résumé: The Internet's directory. How a name like www.reseau.fr becomes an address, from the root down to the authoritative server. The records in a zone (A, AAAA, CNAME, MX, NS, TXT, CAA, HTTPS…), the cache and its TTL, then your own zone, with a primary and a secondary server.

At Dantokpa market, nobody asks the way to "stall number 4,172". You ask for Maman Rékya's fabric shop, and someone takes you there. The Internet works the same way. Machines find each other by numbers, but you type a name. In between sits a discreet service that does the translation billions of times a day: **DNS**, the *Domain Name System*.

A single web page often needs about ten lookups, between the site itself, its images stored elsewhere, its fonts and its analytics. The day DNS fails, the cable is fine, the Wi-Fi is fine, and yet nothing opens. Administrators have turned it into a little haiku: "It's not DNS. There's no way it's DNS. It was DNS."

!! [Before you start] You need to know what UDP and TCP are (lesson [Ports, UDP and TCP](#/livre/couche4)), and how your machine gets the address of its DNS server (lesson [DHCP](#/livre/dhcp)).

## Before DNS, a single file

In the early 1970s, the Internet's ancestor had a few hundred machines. Their names fitted in a single text file, HOSTS.TXT, kept up to date by SRI, a Californian research institute. Every site downloaded it regularly. To add a machine, you sent a letter and waited for the next version.

That couldn't last: the file kept growing, the downloads overloaded the server, and two people sometimes picked the same name. In 1983, Paul Mockapetris proposed another idea. No more central file: a **tree** of names, with each branch managed by its owner, on its own servers. The final rules came out in 1987, in RFCs 1034 and 1035. They still apply.

The old file hasn't disappeared, though. Every machine keeps a local version: **/etc/hosts** on Linux and macOS, `C:\Windows\System32\drivers\etc\hosts` on Windows. The system reads it **before** asking DNS anything at all.

Before going to see the servers, let's look at what happens inside your own PC when a program hands it a name:

@labo maison vue=coupe node=moi titre="Where your PC looks for a name"
moi: cat /etc/hosts => the old file, still read first
moi: cat /etc/nsswitch.conf => the lookup order: files, then DNS
moi: cat /etc/resolv.conf => the DNS server to ask, given by the router
moi: getent hosts localhost => found in the file: no packet leaves
moi: getent hosts www.reseau.fr => not in the file: DNS had to be asked

ii [dig or getent?] `dig` queries a DNS server directly: it ignores the hosts file. `getent hosts`, on the other hand, takes the same path as `ping`, `curl` or your browser. If a program "can't find" a name that `dig` finds, look at the hosts file first: someone may have left an old line there.

## A tree of names

A domain name is read **from right to left**, from the most general to the most specific. Each piece between two dots is called a **label**. On the far right there's an invisible label: the **root**, written as a single dot.

@bande www:7 | reseau:4 | fr:3 | . (the root):1

- The **root** knows all the extensions.
- The **extensions**, or TLDs (*Top Level Domains*), make up the first level. There are country extensions (.bj, .fr, .sn, .ca), generic extensions (.com, .org, .net) and, since 2013, hundreds of new ones (.africa, .paris, .shop, .dev). There are about 1,500 in all.
- Next come the **domains** that people register: reseau.fr, wikipedia.org.
- And finally the names the owner freely creates inside their domain: www.reseau.fr, mail.reseau.fr, or even test.labo.reseau.fr.

A name written out in full, all the way to the root, is called an **FQDN** (*Fully Qualified Domain Name*): `www.reseau.fr.`, with the final dot. Your browser hides it, but it's always there. In DNS configuration files, that dot matters enormously: you'll see why further on.

Click a machine at the bottom of the tree to trace its name back up to the root:

@anim arbredns

Capitals don't matter: WWW.Reseau.FR and www.reseau.fr are the same name. A label can't exceed 63 characters, and a full name 253. What about accented letters? You've been able to register café.fr since 2003, but DNS itself only knows unaccented letters, digits and the hyphen. So the name travels in disguise, in a form called *punycode*: `xn--caf-dma.fr`. Your browser puts the disguise on and takes it off without telling you.

### Delegation: everyone in their own house

DNS rests on **delegation**. No server knows the whole tree. Each one knows its own level, and knows who to hand the level below to.

- The **root** servers don't know where www.reseau.fr is. They only know which servers handle .fr.
- The **.fr** servers don't know www.reseau.fr either. They only know which servers handle reseau.fr.
- The **reseau.fr** servers do know the answer. They are said to be **authoritative** for reseau.fr.

The part of the tree a server is in charge of is called a **zone**. .fr delegates the reseau.fr zone to its owners, who can in turn delegate labo.reseau.fr to someone else.

Who manages what, in real life?

| Role | Who | What it does |
| --- | --- | --- |
| The root | IANA, part of ICANN | keeps the list of extensions and their servers |
| The root servers | 12 organisations | 13 names, from a.root-servers.net to m.root-servers.net, and more than 1,900 copies spread around the planet |
| A registry | Afnic for .fr, Verisign for .com, a national registry for .bj | keeps the list of domains under its extension |
| A registrar | OVHcloud, Gandi, Namecheap… | rents you a domain and passes your DNS servers on to the registry |
| You | the registrant | manage your zone, yourself or with a hosting company |

ii [13 names, but hundreds of servers] Why only 13 names? So that the list fits in a single small UDP response, as the early rules required. Each of those names is in fact served by dozens of machines around the world, sharing the same IP address. Routers send your question to the nearest one: that's **anycast**. There's probably a copy of a root server a few hundred kilometres from where you are.

## Resolution, step by step

A DNS question passes through several hands. Here's who does what in our lab:

| Role | In the lab | What it does |
| --- | --- | --- |
| The client | My PC | asks a single question and waits for the complete answer |
| The relay | Sô, the router | keeps recent answers and passes the rest on |
| The resolver | Parakou, the Internet provider's DNS | does all the searching |
| The authoritative servers | Abomey (root), Porto-Novo (.fr), Djougou (reseau.fr) | each answer for their own level |

The client and the resolver don't work the same way:

- your PC sends a **recursive** question: "find me the answer, I don't care how". It sends it, then waits;
- the resolver asks **iterative** questions: it queries the root, which sends it on to .fr, which sends it on to reseau.fr. Each server answers "I don't know, but go and look over there". That answer is called a **referral**.

Run the same question twice, and look at the Timeline view. The first time, the resolver makes the whole journey. The second time, the router answers straight away: it had kept the answer. Finally, `+trace` asks dig to make the journey itself, step by step:

@labo maison vue=echelle node=moi titre="The resolver does all the work"
moi: dig www.reseau.fr => first time: root, .fr, reseau.fr, then back
moi: dig www.reseau.fr => second time: the router answers from memory
moi: dig +trace www.reseau.fr => dig makes the journey itself

Compare the times shown on the "Query time" line. The cache isn't a small bonus: it's what makes DNS bearable. Without it, the root servers would get every question from every Internet user.

### By hand, from server to server

Now let's do the resolver's job, one question at a time. The `+norec` option tells the server: "don't search for me, just answer with what you know". Start with the root (198.41.0.4), then follow the referrals:

@labo maison vue=echelle node=moi titre="Three servers, three answers"
moi: dig @198.41.0.4 www.reseau.fr +norec => the root: "ask .fr"
moi: dig @194.0.9.1 www.reseau.fr +norec => .fr: "ask ns1 or ns2.reseau.fr"
moi: dig @203.0.113.1 www.reseau.fr +norec => ns1.reseau.fr: the answer, with the aa flag

The first two answers have an empty ANSWER section. What they say is filed under AUTHORITY: the names of the next level's servers, as NS records.

Just below, the ADDITIONAL section gives their addresses. This avoids a real headache: to reach ns1.reseau.fr you'd need to know its address, so you'd have to ask… ns1.reseau.fr. These addresses supplied in advance are called **glue records**, and the name fits well.

Finally, look at the flags. Only the third answer carries **aa** (*authoritative answer*): it comes from the server that really manages reseau.fr. Your router and your provider never set this flag, since they answer with what they have in memory.

?? Why does the root answer so fast, when it gets questions from the whole world?

Because it has almost nothing to do. Its zone is tiny, and it never searches for anyone. Above all, resolvers hardly ever query it: they keep the list of .fr or .com servers in their cache for two days.

## The records in a zone

A zone is a set of entries, the **records** (*resource records*, or RRs). Each record has a name, a lifetime (the TTL), a class (almost always IN, for Internet), a type and some data. Here are the types you'll meet every day, with those of reseau.fr:

| Type | What it says | Example in reseau.fr |
| --- | --- | --- |
| A | a name's IPv4 address | www → 203.0.113.6 |
| AAAA | a name's IPv6 address | www → 2001:db8:113::6 |
| CNAME | "this name is an alias of that other one" | blog → www.reseau.fr. |
| MX | the servers that receive mail, with a priority | 10 mx1.reseau.fr., 20 mx2.reseau.fr. |
| NS | the servers that are authoritative for the zone | ns1.reseau.fr., ns2.reseau.fr. |
| SOA | the zone's identity card | primary server, contact, serial number, timers |
| TXT | free text | the mail SPF rule, proofs of ownership |
| CAA | the authorities allowed to issue a certificate | 0 issue "letsencrypt.org" |
| HTTPS | how to reach the site over HTTPS, HTTP versions included | 1 . alpn="h3,h2" |
| PTR | the name of an address (reverse lookup) | 203.0.113.6 → www.reseau.fr. |

There are others: **SRV** says which machine and port to find a service on (SIP telephony and Matrix use it), and **DS**, **DNSKEY** and **RRSIG** are used to sign zones (lesson [Encrypted and signed DNS](#/livre/dns-securite)).

Query all the records of reseau.fr. `+short` keeps only the data, which is handy for reading quickly or in a script:

@labo maison vue=coupe node=moi titre="All the records of reseau.fr"
moi: dig +short NS reseau.fr => who is authoritative
moi: dig +short MX reseau.fr => who receives the mail
moi: dig +short AAAA www.reseau.fr => the site's IPv6 address
moi: dig +short blog.reseau.fr => an alias, then the address of its real name
moi: dig +short TXT reseau.fr => the SPF rule
moi: dig +short TXT _dmarc.reseau.fr => the DMARC policy
moi: dig +short CAA reseau.fr => who can issue a certificate
moi: dig +short HTTPS www.reseau.fr => HTTP/3 announced before even connecting
moi: dig SOA reseau.fr +short => the zone's identity card
moi: dig -x 203.0.113.6 +short => from the address to the name

MX often surprises people: it gives a name, not an address. The server writing to you will still have to ask for mx1.reseau.fr's address. The number in front is a priority, and the smallest wins. mx2 is only there for the days when mx1 doesn't answer.

CNAME, for its part, is jealous. A name that is an alias can't carry anything else, neither MX nor TXT. That's why you can't put a CNAME on plain reseau.fr: that name already carries the SOA and the NS records. Many hosting companies offer a home-made fake type to get round the ban, which they call ALIAS or ANAME depending on the case.

TXT records are used for a bit of everything. Those of reseau.fr defend mail against impostors (SPF, DMARC and a DKIM key), and the mail lesson is devoted to them. The day an online service asks you to "add a TXT record to verify your domain", you'll know where to put it.

The HTTPS record dates from 2023. It tells the browser, before even connecting, that the site speaks HTTP/3. The browser then tries QUIC directly, instead of going through TCP first (see the lesson [QUIC and HTTP/3](#/livre/quic)).

### Reverse lookup

To go from an address to a name, DNS uses a trick: the address becomes a name, filed under a special domain, **in-addr.arpa**. The bytes are written backwards, so that the most general part is on the right, as in any domain name. 203.0.113.6 becomes `6.113.0.203.in-addr.arpa`, and the record that answers for it is of type **PTR**. In IPv6, the domain is called ip6.arpa, and the address is cut up hex digit by hex digit: 32 labels!

Who manages these zones? Not the owner of the name, but the owner of **the address**: your hosting company or your Internet provider. So you can't freely choose the reverse name of your home router, which is why traceroute shows names like client-47.fai.example. Mail servers care about it: a sender without a consistent reverse name is quickly marked as spam.

## The cache and the TTL

Each record carries a **TTL** (*Time To Live*), in seconds. It's how long a resolver is allowed to keep it in memory without asking again. In reseau.fr it's 86,400 seconds, or 24 hours.

Watch it go down. Query the name, wait 30 seconds, do it again: the router answers from memory, with a TTL shortened by that much. Then ask for a name that doesn't exist:

@labo maison vue=echelle node=moi titre="The cache countdown"
moi: dig www.reseau.fr +noall +answer => the fresh answer, full TTL
moi: sleep 30 => wait 30 seconds
moi: dig www.reseau.fr +noall +answer => same answer, 30 seconds less
moi: dig nexistepas.reseau.fr => NXDOMAIN, along with the zone's SOA

A "this name doesn't exist" is cached too. That's the **negative cache**. Its duration is given by the last number in the SOA (86,400 s here). A classic consequence: you type a name before creating it, then create it, and your resolver keeps insisting it doesn't exist.

The cache isn't in just one place. There's one at every level: your browser, your system, your router, the provider's resolver. Windows shows its own with `ipconfig /displaydns`. Note that `nslookup` doesn't use it: it always queries the server directly. To fill Windows' cache, you have to go through an ordinary program, such as ping:

@labo maison vue=coupe node=win titre="Windows' cache"
win: ping -n 1 www.reseau.fr => ping asks the system for the name, and the system keeps it
win: ipconfig /displaydns => the cache, with the remaining TTL
win: ipconfig /flushdns => forget everything

ee ["DNS propagation" doesn't exist] After a change, you often hear "you have to wait for propagation". In reality, nothing propagates. Your server knows the new value that very second. It's the caches all over the world that keep the old one until its TTL runs out. The right method, before moving a site: lower the TTL to 300 seconds two days beforehand, move, then raise it again.

What value should you choose? With a long TTL, your servers get a rest and your visitors save a few milliseconds, but a mistake stays in circulation for a long time. With a short TTL, you can fix things quickly, and your servers answer much more often. In practice you see anything from 5 minutes to a day.

## On the wire: UDP, TCP and response size

DNS listens on **port 53**, over UDP and TCP.

- **UDP** for almost everything: one question, one answer, no connection to open. If the answer doesn't come back, the client asks again, a little later or of another server.
- **TCP** when the answer is too big. Original DNS limited UDP responses to 512 bytes. An extension, **EDNS**, allows larger ones: since 2020, the recommended value has been 1,232 bytes, so that packets are never fragmented. If the response is bigger, the server sends a truncated answer with the **tc** flag, and the client tries again over TCP.
- **TCP** again to copy a whole zone from one server to another: the **zone transfer**, or AXFR.

In our little Internet, ns1.reseau.fr is willing to give its whole zone to anyone. Try it:

@labo maison vue=echelle node=moi titre="The whole zone, in one go"
moi: dig AXFR reseau.fr @203.0.113.1 => the whole zone, over TCP

!! [Close that door] A zone transfer open to everyone hands out the complete list of your machines, including the ones you'd rather keep quiet (vpn, admin, backup…). In BIND, restrict it to your secondary servers with `allow-transfer { 203.0.113.2; };`.

## Hosting your own zone

Now it's your turn to run a zone. The most widespread software for this is called **BIND** (*Berkeley Internet Name Domain*), maintained by ISC since the 1980s. Others do the same job: NSD and Knot DNS, widely used by registries, or PowerDNS, which stores its zones in a database.

A DNS server can do two jobs. It can be **authoritative**, meaning it answers the whole Internet for its own zones. It can also **resolve**, meaning it looks up answers for its clients and keeps them in memory, as Unbound, Knot Resolver or BIND do. It's better to keep the two apart. In particular, an authoritative server mustn't resolve for just anyone. A resolver open to all becomes a weapon for attackers: they send it small questions with a forged source address, and it floods the victim with big answers. In BIND: `recursion no;` on authoritative servers.

### Declaring the zone

After `apt install bind9`, the configuration lives in /etc/bind. Each zone is declared in **named.conf.local**:

```
zone "reseau.fr" {
    type primary;
    file "/etc/bind/db.reseau.fr";
};
```

`primary` (formerly `master`) says this server holds the reference version. On the backup server, you write `type secondary;` (formerly `slave`), followed by `primaries { 192.168.0.1; };`: it copies the zone from the primary.

### Writing the zone

The zone file follows a forty-year-old format that every program understands. Here's the lab's one, with comments:

```
$TTL 604800                         ; default lifetime: 7 days
@   IN  SOA  ns1.reseau.fr. admin.reseau.fr. (
             1        ; serial number
             604800   ; refresh: the secondary checks every 7 days
             86400    ; retry after a failure: 1 day
             2419200  ; expire: the secondary gives up after 28 days without news
             604800 ) ; negative cache duration
    IN  NS   ns1.reseau.fr.
    IN  NS   ns2.reseau.fr.
ns1 IN  A    192.168.0.1
ns2 IN  A    192.168.0.2
www IN  A    192.168.0.6
blog IN CNAME www
```

This file has its traps, and everyone falls into them at least once:

- **The @** means "the name of the zone itself": reseau.fr.
- **A line starting with a space** reuses the name from the previous line. So both NS records belong to reseau.fr.
- **The contact** is written with a dot instead of the @: admin.reseau.fr. means admin@reseau.fr.
- **The final dot** decides everything. A name ending in a dot is complete. A name without a final dot is completed with the zone name. `www` becomes www.reseau.fr., which is fine. But `ns1.reseau.fr`, without the dot, becomes ns1.reseau.fr.reseau.fr.: the most common mistake in the whole history of DNS.
- **The serial number** has to go up with every change. Otherwise the secondary compares the numbers, thinks its copy is up to date, and copies nothing. The habit is to write it as a date: 2026011201 for the first version of 12 January 2026.

Before restarting, always check: `named-checkconf` rereads the configuration, `named-checkzone reseau.fr /etc/bind/db.reseau.fr` rereads the zone and gives the number of the faulty line. Then `systemctl restart bind9`, or `rndc reload` to reload without interrupting the service.

### The secondary server

A domain must have at least two servers, ideally on two different networks: if the only server goes down, your domain disappears from the Internet, mail included. The secondary keeps itself up to date:

1. at startup, then at every refresh interval, it asks the primary for its SOA and compares the serial numbers;
2. if the primary has a higher number, it copies the zone (AXFR, over TCP);
3. so it doesn't have to wait, the primary warns it at every change with a small **NOTIFY** message.

Let's get to work. In this exercise, Djougou becomes ns1, Nikki becomes ns2, and Sèna, the client, checks the result:

@tp dns

ii [And without your own server?] Most domain owners don't run BIND. They fill in their records in their registrar's interface, or with a specialised service. What you've just learnt still holds: the same types, the same TTL, the same SOA, simply presented in a form.

## Who sees your questions?

All the questions you've just asked travelled **in clear**, over UDP. Your Internet provider, the café Wi-Fi and any device along the way can read the list of sites you visit. They can also answer in place of the real server: that's how many site blocks work, and some attacks too.

You can choose a resolver other than your provider's: 1.1.1.1 (Cloudflare), 8.8.8.8 (Google), 9.9.9.9 (Quad9), or a resolver you install yourself. But changing resolver doesn't encrypt anything. For that there's **DoT** and **DoH**, and to guarantee that an answer hasn't been forged, **DNSSEC**. Those are the subjects of the next lesson.

## Key points

- DNS translates names into addresses. The system first reads /etc/hosts, then queries the server in /etc/resolv.conf.
- Names form a tree, read from right to left, from the root. Each level delegates the level below.
- Your machine asks the resolver a recursive question. The resolver asks iterative questions: root, extension, then authoritative servers (aa flag).
- The main records: A, AAAA, CNAME, MX, NS, SOA, TXT, PTR, and the more recent CAA and HTTPS.
- Each answer is cached for its TTL. "Propagation delays" are just caches expiring.
- A zone is described in a file: watch out for the final dot and the serial number.
- A serious domain has at least two servers. The secondary follows the primary thanks to NOTIFY and AXFR.

## Lesson project

Become master of reseau.fr. Complete the exercise, then check that you can read a zone and follow a resolution.

@quiz
? To find www.reseau.fr, a resolver that doesn't know anything yet first asks…
+ a root server
- the reseau.fr server
- the .fr server
= The root refers to .fr, .fr refers to reseau.fr, and reseau.fr gives the answer.
? In the reseau.fr zone, you write "www IN CNAME serveur.reseau.fr", without a final dot. Which name does the alias point to?
- serveur.reseau.fr
+ serveur.reseau.fr.reseau.fr
- None: BIND rejects the line
= Without a final dot, BIND completes the name with the zone's. The line is valid, but the alias points into the void.
? You changed www's address an hour ago. Some visitors still land on the old server. Why?
+ Their resolver keeps the old answer until its TTL runs out
- The change spreads slowly from one server to another
- Your DNS server hasn't reread the zone yet
= Nothing propagates: caches expire. Before a move, lower the TTL in advance.
? A DNS answer carries the aa flag. What does that mean?
+ It comes from a server that is authoritative for that domain
- It was encrypted
- It comes out of the router's cache
= aa = authoritative answer. Answers from a resolver or a router don't have it.
? You add a record to the primary's zone and reload BIND, but the secondary still doesn't know it. What's the most likely thing you forgot?
+ The serial number wasn't increased
- The TTL is too long
- The secondary has no hosts file
= The secondary compares serial numbers. If the primary's hasn't gone up, it keeps its copy.
? Which record gives the servers that receive mail for reseau.fr?
- NS
+ MX
- PTR
= MX for mail, with a priority. NS names the zone's DNS servers, PTR is used for reverse lookup.

@projet titre="Master of reseau.fr" questions=5 tp=dns
