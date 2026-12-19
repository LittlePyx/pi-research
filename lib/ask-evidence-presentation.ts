import type { ArxivSectionKey } from "./arxiv-sections.ts";

export type AskEvidenceDepth = "fulltext_sections" | "abstract_only";

export type AskEvidenceBadge = {
  tone: "fulltext" | "abstract";
  label: string;
  detail: string;
};

const PROVIDER_DISPLAY_LABELS: Record<string, string> = {
  deepseek: "DeepSeek",
  "bailian-cn": "阿里云百炼",
  openai: "OpenAI",
  anthropic: "Anthropic",
  gemini: "Gemini",
  ollama: "Ollama",
  openai_compatible: "OpenAI-Compatible",
};

const SECTION_KEY_LABELS: Record<ArxivSectionKey, { zh: string; en: string }> = {
  introduction: { zh: "引言", en: "Introduction" },
  method: { zh: "方法", en: "Method" },
  experiments: { zh: "实验", en: "Experiments" },
  limitations: { zh: "局限与讨论", en: "Limitations & Discussion" },
};

export function arxivSectionKeyLabel(key: ArxivSectionKey, locale: "zh" | "en"): string {
  return SECTION_KEY_LABELS[key]?.[locale] ?? key;
}

export function cleanArxivAnchorLabel(anchor: string): string {
  return anchor.replace(/^\[arXiv HTML\s*/i, "").replace(/\]$/, "").trim();
}

export function formatAskEvidenceBadge(input: {
  evidenceDepth?: AskEvidenceDepth | null;
  fullTextAnchors?: string[];
  locale: "zh" | "en";
}): AskEvidenceBadge | null {
  const { evidenceDepth, locale } = input;
  const anchors = (input.fullTextAnchors || []).map(cleanArxivAnchorLabel).filter(Boolean).slice(0, 4);
  if (evidenceDepth === "fulltext_sections" && anchors.length > 0) {
    return {
      tone: "fulltext",
      label: locale === "zh" ? "已读取 arXiv HTML 正文节选（仅实时读取）" : "Live arXiv HTML sections grounded (not stored)",
      detail: anchors.join(" · "),
    };
  }
  if (evidenceDepth === "abstract_only") {
    return {
      tone: "abstract",
      label: locale === "zh" ? "当前仅基于摘要与研究记忆" : "Based on abstract & workspace memory",
      detail: "",
    };
  }
  return null;
}

export function formatAskModelSummary(input: {
  provider?: string | null;
  model?: string | null;
  fallbackModelLabel?: string;
  independentVerification?: boolean;
  locale: "zh" | "en";
}): string {
  const providerKey = (input.provider || "").trim().toLowerCase();
  const providerLabel = PROVIDER_DISPLAY_LABELS[providerKey] || "";
  const modelLabel = (input.model || "").trim() || input.fallbackModelLabel || "";
  const base = providerLabel && modelLabel && !modelLabel.toLowerCase().startsWith(providerLabel.toLowerCase())
    ? `${providerLabel} · ${modelLabel}`
    : (modelLabel || providerLabel);
  if (!input.independentVerification) return base;
  const verifierTag = input.locale === "zh" ? "独立交叉验证已启用" : "Independent verifier active";
  return base ? `${base} · ${verifierTag}` : verifierTag;
}
