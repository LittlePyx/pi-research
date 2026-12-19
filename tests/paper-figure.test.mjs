import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {editorialPaperFigure,figureDoi,verifiedPreprintFigures} from '../lib/editorial-paper-figure.ts';
import {figureDoiFromTitle} from '../lib/paper-figure.ts';
import {naturePaperFigures} from '../lib/nature-paper-figure.ts';
import {guideFigureLabels,guideFigureSource,guideOriginals} from '../lib/route-guide-figures.ts';
import {quantumWorkspaceRoutes} from '../lib/quantum-workspace.ts';
import {quantumEditorial,quantumPapers} from '../lib/quantum-experiment-preview.mjs';
import {quantumCommunicationPapers,quantumMemoryPapers,quantumTimingPapers} from '../lib/quantum-experiment-additions.mjs';
const built=await build({entryPoints:['lib/paper-figure.ts'],bundle:true,write:false,format:'cjs',platform:'node'});
const context={module:{exports:{}},exports:{},URL,TextDecoder,Uint8Array};
vm.runInNewContext(built.outputFiles[0].text,context);
const {dataCiteFigurePreprint,dataCiteFigureSearch,figureArxivId,arxivFigureResult,arxivPdfReference,arxivPdfSource,boundedFigureHtml,selectPaperFigures,MAX_PAPER_FIGURES}=context.module.exports;
const html='<meta name="citation_title" content="A real paper"><figure id="S1.F1"><img src="x1.png"><figcaption><span>Figure 1:</span> Source coding model.</figcaption></figure>';
const erasureDoi='10.1126/science.adn2618';
const erasureTitle='Erasure cooling, control, and hyperentanglement of motion in optical tweezers.';
const erasurePreprint='<title>Erasure-cooling, control, and hyper-entanglement of motion in optical tweezers</title>'+
 '<div id="watermark-tr">arXiv:2311.15580v3 [quant-ph]</div>'+
 '<figure id="S0.F1"><img src="2311.15580v3/fig1_v8.png"><figcaption>Figure 1: Scheme for erasure cooling and coherent manipulation.</figcaption></figure>'+
 '<figure id="S0.F4"><object type="image/svg+xml" data="2311.15580v3/fig4_v14.svg"></object><figcaption>Figure 4: Hyper-entanglement of motion and spin.</figcaption></figure>';
const pdfOnlyAbstract='<meta name="citation_title" content="A real paper"><meta name="citation_author" content="First Author">'+
 '<meta name="citation_arxiv_id" content="2401.54328"><meta property="og:url" content="https://arxiv.org/abs/2401.54328v2">'+
 '<div class="abs-license"><a href="http://creativecommons.org/licenses/by/4.0/">License</a></div>';
const apsDoi='10.1103/source-test';
const apsUrl='https://journals.aps.org/prresearch/abstract/'+apsDoi;
const apsVariant=(id,variant)=>({uuid:id,content_type:'image/png',size:45000,meta:{number:'1',variant},parent_meta:{doi:apsDoi}});
const apsLarge='11e11e11-2222-3333-4444-555555555555';
const apsThumb='00e00e00-2222-3333-4444-555555555555';

test('arXiv figure captions preserve a single source TeX value instead of flattened presentation math',()=>{
 const markup=html.replace('Source coding model.','Metacheck <math alttext="m_{1}"><semantics><msub><mi>m</mi><mn>1</mn></msub><annotation encoding="application/x-tex">m_{1}</annotation></semantics></math>.');
 const result=arxivFigureResult(markup,'2401.54328','A real paper',true);
 assert.equal(result.figure.caption,String.raw`Figure 1: Metacheck \(m_{1}\).`);
});

const transatlanticTitle='On the viability of transatlantic quantum entanglement distribution using combined satellite and stratospheric relay nodes';
const transatlanticDoi='10.1088/2058-9565/journal-metadata-fixture';
const dataCiteMatch=(overrides={})=>({
 id:'10.48550/arxiv.2606.09805',
 attributes:{
  titles:[{title:transatlanticTitle}],creators:[{name:'Mohammadi, Kimia'}],
  descriptions:[{description:'A study of satellite and stratospheric architectures.',descriptionType:'Abstract'}],
  ...overrides,
 },
});
const dataCiteResponse=(...records)=>({data:records,meta:{total:records.length}});

test('the transatlantic paper displays the original configurations and the relay overview',()=>{
 const result=verifiedPreprintFigures('10.1088/2058-9565/aec62d');
 assert.equal(result.figure.sourceUrl,'https://arxiv.org/html/2606.09805v1#S1.F1');
 assert.equal(result.figure.additionalUrls.length,7);
 assert.equal(result.moreFigures[0].label,'4');
 assert.equal(result.moreFigures[0].sourceUrl,'https://arxiv.org/html/2606.09805v1#S2.F4');
});

test('the Talcott paper uses the same original gallery for the journal DOI and arXiv',()=>{
 const result=editorialPaperFigure('10.1364/OPTICAQ.592786');
 assert.deepEqual(result,editorialPaperFigure(null,'https://arxiv.org/abs/2602.00253v2'));
 const [lead,...rest]=[result.figure,...result.moreFigures];
 assert.equal(lead.url,'https://arxiv.org/html/2602.00253v2/exp_concept_fig_final.png');
 assert.equal(lead.sourceUrl,'https://arxiv.org/html/2602.00253v2#S2.F1');
 assert.deepEqual(rest.map(item=>item.label),['2','3','4','5','6','7']);
 assert.equal(rest.find(item=>item.label==='5').sourceUrl,'https://arxiv.org/html/2602.00253v2#S2.F5');
 assert.equal(result.figure.version,'preprint');
});

test('the Fitzke gallery leads with published Figure 1 and preserves the source for Figure 8',()=>{
 const result=editorialPaperFigure('10.1103/PRXQuantum.3.020341');
 assert.deepEqual(result,editorialPaperFigure(null,'https://arxiv.org/abs/2110.13795v3'));
 assert.equal(result.figure.label,'1');
 assert.deepEqual(result.moreFigures.map(item=>item.label),['2','3','4','5','6','7','9']);
 assert.match(result.linkedFigures[0].sourceUrl,/PRXQuantum[.]3[.]020341#f8$/);
 for(const image of [result.figure,...result.moreFigures]){
  assert.equal(image.license,'by/4.0');
  assert.equal(image.version,'published');
  assert.match(image.sourceUrl,new RegExp('PRXQuantum[.]3[.]020341#f'+image.label+'$'));
  const png=readFileSync(new URL('../public'+image.url,import.meta.url));
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16),800);
 }
});

test('the DataCite search chooses a unique arXiv record using the exact title and first author',()=>{
 const resolve=(...records)=>dataCiteFigurePreprint(dataCiteResponse(...records),transatlanticDoi,transatlanticTitle,'Kimia Mohammadi');
 assert.equal(new URL(dataCiteFigureSearch(transatlanticTitle)).hostname,'api.datacite.org');
 assert.match(new URL(dataCiteFigureSearch(transatlanticTitle)).searchParams.get('query'),/ AND prefix:10.48550$/);
 const linked=(title)=>dataCiteMatch({titles:[{title}],relatedIdentifiers:[
  {relationType:'IsVersionOf',relatedIdentifierType:'DOI',relatedIdentifier:transatlanticDoi}
 ]});
 assert.match(new URL(dataCiteFigureSearch(transatlanticTitle,transatlanticDoi)).searchParams.get('query'),
  /relatedIdentifiers[.]relatedIdentifier:"10[.]1088\/2058-9565\/journal-metadata-fixture"/);
 const result=resolve(linked('Earlier preprint title'),{...dataCiteMatch(),id:'10.48550/arxiv.2606.09806'});
 assert.equal(result.id,'2606.09805');
 assert.equal(result.confirmed,true);
 assert.equal(resolve(linked('Earlier title'),{...linked('Another version'),id:'10.48550/arxiv.2606.09806'}),null);
 const conflict=dataCiteMatch({relatedIdentifiers:[transatlanticDoi,'10.1234/other'].map(relatedIdentifier=>({
   relationType:'IsVersionOf',relatedIdentifierType:'DOI',relatedIdentifier
 }))});
 assert.equal(resolve(conflict),null);
 assert.equal(resolve(conflict,dataCiteMatch()),null);
 const partial={...dataCiteResponse(dataCiteMatch()),meta:{total:2}};
 assert.equal(dataCiteFigurePreprint(partial,transatlanticDoi,transatlanticTitle,'Kimia Mohammadi'),null);
 assert.equal(resolve(dataCiteMatch()).id,'2606.09805');
 assert.equal(resolve(dataCiteMatch({creators:[{name:'K. Mohammadi'}]})).id,'2606.09805');
 assert.equal(resolve(dataCiteMatch({creators:[{name:'R. Mohammadi'}]})),null);
 assert.equal(resolve(dataCiteMatch({titles:[{title:'A very different paper'}]})),null);
 assert.equal(resolve(dataCiteMatch(),{...dataCiteMatch(),id:'10.48550/arxiv.2606.09806'}),null);
 assert.equal(resolve(dataCiteMatch({relatedIdentifiers:[{relationType:'IsVersionOf',relatedIdentifierType:'DOI',relatedIdentifier:'10.0000/other'}]})),null);
});

test('verified optics figures resolve for the journal and the matched preprint and ship with the app',()=>{
 const items=[
  ['10.1103/594z-74r2','2604.26791v1','S2.F1',['2','3']],
  ['10.1364/jocn.575396','2504.08927v2','S1.F1',['4']],
 ];
 for(const [doi,arxivId,anchor,extra] of items){
  const journal=editorialPaperFigure(doi);
  assert.deepEqual(editorialPaperFigure(null,'https://arxiv.org/abs/'+arxivId),journal);
  assert.equal(journal.figure.label,'1');
  assert.equal(journal.figure.sourceUrl,'https://arxiv.org/html/'+arxivId+'#'+anchor);
  assert.deepEqual(journal.moreFigures.map(x=>x.label),extra);
  for(const figure of [journal.figure,...journal.moreFigures]){
   assert.equal(figure.version,'preprint');
   assert.equal(figure.license,'by/4.0');
   for(const path of [figure.url,...figure.additionalUrls||[]]){
    const png=readFileSync(new URL('../public'+path,import.meta.url));
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.ok(png.readUInt32BE(16)>300);
   }
  }
 }
 const aps='https://journals.aps.org/prxquantum/abstract/10.1103/594z-74r2';
 assert.equal(figureDoi(null,aps),items[0][0]);
 assert.equal(editorialPaperFigure(null,aps).figure.url,'/brief-demo/chip-entanglement-1.png');
});
const apsFixture=(caption='Architecture of the source-coding apparatus.',credit=null,license=true)=>
 '<meta name="citation_author" content="First Author">'+(license?'<p class="usage-statement"><a href="https://creativecommons.org/licenses/by/4.0/">CC BY</a></p>':'')+
 '<script>window.APS = '+JSON.stringify({article:{id:apsDoi,figures:[{label:'1',xmlid:'f1',caption:{html:'<p>'+caption+'</p>'},credit,
  variants:[apsVariant(apsThumb,'thumbnail'),apsVariant(apsLarge,'large')]}]}})+'\n</script>';
