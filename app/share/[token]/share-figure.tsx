"use client";

import { useEffect, useState } from "react";
import type { ShareFigure } from "../../../lib/share-paper-figures";

export default function SharedFigure({ image, lookupUrl, locale, lead }: {
  image?: ShareFigure;
  lookupUrl?: string;
  locale: "zh" | "en";
  lead: boolean;
}) {
  const [resolved, setResolved] = useState<ShareFigure | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const current = resolved ?? image;
  const panels = current ? [current.url, ...current.additionalUrls || []] : [];
  const visible = panels.filter(url => !failed.includes(url));
  const needsLookup = !image || visible.length === 0;

  useEffect(() => {
    if (!lookupUrl || !needsLookup) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async (url: string, retries: number) => {
      let delay = 2500;
      try {
        const response = await fetch(url, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
          cache: "no-store",
        });
        if (response.ok) {
          const result: ShareFigure | null = await response.json();
          if (result && !controller.signal.aborted) setResolved(result);
          return;
        }
        if (![408, 429, 502, 503, 504].includes(response.status)) return;
        const seconds = Number(response.headers.get("Retry-After"));
        if (seconds > 120) return;
        if (seconds > 0) delay = seconds * 1000 + 150;
      } catch {
        // Text and article links remain available during a network outage.
      }
      if (retries > 0 && !controller.signal.aborted) {
        timer = setTimeout(() => void load(url, retries - 1), delay);
      }
    };
    void load(lookupUrl, 2);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [lookupUrl, needsLookup]);

  if (!current) return null;
  const zh = locale === "zh";
  const label = [zh ? "原文图" : "Original figure", current.label].filter(Boolean).join(" ");
  const version = current.version && (zh
    ? { published: "期刊正式版", preprint: "预印本", accepted: "作者接受稿" }[current.version]
    : { published: "Published version", preprint: "Preprint", accepted: "Accepted manuscript" }[current.version]);
  const license = current.license === "optica-vor-oa" ? (zh ? "Optica 开放获取协议 · 限非商业用途" : "Optica Open Access Agreement · Noncommercial use") : current.license === "by/4.0" ? "CC BY 4.0" : current.license === "by-nc-nd/4.0" ? "CC BY-NC-ND 4.0" : "";

  return <figure className="share-figure">
    <a href={current.sourceUrl} target="_blank" rel="noreferrer" className={visible.length > 1 ? "share-figure-panels" : undefined}>
      {visible.length ? visible.map(url => <img key={url} src={url}
        alt={panels.length === 1 ? label : `${label} · ${zh ? "子图" : "panel"} ${panels.indexOf(url) + 1}`}
        width="288" height="216" loading={lead ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer"
        onError={() => setFailed(values => [...values, url])} />) : <span>{zh ? "查看原文图 ↗" : "View original figure ↗"}</span>}
    </a>
    <figcaption>{label}{current.credit&&<> · {current.creditUrl?.startsWith("https://")?<a href={current.creditUrl} target="_blank" rel="noreferrer">{current.credit}</a>:current.credit}</>}{version&&" · "+version}{license&&" · "+license}</figcaption>
  </figure>;
}
