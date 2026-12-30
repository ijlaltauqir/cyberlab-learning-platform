---
slug: cloud-and-devsecops
title: Cloud security and DevSecOps
course: cloud-and-engineering
level: advanced
minutes: 180
requires: security-fundamentals, linux-for-security
summary: Secure identities, storage, containers and pipelines in environments that are defined by code.
objectives:
- Decide which security tasks belong to you and which to the provider
- Read an IAM policy and reduce it to least privilege
- Harden a container image and its runtime settings
- Protect a pipeline, its secrets and its dependencies
---
In the cloud, a data centre is an API call. That makes mistakes faster and also makes fixes repeatable. Most cloud breaches start with a stolen credential or a setting, not an exotic exploit, and both are within your control.

=== lesson cloud-and-iam | Cloud fundamentals and identity | 18
goals: Apply the shared responsibility model; Read an IAM policy; Prefer short-lived credentials

## Who secures what

| | IaaS (virtual machines) | PaaS (managed database) | SaaS (mail) |
|---|---|---|---|
| Data and access | You | You | You |
| Application | You | You | Provider |
| Operating system | You | Provider | Provider |
| Hardware, buildings | Provider | Provider | Provider |

The first row never moves. Whatever you buy, **your data and who can reach it are your job**.

## Identity is the perimeter

A cloud console is on the internet. There is no building to walk into, so identity and access management (IAM) is the wall.

```json
{
  "Effect": "Allow",
  "Action": "s3:*",
  "Resource": "*"
}
```

This says "do anything to any bucket". A reporting job that reads one folder needs only:

```json
{
  "Effect": "Allow",
  "Action": ["s3:GetObject"],
  "Resource": "arn:aws:s3:::acme-reports/monthly/*"
}
```

In AWS, everything is denied by default, an explicit allow grants access, and an **explicit deny always wins**.

Some permissions are more powerful than they look. Being able to attach policies or pass roles can be enough to become an administrator.

## Habits

- Lock the root account away with MFA and no access keys.
- People sign in through single sign-on with MFA.
- Workloads use **roles** with temporary credentials, not long-lived keys.
- Review what is unused and remove it.
- Put production in its own account, so that a mistake elsewhere cannot reach it.

--- check
? You run a managed database service. Who patches the operating system under it?
+ The provider
- You
- The database's users
- Nobody, because it is not needed
> With PaaS the provider maintains the platform. You still own the data, the access rules and the configuration.

? One policy allows an action and another explicitly denies it. What happens in AWS?
+ The action is denied
- The action is allowed
- The newest policy wins
- The user is asked to choose
> An explicit deny overrides any allow.

=== lesson storage-network-logging | Storage, networks and logging | 16
goals: Prevent public storage by mistake; Design basic network controls; Turn on the logs you will need

## Storage

Public buckets have exposed voter rolls, medical records and passports. The causes repeat: a policy with `"Principal": "*"`, a test that became permanent, or a link that never expires.

- Turn on **Block Public Access** for the whole account and make exceptions deliberately.
- Encrypt at rest. It protects against a stolen disk, not against someone with valid permissions.
- Share single files with short-lived signed URLs.
- Turn on versioning, and object lock for backups, so that ransomware cannot destroy every copy.

## Networks

- Databases belong in **private subnets** with no route from the internet.
- **Security groups** are stateful firewalls around each resource. `0.0.0.0/0` on port 22 or 3389 is found by scanners within minutes.
- Refer to other groups instead of addresses: "the database accepts port 5432 from the app group".
- Control outbound traffic too, and use private endpoints for provider services.
- Require **IMDSv2**, so that an SSRF flaw cannot simply read credentials from the metadata service.

## Logging

| Question | AWS source |
|---|---|
| Who changed what through the API? | CloudTrail |
| What talked to what? | VPC Flow Logs |
| Who read this object? | CloudTrail data events, S3 access logs |
| What looks suspicious? | GuardDuty |

Send logs to a **separate account** that administrators of production cannot change. Data events are often off by default because they cost money. Decide *before* the incident whether you can afford not to know who read the customer files.

Alert on a few high-value events: root logins, logging being disabled, new access keys, public storage, and activity in regions you do not use.

--- check
? A bucket is encrypted at rest and its policy allows Principal "*" to read. Who can read the files?
+ Anyone on the internet
- Only people who have the encryption key
- Only users in the same account
- Nobody, because encryption blocks it
> The service decrypts the data for every request the policy allows. Encryption at rest does not replace access control.

? Why keep audit logs in a separate account?
+ An intruder in production cannot erase them
- Logs are cheaper in a second account
- Logs in production are not encrypted
- It makes applications run faster
> Attackers often disable or delete logs first. A separate account breaks that step.

=== lesson containers | Containers and Docker security | 18
goals: Explain what isolates a container; Improve a Dockerfile; Choose safe runtime settings

A container is **not a small virtual machine**. It is an ordinary process that the kernel isolates with *namespaces* (what it can see) and *cgroups* (what it can use). All containers on a host share that host's kernel, so a kernel flaw affects them all.

## From weak to strong

```dockerfile
# Weak
FROM node:latest
COPY . .
ENV DB_PASSWORD=hunter2
RUN npm install
CMD ["node", "server.js"]
```

What is wrong? `latest` changes without notice. `COPY . .` may bring in `.env` and `.git`. The password is stored in an image layer for ever. The process runs as root.

```dockerfile
# Better
FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
CMD ["node", "dist/server.js"]
```

A **multi-stage build** leaves compilers and source code behind. `npm ci` installs exactly what the lock file says. `USER node` drops root. The password is supplied at run time.

