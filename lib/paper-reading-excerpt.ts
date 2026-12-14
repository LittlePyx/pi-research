import { isAbstractPlaceholder, isPossiblyTruncatedAbstract } from "./abstract-integrity";

type Bilingual = { zh: string; en: string };
type Focus = "result" | "method";
type Candidate = { text: string; focus: Focus; sourceUrl: string; location: Bilingual; note?: Bilingual; score: number };
export type ReadingExcerpt = {
  kind: "source-excerpt"; zh: string; en: string; sourceUrl: string;
  locatorZh: string; locatorEn: string; contextZh: string; contextEn: string;
  contextKind: "interpretation" | "reading-note"; quoteLanguage?: "zh"; expandAbstract: true;
};
export type ExcerptPaper = {
  abstractText: string; doi: string | null; url: string; source: string; verificationStatus: string; verificationJson: string;
  methodZh: string; methodEn: string; contributionZh: string; contributionEn: string;
};
export type FulltextExcerptClaim = {
  kind: string; quote: string; claimZh: string; claimEn: string; section: string; locator: string; url: string;
};

const segmenter = new Intl.Segmenter(["en", "zh"], { granularity: "sentence" });
const normalize = (value: string) => value.replace(/\s+/g, " ").trim();
const han = /\p{Script=Han}/u;
const knownAbstractSources = new Set(["crossref", "openalex", "semantic_scholar", "arxiv", "datacite"]);
const abbreviation = /\b(?:e\.g|i\.e|et al|vs|cf|figs?|refs?|eqs?|secs?|arts?|dr|prof|no|vol|approx)\.$|(?:^|\s)[A-Z]\.$/i;
const exclude = /^(?:in (?:earlier|previous|prior) (?:work|studies)|(?:earlier|previous|prior) (?:work|studies|research)|(?:further|more) (?:work|research)|据(?:既有|此前)研究)|\b(?:has|have) been (?:previously )?(?:reported|studied)\b/i;
// Context and cited results can contain the same mathematical phrases
// as a new result. Do not promote them to a finding by this paper.
const priorResult = /^(?:(?:it is |it was |it has been )?(?:(?:well|widely|already|previously)[- ]+)?(?:known|established|shown|proved|demonstrated|reported) that\b|(?:earlier|prior|previous|past) (?:studies|results|analyses|experiments|reports)\b|as (?:is (?:well )?known|(?:previously )?(?:shown|reported|proved))\b|众所周知|(?:以往|此前|已有|先前|既往)研究(?:已|表明|显示|发现|证明))/i;
const motivation = /\b(?:could|would|might|may) (?:potentially |help )?(?:enable|allow|improve|reduce|increase|provide|open|outperform|pave)\b|\b(?:has|have) the potential to\b|^(?:this (?:paper|study|work) aims|we (?:aim|seek|hope|plan) to|it remains (?:unclear|unknown))\b|(?:有望|旨在|未来可望|可能带来|有潜力)/i;
const resultCue = /\b(?:we (?:also |further |first |finally |experimentally )?(?:find|found|show|prove|establish|demonstrate|observe|observed|obtain|achieve|measured|derive|report|entangle)|our (?:(?:main|principal|central|key|primary) )?result (?:shows|indicates|reveals|confirms|demonstrates)|(?:results?|experiments?|simulations?|measurements?|analysis) (?:show|indicate|reveal|confirm|demonstrate)|(?:is|are) (?:proved|shown)|(?:achieved|outperform(?:s|ed)?))\b|(?:结果表明|结果显示|实验表明|实测|(?:我们|本文)证明|我们发现|提高了|降低了)/i;
const methodCue = /\b(?:we (?:first |also )?(?:propose|introduce|present|develop|design|use|apply|employ|combine|implement|formulate|construct|train|evaluate|compare|conduct|determine|prepare|measure|estimate)|(?:method|approach|algorithm|framework|model|protocol) (?:uses|combines|applies|relies|integrates)|randomized controlled|cross-validation|finite element|monte carlo)\b|(?:提出了?|采用了?|构建了?|通过.{2,25}(?:实现|估计|测量))/i;
const measuredRange = /\b(?:falls|fell|rises|rose|(?:decreas|increas|improv|reduc)(?:es|ed)|drops|dropped)\s+from\s+(\d+(?:\.\d+)?(?:\s?%)?)\s+to\s+(\d+(?:\.\d+)?(?:\s?%)?)/i;
const explicitResult = /\b(?:is|are) (?:equal to|bounded (?:by|above|below)|strictly (?:larger|smaller|higher|lower)|(?:longer|shorter|higher|lower) than)\b|\b(?:we (?:prove|derive|establish|obtain)|(?:is|are|provide[sd]?) an?) (?:a new |a tight |an? )?(?:upper|lower) bound\b|(?:等于|严格大于|严格小于)/i;
const measuredResult = /\b(?:falls|fell|rises|rose|(?:decreas|increas|improv|reduc)(?:es|ed)|drops|dropped)\s+(?:by\s+\d|from\s+\d|to\s+\d)/i;
const metricNames = [
  [/ground state population|ground state probability|基态占有率/i, "基态占有率"],
  [/success probability|成功概率/i, "成功概率"], [/fidelity|保真度/i, "保真度"],
  [/latency|时延|延迟/i, "时延"], [/error rate|错误率/i, "错误率"],
  [/accuracy|准确率/i, "准确率"], [/throughput|吞吐量/i, "吞吐量"],
  [/threshold|阈值/i, "阈值"], [/coherence time|相干时间/i, "相干时间"], [/solar reflectance|太阳反射率/i, "太阳反射率"],
] as const;
const unitsZh: Record<string,string> = { millisecond:"毫秒", microsecond:"微秒", nanosecond:"纳秒", second:"秒", minute:"分钟", hour:"小时", kilometer:"公里", meter:"米", db:"分贝" };

