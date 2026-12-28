# Encrypted and signed DNS

résumé: Original DNS speaks in clear and believes everything it's told. DNSSEC lets you check that an answer is genuine, from the root down to the domain. DoT and DoH hide your questions from prying eyes. What each one protects, and what it lets through.

Sèna settles in at the maquis, orders an ice-cold Flag and connects to the Wi-Fi. Her phone immediately asks for a good ten names: her messaging app, her social network, the weather, her bank. Each question goes out in clear, in a small UDP packet. The maquis owner could read all of it, if they felt like it. So could the Internet provider. And that's not the worst of it.

The worst of it is that the DNS of 1987 has no way of checking an answer. It accepts the first one that arrives with the right question number. When DNS was designed, the Internet linked a few universities that trusted one another. Nobody imagined that one day someone would have an interest in lying.

!! [Before you start] You need to have done the [DNS](#/livre/dns) lesson: delegation, records, the resolver. A bit of [TLS](#/livre/tls) helps too, but you can come back to it later.

## Two different problems

People often mix up two questions that have nothing to do with each other.

The first is **secrecy**. Who can read the list of names you ask for? With classic DNS, everyone along the way: the Wi-Fi, the router, the provider, and any router between you and the resolver. That list says a lot about a person. A single question about the site of a hospital, a religion or a political party is sometimes enough.

The second is **authenticity**. Is the answer you receive the one the domain owner published? A false answer can send your browser to a server other than the right one. That's how many site blocks ordered by states or providers work: their resolver simply answers "this name doesn't exist", or gives a different address.

In 2008, the researcher Dan Kaminsky showed that a resolver's cache could even be poisoned remotely, in a few seconds. All the DNS software vendors fixed their programs in secret, then released the fixes on the same day. The fixes make the attack much harder, without making it impossible. Above all, they convinced everyone that a real solution was needed.

Today each problem has its answer. **DNSSEC** deals with authenticity. **DoT** and **DoH** deal with secrecy. One doesn't replace the other: you can have either without the other.

Start by seeing the problem for yourself. Sèna asks for the same name twice. The first question goes in clear, the second over TLS. tcpdump listens on her network card, exactly as any device along the way could:

@labo dnssec vue=echelle node=sena titre="What a snoop sees"
sena: tcpdump -n -c 8 port 53 or port 853 & sleep 0.1; dig +short www.reseau.fr; dig +tls +short @9.9.9.9 www.reseau.fr => in clear on port 53, unreadable on port 853

On the port 53 line you can read "A? www.reseau.fr.", then the answer "A 203.0.113.6". On port 853 you see a connection opening to 9.9.9.9, and then nothing you can make sense of.

## DNSSEC: signing the answers

The idea is the same as for an official document. The zone owner signs each of its records with a **secret key**. They publish the matching **public key** in the zone. Anyone can then check the signature, but nobody else can make one.

DNSSEC adds three record types:

| Type | Where | What it contains |
| --- | --- | --- |
| RRSIG | next to each set of records | the signature, its start and end dates, the key number |
| DNSKEY | at the top of the zone | the zone's public key |
| DS | at the parent | the fingerprint of the child zone's key |

An obvious problem remains. If a liar can make a false answer, they can also make a false key, and sign their false answer with it. How do you know the key for reseau.fr is the right one?

The answer is the **DS** record. It's .fr that publishes the fingerprint of reseau.fr's key, and .fr signs that fingerprint with its own key. To trust .fr's key, you look at the fingerprint published by the root, signed by the root. And the root's key? That one is known in advance. It's written into every validating program, the way you learn a loved one's phone number by heart. It's the **trust anchor**.

The result is a chain, from the root down to the answer:

1. the root's key is known in advance;
2. the root signs the fingerprint of .fr's key;
3. .fr signs the fingerprint of reseau.fr's key;
4. reseau.fr signs the address of www.reseau.fr.

If a single link is missing or doesn't match, the whole chain falls apart.

ii [The key ceremony] The root's secret key is kept in two safes in the United States, on the east coast and the west coast. Several times a year, about ten people from around the world, each with their own smart card, meet to use it during a "ceremony" that is filmed and streamed live. Without a minimum number of them, the safe can't be opened. The current key dates from 2017. A new one, created in 2024, is due to take over.

Let's see this in the lab. Parakou, the provider's resolver, checks signatures. When everything matches, it sets the **ad** flag in its answer. With `+dnssec`, you also see the signature itself. Then `delv` redoes all the work on Sèna's machine, without trusting the resolver:

@labo dnssec vue=echelle node=sena titre="A signed answer, checked twice"
sena: dig www.reseau.fr => the ad flag: Parakou has checked
sena: dig +dnssec www.reseau.fr => the answer and its RRSIG signature
sena: dig +dnssec DS reseau.fr => the fingerprint published by .fr, signed by .fr
sena: delv www.reseau.fr +vtrace => the chain checked link by link

Watch the Timeline view during the first command. After finding the address, Parakou asks a few more questions: the root's key, .fr's fingerprint and key, then those of reseau.fr. That's the price of checking. These answers stay in the cache like the others, and next time everything is very fast.

### When the chain breaks

A domain that's signed but badly maintained becomes unreachable. That's the downside of DNSSEC. The most common case: the administrator changes their zone's key and forgets to update the fingerprint with their registry. The parent's DS no longer matches any key, and every validating resolver refuses the answer.

The lab domain panne-dnssec.fr is in exactly that state. The resolver answers SERVFAIL. The `+cd` option (*checking disabled*) asks it not to check, and the answer arrives: proof that the problem lies with the signatures, not the server. `delv` points to the broken link:

@labo dnssec vue=echelle node=sena titre="A signature that no longer matches"
sena: dig www.panne-dnssec.fr => SERVFAIL: the resolver refuses
sena: dig +cd www.panne-dnssec.fr => without checking, the answer arrives
sena: delv www.panne-dnssec.fr => the key no longer matches .fr's DS

This isn't a textbook case. In September 2021, Slack was unreachable for several hours for some of its users, after a DNSSEC activation went wrong. Remember the reflex: a SERVFAIL that disappears with `+cd` is almost always a signature problem.

!! [What DNSSEC doesn't do] DNSSEC encrypts nothing: questions and answers remain readable. Nor does it protect the last stretch of the path. If Parakou checks the answer, then sends it in clear to the router, which sends it in clear to Sèna, someone can still modify it between the router and Sèna. To be covered all the way, the machine has to check for itself (like delv), or the path to the resolver has to be encrypted.

### Signing your own zone

With BIND, it has become almost easy. One line in the zone declaration is enough:

```
zone "reseau.fr" {
    type primary;
    file "/etc/bind/db.reseau.fr";
    dnssec-policy default;
};
```

BIND creates the key, signs all the records, and redoes the signatures before they expire. There's one step BIND can't do for you: giving your key's fingerprint to your registrar, who will pass it on to the registry. Without a DS at the parent, your zone is signed, but nobody can check it. Resolvers treat it as an unsigned zone.

Where do things stand? The root has been signed since 2010. Almost all extensions are too, including .fr. But at the level of the domains themselves, signing remains a minority in most countries. On the resolver side, validation is much more widespread: the big public resolvers and many Internet providers validate systematically.

## DoT and DoH: encrypting the questions

For secrecy, the idea is simple: send DNS through a TLS tunnel, the same encryption as for HTTPS sites.

**DoT** (*DNS over TLS*, 2016) opens a TLS connection to the resolver, on port **853**, and sends the DNS questions through it. An observer sees that a connection is going to a resolver, but can't read anything inside it. Android has used it since 2018 under the name "Private DNS".

**DoH** (*DNS over HTTPS*, 2018) goes further in discretion. The DNS question is slipped into an ordinary HTTPS request, on port **443**, to an address like `https://9.9.9.9/dns-query`. Seen from outside, it's web traffic like any other. Firefox, Chrome, Edge, Windows 11 and iOS can use it.

There's also **DoQ**, DNS over QUIC (2022), which avoids the TCP handshake and benefits from QUIC's advantages.

In the lab, Kétou is a public resolver that accepts all three ways of asking a question. dig can use DoT and DoH, and curl can look up a site's name over DoH before visiting it, like a browser:

@labo dnssec vue=echelle node=sena titre="The same name, by three paths"
sena: dig @9.9.9.9 www.reseau.fr => in clear, port 53
sena: dig +tls @9.9.9.9 www.reseau.fr => inside a TLS tunnel, port 853
sena: dig +https @9.9.9.9 www.reseau.fr => inside an HTTPS request, port 443
sena: curl --doh-url https://9.9.9.9/dns-query http://www.reseau.fr/ => curl finds the site over DoH

Compare the response times. The encrypted versions start by opening a TCP connection and negotiating TLS, which costs a few round trips. Once the connection is open, it's kept for the following questions, and the difference fades away.

### What DoH changes, for better and for worse

DoH has made waves. It hides your questions from the maquis Wi-Fi and from your provider, which is its purpose. But it also hides them from the administrator of your company or school network, who sometimes used them to block dangerous sites. And when a browser picks its own resolver, the questions of millions of people end up with a handful of big companies. Secrecy doesn't disappear: it changes hands. So choose a resolver whose privacy policy you accept.

Also bear in mind that DNS is only one leak among others. When the browser then opens the HTTPS connection, it announces the site name in clear in its first message (the SNI extension, seen in the [TLS](#/livre/tls) lesson). A recent extension, ECH (*Encrypted Client Hello*), encrypts this last piece. It's starting to spread.

## Who protects what

| Threat | Classic DNS | DNSSEC | DoT / DoH |
| --- | --- | --- | --- |
| Reading your questions along the way | possible | possible | impossible up to the resolver |
| Modifying an answer in transit | possible | detected (if someone checks) | impossible up to the resolver |
| A resolver that lies | possible | detected | possible |
| The resolver knows your questions | yes | yes | yes |

The last line matters. Whatever the technique, the resolver you use sees everything. The only way out is to have your own resolver, which queries the root and each domain's servers itself. But those servers then see your questions arrive directly.

Put all this into practice:

@tp dnssec

## Key points

- Original DNS has two weaknesses: anyone can read the questions, and nobody can check the answers.
- DNSSEC signs records. Trust flows down from the root (the trust anchor) to each zone, thanks to the DS fingerprints published by the parents.
- A validating resolver sets the ad flag on checked answers, and answers SERVFAIL if a signature doesn't match. `dig +cd` and `delv` help find the problem.
- DNSSEC encrypts nothing. DoT (port 853), DoH (port 443) and DoQ encrypt the path to the resolver.
- The resolver you choose always sees your questions: choose it carefully.

## Lesson project

Check a signed answer, find out why a domain is unreachable, then hide your DNS questions.

@quiz
? A validating resolver answers SERVFAIL for a domain, but `dig +cd` does return an address. What should you suspect first?
+ A DNSSEC signature problem, for example a DS that no longer matches the key
- A DNS server that's down
- A TTL that's too short
= +cd turns off checking. If the answer arrives with it, the server works: it's the signature chain that's broken.
? Who publishes the DS record for reseau.fr?
- reseau.fr itself
+ The parent zone, .fr
- The root
= The DS is the fingerprint of the child's key, published and signed by the parent. That's what links the two zones.
? Does DNSSEC stop your Internet provider from seeing the names you ask for?
- Yes, the answers are encrypted
+ No, DNSSEC signs but doesn't encrypt
= For secrecy, you need DoT, DoH or DoQ.
? Which port does DNS over TLS use?
+ 853
- 53
- 443
= DoT uses port 853. DoH goes through port 443, like the Web.
? With DoH to a public resolver, who can still know the list of names you ask for?
- Nobody
- Only your Internet provider
+ The public resolver itself
= Encryption protects the journey. On arrival, the resolver necessarily reads your questions in order to answer them.

@projet titre="A trustworthy DNS" questions=4 tp=dnssec
