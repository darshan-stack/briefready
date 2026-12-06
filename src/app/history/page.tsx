import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import BriefList from "./brief-list";
import { signOut } from "@/app/auth/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Saved briefs" };

export default async function HistoryPage() {
  if (!isSupabaseConfigured()) redirect("/auth?error=Saved+history+is+not+configured");
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/auth?next=%2Fhistory");

  const { data, error } = await supabase.from("briefs")
    .select("id, title, source_request, created_at, content")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <div className="simple-page">
      <header className="topbar"><div className="page-width topbar-inner"><Link href="/" className="brand"><span className="brand-mark">B.</span><span>BriefReady</span></Link><Link href="/" className="nav-quiet">New brief</Link></div></header>
      <main className="simple-main">
        <Link href="/" className="back-link"><ArrowLeft size={14} /> Back to workspace</Link>
        <div className="history-header"><div><h1>Saved briefs</h1><p className="save-hint">Only you can access briefs saved to your account.</p></div><form action={signOut}><button className="text-button" type="submit">Sign out</button></form></div>
        {error ? <p className="banner error">Your saved briefs could not be loaded. Please refresh the page.</p> : <BriefList initialBriefs={data ?? []} />}
      </main>
      <footer className="site-footer page-width"><Link href="/" className="footer-brand">BriefReady<span>.</span></Link><span className="footer-legal">Saved only when you choose to.</span></footer>
    </div>
  );
}
