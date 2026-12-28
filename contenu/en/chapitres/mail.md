# Email

résumé: Following an email from end to end: the DNS that points to the right server, the SMTP dialogue you can type yourself, collecting mail over IMAP, then the three checks, SPF, DKIM and DMARC, that unmask an impostor. Almost always.

Ablavi lives in Grand-Popo, between the lagoon and the sea. She has ordered three lengths of pagne cloth from the little market and is waiting for the confirmation. Her address, ablavi@lagune.example, is hosted by a small local mail provider whose server is named after the town: **Grand-Popo**. At the market, it's Fifamè who answers customers. Mail for reseau.fr goes through **Bohicon**, the server mx1.reseau.fr.

Between the two runs a protocol more than forty years old. In 1971, Ray Tomlinson, an engineer at BBN, sent a message from one ARPANET machine to another. He needed a sign to separate the person's name from the machine's. He picked @, which nobody used in a name. In 1982, Jon Postel described **SMTP** (*Simple Mail Transfer Protocol*) in RFC 821. The network then had a few hundred machines, run by universities and laboratories that knew each other. Nobody planned to check who was writing. A server announces its name, the sender's and the recipient's, and is taken at its word.

Yet the first mass advertising message dates from 1978: a DEC salesman invited a few hundred ARPANET researchers to a demonstration, and got a severe telling-off. Today, a good share of the mail in circulation is unwanted, and most online scams start with a message. This lesson also tells how checks were added, layer after layer, to a protocol that had none.

!! [Before you start] You'll need [DNS](#/livre/dns) (MX and TXT records) and [TLS and certificates](#/livre/tls) (STARTTLS, signatures).

## Who does what

An email almost never goes straight from sender to recipient. It passes from hand to hand, like a parcel: you drop it off with a carrier, who hands it to the recipient's post office, where the recipient comes to collect it.

- The **mail client** is used to write and read: Thunderbird, the phone's Mail app, a webmail. It's also called an MUA, for *Mail User Agent*.
- The client hands the message to its domain's **sending server**. That's **submission**, with a password, on port 587 or 465.
- The sending server looks up in DNS who receives mail for the recipient's domain: the **MX** record (*Mail eXchanger*). It contacts it on port 25. That's **relaying**, from one server to another. These servers are called MTAs (*Mail Transfer Agents*): Postfix, Exim, or the big providers' in-house software.
- The receiving server files the message in the recipient's mailbox.
- The recipient **collects** it with their client, over IMAP.

| Step | Who talks to whom | Protocol | Port |
| Submission | the client to its server | SMTP, with password | 587 (STARTTLS) or 465 (TLS from the start) |
| Relay | one server to another | SMTP | 25 |
| Collection | the client to its server | IMAP | 993 (TLS from the start) |

Here, Bohicon plays the market's sending server, and Grand-Popo receives for Ablavi. The animation follows a message from Fifamè to Ablavi's phone. Keep the other two buttons for later.

@anim courrier

So Bohicon's first move is a question to DNS:

@labo mail vue=reseau node=ablavi titre="Who receives whose mail?"
ablavi: dig +short MX lagune.example => the server that receives for lagune.example, preceded by its priority
ablavi: dig +short MX reseau.fr => the one for reseau.fr
ablavi: dig +short A mx.lagune.example => the address to contact

The number in front of the name is a **priority**. A domain can publish several MX records: the one with the smallest number is tried first, then the others if it doesn't answer. Big mail providers publish several so they're never deaf. A domain without an MX isn't necessarily mute: failing that, its A record's address is tried. A domain that wants to receive no mail at all publishes a "null MX", `0 .`, and servers stop insisting.

## Speaking SMTP by hand

SMTP is a readable text dialogue that you can type yourself. The server always starts, with a line beginning with 220. Then the client gives one command at a time and waits for the answer. Here's what Bohicon tells Grand-Popo when Fifamè writes to Ablavi. The lines starting with a number are the server's:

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

Now take Bohicon's place:

@labo mail vue=echelle node=mx1 titre="A letter typed by hand"
mx1: nc -C mx.lagune.example 25 => type the dialogue above, one line at a time, waiting for each answer from the server
lagune: tail -n 18 /var/mail/ablavi => on Grand-Popo: the message as filed in Ablavi's mailbox

