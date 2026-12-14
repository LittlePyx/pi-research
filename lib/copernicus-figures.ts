import {parse, serialize, type DefaultTreeAdapterTypes} from "parse5";
import {hasThirdPartyFigureCredit, selectPaperFigures, type PaperFigure, type PaperFigureLink} from "./paper-figure.ts";
import {publicationText} from "./publication-text.ts";
import {normalizePublicationDoi} from "./registry-doi.ts";

type Element = DefaultTreeAdapterTypes.Element;
type Node = DefaultTreeAdapterTypes.Node;
type Registration = {
  DOI?:string;
  resource?:{primary?:{URL?:string}};
  author?:{given?:string;family?:string}[];
  license?:{URL?:string;"content-version"?:string;start?:{"date-time"?:string}}[];
};

const by4 = /^https?:\/\/creativecommons\.org\/licenses\/by\/4\.0\/?$/i;
const attr = (node:Element,key:string)=>node.attrs.find(a=>a.name===key)?.value || "";
const hasClass = (node:Element,name:string)=>attr(node,"class").split(/\s+/).includes(name);

// The request URL is derived from the journal DOI. Crossref must name this
// exact page. Discussion papers and preprint identifiers have a different form.
export function copernicusArticle(doi:string,record?:Registration) {
  const parts=/^10\.5194\/([a-z]{2,6})-([1-9]\d{0,2})-([1-9]\d{0,5})-((?:19|20)\d\d)$/.exec(doi);
  if (!parts || !record || normalizePublicationDoi(record.DOI)!==doi) return;
  const [,journal,volume,page,year]=parts;
  const url="https://"+journal+".copernicus.org/articles/"+volume+"/"+page+"/"+year+"/";
  if(record.resource?.primary?.URL!==url)return;
  const published=record.license?.filter(item=>item["content-version"]==="vor")||[];
  const reusable=published.length>0 && published.every(item=>by4.test(item.URL||"") &&
    (!item.start?.["date-time"]||Date.parse(item.start["date-time"])<=Date.now()));
  return {doi,url,authors:record.author||[],reusable:Boolean(reusable)};
}

function elements(root:Node) {
  const nodes:Element[]=[];
  const stack:Node[]=[root];
  while(stack.length){
    const node=stack.pop()!;
    if("tagName" in node){
      if(["script","style","template","noscript","footer","nav","aside"].includes(node.tagName))continue;
      nodes.push(node);
    }
    if("childNodes" in node)for(let i=node.childNodes.length-1;i>=0;i--)stack.push(node.childNodes[i]);
  }
  return nodes;
}

export function copernicusFigures(html:string,record:NonNullable<ReturnType<typeof copernicusArticle>>) {
  if(!html||html.length>2_000_000)return;
  const nodes=elements(parse(html));
  const meta=(key:string)=>nodes.filter(n=>n.tagName==="meta" && attr(n,"name")===key).map(n=>attr(n,"content"));
  const ids=meta("citation_doi");
  if(ids.length!==1||normalizePublicationDoi(ids[0])!==record.doi)return;
  const authors=meta("citation_author");
  const credited=authors.length>0 && authors.length===record.authors.length && authors.every((name,index)=>{
    const author=record.authors[index];
    const family=author.family?.trim(),given=author.given?.trim();
    return family && given && name.trim().normalize("NFC")===(family+", "+given).normalize("NFC");
  });
  const licenses=nodes.filter(n=>(n.tagName==="a"||n.tagName==="link") && attr(n,"rel").split(/\s+/).includes("license"));
  const reusable=record.reusable && credited && licenses.length>0 && licenses.every(n=>by4.test(attr(n,"href")));
  const credit=authors.length>2?authors[0].split(",")[0]+" et al.":authors.join(" · ");
  const figures:PaperFigure[]=[], links:PaperFigureLink[]=[];
  const panels=nodes.filter(n=>n.tagName==="div"&&hasClass(n,"fig"));
  const label=(node:Element)=>/^Ch\d+\.F([1-9]\d{0,2})$/.exec(attr(node,"id"))?.[1];
  const counts=new Map<string,number>();
  for(const panel of panels){
    const number=label(panel);
    if(number)counts.set(number,(counts.get(number)||0)+1);
  }
  for(const panel of panels){
    const id=attr(panel,"id");
    const number=label(panel);
    if(!number||counts.get(number)!==1)continue;
    const inside=elements(panel);
    const labels=inside.filter(n=>hasClass(n,"caption-number"));
    const captions=inside.filter(n=>hasClass(n,"caption"));
    if(captions.length!==1||labels.length!==1||publicationText(serialize(labels[0]))!=="Figure "+number)continue;
    const caption=publicationText(serialize(captions[0]).replace(/<\/strong>/i,"</strong> "));
    if(!caption.startsWith("Figure "+number+" ")||caption.length>2400)continue;
    const sourceUrl=record.url+"#"+id;
    const link={label:number,caption,sourceUrl};
    links.push(link);
    const images=inside.filter(n=>n.tagName==="img");
    const anchors=inside.filter(n=>n.tagName==="a"&&hasClass(n,"figure-link"));
    const url=record.url+record.doi.split("/")[1]+"-f"+number.padStart(2,"0")+"-web.png";
    const notice=publicationText(serialize(panel));
    if(reusable && images.length===1 && anchors.length===1 &&
      attr(anchors[0],"href")===url && attr(images[0],"data-webversion")===url &&
      !hasThirdPartyFigureCredit(notice) && !/\b(?:credit|source|courtesy|permission|reprinted|basemap)\b\s*[:：]|\bcourtesy of\b/i.test(notice)){
      figures.push({...link,url,version:"published",credit,license:"by/4.0"});
    }
    if(links.length===4)break;
  }
  if(!links.length)return;
  if(!figures.length)return {status:"source_only" as const,figure:null,linkedFigures:links,sourceUrl:record.url};
  return {...selectPaperFigures(figures),linkedFigures:links.filter(l=>!figures.some(f=>f.label===l.label))};
}
