---
slug: networking-fundamentals
title: Networking fundamentals
course: foundations
level: beginner
minutes: 165
requires: it-fundamentals
summary: How data finds its way between machines, and how to read the traffic when something goes wrong.
objectives:
- Use the OSI and TCP/IP models to locate a fault or an attack
- Work out network ranges from an address and prefix
- Trace what DNS, DHCP and ARP do before the first byte of a web page arrives
- Read packet captures with Wireshark display filters
---
Nearly every attack crosses a network, and nearly every investigation ends up reading traffic. This module covers how addressing, name resolution and transport fit together, then puts you in front of captured packets.

=== lesson layers | Layers: OSI and TCP/IP | 14
goals: Name the layers and give an example of each; Explain encapsulation; Use layers to narrow down a fault

A network has to solve several separate problems: put bits on a wire, find the next machine, find the destination network, deliver to the right program, and agree on what the message means. Models split these into layers so that each can change without breaking the others.

| OSI layer | Name | Deals with | Example |
|---|---|---|---|
| 7 | Application | What the message means | HTTP, DNS |
| 6 | Presentation | Encoding and encryption | TLS, character sets |
| 5 | Session | Keeping a conversation open | RPC sessions |
| 4 | Transport | Delivery to a program | TCP, UDP |
| 3 | Network | Delivery between networks | IP, ICMP |
| 2 | Data link | Delivery to the next device | Ethernet, ARP |
| 1 | Physical | Bits on a medium | Cable, radio |

The **TCP/IP model** is what the internet actually uses. It has four layers: Link (OSI 1 and 2), Internet (3), Transport (4) and Application (5 to 7). OSI is a vocabulary; TCP/IP is an implementation. TLS shows the difference: people place it at layer 5, 6 or "between 4 and 7", and all of them are describing the same working protocol.

## Encapsulation

Each layer wraps the one above it. A web request becomes a TCP **segment**, inside an IP **packet**, inside an Ethernet **frame**. Every router along the way opens the frame, reads the IP header, and builds a new frame for the next hop. So MAC addresses change at every router, while the source and destination IP addresses normally stay the same unless something like NAT rewrites them.

## Using layers to troubleshoot

Work from the bottom up when a connection fails:

1. Is there a link light, or a Wi-Fi association? (1, 2)
2. Do you have an address, and can you reach the gateway? (3)
3. Can you reach a remote address by number? (3)
4. Is the port open? (4)
5. Does the name resolve, and does the service answer? (7)

--- check
? You can ping 203.0.113.10, but http://shop.example, hosted there, fails with "name not resolved". Which layer is at fault?
+ Application, because DNS is failing
- Network, because routing is broken
- Transport, because port 80 is closed
- Physical, because the cable is loose
> A successful ping proves layers 1 to 3 work. Name resolution is a job for DNS, an application-layer protocol.

? A packet crosses three routers with no NAT. What changes at every router?
+ The source and destination MAC addresses
- The source and destination IP addresses
- The source and destination TCP ports
- The payload of the application message
> Frames are rebuilt for each link, so MAC addresses are always local to one hop. IP addresses identify the two ends.

=== lesson addressing-and-subnets | IP addresses and subnetting | 18
goals: Read CIDR notation; Work out network, broadcast and usable hosts; Recognise private address ranges

An IPv4 address is 32 bits written as four numbers. A **prefix** such as `/24` says how many of those bits identify the network. The rest identify a host.

## A quick method

Take `192.168.10.77/26`.

1. A /26 leaves 32 − 26 = 6 host bits, so each block has 2⁶ = **64** addresses.
2. Blocks in the last octet start at 0, 64, 128 and 192.
3. 77 falls in the block that starts at 64.

| | |
|---|---|
| Network address | 192.168.10.64 |
| First usable host | 192.168.10.65 |
| Last usable host | 192.168.10.126 |
| Broadcast address | 192.168.10.127 |
| Usable hosts | 64 − 2 = 62 |

Two addresses in each ordinary subnet are reserved, for the network and the broadcast.

| Prefix | Mask | Addresses | Usable |
|---|---|---|---|
| /24 | 255.255.255.0 | 256 | 254 |
| /25 | 255.255.255.128 | 128 | 126 |
| /26 | 255.255.255.192 | 64 | 62 |
| /27 | 255.255.255.224 | 32 | 30 |
| /28 | 255.255.255.240 | 16 | 14 |
| /30 | 255.255.255.252 | 4 | 2 |

## Ranges worth memorising

- `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`: private, never routed on the internet (RFC 1918).
- `127.0.0.0/8`: this machine.
- `169.254.0.0/16`: link-local. Seeing one on a workstation usually means DHCP failed. In cloud environments, `169.254.169.254` serves instance metadata.

## Why security people subnet

A subnet boundary is a place to put a firewall rule. If payroll, guests and cameras share one network, one compromised camera can talk to payroll directly. **Segmentation** makes an attacker cross a control you can log and block.

