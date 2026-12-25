# Le réseau de votre maison

résumé: Box, Wi-Fi, téléphones, télé, ampoules connectées : qui fait quoi chez vous, et comment le voir depuis votre machine.

Faites le compte. Les téléphones de la maison, l'ordinateur portable, la télé, la console, peut-être une enceinte qui écoute vos ordres, une imprimante, une caméra, une montre, une ampoule qui change de couleur… Dans beaucoup de foyers, on dépasse facilement la dizaine d'appareils connectés. Tous parlent en même temps, souvent sans que personne ne s'en rende compte.

Ensemble, ils forment un **réseau**. Avant d'aller explorer Internet, faisons le tour du propriétaire.

## Un réseau, c'est quoi ?

Un réseau, ce sont des appareils **reliés entre eux** (par des câbles, par les ondes, par la lumière dans une fibre) et qui **échangent des messages en suivant des règles communes**. Sans lien, pas de réseau. Sans règles, non plus : deux machines reliées qui ne parlent pas la même langue n'ont rien à se dire.

Votre maison a son propre petit réseau, qu'on appelle un **réseau local**, ou **LAN** (_Local Area Network_). Il a une frontière bien nette : la box. D'un côté, vos appareils, qui se parlent entre eux. De l'autre, l'opérateur, puis le reste du monde.

Et Internet ? C'est simplement l'ensemble de tous ces réseaux, reliés les uns aux autres : le vôtre, celui de votre voisin, celui de votre école, celui d'un hébergeur de vidéos, celui d'une banque. Des dizaines de milliers de réseaux qui acceptent de transmettre les messages des autres. Nous y reviendrons à la séance suivante.

## Le tour du propriétaire

Les appareils de la maison n'ont pas tous le même rôle.

- **Les clients.** Téléphone, ordinateur, télé, console : ils demandent des choses (une page, une vidéo, une partie en ligne) et affichent la réponse. Ce sont eux que vous utilisez.
- **Les objets connectés.** Enceinte, caméra, thermostat, prise, ampoule : de petits appareils qui parlent souvent à un serveur chez leur fabricant, même quand vous ne leur demandez rien.
- **La box.** Le chef d'orchestre. Nous allons la regarder de près.
- **Parfois, des renforts.** Un répéteur ou des bornes Wi-Fi supplémentaires pour couvrir toute la maison (un système _mesh_), un petit switch pour avoir plus de prises, ou des boîtiers qui font passer le réseau par les fils électriques (le CPL).

Votre maison a peut-être aussi une **imprimante** ou un **NAS** (un disque partagé) : eux reçoivent des demandes des autres appareils. Ils jouent le rôle de **serveurs**, à leur petite échelle.

ii [Client, serveur] Un client demande, un serveur répond. Ce n'est pas une question de taille : votre téléphone devient serveur quand il partage sa connexion, et un énorme ordinateur de centre de données est client quand il télécharge une mise à jour. Nous en reparlerons au niveau 3.

## La box, ce couteau suisse

Une box ressemble à un simple boîtier avec des lumières. En réalité, elle cache au moins cinq appareils différents, que les entreprises achètent séparément.

| Le métier | Ce qu'il fait chez vous | Vous l'étudierez |
|---|---|---|
| **Modem** | Traduit le signal de l'opérateur (lumière dans la fibre, signal électrique sur la ligne téléphonique, ondes 4G ou 5G) en messages que vos appareils comprennent | Niveau 1 |
| **Switch** | Relie les appareils branchés par câble aux prises à l'arrière | Niveau 1 |
| **Point d'accès Wi-Fi** | Relie les appareils sans fil | Niveau 1 |
| **Routeur** | Fait passer les messages entre la maison et Internet, dans les deux sens | Niveau 2 |
| **Serveur DHCP** | Donne une adresse à chaque appareil qui arrive, sans que vous ayez rien à régler | Niveau 4 |
| **Relais DNS** | Traduit les noms comme `www.wikipedia.org` en adresses, ou transmet la question plus loin | Niveau 4 |
| **Pare-feu et NAT** | Partage l'adresse de la maison entre tous les appareils, et bloque les visiteurs non invités | Niveaux 3 et 5 |

