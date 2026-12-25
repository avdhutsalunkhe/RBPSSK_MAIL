import fs from "fs";
import path from "path";
import crypto from "crypto";
import { ImapFlow } from "imapflow";
import nodemailer from "nodemailer";
import { simpleParser } from "mailparser";
import { archiveEmailToS3, getS3BucketStats } from "./s3";
import type {
  AliasEntry,
  CategoryType,
  EmailMessage,
  FolderType,
  StorageStats,
} from "./types";

export const MAIL_DOMAIN = process.env.MAIL_DOMAIN || "yourdomain.com";
export const IS_LIVE = process.env.RMAIL_MODE === "live";

const DATA_DIR = path.join(process.cwd(), "data");
const DEMO_FILE = path.join(DATA_DIR, "rmail-demo.json");

interface DemoDb {
  messages: EmailMessage[];
  aliases: AliasEntry[];
  catchAllEnabled: boolean;
}

function getSeedData(): DemoDb {
  const now = Date.now();
  return {
    catchAllEnabled: true,
    aliases: [
      {
        id: "alias-1",
        address: `me@${MAIL_DOMAIN}`,
        target: `me@${MAIL_DOMAIN}`,
        note: "Primary inbox",
        createdAt: new Date(now - 86400000 * 14).toISOString(),
        active: true,
      },
      {
        id: "alias-2",
        address: `aws-billing@${MAIL_DOMAIN}`,
        target: `me@${MAIL_DOMAIN}`,
        note: "AWS account & S3 alerts",
        createdAt: new Date(now - 86400000 * 7).toISOString(),
        active: true,
      },
      {
        id: "alias-3",
        address: `shopping-49a2@${MAIL_DOMAIN}`,
        target: `me@${MAIL_DOMAIN}`,
        note: "Disposable shopping alias",
        createdAt: new Date(now - 86400000 * 2).toISOString(),
        active: true,
      },
    ],
    messages: [
      {
        id: "msg-1",
        threadId: "thr-1",
        from: "no-reply@amazonaws.com",
        fromName: "Amazon Web Services",
        to: [`aws-billing@${MAIL_DOMAIN}`],
        subject: "Welcome to RMAIL on AWS S3 + Stalwart",
        snippet:
          "Your S3 blob storage bucket is ready for unlimited email archiving and attachments...",
        bodyText: `Hello,\n\nYour RMAIL stack is configured with:\n- Stalwart Mail Server (SMTP/IMAP/JMAP)\n- AWS S3 Blob Storage (unlimited object storage)\n- GoDaddy DNS (MX, SPF, DKIM, DMARC)\n\nYou can create unlimited email addresses and aliases under @${MAIL_DOMAIN} from the Unlimited Aliases tab.\n\nBest,\nRMAIL Cloud`,
        date: new Date(now - 1000 * 60 * 18).toISOString(),
        read: false,
        starred: true,
        folder: "inbox",
        category: "primary",
        labels: ["Work", "AWS"],
        attachments: [
          {
            filename: "godaddy-dns-records.txt",
            contentType: "text/plain",
            size: 1420,
            s3Key: "blobs/demo/godaddy-dns-records.txt",
          },
        ],
        s3Key: "blobs/demo/msg-1.eml",
      },
      {
        id: "msg-2",
        threadId: "thr-2",
        from: "security@godaddy.com",
        fromName: "GoDaddy DNS",
        to: [`me@${MAIL_DOMAIN}`],
        subject: `DNS Propagation Complete for ${MAIL_DOMAIN}`,
        snippet:
          "Your MX, SPF, DKIM, and DMARC records are active and resolving globally.",
        bodyText: `Your domain ${MAIL_DOMAIN} has updated MX, SPF, DKIM, and DMARC records.\n\nMail is routing directly to mail.${MAIL_DOMAIN}.`,
        date: new Date(now - 1000 * 60 * 140).toISOString(),
        read: true,
        starred: false,
        folder: "inbox",
        category: "primary",
        labels: ["Personal"],
        attachments: [],
        s3Key: "blobs/demo/msg-2.eml",
      },
      {
        id: "msg-3",
        threadId: "thr-3",
        from: "notifications@github.com",
        fromName: "GitHub",
        to: [`me@${MAIL_DOMAIN}`],
        subject: "[morluto/rea] Repository cloned into workspace",
        snippet:
          "REA (Reverse Engineer Anything) is available in d:\\RMAIL\\rea for local MCP binary and bundle inspection.",
        bodyText:
          "morluto/rea has been cloned to d:\\RMAIL\\rea. Run `npx rea-agents setup` in a separate folder if you want to connect REA as an MCP server.",
        date: new Date(now - 1000 * 60 * 60 * 6).toISOString(),
        read: false,
        starred: false,
        folder: "inbox",
        category: "social",
        labels: ["Work"],
        attachments: [],
      },
      {
        id: "msg-4",
        threadId: "thr-4",
        from: "deals@store.example.com",
        fromName: "Cloud Store",
        to: [`shopping-49a2@${MAIL_DOMAIN}`],
        subject: "Your order receipt #RM-2048",
        snippet:
          "Received via your disposable alias shopping-49a2. Disable any alias in 1 click if it gets spam.",
        bodyText:
          "This message was delivered to your custom alias shopping-49a2. Because RMAIL supports unlimited aliases and catch-all routing, you never have to give out your real address.",
        date: new Date(now - 1000 * 60 * 60 * 24).toISOString(),
        read: true,
        starred: false,
        folder: "inbox",
        category: "promotions",
        labels: ["Receipts"],
        attachments: [],
      },
      {
        id: "msg-5",
        threadId: "thr-5",
        from: `me@${MAIL_DOMAIN}`,
        fromName: "Me",
        to: ["friend@example.com"],
        subject: "Testing outbound DKIM-signed email from RMAIL",
        snippet: "Sent directly from RMAIL through Stalwart SMTP on AWS EC2.",
        bodyText:
          "Hey! Just testing my new self-hosted RMAIL server on AWS with S3 storage and GoDaddy DNS.",
        date: new Date(now - 1000 * 60 * 60 * 30).toISOString(),
        read: true,
        starred: false,
        folder: "sent",
        category: "primary",
        labels: [],
        attachments: [],
      },
    ],
  };
}

