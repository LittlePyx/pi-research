import {test} from "node:test";
import assert from "node:assert/strict";
import {startEntryRead, withEntryTime} from "../lib/entry-timing.ts";

const origin="https://app.example/";
function start(path,init) {
  const url=new URL(path,origin);
  return startEntryRead(new Request(url,init),url);
}
test("timings are limited to ordinary entry reads",()=>{
  for(const path of ["/","/api/spaces"]) {
    assert.equal(typeof start(path),"number");
    for(const headers of [
      {cookie:"pi_workspace_signed_out=1"}, {cookie:"pi_workspace_account=connected"},
      {"oai-authenticated-user-id":"example","oai-authenticated-user-email":"owner@example.org"},
      {authorization:"Bearer example"},{rsc:"1"},
    ])assert.equal(start(path,{headers}),undefined);
    assert.equal(start(path,{method:"POST"}),undefined);
  }
  for(const path of ["/?t=1","/api/spaces?spaceId=fake","/api/workspace-session","/api/paper-reading","/share/token","/demo"])
    assert.equal(start(path),undefined);
});
test("entry time is a coarse duration on the original stream without any new data channel",async()=>{
  const stream=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode("example"));c.close()}});
  const response=new Response(stream,{headers:{"Cache-Control":"private, no-store","Server-Timing":"gateway;dur=20"}});
  response.headers.append("Set-Cookie","session=a; HttpOnly");
  response.headers.append("Set-Cookie","second=b; HttpOnly");
  assert.equal(withEntryTime(response,undefined),response);
  assert.equal(response.headers.get("server-timing"),"gateway;dur=20");
  assert.equal(withEntryTime(response,performance.now()-37),response);
  assert.match(response.headers.get("server-timing"),/^gateway;dur=20, pi;dur=\d+0$/);
  assert.equal(response.headers.get("timing-allow-origin"),null);
  assert.equal(response.headers.get("cache-control"),"private, no-store");
  assert.deepEqual(response.headers.getSetCookie(),["session=a; HttpOnly","second=b; HttpOnly"]);
  assert.equal(response.body,stream);
  assert.equal(response.bodyUsed,false);
  assert.equal(await response.text(),"example");
  for(const status of [302,401,403,404,429,503]){
    const error=new Response(null,{status});
    assert.equal(withEntryTime(error,0),error);
    assert.equal(error.headers.get("server-timing"),null);
  }
  const immutable=await fetch("data:text/plain,immutable");
  assert.equal(withEntryTime(immutable,0),immutable);
  assert.equal(await immutable.text(),"immutable");
});