Ajoutez à cela le téléphone fixe et la télévision, qui passent aujourd'hui eux aussi par Internet, et vous comprenez pourquoi, quand la box redémarre, toute la maison s'arrête.

!! Quand « Internet ne marche pas », la panne n'est pas toujours là où on croit. Le Wi-Fi peut fonctionner alors que le modem a perdu la ligne ; la ligne peut fonctionner alors que le serveur de noms ne répond plus. Tout ce cours va vous apprendre à savoir **lequel** de ces métiers est en panne.

## Deux sortes d'adresses

Pour qu'un message arrive, il faut une adresse, comme pour le courrier. Votre réseau en utilise de deux sortes.

À l'intérieur de la maison, la box distribue des **adresses privées**. Elles ressemblent souvent à `192.168.1.23` ou `192.168.0.50`. Votre voisin a exactement les mêmes chez lui, et ce n'est pas un problème : ces adresses ne sortent jamais de la maison.

Vers l'extérieur, toute la maison se présente avec **l'adresse publique** de la box, une seule pour tous les appareils. C'est la box qui se souvient de qui a demandé quoi, pour renvoyer chaque réponse au bon appareil. Chez certains opérateurs, surtout sur les réseaux mobiles, même cette adresse publique est partagée entre plusieurs clients.

Ce partage existe parce que les adresses de l'ancienne génération, **IPv4**, sont presque toutes distribuées depuis le début des années 2010. La nouvelle génération, **IPv6**, en offre tellement que chaque appareil peut avoir la sienne, visible du monde entier. Votre box en distribue sans doute déjà : chez beaucoup d'opérateurs, une bonne partie du trafic passe aujourd'hui en IPv6, sans que personne ne s'en aperçoive.

ii Les adresses IPv6 sont longues : `2a01:e0a:1f3:4c50::23`. Pas d'inquiétude, une séance entière leur est consacrée au niveau 2.

## Voir tout ça depuis votre machine

Assez de théorie : allons lire la carte d'identité réseau d'une machine. Voici une maison simulée, avec un PC sous Linux, un PC sous Windows et une box reliée à Internet. Cliquez sur les commandes, une par une.

@labo maison vue=reseau node=moi titre="La maison, vue de l'intérieur"
moi: ip -br a => l'adresse de chaque carte réseau, en version courte
moi: ip route => par où sortent les messages
moi: cat /etc/resolv.conf => qui traduit les noms en adresses
win: ipconfig => les mêmes informations, côté Windows
moi: ping -c 1 192.168.0.254 => la box est-elle là ?

Que faut-il lire dans tout ça ?

- **`ip -br a`** liste les cartes réseau. `lo` est une carte imaginaire, qui permet à la machine de se parler à elle-même. `eth0` est la vraie carte, et on y lit l'adresse : `192.168.0.50`. L'autre adresse, qui commence par `fe80::`, est une adresse IPv6 que la carte se donne toute seule.
- **`ip route`** dit par où partent les messages. La ligne `default via 192.168.0.254` signifie : « pour tout ce qui ne se trouve pas dans la maison, passe par la box ». On appelle la box la **passerelle par défaut**.
- **`/etc/resolv.conf`** donne le serveur à qui demander l'adresse d'un nom. Ici aussi, c'est la box.
- **`ipconfig`**, sous Windows, rassemble tout : l'adresse IPv4, le masque (nous verrons à quoi il sert), et la passerelle par défaut.

Cliquez sur les lignes marquées **?** dans le terminal : le simulateur vous dit d'où vient chaque information.

### Et sur votre vraie machine ?

Les mêmes commandes fonctionnent chez vous :