function readDemoDb(): DemoDb {
  try {
    if (!fs.existsSync(DEMO_FILE)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const seed = getSeedData();
      fs.writeFileSync(DEMO_FILE, JSON.stringify(seed, null, 2), "utf8");
      return seed;
    }
    return JSON.parse(fs.readFileSync(DEMO_FILE, "utf8")) as DemoDb;
  } catch {
    return getSeedData();
  }
}

function writeDemoDb(db: DemoDb): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DEMO_FILE, JSON.stringify(db, null, 2), "utf8");
}

function getImapClient(): ImapFlow {
  const port = Number(process.env.IMAP_PORT || 143);
  return new ImapFlow({
    host: process.env.IMAP_HOST || "localhost",
    port,
    secure: port === 993,
    auth: {
      user: process.env.IMAP_USER || `me@${MAIL_DOMAIN}`,
      pass: process.env.IMAP_PASS || "",
    },
    logger: false,
    tls: { rejectUnauthorized: false },
  });
}

function mapFolderToImapMailbox(folder: FolderType): string {
  switch (folder) {
    case "sent":
      return "Sent";
    case "drafts":
      return "Drafts";
    case "spam":
      return "Junk";
    case "trash":
      return "Trash";
    default:
      return "INBOX";
  }
}

export async function listMessages(params: {
  folder?: FolderType;
  category?: CategoryType | "all";
  label?: string;
  q?: string;
}): Promise<EmailMessage[]> {
  const { folder = "inbox", category = "all", label, q } = params;

  if (IS_LIVE) {
    const client = getImapClient();
    await client.connect();
    try {
      const mailbox = mapFolderToImapMailbox(folder);
      const lock = await client.getMailboxLock(mailbox);
      const results: EmailMessage[] = [];
      try {
        const total = client.mailbox ? client.mailbox.exists : 0;
        if (total > 0) {
          const start = Math.max(1, total - 49);
          for await (const msg of client.fetch(`${start}:*`, {
            envelope: true,
            flags: true,
            source: true,
          })) {
            const parsed = msg.source
              ? await simpleParser(msg.source)
              : undefined;
            const fromAddr = msg.envelope?.from?.[0]?.address || "unknown";
            const fromName = msg.envelope?.from?.[0]?.name || fromAddr;
            const bodyText = parsed?.text || "";
            const email: EmailMessage = {
              id: String(msg.uid),
              threadId: msg.envelope?.messageId || String(msg.uid),
              from: fromAddr,
              fromName,
              to: (msg.envelope?.to || []).map((t) => t.address || ""),
              subject: msg.envelope?.subject || "(No subject)",
              snippet: bodyText.slice(0, 140).replace(/\s+/g, " ").trim(),
              bodyText,
              bodyHtml:
                typeof parsed?.html === "string" ? parsed.html : undefined,
              date: (msg.envelope?.date || new Date()).toISOString(),
              read: msg.flags?.has("\\Seen") ?? true,
              starred: msg.flags?.has("\\Flagged") ?? false,
              folder:
                folder === "starred" || folder === "all" ? "inbox" : folder,
              category: "primary",
              labels: [],
              attachments: (parsed?.attachments || []).map((a) => ({
                filename: a.filename || "attachment",
                contentType: a.contentType,
                size: a.size,
              })),
            };
            results.push(email);
          }
        }
      } finally {
        lock.release();
      }
      return results.reverse();
    } finally {
      await client.logout();
    }
  }

  const db = readDemoDb();
  let list = db.messages;

  if (folder === "starred") {
    list = list.filter((m) => m.starred && m.folder !== "trash");
  } else if (folder === "all") {
    list = list.filter((m) => m.folder !== "trash" && m.folder !== "spam");
  } else {
    list = list.filter((m) => m.folder === folder);
  }

  if (folder === "inbox" && category !== "all") {
    list = list.filter((m) => m.category === category);
  }

  if (label) {
    list = list.filter((m) =>
      m.labels.some((l) => l.toLowerCase() === label.toLowerCase())
    );
  }

  if (q && q.trim()) {
    const term = q.trim().toLowerCase();
    list = list.filter(
      (m) =>
        m.subject.toLowerCase().includes(term) ||
        m.from.toLowerCase().includes(term) ||
        m.fromName.toLowerCase().includes(term) ||
        m.bodyText.toLowerCase().includes(term) ||
        m.to.some((t) => t.toLowerCase().includes(term))
    );
  }

  return list.sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
}