IPv6 uses 128-bit addresses such as `2001:db8::12`. It is enabled by default on modern systems, so a firewall policy that only covers IPv4 covers half the network.

--- check
? How many usable hosts does a /28 give?
+ 14
- 16
- 28
- 30
> 32 − 28 = 4 host bits, 2⁴ = 16 addresses, minus network and broadcast.

? Which network does 10.0.5.200/25 belong to?
+ 10.0.5.128
- 10.0.5.0
- 10.0.5.192
- 10.0.5.200
> A /25 splits the last octet into blocks starting at 0 and 128. 200 is in the second.

=== lesson dns-dhcp-arp | DNS, DHCP and ARP | 16
goals: Describe what each protocol answers; Follow a DNS lookup; Explain how each can be abused

Before your browser sends a single web request, three quieter protocols have usually done their work.

## DHCP: who am I?

A new device broadcasts for help and a DHCP server leases it an address. The exchange is **DORA**: Discover, Offer, Request, Acknowledge. The lease also carries the gateway and DNS server.

*Abuse:* a rogue DHCP server can hand out its own address as the gateway or DNS server, placing itself in the middle. Switches defend against this with DHCP snooping.

## ARP: who has this address on my network?

IP addresses get packets to the right network. Inside it, frames need a MAC address. A device broadcasts "who has 10.0.5.1?" and the owner replies.

*Abuse:* ARP has no authentication. In **ARP spoofing**, an attacker sends false replies so that traffic for the gateway flows through their machine. A gateway whose MAC address suddenly changes, or two IP addresses sharing one MAC, are the usual signs.

## DNS: what is the address for this name?

Your machine asks a **recursive resolver**, which does the legwork:

1. A root server says who runs `.example`.
2. The `.example` servers say who runs `shop.example`.
3. That domain's own server gives the answer, which is cached for its **TTL**.

| Record | Holds |
|---|---|
| A / AAAA | IPv4 / IPv6 address |
| CNAME | Another name to look up instead |
| MX | Mail servers |
| TXT | Text, often SPF and domain verification |
| NS | The domain's name servers |

*Abuse:* almost every network lets DNS out, so attackers use it as a hidden channel. In **DNS tunnelling**, data is encoded into names such as `4e6f77206973.x9.badzone.example`. Long random-looking labels, many unique subdomains of one domain and unusual volumes of TXT queries give it away.

--- check
? A workstation's ARP table shows the gateway and a colleague's laptop with the same MAC address. What does that suggest?
+ The laptop may be answering ARP for the gateway
- The gateway has run out of DHCP leases to give
- DNS has cached the wrong address for the laptop
- The laptop is on a different subnet from you
> One MAC claiming two addresses is the classic trace of ARP spoofing. Check that MAC against the real gateway before acting.

? Which pattern looks most like DNS tunnelling?
+ Thousands of long, unique subdomains of one domain
- Repeated lookups for a popular search engine
- One lookup that returns two A records
- A CNAME that points to a content network
> Tunnels need every query to be unique so that caches do not swallow the data, which produces many long random labels under one domain.

=== lesson transport-and-web | TCP, UDP, HTTP and HTTPS | 16
goals: Compare TCP and UDP; Read the three-way handshake; Say what HTTPS hides and what it does not

## Ports

An address gets traffic to a machine; a **port** gets it to a program. Servers listen on well-known ports, and clients use a random high one.

| Port | Service | | Port | Service |
|---|---|---|---|---|
| 22 | SSH | | 443 | HTTPS |
| 25 | SMTP | | 445 | SMB |
| 53 | DNS | | 3306 | MySQL |
| 80 | HTTP | | 3389 | RDP |

## TCP

TCP numbers every byte, acknowledges what arrives and resends what does not. A connection opens with three packets:

```
client  SYN      server
client  SYN/ACK  server   (server replies)
client  ACK      server
```

Port scanners rely on this. A **SYN/ACK** reply means open, **RST** means closed, and silence usually means a firewall dropped the packet. One client sending SYNs to hundreds of ports and never finishing the handshake is a scan.

## UDP

UDP just sends. There is no handshake, ordering or retry, which suits DNS, voice and games. It also makes the source address easy to forge, so UDP services are used in amplification attacks.

## HTTP and HTTPS

HTTP is a text conversation:

```http
GET /orders/81 HTTP/1.1
Host: shop.example
Cookie: session=9b1f...

HTTP/1.1 200 OK
Content-Type: text/html
```

HTTPS is the same conversation inside **TLS**, which gives confidentiality, integrity and proof of the server's identity. An observer on the network still sees the two IP addresses, the port, the timing and volume, and usually the server name from the TLS handshake. They do not see the path, headers, cookies or content.

A padlock means the connection is private. It says nothing about whether the site is honest: phishing sites have valid certificates too.

--- check
? A scanner sends SYN to port 8443 and gets no reply at all. What is the most likely state?
+ Filtered by a firewall
- Open and accepting connections
- Closed with nothing listening
- Open, but using UDP
> An open port answers SYN/ACK and a closed one answers RST. Silence usually means something dropped the packet on the way.

