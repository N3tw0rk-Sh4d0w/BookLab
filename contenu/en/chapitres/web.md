# The Web and HTTP

résumé: Reading an HTTP conversation, understanding cookies and the three versions of the protocol, then setting up a server that hosts several sites and an application behind a reverse proxy.

When you type an address into your browser, something almost disappointing happens. DNS gives an IP address, TCP opens a connection, and the browser writes… a few lines of text. The server answers in the same way, in text, with the page at the end.

That's all Tim Berners-Lee invented at CERN in 1990: a simple way to ask a distant machine for a document, and a language, HTML, to write that document with links to others. Thirty-five years later, mobile payments, videos, banking apps and company dashboards nearly all go through that same exchange. It has been sped up, encrypted and compressed, but at heart it hasn't changed.

In this lesson you're going to read these exchanges, line by line. Then you'll cross to the other side: install a server, have it host several sites, and hide a real application behind it.

## A conversation in text

Start by listening. The site www.reseau.fr is hosted by a provider, on the Internet; your PC is at home, behind the router. With the `-v` option, curl shows everything it sends and everything it receives:

@labo maison vue=trame node=moi titre="HTTP spelled out"
moi: curl -v http://www.reseau.fr/ => the > lines go to the server, the < lines come back from it
moi: curl -I http://www.reseau.fr/cours => only the response headers: a redirect
moi: curl -i http://www.reseau.fr/inconnu => a page that doesn't exist

Watch the Frame view during the first try: curl's request fits in a single TCP segment. You can read it in clear in the bytes.

An HTTP request always has the same shape. First a line that says what to do, on what, and in which version of the protocol. Then headers, one per line, in the form `Name: value`. Then a blank line, which marks the end of the headers. If there's data to send, it comes after that.

```
GET /cours/ HTTP/1.1
Host: www.reseau.fr
User-Agent: curl/8.14.1
Accept: */*

```

The response follows the same mould. A status line (the version, a three-digit code, a short phrase), headers, a blank line, then the content, called the **body**.

```
HTTP/1.1 200 OK
Server: Apache/2.4.65 (Debian)
Content-Length: 351
Content-Type: text/html

<html>…
```

This all-text format has one huge merit: a human can read it, write it and debug it with a plain terminal. An administrator wondering why a site returns an error almost always starts with a `curl -v`, exactly as you've just done.

ii [Why the blank line?] TCP delivers a stream of bytes with no separation at all. The server needs a marker to know the request is complete: that's the blank line. For the body, which can contain anything, that marker isn't enough. It's the `Content-Length` header that announces its exact size.

## Methods: what you're asking for

The first word of the request is the **method**. GET is by far the most common, but there are a handful of others. They give the request its meaning: read, create, replace, delete.

| Method | What it means | Example |
| GET | give me this resource | showing a page, an image |
| HEAD | like GET, but headers only | checking a file exists, or its date |
| POST | here's some data, do something with it | sending a form, paying |
| PUT | store this at this address, replacing what was there | uploading a file |
| PATCH | modify part of this resource | changing just your phone number |
| DELETE | delete this resource | emptying a basket |
| OPTIONS | what am I allowed to do here? | browsers use it before certain requests |

Two ideas hide behind this table. GET and HEAD are called **safe**: they mustn't change anything on the server. A search-engine robot can follow every link on a site without fear, since a link always produces a GET. A site that deletes an article when someone visits `/supprimer?id=12` with a GET will come to a bad end the day a robot passes by. This isn't a joke: it has happened.

The second idea is that some methods can be replayed without harm. GET, PUT and DELETE give the same result if sent twice. The technical word is "idempotent". POST isn't: sending a payment form twice means paying twice. That's why your browser warns you if you reload a page obtained through a POST.

A server that just hosts files doesn't accept much. Ask it:

@labo maison vue=coupe node=moi titre="What the server accepts"
moi: curl -i -X OPTIONS http://www.reseau.fr/ => the list of allowed methods, in the Allow header
moi: curl -i -X DELETE http://www.reseau.fr/ => refused: 405