export async function sendEmail(input: {
  from?: string;
  to: string[];
  subject: string;
  bodyText: string;
}): Promise<EmailMessage> {
  const from = input.from || `me@${MAIL_DOMAIN}`;
  const id = `msg-${crypto.randomUUID().slice(0, 8)}`;

  if (IS_LIVE) {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "localhost",
      port: Number(process.env.SMTP_PORT || 465),
      secure: Number(process.env.SMTP_PORT || 465) === 465,
      auth: {
        user: process.env.IMAP_USER || from,
        pass: process.env.IMAP_PASS || "",
      },
      tls: { rejectUnauthorized: false },
    });

    await transporter.sendMail({
      from,
      to: input.to.join(", "),
      subject: input.subject,
      text: input.bodyText,
    });
  }

  const rawEml = `From: ${from}\r\nTo: ${input.to.join(", ")}\r\nSubject: ${input.subject}\r\nDate: ${new Date().toUTCString()}\r\n\r\n${input.bodyText}`;
  const s3Key = await archiveEmailToS3(id, rawEml).catch(() => undefined);

  const created: EmailMessage = {
    id,
    threadId: `thr-${id}`,
    from,
    fromName: from.split("@")[0],
    to: input.to,
    subject: input.subject || "(No subject)",
    snippet: input.bodyText.slice(0, 140).replace(/\s+/g, " ").trim(),
    bodyText: input.bodyText,
    date: new Date().toISOString(),
    read: true,
    starred: false,
    folder: "sent",
    category: "primary",
    labels: [],
    attachments: [],
    s3Key,
  };

  if (!IS_LIVE) {
    const db = readDemoDb();
    db.messages.unshift(created);
    writeDemoDb(db);
  }

  return created;
}

export async function updateMessage(
  id: string,
  patch: Partial<Pick<EmailMessage, "read" | "starred" | "folder" | "labels">>
): Promise<EmailMessage | null> {
  if (IS_LIVE) {
    // Minimal live flag update for INBOX
    const client = getImapClient();
    await client.connect();
    try {
      const lock = await client.getMailboxLock("INBOX");
      try {
        if (typeof patch.read === "boolean") {
          if (patch.read) await client.messageFlagsAdd(id, ["\\Seen"], { uid: true });
          else await client.messageFlagsRemove(id, ["\\Seen"], { uid: true });
        }
        if (typeof patch.starred === "boolean") {
          if (patch.starred)
            await client.messageFlagsAdd(id, ["\\Flagged"], { uid: true });
          else
            await client.messageFlagsRemove(id, ["\\Flagged"], { uid: true });
        }
      } finally {
        lock.release();
      }
    } finally {
      await client.logout();
    }
    return null;
  }

  const db = readDemoDb();
  const idx = db.messages.findIndex((m) => m.id === id);
  if (idx === -1) return null;
  db.messages[idx] = { ...db.messages[idx], ...patch };
  writeDemoDb(db);
  return db.messages[idx];
}

