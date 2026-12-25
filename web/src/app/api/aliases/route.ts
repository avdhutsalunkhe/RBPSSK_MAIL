import { NextRequest, NextResponse } from "next/server";
import { createAlias, listAliases, toggleAlias } from "@/lib/mail-store";

export async function GET() {
  try {
    const data = await listAliases();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load aliases" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      localPart?: string;
      target?: string;
      note?: string;
    };
    if (!body.localPart || !body.localPart.trim()) {
      return NextResponse.json(
        { error: "localPart is required" },
        { status: 400 }
      );
    }
    const alias = await createAlias({
      localPart: body.localPart,
      target: body.target,
      note: body.note,
    });
    return NextResponse.json({ alias }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create alias" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      id?: string;
      action: "toggle" | "delete" | "catchAll";
      value?: boolean;
    };
    await toggleAlias(body.id || "", body.action, body.value);
    const data = await listAliases();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update alias" },
      { status: 500 }
    );
  }
}