Just as well. A web server that let anyone erase its home page with a DELETE would have a serious problem.

## Response codes

The number on the first line of the response sums up what happened. It isn't chosen at random: its first digit gives the family.

| Family | Meaning | The most common |
| 1xx | information, carry on | 101: switching protocol (WebSocket) |
| 2xx | success | 200 OK, 201 created, 204 succeeded but nothing to return |
| 3xx | redirection, look elsewhere | 301 and 308 permanent, 302 and 307 temporary, 303 see the other page, 304 your copy is up to date |
| 4xx | client error | 400 request not understood, 401 identify yourself, 403 forbidden, 404 not found, 405 method refused, 429 too many requests |
| 5xx | server error | 500 the program crashed, 502 and 504 the intermediary got no answer, 503 unavailable |

When a site isn't working, that first digit tells you which side to look on. A 4xx: the request is the problem (wrong address, no permission). A 5xx: the request was fine, but the server couldn't answer it. And if you get no code at all, the problem is lower down: DNS, routing, firewall. The whole first half of this course is there for that case.

Go back to the first lab. `/cours`, without a trailing slash, is a folder: Apache answers 301 and gives the right address, `/cours/`, in `Location`. The browser follows the redirect on its own; curl only does so if you add `-L`.

ee [401 or 403?] The difference is subtle and often ignored. 401 means "I don't know who you are, identify yourself". 403 means "I know who you are, and the answer is no".

## Headers

Headers carry everything that's neither the request itself nor the content. There are dozens of them, but about ten are enough to read most exchanges.

| Header | In | Role |
| Host | the request | the name of the site wanted (mandatory since HTTP/1.1) |
| User-Agent | the request | the software making the request |
| Accept | the request | the formats the client can read |
| Cookie | the request | the cookies the client sends back |
| Content-Type | both | the nature of the body: text/html, application/json, image/png… |
| Content-Length | both | the size of the body, in bytes |
| Location | the response | where to go, in case of a redirect |
| Set-Cookie | the response | a cookie to keep |
| Cache-Control | the response | how long a copy may be kept |
| Server | the response | the server's software |

Header names ignore case: `Content-Type`, `content-type` and `CONTENT-TYPE` are the same. Some servers write everything in lower case, and HTTP/2 even requires it. You'll see this later.

The most important header on the list is probably `Host`. In the early Web, a server hosted a single site, and the IP address was enough to identify it. With HTTP/1.1 the browser states the name of the site it wants, and one machine can host hundreds. Without `Host`, every little site would need its own IPv4 address, and they would have run out much sooner.

Check for yourself: the machine 203.0.113.6 hosts two sites. Ask for the same IP address, changing only the header:

@labo maison vue=coupe node=moi titre="One address, two sites"
moi: curl http://203.0.113.6/ => with no particular name: the main site
moi: curl -H "Host: blog.reseau.fr" http://203.0.113.6/ => same address, same port, another site

## HTTP remembers nothing

Here's a birth defect of HTTP. Each request is handled as if it were the first. The server keeps no memory of the previous one, even if it was a second ago and came over the same connection. The protocol is said to be **stateless**.

That's very convenient for the server, which has nothing to remember and can answer millions of visitors. But it's awkward as soon as you want a basket, an account, a login that lasts. The solution dates from 1994, at Netscape: the **cookie**.

The principle is simple. In a response, the server adds a `Set-Cookie: session=a8b0c045c037f9a5` header. The browser stores that label and sends it back, without being asked, with every following request to the same site: `Cookie: session=a8b0c045c037f9a5`. The server recognises the number, and finds what it knows about you.

To see it, you need a real application. On Ganvié, the server in this small network, runs "le petit marché" (the little market), a tiny online shop written in Python with FastAPI. It only listens on the machine itself, at address 127.0.0.1, port 8000. Do your shopping from Ganvié:

