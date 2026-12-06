import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

function safeNext(value: string | null) {
  if (!value) return "/history";
  try {
    const parsed = new URL(value, "https://briefready.invalid");
    return parsed.origin === "https://briefready.invalid" ? `${parsed.pathname}${parsed.search}${parsed.hash}` : "/history";
  } catch {
    return "/history";
  }
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  if (!code || !isSupabaseConfigured()) return NextResponse.redirect(new URL("/auth?error=The+sign-in+link+is+invalid+or+expired", request.url));

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/auth?error=The+sign-in+link+could+not+be+verified", request.url));
  return NextResponse.redirect(new URL(next, request.url));
}