export async function deleteMessage(id: string): Promise<boolean> {
  if (IS_LIVE) return false;
  const db = readDemoDb();
  const before = db.messages.length;
  db.messages = db.messages.filter((m) => m.id !== id);
  writeDemoDb(db);
  return db.messages.length < before;
}

export async function listAliases(): Promise<{
  aliases: AliasEntry[];
  catchAllEnabled: boolean;
}> {
  if (IS_LIVE && process.env.STALWART_API_URL) {
    const auth = Buffer.from(
      `${process.env.STALWART_ADMIN_USER}:${process.env.STALWART_ADMIN_PASS}`
    ).toString("base64");
    const res = await fetch(`${process.env.STALWART_API_URL}/api/principal`, {
      headers: { Authorization: `Basic ${auth}` },
    }).catch(() => null);
    if (res && res.ok) {
      const json = (await res.json()) as {
        data?: { items?: Array<{ name: string; type: string; emails?: string[] }> };
      };
      const items = json.data?.items || [];
      const aliases: AliasEntry[] = items.map((item, i) => ({
        id: `stalwart-${i}`,
        address: item.emails?.[0] || `${item.name}@${MAIL_DOMAIN}`,
        target: item.name,
        note: `Stalwart ${item.type}`,
        createdAt: new Date().toISOString(),
        active: true,
      }));
      return { aliases, catchAllEnabled: true };
    }
  }

  const db = readDemoDb();
  const imapUser = process.env.IMAP_USER;
  if (imapUser && !db.aliases.some((a) => a.address === imapUser)) {
    db.aliases.unshift({
      id: "alias-primary",
      address: imapUser,
      target: imapUser,
      note: "Primary Stalwart account",
      createdAt: new Date().toISOString(),
      active: true,
    });
  }
  return { aliases: db.aliases, catchAllEnabled: db.catchAllEnabled };
}

export async function createAlias(input: {
  localPart: string;
  target?: string;
  note?: string;
}): Promise<AliasEntry> {
  const cleanLocal = input.localPart
    .toLowerCase()
    .replace(/[^a-z0-9._+-]/g, "");
  const address = `${cleanLocal}@${MAIL_DOMAIN}`;
  const target = input.target || process.env.IMAP_USER || `me@${MAIL_DOMAIN}`;

  if (IS_LIVE && process.env.STALWART_API_URL) {
    const auth = Buffer.from(
      `${process.env.STALWART_ADMIN_USER}:${process.env.STALWART_ADMIN_PASS}`
    ).toString("base64");
    await fetch(`${process.env.STALWART_API_URL}/api/principal`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "individual",
        name: cleanLocal,
        emails: [address],
        secrets: [crypto.randomBytes(16).toString("hex")],
      }),
    }).catch(() => null);
  }

  const entry: AliasEntry = {
    id: `alias-${crypto.randomUUID().slice(0, 8)}`,
    address,
    target,
    note: input.note || "Custom alias",
    createdAt: new Date().toISOString(),
    active: true,
  };

  const db = readDemoDb();
  db.aliases.unshift(entry);
  writeDemoDb(db);

  return entry;
}

export async function toggleAlias(
  id: string,
  action: "toggle" | "delete" | "catchAll",
  value?: boolean
): Promise<void> {
  const db = readDemoDb();
  if (action === "catchAll") {
    db.catchAllEnabled = Boolean(value);
  } else if (action === "delete") {
    db.aliases = db.aliases.filter((a) => a.id !== id);
  } else if (action === "toggle") {
    db.aliases = db.aliases.map((a) =>
      a.id === id ? { ...a, active: !a.active } : a
    );
  }
  writeDemoDb(db);
}

export async function getStorageStats(): Promise<StorageStats> {
  const s3 = await getS3BucketStats().catch(() => null);
  if (s3) {
    return {
      mode: IS_LIVE ? "live" : "demo",
      bucket: s3.bucket,
      region: s3.region,
      objectCount: s3.objectCount,
      totalBytes: s3.totalBytes,
      domain: MAIL_DOMAIN,
      stalwartConnected: IS_LIVE,
    };
  }

  const db = readDemoDb();
  const totalBytes = db.messages.reduce(
    (sum, m) =>
      sum +
      m.bodyText.length +
      m.attachments.reduce((aSum, att) => aSum + att.size, 0),
    0
  );

  return {
    mode: IS_LIVE ? "live" : "demo",
    bucket: process.env.AWS_S3_BUCKET || `rmail-storage-${MAIL_DOMAIN}`,
    region: process.env.AWS_REGION || "us-east-1",
    objectCount: db.messages.length,
    totalBytes,
    domain: MAIL_DOMAIN,
    stalwartConnected: IS_LIVE,
  };
}
