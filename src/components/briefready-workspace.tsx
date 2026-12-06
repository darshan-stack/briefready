"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  Clipboard,
  FileText,
  HelpCircle,
  LoaderCircle,
  LockKeyhole,
  MessageCircle,
  Save,
  ShieldCheck,
  Sparkles
} from "lucide-react";
import type { AnalysisResult } from "@/lib/analysis-schema";
import { buildBriefMarkdown } from "@/lib/brief";

const exampleRequest = "Build a modern website for our independent coffee brand. Customers should be able to view our menu and contact the shop. We want it ready as soon as possible. We will provide the logo, but the rest of the content is not decided yet.";

type Tab = "requirements" | "questions" | "brief";
type Status = "confirmed" | "unclear" | "missing";

const statusText: Record<Status, string> = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing"
};

const categoryText: Record<string, string> = {
  deliverable: "Deliverable",
  feature: "Feature",
  constraint: "Constraint",
  deadline: "Deadline",
  responsibility: "Responsibility",
  content: "Content",
  acceptance_criteria: "Acceptance criteria",
  other: "Requirement"
};

function StatusLabel({ status }: { status: Status }) {
  return <span className={`status-label status-${status}`}><span className="status-dot" aria-hidden="true" />{statusText[status]}</span>;
}

function PriorityLabel({ priority }: { priority: "high" | "medium" | "low" }) {
  return <span className={`priority-label priority-${priority}`}>{priority} priority</span>;
}

