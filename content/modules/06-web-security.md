---
slug: web-application-security
title: Web application security
course: offensive-security
level: intermediate
minutes: 190
requires: security-fundamentals
summary: How web applications break, seen from the request, and how to fix each class of flaw properly.
objectives:
- Read and modify HTTP requests to reason about what a server trusts
- Explain SQL injection, XSS, CSRF, SSRF and broken access control at the code level
- Recommend a fix that removes the cause instead of hiding the symptom
- Map findings to the OWASP Top 10
---
A web server receives text from strangers and acts on it. Most web vulnerabilities come from one mistake: treating part of that text as something more trusted than it is.

The labs use small simulated applications that exist only inside CyberLab. They respond the way a vulnerable application would, but no real database, server or page is involved. Use what you learn on systems you own or are authorised to test.

=== lesson requests-and-sessions | Requests, cookies and sessions | 16
goals: Identify every input in an HTTP request; Explain how sessions work; Set cookie attributes that matter

## Everything in a request is input

```http
POST /api/orders/81/cancel?reason=late HTTP/1.1
Host: shop.example
Cookie: session=Xk29...
User-Agent: Mozilla/5.0
Content-Type: application/json

{"notify": true, "refund": 40.00}
```

The path, query, headers, cookies and body all come from the client. Browser-side validation helps honest users make fewer mistakes, but anyone can send this text with a proxy or `curl`. So the server has to ask, for example: may *this user* cancel *order 81*? Why is the client telling us the refund amount at all?

## Sessions

HTTP does not remember you. After login, the server creates a random **session ID**, stores who it belongs to and sends it in a cookie. The browser returns it with every request. Whoever holds the ID *is* you, as far as the server knows.

```http
Set-Cookie: session=Xk29...; HttpOnly; Secure; SameSite=Lax; Path=/
```

| Attribute | Stops |
|---|---|
| `HttpOnly` | JavaScript reading the cookie |
| `Secure` | Sending it over plain HTTP |
| `SameSite=Lax` or `Strict` | Sending it with most cross-site requests |

## Authentication weaknesses to look for

- No limit on login attempts, which allows **credential stuffing** with passwords leaked from other sites.
- Messages that differ for "unknown user" and "wrong password", which let an attacker list valid accounts.
- A session ID that stays the same after login (**session fixation**), or stays valid after logout.
- Reset links that are guessable, reusable or never expire.

--- check
? A form hides the price field and sends it back on checkout. What is the flaw?
+ The server trusts a value the client controls
- The price is visible in the page source
- Hidden fields are removed by some browsers
- The form should use GET instead of POST
> Hidden means not displayed. The client can change any field, so the server must look the price up itself.

? Which cookie attribute stops an injected script from reading the session ID?
+ HttpOnly
- Secure
- SameSite
- Path
> HttpOnly cookies are sent with requests but are not available to document.cookie. The script can still act as the user while the page is open.

=== lesson injection | SQL injection and cross-site scripting | 20
goals: Show how data becomes code in both flaws; Distinguish reflected, stored and DOM XSS; Apply the right fix

These two look different and have the same cause: **data is placed inside code without a boundary**.

## SQL injection

```js
// Vulnerable: input becomes part of the SQL text
db.query("SELECT * FROM users WHERE email = '" + email + "'");
```

If `email` is `' OR 1=1 -- `, the database receives:

```sql
SELECT * FROM users WHERE email = '' OR 1=1 -- '
```

The quote closes the string, `OR 1=1` is always true, and `--` turns the rest into a comment. The query now returns every user.

The fix is a **parameterised query**. The SQL text and the values travel separately, so a value can never change the query's structure:

```js
db.query("SELECT * FROM users WHERE email = $1", [email]);
```

Removing quotes from input is not a fix. It breaks names like O'Brien and misses numeric contexts and other encodings. Table and column names cannot be parameters, so choose those from a fixed list in your own code. As a second layer, give the application's database account only the rights it needs.

## Cross-site scripting

XSS is the same mistake with HTML. If a comment is inserted into a page as raw HTML, a visitor's comment can contain a script, and it runs with the site's authority in other visitors' browsers.