@labo web vue=coupe node=serveur titre="The basket and the cookie"
serveur: curl http://127.0.0.1:8000/api/produits => the list of products, in JSON
serveur: curl -i -c biscuits.txt -d article=gari http://127.0.0.1:8000/panier => a POST: add some gari, and keep the cookies received
serveur: curl http://127.0.0.1:8000/panier => without a cookie: a stranger, empty basket
serveur: curl -b biscuits.txt http://127.0.0.1:8000/panier => with the cookie: you're recognised
serveur: cat biscuits.txt => what curl stored
serveur: curl -i -X DELETE -b biscuits.txt http://127.0.0.1:8000/panier => empty the basket: the server erases the cookie too

There are several things to notice in these responses.

After the POST, the application doesn't send back a page: it answers **303 See Other** with `location: /`. It's a healthy habit. After a form, you redirect to an ordinary page, fetched with GET. If the user reloads, they reload the page, not the form, and don't order twice.

The cookie doesn't contain the basket, just a randomly drawn number. The basket itself stays on the server. That's the usual method: the client can't cheat on the contents or the price, it only holds a key. But that key is valuable. Someone who steals it can pass themselves off as you for as long as the session lasts, without ever knowing your password. Hence the attributes that come with the cookie:

| Attribute | What it requires of the browser |
| HttpOnly | the page's scripts can't read this cookie |
| Secure | only send it over HTTPS |
| SameSite=Lax | don't send it with a form posted from another site |
| Max-Age, Expires | its lifetime; without them, it disappears when the browser closes |
| Path, Domain | which addresses to send it back to |

Our little market leaves out `Secure`, and for good reason: it doesn't speak HTTPS yet. In clear, the session number crosses the network readable by anyone. Keep this flaw in mind until the next lesson.

ii [And the cookie banners?] A cookie set by the site you're visiting is mainly there to keep you logged in. The problematic ones are the so-called "third-party" cookies, set by advertising networks present on thousands of sites: they make it possible to follow a person from site to site. Personal-data laws (the GDPR in Europe, the Digital Code in Benin) require consent for this kind of tracking, hence the famous banners. Browsers, for their part, increasingly block third-party cookies by default.

One last detail: the application's headers are all in lower case (`content-type`, `set-cookie`). The Python server that runs it, uvicorn, writes them that way. curl doesn't care, and now you know why.

## Three versions for one language

Since 1997, HTTP's meaning has barely changed: methods, codes, headers. What has changed is how all of it is carried. Sites have become heavy: a news page easily means a hundred files (images, styles, scripts, fonts). Each version has tried to deliver them faster.

| Version | Year | What it brings |
| HTTP/0.9 | 1991 | one request line, one page in reply, nothing else |
| HTTP/1.0 | 1996 | headers, response codes, images |
| HTTP/1.1 | 1997 | reused connections, the Host header |
| HTTP/2 | 2015 | a binary format, dozens of files in parallel over a single connection |
| HTTP/3 | 2022 | the same over QUIC, so over UDP |

**HTTP/1.1** keeps the TCP connection open between two requests, which avoids redoing the handshake for every image. But on one connection, responses go through one at a time, in order. A big image blocks the small files behind it. To get round the problem, browsers open up to six connections per site, in parallel. It works, but it's a hack.

**HTTP/2** cuts each exchange into small numbered binary frames, called streams. The frames of several files are interleaved in a single connection, and nobody waits their turn any more. Headers, which are very repetitive from one request to the next, are compressed. The meaning doesn't change: curl rewrites it all as text for you, with header names in lower case, as this version requires. One flaw remains, inherited from TCP. If a single segment is lost, TCP holds back everything after it until the retransmission, and every stream waits.

**HTTP/3** therefore leaves TCP for QUIC, which you saw along with UDP. QUIC handles losses itself, stream by stream: a damaged image no longer delays the others. The handshake and encryption happen together, in a single round trip. And a QUIC connection survives a change of network: when your phone switches from Wi-Fi to 4G as you leave home, the video carries on.

