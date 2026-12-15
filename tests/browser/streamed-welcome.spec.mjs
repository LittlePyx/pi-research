import {createServer} from "node:http";
import {test,expect} from "@playwright/test";

const emptyGuest={mode:"browser",signedIn:false,linked:false,differentWorkspace:false,spaceCount:0};

// Stop the actual HTML stream twice. The access response can arrive before
// either field, and the RSC payload can arrive much later than both fields.
for(const scenario of ["empty","changed","locked","slow framework","late style","pending"]) test("streamed welcome with a late form and "+scenario+" identity",async({page,baseURL})=>{
  const html=await (await page.request.get("/")).text();
  // Pause after the preview script but before the draft. An incomplete
  // welcome must not be mistaken for the fully interactive welcome.
  const pending=scenario==="pending";
  const first=pending ? html.indexOf('</script>',html.indexOf('id="pi-bootstrap-retry"'))+9
    : scenario==="late style" ? html.indexOf('<style data-pi-welcome')
    : html.indexOf('<main class="pi-workspace-welcome"');
  const end=html.indexOf("</main>",first)+7;
  expect(first).toBeGreaterThan(html.indexOf("pi-anonymous-workspace"));
  expect(end).toBeGreaterThan(first);
  const fields=Promise.withResolvers(),tail=Promise.withResolvers();
  const slower=scenario==="slow framework";
  let visits=0,checks=0,lists=0,framework=0,modules=0;
  const faults=[];
  const server=createServer(async(req,res)=>{
    try {
      if(req.url==="/"){
        visits++;
        res.writeHead(200,{"Content-Type":"text/html;charset=utf-8"});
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
        checks++;
        if(pending)await tail.promise;
        res.writeHead(200,{"Content-Type":"application/json"});
        res.end(JSON.stringify(scenario==="locked"?{...emptyGuest,mode:"locked"}:emptyGuest));
        return;
      }
      if(req.url==="/api/spaces"&&req.method==="GET"){
        lists++;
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
      if(slower&&url.pathname.includes("/framework-")){framework++;await tail.promise}
      if(slower&&url.pathname.includes("/rolldown-runtime-")){
        modules++;
        await new Promise(r=>setTimeout(r,350));
      }
      const asset=await page.request.get(url.href);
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
    await page.goto(origin,{waitUntil:"commit"});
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
    await expect.poll(()=>checks,{timeout:5200}).toBe(1);
    await expect.poll(()=>page.evaluate(()=>performance.getEntriesByName(location.origin+"/api/workspace-session").some(r=>r.responseEnd>0))).toBe(true);
    await page.evaluate(()=>new Promise(r=>setTimeout(r,360)));
    if(scenario==="changed")await page.evaluate(()=>localStorage.setItem("pi-anonymous-workspace","replaced-in-a-different-window"));
    fields.resolve();
    const input=page.locator("#pi-first-draft input"),question=page.locator("#pi-first-draft textarea");
    await question.waitFor({state:"attached"});
    if(slower)expect([framework,modules]).toEqual([1,1]);
    const editable=scenario==="empty"||scenario==="late style"||slower;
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
    tail.resolve();
    await expect(page.locator("#pi-create-space button[type=submit]")).toBeEnabled();
    await expect(page.getByRole("textbox",{name:"空间名称"})).toHaveValue("空白页测试");
    const live=page.getByRole("textbox",{name:/研究方向/});
    await expect(live).toHaveValue("公开样例\n数学");
    if(slower)expect(modules).toBe(1);
    expect(await live.evaluate(n=>[n===window.firstField,n===document.activeElement,n.selectionStart,n.selectionEnd])).toEqual([true,true,1,3]);
    expect({visits,checks,lists,faults}).toEqual({visits:1,checks:1,lists:1,faults:[]});
  } finally {
    fields.resolve();tail.resolve();
    server.closeAllConnections();server.close();
  }
});
