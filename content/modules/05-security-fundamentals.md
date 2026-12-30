---
slug: security-fundamentals
title: Security fundamentals
course: security-core
level: beginner
minutes: 140
requires: networking-fundamentals
summary: The ideas behind every control - what you protect, from whom, and how to decide what is worth doing.
objectives:
- Use confidentiality, integrity and availability to describe any incident
- Tell encryption, hashing, encoding and signing apart
- Compare access control models and apply least privilege
- Rank risks and choose a treatment you can defend
---
Tools change every year. The ideas in this module do not. They let you walk into an unfamiliar system and ask useful questions, and they are the shared language you will use with managers, auditors and engineers.

=== lesson cia-and-identity | The CIA triad, authentication and authorisation | 15
goals: Classify incidents by the property that failed; Separate authentication from authorisation; Choose stronger authentication factors

## Three properties

- **Confidentiality:** only the right people can read it.
- **Integrity:** it is correct and has not been changed without permission.
- **Availability:** it works when it is needed.

| Incident | Property that failed |
|---|---|
| Customer database published online | Confidentiality |
| Supplier's bank details quietly edited | Integrity |
| Ransomware encrypts the file server | Availability, and usually confidentiality too |
| Website offline during a flood of traffic | Availability |

Controls often trade one property for another. Locking an account after three wrong passwords protects confidentiality, and also lets anyone lock a colleague out. A hospital and a bank will choose differently, and both can be right.

## Who are you, and what may you do?

**Authentication** establishes identity. **Authorisation** decides what that identity may do. They fail separately. A site can check your password perfectly and still show you another customer's invoice because nobody checked that it was yours.

Factors come in three kinds: something you **know** (a password), something you **have** (a phone or security key) and something you **are** (a fingerprint). Multi-factor authentication needs two *different* kinds. A password plus a security question is one factor twice.

| Method | Resists phishing? |
|---|---|
| Password alone | No |
| Code by SMS | No, and it can be redirected by SIM swapping |
| Code from an app | No, a fake site can relay it |
| Passkey or hardware security key | Yes, it is bound to the real site's domain |

Any second factor is far better than none. For administrators, use the last row.

**Accounting**, the third A, records who did what. Without it, you cannot investigate anything.

--- check
? An employee with a valid login changes an ID in the address bar and sees another department's salaries. What failed?
+ Authorisation
- Authentication
- Availability
- Encryption
> The system knew who they were. It did not check whether that person may see this record.

? Which pair is real multi-factor authentication?
+ A password and a hardware security key
- A password and a security question
- A fingerprint and a face scan
- A PIN and a password
> The factors must be of different kinds. The other pairs repeat one kind.

=== lesson cryptography-basics | Encryption, hashing and signatures | 18
goals: Choose the right tool for a cryptographic job; Explain why passwords are hashed slowly; Describe what a digital signature proves

Four operations are constantly confused.

| Operation | Reversible? | Needs a key? | Purpose |
|---|---|---|---|
| Encoding (Base64) | Yes, by anyone | No | Transport |
| Encryption (AES, ChaCha20) | Yes, with the key | Yes | Confidentiality |
| Hashing (SHA-256) | No | No | Integrity, fingerprints |
| Signing (Ed25519, RSA) | Not applicable | Private key | Authenticity and integrity |

Base64 is not security. If you see `cGFzc3dvcmQ=` in a configuration file, the password is in plain sight.

## Symmetric and asymmetric

**Symmetric** encryption uses one shared key. It is fast, but both sides need the key first. **Asymmetric** cryptography uses a pair: what one key does, only the other can undo or verify. It is slower, so real protocols combine them. TLS uses asymmetric cryptography to authenticate the server and agree on a key, then switches to symmetric encryption for the data.

## Storing passwords

A fast hash is the wrong tool for passwords. A graphics card can try billions of SHA-256 guesses each second. Password hashes such as **Argon2id**, scrypt and bcrypt are slow on purpose, and Argon2id also needs a lot of memory for each guess.

