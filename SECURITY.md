# Security Policy

## Reporting a Vulnerability

We take the security of mdless seriously. If you discover a security vulnerability, please report it responsibly.

### How to Report

**Please do NOT report security vulnerabilities through public GitHub issues.**

Instead, please report them via email or through GitHub's private vulnerability reporting:

1. **GitHub Security Advisories** (preferred): Use [GitHub's security advisory feature](https://github.com/vrennat/mdless/security/advisories/new) to report vulnerabilities privately
2. **Email**: Contact the maintainers directly

### What to Include

Please include the following information in your report:

- Type of vulnerability (e.g., XSS, SQL injection, authentication bypass)
- Location of the affected source code (file, line number)
- Step-by-step instructions to reproduce the issue
- Proof-of-concept or exploit code (if possible)
- Potential impact of the vulnerability

### Response Timeline

- **Acknowledgment**: Within 48 hours
- **Initial Assessment**: Within 7 days
- **Resolution Target**: Within 30 days for critical issues

### What to Expect

1. We will acknowledge receipt of your vulnerability report
2. We will investigate and validate the reported issue
3. We will work on a fix and coordinate disclosure timing with you
4. We will credit you in the security advisory (unless you prefer anonymity)

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | :white_check_mark: |

## Security Measures

mdless implements several security measures:

- **Input Sanitization**: All user-provided markdown is sanitized before rendering
- **Content Security Policy**: Strict CSP headers to prevent XSS attacks
- **Rate Limiting**: API endpoints are rate-limited to prevent abuse
- **No Authentication Data Storage**: Anonymous pastes by default

## Scope

The following are in scope for security reports:

- The mdless web application (mdless.net)
- The mdless API
- This repository's source code

The following are out of scope:

- Third-party services (Cloudflare, etc.)
- Social engineering attacks
- Denial of service attacks

Thank you for helping keep mdless and its users safe!
