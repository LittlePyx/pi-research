import test from "node:test";
import assert from "node:assert/strict";
import {copernicusArticle,copernicusFigures} from "../lib/copernicus-figures.ts";

const doi="10.5194/acp-22-456-2022",url="https://acp.copernicus.org/articles/22/456/2022/";
const license="https://creativecommons.org/licenses/by/4.0/";
const record={DOI:doi,resource:{primary:{URL:url}},author:[{family:"Müller",given:"Anna"},{family:"Ng",given:"Andrew"}],
  license:[{URL:license,"content-version":"vor",start:{"date-time":"2022-01-01T00:00:00Z"}}]};
const head='<meta name="citation_doi" content="https://doi.org/'+doi+'"><meta name="citation_author" content="Müller, Anna"><meta name="citation_author" content="Ng, Andrew">';
const open='<a rel="license" href="'+license+'">CC BY 4.0</a>';
const asset=n=>url+'acp-22-456-2022-f'+String(n).padStart(2,'0')+'-web.png';
const panel=(n,extra="")=>'<div id="Ch1.F'+n+'" class="fig"><a href="'+asset(n)+'" class="figure-link">'+
  '<img src="small.png" data-webversion="'+asset(n)+'"></a><div class="caption"><p><strong class="caption-number">Figure&nbsp;'+n+
  '</strong>Experimental schematic. '+extra+'</p></div></div>';
const page=copernicusArticle(doi,record);
const read=(content,header=head,registration=page)=>copernicusFigures(header+content,registration);

test("a journal DOI, registry page and self-identifying publication must agree before linking a figure",()=>{
 assert.equal(page.url,url);
 for(const URL of [url+"?copy",url+"#F1",url.replace("456","455"),url.replace("acp.","os."),url.replace("https:","http:")])
  assert.equal(copernicusArticle(doi,{...record,resource:{primary:{URL}}}),undefined);
 assert.equal(copernicusArticle(doi,{...record,DOI:doi+"-2"}),undefined);
 assert.equal(copernicusArticle("10.5194/egusphere-2022-123",record),undefined);
 assert.equal(read(open+panel(1),head.replace(doi,doi+"-2")),undefined);
 assert.equal(read(open+panel(1),head+head),undefined);
 assert.equal(read(open+panel(1).replace("Ch1.F1","Ch1.F9")),undefined);
 assert.equal(read(open+panel(1)+panel(1)),undefined);
 assert.equal(read(open+panel(1)+panel(1).replace("Ch1.","Ch2.")),undefined);
});

test("publisher web image retains the journal anchor, credit, caption and license",()=>{
 const result=read(open+panel(1,'Scale 10<sup>−3</sup>.')+panel(2)+panel(3,"Map data © Another source."));
 assert.equal(result.status,"available");
 assert.deepEqual(result.figure,{label:"1",sourceUrl:url+"#Ch1.F1",caption:"Figure 1 Experimental schematic. Scale 10⁻³.",
   credit:"Müller, Anna · Ng, Andrew",url:asset(1),license:"by/4.0",version:"published"});
 assert.equal(result.moreFigures[0].url,asset(2));
 assert.deepEqual(result.linkedFigures.map(x=>x.label),["3"]);
});

test("ambiguous images, conflicting author and third-party credit preserve links without embedding",()=>{
 const linkOnly=result=>{
  assert.equal(result.status,"source_only");
  assert.equal(result.figure,null);
  assert.equal(result.linkedFigures[0].sourceUrl,url+"#Ch1.F1");
 };
 for(const markup of [panel(1),open+panel(1,"Reproduced from an archive."),open+panel(1,"Courtesy of the survey."),
  open+panel(1).replaceAll(asset(1),asset(2)),open+panel(1).replaceAll(asset(1),"https://example.org/elsewhere.png"),
  open+panel(1).replace("<img","<img src='extra.png'><img"),open.replace("by/","by-nc/")+panel(1)])linkOnly(read(markup));
 linkOnly(read(open+panel(1),head.replace("Müller","Smith")));
 linkOnly(read(open+panel(1),head.replace("Anna","Ann")));
 linkOnly(read(open+panel(1),head,copernicusArticle(doi,{...record,license:[...record.license,
   {...record.license[0],URL:license.replace("/by/","/by-nc/")}]})));
 for(const change of [{"content-version":"am"},{start:{"date-time":"2099-01-01T00:00:00Z"}},{URL:license+"other"}])
  linkOnly(read(open+panel(1),head,copernicusArticle(doi,{...record,license:[{...record.license[0],...change}]})));
});
