"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

function safeNext(value: FormDataEntryValue | null): string {
  const path = typeof value === "string" ? value : "/history";
  try {
    const parsed = new URL(path, "https://briefready.invalid");
    return parsed.origin === "https://briefready.invalid" ? `${parsed.pathname}${parsed.search}${parsed.hash}` : "/history";
  } catch {
    return "/history";
  }
}

export async function signIn(formData: FormData) {
  if (!isSupabaseConfigured()) redirect("/auth?error=Saved+history+is+not+configured");
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(formData.get("next"));
  if (!email || !password) redirect("/auth?error=Enter+your+email+and+password");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/auth?error=We+could+not+sign+you+in.+Check+your+details+and+try+again");
  redirect(next);
}

export async function signUp(formData: FormData) {
  if (!isSupabaseConfigured()) redirect("/auth?error=Saved+history+is+not+configured");
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || email.length > 254 || password.length < 10 || password.length > 128) redirect("/auth?error=Use+a+valid+email+and+a+password+of+at+least+10+characters");

  const supabase = await createSupabaseServerClient();
  const origin = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${origin}/auth/callback?next=%2Fhistory` }
  });
  if (error) redirect("/auth?error=We+could+not+create+your+account.+Please+try+again");
  if (data.session) redirect("/history");
  redirect("/auth?sent=1");
}

export async function signOut() {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  redirect("/");
}