How does the browser know a site speaks HTTP/3? Three clues. In the encrypted negotiation, client and server agree on a version (this mechanism is called ALPN). In responses, the `alt-svc` header announces: "I also speak h3, on UDP port 443". And recently, DNS can say so before the very first connection, with a record of type HTTPS.

@labo maison vue=trame node=moi titre="Three versions of HTTP"
moi: curl -sI https://www.reseau.fr/ => HTTP/2, and the alt-svc announcement
moi: curl --http3 -sI https://www.reseau.fr/ => the same thing, over UDP
moi: dig +short www.reseau.fr HTTPS => DNS was already saying so
moi: curl -s -o /dev/null -w "%{http_version} %{time_connect} %{time_appconnect} %{time_total}\n" --http1.1 https://www.reseau.fr/ => TCP then TLS: two steps
moi: curl -s -o /dev/null -w "%{http_version} %{time_connect} %{time_appconnect} %{time_total}\n" --http3 https://www.reseau.fr/ => QUIC: connection and encryption in one go

Compare the last two lines. With HTTP/1.1, encryption (`time_appconnect`) comes a round trip after the TCP connection (`time_connect`). With HTTP/3, the two times are identical, and the page arrives noticeably earlier. On a mobile network where each round trip costs a hundred milliseconds or more, that's the difference between a page that appears and a page that keeps you waiting.

cc In practice HTTP/2 and HTTP/3 only exist with encryption: browsers refuse to speak them in clear. So the reseau.fr server answers in HTTP/1.1 on port 80, and in HTTP/2 or HTTP/3 only over HTTPS. Machines cope with this very well, and encryption has become the norm anyway.

## Setting up a web server

Let's switch sides. A few big web servers share most of the Internet between them. **nginx**, fast and frugal, is now the most widespread. **Apache**, the veteran (1995), is still everywhere, with a very rich configuration and thousands of modules. **Caddy**, more recent, handles its HTTPS certificates by itself. The reseau.fr server in fact runs both: Apache for port 80, Caddy for HTTPS. Here you'll use Apache: its files are readable and its logic carries over elsewhere.

The small network that follows has two machines: Sèna, the client, and Ganvié, a brand-new Debian server.

@labo web vue=coupe node=serveur titre="Your web server"
client: curl http://192.168.0.80/ => nobody is listening on port 80: refused
serveur: apt install apache2 => installation starts the service straight away
client: curl -i http://192.168.0.80/ => the default page
serveur: ls /etc/apache2 => the configuration files
serveur: ls -l /etc/apache2/sites-enabled => links to sites-available
serveur: cat /etc/apache2/sites-available/000-default.conf => the default site
serveur: tail -n 2 /var/log/apache2/access.log => Sèna's visit, recorded

Apache's configuration on Debian is stored in a few files and folders that are worth learning once and for all:

| File or folder | Contents |
| apache2.conf | the general settings, and the order in which other files are read |
| ports.conf | the ports Apache listens on (Listen 80) |
| mods-available, mods-enabled | the existing modules, and the ones turned on |
| sites-available, sites-enabled | the sites described, and the ones in service |
| conf-available, conf-enabled | shared settings, on the same principle |

The available / enabled pair is a Debian idea. You write a file in the `available` folder, and turn it on by creating a link to it in `enabled`. Apache only reads that second folder. To switch a site off, you delete the link, and the file stays intact for later. Commands do the work: `a2ensite` and `a2dissite` for sites, `a2enmod` and `a2dismod` for modules.

None of these commands takes effect immediately. Apache reads its configuration at startup, then when asked to. You first check with `apache2ctl -t`, then reload with `systemctl reload apache2`. This reload doesn't cut anyone off: visits in progress finish with the old configuration.

