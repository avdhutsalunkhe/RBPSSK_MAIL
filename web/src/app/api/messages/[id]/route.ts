import { NextRequest, NextResponse } from "next/server";
import { deleteMessage, updateMessage } from "@/lib/mail-store";
import type { EmailMessage } from "@/lib/types";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const patch = (await req.json()) as Partial<
      Pick<EmailMessage, "read" | "starred" | "folder" | "labels">
    >;
    const updated = await updateMessage(id, patch);
    return NextResponse.json({ message: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update message" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const deleted = await deleteMessage(id);
    return NextResponse.json({ deleted });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete message" },
      { status: 500 }
    );
  }
}
