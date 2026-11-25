"use client";

import { useState } from "react";

export default function ShareActions({ locale }: { locale: "zh" | "en" }) {
  const [copied, setCopied] = useState(false);
  const zh = locale === "zh";

  async function copy() {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt(zh ? "复制这个快照链接" : "Copy this snapshot link", url);
    }
  }

  return <button className="share-forward" type="button" onClick={() => void copy()} aria-live="polite">
    {copied ? (zh ? "链接已复制" : "Link copied") : (zh ? "复制链接" : "Copy link")}
  </button>;
}