The first digit of each answer is enough to follow the conversation: 2, agreed; 3, I'm waiting for the rest; 4, not now, try again later; 5, no, and don't bother insisting. The next three numbers (2.1.5, 5.7.1…) give the reason, for programs. `EHLO` introduces the client, and the server answers with the list of what it can do. It's the "extended" version of SMTP, which appeared in the early 1990s: the old `HELO` only got a hello back.

No accents in the typed text, and that's not laziness. SMTP was born with ASCII. An accented letter in a header has to be encoded (`=?UTF-8?Q?Fifam=C3=A8?=`), and that's the mail programs' job, not yours. Ablavi's mailbox is also missing `Date:` and `Message-Id:`. Real mail software always writes them. Postfix only fills them in for mail created on its own machine, and this message came from outside.

### The envelope and the letter

Look carefully: Ablavi's address appears twice. Once in `RCPT TO`, once in `To:`. The same goes for Fifamè's. That's not duplication, they're two different things.

`MAIL FROM` and `RCPT TO` make up the **envelope**. Servers use it to route the message, then throw it away: once it arrives, the envelope leaves only one trace, the `Return-Path` header. Everything after `DATA` is the **letter**: headers (`From:`, `To:`, `Subject:`), a blank line, then the text. That's what your mail app shows.

Nothing requires the two to match, and that's deliberate. When you blind-copy someone, their address is in the envelope and nowhere in the letter. A mailing list keeps the author's `From:`, but puts its own address in the envelope, to receive errors in their place. The downside is obvious: `From:` is just a line of text, and anyone can write anything in it. The whole end of the lesson revolves around this problem.

ii [Why nc -C?] SMTP ends each line with two characters, <CR><LF>, a legacy of teleprinters. Linux sends only one, <LF>, and for a long time servers tolerated it, each in its own way. At the end of 2023, researchers showed that these small differences made it possible to hide a second message, with a fake sender, inside the first. It was called *SMTP smuggling*. Since version 3.9, Postfix only recognises one end of message, the real one: <CR><LF>.<CR><LF>. The `-C` option makes nc send both characters. Without it, your final dot ends nothing and the server keeps waiting. Try it and see.

## What Postfix does with a message

Fifamè, of course, doesn't write her messages with nc. On Bohicon, the `mail` command is enough, and Postfix does the rest:

@labo mail vue=reseau node=mx1 titre="A message, as Postfix sees it"
mx1: echo "Vos pagnes partent demain." | mail -s "Votre commande" ablavi@lagune.example => Fifamè writes to Ablavi ("Your order": your pagnes ship tomorrow)
mx1: journalctl -u postfix -u opendkim -n 10 => what Postfix and OpenDKIM did with the message
mx1: mailq => the queue

Postfix isn't one program, it's a team. Wietse Venema designed it that way in 1998, at IBM, in response to Sendmail's repeated security holes: several small programs, each with as few rights as possible.

- **pickup** collects the message that `mail` dropped off.
- **cleanup** completes it: it adds `Message-Id`, `Date`, and a `From:` with Fifamè's full name, taken from the machine's list of accounts.
- **OpenDKIM** signs it along the way. It's a *milter*, an outside program to which Postfix shows each message.
- **qmgr**, the queue manager, files the message and hands it to the right delivery agent.
- **smtp** finds lagune.example's MX, opens the connection, switches to TLS and delivers.

The code `46F9FA02EE` (yours will differ) is the message's **queue ID**. It links all the lines that concern it: `journalctl -u postfix | grep 46F9FA02EE` tells its whole story. Look at the end of the `status=sent` line: "queued as 67CE349BD5" is the ID Grand-Popo gave it. When two administrators hunt for a lost message, these are the two codes they exchange.

`delays=0.02/0.01/0.33/0.41` breaks down the time spent: before the queue, in the queue, setting up the connection (DNS, TCP, TLS), then transmitting. And the `status` says how it ended. `sent`: delivered. `deferred`: the other server answered 4xx, or didn't answer at all; the message stays in the queue and Postfix tries again, at longer and longer intervals, for five days by default. `bounced`: permanent refusal (5xx), and a non-delivery notice goes back to the sender. `mailq` shows the queue: empty here, since everything has gone.

## Collecting your mail

