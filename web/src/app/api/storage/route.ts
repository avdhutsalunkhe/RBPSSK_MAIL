import { NextResponse } from "next/server";
import { getStorageStats } from "@/lib/mail-store";

export async function GET() {
  try {
    const stats = await getStorageStats();
    return NextResponse.json(stats);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load storage" },
      { status: 500 }
    );
  }
}
