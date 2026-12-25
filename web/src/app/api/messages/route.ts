import { NextRequest, NextResponse } from "next/server";
import { listMessages, sendEmail } from "@/lib/mail-store";
import type { CategoryType, FolderType } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const folder = (sp.get("folder") || "inbox") as FolderType;
    const category = (sp.get("category") || "all") as CategoryType | "all";
    const label = sp.get("label") || undefined;
    const q = sp.get("q") || undefined;

    const messages = await listMessages({ folder, category, label, q });
    return NextResponse.json({ messages });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load messages" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      from?: string;
      to?: string | string[];
      subject?: string;
      bodyText?: string;
    };

    const toList = Array.isArray(body.to)
      ? body.to
      : (body.to || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

    if (toList.length === 0) {
      return NextResponse.json(
        { error: "At least one recipient is required" },
        { status: 400 }
      );
    }

    const message = await sendEmail({
      from: body.from,
      to: toList,
      subject: body.subject || "(No subject)",
      bodyText: body.bodyText || "",
    });

    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send message" },
      { status: 500 }
    );
  }
}
