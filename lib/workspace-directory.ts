type Tables={spaces:number;accounts:number;deletions:number};

// Opening the app requires the workspace directory, not the thumbnail,
// scheduler or research-route schema. Preserve first-run setup for a new DB.
// Read this on each request so account and soft-delete migrations take
// effect immediately. Never infer that a table is absent after a failed read.
async function directoryTables(db:D1Database) {
  const row=await db.prepare(
    "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_spaces') AS spaces, "+
    "EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='workspace_accounts') AS accounts, "+
    "EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='research_space_deletions') AS deletions"
  ).first<Tables>();
  if (!row || ![row.spaces,row.accounts,row.deletions].every(n=>n===0 || n===1)) throw Error("Workspace directory unavailable");
  return row;
}

export async function workspaceDirectory(db:D1Database,initialize:(db:D1Database)=>Promise<void>){
  let row=await directoryTables(db);
  if (!row.spaces) {
    await initialize(db);
    row=await directoryTables(db);
    if (!row.spaces) throw Error("Workspace directory not ready");
  }
  return {accounts:Boolean(row.accounts),deletions:Boolean(row.deletions)};
}

// Only fixed categories reach logs. Database errors and submitted values can
// contain private identifiers and must never be copied into responses.
export function workspaceUnavailable(operation:"initialize"|"session"|"account"|"spaces",error:unknown) {
  const detail=error instanceof Error?error.message:"";
  const reason=/different request|I\/O object/i.test(detail)?"request_context":
    /D1_|SQLITE_|database|no such table|no such column/i.test(detail)?"database":
    /abort|cancel/i.test(detail)?"interrupted":"unavailable";
  console.warn("Pi workspace access unavailable",{operation,reason});
  return Response.json({error:"Workspace access unavailable",code:"workspace_unavailable"},
    {status:503,headers:{"Cache-Control":"private, no-store","Retry-After":"1"}});
}
