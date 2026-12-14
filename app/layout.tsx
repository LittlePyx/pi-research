/// <reference types="vite/client" />
import { WorkspaceExitBoundary } from './components/workspace-exit-boundary';
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import baseStyle from "./base.css?inline";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  preload: false,
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL("https://pi-research-agent.qiudao-pika.chatgpt.site"),
  title: "Pi Research — Your AI Research Agent",
  description:
    "A quiet, context-aware research agent that tracks important work and builds personalized learning paths.",
  icons: {
    icon: "/pi-research-mark.png",
    shortcut: "/pi-research-mark.png",
    apple: "/pi-research-mark.png",
  },
  openGraph: {
    title: "Pi Research — Your AI Research Agent",
    description:
      "Private research spaces, focused reading paths, and an AI research partner that remembers the right context.",
    images: [{ url: "/pi-research-social.png", width: 1536, height: 913 }],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/pi-research-social.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <head><style data-pi-base="" dangerouslySetInnerHTML={{__html:baseStyle}}/></head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <WorkspaceExitBoundary />{children}
      </body>
    </html>
  );
}
