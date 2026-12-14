const sources:Record<string,[string,string]>={saved_abstract:['已存摘要','Saved abstract'],crossref:['Crossref','Crossref'],openalex:['OpenAlex','OpenAlex'],springer:['Springer','Springer'],datacite:['DataCite','DataCite'],arxiv:['arXiv','arXiv'],semantic_scholar:['Semantic Scholar','Semantic Scholar']};
const outcomes:Record<string,[string,string]>={not_found:['未返回匹配摘要','no matching abstract'],too_short:['内容不足','insufficient content'],placeholder:['只有占位说明','placeholder only'],rate_limited:['限流中','rate limited'],cooldown:['等待来源恢复','cooling down'],timeout:['请求超时','request timed out'],source_error:['暂不可访问','unavailable'],unknown:['结果未记录','result not recorded']};
Object.assign(outcomes, {
  superseded:['资料已更新，未覆盖','record changed, earlier result discarded'],
  publication_notice:['有撤回或更正公告','publication notice'],
  truncated:['摘要可能截断','possibly truncated'],legacy_truncated:['旧摘要可能截断','older abstract may be truncated'],
  ambiguous:['多个版本无法确认','ambiguous versions'],identity_mismatch:['论文信息不符','identity mismatch'],
  short_abstract:['仅有短摘要','short abstract'],found:['已取得摘要','abstract retrieved'],
  deferred:['待下轮补查','lookup deferred'],quota:['本日查询额度已用完','daily lookup limit reached'],
});
export function abstractRecoverySummary(value:string,locale:'zh'|'en'){
 let rows:Array<{source:string;outcome:string}>;
 try{const parsed=JSON.parse(value);if(!Array.isArray(parsed))return '';rows=parsed.map(row=>typeof row==='string'?{source:row,outcome:'unknown'}:row).filter(row=>row&&typeof row.source==='string'&&typeof row.outcome==='string')}catch{return ''}
 const index=locale==='zh'?0:1,result=new Map<string,string>();
 for(const row of rows){if(!Object.hasOwn(sources,row.source)||!Object.hasOwn(outcomes,row.outcome))continue;const name=sources[row.source][index];if(!result.has(name)||!['not_found','too_short','unknown'].includes(row.outcome))result.set(name,outcomes[row.outcome][index])}
 return [...result].map(([source,outcome])=>`${source}${locale==='zh'?'：':': '}${outcome}`).join(' · ');
}