A **salt** is a unique random value stored with each hash. It makes identical passwords produce different hashes and makes precomputed tables useless. A salt is not secret.

## Digital signatures

To sign, you hash the message and transform the hash with your **private** key. Anyone with your **public** key can verify that the message has not changed and that the private key holder signed it.

A signature does not hide the message, and it only means something if you know the public key really belongs to the signer. That is the job of certificates and certificate authorities.

> Do not design your own cryptography. Use a maintained library, and use it the way its documentation says.

--- check
? Two users choose the same password, but their stored hashes differ. Why?
+ Each hash was made with a different salt
- The hash function gives random results
- One of the passwords was encrypted instead
- The database stores hashes in reverse order
> A unique salt is mixed in before hashing, so equal passwords no longer look equal.

? You need to prove that a software update came from you and was not altered. What do you use?
+ A signature made with your private key
- Encryption with the customer's public key
- A Base64 copy of the update
- A SHA-256 hash on the same download page
> A hash on the same page can be replaced along with the file. Only the holder of the private key can make a valid signature.

=== lesson access-control-and-policy | Access control, policies and frameworks | 15
goals: Compare DAC, MAC, RBAC and ABAC; Apply least privilege and separation of duties; Know what common frameworks are for

## Models

| Model | Who decides | Example |
|---|---|---|
| Discretionary (DAC) | The owner of the resource | File sharing on a laptop |
| Mandatory (MAC) | A central policy nobody can override | SELinux, classified systems |
| Role-based (RBAC) | Your job role | "Nurses can read ward records" |
| Attribute-based (ABAC) | Rules over attributes | "Managers, from a company device, in office hours" |

CyberLab uses RBAC. Students, instructors and administrators have different permissions, and the server checks them on every request.

## Principles that outlast products

- **Least privilege:** give the minimum access, for the minimum time.
- **Separation of duties:** the person who creates a payment does not approve it.
- **Defence in depth:** assume each control will fail, and put another behind it.
- **Fail securely:** when a check errors, deny.
- **Need to know:** seniority is not a reason for access.

Access tends to accumulate. People change teams and keep their old rights, which is known as **privilege creep**. Regular access reviews, where a manager confirms each person's rights, are dull and effective.

## Policy, standard, procedure

A **policy** states intent: "Laptops must be encrypted." A **standard** makes it measurable: "Full-disk encryption with AES-256." A **procedure** gives the steps. A **guideline** is advice.

## Frameworks

- **NIST Cybersecurity Framework 2.0:** Govern, Identify, Protect, Detect, Respond, Recover. Good for describing a whole programme.
- **ISO/IEC 27001:** a certifiable management system.
- **CIS Controls:** a prioritised list of practical safeguards. A good first answer to "where do we start?"
- **OWASP ASVS:** detailed requirements for applications.

Frameworks organise work. Passing an audit is evidence of a process, not proof of security.

