import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { depositedFigure, repositoryPaperFigures } from '../lib/repository-paper-figures.ts';
import { verifiedInstitutionReports, verifiedInstitutionalFigures } from '../lib/verified-institutional-figures.ts';

const parent='10.1063/5.0303064';
const si={id:31389460, doi:'10.60893/figshare.aip.31389460.v1', resource_doi:parent, title:'SI Figure 1',
  description:'Carbon 1s XPS scans', defined_type_name:'figure', authors:[{full_name:'Source author'}],
  license:{url:'https://creativecommons.org/licenses/by/4.0/'},
  files:[{id:62083615,name:'SI Figure 1.jpg',size:60805,mimetype:'image/jpeg',download_url:'https://ndownloader.figshare.com/files/62083615'}]};
test('deposited originals require exact parent DOI, figure number, rights and usable file',()=>{
  assert.equal(depositedFigure(si,parent).label,'S1');
  const main={...si,title:'Figure 1: Layout',files:[{...si.files[0],name:'Figure 1.jpg'}]};
  assert.equal(depositedFigure(main,parent).label,'1');
  for(const change of [{resource_doi:parent+'0'},{title:'Figure 1'},{is_embargoed:true},{license:{}},{authors:[]},
    {description:'Adapted from an earlier work'},{files:[...si.files,...si.files]},{files:[{...si.files[0],is_link_only:true}]},
    {files:[{...si.files[0],download_url:'https://example.org/photo.jpg'}]}])assert.equal(depositedFigure({...si,...change},parent),undefined);
});
test('publisher components preserve the PLOS main figure number and use the full-size publisher rendering',()=>{
  const doi='10.1371/journal.pone.0357786';
  const rec={...si,doi:doi+'.g001',resource_doi:doi,title:'Tri-graphene nanosheet precursor',files:[{...si.files[0],name:'pone.0357786.g001.tif',mimetype:'image/tiff'}]};
  assert.equal(depositedFigure(rec,doi).url,'https://journals.plos.org/plosone/article/figure/image?size=large&id='+doi+'.g001');
  assert.equal(depositedFigure({...rec,doi:doi+'.s004'},doi),undefined);
});
test('repository lookup filters by paper DOI, keeps partial successes and drops ambiguous numbers',async()=>{
  const records=[si,{...si,id:42,title:'Figure 2',files:[{...si.files[0],name:'Figure 2.jpg'}]}];
  const resolve=(rows)=>repositoryPaperFigures(parent,async value=>{
    const url=new URL(value);
    if(url.search){assert.equal(url.searchParams.get('resource_doi'),parent);return Response.json(rows);}
    const row=rows.find(row=>url.pathname.endsWith('/'+row.id));
    return row.id===42?new Response(null,{status:503}):Response.json(row);
  });
  assert.equal((await resolve(records)).figure.label,'S1');
  assert.equal((await resolve([...records,{...si,id:43,files:[{...si.files[0],id:44,download_url:'https://ndownloader.figshare.com/files/44'}]}])).figure,null);
});
test('institution reports keep separate report and journal numbers, real originals, and saved thumbnails',()=>{
  for(const record of verifiedInstitutionReports){
    const result=verifiedInstitutionalFigures(record.doi);
    const images=[result.figure,...result.moreFigures];
    assert.equal(images.length,record.reproductions.length);
    for(const [i,entry] of record.reproductions.entries()){
      assert.equal(images[i].label,entry.paperLabel);
      assert.ok(result.linkedFigures.some(link=>link.label===entry.paperLabel&&link.sourceUrl===images[i].sourceUrl));
      assert.ok(new URL(entry.original,record.report).protocol==='https:');
      const bytes=readFileSync(new URL('../public'+images[i].url,import.meta.url));
      assert.ok(bytes.length>10000);
      assert.ok(readFileSync(new URL('../public/brief-demo/thumbs/'+entry.bundled.replace(/\.[^.]+$/,'.webp'),import.meta.url)).length>1000);
    }
    if(record.doi==='10.1364/oe.536691')assert.deepEqual(record.reproductions.map(r=>[r.reportLabel,r.paperLabel]),[['1','4'],['2','6']]);
  }
});