The message now sleeps in a file on Grand-Popo, `/var/mail/ablavi`. It still has to be read from the phone.

Long ago, people used POP3: the client downloaded everything and wiped the server. That works with a single computer. With a phone and a laptop, it's hell. IMAP, devised by Mark Crispin in 1986, leaves the mail on the server. Clients only look, sort and mark as "read", and they all see the same thing. That's what nearly every mail service does today.

@labo mail vue=coupe node=ablavi titre="Collecting by hand"
ablavi: nc mx.lagune.example 143 => type "a LOGIN ablavi Lagune2026": Dovecot refuses, and says why; then "b LOGOUT"
ablavi: openssl s_client -connect mx.lagune.example:993 -crlf -quiet => encrypted this time: a LOGIN ablavi Lagune2026, b SELECT INBOX, c FETCH 1:* (FLAGS BODY.PEEK[HEADER.FIELDS (FROM SUBJECT)]), d LOGOUT
ablavi: curl -s imaps://mx.lagune.example/INBOX -u ablavi:Lagune2026 => curl speaks IMAP too

In IMAP, each command carries a tag chosen by the client: `a`, `b`, `c`, or `A001`, it doesn't matter. Lines starting with `*` are information, and the final answer repeats the tag. So the client can send several commands in a row without getting the answers mixed up. `BODY.PEEK` reads without touching: without `.PEEK`, the message would be marked as read.

On port 143, in clear, Dovecot refused the password. But reread its sentence: "If anyone was listening, the password was exposed". The refusal comes too late, the password has already crossed the network. The real protection is a client set never to send anything outside TLS.

ii [STARTTLS or TLS from the start?] On ports 143 and 587, the connection starts in clear, then switches to TLS on request (STARTTLS). Someone on the path can erase the STARTTLS announcement from the server's answer: an overly accommodating client then carries on in clear. Since 2018 (RFC 8314), the ports where TLS starts immediately are therefore recommended: 993 for IMAP and 465 for submission. There's also a modern successor to IMAP, JMAP (2019), which speaks JSON over HTTPS. Few mail services use it yet, but it's gaining ground.

## Sending from home

Ablavi wants to reply. Her phone has to go through Grand-Popo, her server. Let's try two ways, with swaks, the mail administrator's Swiss army knife:

@labo mail vue=echelle node=ablavi titre="Handing over a message, with or without a password"
ablavi: swaks --to fifame@reseau.fr --server mx.lagune.example => on port 25, without identifying yourself
ablavi: swaks --to fifame@reseau.fr --from ablavi@lagune.example --server mx.lagune.example --port 587 --tls --auth PLAIN --auth-user ablavi --auth-password Lagune2026 => on the submission port, encrypted, with the password
ablavi: echo AGFibGF2aQBMYWd1bmUyMDI2 | base64 -d => what the AUTH PLAIN line contained

First try: `454 Relay access denied`. On port 25, Grand-Popo accepts mail *for* lagune.example, from anyone. It refuses to forward a stranger's mail elsewhere. In the 1990s, many servers relayed for everyone. They were called **open relays**, and spammers loved them. Today, an open relay lands on every blacklist within hours.

Second try, on port 587. swaks's arrows change after `STARTTLS`: `->` becomes `~>`, everything is encrypted. Notice that the server only announces `AUTH` once the tunnel is in place. The `AUTH PLAIN` line looks like gibberish. It's just base64, and the third command undoes it without any key: a null byte, the username, a null byte, the password. Once again, it's TLS that protects, not the encoding.

ee ["I'll host my mail at home"] The server will work, but your mail won't get anywhere. Many providers block outgoing port 25 on home connections, because infected computers used it to send spam. And big mail services are wary of residential addresses: they're often on blocklists, and the provider rarely lets you set the reverse DNS. A mail server lives with a hosting company, with a fixed address whose reverse name matches (you saw `mx1.reseau.fr [203.0.113.3]` in the headers).

## Who's allowed to write on behalf of reseau.fr?

`From:` is just a line of text, as we've seen. To guard against this, three mechanisms were added between 2006 and 2015. All of them publish their rules in the sending domain's DNS. The receiving server checks them.

