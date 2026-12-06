import Link from "next/link";

export default function NotFound() {
  return <main className="simple-main"><div className="simple-narrow"><h1 className="not-found-title">This page isn&apos;t in the brief.</h1><p className="intro-lede">The link may have changed or the page may no longer exist.</p><Link href="/" className="primary-button">Return to BriefReady</Link></div></main>;
}