| Type | Where the payload lives |
|---|---|
| Reflected | In the request, echoed straight back |
| Stored | Saved by the server and shown to others |
| DOM-based | Handled entirely by client-side code |

The fix is **output encoding for the context**: `<` becomes `&lt;` in HTML. Modern frameworks such as React do this by default, so look for the places that opt out: `dangerouslySetInnerHTML`, `innerHTML` and `v-html`. URLs need a check too, because `javascript:` links run code. If you must accept rich text, use a maintained sanitiser.

A **Content Security Policy** that blocks inline scripts is a valuable second layer. It limits the damage when an encoding step is missed.

--- check
? What makes a parameterised query safe?
+ The value is sent separately from the SQL text
- Quotes in the value are removed first
- The query is encrypted on its way
- The database checks the value for keywords
> The database parses the statement before it sees the value, so the value cannot add new syntax.

? User names are saved and later shown as raw HTML to administrators. Which flaw is that?
+ Stored XSS
- Reflected XSS
- SQL injection
- CSRF
> The payload is saved and runs later for someone else. Reaching an administrator makes it especially serious.

=== lesson access-and-forgery | Broken access control, CSRF and SSRF | 20
goals: Test for IDOR; Explain why CSRF works and what stops it; Describe the danger of SSRF in cloud environments

## IDOR

An **insecure direct object reference** happens when a server looks up an object by the ID it was given and does not check that the user may see it.

```js
// Vulnerable
const invoice = await db.invoice.find({ id: params.id });

// Fixed: ownership is part of the query
const invoice = await db.invoice.find({ id: params.id, ownerId: session.userId });
```

Random IDs make guessing harder, but they leak through links, logs and screenshots. They are not authorisation. To test, use two accounts of your own and request one account's objects with the other's session. Scanners rarely find IDOR, because the response is a normal 200 and only a person knows it is wrong.

Return **404** rather than 403 when the object belongs to someone else, so that you do not confirm it exists.

## CSRF

Browsers attach cookies automatically. If changing an email address needs only a cookie, another site can submit a hidden form to your site from the victim's browser and the request arrives authenticated. That is **cross-site request forgery**.

Defences:

- `SameSite` cookies.
- A random **CSRF token** that another site cannot read.
- Checking the `Origin` header on requests that change something.
- Never changing state on `GET`.

XSS defeats CSRF defences, because a script on your own site can read tokens. Fix both.

## SSRF

In **server-side request forgery**, the attacker makes *your server* send a request. Link previews, webhooks and "import from URL" features are typical entry points. The server sits inside your network, so it can reach things the attacker cannot: internal dashboards, databases, and in cloud environments the metadata service at `169.254.169.254`, which can hand out credentials.

Defences, strongest first:

1. Allow only the specific hosts the feature needs.
2. Resolve the name yourself, reject private and link-local addresses, and connect to the address you checked.
3. Do not follow redirects blindly.
4. Block outbound traffic from the server at the network level.
5. Require IMDSv2 on AWS, which needs a token that simple SSRF cannot obtain.

--- check
? Which change properly fixes an IDOR on /api/invoices/1043?
+ Check on the server that the invoice belongs to the user
- Replace the numeric IDs with random UUIDs
- Remove the invoice link from other users' pages
- Encrypt the invoice before sending it
> Only a server-side ownership check decides who may read it. The others make the object harder to find.

? Why does CSRF work at all?
+ The browser sends cookies with requests started by other sites
- The attacker has already stolen the session cookie
- The server encrypts cookies with a weak key
- The victim typed a password into a page run by the attacker
> The attacker never sees the cookie. They only cause the victim's browser to make the request.

=== lesson uploads-and-misconfiguration | File uploads, misconfiguration and the OWASP Top 10 | 18
goals: List the checks a safe upload needs; Recognise common misconfigurations; Use the OWASP Top 10 correctly

## File uploads

An upload feature lets strangers put files on your server. The worst case is a **web shell**: a script stored in a directory where the server executes scripts.

A safe upload:

