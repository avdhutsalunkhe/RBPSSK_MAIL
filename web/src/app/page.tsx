"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Archive,
  AtSign,
  Check,
  Cloud,
  Copy,
  Database,
  FileText,
  Inbox,
  Mail,
  MailOpen,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  Server,
  ShieldAlert,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import type {
  AliasEntry,
  CategoryType,
  EmailMessage,
  FolderType,
  StorageStats,
} from "@/lib/types";

type ActiveTab = "mail" | "aliases" | "infra";

const FOLDERS: Array<{
  id: FolderType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "starred", label: "Starred", icon: Star },
  { id: "sent", label: "Sent", icon: Send },
  { id: "drafts", label: "Drafts", icon: FileText },
  { id: "all", label: "All Mail", icon: Mail },
  { id: "spam", label: "Spam", icon: ShieldAlert },
  { id: "trash", label: "Trash", icon: Trash2 },
];

const LABELS = ["Work", "AWS", "Personal", "Receipts"];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export default function RmailPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("mail");
  const [folder, setFolder] = useState<FolderType>("inbox");
  const [category, setCategory] = useState<CategoryType>("primary");
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const [messages, setMessages] = useState<EmailMessage[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<EmailMessage | null>(
    null
  );
  const [loading, setLoading] = useState(false);

  const [aliases, setAliases] = useState<AliasEntry[]>([]);
  const [catchAllEnabled, setCatchAllEnabled] = useState(true);
  const [newAliasLocal, setNewAliasLocal] = useState("");
  const [newAliasNote, setNewAliasNote] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [storage, setStorage] = useState<StorageStats | null>(null);

  // Compose modal state
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeFrom, setComposeFrom] = useState("");
  const [composeTo, setComposeTo] = useState("");
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [sending, setSending] = useState(false);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ folder });
      if (folder === "inbox" && !activeLabel) qs.set("category", category);
      if (activeLabel) qs.set("label", activeLabel);
      if (searchQuery.trim()) qs.set("q", searchQuery.trim());
      const res = await fetch(`/api/messages?${qs.toString()}`);
      const data = (await res.json()) as { messages?: EmailMessage[] };
      setMessages(data.messages || []);
    } finally {
      setLoading(false);
    }
  }, [folder, category, activeLabel, searchQuery]);

  const loadAliases = useCallback(async () => {
    const res = await fetch("/api/aliases");
    const data = (await res.json()) as {
      aliases?: AliasEntry[];
      catchAllEnabled?: boolean;
    };
    const list = data.aliases || [];
    setAliases(list);
    setCatchAllEnabled(Boolean(data.catchAllEnabled));
    if (!composeFrom && list.length > 0) {
      setComposeFrom(list[0].address);
    }
  }, [composeFrom]);

  const loadStorage = useCallback(async () => {
    const res = await fetch("/api/storage");
    const data = (await res.json()) as StorageStats;
    setStorage(data);
  }, []);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    void loadAliases();
    void loadStorage();
  }, [loadAliases, loadStorage]);

  async function handleToggleStar(
    e: React.MouseEvent,
    msg: EmailMessage
  ): Promise<void> {
    e.stopPropagation();
    await fetch(`/api/messages/${msg.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ starred: !msg.starred }),
    });
    void loadMessages();
  }

  async function handleOpenMessage(msg: EmailMessage): Promise<void> {
    setSelectedMessage(msg);
    if (!msg.read) {
      await fetch(`/api/messages/${msg.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ read: true }),
      });
      void loadMessages();
    }
  }

  async function handleMoveFolder(
    id: string,
    targetFolder: EmailMessage["folder"]
  ): Promise<void> {
    await fetch(`/api/messages/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folder: targetFolder }),
    });
    setSelectedMessage(null);
    void loadMessages();
  }

  async function handleSendEmail(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!composeTo.trim()) return;
    setSending(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: composeFrom,
          to: composeTo,
          subject: composeSubject,
          bodyText: composeBody,
        }),
      });
      if (res.ok) {
        setComposeOpen(false);
        setComposeTo("");
        setComposeSubject("");
        setComposeBody("");
        void loadMessages();
        void loadStorage();
      }
    } finally {
      setSending(false);
    }
  }

  async function handleCreateAlias(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!newAliasLocal.trim()) return;
    await fetch("/api/aliases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        localPart: newAliasLocal.trim(),
        note: newAliasNote.trim() || "Custom alias",
      }),
    });
    setNewAliasLocal("");
    setNewAliasNote("");
    void loadAliases();
  }

  async function handleGenerateRandomAlias(): Promise<void> {
    const rand = Math.random().toString(36).slice(2, 7);
    await fetch("/api/aliases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        localPart: `rm-${rand}`,
        note: "1-click disposable alias",
      }),
    });
    void loadAliases();
  }

  async function handleAliasAction(
    id: string,
    action: "toggle" | "delete" | "catchAll",
    value?: boolean
  ): Promise<void> {
    await fetch("/api/aliases", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action, value }),
    });
    void loadAliases();
  }

  function handleCopy(id: string, text: string): void {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  const domain = storage?.domain || "yourdomain.com";

  return (
    <div className="flex h-screen flex-col bg-[#f6f8fc] text-[#1f1f1f]">
      {/* Top Bar */}
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 px-4">
        <div className="flex items-center gap-3 w-56">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold shadow-sm">
            R
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl font-semibold tracking-tight">
                RMAIL
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                  storage?.mode === "live"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {storage?.mode === "live" ? "Live AWS" : "Demo"}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate">{domain}</p>
          </div>
        </div>

        {/* Search Bar */}
        <div className="flex flex-1 max-w-2xl items-center gap-2 rounded-full bg-[#eaf1fb] px-4 py-2 focus-within:bg-white focus-within:shadow-md transition">
          <Search className="h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search mail, aliases, or S3 archive..."
            className="w-full bg-transparent text-sm outline-none placeholder:text-slate-500"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab("aliases")}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
              activeTab === "aliases"
                ? "bg-blue-600 text-white"
                : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            <AtSign className="h-3.5 w-3.5" />
            Unlimited Aliases ({aliases.length})
          </button>
          <button
            onClick={() => setActiveTab("infra")}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
              activeTab === "infra"
                ? "bg-blue-600 text-white"
                : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            <Cloud className="h-3.5 w-3.5" />
            AWS & GoDaddy
          </button>
        </div>
      </header>

      {/* Main Body */}
      <div className="flex flex-1 overflow-hidden px-3 pb-3 gap-3">
        {/* Left Sidebar */}
        <aside className="flex w-60 shrink-0 flex-col justify-between py-1">
          <div className="space-y-4 overflow-y-auto pr-1">
            <button
              onClick={() => setComposeOpen(true)}
              className="flex items-center gap-3 rounded-2xl bg-[#c2e7ff] px-5 py-3.5 text-sm font-medium text-[#001d35] shadow-sm hover:shadow-md transition cursor-pointer"
            >
              <Pencil className="h-4 w-4" />
              Compose
            </button>

            <nav className="space-y-0.5">
              {FOLDERS.map((f) => {
                const Icon = f.icon;
                const active =
                  activeTab === "mail" && folder === f.id && !activeLabel;
                return (
                  <button
                    key={f.id}
                    onClick={() => {
                      setActiveTab("mail");
                      setFolder(f.id);
                      setActiveLabel(null);
                      setSelectedMessage(null);
                    }}
                    className={`flex w-full items-center gap-3 rounded-full px-4 py-2 text-sm transition cursor-pointer ${
                      active
                        ? "bg-[#d3e3fd] font-semibold text-[#041e49]"
                        : "text-slate-700 hover:bg-slate-200/60"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{f.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="pt-2">
              <div className="px-4 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Labels
              </div>
              <div className="space-y-0.5">
                {LABELS.map((lbl) => {
                  const active = activeTab === "mail" && activeLabel === lbl;
                  return (
                    <button
                      key={lbl}
                      onClick={() => {
                        setActiveTab("mail");
                        setFolder("all");
                        setActiveLabel(lbl);
                        setSelectedMessage(null);
                      }}
                      className={`flex w-full items-center gap-3 rounded-full px-4 py-1.5 text-sm transition cursor-pointer ${
                        active
                          ? "bg-[#d3e3fd] font-semibold text-[#041e49]"
                          : "text-slate-700 hover:bg-slate-200/60"
                      }`}
                    >
                      <Tag className="h-3.5 w-3.5 text-slate-500" />
                      <span>{lbl}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* S3 Storage Footer */}
          <div className="rounded-2xl bg-white p-3 border border-slate-200/80 text-xs">
            <div className="flex items-center justify-between font-medium text-slate-700">
              <span className="flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-blue-600" />
                AWS S3 Storage
              </span>
              <span className="text-emerald-600 font-semibold">Unlimited</span>
            </div>
            <div className="mt-1.5 text-[11px] text-slate-500">
              {storage
                ? `${formatBytes(storage.totalBytes)} used • ${storage.objectCount} objects`
                : "Connecting to S3..."}
            </div>
            <div className="mt-1 truncate text-[10px] text-slate-400">
              s3://{storage?.bucket || "rmail-storage"}
            </div>
          </div>
        </aside>

        {/* Main Content Card */}
        <main className="flex flex-1 flex-col overflow-hidden rounded-2xl bg-white shadow-sm border border-slate-200/70">
          {activeTab === "mail" && (
            <>
              {/* Mail Toolbar */}
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void loadMessages()}
                    className="rounded-full p-2 text-slate-600 hover:bg-slate-100"
                    title="Refresh"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                    />
                  </button>
                  {selectedMessage && (
                    <>
                      <button
                        onClick={() => setSelectedMessage(null)}
                        className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                      >
                        ← Back
                      </button>
                      <button
                        onClick={() =>
                          void handleMoveFolder(selectedMessage.id, "trash")
                        }
                        className="rounded-full p-2 text-slate-600 hover:bg-slate-100"
                        title="Move to Trash"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() =>
                          void handleMoveFolder(selectedMessage.id, "sent")
                        }
                        className="rounded-full p-2 text-slate-600 hover:bg-slate-100"
                        title="Archive"
                      >
                        <Archive className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
                <span className="text-xs text-slate-500">
                  {messages.length} {messages.length === 1 ? "message" : "messages"}
                </span>
              </div>

              {/* Category Tabs for Inbox */}
              {!selectedMessage && folder === "inbox" && !activeLabel && (
                <div className="flex border-b border-slate-100 px-2">
                  {(["primary", "social", "promotions"] as CategoryType[]).map(
                    (cat) => (
                      <button
                        key={cat}
                        onClick={() => setCategory(cat)}
                        className={`px-6 py-3 text-sm font-medium capitalize border-b-2 transition cursor-pointer ${
                          category === cat
                            ? "border-blue-600 text-blue-600"
                            : "border-transparent text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {cat}
                      </button>
                    )
                  )}
                </div>
              )}

              {/* Message Reader or Message List */}
              {selectedMessage ? (
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h1 className="text-xl font-semibold text-slate-900">
                        {selectedMessage.subject}
                      </h1>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-800">
                          {selectedMessage.fromName}
                        </span>
                        <span>&lt;{selectedMessage.from}&gt;</span>
                        <span>→ to {selectedMessage.to.join(", ")}</span>
                        {selectedMessage.s3Key && (
                          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                            Stored in S3
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-xs text-slate-500">
                      {new Date(selectedMessage.date).toLocaleString()}
                    </span>
                  </div>

                  <div className="whitespace-pre-wrap rounded-xl bg-slate-50 p-5 text-sm leading-relaxed text-slate-800 border border-slate-100">
                    {selectedMessage.bodyText}
                  </div>

                  {selectedMessage.attachments.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold uppercase text-slate-500">
                        Attachments ({selectedMessage.attachments.length})
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {selectedMessage.attachments.map((att, i) => (
                          <div
                            key={i}
                            className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                          >
                            <Paperclip className="h-3.5 w-3.5 text-slate-500" />
                            <span className="font-medium">{att.filename}</span>
                            <span className="text-slate-400">
                              ({formatBytes(att.size)})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => {
                        setComposeTo(selectedMessage.from);
                        setComposeSubject(`Re: ${selectedMessage.subject}`);
                        setComposeOpen(true);
                      }}
                      className="flex items-center gap-2 rounded-full border border-slate-300 px-4 py-2 text-xs font-medium hover:bg-slate-50"
                    >
                      <Reply className="h-3.5 w-3.5" />
                      Reply
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                  {messages.length === 0 ? (
                    <div className="flex h-64 flex-col items-center justify-center text-slate-400">
                      <MailOpen className="h-10 w-10 mb-2" />
                      <p className="text-sm">No messages in this view</p>
                    </div>
                  ) : (
                    messages.map((msg) => (
                      <div
                        key={msg.id}
                        onClick={() => void handleOpenMessage(msg)}
                        className={`flex items-center gap-3 px-4 py-2.5 text-sm cursor-pointer transition hover:shadow-sm ${
                          msg.read
                            ? "bg-white text-slate-600"
                            : "bg-[#f2f6fc] font-semibold text-slate-900"
                        }`}
                      >
                        <button
                          onClick={(e) => void handleToggleStar(e, msg)}
                          className="text-slate-400 hover:text-amber-500"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              msg.starred
                                ? "fill-amber-400 text-amber-400"
                                : ""
                            }`}
                          />
                        </button>
                        <div className="w-44 shrink-0 truncate">
                          {msg.fromName}
                        </div>
                        <div className="flex flex-1 items-center gap-2 truncate">
                          <span className="truncate">{msg.subject}</span>
                          {msg.labels.map((lbl) => (
                            <span
                              key={lbl}
                              className="shrink-0 rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-700"
                            >
                              {lbl}
                            </span>
                          ))}
                          <span className="truncate font-normal text-slate-500">
                            — {msg.snippet}
                          </span>
                        </div>
                        {msg.attachments.length > 0 && (
                          <Paperclip className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        )}
                        <div className="w-16 shrink-0 text-right text-xs font-normal text-slate-500">
                          {formatShortDate(msg.date)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}

          {/* Unlimited Aliases Tab */}
          {activeTab === "aliases" && (
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold">
                    Unlimited Email Addresses & Aliases
                  </h2>
                  <p className="text-xs text-slate-500">
                    Create unlimited addresses under @{domain} for free, or
                    enable catch-all routing.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      void handleAliasAction("", "catchAll", !catchAllEnabled)
                    }
                    className={`rounded-full px-3 py-1.5 text-xs font-medium border transition ${
                      catchAllEnabled
                        ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                        : "bg-slate-50 border-slate-200 text-slate-600"
                    }`}
                  >
                    Catch-All (*@{domain}): {catchAllEnabled ? "ON" : "OFF"}
                  </button>
                  <button
                    onClick={() => void handleGenerateRandomAlias()}
                    className="flex items-center gap-1.5 rounded-full bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    1-Click Random Alias
                  </button>
                </div>
              </div>

              <form
                onSubmit={(e) => void handleCreateAlias(e)}
                className="flex flex-wrap gap-2 rounded-xl bg-slate-50 p-4 border border-slate-200"
              >
                <div className="flex items-center rounded-lg bg-white border border-slate-300 px-3 py-1.5 text-sm">
                  <input
                    type="text"
                    value={newAliasLocal}
                    onChange={(e) => setNewAliasLocal(e.target.value)}
                    placeholder="custom-name"
                    className="w-36 outline-none"
                  />
                  <span className="text-slate-400">@{domain}</span>
                </div>
                <input
                  type="text"
                  value={newAliasNote}
                  onChange={(e) => setNewAliasNote(e.target.value)}
                  placeholder="Note (e.g. Netflix, Bank, Support)"
                  className="flex-1 min-w-44 rounded-lg bg-white border border-slate-300 px-3 py-1.5 text-sm outline-none"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
                >
                  <Plus className="h-4 w-4" />
                  Create Address
                </button>
              </form>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {aliases.map((al) => (
                  <div
                    key={al.id}
                    className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                  >
                    <div>
                      <div className="flex items-center gap-2 font-medium">
                        <span>{al.address}</span>
                        <button
                          onClick={() => handleCopy(al.id, al.address)}
                          className="text-slate-400 hover:text-slate-600"
                          title="Copy email"
                        >
                          {copiedId === al.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                      <div className="text-xs text-slate-500">
                        Routes to {al.target} • {al.note}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => void handleAliasAction(al.id, "toggle")}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          al.active
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {al.active ? "Active" : "Paused"}
                      </button>
                      <button
                        onClick={() => void handleAliasAction(al.id, "delete")}
                        className="rounded-full p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AWS & GoDaddy DNS Tab */}
          {activeTab === "infra" && (
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div>
                <h2 className="text-lg font-semibold">
                  AWS S3 + Stalwart + GoDaddy DNS
                </h2>
                <p className="text-xs text-slate-500">
                  Add these DNS records in your GoDaddy DNS Management panel
                  after running Terraform in <code>infra/</code>.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <Server className="h-4 w-4 text-blue-600" />
                    MAIL SERVER
                  </div>
                  <div className="mt-2 text-sm font-semibold">
                    Stalwart (SMTP/IMAP/JMAP)
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Status:{" "}
                    {storage?.stalwartConnected
                      ? "Connected (Live)"
                      : "Demo Mode (Local)"}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <Database className="h-4 w-4 text-amber-600" />
                    AWS S3 BUCKET
                  </div>
                  <div className="mt-2 text-sm font-semibold truncate">
                    {storage?.bucket}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Region: {storage?.region}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <Cloud className="h-4 w-4 text-emerald-600" />
                    DOMAIN
                  </div>
                  <div className="mt-2 text-sm font-semibold">{domain}</div>
                  <div className="mt-1 text-xs text-slate-500">
                    GoDaddy DNS + Let&apos;s Encrypt TLS
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">Name / Host</th>
                      <th className="px-4 py-2.5">Value</th>
                      <th className="px-4 py-2.5">Priority</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    <tr>
                      <td className="px-4 py-2.5 font-semibold">A</td>
                      <td className="px-4 py-2.5">mail</td>
                      <td className="px-4 py-2.5">&lt;EC2_ELASTIC_IP&gt;</td>
                      <td className="px-4 py-2.5">-</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 font-semibold">A</td>
                      <td className="px-4 py-2.5">webmail</td>
                      <td className="px-4 py-2.5">&lt;EC2_ELASTIC_IP&gt;</td>
                      <td className="px-4 py-2.5">-</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 font-semibold">MX</td>
                      <td className="px-4 py-2.5">@</td>
                      <td className="px-4 py-2.5">mail.{domain}</td>
                      <td className="px-4 py-2.5">10</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 font-semibold">TXT</td>
                      <td className="px-4 py-2.5">@</td>
                      <td className="px-4 py-2.5">
                        v=spf1 mx a:mail.{domain} -all
                      </td>
                      <td className="px-4 py-2.5">-</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 font-semibold">TXT</td>
                      <td className="px-4 py-2.5">_dmarc</td>
                      <td className="px-4 py-2.5">
                        v=DMARC1; p=quarantine; rua=mailto:postmaster@{domain}
                      </td>
                      <td className="px-4 py-2.5">-</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 font-semibold">TXT</td>
                      <td className="px-4 py-2.5">default._domainkey</td>
                      <td className="px-4 py-2.5">
                        &lt;DKIM key from Stalwart Admin&gt;
                      </td>
                      <td className="px-4 py-2.5">-</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Floating Gmail-Style Compose Modal */}
      {composeOpen && (
        <form
          onSubmit={(e) => void handleSendEmail(e)}
          className="fixed bottom-0 right-8 z-50 w-[480px] rounded-t-2xl bg-white shadow-2xl border border-slate-300 flex flex-col overflow-hidden"
        >
          <div className="flex items-center justify-between bg-[#f2f6fc] px-4 py-2.5 text-sm font-medium">
            <span>New Message</span>
            <button
              type="button"
              onClick={() => setComposeOpen(false)}
              className="text-slate-500 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="divide-y divide-slate-100 px-4 text-sm">
            <div className="flex items-center gap-2 py-2">
              <span className="text-slate-400 w-12">From</span>
              <select
                value={composeFrom}
                onChange={(e) => setComposeFrom(e.target.value)}
                className="flex-1 bg-transparent outline-none"
              >
                {aliases.map((a) => (
                  <option key={a.id} value={a.address}>
                    {a.address}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              required
              value={composeTo}
              onChange={(e) => setComposeTo(e.target.value)}
              placeholder="Recipients (comma-separated)"
              className="w-full py-2 outline-none"
            />
            <input
              type="text"
              value={composeSubject}
              onChange={(e) => setComposeSubject(e.target.value)}
              placeholder="Subject"
              className="w-full py-2 outline-none"
            />
          </div>
          <textarea
            rows={9}
            value={composeBody}
            onChange={(e) => setComposeBody(e.target.value)}
            placeholder="Write your email..."
            className="w-full resize-none px-4 py-3 text-sm outline-none border-t border-slate-100"
          />
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100">
            <button
              type="submit"
              disabled={sending}
              className="flex items-center gap-2 rounded-full bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {sending ? "Sending..." : "Send"}
            </button>
            <span className="text-[11px] text-slate-400">
              Archived to S3 automatically
            </span>
          </div>
        </form>
      )}
    </div>
  );
}
