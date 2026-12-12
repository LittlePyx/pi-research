type ScanDay={day:string;scans:number;continuations:number;candidates:number;new_candidates:number;duplicates:number;reviewed:number;recommended:number;rejected:number};
type UsageDay={usage_date:string;requests:number;input_tokens:number;output_tokens:number};

// Both inputs use Beijing calendar labels. A failed scan or a scan that
// crosses midnight can incur usage on a date with no completed job.
export function summarizeOperations(scans:ScanDay[],usage:UsageDay[],weekStart:string) {
  const byDay=new Map(scans.map(row=>[row.day,row]));
  const bills=new Map(usage.map(row=>[row.usage_date,row]));
  const daily=[...new Set([...byDay.keys(),...bills.keys()])].sort().map(date=>{
    const row=byDay.get(date),bill=bills.get(date);
    const scans=row?.scans||0,continuations=row?.continuations||0;
    const inputTokens=bill?.input_tokens||0,outputTokens=bill?.output_tokens||0;
    return {date,scans,newSearches:scans-continuations,continuations,
      candidates:row?.candidates||0,newCandidates:row?.new_candidates||0,duplicatesAvoided:row?.duplicates||0,
      reviewed:row?.reviewed||0,recommended:row?.recommended||0,rejected:row?.rejected||0,
      requests:bill?.requests||0,inputTokens,outputTokens,tokens:inputTokens+outputTokens};
  });
  const sum=(days:typeof daily)=>{
    const totals={scans:0,newSearches:0,continuations:0,candidates:0,newCandidates:0,duplicatesAvoided:0,
      reviewed:0,recommended:0,rejected:0,requests:0,inputTokens:0,outputTokens:0,tokens:0};
    const fields=Object.keys(totals) as (keyof typeof totals)[];
    for(const day of days)for(const key of fields)totals[key]+=day[key];
    return totals;
  };
  return {daily,totals:sum(daily),week:sum(daily.filter(day=>day.date>=weekStart))};
}