1. Allows a short list of types, and checks the **content**, not just the extension or the `Content-Type` header, since the client controls both.
2. Limits size and count.
3. Generates its own file name. A user-supplied `../../app/config.js` is **path traversal**.
4. Stores files outside the web root, or in object storage, where nothing executes.
5. Serves them from a separate domain with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.

The safest upload feature is the one you decided not to build. CyberLab has none, partly for this reason.

## Misconfiguration

- Default credentials on an admin panel.
- Debug mode in production, which prints stack traces and environment variables.
- Directory listings, or `.git` and `.env` reachable from the web.
- Permissive CORS: reflecting any origin while allowing credentials.
- Missing security headers.
- Cloud storage open to everyone.

Each is a setting, so each can be tested automatically. Put those tests in your pipeline.

## OWASP Top 10 (2025 edition)

| | Category | Seen in this module |
|---|---|---|
| A01 | Broken access control | IDOR, and SSRF since this edition |
| A02 | Security misconfiguration | Debug mode in production |
| A03 | Software supply chain failures | Old or tampered libraries |
| A04 | Cryptographic failures | Plain HTTP, weak hashing |
| A05 | Injection | SQL injection, XSS |
| A06 | Insecure design | Trusting a client-side price |
| A07 | Authentication failures | Credential stuffing |
| A08 | Software or data integrity failures | Unsigned updates |
| A09 | Security logging and alerting failures | No alert on 10,000 failed logins |
| A10 | Mishandling of exceptional conditions | An error that lets the request through |

Older reports use the 2021 numbering, where injection was A03 and SSRF had its own category, A10. Always name the edition when you quote a number.

The Top 10 is an awareness document, not a checklist. For testing, use the Web Security Testing Guide; for requirements, use ASVS.

> **Further reading:** [OWASP Top 10:2025](https://owasp.org/Top10/2025/), [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/), [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/)

--- check
? An upload form accepts files whose Content-Type is image/png. Why is that not enough?
+ The client chooses that header and can lie
- PNG files can never contain a script
- The header is removed by most proxies
- The header only describes the file's size
> Inspect the content, generate a new name and store the file where nothing can execute it.

? Which statement about the OWASP Top 10 is right?
+ It raises awareness of common risk categories
- It is a complete test plan for a web application
- It certifies applications that avoid all ten
- It lists the ten newest vulnerabilities
> OWASP itself points to ASVS and the Testing Guide for verification work.

=== final
? Which part of a request can the server trust without checking?
+ None of it
- The cookies
- The hidden form fields
- The User-Agent header
> The client writes the whole request. Even a session cookie must be looked up and validated.

? A search page prints your search term inside the HTML without encoding. Which flaw is most likely?
+ Reflected XSS
- Stored XSS
- SSRF
- Session fixation
> The payload comes from the request and is returned in the same response.

? Input ' OR 1=1 -- signs an attacker in. What is the right fix?
+ Parameterised queries
- Removing single quotes from input
- Hiding database errors
- A longer password policy
> Parameters separate data from code. Filtering characters is fragile, and hiding errors only makes the flaw harder to see.

? What is the best way to look for IDOR?
+ Request one test account's objects using another's session
- Run a port scan against the server
- Check that every page and form on the site uses HTTPS
- Submit very long strings to each form
> IDOR is a logic flaw. You need two identities you control to see whether the boundary holds.

? Which feature is the most likely entry point for SSRF?
+ A page preview that fetches a URL you supply
- A form that changes your display name
- A table that can be sorted by column
- A logout button that uses GET
> SSRF needs the server to make a request that you influence.

? What does SameSite=Lax mainly defend against?
+ CSRF
- XSS
- SQL injection
- Brute-force login
> It stops cookies from accompanying most cross-site requests that change state.

? A site shows "No account with that email" at login. What is the risk?
+ Attackers can discover which addresses have accounts
- Users will forget which address they used
- The error reveals the database password
- The session cookie is sent without encryption
> Use the same message and similar timing for both cases.

? An error page shows a stack trace and environment variables. Which OWASP 2025 category fits best?
+ A02 Security misconfiguration
- A01 Broken access control
- A05 Injection
- A07 Authentication failures
> Debug output in production is a configuration mistake, and it often exposes secrets.
