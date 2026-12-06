import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import AuthForm from "./auth-form";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata = { title: "Sign in" };

type SearchParams = Promise<{ next?: string; error?: string; sent?: string }>;

function safeNext(value?: string) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/history";
}

export default async function AuthPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const configured = isSupabaseConfigured();
  return (
    <div className="simple-page">
      <header className="topbar"><div className="page-width topbar-inner"><Link href="/" className="brand"><span className="brand-mark">B.</span><span>BriefReady</span></Link><Link href="/" className="nav-quiet">Back to workspace</Link></div></header>
      <main className="simple-main">
        <div className="simple-narrow">
          <Link href="/" className="back-link"><ArrowLeft size={14} /> Back to BriefReady</Link>
          <div className="simple-header"><h1>Keep the briefs<br />you want to return to.</h1><p>Sign in to save drafts and revisit your previous project reviews.</p></div>
          {params.error && <p className="banner error" role="alert">{params.error}</p>}
          {params.sent && <p className="banner success" role="status">Check your inbox for the confirmation link. Once verified, you can sign in and save briefs.</p>}
          {!configured ? <div className="banner">Saved history is not connected yet. You can still analyse, edit, copy and download briefs without an account.</div> : <AuthForm nextPath={safeNext(params.next)} />}
          <p className="save-hint"><span aria-hidden="true">◇</span> Your project requests are not saved automatically. Only briefs you choose to save are stored in your account.</p>
        </div>
      </main>
      <footer className="site-footer page-width"><Link href="/" className="footer-brand">BriefReady<span>.</span></Link><span className="footer-legal">Private by default. In your control.</span></footer>
    </div>
  );
}
