import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/http";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { z } from "zod";

const IdSchema = z.string().uuid();

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "This request origin is not allowed." }, { status: 403 });
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Saved history is not configured." }, { status: 503 });

  const { id } = await context.params;
  if (!IdSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid brief id." }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in to delete a saved brief." }, { status: 401 });

  const { error } = await supabase.from("briefs").delete().eq("id", id).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: "The brief could not be deleted." }, { status: 500 });
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