export default function BriefReadyWorkspace() {
  const router = useRouter();
  const [sourceRequest, setSourceRequest] = useState("");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [draft, setDraft] = useState("");
  const [activeTab, setActiveTab] = useState<Tab>("requirements");
  const [isAnalysing, setIsAnalysing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [replyChannel, setReplyChannel] = useState<"whatsapp" | "email">("whatsapp");
  const [replyTone, setReplyTone] = useState<"professional" | "friendly" | "concise">("friendly");
  const [replySubject, setReplySubject] = useState("");
  const [replyText, setReplyText] = useState("");
  const [isGeneratingReply, setIsGeneratingReply] = useState(false);
  const [replyError, setReplyError] = useState("");

  const counts = useMemo(() => ({
    confirmed: analysis?.requirements.filter((item) => item.status === "confirmed").length ?? 0,
    unclear: analysis?.requirements.filter((item) => item.status === "unclear").length ?? 0,
    missing: analysis?.requirements.filter((item) => item.status === "missing").length ?? 0
  }), [analysis]);

  async function analyseRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setAnalysis(null);
    setDraft("");
    setReplySubject("");
    setReplyText("");
    setReplyError("");

    if (sourceRequest.trim().length < 12) {
      setError("Add a little more detail so BriefReady has something useful to review.");
      return;
    }

    setIsAnalysing(true);
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceRequest })
      });
      const payload = await response.json() as { analysis?: AnalysisResult; error?: string };
      if (!response.ok || !payload.analysis) throw new Error(payload.error || "The request could not be analysed.");

      setAnalysis(payload.analysis);
      setDraft(buildBriefMarkdown(sourceRequest, payload.analysis));
      setActiveTab("requirements");
      setNotice("Your request has been reviewed. Check the evidence before agreeing to scope.");
      window.setTimeout(() => document.getElementById("analysis-results")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setIsAnalysing(false);
    }
  }

  async function copyText(text: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(successMessage);
    } catch {
      setError("Clipboard access was blocked. Select the text and copy it manually.");
    }
  }

  function downloadBrief() {
    const file = new Blob([draft], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "briefready-project-brief.md";
    link.click();
    URL.revokeObjectURL(url);
    setNotice("Your editable Markdown brief has been downloaded.");
  }

  async function generateClientReply() {
    if (!analysis) return;
    setReplyError("");
    setReplySubject("");
    setReplyText("");
    setIsGeneratingReply(true);

    const unresolvedItems = analysis.requirements
      .filter((item) => item.status !== "confirmed")
      .map((item) => ({ item: item.item, status: item.status, reason: item.reason }));

    try {
      const response = await fetch("/api/client-message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: replyChannel,
          tone: replyTone,
          unresolvedItems,
          questions: analysis.questions
        })
      });
      const payload = await response.json() as {
        draft?: { subject: string; message: string };
        error?: string;
      };
      if (!response.ok || !payload.draft) {
        throw new Error(payload.error || "The client message could not be drafted.");
      }
      setReplySubject(payload.draft.subject);
      setReplyText(payload.draft.message);
    } catch (caught) {
      setReplyError(caught instanceof Error ? caught.message : "The client message could not be drafted.");
    } finally {
      setIsGeneratingReply(false);
    }
  }

  async function saveBrief() {
    if (!analysis) return;
    setError("");
    setNotice("");
    setIsSaving(true);
    try {
      const response = await fetch("/api/briefs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceRequest, analysis, content: draft })
      });
      const payload = await response.json() as { error?: string };
      if (response.status === 401) {
        router.push("/auth?next=%2Fhistory");
        return;
      }
      if (!response.ok) throw new Error(payload.error || "Your brief could not be saved.");
      setNotice("Saved to your private BriefReady history.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Your brief could not be saved.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="site-shell">
      <header className="topbar">
        <div className="page-width topbar-inner">
          <Link href="/" className="brand" aria-label="BriefReady home"><span className="brand-mark">B.</span><span>BriefReady</span></Link>
          <nav className="top-nav" aria-label="Main navigation">
            <a href="#how-it-works">How it works</a>
            <a href="#workspace">Brief builder</a>
          </nav>
          <div className="top-actions">
            <Link href="/history" className="nav-quiet">Saved briefs</Link>
            <Link href="/auth" className="nav-account">Sign in <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
        </div>
      </header>

      <main>
        <section className="intro page-width" aria-labelledby="page-title">
          <div className="intro-copy">
            <h1 id="page-title">Make the scope<br /><em>clear from the start.</em></h1>
            <p className="intro-lede">Turn a client&apos;s quick message into a project brief you can actually agree on. No guesswork. Just the details, the gaps and the right questions.</p>
            <div className="intro-notes">
              <span><ShieldCheck size={16} /> Evidence checked</span>
              <span><LockKeyhole size={15} /> Private by default</span>
            </div>
          </div>

          <div className="example-sheet" aria-label="Example of how BriefReady reviews a request">
            <div className="sheet-topline"><span>AN EXAMPLE IN PRACTICE</span><span>01 / 03</span></div>
            <p className="sheet-label">THE CLIENT SAYS</p>
            <blockquote>“Build a modern website quickly.”</blockquote>
            <div className="sheet-divider" />
            <p className="sheet-label">BRIEFREADY FINDS</p>
            <div className="sheet-finding"><StatusLabel status="unclear" /><span>“modern” — needs a shared definition</span></div>
            <div className="sheet-finding"><StatusLabel status="missing" /><span>Pages and features — to be confirmed</span></div>
            <div className="sheet-finding"><StatusLabel status="missing" /><span>Deadline and acceptance criteria — to be confirmed</span></div>
            <div className="sheet-foot"><span>Original wording stays visible.</span><span>Human review stays in control.</span></div>
          </div>
        </section>

        <section id="workspace" className="workspace-section page-width" aria-labelledby="workspace-title">
          <div className="section-heading">
            <div>
              <h2 id="workspace-title">Start with the request.</h2>
            </div>
            <p>Paste the message as you received it.<br />We&apos;ll separate what&apos;s known from what isn&apos;t.</p>
          </div>

          <div className="builder-layout">
            <form className="request-form" onSubmit={analyseRequest}>
              <div className="form-topline">
                <label htmlFor="source-request">Original client request</label>
                <span>STEP 1 · PASTE</span>
              </div>
              <textarea
                id="source-request"
                name="sourceRequest"
                value={sourceRequest}
                onChange={(event) => setSourceRequest(event.target.value)}
                placeholder="Paste a message from email, chat or a project conversation…"
                maxLength={8000}
                rows={7}
                aria-describedby="source-help source-count"
                required
              />
              <div className="textarea-meta">
                <span id="source-help">Keep the original wording. When you review it, the text is sent to the configured AI provider; BriefReady does not store it unless you save a brief.</span>
                <span id="source-count" className="character-count">{sourceRequest.length.toLocaleString()} / 8,000</span>
              </div>
              <div className="form-actions">
                <button type="button" className="text-button" onClick={() => { setSourceRequest(exampleRequest); setError(""); setNotice("Example request loaded. You can edit it before analysis."); }}>
                  <FileText size={15} /> Try an example
                </button>
                <button type="submit" className="primary-button" disabled={isAnalysing || sourceRequest.trim().length < 12}>
                  {isAnalysing ? <><LoaderCircle className="spin" size={17} /> Reviewing request…</> : <>Review this request <ArrowRight size={16} /></>}
                </button>
              </div>
              {error && <p className="form-message error-message" role="alert">{error}</p>}
              {notice && !error && <p className="form-message success-message" role="status">{notice}</p>}
            </form>

            <aside className="builder-aside" aria-label="What the analysis produces">
              <div className="aside-heading"><Sparkles size={17} /><span>WHAT YOU&apos;LL GET</span></div>
              <div className="aside-item"><span className="aside-number">A</span><div><strong>A more certain scope</strong><p>Requirements tied to words in the original request.</p></div></div>
              <div className="aside-item"><span className="aside-number">B</span><div><strong>The gaps, made visible</strong><p>Vague wording and missing decisions stay unresolved.</p></div></div>
              <div className="aside-item"><span className="aside-number">C</span><div><strong>A useful next conversation</strong><p>An editable brief, checklist and prioritised questions.</p></div></div>
              <div className="aside-note">BriefReady does not send anything to your client. You review, edit and decide what to share.</div>
            </aside>
          </div>
        </section>

        {analysis && (
          <section id="analysis-results" className="results-section page-width" aria-labelledby="results-title">
            <div className="section-heading result-heading">
              <div><h2 id="results-title">Here&apos;s what the request tells us.</h2></div>
              <button type="button" className="text-button" onClick={() => { setAnalysis(null); setDraft(""); setNotice("Review cleared. Your original request is still here."); }}>
                Start a new review
              </button>
            </div>

            <div className="result-summary" aria-label="Requirement counts">
              <div className="summary-copy"><span>REQUIREMENT CHECK</span><strong>{analysis.requirements.length} items reviewed</strong><small>{analysis.evidence.verified} source quotes verified · {analysis.evidence.downgraded} items need manual confirmation</small></div>
              <div className="summary-stats">
                <div><strong className="confirmed-number">{counts.confirmed}</strong><span>Confirmed</span></div>
                <div><strong className="unclear-number">{counts.unclear}</strong><span>Unclear</span></div>
                <div><strong className="missing-number">{counts.missing}</strong><span>Missing</span></div>
              </div>
            </div>

            {analysis.vagueTerms.length > 0 && (
              <div className="vague-strip"><div className="vague-title"><HelpCircle size={17} /><strong>Words worth defining</strong></div><div className="vague-list">
                {analysis.vagueTerms.map((term, index) => <span key={`${term.term}-${index}`} title={term.whyItNeedsClarification}>“{term.term}”</span>)}
              </div></div>
            )}

            <div className="result-tabs" role="tablist" aria-label="Analysis views">
              <button id="tab-requirements" role="tab" aria-selected={activeTab === "requirements"} aria-controls="panel-requirements" onClick={() => setActiveTab("requirements")}>Requirements <span>{analysis.requirements.length}</span></button>
              <button id="tab-questions" role="tab" aria-selected={activeTab === "questions"} aria-controls="panel-questions" onClick={() => setActiveTab("questions")}>Client questions <span>{analysis.questions.length}</span></button>
              <button id="tab-brief" role="tab" aria-selected={activeTab === "brief"} aria-controls="panel-brief" onClick={() => setActiveTab("brief")}>Editable brief</button>
            </div>

            {activeTab === "requirements" && (
              <div id="panel-requirements" className="results-panel" role="tabpanel" aria-labelledby="tab-requirements" tabIndex={0}>
                <div className="source-column">
                  <p className="eyebrow">SOURCE REQUEST</p>
                  <blockquote className="source-quote">{sourceRequest}</blockquote>
                  <p className="source-footnote">This wording is the reference point for every evidence check.</p>
                </div>
                <div className="requirements-column">
                  {analysis.requirements.length === 0 && <p className="empty-note">No individual requirements were extracted. Ask the client for more detail and run the review again.</p>}
                  {analysis.requirements.map((item, index) => (
                    <article className="requirement-row" key={`${item.item}-${index}`}>
                      <div className="requirement-meta"><span>{categoryText[item.category] ?? "Requirement"}</span><StatusLabel status={item.status} /></div>
                      <h3>{item.item}</h3>
                      {item.evidenceQuote && <blockquote className="evidence-quote">“{item.evidenceQuote}”</blockquote>}
                      <p className="requirement-reason">{item.reason}</p>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "questions" && (
              <div id="panel-questions" className="question-panel" role="tabpanel" aria-labelledby="tab-questions" tabIndex={0}>
                <div className="question-intro"><h3>Ask what will unblock the work.</h3><p>These questions are suggestions. Choose the ones that matter, adjust the wording and send them through your usual channel.</p></div>
                <div className="question-list">
                  {analysis.questions.length === 0 ? <p className="empty-note">No questions were generated. Review the missing and unclear items above and add any follow-up questions yourself.</p> : analysis.questions.map((question, index) => (
                    <article className="question-row" key={`${question.question}-${index}`}><div className="question-number">{String(index + 1).padStart(2, "0")}</div><div className="question-body"><div className="question-meta"><span>{question.topic}</span><PriorityLabel priority={question.priority} /></div><p>{question.question}</p></div></article>
                  ))}
                  {analysis.questions.length > 0 && <button className="text-button copy-questions" type="button" onClick={() => copyText(analysis.questions.map((question, index) => `${index + 1}. ${question.question}`).join("\n"), "Client questions copied.")}><Clipboard size={15} /> Copy questions</button>} 
                  <section className="reply-composer" aria-labelledby="reply-composer-title">
                    <div className="reply-composer-heading">
                      <div>
                        <span className="eyebrow">AI REPLY COMPOSER</span>
                        <h4 id="reply-composer-title">Turn open questions into a client-ready message.</h4>
                        <p>Creates an editable draft from unresolved items. Nothing is sent automatically.</p>
                      </div>
                      <span className="reply-composer-icon"><MessageCircle size={19} /></span>
                    </div>
                    <div className="reply-controls">
                      <label className="reply-control">Channel
                        <select value={replyChannel} onChange={(event) => setReplyChannel(event.target.value as "whatsapp" | "email")}>
                          <option value="whatsapp">WhatsApp</option>
                          <option value="email">Email</option>
                        </select>
                      </label>
                      <label className="reply-control">Tone
                        <select value={replyTone} onChange={(event) => setReplyTone(event.target.value as "professional" | "friendly" | "concise")}>
                          <option value="friendly">Friendly</option>
                          <option value="professional">Professional</option>
                          <option value="concise">Concise</option>
                        </select>
                      </label>
                      <button className="primary-button small-button" type="button" onClick={generateClientReply} disabled={isGeneratingReply || (analysis.requirements.every((item) => item.status === "confirmed") && analysis.questions.length === 0)}>
                        {isGeneratingReply ? <><LoaderCircle className="spin" size={15} /> Drafting…</> : <><Sparkles size={15} /> Draft client message</>}
                      </button>
                    </div>
                    {replyError && <p className="form-message error-message" role="alert">{replyError}</p>}
                    {replyText && (
                      <div className="reply-result">
                        {replyChannel === "email" && (
                          <label className="reply-field">Subject
                            <input value={replySubject} onChange={(event) => setReplySubject(event.target.value)} maxLength={120} />
                          </label>
                        )}
                        <label className="reply-field">Editable message
                          <textarea value={replyText} onChange={(event) => setReplyText(event.target.value)} rows={7} maxLength={1800} />
                        </label>
                        <button className="text-button" type="button" onClick={() => copyText(replyChannel === "email" ? `Subject: ${replySubject}\n\n${replyText}` : replyText, "Client message copied. Review it before sending.")}>
                          <Clipboard size={15} /> Copy draft
                        </button>
                      </div>
                    )}
                  </section>
                </div>
              </div>
            )}

            {activeTab === "brief" && (
              <div id="panel-brief" className="brief-panel" role="tabpanel" aria-labelledby="tab-brief" tabIndex={0}>
                <div className="brief-editor-head"><div><h3>Project brief — draft</h3><p>Only confirmed details appear in the agreed-scope section. Edit anything before sharing.</p></div><div className="brief-tools"><button type="button" className="icon-button" onClick={() => copyText(draft, "Brief copied to clipboard.")} aria-label="Copy brief"><Clipboard size={17} /></button><button type="button" className="icon-button" onClick={downloadBrief} aria-label="Download brief"><ArrowDownToLine size={17} /></button></div></div>
                <label className="sr-only" htmlFor="brief-draft">Editable project brief</label>
                <textarea id="brief-draft" className="brief-textarea" value={draft} onChange={(event) => setDraft(event.target.value)} rows={19} />
                <div className="brief-editor-foot"><span>Changes stay in this draft until you save or download it.</span><button type="button" className="primary-button small-button" disabled={isSaving} onClick={saveBrief}>{isSaving ? <><LoaderCircle className="spin" size={15} /> Saving…</> : <><Save size={15} /> Save to account</>}</button></div>
                <p className="save-hint"><LockKeyhole size={13} /> Saving requires a signed-in account and a configured BriefReady database.</p>
              </div>
            )}

            {activeTab !== "brief" && <div className="results-actions"><span>Review the evidence before accepting the scope.</span><div><button className="text-button" type="button" onClick={() => setActiveTab("brief")}><FileText size={15} /> Open editable brief</button><button className="primary-button small-button" type="button" onClick={() => { setActiveTab("brief"); setNotice("Review the draft and save or download when ready."); }}>Prepare brief <ArrowRight size={15} /></button></div></div>}
            {notice && <p className="form-message success-message" role="status">{notice}</p>}
          </section>
        )}

        <section id="how-it-works" className="method-section page-width">
          <div className="method-heading"><h2>Clarity is not the same<br />as a confident guess.</h2><p>BriefReady keeps the original words beside the review. A requirement is confirmed only when the system can point to the language that supports it.</p></div>
          <div className="method-steps">
            <div><span className="step-mark">01</span><h3>Extract</h3><p>Find stated deliverables, features, constraints, deadlines and responsibilities.</p></div>
            <div><span className="step-mark">02</span><h3>Verify</h3><p>Check each quoted phrase against the original request before assigning a status.</p></div>
            <div><span className="step-mark">03</span><h3>Clarify</h3><p>Keep open decisions visible and give the next client conversation a useful starting point.</p></div>
          </div>
        </section>
      </main>

      <footer className="site-footer page-width"><Link href="/" className="footer-brand">BriefReady<span>.</span></Link><p>Good work begins with a clear understanding.</p><span className="footer-legal">Analysis is processed by the configured AI provider. BriefReady stores requests only when you save a brief.</span></footer>
    </div>
  );
}
