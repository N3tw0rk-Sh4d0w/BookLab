# TLS and certificates

résumé: Understanding what the little padlock guarantees: encryption, signatures, the TLS 1.3 handshake and the certificate chain. Then switching a real site to HTTPS with Let's Encrypt, and looking at what an eavesdropper can still see.

At the end of the previous lesson, Fifamè was doing her shopping at the little market in Allada, and her session number was travelling in clear. The neighbour sharing the maquis Wi-Fi, the router, the provider: any of these intermediaries could read it, copy it, and fill the basket in her place. Or worse, change the price shown.

That's how the Web lived for its first twenty years. Only banks and payment pages encrypted. The rest went in clear, and nobody worried much. Then everything changed in a few years: Edward Snowden's revelations about mass surveillance in 2013, browsers marking HTTP sites as "Not secure", and above all the arrival of Let's Encrypt, which has been handing out free certificates since 2015. Today, more than nine pages out of ten arrive encrypted.

This encryption has a name: **TLS**, for *Transport Layer Security*. It slips in between TCP and HTTP, and it isn't just for the Web: mail, encrypted DNS, mobile apps and connected devices use it too. In this lesson you'll see how two machines that have never spoken manage to agree on a secret in full view of everyone, and how one proves to the other who it is.

!! [Before you start] You need to have done the lesson [The Web and HTTP](#/livre/web): you'll meet Apache, the reverse proxy and the little market application again.

## What the padlock promises

TLS provides three services at once, and it's worth telling them apart clearly, because they're often confused.

- **Confidentiality**: nobody along the way can read what goes through.
- **Integrity**: nobody can change a message in transit without it showing.
- **Authenticity**: you're sure you're talking to the real server, not to someone pretending to be it.

The third point is the trickiest, and it's the one that needs all the certificate machinery. Perfect encryption is useless if you're encrypting for the wrong person. Imagine an attacker set up on the maquis Wi-Fi answering in place of the market: you'd have a perfectly encrypted tunnel… all the way to the attacker.

Before going into detail, look at the difference. The animation shows the same request over HTTP and then over HTTPS, as seen by Fifamè and the server, or by someone placed between the two:

@anim tls

ii [A padlock isn't a seal of trust] The padlock guarantees that you're really talking to the site whose name is in the address bar, and that nobody is listening. It says nothing about that site's honesty. A phishing page at `paiement-mobile-securise.com` can perfectly well have a padlock: it got a certificate for its own name, which isn't your provider's. In fact, Chrome replaced the padlock with a neutral icon in 2023, for precisely that reason.

## Two kinds of keys

All of TLS's cryptography rests on two families of tools, each with a flaw the other makes up for.

### Symmetric encryption

This is the oldest and most intuitive. The same key is used to encrypt and decrypt, like a combination lock both people know the code to. Today's algorithms are called **AES** and **ChaCha20**. They're very fast: an ordinary phone encrypts several hundred megabytes per second, often thanks to a circuit built into the processor for the purpose.

These algorithms no longer just encrypt. Modern modes, like **GCM** for AES or **Poly1305** with ChaCha20, add a tag computed with the key to each message. If a single bit changes in transit, the tag no longer matches and the message is rejected. That's integrity.

The flaw is obvious: both sides need to know the same key. How could Fifamè and the Allada server choose one, when everything they say to each other passes under the eavesdropper's nose?

### Asymmetric encryption

Here, each side has a **key pair** linked by mathematics. The **public key** can be given to everyone. The **private key** never leaves its owner. What one does, only the other can check or undo.

This pair makes two very useful things possible.

**Signing**. The owner computes a fingerprint of their message (with a hash function such as SHA-256), then transforms it with their private key. Anyone with the public key can check that the signature really comes from them and that the message hasn't changed by a single comma. It's the digital equivalent of a seal that can't be forged.

**Key exchange**. Each side draws a temporary key pair at random and sends its public half to the other. By combining its own private key with the public half received, each obtains the same number, which the eavesdropper can't compute: they're missing both private keys. That's Diffie and Hellman's idea, published in 1976. TLS today uses its elliptic-curve version, **X25519**.

The flaw of asymmetric encryption is that it's slow: hundreds of times slower than AES. So TLS does what everyone does: it uses asymmetric encryption at the start, to agree on a key and prove who's who, then switches to symmetric encryption for everything else.

cc [What about quantum computers?] A powerful enough quantum computer could break RSA and elliptic curves. It doesn't exist yet, but an eavesdropper can record encrypted conversations today and wait until they can read them. To counter this "harvest now, decrypt later", browsers and OpenSSL 3.5 already combine X25519 with **ML-KEM**, an algorithm designed to withstand quantum machines. The name of this hybrid exchange, X25519MLKEM768, has appeared in connections to big sites since 2024. The simulator sticks to X25519.

## The TLS 1.3 handshake

Now let's see these tools at work. Before a single byte of HTTP, the client and the server exchange a few messages: the **handshake**. Since TLS 1.3, standardised in 2018, it takes only one round trip.

@labo maison vue=trame node=moi titre="A TLS 1.3 handshake"
moi: curl -v https://www.reseau.fr/ => each "TLSv1.3" line is a handshake message
moi: openssl s_client -connect www.reseau.fr:443 -brief < /dev/null => the same thing seen by OpenSSL, in summary

In curl's output, follow the messages one by one.

**Client hello.** curl sends, in clear, the list of TLS versions and cipher suites it knows, its public half of the key exchange, the name of the site it wants to reach (the **SNI** extension) and the HTTP versions it can speak (the **ALPN** extension). It sends its key in this very first message, betting that the server will accept X25519. The bet almost always pays off, and that's what saves a round trip.

**Server hello.** The server picks a suite and sends back its own half of the key exchange. From here on, both sides compute the same secret. Everything that follows is encrypted.

**Encrypted Extensions, Certificate, CERT verify, Finished.** In the same batch, the server adds its settings, its certificate, then a signature of the whole conversation made with its private key. This last point is decisive. An impostor could very well present the real site's certificate, since it's public. But they couldn't produce that signature without the private key. Finally, the Finished message contains an encrypted summary of the whole exchange: if anyone had changed a single message in transit, the two sides wouldn't arrive at the same summary.

**Client Finished.** curl checks the certificate, the signature and the summary, and concludes in turn. It can send its HTTP request straight away.

ee [Why TLS 1.2 is still tolerated] TLS 1.2 (2008) needed two round trips, and it accepted old methods: RSA key exchange, for example, where the client encrypted the secret with the server's key. If that key ever leaked, every recorded conversation became readable at once. TLS 1.3 removed all that and only accepts ephemeral key exchanges, thrown away after use. This is called **forward secrecy**. TLS 1.2 is still accepted because old devices know nothing else, but when properly configured it only uses these ephemeral methods. TLS 1.0 and 1.1 have been banned everywhere since 2021.

OpenSSL's short version gives the same information in a few lines: the version (TLSv1.3), the suite (`TLS_AES_256_GCM_SHA384`, meaning AES with a 256-bit key in GCM mode), the temporary key (X25519), and above all `Verification: OK`. The `< /dev/null` gives OpenSSL an empty input: without it, it would keep the connection open, waiting for you to type a request.

## The certificate: a public key with a guarantor

Back to the authenticity problem. The server signed the exchange with its private key, and curl checked the signature with the public key it received. But who tells curl that this public key really belongs to www.reseau.fr, and not to an impostor who made their own pair?

That's the job of the **certificate**. A certificate is a public key, a name and validity dates, all **signed** by a **certificate authority** (*CA*) that vouches for the link between the key and the name. The format is called X.509 and dates from 1988; it has been patched and extended since, but it's still here.

@labo maison vue=coupe node=moi titre="Reading a certificate"
moi: openssl s_client -connect www.reseau.fr:443 -showcerts < /dev/null => the full chain, as the server sends it
moi: openssl s_client -connect www.reseau.fr:443 < /dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates -ext subjectAltName => the essentials of the site's certificate
moi: openssl s_client -connect www.reseau.fr:443 < /dev/null 2>/dev/null | openssl x509 -noout -text => the whole certificate, translated into plain text

In the last display, find the parts that matter.

- **Subject**: the holder. The CN (*Common Name*) field carried the site name for a long time.
- **X509v3 Subject Alternative Name**: the list of names covered. It's this list, and only this list, that browsers check today. A certificate can cover several names, or a wildcard like `*.reseau.fr`, which covers `www.reseau.fr` but not `a.b.reseau.fr`.
- **Validity**: the start and end dates.
- **Subject Public Key Info**: the public key, the heart of the matter.
- **Issuer** and **Signature Value**: who signed, and the signature itself.
- **Basic Constraints: CA:FALSE**: this certificate isn't allowed to sign others. Without this line, the holder of any certificate could make themselves one for google.com.

### The chain of trust

The issuer of www.reseau.fr's certificate is called E6. But who vouches for E6? Look at the output of `-showcerts`: the server sent two certificates. The second is E6's, signed by **ISRG Root X2**. And ISRG Root X2 isn't sent by anyone: it's already on Fifamè's machine.

Every system, every browser, keeps a list of **root** authorities it trusts by default: the **trust store**. On Debian it's the `ca-certificates` package, which takes Mozilla's list, about a hundred and fifty roots, stored in `/etc/ssl/certs/ca-certificates.crt`. The simulator has kept only two. Windows, macOS, Android and Chrome each keep their own list.

Checking a certificate means climbing the chain: the site's certificate is signed by the intermediate, the intermediate by the root, and the root is in the store. At each link, the signature and dates are checked. At the end, you check that the requested name appears in the site certificate's list. That's exactly what the `depth=2`, `depth=1`, `depth=0` lines in `openssl s_client` mean.

Why an intermediate, rather than the root directly? Because a root's private key is too precious for daily use. It sleeps in a secure box, offline, and is only used to sign a few intermediates every two or three years. If an intermediate were compromised, it could be revoked without touching the billions of devices that trust the root.

xx [When an authority betrays you] In 2011, the Dutch authority DigiNotar was hacked. The intruders made more than five hundred fake certificates, including one for google.com, which was used to spy on Iranian Internet users. Every browser removed DigiNotar from its store within days, and the company went bankrupt within the month. Since then, every certificate issued has to be published in public registers, the **Certificate Transparency** logs. Anyone can search them for the certificates issued for their domain (on crt.sh, for example) and spot one they didn't ask for.

## When verification fails

A certificate can be refused for a few very specific reasons, and the tools say so clearly, provided you know how to read them.

@labo maison vue=coupe node=moi titre="A name that doesn't match"
moi: curl https://203.0.113.6/ => the IP address instead of the name: the certificate doesn't cover it
moi: curl -v https://203.0.113.6/ => the detail: the certificate is valid, but for www.reseau.fr
moi: curl -k -s -o /dev/null -w "%{http_code}\n" https://203.0.113.6/ => -k silences the check

Here are the refusals you'll meet most often.

- **self-signed certificate** (error 18): the certificate is signed by itself. Nobody vouches for it. That's the case for certificates created when a server is installed, or for devices (routers, printers, cameras) managed through a web page.
- **unable to get local issuer certificate** (error 20): the chain leads to no known root. Very often, the server sends only the site certificate, without the intermediate. Browsers sometimes cope (they remember intermediates), curl and applications don't: the site "works for me" and not elsewhere.
- **certificate has expired** (error 10): the end date has passed.
- **no alternative certificate subject name matches**: everything is fine except the name.

xx [curl -k and --no-check-certificate] These options turn off verification. The connection stays encrypted, but nothing proves who's at the other end any more: an impostor in the middle would get through without difficulty. It's useful for a quick test on your own machine, never in a script running in production. If you catch yourself adding it "to make it work", there's a real problem to fix.

### A home-made authority

On an internal network, with machines nobody else will reach, you don't always need a public authority. You can create your own: a key pair and a root certificate, which you then install in each machine's store. That's what companies do for their internal servers.

@labo tls vue=coupe node=marche titre="Creating your own authority"
marche: openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -noenc -keyout ca.key -out ca.crt -days 3650 -subj "/CN=Autorite du marche" => a root: a self-signed certificate, with CA:TRUE
marche: openssl req -new -newkey ec -pkeyopt ec_paramgen_curve:P-256 -noenc -keyout caisse.key -out caisse.csr -subj /CN=caisse.marche.lan -addext subjectAltName=DNS:caisse.marche.lan => a certificate request (CSR) for the till
marche: openssl x509 -req -in caisse.csr -CA ca.crt -CAkey ca.key -days 365 -copy_extensions copy -out caisse.crt => the authority signs the request
marche: openssl verify caisse.crt => refused: this authority isn't in the store
marche: cp ca.crt /usr/local/share/ca-certificates/marche.crt => drop the root in
marche: update-ca-certificates => rebuild the store
marche: openssl verify caisse.crt => accepted

The certificate request, the **CSR**, contains the public key and the desired name, signed by the matching private key. It can travel safely: the private key stays where it was created. It's exactly what you send to a public authority.

!! The `-copy_extensions copy` option isn't a detail. By default, `openssl x509 -req` doesn't copy the request's extensions, and the certificate comes out without a subjectAltName list. Browsers will refuse it, even if the CN is the right name.

The downside of a home-made authority is that its root has to be installed everywhere: on every server, every workstation, every phone, and sometimes in every browser, which may have its own store. And whoever holds the `ca.key` key can make a certificate for any name those machines accept. It must be guarded as carefully as a public root.

## Let's Encrypt and the ACME protocol

For a public site, you need an authority already present in every store in the world. Until 2015 you had to buy it: a few tens of euros a year per name, a form, a confirmation email, then copying the files to the server by hand. Many sites did without, and those who paid regularly forgot to renew.

**Let's Encrypt**, a non-profit authority, changed everything: free certificates, issued in a few seconds, by a program, with no human involved. The protocol that makes this automatic dialogue possible is called **ACME** (*Automatic Certificate Management Environment*, RFC 8555). Other authorities speak it too today.

### The challenge: proving you control the name

Before signing a certificate for marche.reseau.fr, the authority has to make sure the person asking really controls that name. It sets them a **challenge**. The most common, **HTTP-01**, goes like this:

1. the ACME client (certbot, the best known) asks for a certificate for marche.reseau.fr;
2. the authority replies with a random token;
3. certbot places that token, along with a fingerprint of its account key, at the address `http://marche.reseau.fr/.well-known/acme-challenge/<token>`;
4. the authority looks up marche.reseau.fr in DNS, reads that address from the Internet, and checks the content;
5. if everything matches, it signs the certificate.

There are two other challenges. **DNS-01** asks you to publish a TXT record in the zone: it's the only one that allows a wildcard certificate, and the only one possible for a machine that can't be reached from the Internet. **TLS-ALPN-01** happens on port 443, for those who can't open port 80.

Even before the challenge, the authority checks a particular DNS record, **CAA**, which says which authorities are allowed to issue certificates for the domain. reseau.fr only allows Let's Encrypt:

@labo tls vue=echelle node=marche titre="When the authority says no"
marche: dig +short CAA reseau.fr => only letsencrypt.org may issue certificates for reseau.fr
marche: apt install certbot => the ACME client
marche: certbot certonly --webroot -w /var/www/html -d boutique.reseau.fr -m admin@reseau.fr --agree-tos -n => this name doesn't exist in DNS
marche: certbot certonly --webroot -w /var/www/html -d www.panne-dnssec.fr => a badly signed zone: the authority can't read its CAA
marche: certbot certonly --webroot -w /var/www/html -d marche.reseau.fr => the name exists, but the proxy sends the challenge to the application

Each of the three refusals has its own reason, and certbot copies them word for word from the authority's response. The first comes from DNS: `boutique.reseau.fr` doesn't exist. So does the second, in another way: the authority's resolver checks DNSSEC, the panne-dnssec.fr zone is badly signed, it answers SERVFAIL, and when in doubt the authority refuses.

The third is the most instructive. The name exists, the server answers, but with a 404 error. Remember the previous lesson: on Allada, Apache relays everything to the application with `ProxyPass /`. So the file certbot placed in `/var/www/html` is never served, and the authority's request goes to uvicorn, which doesn't know it. Two solutions: add `ProxyPass /.well-known/ !` before the general line, so that Apache serves that path itself, or let certbot handle Apache with its `--apache` module. That's what you'll do in the exercise.

### Ever-shorter certificates

A Let's Encrypt certificate lasts 90 days. That's not a technical constraint, it's a choice. A short lifetime limits the damage if a key leaks, and above all, it forces automation: nobody renews by hand every three months without forgetting eventually.

The rest of the industry is going the same way. In 2025, the authorities and browsers, gathered in the CA/Browser Forum, voted for a timetable that reduces the maximum lifetime of all public certificates:

| From | Maximum lifetime |
|---|---|
| 15 March 2026 | 200 days |
| 15 March 2027 | 100 days |
| 15 March 2029 | 47 days |

Let's Encrypt already offers six-day certificates to anyone who asks, and has announced that its ordinary certificates will drop to 45 days by 2028. The message is clear: a certificate is no longer installed, it renews itself. For this, certbot installs a systemd timer, which checks twice a day whether fewer than thirty days remain, and `certbot renew --dry-run` lets you rehearse the operation to make sure it will work when the day comes.

## HSTS, and what remains visible

Once the site is on HTTPS, one weakness remains: the very first visit. When Fifamè types `marche.reseau.fr` with nothing in front, her browser first tries HTTP, receives the 301 redirect to HTTPS, then follows it. That first request goes in clear, and an attacker in the middle can intercept it and keep Fifamè on HTTP, relaying everything along the way.

The **HSTS** header (*HTTP Strict Transport Security*) closes this door. A site that answers `Strict-Transport-Security: max-age=31536000` orders the browser never to visit it over HTTP again for a year. Even if the user types http://, even if they follow an old link, the browser corrects it on its own before sending anything. And for the very first visit, browsers ship a list of sites already registered, the *preload* list.

!! HSTS isn't easy to undo. If you turn it on and then your certificate expires, visitors won't be able to get in at all: the browser refuses to fall back to HTTP, and it also refuses to ignore the certificate error. Start with a short `max-age`, a few minutes, then lengthen it once automatic renewal has proved itself.

Once all that is in place, what can the eavesdropper still see? Not much, but not nothing.

- The **IP addresses** of both ends, necessarily: the packets have to arrive somewhere.
- The **site name**, in the ClientHello's SNI, sent in clear. The **ECH** extension (*Encrypted Client Hello*) encrypts it in turn: Firefox and Chrome already know it, but few servers offer it yet.
- The **DNS question** that came before, unless it's encrypted too (see the lesson [Encrypted and signed DNS](#/livre/dns-securite)).
- The **size** and **timing** of the exchanges. That seems harmless, but it's enough to guess which video someone is watching, or which page of a site they're on.

That's much less than with HTTP, where they saw everything. The content, the exact page addresses, the forms, the cookies: all of that is now out of their reach.

@tp tls

## Key points

TLS guarantees three things: confidentiality, integrity and authenticity. It combines an ephemeral key exchange (X25519, soon mixed with ML-KEM) to make a shared secret, a signature to prove the server's identity, and fast symmetric encryption (AES-GCM or ChaCha20) for everything else. TLS 1.3 needs only one round trip before the data.

A certificate links a public key to a name, under an authority's signature. The client climbs the chain up to a root in its trust store, checks each signature and the dates, then the name in the subjectAltName list. Let's Encrypt and the ACME protocol issue these certificates for free, after a challenge that proves control of the name, and lifetimes are getting so short that only automatic renewal can keep up. HSTS prevents falling back to HTTP. The eavesdropper now only sees the addresses, the site name and the volume of the exchanges.

## Lesson project

@quiz
? An attacker copies marche.reseau.fr's certificate and installs it on their own server. What happens when Fifamè connects to it?
- Nothing protects her: the certificate is valid
+ The handshake fails: the attacker doesn't have the private key and can't sign the exchange
- The browser shows a warning, but the connection works
= The certificate is public, anyone can copy it. What proves identity is the signature in the CERT verify message, made with the private key that never leaves the real server.
? Why doesn't TLS use asymmetric encryption for the whole conversation?
- Because it's less secure than symmetric encryption
+ Because it's far too slow
- Because the public key is known to everyone
= Asymmetric encryption is used at the start, to agree on a secret and prove who's who. Then AES or ChaCha20 take over, hundreds of times faster.
? curl shows "unable to get local issuer certificate" on your site, while your browser says nothing. What's the most likely cause?
+ The server doesn't send the intermediate certificate: it uses cert.pem instead of fullchain.pem
- The certificate has expired
- The site name doesn't match
= The browser often has the intermediate in memory, after meeting it on another site. curl doesn't. The chain sent by the server must always be complete.
? Before issuing a certificate, how does Let's Encrypt check that you control marche.reseau.fr?
- It sends you an email
- It checks your ID
+ It asks you to publish a token, then reads it itself from the Internet (on the site, or in DNS)
= That's the ACME challenge. With HTTP-01, the token is read at /.well-known/acme-challenge/; with DNS-01, in a TXT record.
? What can an eavesdropper on the path of an HTTPS connection still see?
- Nothing at all
- The pages visited and the content of forms
+ The IP addresses, the site name (SNI) and the size of the exchanges
= The content and exact page addresses are encrypted. The site name remains readable in the ClientHello, except with ECH.
? What's the Strict-Transport-Security header for?
- Encrypting cookies
+ Forbidding the browser from coming back to this site over plain HTTP
- Renewing the certificate automatically
= Without HSTS, the first request to a site goes over HTTP, and an attacker can intercept it before the redirect. With HSTS, the browser goes straight to HTTPS.

@projet titre="The market switches to HTTPS" questions=5 tp=tls
