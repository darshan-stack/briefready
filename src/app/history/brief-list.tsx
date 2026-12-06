"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowDownToLine, Clipboard, Trash2 } from "lucide-react";

type SavedBrief = { id: string; title: string; source_request: string; created_at: string; content: string };

export default function BriefList({ initialBriefs }: { initialBriefs: SavedBrief[] }) {
  const [briefs, setBriefs] = useState(initialBriefs);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function remove(id: string) {
    if (!window.confirm("Delete this saved brief? This cannot be undone.")) return;
    setError("");
    const response = await fetch(`/api/briefs/${id}`, { method: "DELETE" });
    if (!response.ok) {
      setError("That brief could not be deleted. Refresh the page and try again.");
      return;
    }
    setBriefs((current) => current.filter((brief) => brief.id !== id));
    setMessage("Brief deleted from your saved history.");
  }

  async function copy(content: string) {
    try {
      await navigator.clipboard.writeText(content);
      setMessage("Brief copied to your clipboard.");
      setError("");
    } catch {
      setError("Clipboard access was blocked. Open the brief and copy its text manually.");
    }
  }

  function download(brief: SavedBrief) {
    const blob = new Blob([brief.content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${brief.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project-brief"}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
    setMessage("Brief downloaded.");
    setError("");
  }

  return (
    <>
      {error && <p className="banner error" role="alert">{error}</p>}
      {message && <p className="banner success" role="status">{message}</p>}
      {briefs.length === 0 ? (
        <div className="empty-history"><h2>Your first brief starts with a request.</h2><p>Analyse a client message, review the evidence and save the draft when you are ready.</p><Link href="/" className="primary-button">Create a brief</Link></div>
      ) : (
        <div className="history-list">
          {briefs.map((brief) => (
            <article className="history-item" key={brief.id}>
              <div><h2>{brief.title}</h2><p>{brief.source_request.slice(0, 180)}{brief.source_request.length > 180 ? "…" : ""}</p><time dateTime={brief.created_at}>{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(brief.created_at))}</time></div>
              <div className="history-actions"><button type="button" onClick={() => copy(brief.content)}><Clipboard size={14} /> Copy</button><button type="button" onClick={() => download(brief)}><ArrowDownToLine size={14} /> Download</button><button className="delete" type="button" onClick={() => remove(brief.id)}><Trash2 size={14} /> Delete</button></div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
