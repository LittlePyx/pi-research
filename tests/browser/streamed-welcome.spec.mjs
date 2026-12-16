import {createServer} from "node:http";
import {test,expect} from "@playwright/test";

const emptyGuest={mode:"browser",signedIn:false,linked:false,differentWorkspace:false,spaceCount:0};

// Stop the actual HTML stream twice. The access response can arrive before
// either field, and the RSC payload can arrive much later than both fields.
for(const scenario of ["empty","changed","locked","stalled tail","slow framework","late style","pending","delayed fields","delayed modules","delayed modules changed","delayed switch","delayed rejection","return","return metered","return cleared"]) test("streamed welcome with a late form and "+scenario+" identity",async({page,baseURL})=>{
  const html=await (await page.request.get("/")).text();
  // Pause after the preview script but before the draft. An incomplete
  // welcome must not be mistaken for the fully interactive welcome.
  const returning=scenario.startsWith("return");
  const pending=scenario==="pending";
  const delayed=scenario.startsWith("delayed ");
  const allPending=scenario.startsWith("delayed modules");
  const changeOwner=scenario==="delayed switch" || scenario==="delayed modules changed";
  const draftCheck="0".repeat(32)+"."+"c".repeat(64);
  const first=pending ? html.indexOf('</script>',html.indexOf('id="pi-bootstrap-retry"'))+9
    : scenario==="late style" ? html.indexOf('<style data-pi-welcome')
    : html.indexOf('<main class="pi-workspace-welcome"');
  const end=html.indexOf("</main>",first)+7;
  expect(first).toBeGreaterThan(html.indexOf("pi-anonymous-workspace"));
  expect(end).toBeGreaterThan(first);
  const fields=Promise.withResolvers(),tail=Promise.withResolvers(),entry=Promise.withResolvers();
  const slower=scenario==="slow framework";
  let visits=0,checks=0,lists=0,framework=0,modules=0;
  const faults=[];
  const server=createServer(async(req,res)=>{
    try {
      if(req.url==="/"){
        visits++;
        res.writeHead(200,{"Content-Type":"text/html;charset=utf-8",...(delayed?{"Server-Timing":"pi-new","Cache-Control":"private, no-store"}:{})});
        res.write(html.slice(0,first));
        await fields.promise;
        res.write(html.slice(first,end));
        await tail.promise;
        res.end(html.slice(end));
        return;
      }
      if(req.url==="/api/workspace-session"&&req.method==="POST"){
        const body=[];for await(const part of req)body.push(part);
        const payload=JSON.parse(Buffer.concat(body).toString());
        expect(payload.action).toBe("initialize");
        if(returning)expect(payload.legacyWorkspaceId).toBe("local-previous-browser-id");
        checks++;
        if(delayed)expect(req.headers["x-pi-local-draft"]).toBe("1");
        if(pending||delayed)await tail.promise;
        res.writeHead(200,{"Content-Type":"application/json"});
        res.end(JSON.stringify(returning||scenario==="locked"||scenario==="delayed rejection" ? {...emptyGuest,mode:"locked"}
          : delayed ? {...emptyGuest,draftCheck} : emptyGuest));
        return;
      }
      if(req.url==="/api/spaces"&&req.method==="GET"){
        lists++;
        if(delayed)expect(req.headers["x-pi-draft-check"]).toBe(draftCheck);
        res.writeHead(200,{"Content-Type":"application/json"});
        res.end(JSON.stringify({spaces:[],deletedSpaces:[],modelConfigured:false}));
        return;
      }
      const url=new URL(req.url,baseURL);
      expect(url.origin).toBe(new URL(baseURL).origin);
      expect(req.method).toBe("GET");
      expect(url.pathname).not.toMatch(/^\/api\//);
      // Pause both the end of the document and another module. WebKit
      // can defer the runtime's load event until the document finishes.
      if(returning&&url.pathname.includes("/index-"))await entry.promise;
      if(slower&&url.pathname.includes("/framework-")){framework++;await tail.promise}
      if(slower&&url.pathname.includes("/rolldown-runtime-")){
        modules++;
        await new Promise(r=>setTimeout(r,350));
      }
      if(allPending&&url.pathname.endsWith(".js"))await tail.promise;
      const asset=await page.request.get(url.href,{maxRetries:1});
      res.writeHead(asset.status(),{"Content-Type":asset.headers()["content-type"]||"application/octet-stream"});
      res.end(await asset.body());
    } catch(e) {
      faults.push(e.message);
      if(!res.headersSent)res.writeHead(500);
      res.end();
    }
  });
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const origin="http://127.0.0.1:"+server.address().port;
  try {
    if(returning)await page.addInitScript(metered=>{
      localStorage.setItem("pi-anonymous-workspace","local-previous-browser-id");
      localStorage.setItem("pi-active-space","11111111-2222-4333-8444-555555555555");
      Object.defineProperty(navigator,"connection",{value:{saveData:metered,effectiveType:"4g",downlink:10}});
      window.accessAttempts=0;
      const request=window.fetch;
      window.fetch=function(input,...options){
        const url=new URL(input instanceof Request?input.url:input,location.href);
        if(url.pathname==="/api/workspace-session")window.accessAttempts++;
        return request.call(this,input,...options);
      };
    },scenario==="return metered");
    await page.goto(origin,{waitUntil:"commit"});
    if(returning){
      // The runtime has arrived, but both the rest of the document and
      // the main application are still pending. No early directory.
      await expect.poll(()=>page.evaluate(()=>performance.getEntriesByType("resource").some(
        r=>r.name.includes("/rolldown-runtime-")&&r.decodedBodySize>0))).toBe(true);
      fields.resolve();
      await page.locator("#pi-first-draft textarea").waitFor({state:"attached"});
      expect(await page.evaluate(()=>document.readyState)).toBe("loading");
      expect(checks).toBe(0);
      if(scenario==="return cleared")await page.evaluate(()=>localStorage.removeItem("pi-active-space"));
      tail.resolve();
      await expect.poll(()=>page.evaluate(()=>document.readyState)).toBe("interactive");
      if(scenario==="return"){
        await expect.poll(()=>checks).toBe(1);
        await expect.poll(()=>page.evaluate(()=>performance.getEntriesByName(location.origin+"/api/workspace-session").some(r=>r.responseEnd>0))).toBe(true);
      } else {
        // WebKit can suspend frames while a parser-inserted module is
        // deliberately held. Stay past the runtime grace period instead.
        await page.evaluate(()=>new Promise(r=>setTimeout(r,360)));
        expect(checks).toBe(0);
      }
      expect(await page.evaluate(()=>({
        attempts:window.accessAttempts,
        state:document.readyState,
        claimed:!!window.__piStartupClaimed,
      }))).toEqual({attempts:scenario==="return"?1:0,state:"interactive",claimed:false});
      await expect(page.getByRole("textbox")).toHaveCount(0);
      expect({visits,lists,faults}).toEqual({visits:1,lists:0,faults:[]});
      return;
    }
    if(pending){
      await expect(page.locator(".pi-welcome-heading h1")).toBeVisible();
      const link=page.locator('.pi-welcome-links a[href="/demo/brief"]');
      await expect(link).toBeVisible({timeout:1200});
      await expect(page.locator("#pi-first-draft")).toHaveCount(0);
      const start=await link.elementHandle();
      fields.resolve();
      await page.locator("#pi-first-draft textarea").waitFor({state:"attached"});
      await expect(link).toBeVisible({timeout:1200});
      expect(await start.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return el.isConnected && el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      })).toBe(true);
      expect(await page.evaluate(()=>document.readyState)).toBe("loading");
      await expect(page.getByRole("textbox")).toHaveCount(0);
      expect({visits,lists,faults}).toEqual({visits:1,lists:0,faults:[]});
      return;
    }
    if(!allPending)await expect.poll(()=>checks,{timeout:5200}).toBe(1);
    if(delayed){
      // The parser has the initializer, but neither the form nor the
      // identity response. Let the normal local-only deadline elapse.
      await page.evaluate(()=>new Promise(r=>setTimeout(r,1190)));
      await expect(page.locator("#pi-first-draft")).toHaveCount(0);
      if(changeOwner)await page.evaluate(()=>localStorage.setItem("pi-anonymous-workspace","another-local-browser-id"));
      fields.resolve();
      const input=page.locator("#pi-first-draft input"),question=page.locator("#pi-first-draft textarea");
      await question.waitFor({state:"attached"});
      expect(await page.evaluate(()=>document.readyState)).toBe("loading");
      if(changeOwner){
        await page.evaluate(()=>new Promise(r=>setTimeout(r,180)));
        await expect(question).toBeHidden();
        expect({checks,lists,faults}).toEqual({checks:allPending?0:1,lists:0,faults:[]});
        return;
      }
      await expect(input).toBeVisible({timeout:1600});
      await input.fill("分段抵达");
      await question.fill("公开样例");
      await question.press("Enter");
      await question.evaluate(n=>{window.firstField=n;n.setSelectionRange(1,3)});
      await expect(page.locator("form")).toHaveCount(0);
      expect({visits,checks,lists,faults}).toEqual({visits:1,checks:allPending?0:1,lists:0,faults:[]});
      if(allPending)expect(await page.evaluate(()=>localStorage.getItem("pi-anonymous-workspace"))).toBeNull();
      expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).not.toMatch(/分段抵达|公开样例/);
      tail.resolve();
      if(scenario==="delayed rejection"){
        await expect(question).toBeHidden();
        await expect(page.locator("#pi-create-space")).toHaveCount(0);
        expect({checks,lists,faults}).toEqual({checks:1,lists:0,faults:[]});
        return;
      }
      await expect(page.locator("#pi-create-space button[type=submit]")).toBeEnabled();
      await expect(page.getByRole("textbox",{name:"空间名称"})).toHaveValue("分段抵达");
      const live=page.getByRole("textbox",{name:/研究方向/});
      await expect(live).toHaveValue("公开样例\n");
      expect(await live.evaluate(n=>[n===window.firstField,n===document.activeElement,n.selectionStart,n.selectionEnd])).toEqual([true,true,1,3]);
      expect({visits,checks,lists,faults}).toEqual({visits:1,checks:1,lists:1,faults:[]});
      return;
    }
    await expect.poll(()=>page.evaluate(()=>performance.getEntriesByName(location.origin+"/api/workspace-session").some(r=>r.responseEnd>0))).toBe(true);
    await page.evaluate(()=>new Promise(r=>setTimeout(r,360)));
    if(scenario==="changed")await page.evaluate(()=>localStorage.setItem("pi-anonymous-workspace","replaced-in-a-different-window"));
    fields.resolve();
    const input=page.locator("#pi-first-draft input"),question=page.locator("#pi-first-draft textarea");
    await question.waitFor({state:"attached"});
    if(slower)expect([framework,modules]).toEqual([1,1]);
    const editable=scenario==="empty"||scenario==="stalled tail"||scenario==="late style"||slower;
    if(editable){
      await expect(input).toBeVisible();
      await input.fill("空白页测试");
      await question.fill("公开样例\n数学");
      await question.evaluate(n=>{window.firstField=n;n.setSelectionRange(1,3)});
    } else {
      await page.evaluate(()=>new Promise(r=>setTimeout(r,350)));
      await expect(input).toBeHidden();
      await expect(question).toBeHidden();
    }
    expect(await page.evaluate(()=>document.readyState)).toBe("loading");
    await expect(page.locator("#pi-create-space")).toHaveCount(0);
    expect({visits,checks,lists,faults}).toEqual({visits:1,checks:1,lists:0,faults:[]});
    if(!editable)return;
    if(scenario==="stalled tail"){
      // The connection stalls exactly after the fields. A user who has
      // started typing must still have a safe way to continue on a new page.
      const again=page.locator("#pi-first-draft button");
      await expect(again).toBeVisible({timeout:11300});
      await expect(again).toHaveText("带上文字重试");
      await expect(question).toHaveValue("公开样例\n数学");
      expect(await question.evaluate(n=>[n===document.activeElement,n.selectionStart,n.selectionEnd])).toEqual([true,1,3]);
      expect({visits,checks,lists,faults}).toEqual({visits:1,checks:1,lists:0,faults:[]});
    }
    tail.resolve();
    await expect(page.locator("#pi-create-space button[type=submit]")).toBeEnabled();
    await expect(page.getByRole("textbox",{name:"空间名称"})).toHaveValue("空白页测试");
    const live=page.getByRole("textbox",{name:/研究方向/});
    await expect(live).toHaveValue("公开样例\n数学");
    if(slower)expect(modules).toBe(1);
    expect(await live.evaluate(n=>[n===window.firstField,n===document.activeElement,n.selectionStart,n.selectionEnd])).toEqual([true,true,1,3]);
    expect({visits,checks,lists,faults}).toEqual({visits:1,checks:1,lists:1,faults:[]});
  } finally {
    fields.resolve();tail.resolve();entry.resolve();
    server.closeAllConnections();server.close();
  }
});
