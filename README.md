# RMAIL — Self-Hosted Gmail-Style Email on AWS + GoDaddy DNS

RMAIL is a self-hosted, Gmail-inspired webmail client and mail server stack designed to give you **unlimited email addresses, aliases, and catch-all mailboxes** on your own GoDaddy domain, backed by **AWS S3** for email/attachment storage and **Stalwart Mail Server** on **AWS EC2**.

> **Note on `rea/` (`morluto/rea`)**: Cloned into `./rea` for local reverse-engineering / MCP analysis of local binaries or web bundles. Because Gmail's backend is proprietary and server-side, RMAIL implements a clean, open-source Gmail-style architecture you own end-to-end.

## Architecture

```
GoDaddy DNS (MX, SPF, DKIM, DMARC, A)
        │
        ▼
AWS EC2 (Elastic IP + Security Group)
  ├── Caddy (Auto HTTPS / Let's Encrypt)
  ├── Stalwart Mail Server (SMTP :25/:465/:587, IMAP :993, JMAP :443)
  │      └── Blob Storage ──▶ AWS S3 Bucket (unlimited, encrypted)
  └── RMAIL Web App (Next.js Gmail-style UI)
         ├── Reads/Sends via IMAP / SMTP / JMAP
         └── Creates unlimited emails & aliases via Stalwart Admin API
```

## Directory Structure

- `web/` — Next.js (TypeScript + Tailwind) Gmail-style webmail UI + Unlimited Alias Manager + S3 attachment support (includes local Demo Mode so you can run it immediately).
- `server/` — Docker Compose, Caddyfile, and Stalwart `config.toml` configured for AWS S3 blob storage.
- `infra/` — Terraform configuration for AWS EC2, Elastic IP, Security Group, IAM Role, and S3 Bucket.
- `docs/GODADDY_DNS_AND_AWS_DEPLOY.md` — Exact GoDaddy DNS records, AWS Port 25 + PTR setup, and deployment steps.
- `rea/` — `morluto/rea` repository.

## Quick Local Preview (Web UI)

```bash
cd web
npm install
npm run dev
```

Open `http://localhost:3000`.