@labo mail vue=coupe node=ablavi titre="What reseau.fr publishes"
ablavi: dig +short TXT reseau.fr => SPF: who's allowed to send
ablavi: dig +short TXT 2026._domainkey.reseau.fr => DKIM: the public key, filed under the selector "2026"
ablavi: dig +short TXT _dmarc.reseau.fr => DMARC: the rule to apply, and where to send reports

### SPF: the list of authorised machines

`v=spf1 mx -all` reads from left to right: reseau.fr's MX servers are allowed to send its mail, and nobody else (`-all`). You can also list addresses (`ip4:203.0.113.0/24`) or include a provider's list (`include:` followed by the domain of the company that sends the newsletters). With `~all`, refusal becomes a mere warning.

SPF has two weaknesses. It checks the domain of the **envelope** (`MAIL FROM`), not the `From:` the recipient reads. And it breaks as soon as a message is forwarded: if Ablavi forwards her mail to another mail service, that service will see Grand-Popo arrive, which isn't a reseau.fr server.

### DKIM: a signature in the message

Bohicon signs every outgoing message with a private key, and the public key waits in DNS, under `2026._domainkey.reseau.fr`. The "2026" is the **selector**. It lets you have several keys at once and change them without breaking anything. You saw the signature in Ablavi's mailbox, in the `DKIM-Signature` header:

- `d=reseau.fr` and `s=2026` say where to look for the key;
- `h=From:To:Subject:Date:Message-Id` lists the signed headers;
- `bh=` is the fingerprint of the message text;
- `b=` is the signature itself.

If anyone changes a single word of the text, or the subject, verification fails. DKIM survives forwarding, as long as nobody touches the message. Mailing lists that add "[list]" to the subject do break it.

### DMARC: tying it all to the From

SPF and DKIM each check *a* domain, but not necessarily the one the reader sees. DMARC asks the question that really matters: did SPF or DKIM succeed **for the From's domain**? That's called **alignment**. It also says what to do on failure: `p=none` (do nothing, just watch), `p=quarantine` (file as spam) or `p=reject` (refuse). Finally, `rua=` gives an address where mail services all over the world send a report every day: "here are the machines that sent mail in your name". These reports are how you discover the old forgotten server still sending invoices, before moving to `p=reject`.

Long optional, these settings have become mandatory for bulk senders: since February 2024, Gmail and Yahoo require SPF, DKIM and a DMARC record from senders who send them more than 5,000 messages a day, and Microsoft followed in 2025.

### Putting the defence to the test

Grand-Popo applies these rules. Let's check from Ablavi's phone, by writing to Ablavi herself, but in the market's name. It's a test on her own mailbox, in a practice network; elsewhere, on someone else's mailbox, it would be impersonation.

@labo mail vue=echelle node=ablavi titre="Pretending to be the market… and failing"
ablavi: swaks --to ablavi@lagune.example --from commandes@reseau.fr --server mx.lagune.example => an envelope in reseau.fr's name, sent from a home connection
ablavi: swaks --to ablavi@lagune.example --server mx.lagune.example --header "From: Le petit marché <commandes@reseau.fr>" => the envelope no longer mentions reseau.fr: only the From claims it
lagune: journalctl -u postfix -u opendmarc -n 12 => on Grand-Popo: both refusals, seen from the inside

Two refusals, at two different moments. The first comes right at `RCPT TO`, with code 5.7.23: the envelope claims to be from reseau.fr, and SPF knows that 82.238.22.47 isn't one of its machines. The second passes SPF, since the envelope mentions a domain that publishes nothing. It also gets past `DATA`, but once the message has been read, OpenDMARC sees that no check concerns reseau.fr, whose policy says `p=reject`. Refused, code 5.7.1.

Both refusals happen during the conversation, and that matters. The sender finds out immediately, and Grand-Popo doesn't have to send an error notice back to an address that was fake anyway.

