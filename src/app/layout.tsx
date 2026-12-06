import type { Metadata, Viewport } from "next";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "BriefReady — Clear scope starts here",
    template: "%s | BriefReady"
  },
  description: "Turn vague client project requests into clear, editable briefs with evidence-backed requirements and prioritised questions.",
  applicationName: "BriefReady",
  openGraph: {
    type: "website",
    title: "BriefReady — Clear scope starts here",
    description: "Turn vague client project requests into clear, evidence-backed project briefs.",
    siteName: "BriefReady"
  },
  robots: { index: true, follow: true }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f7f7f2"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
