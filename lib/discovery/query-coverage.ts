// Record discovery query outcomes for one invocation and window only.
// No URL, identifier, search terms or upstream error text leaves this file.
export const discoverySources = ["Crossref","OpenAlex","Semantic Scholar","arXiv","DataCite","Europe PMC","other"] as const;
type DiscoverySource = typeof discoverySources[number];
const reasons = ["completed","limited","timedOut","unavailable","quota","incomplete"] as const;
type Outcome = typeof reasons[number];
export type SourceQuery = {source:DiscoverySource; outcome:Outcome};
export type SourceCounts = {source:DiscoverySource} & Record<Outcome,number>;

function provider(key:string):DiscoverySource {
  if (key === "research-route:network" || key.startsWith("semantic_scholar:")) return "Semantic Scholar";
  if (key.startsWith("crossref:") || key.startsWith("research-route:")) return "Crossref";
  if (key.startsWith("openalex:")) return "OpenAlex";
  if (key.startsWith("arxiv:")) return "arXiv";
  if (key.startsWith("datacite:")) return "DataCite";
  if (key.startsWith("europe_pmc:")) return "Europe PMC";
  return "other";
}

function outcome(issue:unknown):Outcome {
  if (issue==null||issue==="") return "completed";
  const cause=issue as {name?:string;message?:string;status?:number;lastStatus?:number};
  if(cause.name==="SemanticScholarQuotaError")return "quota";
  if(cause.name==="SemanticScholarRateLimitError"||cause.status===429||cause.lastStatus===429)return "limited";
  if(cause.name==="TimeoutError"||cause.status===408||cause.status===504||cause.lastStatus===408||cause.lastStatus===504)return "timedOut";
  if (cause.status===503 || cause.lastStatus===503) return "unavailable";
  const error=typeof issue==="string"?issue:typeof cause.message==="string"?cause.message:"";
  if (!error) return "incomplete";
  if (/\brequest budget is exhausted for today\b/i.test(error)) return "quota";
  if (/\b(?:returned |HTTP |status )429\b|\brate[- ]limit(?:ed|ing)?\b/i.test(error)) return "limited";
  if (/\b(?:timed?[- ]?out|deadline reached|timeout(?:error)?|returned (?:408|504))\b/i.test(error)) return "timedOut";
  if (/\b(?:returned |HTTP |status )503\b/i.test(error)) return "unavailable";
  return "incomplete";
}

export function sourceQuery(sourceKey:string,error?:unknown):SourceQuery {
  return {source:provider(sourceKey),outcome:outcome(error)};
}

export function summarizeQueries(queries:SourceQuery[]) {
  const sources:SourceCounts[]=[];
  let failedQueries=0;
  for (const source of discoverySources) {
    const group=queries.filter(query=>query.source===source);
    if (!group.length) continue;
    const counts:SourceCounts={source,completed:0,limited:0,timedOut:0,unavailable:0,quota:0,incomplete:0};
    for (const query of group) counts[query.outcome]++;
    failedQueries+=group.length-counts.completed;
    sources.push(counts);
  }
  return {checkedQueries:queries.length,failedQueries,...(sources.length?{sources}:{})};
}

// Read older snapshots without adding information they never recorded.
// Reject inconsistent totals, unknown labels and duplicate sources.
export function validatedSources(value:unknown,total:unknown,failed:unknown):{sources?:SourceCounts[]} {
  if(!Array.isArray(value)||!value.length||value.length>discoverySources.length)return {};
  const sources:SourceCounts[]=[];
  let all=0,missing=0;
  for (const item of value) {
    if (!item||!discoverySources.includes(item.source)||sources.some(s=>s.source===item.source))return {};
    const counts:SourceCounts={source:item.source,completed:0,limited:0,timedOut:0,unavailable:0,quota:0,incomplete:0};
    for (const key of reasons) {
      if (key==="unavailable" && item[key]===undefined) continue;
      if (!Number.isSafeInteger(item[key])||item[key]<0||item[key]>10000) return {};
      counts[key]=item[key];
      all+=item[key];
      if (key!=="completed") missing+=item[key];
    }
    if(!reasons.some(key=>counts[key]))return {};
    sources.push(counts);
  }
  return all===total&&missing===failed?{sources}:{};
}
