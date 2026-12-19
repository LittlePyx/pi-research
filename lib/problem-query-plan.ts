import type {TopicRule} from "./discovery/admission.ts";

export const PROBLEM_QUERY_POLICY = 'problem-horizons-v1';
export type ProblemQueries = { problemId: string; trackId: string; days: string; months: string; years: string; sharedWindows?: WindowKey[] };
const horizons = ['days', 'months', 'years'] as const;
type WindowKey=typeof horizons[number];

export function parseProblemQueries(value: unknown, expected?: { id: string; track_id: string }, original?:Record<WindowKey,string[]>): ProblemQueries | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const row = value as Record<string, unknown>;
  if (typeof row.problemId !== 'string' || !row.problemId || typeof row.trackId !== 'string' || !row.trackId) return undefined;
  if (expected && (row.problemId !== expected.id || row.trackId !== expected.track_id)) return undefined;
  const query = (key: string) => typeof row[key] === 'string' ? (row[key] as string).trim().replace(/\s+/g, ' ') : '';
  if (horizons.some(h => query(h).length < 8 || query(h).length > 320 || !/^[\x20-\x7e]+$/.test(query(h)))) return undefined;
  // Compute overlap BEFORE protecting the question's slots. The planner's
  // answer cannot mark its own question as a space query. Older saved plans
  // without this information keep their original question-only behavior.
  const sharedWindows=horizons.filter(h=>expected
    ? original?.[h]?.some(s=>s.trim().replace(/\s+/g," ").toLowerCase()===query(h).toLowerCase())
    : Array.isArray(row.sharedWindows) && row.sharedWindows.includes(h));
  return { problemId: row.problemId, trackId: row.trackId, days: query('days'), months: query('months'), years: query('years'),
    ...(sharedWindows.length?{sharedWindows}:{}) };
}

export function protectProblemQueries(queries: Record<'days'|'months'|'years', string[]>, problem: ProblemQueries | undefined, limit: number) {
  if (!problem) return queries;
  return Object.fromEntries(horizons.map(h => [h, [problem[h], ...queries[h].filter(q => q.toLowerCase() !== problem[h].toLowerCase())].slice(0, limit)])) as typeof queries;
}

export function problemSourceKey(problemId: string, horizon: string) {
  return `crossref:problem:${problemId}:${horizon}`;
}

// A matching query only unlocks the already bounded topic lookup. Never
// use the question string as a fallback label or mix groups across rules.
export function supplementTopics(rules:TopicRule[],problem:ProblemQueries|undefined,window:WindowKey) {
  if (!problem) return rules;
  if (!problem.problemId?.trim() || !problem.trackId?.trim() || !problem.sharedWindows?.includes(window))return [];
  const query=problem[window]?.toLowerCase();
  if (!query || !/^[a-z][a-z -]{6,218}[a-z]$/.test(query) ||
      /\b(?:not|no|exclude\w*|excluding|without|only|except|unlike|outside|before|after|more than|less than|at least|at most|password|api key|secret|token|email)\b/.test(query))return [];
  const text=" "+query.replace(/[ -]+/g," ")+" ";
  return rules.filter(rule=>{
    const groups=[rule.subject[0],rule.focus[0],...(rule.context?.length?[rule.context[0]]:[])];
    if(groups.some(term=>!term || !/^[a-z][a-z ]{1,44}$/.test(term)))return false;
    // Require non-overlapping phrases. The same mention cannot stand
    // for both an object and the outcome required for that object.
    let rest=text;
    for(const term of [...groups].sort((a,b)=>b.length-a.length)) {
      const marker=" "+term+" ";
      if(!rest.includes(marker))return false;
      rest=rest.replace(marker," | ");
    }
    return new Set(groups).size===groups.length;
  });
}
