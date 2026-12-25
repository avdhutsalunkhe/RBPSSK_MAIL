# Deploying RMAIL on AWS EC2 + S3 with GoDaddy DNS

## 1. Cost & "Free Unlimited Email" Reality Check
- **Unlimited email addresses & aliases**: **\$0/user**. Unlike Google Workspace (\$6–\$18/user/month), Stalwart + RMAIL lets you create unlimited addresses and `*@yourdomain.com` catch-all aliases for free.
- **AWS costs**: AWS Free Tier covers basic usage for the first 12 months (`t3.micro` / 5 GB S3). Beyond Free Tier, a small `t3.small` EC2 + S3 storage typically costs a few dollars per month plus \$0.023/GB/month for S3 storage.

---

## 2. Provision AWS Infrastructure (Terraform)

```bash
cd infra
terraform init
terraform apply -var="domain_name=yourdomain.com" -var="key_pair_name=your-aws-keypair"
```

Note the outputs:
- `elastic_ip` (e.g., `54.123.45.67`)
- `s3_bucket` (e.g., `rmail-storage-yourdomain-com-1a2b3c4d`)

---

## 3. Configure GoDaddy DNS

Log in to **GoDaddy → My Products → DNS → Manage Zones** for `yourdomain.com` and add:

| Type | Name | Value | TTL | Priority |
| :--- | :--- | :--- | :--- | :--- |
| **A** | `mail` | `<ELASTIC_IP>` | 600 | — |
| **A** | `webmail` | `<ELASTIC_IP>` | 600 | — |
| **MX** | `@` | `mail.yourdomain.com` | 600 | `10` |
| **TXT** | `@` | `v=spf1 mx a:mail.yourdomain.com -all` | 600 | — |
| **TXT** | `_dmarc` | `v=DMARC1; p=quarantine; rua=mailto:postmaster@yourdomain.com` | 600 | — |
| **TXT** | `default._domainkey` | *(Copy DKIM public key from Stalwart Admin UI)* | 600 | — |

---

## 4. Request AWS Port 25 Unblock + Reverse DNS (PTR)

AWS EC2 blocks outbound port `25` by default to prevent spam. Without this, Gmail/Outlook will reject or spam-folder your outbound mail.
1. Open **AWS Support / EC2 Elastic IP** → **Request to remove email sending limitations** (form in AWS Console).
2. Enter your **Elastic IP** and set **Reverse DNS (PTR)** to `mail.yourdomain.com`.

---

## 5. Deploy RMAIL on the EC2 Instance

SSH into your EC2 instance, copy `server/` and `web/` to `/opt/rmail`, configure `server/.env`:

```bash
cd /opt/rmail/server
cp .env.example .env
# Edit .env with your domain, S3 bucket, and strong admin password
docker compose up -d --build
```

Open `https://webmail.yourdomain.com` for your RMAIL Gmail-style inbox, and `https://mail.yourdomain.com` for the Stalwart Admin UI (to copy your DKIM key into GoDaddy DNS).

---

## 6. Using `morluto/rea` (Cloned in `./rea`)

If you want to use `rea` as an MCP tool to inspect local binaries, Electron apps, or local JS bundles:
```bash
npx rea-agents setup
```
Note: `rea` is a local analysis tool—it cannot extract Google's proprietary server-side Gmail backend.