The default folder for pages is `/var/www/html`. Asking for `http://192.168.0.80/cours/plan.html` means asking for the file `/var/www/html/cours/plan.html`. If you ask for a folder, Apache looks for the home page given by `DirectoryIndex`, usually `index.html`. If it doesn't find one, it shows the list of files (if the `Indexes` option allows it) or answers 403.

!! Apache runs as the user `www-data`, which has almost no rights on the machine. That's deliberate: if an attacker ever takes control of the web server, they don't end up master of the whole system. For the same reason, a file that `www-data` can't read gives a 403, even though it really does exist.

## Several sites on one address

Back to the `Host` header. On the server side, each site is described in a `<VirtualHost>` block, a "virtual host":

```
<VirtualHost *:80>
    ServerName toto.com
    DocumentRoot /var/www/toto
</VirtualHost>
```

`*:80`: this site answers on all the machine's addresses, port 80. `ServerName` gives its name, and `ServerAlias` any other names (www.toto.com, for example). `DocumentRoot` says where its pages are.

For each request, Apache compares the `Host` header with the names of its sites and picks the one that matches. If none matches, or if it's called by its IP address, it takes the first in the list, in alphabetical order of the files. That's why the default site is called `000-default.conf`: with its three zeros, it goes ahead of all the others. `apache2ctl -S` shows the sites Apache knows and the order in which it considers them.

For practice, host two sites on Ganvié:

@tp apache

Notice the step with the `/etc/hosts` file on the client. With no DNS for these two names, it's the quickest way to test a site before it's published. Developers use it every day.

## The reverse proxy

The pages you've just served were files sitting on the disk. But most of today's sites are programs: they build the page at each visit, from a database and from who you are. These programs are written in Python, JavaScript (Node), PHP, Java, Go… and each comes with its own little HTTP server, like uvicorn for the little market.

They're almost never exposed directly on the Internet. You make them listen locally, and put a solid web server in front of them, which receives the visitors and passes their requests on. That's the **reverse proxy**. "Reverse", because a classic proxy acts on behalf of clients, whereas this one represents the servers.

This setup has many advantages. The front server handles HTTPS, compression, static files and logs just once, for all the applications at the same time. It can spread visitors across several copies of the application. It absorbs slow or malicious connections, and the application is never in direct contact with the Internet. Services like Cloudflare, which protect millions of sites, are nothing more than huge reverse proxies spread across the planet.

With Apache, two modules are needed: `proxy`, which knows how to relay, and `proxy_http`, which knows how to do it over HTTP. Then two lines in the site description:

```
<VirtualHost *:80>
    ServerName marche.example
    ProxyPass / http://127.0.0.1:8000/
    ProxyPassReverse / http://127.0.0.1:8000/
</VirtualHost>
```

`ProxyPass` says: anything starting with `/` isn't looked for on the disk, but from the application. `ProxyPassReverse` handles the return path. If the application answers with a redirect to `http://127.0.0.1:8000/something`, Apache rewrites the address with the site's public name; otherwise the visitor would receive an address they can't reach.

@labo web vue=coupe node=serveur titre="Apache in front of the little market"
serveur: ss -tlnp => uvicorn listens on 127.0.0.1, port 8000
client: curl http://192.168.0.80:8000/ => unreachable from the network
serveur: apt install apache2 => the future proxy
serveur: a2enmod proxy proxy_http => the proxy's two modules
serveur: printf '<VirtualHost *:80>\n    ServerName marche.example\n    ProxyPass / http://127.0.0.1:8000/\n    ProxyPassReverse / http://127.0.0.1:8000/\n</VirtualHost>\n' > /etc/apache2/sites-available/marche.conf => the site description
serveur: a2ensite marche => turn the site on
serveur: systemctl reload apache2 => reread the configuration
client: echo "192.168.0.80 marche.example" >> /etc/hosts => the name, without DNS
client: curl -i http://marche.example/ => the shop, through Apache
serveur: journalctl -u marche => the application only sees 127.0.0.1
serveur: systemctl stop marche => the application stops…
client: curl -i http://marche.example/ => … Apache answers 503
serveur: tail -n 2 /var/log/apache2/error.log => and records why

