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

test("only an uncached top-level navigation without credentials gets the local editing hint",()=>{
  const nav={"sec-fetch-dest":"document","sec-fetch-mode":"navigate"};
  const probe=(headers={},path="/",init={})=>{
    const url=new URL(path,origin);
    const req=new Request(url,{headers:{...nav,...headers}});
    const response=withEntryTime(new Response("ok",init),startEntryRead(req,url),req);
    return response.headers;
  };
  const opened=probe();
  assert.match(opened.get("server-timing"),/(?:^|, )pi-new(?:,|$)/);
  assert.equal(opened.get("cache-control"),"private, no-store");
  for(const headers of [
    {cookie:"pi_anonymous_workspace=remembered-browser-profile"},{cookie:"pi_workspace_account=linked"},
    {cookie:"pi_workspace_signed_out=1"},{cookie:"another=1"},{authorization:"private"},
    {"sec-fetch-mode":"cors"},{"sec-fetch-dest":"iframe"},{"sec-purpose":"prefetch"},{purpose:"prefetch"},
    {"oai-authenticated-user-id":"a","oai-authenticated-user-email":"a@example.test"}, {rsc:"1"},
  ])assert.doesNotMatch(probe(headers).get("server-timing")||"",/pi-new/);
  for(const path of ["/?lang=en","/api/spaces","/demo"])assert.doesNotMatch(probe({},path).get("server-timing")||"",/pi-new/);
  for(const init of [{status:503},{headers:{"set-cookie":"a=b; HttpOnly"}}])
    assert.doesNotMatch(probe({},"/",init).get("server-timing")||"",/pi-new/);
});