> **Further reading:** [NIST CSF 2.0](https://www.nist.gov/cyberframework), [CIS Controls](https://www.cisecurity.org/controls)

--- check
? A developer moved to marketing two years ago and still has production database access. What is this called?
+ Privilege creep
- Separation of duties
- Defence in depth
- Mandatory access control
> Rights were added over time and never removed. Access reviews and leaver or mover processes catch it.

? "The person who requests a refund cannot approve it." Which principle is this?
+ Separation of duties
- Least privilege
- Need to know
- Mandatory access control
> Splitting the steps means one dishonest or compromised account is not enough to commit the fraud.

=== lesson risk-and-threats | Threat modelling, risk and vulnerability management | 17
goals: Run a small threat model; Score and treat a risk; Prioritise vulnerabilities by more than CVSS

## Words with precise meanings

- A **threat** is something that could cause harm: a criminal group, a flood, a tired administrator.
- A **vulnerability** is a weakness it could use.
- **Risk** combines the likelihood that it happens with the impact if it does.

An unpatched server in a locked room with no network has a vulnerability and very little risk.

## Threat modelling

Four questions, from the Threat Modeling Manifesto, are enough to start:

1. What are we working on?
2. What can go wrong?
3. What are we going to do about it?
4. Did we do a good enough job?

For the second question, **STRIDE** is a useful prompt:

| Threat | Violates |
|---|---|
| **S**poofing | Authentication |
| **T**ampering | Integrity |
| **R**epudiation | Accountability |
| **I**nformation disclosure | Confidentiality |
| **D**enial of service | Availability |
| **E**levation of privilege | Authorisation |

Draw the system, mark where data crosses from less trusted to more trusted, and walk through the letters at each crossing.

## Treating risk

You can **mitigate** it (add a control), **transfer** it (insurance, a contract), **avoid** it (do not do the thing) or **accept** it. Acceptance is legitimate when an accountable person decides it knowingly and it is written down. Ignoring a risk is not accepting it.

## Vulnerability management

A scanner returns 4,000 findings. You can fix 200 this month. CVSS rates severity from 0 to 10, but severity is not risk. Add:

- **Is it being exploited?** The CISA Known Exploited Vulnerabilities catalogue lists confirmed cases, and EPSS estimates the probability.
- **Is it exposed?** Internet-facing beats isolated.
- **What is on the asset?** Payment data beats a test page.

A CVSS 7.5 on the public VPN gateway that is under active attack comes before a 9.8 on an isolated lab machine. After fixing, scan again. An unverified fix is a hope.

--- check
? Which item should be patched first?
+ CVSS 7.5, exploited in the wild, on the public VPN gateway
- CVSS 9.8, no known exploit, on an isolated lab machine
- CVSS 8.1, on a server that is already being retired tonight
- CVSS 9.0, on a feature that is not installed anywhere
> Exposure and active exploitation raise likelihood far more than a couple of CVSS points raise severity.

? The company buys insurance against ransomware losses. Which treatment is this?
+ Transfer
- Avoid
- Mitigate
- Accept
> Insurance moves part of the financial impact to someone else. It does not make the attack less likely.

=== final
? An attacker changes grades in a school system without anyone noticing. Which property failed?
+ Integrity
- Availability
- Confidentiality
- Accountability only
> Data was altered without authorisation.

? Which login method best resists a convincing phishing page?
+ A passkey
- A 20-character password
- A code from an authenticator app
- A code sent by SMS
> Passkeys are bound to the real domain, so a look-alike site gets nothing useful. Passwords and codes can be typed into it and relayed.

? You find dXNlcjpwYXNz in an HTTP header. What is it?
+ Base64 text that anyone can decode
- A user name encrypted with an AES key
- A salted password hash
- A digital signature
> It decodes to user:pass. Encoding offers no confidentiality.

? Why is Argon2id better than SHA-256 for passwords?
+ It is deliberately slow and memory-hungry
- It can be reversed if a user forgets
- It produces a much longer output
- It does not need a salt
> The cost of each guess is what protects a stolen database.

? A signature on a document verifies with Amira's public key. What does that prove?
+ The holder of her private key signed this exact content
- Only Amira and the people she chose can read the document
- The document has never been copied
- Amira wrote the document herself
> Signatures give authenticity and integrity. They say nothing about secrecy or authorship.

? In STRIDE, which letter covers a user becoming an administrator?
+ E, elevation of privilege
- S, spoofing
- I, information disclosure
- R, repudiation
> They keep their identity but gain rights they should not have.

? A manager signs a document stating that a known risk will be left as it is until a system is replaced. What is this?
+ Risk acceptance
- Risk avoidance
- Risk transfer
- Negligence
> An informed, recorded decision by someone accountable is a valid treatment.

? An access check crashes because its database is offline. What should the application do?
+ Deny the request
- Allow the request and log it
- Allow only read access
- Use the result from the last user
> Fail securely: when the answer is unknown, the answer is no.
