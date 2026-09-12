import { NextRequest, NextResponse } from "next/server";
import { DiagnoseInputSchema } from "@/lib/types";
import { diagnose } from "@/lib/diagnose";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const parsed = DiagnoseInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid diagnose request.", details: parsed.error.issues },
      { status: 400 }
    );
  }

  try {
    const report = diagnose(parsed.data);
    return NextResponse.json(report);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error running the diagnosis engine.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