cc [A policy doesn't enforce itself] `p=reject` is a request, not an order. It's the receiving server that decides. OpenDMARC, with its default settings, just adds its verdict to the headers and lets the message through. Grand-Popo's administrator set `RejectFailures true` in `/etc/opendmarc.conf` so that it really refuses. Some big mail services, for their part, file as spam what the rule asked them to reject.

## Reading headers

Each server passed through adds a `Received:` line **above** the others. So headers are read from bottom to top, in the order of the journey. Fifamè's message, as Grand-Popo filed it, tells this story, starting from the bottom:

```
Return-Path: <fifame@reseau.fr>                        ← the envelope, recorded on arrival
Authentication-Results: mx.lagune.example; dmarc=pass (p=reject dis=none) header.from=reseau.fr
Authentication-Results: mx.lagune.example;
	dkim=pass (256-bit key; unprotected) header.d=reseau.fr (…)
Received-SPF: Pass (mailfrom) identity=mailfrom; client-ip=203.0.113.3; (…)
Received: from mx1.reseau.fr (mx1.reseau.fr [203.0.113.3])  ← Grand-Popo receives from Bohicon
	(using TLSv1.3 with cipher TLS_AES_256_GCM_SHA384 (256/256 bits) (…)
	by mx.lagune.example (Postfix) with ESMTPS id 67CE349BD5 (…)
DKIM-Signature: v=1; a=ed25519-sha256; c=relaxed/simple; d=reseau.fr; (…)
Received: by mx1.reseau.fr (Postfix, from userid 1001)  ← at the very bottom: Fifamè hands over the message
From: Fifamè Hounkpè <fifame@reseau.fr>
```

One rule is worth its weight in gold: only believe what your own servers wrote. The top lines come from Grand-Popo, they're reliable. Everything below could have been written by the sender, including fake `Received:` lines to muddy the trail. That's why `Authentication-Results` starts with the name of the server that checked, `mx.lagune.example`. A serious mail service deletes any `Authentication-Results` arriving ready-made from outside.

This morning, Ablavi received two messages from her bank. Or so it seems:

@labo mail vue=coupe node=ablavi titre="The bank, twice"
ablavi: curl -s 'imaps://mx.lagune.example/INBOX;UID=1;SECTION=HEADER' -u ablavi:Lagune2026 => the monthly statement, arrived at 06:58
ablavi: curl -s 'imaps://mx.lagune.example/INBOX;UID=2' -u ablavi:Lagune2026 => the "urgent" message from 08:41, in full
lagune: journalctl -u postfix -u opendmarc | grep -i dmarc => on Grand-Popo: DMARC's decisions since this morning

The first is genuine. SPF, DKIM and DMARC say `pass` for banque.example, and the message comes from 203.0.113.7, whose reverse name really is banque.example.

The second says `pass` everywhere too. Read the rest of each line: `header.from=banque-exemple.fr`. The domain isn't the bank's, it looks like it. The rest confirms it:

- the sending server has no reverse name (`unknown [192.0.2.66]`);
- the display name, "Banque Exemple - Service Sécurité", is free text, like the rest;
- `Reply-To` sends replies to a free webmail service that has nothing to do with a bank;
- the text rushes you ("within 24 hours"), threatens ("suspension") and gives a link to a site that isn't the bank's.

Grand-Popo's log tells the start of the story. At 07:35, the same machine, 192.0.2.66, tried with `From: banque.example`. DMARC refused it, and Ablavi never knew anything about it. An hour later, the crook changed tactics: they bought a lookalike domain and set it up properly. Replay the animation from the start with "An impostor", then "A lookalike": that's exactly what happened that morning.

xx [Everything says "pass", and it's a fake] SPF, DKIM and DMARC answer a single question: which domain sent this message? Never this one: is that domain honest? A domain name costs a few euros, and nothing stops a crook from setting it up as well as a bank does. Against the lookalike, the reader is the last line of defence. Read the address, not the display name. Compare the domain letter by letter. Be wary of urgency. And never follow the link in a message asking you to "confirm your identity": open the bank's site or app yourself, as usual.

cc [Going further] Between servers, STARTTLS is opportunistic: if the other side doesn't announce it, or if someone erases the announcement, the message goes in clear. **MTA-STS** (2018) lets a domain publish, over HTTPS, "these are my MX servers, and TLS is mandatory". **DANE** does the same in DNS, signed with DNSSEC. **ARC** (2019) lets mailing lists and forwarders record what they checked before modifying a message. **BIMI** shows a brand's logo next to its authenticated messages, provided its DMARC is set to `quarantine` or `reject`. Finally, our DKIM key is of type Ed25519 (RFC 8463), short and modern. Not every recipient can verify it yet: in practice, messages are signed twice, with a 2048-bit RSA key and an Ed25519 key.

## Your turn

At the market, the application that takes orders runs on Allada, and sends the confirmations itself. For a few days, some customers haven't been receiving them. It's up to you to work out why, and to fix it without weakening reseau.fr's protection.

@tp courrier

## Key points

- An email changes hands several times: submission with a password (587 or 465), relaying between servers (25), collection over IMAP (993). The domain's MX points to the receiving server.
- SMTP is a text dialogue. The envelope (`MAIL FROM`, `RCPT TO`) guides the transport, the letter (`From:`, `To:`) is what the recipient reads. Nothing requires the two to match.
- In Postfix's log, the queue ID links all the steps of a message. `sent`, `deferred` or `bounced` says how it ended.
- SPF lists the machines allowed to send. DKIM signs the message. DMARC requires one of the two to succeed for the From's domain, and says what to do otherwise.
- Headers are read from bottom to top, and you only believe those your own servers wrote.
- Three `pass` results prove where a message comes from, not that it's honest. Always look at the domain.

## Check yourself

@quiz
? How does Bohicon know which server to take a message for ablavi@lagune.example to?
- It reads the message's To: header, which contains the server's IP address
+ It asks DNS for lagune.example's MX record
- It sends the message to every server it knows
= The MX names the server or servers that receive a domain's mail, with a priority. Without an MX, the domain's own address is used as a fallback.
? A message has the envelope MAIL FROM:<rebonds@envois.example> and the header From: info@banque.example. Which address does Ablavi see as the sender in her mail app?
+ info@banque.example
- rebonds@envois.example
- Both, one under the other
= The mail app shows the letter's From:. The envelope only leaves a discreet trace, the Return-Path header. DMARC exists precisely to tie the checks to the From:.
? In Bohicon's log, a message shows "status=deferred (connect to mx.lagune.example[198.51.100.25]:25: Connection timed out)". What will Postfix do?
- Immediately send a non-delivery notice back to the sender
+ Keep the message in its queue and try again, at longer and longer intervals, for several days
- Delete the message
= deferred is a temporary failure. Postfix tries again for five days by default, and only sends a notice to the sender at the end of that time.
? Why does Ablavi send her mail on port 587 (or 465) rather than port 25?
- Port 25 is slower
+ Submission requires her password and TLS, whereas port 25 is for server-to-server traffic, without identification
- Port 587 doesn't go through DNS
= On port 25, Grand-Popo only accepts mail addressed to lagune.example. To send elsewhere you have to prove who you are, and many providers block outgoing port 25 for home users anyway.
? reseau.fr publishes "v=spf1 mx -all". Allada (203.0.113.8), which isn't an MX for reseau.fr, itself carries a message from commandes@reseau.fr to Grand-Popo. What does SPF answer?
- pass, since the message is properly signed by the market
+ fail, since only reseau.fr's MX servers are allowed to send in its name
- none, since SPF only concerns home users
= -all means "nobody else". Either route Allada's mail through Bohicon, or add Allada to the SPF rule. The first solution is often the cleanest.
? Ablavi's "urgent" message shows SPF pass, DKIM pass and DMARC pass. What does that prove?
- That the message really comes from her bank
+ That it really was sent by the domain banque-exemple.fr, and nothing more
- That the link it contains is safe
= The checks authenticate a domain, not an intention. Anyone can buy a lookalike domain and set it up correctly: it's the address you have to read.

## Level 4 project: the reseau.fr shop

This level took you through the services that everything on the Internet depends on: an address obtained by DHCP, a name translated by DNS, a page served over HTTP and protected by TLS, a machine administered over SSH, a message carried by SMTP. The project puts them end to end, like a real launch.

The little market opens its online shop on Monday, at boutique.reseau.fr. The announcement will go out by email that same morning. Before then, you need to:

1. publish the name in the reseau.fr zone, which is signed;
2. make the site answer to this new name, over HTTPS, with a certificate covering both names;
3. send the announcement from Allada without weakening SPF or DMARC, and make sure replies end up somewhere;
4. check everything from outside, as a wary customer would.

This time, the instructions give the goal, not the commands. The hints are there if you get stuck, and each step refers back to the lesson where you learnt it.

@tp lancement

@projet titre="Hosting reseau.fr from end to end" questions=5 tp=courrier,lancement
