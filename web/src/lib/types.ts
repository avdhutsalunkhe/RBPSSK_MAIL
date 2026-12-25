export type FolderType =
  | "inbox"
  | "starred"
  | "sent"
  | "drafts"
  | "all"
  | "spam"
  | "trash";

export type CategoryType = "primary" | "social" | "promotions";

export interface EmailAttachment {
  filename: string;
  contentType: string;
  size: number;
  s3Key?: string;
}

export interface EmailMessage {
  id: string;
  threadId: string;
  from: string;
  fromName: string;
  to: string[];
  cc?: string[];
  subject: string;
  snippet: string;
  bodyText: string;
  bodyHtml?: string;
  date: string;
  read: boolean;
  starred: boolean;
  folder: Exclude<FolderType, "starred" | "all">;
  category: CategoryType;
  labels: string[];
  attachments: EmailAttachment[];
  s3Key?: string;
}

export interface AliasEntry {
  id: string;
  address: string;
  target: string;
  note: string;
  createdAt: string;
  active: boolean;
  isCatchAll?: boolean;
}

export interface StorageStats {
  mode: "demo" | "live";
  bucket: string;
  region: string;
  objectCount: number;
  totalBytes: number;
  domain: string;
  stalwartConnected: boolean;
}