test('figure identity accepts known arxiv paths and rejects lookalike hosts and injected identifiers',()=>{
 assert.equal(figureArxivId('https://arxiv.org/abs/2401.12345v2',null),'2401.12345v2');
 assert.equal(figureArxivId('', '10.48550/arXiv.2401.12345'),'2401.12345');
 for(const url of ['https://evil.test/arxiv.org/abs/2401.12345','https://arxiv.org.evil.test/abs/2401.12345','https://arxiv.org/abs/../../admin'])assert.equal(figureArxivId(url,null),'');
});
test('PDF-only arXiv fallback pins the licensed version and requires matching work metadata',()=>{
 const pdf=arxivPdfSource(pdfOnlyAbstract,'2401.54328','A real paper');
 assert.equal(pdf.url,'https://arxiv.org/pdf/2401.54328v2');
 assert.equal(pdf.figures.length,0);
 assert.equal(arxivPdfSource(pdfOnlyAbstract,'2401.54328v1','A real paper'),undefined);
 assert.equal(arxivPdfSource(pdfOnlyAbstract,'2401.54328','Different work'),undefined);
 assert.equal(arxivPdfSource(pdfOnlyAbstract,'2401.54328','Changed journal title',true,'F. Author, J. Jones')?.url,pdf.url);
 assert.equal(arxivPdfSource(pdfOnlyAbstract,'2401.54328','Changed journal title',false,'F. Author, J. Jones'),undefined);
 assert.equal(arxivPdfSource(pdfOnlyAbstract,'2401.54328','Changed journal title',true,'J. Other'),undefined);
 assert.equal(arxivPdfSource(pdfOnlyAbstract.replace('/by/','/by-nc-nd/'),'2401.54328','A real paper'),undefined);
 assert.equal(arxivPdfSource(pdfOnlyAbstract.replace('class="abs-license"','class="footer"'),'2401.54328','A real paper'),undefined);
 const restricted=pdfOnlyAbstract.replace('/by/','/by-nc-nd/');
 const reference=arxivPdfReference(restricted,'2401.54328','A real paper');
 assert.equal(reference.pdf.url,pdf.url);
 assert.equal(reference.reusable,false);
 assert.equal(arxivPdfReference(restricted,'2401.54328','Different work'),undefined);
});
test('figure lookup accepts hyphenation changes and keeps the cited arXiv version',()=>{
 const figures=arxivFigureResult(erasurePreprint,'2311.15580',erasureTitle);
 assert.equal(figures.figure.label,'1');
 assert.equal(figures.figure.sourceUrl,'https://arxiv.org/html/2311.15580v3#S0.F1');
 assert.equal(figures.moreFigures[0].url,'https://arxiv.org/html/2311.15580v3/fig4_v14.svg');
 assert.equal(figures.pdf,undefined);
 assert.equal(arxivFigureResult(erasurePreprint,'2311.15580',erasureTitle.replace('optical','magnetic')).status,'unavailable');
 assert.equal(arxivFigureResult(erasurePreprint,'2311.15580v2',erasureTitle).status,'unavailable');
 assert.equal(arxivFigureResult(erasurePreprint,'2311.15581',erasureTitle).status,'unavailable');
 const mismatchedImage=arxivFigureResult(erasurePreprint.replace('v3/fig1','v2/fig1'),'2311.15580',erasureTitle);
 assert.equal(mismatchedImage.figure.label,'4');
 assert.equal(mismatchedImage.linkedFigures[0].label,'1');
 const abstract=pdfOnlyAbstract.replace('A real paper','A spin-motion protocol');
 assert.ok(arxivPdfSource(abstract,'2401.54328','A spinmotion protocol'));
});
test('a renamed arXiv paper keeps its figures when the stored identifier and author still match',()=>{
 const source=html.replace('A real paper','A newer title')+
  '<div id="watermark-tr">arXiv:2401.12345v2 [quant-ph]</div><span class="ltx_personname">Maria Cole<sup>1</sup></span>';
 const find=(markup,id,author)=>arxivFigureResult(markup,id,'A real paper',false,author);
 assert.equal(find(source,'2401.12345','Maria Cole').figure.credit,'Maria Cole et al.');
 assert.equal(find(source,'2401.12345','M. Cole').figure.label,'1');
 assert.equal(find(source,'2401.12345','Cole, Maria, Smith, Jane').figure.label,'1');
 assert.equal(find(source,'2401.12345','Cole, Maya, Smith, Jane').status,'unavailable');
 assert.equal(find(source,'2401.12345','Maya Cole').status,'unavailable');
 assert.equal(find(source,'2401.12346','Maria Cole').status,'unavailable');
 assert.equal(find(source.replace('watermark-tr','unknown'),'2401.12345','Maria Cole').status,'unavailable');
});
test('lead figure requires matching paper title and a complete set of numbered panels',()=>{
 const find=(markup,title='A real paper')=>arxivFigureResult(markup,'2401.12345v2',title);
 const figure=find(html).figure;
 assert.equal(figure.url,'https://arxiv.org/html/2401.12345v2/x1.png');
 assert.equal(figure.sourceUrl,'https://arxiv.org/html/2401.12345v2#S1.F1');
 assert.equal(figure.caption,'Figure 1: Source coding model.');
 assert.equal(find(html.replace('x1.png','2401.12345v2/x1.png')).figure.url,figure.url);
 assert.equal(find(html,'Different paper').status,'unavailable');
 assert.equal(find(html.replace('Figure 1:','Figure 2:')).figure.label,'2');
 const compound=find(html.replace('<img src="x1.png">','<img src="x1.png"><img src="x2.png">'));
 assert.equal(compound.figure.additionalUrls.join(','),'https://arxiv.org/html/2401.12345v2/x2.png');
 const nested=find(html.replace('<img src="x1.png">','<figure><img src="x1.png"><figcaption>Panel a</figcaption></figure><figure><img src="x2.png"><figcaption>Panel b</figcaption></figure>'));
 assert.equal(nested.figure.caption,'Figure 1: Source coding model.');
 assert.equal(nested.figure.additionalUrls.join(','),'https://arxiv.org/html/2401.12345v2/x2.png');
 const later=html.replace('x1.png','x2.png').replace('Figure 1:','Figure 2:');
 assert.equal(find(html+later).moreFigures.map(item=>item.label).join(','),'2');
 const restricted=html.replace('Source coding model.','Map data © OpenStreetMap');
 const withRestricted=find(restricted+later);
 assert.equal(withRestricted.figure.label,'2');
 assert.equal(withRestricted.linkedFigures[0].sourceUrl,'https://arxiv.org/html/2401.12345v2#S1.F1');
 assert.equal(find(restricted).status,'source_only');
 assert.equal(find(html.replace('x1.png','https://elsewhere.test/x.png')+later).figure.label,'2');
 for(const src of ['https://evil.test/x.png','https://arxiv.org/html/2401.99999/x1.png','https://arxiv.org/html/2401.123450/x1.png','data:image/svg+xml,evil'])assert.equal(find(html.replace('x1.png',src)).status,'source_only');
});
test('hosted arXiv SVG objects render in image mode only for the same paper',()=>{
 const license='<a id="license-tr" href="https://info.arxiv.org/help/license/index.html">License: CC BY 4.0</a>';
 const svg=license+html.replace('<img src="x1.png">','<object type="image/svg+xml" data="x1.svg"></object>');
 const find=markup=>arxivFigureResult(markup,'2401.12345v2','A real paper');
 assert.equal(find(svg).figure.url,'https://arxiv.org/html/2401.12345v2/x1.svg');
 assert.equal(find(svg.replace(license,'')).figure.url,'https://arxiv.org/html/2401.12345v2/x1.svg');
 assert.equal(find(svg.replace('x1.svg','2401.12345v2/figures/x1.svg')).figure.url,'https://arxiv.org/html/2401.12345v2/figures/x1.svg');
 for(const invalid of [svg.replace('image/svg+xml','text/html'),svg.replace('x1.svg','x1.html'),
  svg.replace('x1.svg','https://elsewhere.test/x1.svg'),svg.replace('x1.svg','2401.99999/x1.svg')]){
   assert.equal(find(invalid).status,'source_only');
 }
});
test('inline LaTeXML figures preserve original shape and text as bounded CC BY images',()=>{
 const cc='<a id="license-tr">License: CC BY 4.0</a>';
 const svg='<svg class="ltx_picture" width="320" height="180" viewBox="0 0 320 180"><rect width="320" height="180"/><foreignObject width="120" height="80"><span>Protocol</span></foreignObject></svg>';
 const find=(license,figure)=>arxivFigureResult(license+html.replace('<img src="x1.png">',figure),'2401.12345v2','A real paper');
 const image=find(cc,svg).figure;
 assert.equal(image.label,'1');
 assert.equal(image.license,'by/4.0');
 assert.match(image.url,/^data:image\/svg\+xml,/);
 assert.match(decodeURIComponent(image.url),/<foreignObject[^>]*><span xmlns="http:\/\/www\.w3\.org\/1999\/xhtml">Protocol<\/span>/);
 for(const unfit of [
  svg.replace('<rect','<script>run()</script><rect'),
  svg.replace('<rect','<rect onclick="run()"'),
  svg.replace('<rect','<image href="https://other.test/x.png"/><rect'),
  svg.replace('Protocol','x'.repeat(100_000)),
 ])assert.equal(find(cc,unfit).status,'source_only');
 assert.equal(find('',svg).status,'source_only');
 const numbered=html.replace('<meta name="citation_title" content="A real paper">',
  '<title>A real paper</title><h1>A real paper<span class="ltx_pubnotes">Funded by this lab.</span></h1>');
 assert.equal(arxivFigureResult(cc+numbered,'2401.12345v2','A real paper').figure.label,'1');
});
test('uncurated preprints prioritize methods from the caption heading and retain paper figure numbers',()=>{
 const entry=(label,caption)=>'<figure id="figure-'+label+'"><img src="'+label.replace(/\W/g,'-')+'.png"><figcaption>'+label+': '+caption+'</figcaption></figure>';
 const figures='<h1>Generic imaging paper</h1>'+
  entry('Figure 1','Measurement results from the experimental setup.')+
  entry('Figure 2','Schematic of the imaging apparatus. The plots in Figure 1 use this device.')+
  entry('Supplementary Fig. S1','Instrument workflow.')+
  entry('Extended Data Fig. 1','Temperature distributions.');
 const result=arxivFigureResult(figures,'2502.01234','Generic imaging paper');
 assert.equal(result.figure.label,'2');
 assert.equal(result.moreFigures.map(item=>item.label).join(','),'1,S1,ED1');
 const fallback=arxivFigureResult(figures.replace('Schematic of the imaging apparatus.','Map data © OpenStreetMap.'),'2502.01234','Generic imaging paper');
 assert.equal(fallback.figure.label,'S1');
 assert.match(fallback.linkedFigures[0].sourceUrl,/#figure-Figure%202$/);
 const reproducible=arxivFigureResult('<h1>Generic imaging paper</h1>'+entry('Figure 1','Workflow for reproducible measurements.'),'2502.01234','Generic imaging paper');
 assert.equal(reproducible.figure.label,'1');
 const mixedFigures='<h1>Generic imaging paper</h1>'+
  entry('Figure 1','(a) Experimental setup. (b) Storage efficiency. (c) Schematic of the measurement protocol.')+
  entry('Figure 2','Schematic of the acquisition system.')+
  entry('Figure 3','Instrument workflow.');
 const methods=arxivFigureResult(mixedFigures,'2502.01234','Generic imaging paper');
 assert.equal(methods.figure.label,'1');
 assert.equal(methods.moreFigures.map(item=>item.label).join(','),'2,3');
});
test('large galleries keep later methods figures within the cap and honor an edited lead',()=>{
 const plots=Array.from({length:14},(_,index)=>({label:String(index+1),url:'https://example.test/'+index+'.png',caption:'Measurement results.'}));
 const apparatus={label:'15',url:'https://example.test/15.png',caption:'Experimental setup.'};
 const gallery=selectPaperFigures([...plots,apparatus]);
 assert.equal(gallery.figure,apparatus);
 assert.equal(gallery.moreFigures.length,MAX_PAPER_FIGURES-1);
 assert.equal(gallery.moreFigures[0],plots[0]);
 const edited=selectPaperFigures([...plots,apparatus],true);
 assert.equal(edited.figure,plots[0]);
 assert.ok(edited.moreFigures.includes(apparatus));
 assert.equal(selectPaperFigures([apparatus,apparatus,plots[0]]).moreFigures.length,1);
});
test('a missing asset is distinct from a verified full text without figures',()=>{
 const find=html=>arxivFigureResult(html,'2401.12345v2','A real paper').status;
 const article='<article class="ltx_document"><h1>A real paper</h1><section class="ltx_section">Text only.</section></article>';
 assert.equal(find(article),'no_figure');
 assert.equal(arxivFigureResult(article,'2401.12345v2','A real paper').sourceUrl,'https://arxiv.org/html/2401.12345v2');
 assert.equal(find(article.replace('Text only.','<img src="unidentified.png">')),'unavailable');
 assert.equal(find(article.replace('Text only.','<figure><figcaption>Figure 1</figcaption></figure>')),'unavailable');
 assert.equal(find('<h1>A real paper</h1>'),'unavailable');
});

const theoryTitle='How Much Entanglement Is Needed for Quantum Error Correction?';
const theoryDoi='10.1103/PhysRevLett.134.210602';
const theorySource='https://arxiv.org/html/2405.01332v2';
test('checked absence of figures is tied to the published DOI and verified preprint versions',()=>{
 const absence={status:'no_figure',figure:null,sourceUrl:theorySource};
 assert.deepEqual(editorialPaperFigure(theoryDoi),absence);
 assert.deepEqual(editorialPaperFigure(null,'https://arxiv.org/abs/2405.01332'),absence);
 assert.equal(editorialPaperFigure(null,'https://arxiv.org/abs/2405.01332v1').sourceUrl,'https://arxiv.org/html/2405.01332v1');
 assert.equal(editorialPaperFigure(null,'https://arxiv.org/abs/2405.01332v3'),null);
});
test('the quantum experiment additions preserve original assets or a direct source link',()=>{
 for(const paper of [...quantumCommunicationPapers,...quantumMemoryPapers,...quantumTimingPapers]){
  const {image,figureSource,publisherFigures}=quantumEditorial(paper.doi.toUpperCase());
  assert.equal([image,figureSource,publisherFigures].filter(Boolean).length,1,paper.doi);
  if(image){
   const png=readFileSync(new URL('../public/brief-demo/'+image.file,import.meta.url));
   assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
   assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[image.width,image.height]);
   assert.match(image.source,/^https:\/\/www\.nature\.com\/articles\/[^/]+\/figures\/\d+$/);
  }else if(publisherFigures){
   assert.deepEqual(publisherFigures.map(item=>item.label),['4','2','3']);
   for(const figure of publisherFigures){
    assert.equal(figure.license,'by-nc-nd/4.0');
    assert.match(figure.url,/^https:\/\/media\.springernature\.com\//);
    assert.match(figure.sourceUrl,new RegExp('/figures/'+figure.label+'$'));
   }
  }else{
   assert.match(figureSource,/^https:\/\/(?:www\.nature\.com|arxiv\.org|www\.repository\.cam\.ac\.uk)\//);
  }
 }
});
test('publisher figure discovery requires the canonical DOI, an open license and an author-owned asset',async()=>{
 const buildResult=await build({entryPoints:['lib/paper-publisher-figure.ts'],bundle:true,write:false,format:'cjs',platform:'node'});
 const context={module:{exports:{}},URLSearchParams,URL,Response,TextDecoder,Uint8Array};
 vm.runInNewContext(buildResult.outputFiles[0].text,context);
 const {openPublisherFigure,pmcCloudFigureMedia,publisherPaperFigure}=context.module.exports;
 const doi='10.1038/s41467-024-54691-3';
 const entry=(label,info)=>'<fig><label>Fig. '+label+'</label><caption><p>'+info+'</p></caption><graphic xlink:href="41467_2024_54691_Fig'+label+'_HTML.jpg"/></fig>';
 const base='<article><article-id pub-id-type="doi">'+doi+'</article-id><contrib contrib-type="author"><surname>Zhang</surname></contrib>'+
  '<license><license-p>https://creativecommons.org/licenses/by/4.0/</license-p></license>';
 const xml=base+'<body>'+entry(1,'Map data © OpenStreetMap')+entry(2,'Experimental setup')+'</body></article>';
 const expected=openPublisherFigure(xml,doi);
 assert.equal(expected.figure.label,'2');
 assert.match(expected.linkedFigures[0].sourceUrl,/\/figures\/1$/);
 assert.match(expected.figure.url,/41467_2024_54691_Fig2_HTML\.png$/);
 const gallery=openPublisherFigure(base+'<body>'+entry(1,'Architecture overview')+entry(2,'Experimental setup')+entry(3,'Measurement results')+'</body></article>',doi);
 assert.equal(gallery.figure.label,'1');
 assert.equal(gallery.moreFigures.map(item=>item.label).join(','),'2,3');
 const reordered=openPublisherFigure(base+'<body>'+entry(1,'Measurement results using the workflow')+
  entry(2,'Flow chart for the experiment').replace('<caption><p>','<caption><title>').replace('</p></caption>','</title><p>Results on the second day.</p></caption>')+
  entry(3,'Long-term results')+'</body></article>',doi);
 assert.equal(reordered.figure.label,'2');
 assert.equal(reordered.moreFigures.map(item=>item.label).join(','),'1,3');
 assert.equal(openPublisherFigure(base+'<body>'+entry(1,'Photo reproduced with permission')+'</body></article>',doi).status,'source_only');
 const restricted=openPublisherFigure(xml.replace('by/4.0','by-nc-nd/4.0'),doi);
 assert.equal(restricted.status,'source_only');
 assert.equal(restricted.figure,null);
 assert.equal(restricted.linkedFigures.map(item=>item.label).join(','),'1,2');
 assert.equal(openPublisherFigure(xml.replace(doi,'10.1038/s41467-024-54690-3'),doi).status,'unavailable');
 assert.equal(openPublisherFigure(base+'<body>'+entry(2,'Experimental setup').replace('41467_2024_54691_Fig2','41586_2024_7252_Fig2')+'</body></article>',doi).status,'unavailable');
 assert.equal(openPublisherFigure(base+'<body><p>Text only</p></body></article>',doi).status,'no_figure');
 assert.equal(openPublisherFigure(base+'<body><graphic xlink:href="unnumbered.png"/></body></article>',doi).status,'unavailable');
 const archiveDoi='10.7554/elife.12345';
 const archive=base.replace(doi,archiveDoi).replace(' contrib-type="author"','')+
  '<body><fig id="fig1"><label>Figure 1</label><caption>Dataset overview</caption><graphic xlink:href="overview.jpg">'+
  '<?cloudpmc-path blobs/abcd/1234567/a1b2/overview.jpg?></graphic></fig></body></article>';
 const archived=openPublisherFigure(archive,archiveDoi,'PMC1234567');
 assert.equal(archived.figure.url,'https://cdn.ncbi.nlm.nih.gov/pmc/blobs/abcd/1234567/a1b2/overview.jpg');
 assert.equal(archived.figure.sourceUrl,'https://pmc.ncbi.nlm.nih.gov/articles/PMC1234567/#fig1');
 assert.equal(openPublisherFigure(archive,archiveDoi,'PMC9999999').status,'unavailable');
 const hits=[];
 const result=await publisherPaperFigure(doi,async url=>{
  hits.push(url);
  if(hits.length===1)return Response.json({resultList:{result:[{doi:'10.1/other',pmcid:'PMC1'},{doi,pmcid:'PMC1234567'}]}});
  return new Response(xml,{headers:{'Content-Type':'application/xml'}});
 });
 assert.equal(result.figure.label,'2');
 assert.match(hits[1],/\/PMC1234567\/fullTextXML$/);
 const cloudMetadata={pmcid:'PMC1234567',doi:archiveDoi,version:1,is_pmc_openaccess:true,
  is_manuscript:false,is_retracted:false,media_urls:[
   's3://pmc-oa-opendata/PMC1234567.1/overview.jpg?md5=abcd',
   's3://pmc-oa-opendata/PMC7654321.1/other.jpg',
   's3://pmc-oa-opendata/PMC1234567.1/../foreign.jpg',
  ]};
 const cloudAssets=pmcCloudFigureMedia(cloudMetadata,archiveDoi,'PMC1234567');
 assert.equal(cloudAssets.size,1);
 assert.equal(pmcCloudFigureMedia({...cloudMetadata,is_retracted:true},archiveDoi,'PMC1234567'),null);
 assert.equal(pmcCloudFigureMedia({...cloudMetadata,doi:doi},archiveDoi,'PMC1234567'),null);
 const cloudResult=await publisherPaperFigure(archiveDoi,async url=>{
  if(url.includes('/search?'))return Response.json({resultList:{result:[{doi:archiveDoi,pmcid:'PMC1234567'}]}});
  if(url.endsWith('/fullTextXML'))return new Response(null,{status:503});
  if(url.endsWith('.json'))return new Response(JSON.stringify(cloudMetadata),{headers:{'Content-Type':'binary/octet-stream'}});
  assert.match(url,/pmc-oa-opendata.*PMC1234567[.]1[.]xml$/);
  return new Response(archive.replace(/<\?cloudpmc-path[^>]+>/,''),{headers:{'Content-Type':'binary/octet-stream'}});
 });
 assert.equal(cloudResult.figure.url,'https://pmc-oa-opendata.s3.amazonaws.com/PMC1234567.1/overview.jpg');
 assert.equal(cloudResult.figure.sourceUrl,archived.figure.sourceUrl);
 // The same article can be indexed only in a later archive version, with extensionless JATS hrefs.
 const versioned=await publisherPaperFigure(archiveDoi,async url=>{
  if(url.includes('/idconv/'))return Response.json({records:[{doi:archiveDoi,pmcid:'PMC1234567',
   versions:[{current:true,pmcid:'PMC1234567.2',doi:archiveDoi}]}]});
  if(url.endsWith('.2.json'))return Response.json({...cloudMetadata,version:2,media_urls:['s3://pmc-oa-opendata/PMC1234567.2/overview.jpg'],
   pdf_url:'s3://pmc-oa-opendata/PMC1234567.2/PMC1234567.2.pdf?md5=abc'});
  if(url.endsWith('.2.xml'))return new Response(archive.replace(/<\?cloudpmc-path[^>]+>/,'').replace('href="overview.jpg"','href="overview"'),
   {headers:{'Content-Type':'binary/octet-stream'}});
  return new Response(null,{status:503});
 });
 assert.equal(versioned.figure.url,'https://pmc-oa-opendata.s3.amazonaws.com/PMC1234567.2/overview.jpg');
 assert.equal(versioned.pdf.url,'https://pmc-oa-opendata.s3.amazonaws.com/PMC1234567.2/PMC1234567.2.pdf');
});
test('APS resolves the article, prefers full-size official artwork, and checks reuse per figure',async()=>{
 const compiled=await build({entryPoints:['lib/aps-paper-figure.ts'],bundle:true,write:false,format:'cjs',platform:'node'});
 const ctx={module:{exports:{}},URL,URLSearchParams,TextDecoder,Uint8Array};
 vm.runInNewContext(compiled.outputFiles[0].text,ctx);
 const {parseApsPaperFigures,apsPaperFigures}=ctx.module.exports;
 const result=parseApsPaperFigures(apsFixture(),apsUrl,apsDoi);
 assert.match(result.figure.url,new RegExp(apsLarge+'$'));
 const legacy=apsFixture().replace('"variant":"thumbnail"','"actual_dimensions":"100x100"')
  .replace('"variant":"large"','"actual_dimensions":"393x800"');
 assert.match(parseApsPaperFigures(legacy,apsUrl,apsDoi).figure.url,new RegExp(apsLarge+'$'));
 assert.equal(result.figure.sourceUrl,apsUrl+'#f1');
 assert.equal(result.figure.version,'published');
 assert.equal(result.pdf.figures[0].label,'1');
 assert.match(result.pdf.url,/^https:\/\/harvest\.aps\.org\//);
 for(const restricted of [apsFixture(undefined,'courtesy of another publisher'),apsFixture('Reproduced with permission.'),apsFixture(undefined,null,false)]){
  const denied=parseApsPaperFigures(restricted,apsUrl,apsDoi);
  assert.equal(denied.status,'source_only');
  assert.equal(denied.pdf,undefined);
 }
 assert.equal(parseApsPaperFigures(apsFixture(),apsUrl,'10.1103/different').status,'unavailable');
 const called=[];
 const lookedUp=await apsPaperFigures(apsDoi,'https://doi.org/'+apsDoi,async url=>{
  called.push(url);
  return called.length===1?new Response(null,{status:302,headers:{Location:apsUrl}}):new Response(apsFixture(),{headers:{'Content-Type':'text/html'}});
 });
 assert.equal(lookedUp.figure.url,result.figure.url);
 assert.equal(called[1],apsUrl);
 const badRedirect=await apsPaperFigures(apsDoi,'',async()=>new Response(null,{status:302,headers:{Location:'https://outside.test/'}}));
 assert.equal(badRedirect.status,'unavailable');
 const prxDoi='10.1103/prxquantum.3.020341';
 const canonical='https://journals.aps.org/prxquantum/abstract/10.1103/PRXQuantum.3.020341';
 const fromCatalog=await apsPaperFigures(prxDoi,'https://doi.org/'+prxDoi,async url=>{
  assert.equal(url,canonical);
  return new Response(apsFixture().replaceAll(apsDoi,prxDoi),{headers:{'Content-Type':'text/html'}});
 });
 assert.equal(fromCatalog.figure.sourceUrl,canonical+'#f1');
 assert.match(fromCatalog.figure.url,/PRXQuantum[.]3[.]020341\/deliverable\//);
 const concepts=selectPaperFigures([
  {label:'2',url:'https://example.test/2.png',caption:'Setup for four participants'},
  {label:'1',url:'https://example.test/1.png',caption:'The scheme for key distribution.'},
 ]);
 assert.equal(concepts.figure.label,'1');
});
test('oversized and non-HTML responses cannot become a figure document',async()=>{
 assert.equal(await boundedFigureHtml(new Response('x'.repeat(2_000_001),{headers:{'content-type':'text/html'}})),'');
 assert.equal(await boundedFigureHtml(new Response(html,{headers:{'content-type':'application/json'}})),'');
 assert.equal(await boundedFigureHtml(new Response(html,{headers:{'content-type':'text/html'}})),html);
});
test('Nature figure lookup requires the article DOI, figure rights and a matching image path',async()=>{
 const doi='10.1038/s41586-022-04986-6';
 const markup=`<meta name="citation_doi" content="${doi}"><meta name="dc.creator" content="Takeda, Kenta">
  <section data-title="Rights and permissions"><a href="https://creativecommons.org/licenses/by/4.0/">CC BY</a></section>
  <figure><figcaption>Fig. 1: Three-qubit device schematic.</figcaption>
  <img src="//media.springernature.com/lw685/springer-static/image/art%3A10.1038%2Fs41586-022-04986-6/MediaObjects/41586_2022_4986_Fig1_HTML.png"></figure>`;
 const find=(value)=>naturePaperFigures(doi,async()=>new Response(value,{headers:{'Content-Type':'text/html'}}));
 const found=await find(markup);
 assert.equal(found.figure.sourceUrl,'https://www.nature.com/articles/s41586-022-04986-6/figures/1');
 assert.match(found.figure.url,/\/lw1200\//);
 assert.equal((await find(markup.replace('/by/4.0','/by-nc/4.0'))).figure,null);
 assert.equal((await find(markup.replace('</figure>','<p>Adapted from a separate work.</p></figure>'))).figure,null);
 assert.equal((await find(markup.replace('_Fig1_HTML','_Fig2_HTML'))).figure,null);
});

test('Nature follows its anonymous access fallback and credits a group author',async()=>{
 const id='s41586-022-05434-1',doi='10.1038/'+id,article='https://www.nature.com/articles/'+id;
 const redirect='https://idp.nature.com/authorize?redirect_uri='+encodeURIComponent(article);
 const markup=`<meta name="citation_doi" content="${doi}">
  <a data-test="author-name" data-author-popup="group-1" href="#group-1">Google Quantum AI</a>
  <section data-title="Rights and permissions"><a href="https://creativecommons.org/licenses/by/4.0/">CC BY</a></section>
  <figure><figcaption>Fig. 1: Implementing surface code logical qubits.</figcaption>
  <img src="//media.springernature.com/lw685/springer-static/image/art%3A10.1038%2F${id}/MediaObjects/41586_2022_5434_Fig1_HTML.png"></figure>`;
 const urls=[];
 const result=await naturePaperFigures(doi,async url=>{
  urls.push(url);
  return url===article?Response.redirect(redirect,303):new Response(markup,{headers:{'Content-Type':'text/html'}});
 });
 assert.deepEqual(urls,[article,article+'?error=cookies_not_supported']);
 assert.equal(result.figure.credit,'Google Quantum AI');
 assert.equal(result.figure.license,'by/4.0');
 const rejected=await naturePaperFigures(doi,async url=>{
  assert.equal(url,article);
  return Response.redirect(redirect.replace('idp.nature.com','example.test'),303);
 });
 assert.equal(rejected.figure,null);
});

test('the APL time-bin network preview credits the source figure and links to the full diagram',()=>{
 const result=editorialPaperFigure('10.1063/5.0073040');
 assert.equal(result.figure.label,'1');
 assert.equal(result.figure.license,'by/4.0');
 assert.match(result.figure.caption,/部分/);
 assert.equal(result.linkedFigures[0].label,'1');
 assert.match(result.linkedFigures[0].sourceUrl,/fig1_357470444$/);
 assert.ok(readFileSync('public'+result.figure.url).length>10_000);
 assert.ok(readFileSync('public/brief-demo/thumbs/time-bin-wdm-entanglement-figure-1.webp').length>1_000);
});

test('verified Nature artwork and previews remain available when the publisher request is down',()=>{
 for(const [id,expected] of [['2201.08581',['1','2']],['2105.09890',['1','4']]]){
  const result=editorialPaperFigure(null,'https://arxiv.org/abs/'+id);
  const figures=[result.figure,...result.moreFigures];
  assert.deepEqual(figures.map(figure=>figure.label),expected);
  for(const figure of figures){
   assert.equal(figure.license,'by/4.0');
   assert.equal(figure.version,'published');
   assert.ok(readFileSync('public'+figure.url).length>10_000);
   assert.ok(readFileSync('public'+figure.url.replace('/brief-demo/','/brief-demo/thumbs/').replace(/\.png$/,'.webp')).length>1_000);
  }
 }
});

test('surface-code papers keep figure access across publisher and preprint records',()=>{
 for(const [journal,preprint,anchor] of [
  ['s41586-022-04566-8','2112.03708','Sx1.F1'],
  ['s41586-023-05782-6','2211.09116','S0.F1'],
 ]){
  const publisher=editorialPaperFigure(null,'https://www.nature.com/articles/'+journal);
  const source=editorialPaperFigure(null,'https://arxiv.org/abs/'+preprint);
  assert.deepEqual(publisher,source);
  assert.equal(source.status,'source_only');
  assert.equal(source.figure,null);
  assert.equal(source.linkedFigures[0].sourceUrl,'https://arxiv.org/html/'+preprint+'v1#'+anchor);
  assert.equal(source.linkedFigures.length,4);
 }
 const gallery=editorialPaperFigure(null,'https://arxiv.org/abs/2207.06431');
 assert.deepEqual(gallery,editorialPaperFigure('10.1038/s41586-022-05434-1'));
 const figures=[gallery.figure,...gallery.moreFigures];
 assert.deepEqual(figures.map(item=>item.label),['1','2','3','4']);
 for(const item of figures){
  assert.equal(item.credit,'Google Quantum AI · Nature 614, 676–681 (2023)');
  assert.equal(item.license,'by/4.0');
  assert.equal(new URL(item.sourceUrl).hash,'#Fig'+item.label);
  assert.equal(readFileSync('public'+item.url).toString('hex',0,8),'89504e470d0a1a0a');
  const preview='public'+item.url.replace('/brief-demo/','/brief-demo/thumbs/').replace(/\.png$/,'.webp');
  assert.equal(readFileSync(preview).toString('ascii',8,12),'WEBP');
 }
});

test('the Duan–Kimble paper leads with the published loading diagram and links to the adapted figure',()=>{
 const result=editorialPaperFigure(null,'https://arxiv.org/abs/2406.12201v1');
 assert.deepEqual(result,editorialPaperFigure('10.1103/PhysRevApplied.22.044013'));
 const figures=[result.figure,...result.moreFigures];
 assert.deepEqual(figures.map(item=>item.label),['2','3','4','5','6','7','8','9']);
 assert.deepEqual(figures.map(item=>new URL(item.sourceUrl).hash),['#page=2','#page=2','#page=3','#page=7','#page=8','#page=9','#page=9','#page=10']);
 for(const item of figures){
  assert.equal(item.version,'published');
  assert.equal(item.license,'by/4.0');
  assert.equal(readFileSync('public'+item.url).toString('hex',0,8),'89504e470d0a1a0a');
  const preview='public'+item.url.replace('/brief-demo/','/brief-demo/thumbs/').replace(/\.png$/,'.webp');
  assert.equal(readFileSync(preview).toString('ascii',8,12),'WEBP');
 }
 assert.equal(result.linkedFigures[0].label,'1');
 assert.match(result.linkedFigures[0].sourceUrl,/044013#page=2$/);
});

test('all three featured papers have saved originals tied to the correct figure or supplement',()=>{
 const papers=[
  [editorialPaperFigure('10.1364/OPTICA.606247'),['S2','S6'],'published'],
  [editorialPaperFigure(null,'https://arxiv.org/abs/2308.14385'),['1','3'],'preprint'],
  [editorialPaperFigure(null,'https://arxiv.org/abs/2610.03351'),['1','3'],'published'],
 ];
 for(const [result,labels,version] of papers){
  const figures=[result.figure,...result.moreFigures];
  assert.deepEqual(figures.map(figure=>figure.label),labels);
  for(const figure of figures){
   assert.equal(figure.version,version);
   assert.equal(figure.license,'by/4.0');
   for(const url of [figure.url,...figure.additionalUrls||[]]){
    assert.equal(readFileSync('public'+url).toString('hex',0,8),'89504e470d0a1a0a');
    assert.ok(readFileSync('public'+url.replace('/brief-demo/','/brief-demo/thumbs/').replace(/\.png$/,'.webp')).length>1_000);
   }
  }
 }
 assert.match(papers[0][0].figure.sourceUrl,/71530456#page=4$/);
 assert.equal(papers[1][0].figure.additionalUrls.length,1);
});

test('owned paper lookup gates external fetching, caches known images, and blocks foreign redirects',async()=>{
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(`CREATE TABLE research_spaces(id TEXT PRIMARY KEY,owner_user_id TEXT);CREATE TABLE monitored_papers(id TEXT PRIMARY KEY,space_id TEXT,title TEXT,url TEXT,doi TEXT);INSERT INTO research_spaces VALUES('s','owner');INSERT INTO monitored_papers VALUES('p','s','A real paper','https://arxiv.org/abs/2401.12345v2',NULL);INSERT INTO monitored_papers VALUES('p2','s','A real paper','https://arxiv.org/abs/2401.54321',NULL);`);
 const editorial=quantumPapers[0];
 const opticaTitle='High-dimensional Hong–Ou–Mandel interference of twisted photons in a photonic chip';
 const opticaDoi='10.1364/prj.601824';
 const timeTransferDoi='10.1364/oe.536691';
 const opticaPdf='https://opg.optica.org/viewmedia.cfm?URI=oe-32-25-43805&seq=0';
 const opticaFixture='10.1364/oe.fixture';
 for(const doi of [timeTransferDoi,opticaFixture,opticaFixture+'-closed',opticaFixture+'-wrong-host',opticaFixture+'-reachable',opticaFixture+'-deposited'])
  sqlite.prepare("INSERT INTO monitored_papers VALUES (?,'s','Time transfer',?,?)").run(doi,'https://doi.org/'+doi,doi);

 sqlite.prepare("INSERT INTO monitored_papers VALUES ('curated','s',?,?,?)").run(editorial.title,'https://doi.org/'+editorial.doi,editorial.doi);
 sqlite.prepare("INSERT INTO monitored_papers VALUES ('theory','s',?,?,?)").run(theoryTitle,'https://doi.org/'+theoryDoi,theoryDoi);
 sqlite.prepare("INSERT INTO monitored_papers VALUES ('text-only','s','A real paper','https://doi.org/10.1103/text-only-test','10.1103/text-only-test')").run();
 sqlite.prepare("INSERT INTO monitored_papers VALUES ('public-pdf','s',?,?,?)").run(
  opticaTitle,'https://doi.org/'+opticaDoi,opticaDoi,
 );
 sqlite.prepare("INSERT INTO monitored_papers VALUES ('ion-memory','s',?,?,?)").run(
  'Robust Quantum Memory in a Trapped-Ion Quantum Network Node',
  'https://doi.org/10.1103/PhysRevLett.130.090803','10.1103/PhysRevLett.130.090803',
 );
 const storedNaturePapers=[
  ["nature-memory","High-threshold and low-overhead fault-tolerant quantum memory","https://doi.org/10.1038/s41586-024-07107-7","10.1038/s41586-024-07107-7","fault-tolerant-quantum-memory","PMC10972743"],
  ["nature-atoms","A quantum processor based on coherent transport of entangled atom arrays","https://arxiv.org/abs/2112.03923v3","10.48550/arXiv.2112.03923","coherent-atom-array-transport","PMC9021024"],
 ];
 for(const [id,title,url,doi] of storedNaturePapers)sqlite.prepare("INSERT INTO monitored_papers VALUES (?,'s',?,?,?)").run(id,title,url,doi);
 sqlite.prepare("INSERT INTO monitored_papers VALUES ('cv-fibre','s',?,?,?)").run(
  'Long-distance continuous variable entanglement distribution over deployed fibre','https://arxiv.org/abs/2611.24411','10.48550/arXiv.2611.24411',
 );
 sqlite.prepare("INSERT INTO monitored_papers VALUES ('recover-gallery','s',?,?,?)").run(
  'A real paper','https://doi.org/10.48550/arXiv.2401.54322',null,
 );
 for(const [key,id] of [['manual-retry','54323'],['persistent-outage','54324']])
  sqlite.prepare("INSERT INTO monitored_papers VALUES (?,'s','A real paper',?,NULL)").run(key,'https://arxiv.org/abs/2401.'+id);
 sqlite.prepare("INSERT INTO monitored_papers VALUES ('journal','s','A real paper','https://doi.org/10.1103/floquet-test','10.1103/floquet-test')").run();
 sqlite.prepare("INSERT INTO monitored_papers VALUES ('journal-unlinked','s','A real paper','https://doi.org/10.1103/unlinked-test','10.1103/unlinked-test')").run();
 sqlite.prepare("INSERT INTO monitored_papers VALUES ('erasure-cooling','s',?,?,?)").run(erasureTitle,'https://doi.org/'+erasureDoi,erasureDoi);
 sqlite.prepare("INSERT INTO monitored_papers VALUES ('aps','s','A real paper',?,?)").run(apsUrl,apsDoi);
 sqlite.prepare("INSERT INTO monitored_papers VALUES ('pdf-only','s','A real paper',?,NULL)").run('https://arxiv.org/abs/2401.54328');
 sqlite.prepare("INSERT INTO monitored_papers VALUES ('pdf-during-outage','s','A real paper',?,NULL)").run('https://arxiv.org/abs/2401.54329');
 const hierarchyTitle='Hierarchical memories: Simulating quantum LDPC codes with local gates';
 for(const [id,url,doi] of [
  ['hierarchy-published','https://quantum-journal.org/papers/q-2025-05-05-1728/',null],
  ['hierarchy-preprint','https://arxiv.org/abs/2303.04798v1','10.48550/arxiv.2303.04798'],
  ['hierarchy-canonical','https://example.test/index',null],
 ])sqlite.prepare("INSERT INTO monitored_papers VALUES (?,'s',?,?,?)").run(id,hierarchyTitle,url,doi);
 sqlite.exec("ALTER TABLE monitored_papers ADD COLUMN canonical_id TEXT NOT NULL DEFAULT ''");
 sqlite.exec("UPDATE monitored_papers SET canonical_id='arxiv:2303.04798' WHERE id='hierarchy-canonical'");
 const metropolisDoi='10.1038/s41586-024-07308-0';
 sqlite.prepare("INSERT INTO monitored_papers VALUES ('metro-network','s',?,?,?,'')").run(
  'Creation of memory–memory entanglement in a metropolitan quantum network','https://doi.org/'+metropolisDoi,metropolisDoi,
 );
 sqlite.exec("ALTER TABLE monitored_papers ADD COLUMN authors TEXT NOT NULL DEFAULT ''");
 sqlite.prepare("UPDATE monitored_papers SET authors='B. Shi et al.' WHERE doi LIKE ?").run(opticaFixture+'%');
 sqlite.prepare("INSERT INTO monitored_papers (id,space_id,title,url,doi,authors) VALUES ('transatlantic','s',?,?,?,?)").run(
  transatlanticTitle,'https://doi.org/'+transatlanticDoi,transatlanticDoi,'Kimia Mohammadi, Paul J. Godin, Thomas Jennewein',
 );
 sqlite.exec(`CREATE TABLE paper_figure_resolutions(lookup_key TEXT PRIMARY KEY,result_json TEXT,expires_at INTEGER);
   CREATE TABLE paper_thumbnails(paper_key TEXT PRIMARY KEY,state TEXT,metadata_json TEXT,image BLOB,updated_at TEXT);
   INSERT INTO paper_thumbnails(paper_key,state,metadata_json,image) VALUES ('arxiv:2401.12345','ready','{"sourceUrl":"https://arxiv.org/html/2401.12345v2#F1","label":"1","credit":"Test author","license":"by/4.0"}',X'01');`);
 const testDb={prepare(sql){const statement=sqlite.prepare(sql);return {bind(...args){return {
  async first(){return statement.get(...args)||null},
  async all(){return {results:statement.all(...args)}},
  async run(){return {meta:statement.run(...args)}},
 }}}},async batch(statements){return Promise.all(statements.map(statement=>statement.run()))}};
 let calls=0,galleryCalls=0,manualCalls=0,outageCalls=0,opticaLookups=0;
 const result=await build({entryPoints:['app/api/paper-figure/route.ts'],bundle:true,write:false,format:'cjs',platform:'node',plugins:[{name:'services',setup(b){b.onResolve({filter:/db\/repository$/},()=>({path:'db',namespace:'mock'}));b.onResolve({filter:/external-source-throttle$/},()=>({path:'source',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:args.path==='db'?'export const getApiUser=r=>r.headers.has("x-user")?{userId:r.headers.get("x-user")}:null;export const getDatabase=()=>testDb;export const ensureSchema=async()=>{};':'export class ExternalSourceCooldownError extends Error {}; export const retryAfterMilliseconds=()=>2000; export const fetchExternalSource=(...args)=>testFetch(...args);'}))}}]});
 const ctx={module:{exports:{}},exports:{},testDb,URL,URLSearchParams,Response,AbortSignal,TextDecoder,TextEncoder,TypeError,crypto,Uint8Array,testFetch:async (url,init,options)=>{
  calls++;
  assert.ok(options.maxInlineWaitMs>=400,'figure requests can wait for normal provider spacing');
  assert.equal(init.redirect,'manual','the deployed Worker supports manual redirect validation');
  if(url==='https://link.aps.org/doi/10.1103/text-only-test')throw new TypeError('Publisher unavailable');
  if(url.startsWith('https://api.crossref.org/')&&decodeURIComponent(url).endsWith('10.1103/text-only-test'))
   return Response.json({message:{DOI:'10.1103/text-only-test',relation:{'has-preprint':[{'id-type':'doi',id:'10.48550/arxiv.2401.54330'}]}}});
  if(url==='https://arxiv.org/html/2401.54330')return new Response(
   '<div id="watermark-tr">arXiv:2401.54330v1</div><article class="ltx_document"><h1>A real paper</h1><section class="ltx_section">Text only.</section></article>',
   {headers:{'Content-Type':'text/html'}});
  if(url===apsUrl)return new Response(apsFixture(),{headers:{'Content-Type':'text/html'}});
  if(url==='https://harvest.aps.org/v2/journals/articles/'+apsDoi)return new Response('%PDF-1.7 fixture',{headers:{'Content-Type':'application/pdf'}});
  if(url==='https://arxiv.org/html/2309.00221v1')return new Response(
   '<title>A multinode quantum network over a metropolitan area</title><div id="watermark-tr">arXiv:2309.00221v1 [quant-ph]</div>'+
   '<figure id="S0.F1"><img src="setup.png"><figcaption>Figure 1: Network layout. Map data from Mapbox.</figcaption></figure>'+
   '<figure id="Sx1.F2"><img src="phase.png"><figcaption>Figure 2: Schematic of the phase stabilization apparatus.</figcaption></figure>',
   {headers:{'Content-Type':'text/html'}},
  );
  assert.ok(!(url.startsWith('https://api.crossref.org/')||url.startsWith('https://api.openalex.org/'))||
   !decodeURIComponent(url).includes(metropolisDoi),'known preprint uses the verified version directly');
  if(url.startsWith('https://api.crossref.org/')&&decodeURIComponent(url).endsWith(transatlanticDoi))
   return Response.json({message:{DOI:transatlanticDoi,relation:{}}});
  if(url.startsWith('https://api.openalex.org/')&&decodeURIComponent(url).includes(transatlanticDoi))
   return new Response(null,{status:404});
  if(url.startsWith('https://api.datacite.org/')&&new URL(url).searchParams.get('query')?.includes(transatlanticTitle))
   return Response.json(dataCiteResponse(dataCiteMatch()),{headers:{'Content-Type':'application/vnd.api+json'}});
  if(url==='https://arxiv.org/html/2606.09805')return new Response(
   '<title>'+transatlanticTitle+'</title><div id="watermark-tr">arXiv:2606.09805v1 [quant-ph]</div>'+
   '<figure id="S1.F1">'+Array.from({length:8},(_,index)=>'<figure><img src="panel-'+index+'.png"><figcaption>Panel '+index+'</figcaption></figure>').join('')+
   '<figcaption>Figure 1: Network architectures across the Atlantic.</figcaption></figure>',
   {headers:{'Content-Type':'text/html'}},
  );
  if(url.startsWith('https://www.ebi.ac.uk/'))return new Response(null,{status:503});
  if(url.startsWith('https://link.aps.org/')&&url.endsWith('130.090803'))return new Response(null,{status:503});
  if(url.startsWith('https://api.figshare.com/v2/articles')){
   const deposited={id:34,doi:'10.6084/m9.figshare.34',resource_doi:opticaFixture+'-deposited',defined_type_name:'figure',
    title:'Figure 3: Test setup',authors:[{full_name:'B. Shi'}],license:{url:'https://creativecommons.org/licenses/by/4.0/'},
    files:[{id:12,name:'Figure 3.png',mimetype:'image/png',size:900,download_url:'https://ndownloader.figshare.com/files/12'}]};
   if(url.endsWith('/34'))return Response.json(deposited);
   return Response.json(new URL(url).searchParams.get('resource_doi')===deposited.resource_doi?[deposited]:[]);
  }
  if(url===opticaPdf.replace('43805','43806'))return new Response('%PDF-1.7 fixture',{headers:{'Content-Type':'application/pdf'}});
  if(url===opticaPdf)return new Response('<html>Verification required</html>',{headers:{'Content-Type':'text/html'}});
  if(url.startsWith('https://api.crossref.org/')&&decodeURIComponent(url).includes(opticaFixture)){
   const doi=decodeURIComponent(url).split('/works/')[1];
   return Response.json({message:{DOI:doi,
    license:doi.endsWith('-closed')?[]:[{'content-version':'vor',URL:'https://doi.org/10.1364/OA_License_v2#VOR-OA'}],
    link:[{'content-version':'vor',URL:doi.endsWith('-wrong-host')?opticaPdf.replace('opg.optica.org','example.org'):doi.endsWith('-reachable')?opticaPdf.replace('43805','43806'):opticaPdf}]}});
  }
  if(url.startsWith('https://api.crossref.org/')&&decodeURIComponent(url).endsWith(opticaDoi)){
   opticaLookups++;
   return Response.json({message:{DOI:opticaDoi,relation:{'has-preprint':[{'id-type':'doi',id:'10.48550/arXiv.2401.54327'}]}}});
  }
  if(url.endsWith('54327'))return opticaLookups===1?new Response(null,{status:404}):
   new Response(html.replace('A real paper',opticaTitle),{headers:{'content-type':'text/html'}});
  if(url.startsWith('https://api.crossref.org/')&&decodeURIComponent(url).endsWith(erasureDoi))
   return Response.json({message:{DOI:erasureDoi,relation:{}}});
  if(url.startsWith('https://api.openalex.org/')&&decodeURIComponent(url).includes(erasureDoi))
   return Response.json({doi:'https://doi.org/'+erasureDoi,locations:[{landing_page_url:'http://arxiv.org/abs/2311.15580'}]});
  if(url==='https://arxiv.org/html/2311.15580')return new Response(erasurePreprint,{headers:{'Content-Type':'text/html'}});
  if(url.startsWith('https://api.crossref.org/'))return Response.json(url.includes('unlinked-test')
   ?{message:{DOI:'10.1103/unlinked-test',relation:{}}}
   :{message:{DOI:'10.1103/floquet-test',relation:{'has-preprint':[{'id-type':'doi',id:'10.48550/arXiv.2401.54325'}]}}});
  if(url.startsWith('https://api.openalex.org/'))return Response.json({doi:'https://doi.org/10.1103/unlinked-test',
   locations:[{landing_page_url:'http://arxiv.org/abs/2401.54326',pdf_url:'https://arxiv.org/pdf/2401.54326v2'}]});
  if(url==='https://arxiv.org/html/2401.54328')return new Response(null,{status:404});
  if(url==='https://arxiv.org/abs/2401.54328')return new Response(pdfOnlyAbstract,{headers:{'Content-Type':'text/html'}});
  if(url==='https://arxiv.org/pdf/2401.54328v2')return new Response('%PDF-1.7 fixture',{headers:{'Content-Type':'application/pdf'}});
  if(url==='https://arxiv.org/html/2401.54329')return new Response(null,{status:503});
  if(url==='https://arxiv.org/abs/2401.54329')return new Response(pdfOnlyAbstract.replaceAll('54328','54329'),{headers:{'Content-Type':'text/html'}});
  if(/^https:\/\/arxiv\.org\/abs\/2401\.5432[234]$/.test(url))return new Response(null,{status:404});
  if(url.includes('54321'))return new Response(null,{status:302,headers:{location:'https://evil.test/private'}});
  if(url.includes('54322')&&++galleryCalls===1)return new Response(null,{status:503});
  if(url.includes('54323')&&++manualCalls===1)return new Response(null,{status:503});
  if(url.includes('54324')){outageCalls++;return new Response(null,{status:503})}
  return new Response(html,{headers:{'content-type':'text/html'}});
 }};
 vm.runInNewContext(result.outputFiles[0].text,ctx);
 const request=(user,space='s',paper='p',gallery=false,retry=false)=>new Request('https://site/api/paper-figure?spaceId='+space+'&paperId='+paper+(gallery?'&gallery=1':'')+(retry?'&retry=1':''),{headers:user?{'x-user':user}:{}});
 const get=ctx.module.exports.GET;
 assert.equal((await get(request(null))).status,401);assert.equal((await get(request('other'))).status,404);assert.equal((await get(request('owner','other'))).status,404);assert.equal(calls,0);
 assert.deepEqual(await (await get(request('owner','s','theory',true,true))).json(),{status:'no_figure',figure:null,sourceUrl:theorySource});
 assert.equal(calls,0,'verified figure absence needs no source lookup');
 assert.equal((await get(request('other','s','curated'))).status,404);
 const curated=(await (await get(request('owner','s','curated'))).json()).figure;
 assert.equal(curated.url,'/brief-demo/'+editorial.image.file);
 assert.equal(curated.sourceUrl,editorial.image.source);
 assert.equal(curated.label,'1');
 for(const [id,,,,asset,pmc] of storedNaturePapers){
  const presentation=await (await get(request('owner','s',id))).json();
  assert.equal(presentation.status,'available');
  assert.equal(presentation.moreFigures.length,1);
  for(const [index,figure] of [presentation.figure,...presentation.moreFigures].entries()){
   const label=String(index+1);
   assert.equal(figure.license,'by/4.0');
   assert.equal(figure.url,'/brief-demo/'+asset+'-figure-'+label+'.png');
   assert.equal(figure.sourceUrl,'https://pmc.ncbi.nlm.nih.gov/articles/'+pmc+'/#Fig'+label);
   const png=readFileSync(new URL('../public'+figure.url,import.meta.url));
   assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
  }
 }
 assert.equal(calls,0,'a sourced local figure must not call arXiv');
 for(const id of ['hierarchy-published','hierarchy-preprint','hierarchy-canonical']){
  const hierarchy=await (await get(request('owner','s',id,true))).json();
  const artwork=[hierarchy.figure,...hierarchy.moreFigures];
  assert.deepEqual(artwork.map(item=>item.label),['1','2','6']);
  assert.deepEqual(artwork.map(item=>new URL(item.sourceUrl).hash),['#page=5','#page=7','#page=14']);
  for(const item of artwork){
   assert.equal(item.method,'pdf_crop');
   assert.equal(item.version,'published');
   assert.equal(item.license,'by/4.0');
   const png=readFileSync(new URL('../public'+item.url,import.meta.url));
   assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
  }
 }
 const fibre=await (await get(request('owner','s','cv-fibre'))).json();
 const fibreFigures=[fibre.figure,...fibre.moreFigures];
 assert.deepEqual(fibreFigures.map(item=>item.label),['1b','1c','2','3']);
 assert.ok(fibreFigures.every(item=>item.license==='by/4.0'&&item.version==='preprint'));
 assert.equal(fibre.linkedFigures[0].sourceUrl,'https://arxiv.org/html/2611.24411v1#S0.F1');
 for(const item of fibreFigures){
  const contents=readFileSync(new URL('../public'+item.url,import.meta.url));
  assert.ok(contents.length>1000);
  if(item.label==='3')assert.match(contents.toString('utf8').slice(0,400),/<svg\b/);
  else assert.equal(contents.toString('hex',0,8),'89504e470d0a1a0a');
 }
 assert.equal(calls,0);
 assert.ok((await (await get(request('owner'))).json()).figure);await get(request('owner'));assert.equal(calls,1);
 const freshWorker={...ctx,module:{exports:{}},exports:{}};
 vm.runInNewContext(result.outputFiles[0].text,freshWorker);
 const coldGet=freshWorker.module.exports.GET;
 assert.ok((await (await coldGet(request('owner'))).json()).figure);
 assert.equal(calls,1,'a new Worker reads the verified persisted resolution before calling a provider');
 const thumbnailRequest=request('owner');
 const thumbnailUrl=new URL(thumbnailRequest.url);thumbnailUrl.searchParams.set('thumbnail','1');
 const thumbnail=await (await coldGet(new Request(thumbnailUrl,thumbnailRequest))).json();
 assert.equal(thumbnail.figure.url,'/api/library-thumbnail?spaceId=s&paperId=p');
 assert.equal(calls,1,'today previews prefer saved bytes without opening the source again');
 assert.equal((await (await get(request('owner','s','p2'))).json()).status,'unavailable');assert.equal(calls,2);
 assert.equal((await (await get(request('owner','s','p2',true))).json()).status,'unavailable');
 assert.equal((await (await coldGet(request('owner','s','p2',true))).json()).status,'unavailable');
 assert.equal(calls,2,'a just-completed empty lookup is shared across the list and reading view');
 const read=async gallery=>(await get(request('owner','s','recover-gallery',gallery))).json();
 assert.equal((await read(false)).status,'unavailable');
 assert.equal((await read(false)).status,'unavailable');
 const [first,second]=await Promise.all([read(true),read(true)]);
 assert.equal(first.figure.url,'https://arxiv.org/html/2401.54322/x1.png');
 assert.deepEqual(second,first);
 assert.equal(galleryCalls,2);
 assert.equal(calls,5,'a failed HTML lookup also checks arXiv metadata, and concurrent gallery lookups share work');
 const detail=(paper,retry=false)=>get(request('owner','s',paper,true,retry)).then(response=>response.json());
 const beforeRetry=calls;
 assert.equal((await detail('p2',true)).status,'unavailable');
 assert.equal(calls,beforeRetry+1,'a user can check an empty lookup immediately');
 const now=Date.now();
 const later={...ctx,Date:class extends Date{static now(){return now+20_001}},module:{exports:{}},exports:{}};
 vm.runInNewContext(result.outputFiles[0].text,later);
 const expired=await later.module.exports.GET(request('owner','s','p2',true));
 assert.equal((await expired.json()).status,'unavailable');
 assert.equal(calls,beforeRetry+2,'a new worker can check again once the short miss expires');
 const transient=await detail('manual-retry');
 assert.equal(transient.status,'unavailable');
 assert.equal(transient.retryAfterMs,3000);
 const recovered=await Promise.all([detail('manual-retry',true),detail('manual-retry',true)]);
 assert.ok(recovered.every(item=>item.figure?.label==='1'));
 assert.equal(manualCalls,2);
 assert.equal((await detail('persistent-outage')).status,'unavailable');
 for(let attempt=0;attempt<4;attempt++)assert.equal((await detail('persistent-outage',true)).status,'unavailable');
 assert.equal(outageCalls,2,'repeated clicks share a failed retry until its cooldown expires');
 assert.match((await detail('journal')).figure.url,/2401\.54325\/x1\.png$/);
 assert.match((await detail('journal-unlinked')).figure.url,/2401\.54326\/x1\.png$/);
 const metro=await detail('metro-network');
 assert.equal(metro.figure.url,'https://arxiv.org/html/2309.00221v1/phase.png');
 assert.equal(metro.figure.version,'preprint');
 assert.deepEqual(metro.linkedFigures.map(({label,sourceUrl})=>[label,sourceUrl]),[['1','https://arxiv.org/html/2309.00221v1#S0.F1']]);
 const transatlantic=await detail('transatlantic');
 assert.equal(transatlantic.figure.label,'1');
 assert.equal(transatlantic.figure.sourceUrl,'https://arxiv.org/html/2606.09805v1#S1.F1');
 assert.equal(transatlantic.figure.additionalUrls.length,7);
 const erasure=await detail('erasure-cooling');
 assert.equal(erasure.figure.url,'https://arxiv.org/html/2311.15580v3/fig1_v8.png');
 assert.equal(erasure.figure.version,'preprint');
 assert.equal(erasure.moreFigures[0].sourceUrl,'https://arxiv.org/html/2311.15580v3#S0.F4');
 const beforeAps=calls;
 const aps=(await detail('aps'));
 assert.equal(aps.figure.version,'published');
 assert.equal(calls,beforeAps+1,'a usable official source does not query preprint metadata');
 const checked=await detail('text-only');
 assert.equal(checked.status,'no_figure');
 assert.equal(checked.sourceUrl,'https://arxiv.org/html/2401.54330v1');
 assert.equal(checked.retryAfterMs,3000);
 const pdfRequest=user=>new Request('https://site/api/paper-figure?spaceId=s&paperId=aps&pdf=1',{headers:{'x-user':user}});
 assert.equal((await get(pdfRequest('other'))).status,404);
 const pdf=await get(pdfRequest('owner'));
 assert.equal(pdf.status,200);
 assert.equal(pdf.headers.get('content-type'),'application/pdf');
 assert.match(await pdf.text(),/^%PDF-/);
 const openPdf=await detail('public-pdf');
 assert.equal(opticaLookups,1,'a known PDF link does not skip lookup for a displayable version');
 assert.equal(openPdf.status,'available');
 assert.equal(openPdf.sourceUrl,'https://www.researching.cn/ArticlePdf/m00072/2026/14/12/5262.pdf');
 assert.equal(openPdf.figure.sourceUrl,openPdf.sourceUrl+'#page=2');
 assert.equal(openPdf.figure.version,'published');
 assert.equal(openPdf.figure.method,'pdf_crop');
 assert.equal(openPdf.figure.license,undefined);
 assert.equal(openPdf.pdf,undefined);
 const crop=readFileSync(new URL('../public'+openPdf.figure.url,import.meta.url));
 assert.equal(crop.toString('hex',0,8),'89504e470d0a1a0a');
 assert.deepEqual([crop.readUInt32BE(16),crop.readUInt32BE(20)],[1368,963]);
 assert.deepEqual(openPdf.linkedFigures.map(item=>[item.label,item.sourceUrl]),['4','5','6'].map((page,index)=>[String(index+2),openPdf.sourceUrl+'#page='+page]));
 assert.match((await detail('public-pdf',true)).figure.url,/2401\.54327\/x1\.png$/);
 assert.equal(opticaLookups,2,'a verified hosted image outranks the local PDF crop');
 const ion=await detail('ion-memory');
 assert.equal(ion.figure.version,'preprint');
 assert.equal(ion.figure.sourceUrl,'https://arxiv.org/html/2210.11447v2#S0.F1');
 assert.deepEqual([ion.figure.url,...ion.figure.additionalUrls].map(url=>new URL(url).pathname),[
  '/html/2210.11447v2/ca-photon-paper-figure0.svg','/html/2210.11447v2/ca-photon-paper-figure1.svg',
 ]);
 assert.deepEqual(ion.moreFigures.map(item=>item.label),['2','3','4']);
 assert.equal(ion.pdf,undefined);
 const pdfOnly=await detail('pdf-only');
 assert.equal(pdfOnly.sourceNote,'public_pdf');
 assert.equal(pdfOnly.pdf.url,'https://arxiv.org/pdf/2401.54328v2');
 const preview=readFileSync(new URL('../public/brief-demo/thumbs/caldwell-time-transfer-figure-1b.webp',import.meta.url));
 const original=readFileSync(new URL('../public/brief-demo/caldwell-time-transfer-figure-1b.png',import.meta.url));
 sqlite.prepare("INSERT INTO paper_thumbnails(paper_key,state,metadata_json) VALUES(?,'ready','{}')")
  .run(JSON.stringify(['pdf-thumbnail','s','arxiv:2401.54328']));
 const writeCrop=(user,pdfSource=pdfOnly.pdf.url,pdfRevision)=>ctx.module.exports.POST(new Request(
  'https://site/api/paper-figure?'+new URLSearchParams({spaceId:'s',paperId:'pdf-only',label:'1',page:'1',thumbBytes:String(preview.length),pdfSource,...(pdfRevision?{pdfRevision}:{})}),
  {method:'POST',headers:{'x-user':user,Origin:'https://site','Content-Type':'application/octet-stream'},body:Buffer.concat([preview,original])},
 ));
 assert.equal((await writeCrop('other')).status,404);
 assert.equal((await writeCrop('owner','https://example.test/incorrect.pdf')).status,409);
 const stale=await writeCrop('owner',pdfOnly.pdf.url,'b'.repeat(64));
 assert.equal(stale.status,409,'same URL but different catalogue');
 assert.match(stale.headers.get('cache-control'),/private, no-store/);
 assert.deepEqual(await stale.json(),{code:'source_changed'});
 assert.equal((await writeCrop('owner')).status,204);
 assert.equal((await writeCrop('owner')).status,204,'revisiting a saved PDF is idempotent');
 const beforeSavedRead=calls;
 const saved=await (await coldGet(request('owner','s','pdf-only',true))).json();
 assert.equal(saved.figure.url,'/api/library-thumbnail?spaceId=s&paperId=pdf-only&variant=pdf');
 assert.equal(saved.figure.sourceUrl,pdfOnly.pdf.url+'#page=1');
 const previewUrl=new URL(request('owner','s','pdf-only').url);previewUrl.searchParams.set('thumbnail','1');
 const savedPreview=await (await coldGet(new Request(previewUrl,{headers:{'x-user':'owner'}}))).json();
 assert.equal(savedPreview.figure.url,'/api/library-thumbnail?spaceId=s&paperId=pdf-only');
 assert.equal(savedPreview.figure.originalUrl,saved.figure.url);
 assert.equal(calls,beforeSavedRead,'another worker reuses the saved crop and preview without fetching the PDF');
 const pdfDuringOutage=await detail('pdf-during-outage');
 assert.equal(pdfDuringOutage.pdf.url,'https://arxiv.org/pdf/2401.54329v2');
 const downloaded=await get(new Request('https://site/api/paper-figure?spaceId=s&paperId=pdf-only&pdf=1',{headers:{'x-user':'owner'}}));
 assert.equal(downloaded.status,200);
 assert.match(await downloaded.text(),/^%PDF-/);
 const timeTransfer=await (await get(request('owner','s',timeTransferDoi,true))).json();
 assert.equal(timeTransfer.status,'available');
 assert.deepEqual([timeTransfer.figure,...timeTransfer.moreFigures].map(fig=>[fig.label,fig.license]),[['4','optica-vor-oa'],['6','optica-vor-oa']]);
 assert.equal(timeTransfer.sourceUrl,opticaPdf);
 assert.deepEqual(timeTransfer.linkedFigures.map(item=>[item.label,new URL(item.sourceUrl).hash]),
  ['3','4','6','6','8','8'].map((page,i)=>[String(i+1),'#page='+page]));
 const generic=await (await get(request('owner','s',opticaFixture,true))).json();
 assert.equal(generic.sourceNote,'public_pdf');
 assert.equal(generic.sourceUrl,opticaPdf);
 assert.equal(generic.pdf,undefined);
 const accessible=await (await get(request('owner','s',opticaFixture+'-reachable',true))).json();
 assert.equal(accessible.pdf.license,'optica-vor-oa');
 assert.equal(accessible.pdf.url,opticaPdf.replace('43805','43806'));
 const file=await get(new Request(request('owner','s',opticaFixture+'-reachable').url+'&pdf=1',{headers:{'x-user':'owner'}}));
 assert.equal(file.status,200);
 assert.match(await file.text(),/^%PDF-/);
 const deposited=await (await get(request('owner','s',opticaFixture+'-deposited',true))).json();
 assert.equal(deposited.figure.label,'3');
 assert.equal(deposited.figure.url,'https://ndownloader.figshare.com/files/12');
 for(const suffix of ['-closed','-wrong-host']){
  const other=await (await get(request('owner','s',opticaFixture+suffix,true))).json();
  assert.notEqual(other.sourceNote,'public_pdf');
 }
 sqlite.close();
});

test('reading guides cover each cited figure in both languages across the seeded routes',()=>{
  assert.deepEqual(guideFigureLabels('图 2A、图 2B–D 和图 3–5'),['2','3','4','5']);
  assert.deepEqual(guideFigureLabels('Figs. 2–4 and Supplementary Fig. S2'),['2','3','4','S2']);
  assert.deepEqual(guideFigureLabels('图 1 看 129 公里和 119 公里'),['1']);
  for(const route of quantumWorkspaceRoutes){
    let cited=0;
    for(const paper of route.papers){
      const labels=guideFigureLabels(paper.focus);
      assert.deepEqual(guideFigureLabels(paper.focusEn),labels,paper.title);
      const entry=editorialPaperFigure(paper.doi);
      for(const label of labels){
        cited++;
        const original=guideOriginals(entry).find(item=>item.label===label);
        if(original?.url.startsWith('/brief-demo/')){
          assert.ok(readFileSync(new URL('../public'+original.url,import.meta.url)).length>1000,paper.title+' Figure '+label);
        }else{
          const link=original?.sourceUrl||guideFigureSource(label,paper.doi,'https://doi.org/'+paper.doi,entry?.linkedFigures?.find(item=>item.label===label));
          assert.match(link,/\/figures\/\d+$|#(?:[A-Za-z0-9_]\S*)$/i,paper.title+' Figure '+label);
        }
      }
    }
    assert.ok(cited>=2,route.titleEn);
  }
});

test('Crossref identifies the licensed published PDF across publisher platforms',async()=>{
 const {registeredPublicationPdf}=await import('../lib/registered-publication-pdf.ts');
 for(const [doi,primary,url] of [
  ['10.3762/bjnano.14.92','https://www.beilstein-journals.org/bjnano/articles/14/92','https://www.beilstein-journals.org/bjnano/content/pdf/2190-4286-14-92.pdf'],
  ['10.1088/1367-2630/adc0b4','https://iopscience.iop.org/article/10.1088/1367-2630/adc0b4','https://iopscience.iop.org/article/10.1088/1367-2630/adc0b4/pdf'],
 ]){
  const work={DOI:doi,resource:{primary:{URL:primary}},license:[{'content-version':'vor',URL:'https://creativecommons.org/licenses/by/4.0/'}],
   link:[{'content-version':'vor','content-type':'application/pdf',URL:url}]};
  assert.equal(registeredPublicationPdf(doi,work,'A. Smith').url,url);
  for(const patch of [{DOI:doi+'0'},{license:[]},{license:[{...work.license[0],start:{'date-time':'2199-01-01'}}]},
   {link:[{...work.link[0],URL:'https://example.org/foreign.pdf'}]},{link:[{...work.link[0],'content-version':'am'}]}])
   assert.equal(registeredPublicationPdf(doi,{...work,...patch},'A. Smith'),undefined);
 }
});

test('verified historical PDF crops keep their own version, license, complete image and preview',()=>{
 const keys=['10.3390/sym18061063','10.3390/cryst16110736','10.48550/arxiv.2607.10704','10.1103/physrevapplied.19.034011','10.3390/eng7090464',
  '10.1103/physrevapplied.20.044030','10.1140/epjqt/s40507-026-00596-7','10.48550/arxiv.2607.16276','10.3390/polym18222918',
  '10.48550/arxiv.2603.24778','10.1145/3839338.3857253','10.1088/2058-9565/aebdc3'];
 for(const key of keys){
  const entry=editorialPaperFigure(key);
  assert.equal(entry?.status,'available',key);
  for(const figure of [entry.figure,...entry.moreFigures]){
   assert.match(figure.sourceUrl,/#page=\d+$/);
   assert.ok(figure.label&&figure.caption&&figure.credit);
   for(const file of [figure.url,figure.url.replace('/brief-demo/','/brief-demo/thumbs/')]){
    const bytes=readFileSync('public'+file);
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
   }
  }
 }
 assert.equal(editorialPaperFigure('10.1103/physrevapplied.19.034011').figure.license,'cc0/1.0');
 assert.equal(editorialPaperFigure('10.1145/3839338.3857253').figure.version,'preprint');
 assert.equal(editorialPaperFigure(null,'https://arxiv.org/abs/2603.24778v1')?.figure?.sourceUrl?.includes('2603.24778v2'),undefined);
});

test('unidentified papers require an exact title, matching first author and one distinct DOI',()=>{
 const row={DOI:'10.1234/abc',title:['Long-distance optical clocks'],type:'journal-article',author:[{family:'Jones',given:'Clara'}]};
 const match=(rows,title=row.title[0],author='Clara Jones')=>figureDoiFromTitle({message:{items:rows}},title,author);
 assert.equal(match([row,row]),row.DOI);
 assert.equal(match([row],'Optical clocks'),null);
 assert.equal(match([row],row.title[0],'Michael Singh'),null);
 assert.equal(match([row,{...row,DOI:'10.1234/efg'}]),null);
});
