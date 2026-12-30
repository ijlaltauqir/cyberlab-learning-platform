# Security policy

## Reporting a vulnerability

Please do not open a public issue. Use **Report a vulnerability** on the [Security tab](https://github.com/ijlaltauqir/cyberlab-learning-platform/security) of this repository. Include the steps to reproduce the problem and what an attacker would gain.

This is a personal project without a guaranteed response time. Only the latest version on `main` receives fixes.

## Scope

In scope: this application's code, for example authentication, access to other learners' data, the admin panel, script injection, or any way to make the lab simulator run something real.

Out of scope: the *simulated* weaknesses inside the labs (the invoicing app, its login, the comment page and the link preview are vulnerable on purpose and exist only as functions), denial of service by volume, and reports without a working example.

Please test on your own local copy, not on accounts or data of other people.

The current state, including known remaining risks, is in the [security test report](docs/SECURITY_REPORT.md).