| Système | Pour voir l'adresse | Pour voir la passerelle |
|---|---|---|
| Linux | `ip a` | `ip route` |
| Windows (invite de commandes ou PowerShell) | `ipconfig` | `ipconfig` |
| macOS | `ipconfig getifaddr en0` | `route -n get default` |
| Android, iPhone | Réglages, Wi-Fi, puis le réseau connecté | même endroit |

Comparez avec le simulateur : vous trouverez probablement une adresse privée en `192.168…` ou en `10…`, et la box comme passerelle.

ee [Avant / aujourd'hui] Pendant longtemps, sous Linux, on utilisait `ifconfig` et `route`. Ces commandes existent encore, mais elles ne sont plus installées par défaut sur la plupart des systèmes, et elles ignorent une partie de ce que le système sait faire. Leur remplaçante, `ip`, fait tout, et c'est elle que nous utiliserons.

## Câble ou Wi-Fi ?

Votre ordinateur peut rejoindre le réseau par un câble ou par le Wi-Fi. Le résultat est le même pour les adresses et pour Internet. La différence est dans la qualité du lien :

- le **câble** est stable, rapide, et personne ne le partage avec vous : c'est le choix des consoles, des ordinateurs fixes et de tout ce qui doit répondre vite ;
- le **Wi-Fi** est pratique, mais l'air est partagé entre tous les appareils, et entre vous et vos voisins. Les murs, la distance et le micro-ondes s'en mêlent.

@photo prise-box | Un câble Ethernet branché dans l'une des prises numérotées d'une box

Le niveau 1 vous expliquera pourquoi, et comment tirer le meilleur des deux.

## Ce qu'il faut retenir

- Un réseau, ce sont des appareils reliés qui échangent des messages selon des règles communes.
- La maison forme un réseau local ; Internet, c'est l'ensemble des réseaux reliés entre eux.
- La box fait plusieurs métiers à la fois : modem, switch, Wi-Fi, routeur, DHCP, relais DNS, pare-feu.
- À l'intérieur, des adresses privées ; vers l'extérieur, l'adresse publique de la box. En IPv6, chaque appareil peut avoir sa propre adresse publique.
- `ip a`, `ip route` et `ipconfig` donnent la carte d'identité réseau d'une machine.

## Projet de la séance

Faites l'inventaire de la maison simulée, sous Linux puis sous Windows. Puis répondez aux questions.

@tp inventaire

@quiz
? Quel métier de la box donne une adresse à votre téléphone quand il rejoint le Wi-Fi ?
- Le modem
+ Le serveur DHCP
- Le relais DNS
= Le DHCP distribue les adresses. Le modem, lui, ne parle qu'à l'opérateur.
? Votre voisin a lui aussi l'adresse 192.168.1.23 chez lui. Est-ce un problème ?
- Oui, deux machines ne peuvent pas avoir la même adresse
+ Non, ce sont des adresses privées : elles ne sortent jamais de chaque maison
- Oui, mais seulement s'ils ont le même opérateur
= Vers Internet, chacun se présente avec l'adresse publique de sa propre box.
? Dans la sortie de `ip route`, que signifie « default via 192.168.0.254 » ?
- Que la machine a l'adresse 192.168.0.254
+ Que tout ce qui ne reste pas dans la maison passe par la box
- Que le Wi-Fi est désactivé
= C'est la passerelle par défaut, la porte de sortie du réseau local.
? Pourquoi un jeu en ligne marche-t-il souvent mieux par câble qu'en Wi-Fi ?
- Le câble donne une adresse différente
+ L'air est partagé et perturbé, le câble ne l'est pas
- Le Wi-Fi n'utilise pas Internet
= Avec le câble, le lien est stable et réservé à votre machine : moins d'attente et moins de pertes.
? Quelle commande remplace aujourd'hui `ifconfig` sous Linux ?
- `ipconfig`
+ `ip`
- `netsh`
= `ipconfig` est la commande de Windows. Sous Linux, `ip a` et `ip route` font tout le travail.

@projet titre="L'inventaire de la maison" questions=4 tp=inventaire
