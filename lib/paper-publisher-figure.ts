import { boundedFigureHtml, selectPaperFigures, type PaperFigure, type PaperFigureResult } from "./paper-figure";

const europePmc="https://www.ebi.ac.uk/europepmc/webservices/rest/";
const articleCode=/^10\.1038\/(s(\d{5})-0(\d{2})-(\d{5})-[\da-z])$/i;
const doiPattern=/^10\.\d{4,9}\/[a-z\d][a-z\d./_():;-]{0,180}$/i;
const unavailable:PaperFigureResult={status:"unavailable",figure:null};
const text=(value:string)=>value.replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();

export function openPublisherFigure(xml:string,doi:string,pmcid?:string):PaperFigureResult {
  const article=doi.match(articleCode);
  const primary=xml.match(/<article-id\b[^>]*pub-id-type=["']doi["'][^>]*>([^<]+)<\/article-id>/i)?.[1];
  const rights=xml.match(/<license\b[^>]*>[\s\S]*?<\/license>/i)?.[0]||"";
  if(primary?.trim().toLowerCase()!==doi.toLowerCase()||!/^https?:\/\/creativecommons\.org\/licenses\/by\/4\.0\/?$/i.test(
    rights.match(/https?:\/\/creativecommons\.org\/licenses\/[^\s"'<>]+/i)?.[0]||""))return unavailable;
  const contributors=xml.match(/<contrib-group(?=[\s>])[^>]*>[\s\S]*?<\/contrib-group>/i)?.[0]||xml;
  const author=[...contributors.matchAll(/<contrib(?=[\s>])([^>]*)>([\s\S]*?)<\/contrib>/gi)]
    .find(([,attributes])=>!(/contrib-type=["'](?!author["'])/i.test(attributes)));
  const surname=text(author?.[2].match(/<surname[^>]*>([^<]+)<\/surname>/i)?.[1]||"");
  if(!surname)return unavailable;
  const figures=xml.matchAll(/<fig(?=[\s>])[^>]*>[\s\S]*?<\/fig>/gi);
  const available:PaperFigure[]=[];
  for(const [entry] of figures){
    const label=entry.match(/<label>\s*Fig(?:ure)?\.?\s*(\d+)\s*<\/label>/i)?.[1];
    const caption=text(entry.match(/<caption>([\s\S]*?)<\/caption>/i)?.[1]||"");
    const file=entry.match(/<graphic\b[^>]*\bxlink:href=["']([\w.-]+)["']/i)?.[1];
    if(!label||!caption||!file||/©|copyright|licen[cs]|third.party|reproduc|adapted from|map data|openstreetmap|mapbox|google earth/i.test(caption))continue;
    const stem=article?article[2]+"_20"+article[3]+"_"+Number(article[4])+"_Fig"+label+"_HTML":undefined;
    const publisherAsset=stem&&[stem+".jpg",stem+".png",stem].includes(file);
    const archive=entry.match(/<\?cloudpmc-path (blobs\/[a-f0-9]+\/(\d+)\/[a-f0-9]+\/([\w.-]+\.(?:png|jpe?g|webp)))\?>/i);
    const matchingArchive=archive&&archive[3]===file&&pmcid==="PMC"+archive[2];
    const anchor=entry.split(">")[0].match(/\bid=["']([\w.-]+)["']/i)?.[1];
    if(!publisherAsset&&!(matchingArchive&&anchor))continue;
    available.push({
      url:publisherAsset?"https://media.springernature.com/full/springer-static/image/art%3A"+encodeURIComponent(doi)+"/MediaObjects/"+stem+".png":
        "https://cdn.ncbi.nlm.nih.gov/pmc/"+archive![1],
      sourceUrl:publisherAsset?"https://www.nature.com/articles/"+article![1]+"/figures/"+label:
        "https://pmc.ncbi.nlm.nih.gov/articles/"+pmcid+"/#"+anchor,
      label,caption:caption.slice(0,500),
      credit:surname+" et al.",license:"by/4.0",
    });
  }
  if(available.length)return selectPaperFigures(available);
  if(!/<fig(?:\s|>)/i.test(xml)&&/<body(?:\s|>)/i.test(xml))return {status:"no_figure",figure:null};
  return unavailable;
}

export async function publisherPaperFigure(doi:string|null,fetchSource:(url:string)=>Promise<Response>):Promise<PaperFigureResult> {
  if(!doi||!doiPattern.test(doi))return unavailable;
  const url=europePmc+"search?"+new URLSearchParams({query:"DOI:"+doi,format:"json",pageSize:"5"});
  const metadata=await fetchSource(url);
  if(!metadata.ok)return unavailable;
  const payload=await boundedFigureHtml(metadata,"application/json");
  if(!payload)return unavailable;
  const json=JSON.parse(payload) as {resultList?:{result?:{doi?:string;pmcid?:string}[]}};
  const id=json.resultList?.result?.find(item=>item.doi?.toLowerCase()===doi.toLowerCase()&&/^PMC\d+$/.test(item.pmcid||""))?.pmcid;
  if(!id)return unavailable;
  const response=await fetchSource(europePmc+id+"/fullTextXML");
  return openPublisherFigure(await boundedFigureHtml(response,"xml"),doi,id);
}