Deleting a secret in a later layer does not remove it from the earlier one. Anyone with the image can extract it.

## At run time

| Setting | Effect |
|---|---|
| `--read-only` | File system cannot be changed |
| `--cap-drop=ALL` | Removes kernel privileges it does not need |
| `--security-opt=no-new-privileges` | SUID programs cannot raise privileges |
| `--memory`, `--pids-limit` | Limits the damage of a runaway process |

Two settings effectively give the host away: `--privileged`, and mounting `/var/run/docker.sock`. Whoever controls the Docker socket can start a container that mounts the host's disk.

--- check
? A Dockerfile copies a key file and deletes it in the next instruction. Is the key safe?
+ No, it remains in the earlier image layer
- Yes, deleted files are not included
- Yes, if the image is private
- No, but only while the container runs
> Layers are additive. Use build secrets or supply the value at run time, and rotate this key.

? Which setting is most dangerous in a container?
+ Mounting the Docker socket
- Setting a memory limit
- Running as a non-root user
- Using a read-only file system
> Access to the socket is control over the Docker daemon, which normally runs as root on the host.

=== lesson pipelines-and-supply-chain | CI/CD, secrets, IaC and the supply chain | 18
goals: Find the weak points of a pipeline; Manage secrets properly; Reduce dependency risk

## The pipeline is production

A CI/CD system can read your source code, holds deployment credentials and can change what runs in production. Whoever controls it controls everything after it.

- Require review and passing checks before merging to the main branch.
- Give each job the minimum permissions, for example `permissions: contents: read` in GitHub Actions.
- Pin third-party actions to a **commit hash**. Tags can be moved to malicious code.
- Do not expose secrets to builds of pull requests from strangers.
- Deploy with **OpenID Connect**, which exchanges the job's identity for a short-lived credential, so there is no stored key to steal.

## Secrets

A secret in Git is compromised, even in a private repository and even if it was deleted later. **Rotate first, clean up second.** Store secrets in a manager, scan commits before they are pushed, and give each service its own credentials so that you can revoke one without breaking ten.

## Infrastructure as code

Terraform and similar tools describe infrastructure in files. That makes security reviewable: a public bucket is one line in a pull request, and a scanner such as Checkov or Trivy can reject it before it exists. Two cautions: **state files** often contain secrets in plain text, and manual changes cause **drift** between the code and reality.

## Supply chain

Your application is mostly other people's code. The known attack patterns are **typosquatting** (`reqeusts`), taking over a maintainer's account, and **dependency confusion**, where a public package has the same name as an internal one.

- Commit lock files and install from them exactly.
- Let a tool propose updates and read what changes.
- Keep a **software bill of materials (SBOM)** so that "are we affected?" takes minutes.
- Sign what you build and verify it when you deploy. SLSA describes maturity levels for this.
- Remove dependencies you barely use.

> **Further reading:** [CIS Benchmarks](https://www.cisecurity.org/cis-benchmarks), [SLSA](https://slsa.dev/), [OWASP Top 10 CI/CD Risks](https://owasp.org/www-project-top-10-ci-cd-security-risks/)

--- check
? Why pin a GitHub Action to a full commit hash?
+ A tag can later be moved to different code
- Hashes make the workflow run faster
- Tags do not work in private repositories
- Hashes hide which action is being used
> A commit hash identifies exact content. A compromised maintainer account can repoint a tag that thousands of pipelines use.

? A cloud key was pushed to a private repository ten minutes ago. What is the first step?
+ Revoke the key and issue a new one
- Rewrite the Git history
- Ask colleagues not to pull until tomorrow
- Delete the repository
> Assume it has been copied. Cleaning the history is useful afterwards, but does not make the old key safe.

=== final
? Under shared responsibility, what is always yours?
+ Your data and who can access it
- The physical servers
- The hypervisor
- The provider's network cables
> No service model moves responsibility for your data and access decisions to the provider.

? Which policy is closest to least privilege for a job that reads one folder?
+ GetObject on that folder's path only
- s3:* on that bucket
- GetObject on every bucket
- Administrator access, for one day
> Limit both the action and the resource.

? What is the strongest option for a server that calls a cloud API?
+ A role with temporary credentials
- An access key in an environment file
- The root account's key with MFA
- A shared key rotated every year
> Temporary credentials expire by themselves, and nothing long-lived is stored on the server.

? A security group allows 0.0.0.0/0 on port 5432. What is the problem?
+ The database accepts connections from anywhere
- The database cannot be reached at all
- Only encrypted connections are refused
- The rule applies only to outbound traffic
> Only the application should reach the database, ideally through a rule that refers to its group.

? What do all containers on one host share?
+ The host's kernel
- One file system
- One root password
- One application process
> This is the main difference from virtual machines, and the reason the host must be patched.

? What does an SBOM help you answer quickly?
+ Which products include a vulnerable library
- Which developer wrote a function
- Which user is an administrator
- Which cloud region has the lowest price
> It is an ingredients list. When the next Log4Shell arrives, you search instead of guessing.

? Why are Terraform state files sensitive?
+ They can contain secrets in plain text
- They are executable programs
- They cannot be backed up
- They disable cloud logging when opened
> Store state in an encrypted, access-controlled backend, not in Git.

? What removes stored cloud keys from a CI pipeline entirely?
+ OpenID Connect with short-lived credentials
- Base64-encoding the keys
- Moving the keys to the README
- Splitting the key across two variables
> The provider verifies the job's identity token and issues a temporary credential.