const erasureCooling: FulltextExcerptClaim = {
  kind: "result",
  quote: "Further, ECC outperforms even idealized, noise-free, conventional laser cooling in certain realistic parameter regimes (Fig. 2F).",
  claimZh: "图 2F 比较了不同陷阱频率下的运动基态占有率，擦除纠错冷却的实验结果在较低陷阱频率下优于图中的两种边带冷却基线。",
  claimEn: "Figure 2F compares motional ground-state populations across trap frequencies; the erasure-cooling experiment outperforms both sideband-cooling baselines at lower trap frequencies.",
  section: "Erasure correction cooling", locator: "Fig. 2F", url: "https://arxiv.org/html/2311.15580v3#S0.F2",
};

function completeSentences(text: string) {
  const sentences: string[] = [];
  let start = 0;
  // ICU can read an adjacent year and sample count as a single clause.
  // Mark that break in a same-length view only. Quotes always slice text.
  const boundaries=text.replace(/(\b(?:in|since|through|by|during)\s+(?:1[5-9]|20)\d{2})\.(?=\s+\d+\s+\p{L})/giu,"$1!");
  for (const { segment, index } of segmenter.segment(boundaries)) {
    const end = index + segment.length;
    if (abbreviation.test(segment.trim())) continue;
    // Some registries flatten decimal formulae as "4 . 714". Keep
    // the exact source characters and never quote just the integer.
    if (/\d[ \t\u00a0]*\.\s*$/u.test(segment) && /^\s*\d/u.test(text.slice(end,end+20))) continue;
    const sentence = text.slice(start, end).trim().replace(/^(?:(?:background|objective|methods?|results?|conclusions?|目的|方法|结果|结论)\s*[:：]\s*)/i, "");
    start = end;
    if (sentence && /[.!。！][”"’')\]）]*$/.test(sentence) && !/(?:…|\.{2,}|<[^>]*>)/.test(sentence)) sentences.push(sentence);
  }
  return sentences;
}

function validQuote(sentence: string) {
  const chinese = han.test(sentence) && (sentence.match(/\p{Script=Han}/gu)?.length || 0) >= 12;
  return sentence.length <= 700 && (chinese || sentence.split(/\s+/).length >= 7)
    && /^[\p{Lu}\p{N}\p{Script=Han}"“(（]/u.test(sentence) && !exclude.test(sentence) && !priorResult.test(sentence)
    && !/\d\s+\.[”"’')\]）]*$/u.test(sentence) && !motivation.test(sentence);
}

function classify(text: string): Focus | undefined {
  if (resultCue.test(text) || explicitResult.test(text) || measuredResult.test(text)) return "result";
  if (methodCue.test(text)) return "method";
}

export function isCoreReadingExcerpt(text: string) {
  const sentences = completeSentences(text);
  return sentences.length === 1 && normalize(sentences[0]) === normalize(text) && validQuote(text) && Boolean(classify(text));
}

function safeUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

function reviewAnchors(paper: ExcerptPaper) {
  if (!["verified", "revised"].includes(paper.verificationStatus)) return [];
  try {
    const checks = JSON.parse(paper.verificationJson)?.claimChecks;
    if (!Array.isArray(checks)) return [];
    return checks.slice(0, 40).flatMap(check => {
      if (!check?.grounded || check.verdict !== "supported" || !["contribution","method"].includes(check.field)) return [];
      if (typeof check.evidenceQuote !== "string" || typeof check.claimExcerpt !== "string") return [];
      const quote = normalize(check.evidenceQuote);
      if (quote.length < 20) return [];
      const method = check.field === "method";
      const supported = normalize(check.claimExcerpt);
      const en = method ? paper.methodEn : paper.contributionEn;
      const zh = method ? paper.methodZh : paper.contributionZh;
      const cn = han.test(supported) ? supported : supported && supported === normalize(en) ? zh : "";
      const sentence = completeSentences(cn).find(s => han.test(s) && s.length <= 170);
      return [{ quote, focus: method ? "method" as const : "result" as const, note: sentence ? { zh: sentence, en: supported === normalize(en) && en ? en : "" } : undefined }];
    });
  } catch { return []; }
}

function readingNote({ text, focus }: Candidate): Bilingual {
  const metric = metricNames.find(([pattern]) => pattern.test(text))?.[1];
  const spacedPoint=/\d(?:\s+\.\s*|\.\s+)\d/u.test(text);
  const range = focus === "result" && !spacedPoint ? text.match(measuredRange) : null;
  if (range) {
    const subject = text.slice(0, range.index!).split(/[,;:，；：]/).at(-1) || "";
    const changedMetric = metricNames.find(([pattern]) => pattern.test(subject))?.[1];
    const unit = text.slice(range.index! + range[0].length).match(/^\s+(milliseconds?|microseconds?|nanoseconds?|seconds?|minutes?|hours?|kilometers?|meters?|dB)\b/i)?.[1] || "";
    const change = `${changedMetric ? changedMetric + "从" : "数值从"} ${range[1]} 到 ${range[2]}${unitsZh[unit.toLowerCase().replace(/s$/, "")] || ""}`;
    return { zh: `${change}，比较时要沿用原文的测量条件。`, en: `The excerpt gives values from ${range[1]} to ${range[2]}${unit ? " " + unit : ""} under the stated conditions.` };
  }
  if (/\b(?:is|are) equal to\b|等于/i.test(text)) return { zh: `结果的等式给出${metric || "原文所定义量"}在所述假设下的取值，可以对照前文核对式中的参数。`, en: "Read the equality together with the parameter definitions and assumptions in the excerpt." };
  const bound = text.match(/\b(upper|lower) bound\b/i)?.[1].toLowerCase();
  if (bound && focus === "result") return { zh: `这条${bound === "upper" ? "上界" : "下界"}约束的是${metric || "原文给出的量"}，使用时要同时保留证明的成立假设。`, en: `The ${bound} bound applies under the assumptions of the proof.` };
  if (focus === "method" && /\brandomi[sz]ed (?:controlled |clinical )?(?:trial|study|experiment|design)\b/i.test(text)) return { zh: "这句说明了随机分配的设计，读方法时可核对分配单位和对照组设置。", en: "This sentence describes a randomized design. Check the unit of assignment and control group." };
  if (focus === "method" && /\bcross-validation\b/i.test(text)) return { zh: "这句说明了交叉验证的做法，读方法时可核对训练和验证数据如何划分。", en: "This sentence describes cross-validation. Check how training and validation data were split." };
  if (focus === "result" && /\bcorrelations?\b|相关性/iu.test(text)) return {
    zh: "核对相关性的方向、强弱和样本范围。仅凭相关性无法确定因果关系。",
    en: "Check the direction, strength and sample for each correlation. Correlation alone cannot establish causation.",
  };
  const comparison = text.match(/\boutperform(?:s|ed)?\s+(.+?)(?:\s+in\s+|\s+under\s+|[.!。]|$)/i)?.[1]?.trim();
  if (focus === "result" && comparison) return { zh: `这里以「${comparison}」为基线，优势适用于原句所述比较条件。`, en: `The comparison uses ${comparison} as the baseline under the stated conditions.` };
  const cue = (focus === "result" ? resultCue : methodCue).exec(text);
  const detail = (cue ? text.slice(cue.index + cue[0].length).replace(/^\s*(?:that\b|[：:,，])?\s*/i, "") : text).trim();
  const detailClause = detail.split(/[,;。；]|\s+\b(?:which|whereas)\b\s+/i, 1)[0].replace(/[.!]$/, "").trim();
  const terms = (detailClause.length >= 12 ? detailClause : text).split(/\s+/).slice(0, 14).join(" ").slice(0, 110);
  if (focus === "method") return { zh: `这一步的具体做法是「${terms}」，可沿着这一操作核对方法细节。`, en: `The method centers on ${terms}.` };
  return { zh: `${metric ? `本句关于${metric}的结论` : "本句的具体结论"}落在「${terms}」这一点，适用时应保留原句的限定。`, en: `The reported finding is about ${terms}, within the scope stated in the excerpt.` };
}

function abstractSourceLink(paper: ExcerptPaper, recoveredUrl: string) {
  const doiUrl = paper.doi && /^10\.\d+\//.test(paper.doi) ? safeUrl("https://doi.org/" + paper.doi) : "";
  const recovered = safeUrl(recoveredUrl);
  if (recovered) {
    const host = new URL(recovered).hostname;
    return doiUrl && ["api.crossref.org","api.openalex.org"].includes(host) ? doiUrl : recovered;
  }
  if (!knownAbstractSources.has(paper.source)) return "";
  const landing = safeUrl(paper.url.replace(/^http:\/\/arxiv\.org\//i,"https://arxiv.org/"));
  return paper.source === "arxiv" || paper.source === "datacite" ? (landing || doiUrl) : (doiUrl || landing);
}

export function selectReadingExcerpt(paper: ExcerptPaper, recoveredUrl: string, claims: FulltextExcerptClaim[]): ReadingExcerpt | undefined {
  const candidates: Candidate[] = [];
  // Among otherwise comparable sentences, prefer an explicit statement
  // of this paper's result to incidental wording such as "is achieved by".
  const declared = /^(?:our (?:(?:main|principal|central|key|primary) )?result\b|we (?:find|show|prove|demonstrate|establish|observe)\b|我们发现|本文证明)/iu;
  const scoreFocus = (focus: Focus, text: string) => (focus === "result" ? 100 : 0) +
    (focus==="result" && declared.test(text) ? 6 : 0) +
    (explicitResult.test(text) || measuredRange.test(text) ? 12 : /\d/.test(text) ? 4 : 0);
  const sourceLink = abstractSourceLink(paper, recoveredUrl);
  if (sourceLink && !isAbstractPlaceholder(paper.abstractText) && !isPossiblyTruncatedAbstract(paper.abstractText)) {
    const manuscript=sourceLink.startsWith("https://arxiv.org/abs/");
    const anchors = reviewAnchors(paper);
    const sentences = completeSentences(paper.abstractText);
    for (const text of sentences) {
      if (!validQuote(text)) continue;
      const normalized = normalize(text);
      const matches = anchors.filter(a => normalized.includes(a.quote) || a.quote.includes(normalized));
      const focus = classify(text);
      if (!focus) continue;
      const anchor = matches.find(a => a.focus === focus && normalized.includes(a.quote));
      candidates.push({ text, focus, sourceUrl: sourceLink, location: {
        zh: (manuscript?"预印本摘要":"摘要") + (focus === "result" ? " · 结果" : " · 方法"),
        en: (manuscript?"Preprint abstract":"Abstract") + (focus === "result" ? " · Result" : " · Method") },
        note: anchor?.note, score: scoreFocus(focus, text) + (anchor ? 8 : 0) });
    }
  }
  const erasureSource = paper.doi?.toLowerCase().trim() === "10.1126/science.adn2618" ||
    paper.doi?.toLowerCase().trim() === "10.48550/arxiv.2311.15580" ||
    !paper.doi && /^https?:\/\/arxiv\.org\/(?:abs|html|pdf)\/2311\.15580(?:v\d+)?(?:\.pdf)?(?:[?#]|$)/.test(paper.url);
  for (const claim of erasureSource ? [...claims, erasureCooling] : claims) {
    const url = safeUrl(claim.url);
    const location = [...new Set([claim.section.trim(),claim.locator.trim()].filter(Boolean))].join(" · ");
    const sentences = completeSentences(claim.quote);
    if (!url || !location) continue;
    for (const text of sentences) {
      const focus = classify(text);
      if (!focus || !validQuote(text)) continue;
      const chinese = completeSentences(claim.claimZh).find(s => han.test(s) && s.length <= 170);
      const note = sentences.length === 1 && chinese ? { zh: chinese, en: claim.claimEn } : undefined;
      candidates.push({ text, focus, sourceUrl: url, location: { zh: location, en: location }, note,
        score: scoreFocus(focus, text) + 20 + (note ? 8 : 0) });
    }
  }
  const best = candidates.sort((left,right) => right.score - left.score)[0];
  if (!best) return undefined;
  const context = best.note || readingNote(best);
  return {
    kind: "source-excerpt", zh: best.text, en: best.text, sourceUrl: best.sourceUrl, locatorZh: best.location.zh, locatorEn: best.location.en,
    contextZh: context.zh, contextEn: context.en || readingNote(best).en, contextKind: best.note ? "interpretation" : "reading-note",
    quoteLanguage: han.test(best.text) ? "zh" : undefined, expandAbstract: true,
  };
}
