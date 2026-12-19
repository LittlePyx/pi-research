import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { build } from "esbuild";
import { Miniflare } from "miniflare";

// Keep the D1 binding identical across calls. The first request ends while
// its lookup is pending, as when a thumbnail disappears during navigation.
test("a cancelled lookup cannot retain the next request's I/O", {timeout: 20000}, async () => {
  const source = `
    import {runInWorkerScope} from './lib/worker-scope.ts';
    import {lookupFigures} from './lib/paper-figure-lookup.ts';
    import {fetchExternalSource, ExternalSourceCooldownError} from './lib/external-source-throttle.ts';
    import {schemaInitializer} from './lib/schema-initialization.ts';
    import {ensurePublicationVersions} from './lib/publication-versions.ts';

    const abandoned = new Promise(() => {});
    const attempts = {figure:0, source:0, schema:0, version:0};
    const db = {
      batch(){return ++attempts.version === 1 ? abandoned : Promise.resolve([])},
      prepare(sql){
        return {
          bind(){return this},
          async first(){
            if(sql.includes('paper_figure_resolutions')){
              if(++attempts.figure === 1) return abandoned;
              const result = {status:'available',figure:{label:'Figure 1',url:'https://example.org/1.png'}};
              return {result_json:JSON.stringify(result), expires_at:Date.now()+60000};
            }
            if(sql.includes('sqlite_master')) return ++attempts.schema === 1 ? abandoned : {name:'pi_schema_bootstrap'};
            if(sql.includes('pi_schema_bootstrap')) return {revision:'current'};
            if(sql.includes('external_source_throttles')) return {next_allowed_at:new Date(Date.now()+60000).toISOString(), last_status:429};
            throw Error('Unexpected read');
          },
          async run(){
            if(sql.includes('external_source_throttles')) return ++attempts.source === 1 ? abandoned : {meta:{changes:1}};
            throw Error('Unexpected write');
          }
        };
      }
    };
    const ensure = schemaInitializer(async () => {throw Error('Schema already initialized')});
    async function probe(){
      const a = await Promise.all([
        lookupFigures(db,null,null,'Sample','Contributor','https://example.org',true,false,false),
        fetchExternalSource('https://example.org',{}, {database:db,sourceKey:'test',maxInlineWaitMs:0})
          .then(()=>false,e=>e instanceof ExternalSourceCooldownError && e.lastStatus===429),
        ensure(db),
        ensurePublicationVersions(db)
      ]);
      return a[0].figure?.label==='Figure 1' && a[1];
    }
    export default {
      fetch(){
        return runInWorkerScope(async ()=>{
          const ready = await Promise.race([
            Promise.all([probe(),probe()]).then(results=>results.every(Boolean)),
            new Promise(resolve=>setTimeout(()=>resolve(false),250))
          ]);
          return Response.json({ready,attempts});
        });
      }
    };
  `;
  const { outputFiles } = await build({
    stdin: { contents: source, resolveDir: process.cwd() }, bundle: true,
    write: false, platform: "browser", external: ["node:async_hooks"], format: "esm", target: "es2022",
  });
  let outbound = 0;
  const worker = new Miniflare({
    cf: false, modules: true, script: outputFiles[0].text,
    compatibilityDate: "2026-05-15", compatibilityFlags: ["nodejs_compat"],
    outboundService: async () => { outbound++; return new Response(null, {status: 503}); },
  });
  const read = async () => {
    const response = await worker.dispatchFetch("https://example.org/lookup");
    assert.equal(response.status, 200);
    return response.json();
  };
  try {
    assert.deepEqual(await read(), {ready:false, attempts:{figure:1, source:1, schema:1, version:1}});
    assert.deepEqual(await read(), {ready:true, attempts:{figure:2, source:3, schema:2, version:2}});
    // Completed work remains reusable, while the durable provider cooldown
    // is still checked for every attempt. The test must not hit the network.
    assert.deepEqual(await read(), {ready:true, attempts:{figure:2, source:5, schema:2, version:2}});
    assert.equal(outbound, 0);
  } finally {
    await worker.dispose();
  }
});

test("a late PDF fallback cannot replace an available figure in memory or in D1", {timeout: 10000}, async () => {
  const { outputFiles } = await build({
    stdin: { contents: `
      export {runInWorkerScope as request} from './lib/worker-scope.ts';
      export {lookupFigures} from './lib/paper-figure-lookup.ts';
    `, resolveDir: process.cwd() },
    bundle: true, write: false, platform: "node", format: "esm", target: "es2022",
  });
  const { request, lookupFigures } = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));
  const sqlite = new DatabaseSync(":memory:");
  const legacy = {status:"source_only", figure:null, pdf:{url:"https://example.org/paper.pdf"}};
  const catalog = {status:"available", figure:{label:"Figure 2", url:"https://example.org/2.png"}};
  const firstRead = Promise.withResolvers();
  const resume = Promise.withResolvers();
  let reads = 0, writes = 0;
  const db = {prepare(sql) {
    return {bind(...args) {return {
      async first() {
        if (++reads === 1) {
          firstRead.resolve(args[0]);
          await resume.promise;
          return {result_json:JSON.stringify(legacy),expires_at:Date.now()+60000};
        }
        return sqlite.prepare(sql).get(...args);
      },
      async run() {const result = sqlite.prepare(sql).run(...args); writes++; return result;}
    };}};
  }};
  const lookup = gallery => request(() => lookupFigures(db,null,null,"Sample","","https://example.org",gallery,false,false));
  try {
    sqlite.exec("CREATE TABLE paper_figure_resolutions(lookup_key TEXT PRIMARY KEY,result_json TEXT,expires_at INTEGER)");
    const thumbnail = lookup(false);
    const key = await firstRead.promise;
    sqlite.prepare("INSERT INTO paper_figure_resolutions VALUES (?,?,?)").run(key,JSON.stringify(catalog),Date.now()+60000);
    assert.deepEqual(await lookup(true),catalog);
    resume.resolve();
    assert.deepEqual(await thumbnail,catalog);
    assert.deepEqual(await lookup(false),catalog);
    assert.equal(reads,2);
    assert.equal(writes,1);
    assert.deepEqual(JSON.parse(sqlite.prepare("SELECT result_json FROM paper_figure_resolutions").get().result_json),catalog);
  } finally {
    resume.resolve();
    sqlite.close();
  }
});
