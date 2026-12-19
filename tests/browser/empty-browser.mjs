// Match the empty-browser response only when the client requested local
// typing. A delayed script can change which side starts initialization.
// Deliberate identity changes and missing-proof cases supply their own data.
export function emptyBrowserSession(request) {
  const session={mode:"browser", signedIn:false, linked:false, differentWorkspace:false, spaceCount:0};
  if (request.headers()["x-pi-local-draft"]!=="1") return session;
  return {...session, draftCheck:"a".repeat(32)+"."+"b".repeat(64)};
}