Three details are worth pausing on.

In the response Sèna receives, the `Server` header says `uvicorn`, not Apache. Yet it was indeed Apache, on port 80, that the request reached. When it relays a response, Apache keeps the application's `Server` and `Date` headers. Nothing in the exchange really tells you how many intermediaries stand between you and the program that built the page.

In the application's log, every visit comes from 127.0.0.1. That's normal: as far as it's concerned, it's Apache asking. If it needs the real visitor's address, for a log or a request limit, it has to read it from the `X-Forwarded-For` header, which Apache adds as it relays. And it must only trust that header if it comes from its own proxy; otherwise anyone could invent an address for themselves.

When the application is stopped, the visitor gets **503 Service Unavailable**. Apache itself is perfectly fine. It's a troubleshooting classic: a 502 or 503 returned by a proxy almost always means the problem is behind it, in the application. So it's the application's log you need to read, or Apache's, which says who didn't answer.

ii [With nginx] The same setup takes a few lines in nginx, in a `server` block: `server_name marche.example;` then `location / { proxy_pass http://127.0.0.1:8000; }`. The words change, the idea stays the same.

Your turn to build it all, from installation to the basket:

@tp marche

## And encryption?

Everything you've seen in this lesson went in clear: the pages, the forms, and the little market's session number. Any device along the way could read them, and even change them, without anyone noticing. Today's Web no longer works like that. Almost every page arrives over HTTPS, that is, HTTP placed inside an encrypted tunnel, TLS.

That's the subject of the [next lesson](#/livre/tls): how that tunnel is built, what a certificate is, and how to get one for free to put Apache, and your little market, out of harm's way.

## Key points

HTTP is a conversation in text: a request (method, path, headers, possibly a body), then a response (code, headers, body). The first digit of the code tells you which side to look on for a fault. The `Host` header lets a single IP address host hundreds of sites. The protocol remembers nothing, and cookies fix that by giving the client a number the server can recognise. That number is as good as a password.

HTTP/2 put dozens of files through a single connection, and HTTP/3 left TCP for QUIC so that one loss no longer blocks any of them. On the server side, one virtual host per site, and in front of the applications, a reverse proxy that protects them and talks to the world on their behalf.

## Lesson project

@quiz
? How does Apache know which site to show, when several share the same IP address?
- From the client's source port
+ From the Host header sent by the client
- From the client's MAC address
= It's HTTP/1.1's most useful contribution. Without it, every site would need its own IPv4 address.
? A site answers you with 404. What can you conclude?
- The network is down
+ The network and the server work, but nothing exists at that address
- The server has crashed
= To answer 404, DNS, routing, TCP and the server all had to work. Only the requested path is wrong.
? After a form sent with POST, why answer with a 303 redirect rather than a page?
- To go faster
+ So that reloading the page doesn't send the form a second time
- Because POST can't receive a page
= The browser follows the redirect with a GET. If the user reloads, it's that GET they repeat, and the order isn't placed twice.
? What does an online shop's session cookie usually contain?
- The basket contents and the prices
- The user's password
+ A randomly drawn number that lets the server find the session
= The basket stays on the server. But whoever steals that number can pass themselves off as you: hence HttpOnly, Secure and HTTPS.
? What does HTTP/3 bring compared with HTTP/2?
- It finally encrypts the exchanges
+ It runs over QUIC, and a lost packet no longer blocks all the files at once
- It allows several sites per IP address
= HTTP/2 was already encrypted in practice. HTTP/3's gain comes from the transport: QUIC handles losses stream by stream, and connects faster.
? Behind a reverse proxy, an application answers the visitor with 503. Where should you look first?
- In DNS
- In the browser configuration
+ On the application side: is it running, is it listening in the right place?
= The proxy works, since it answered. It's the one it had to reach that didn't. Its error log says so in plain words.

@projet titre="One server, several sites, one application" questions=5 tp=apache,marche
