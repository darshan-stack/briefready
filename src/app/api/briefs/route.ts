import { NextResponse } from "next/server";
import { SaveBriefSchema } from "@/lib/analysis-schema";
import { isSameOriginRequest, readJsonLimited } from "@/lib/http";
import { verifyExtraction } from "@/lib/evidence";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { titleFromRequest } from "@/lib/brief";

export const dynamic = "force-dynamic";

function unavailable() {
  return NextResponse.json({ error: "Saved history is not configured. Connect a dedicated BriefReady Supabase project." }, { status: 503, headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  if (!isSupabaseConfigured()) return unavailable();
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in to view saved briefs." }, { status: 401 });

  const { data, error } = await supabase
    .from("briefs")
    .select("id, title, source_request, created_at, content")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) return NextResponse.json({ error: "Saved briefs could not be loaded." }, { status: 500 });
  return NextResponse.json({ briefs: data ?? [] }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "This request origin is not allowed." }, { status: 403 });
  if (!isSupabaseConfigured()) return unavailable();

  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return NextResponse.json({ error: "Send the request as JSON." }, { status: 415 });
  }
  let body: unknown;
  try { body = await readJsonLimited(request, 128_000); }
  catch (error) {
    return error instanceof Error && error.message === "BODY_TOO_LARGE"
      ? NextResponse.json({ error: "The brief is too large to save." }, { status: 413 })
      : NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = SaveBriefSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "The brief is invalid or too large to save." }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in before saving a brief." }, { status: 401 });

  const { data, error } = await supabase.from("briefs").insert({
    user_id: user.id,
    title: titleFromRequest(parsed.data.sourceRequest),
    source_request: parsed.data.sourceRequest,
    analysis: verifyExtraction(parsed.data.sourceRequest, parsed.data.analysis),
    content: parsed.data.content
  }).select("id").single();

  if (error || !data) return NextResponse.json({ error: "The brief could not be saved. Please try again." }, { status: 500 });
  return NextResponse.json({ id: data.id }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