? Which detail can someone on the same Wi-Fi normally still see when you use HTTPS?
+ Which server address you connect to
- The page path you requested
- The cookies your browser sent
- The text you typed into a form
> TLS protects the content of the HTTP exchange. IP addresses and ports sit outside it because routers need them.

=== lesson moving-and-filtering | Switches, routers, firewalls, NAT and VPN | 15
goals: Compare switching and routing; Read a simple firewall rule set; Explain what NAT and VPNs do and do not protect

## Switches and routers

A **switch** moves frames inside one network. It learns which MAC address is behind which port. A **router** moves packets between networks, using a table that maps destination ranges to next hops and choosing the most specific match.

VLANs split one physical switch into several logical networks. Traffic between VLANs must pass a router or firewall, which gives you a control point.

## Firewalls

A firewall compares traffic with an ordered rule list. **The first match wins**, so order matters:

| # | Source | Destination | Port | Action |
|---|---|---|---|---|
| 1 | 10.0.5.0/24 | 10.0.9.10 | 443 | allow |
| 2 | 10.0.5.0/24 | 10.0.9.10 | any | deny |
| 3 | any | any | any | deny |

Rule 3 is **default deny**: anything not explicitly allowed is refused. A **stateful** firewall also remembers connections, so it lets replies to an allowed request back in without a separate rule.

Outbound rules are often forgotten. Malware usually connects *out*, so a server that has no reason to browse the web should not be able to.

## NAT

**Network address translation** lets many private addresses share one public one by rewriting addresses and ports. Unsolicited inbound traffic has no matching entry and is dropped. That is a useful side effect, not a security policy, and it does nothing about outbound connections.

It also affects investigations. A public IP in a log may represent a whole office. To find the machine, you need the NAT log with the port and time.

## VPN

A VPN builds an encrypted tunnel to another network. It protects traffic between you and the VPN server. It does not make the far side trustworthy, clean an infected laptop, or make you anonymous to the provider. A compromised laptop with a VPN is an attacker with a VPN, which is why remote access should use multi-factor authentication and reach only what the user needs.

> **Further reading:** [Wireshark display filter reference](https://www.wireshark.org/docs/dfref/), [RFC 1918](https://www.rfc-editor.org/rfc/rfc1918)

--- check
? Using the rule table in this lesson, what happens to SSH (port 22) from 10.0.5.8 to 10.0.9.10?
+ Rule 2 denies it
- Rule 1 allows it
- Rule 3 denies it
- No rule matches it
> Rule 1 only covers port 443. Rule 2 covers any port between the same addresses, so it matches first and evaluation stops.

? A log shows an attack from your office's public address. What do you need to identify the machine?
+ NAT records with the port and time
- The MAC address in the web server's log
- The DNS record of the office domain
- The subnet mask of the office network
> Many machines share the public address. Only the translation table, matched by port and time, links it to one internal host.

=== final
? Which layer do routers primarily work at?
+ Network
- Data link
- Transport
- Application
> Routers forward packets by IP address, which is a network-layer concept.

? What is the broadcast address of 172.16.8.0/26?
+ 172.16.8.63
- 172.16.8.64
- 172.16.8.127
- 172.16.8.255
> A /26 has 64 addresses, so this block runs from .0 to .63 and the last one is the broadcast.

? A workstation has the address 169.254.33.7. What probably happened?
+ It could not reach a DHCP server
- It received a public internet address
- Its DNS server returned no result
- It joined the network through a VPN
> Systems assign themselves a link-local address when no DHCP server answers.

? Put simply, what does ARP answer?
+ Which MAC address has this IP address
- Which IP address has this domain name
- Which port is this service using
- Which route leads to this network
> ARP links layer 3 addresses to layer 2 addresses inside one network.

? Which reply shows that a TCP port is closed?
+ RST
- SYN/ACK
- ACK
- FIN
> A host with nothing listening on the port answers a SYN with a reset.

? Which Wireshark filter shows only DNS traffic from 10.0.5.8?
+ ip.src == 10.0.5.8 && dns
- ip.dst == 10.0.5.8 && dns
- dns.src = 10.0.5.8
- host 10.0.5.8 port 53
> ip.src matches the sender and dns matches the protocol. The last option is capture-filter syntax, which display filters do not accept.

? What is the main security value of splitting a network into segments?
+ An intruder must cross a control to move further
- Every device gets a faster connection
- Traffic inside each segment is encrypted
- Devices no longer need their own updates
> Segmentation limits how far one compromised machine can reach and creates points where traffic can be logged and blocked.

? Which claim about HTTPS is true?
+ It protects content in transit, not the site's honesty
- It proves that the site's owner is trustworthy
- It hides which server you are connecting to
- It stops malware from being downloaded
> A certificate proves you are talking to the named server. Attackers can get certificates for their own domains.
