/// <reference types="vite/client" />
import {entryDocument} from "../lib/entry-document";
import { WorkspaceExitBoundary } from './components/workspace-exit-boundary';
import type { Metadata } from "next";
import { Geist } from "next/font/google";
import baseStyle from "./base.css?inline";

declare const __PI_FIRST_VISIT_SCRIPT__: string;

const geistSans = Geist({
  variable: "--font-geist-sans",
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
    <html lang="zh-CN" data-pi-rsc={process.env.__VINEXT_RSC_COMPATIBILITY_ID}>
      <head>
        {entryDocument().startInHead && <script dangerouslySetInnerHTML={{__html:__PI_FIRST_VISIT_SCRIPT__}}/>}
        <style data-pi-base="" dangerouslySetInnerHTML={{__html:baseStyle}}/>
      </head>
      <body
        className={`${geistSans.variable} antialiased`}
      >
        <WorkspaceExitBoundary />{children}
      </body>
    </html>
  );
}
