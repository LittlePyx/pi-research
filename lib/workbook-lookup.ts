// A research question belongs in the read request body. Preserve canonical
// IDs as separate strings, including valid identifiers containing commas.
export function workbookLookup(
  input:{spaceId:string;trackId:string;mode:"selection"|"intent"|"eligibility";
    canonicalIds:string[];focus?:string;paperId?:string;workbookId?:string},
  signal:AbortSignal,
):[string,RequestInit] {
  return ["/api/research-workbook?lookup=1",{
    method:"POST",cache:"no-store",signal,
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({...input,action:"lookup"}),
  }];
}
