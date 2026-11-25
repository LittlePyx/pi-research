import { boundedFigureHtml, hasThirdPartyFigureCredit, MAX_PAPER_FIGURES, paperFigureLabel, selectPaperFigures, type PaperFigure, type PaperFigureLink, type PaperFigureResult } from "./paper-figure";
import { publicationText } from "./publication-text";

const pmcCloud="https://pmc-oa-opendata.s3.amazonaws.com/";
const europePmc="https://www.ebi.ac.uk/europepmc/webservices/rest/";
const articleCode=/^10\.1038\/(s(\d{5})-0(\d{2})-(\d{5})-[\da-z])$/i;
const doiPattern=/^10\.\d{4,9}\/[a-z\d][a-z\d./_():;-]{0,180}$/i;
const unavailable:PaperFigureResult={status:"unavailable",figure:null};
const text=(value:string)=>value.replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();

export function openPublisherFigure(xml:string,doi:string,pmcid?:string,cloudMedia?:ReadonlyMap<string,string>):PaperFigureResult {
  const article=doi.match(articleCode);
  const primary=xml.match(/<article-id\b[^>]*pub-id-type=["']doi["'][^>]*>([^<]+)<\/article-id>/i)?.[1];
  const rights=xml.match(/<license\b[^>]*>[\s\S]*?<\/license>/i)?.[0]||"";
  if(primary?.trim().toLowerCase()!==doi.toLowerCase())return unavailable;
  const contributors=xml.match(/<contrib-group(?=[\s>])[^>]*>[\s\S]*?<\/contrib-group>/i)?.[0]||xml;
  const author=[...contributors.matchAll(/<contrib(?=[\s>])([^>]*)>([\s\S]*?)<\/contrib>/gi)]
    .find(([,attributes])=>!(/contrib-type=["'](?!author["'])/i.test(attributes)));
  const surname=text(author?.[2].match(/<surname[^>]*>([^<]+)<\/surname>/i)?.[1]||"");
  const canEmbed=Boolean(surname)&&/^https?:\/\/creativecommons\.org\/licenses\/by\/4\.0\/?$/i.test(
    rights.match(/https?:\/\/creativecommons\.org\/licenses\/[^\s"'<>]+/i)?.[0]||"");
  const figures=xml.matchAll(/<fig(?=[\s>])[^>]*>[\s\S]*?<\/fig>/gi);
  const available:PaperFigure[]=[];
  const reusableFigures:PaperFigure[]=[];
  const linkedFigures:PaperFigureLink[]=[];
  for(const [entry] of figures){
    const label=paperFigureLabel(text(entry.match(/<label>([\s\S]*?)<\/label>/i)?.[1]||""));
    const caption=entry.match(/<caption\b[^>]*>([\s\S]*?)<\/caption>/i)?.[1]||"";
    const heading=publicationText(caption.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"");
    const description=publicationText(caption.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i,""));
    const captionText=[heading,description].filter(Boolean).join(heading&&/[.!?]$/.test(heading)?" ":". ");
    const file=entry.match(/<graphic\b[^>]*\bxlink:href=["']([\w.-]+)["']/i)?.[1];
    if(!label||!captionText)continue;
    const anchor=entry.split(">")[0].match(/\bid=["']([\w.-]+)["']/i)?.[1];
    const publisherLink=article&&/^\d+$/.test(label)?"https://www.nature.com/articles/"+article[1]+"/figures/"+label:undefined;
    const archiveLink=pmcid&&anchor?"https://pmc.ncbi.nlm.nih.gov/articles/"+pmcid+"/#"+anchor:undefined;
    if(!canEmbed||hasThirdPartyFigureCredit(captionText)||/<(?:permissions|license)\b/i.test(entry)){
      const sourceUrl=publisherLink||archiveLink;
      if(sourceUrl)linkedFigures.push({label,sourceUrl});
      continue;
    }
    if(publisherLink||archiveLink)reusableFigures.push({url:publisherLink||archiveLink!,sourceUrl:publisherLink||archiveLink!,label,caption:captionText.slice(0,800)});
    if(!file)continue;
    const stem=article?article[2]+"_20"+article[3]+"_"+Number(article[4])+"_Fig"+label+"_HTML":undefined;
    const publisherAsset=stem&&[stem+".jpg",stem+".png",stem].includes(file);
    const archive=entry.match(/<\?cloudpmc-path (blobs\/[a-f0-9]+\/(\d+)\/[a-f0-9]+\/([\w.-]+\.(?:png|jpe?g|webp)))\?>/i);
    const matchingArchive=archive&&archive[3]===file&&pmcid==="PMC"+archive[2];
    const archivedAsset=cloudMedia?.get(file);
    const sourceUrl=publisherAsset?publisherLink:(matchingArchive||archivedAsset)?archiveLink:undefined;
    if(!sourceUrl)continue;
    available.push({
      url:publisherAsset?"https://media.springernature.com/full/springer-static/image/art%3A"+encodeURIComponent(doi)+"/MediaObjects/"+stem+".png":
        archivedAsset||"https://cdn.ncbi.nlm.nih.gov/pmc/"+archive![1],
      sourceUrl,label,caption:captionText.slice(0,500),
      credit:surname+" et al.",license:"by/4.0",version:"published",
    });
  }
  const fileName=xml.match(/<self-uri\b[^>]*\bxlink:href=["']([\w.-]+\.pdf)["']/i)?.[1];
  const ordered=selectPaperFigures(reusableFigures);
  const pdf=canEmbed&&fileName&&pmcid&&/^PMC\d+$/.test(pmcid)&&ordered.figure?{
    url:'https://pmc.ncbi.nlm.nih.gov/articles/'+pmcid+'/pdf/'+fileName,version:'published' as const,credit:surname+' et al.',
    figures:[ordered.figure,...ordered.moreFigures||[]].slice(0,4).map(({label,caption})=>({label:label!,caption})),
  }:undefined;
  if(available.length)return {...selectPaperFigures(available),linkedFigures:linkedFigures.slice(0,MAX_PAPER_FIGURES),pdf};
  if(pdf)return {status:'source_only',figure:null,sourceNote:'public_pdf',sourceUrl:pdf.url,linkedFigures,pdf};
  if(linkedFigures.length)return {status:"source_only",figure:null,sourceNote:"reuse",sourceUrl:linkedFigures[0].sourceUrl,linkedFigures:linkedFigures.slice(0,MAX_PAPER_FIGURES)};
  if(!/<(?:fig|graphic|inline-graphic|media)(?:\s|>)/i.test(xml)&&/<body(?:\s|>)/i.test(xml))return {status:"no_figure",figure:null};
  return unavailable;
}

export function pmcCloudFigureMedia(payload:unknown,doi:string,pmcid:string) {
  const document=payload as {pmcid?:unknown;doi?:unknown;version?:unknown;is_pmc_openaccess?:unknown;is_manuscript?:unknown;is_retracted?:unknown;media_urls?:unknown}|null;
  if(!/^PMC\d+$/.test(pmcid)||document?.pmcid!==pmcid||typeof document.doi!=="string"||document.doi.toLowerCase()!==doi||
    document.version!==1||document.is_pmc_openaccess!==true||document.is_manuscript!==false||document.is_retracted!==false||
    !Array.isArray(document.media_urls))return null;
  const files=new Map<string,string>();
  const prefix="s3://pmc-oa-opendata/"+pmcid+".1/";
  for(const key of document.media_urls){
    if(typeof key!=="string"||!key.startsWith(prefix))continue;
    const file=key.slice(prefix.length).split("?",1)[0];
    if(/^[\w.-]+\.(?:png|jpe?g|webp|gif|svg)$/i.test(file))files.set(file,pmcCloud+pmcid+".1/"+file);
  }
  return files;
}

function boundedPmcCloudBody(response:Response,format:string) {
  const type=response.headers.get("content-type")||"";
  return boundedFigureHtml(response,type.includes("octet-stream")?"octet-stream":format);
}

async function openPmcCloudFigure(pmcid:string,doi:string,fetchSource:(url:string)=>Promise<Response>) {
  const metadata=await fetchSource(pmcCloud+"metadata/"+pmcid+".1.json");
  const media=pmcCloudFigureMedia(JSON.parse(await boundedPmcCloudBody(metadata,"json")||"null"),doi,pmcid);
  if(!media)return unavailable;
  const base=pmcid+".1";
  const xml=await fetchSource(pmcCloud+base+"/"+base+".xml");
  return openPublisherFigure(await boundedPmcCloudBody(xml,"xml"),doi,pmcid,media);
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
  const retrieveEurope=async()=>{
    const response=await fetchSource(europePmc+id+"/fullTextXML");
    return openPublisherFigure(await boundedFigureHtml(response,"xml"),doi,id);
  };
  const [primary,archive]=await Promise.allSettled([retrieveEurope(),openPmcCloudFigure(id,doi,fetchSource)]);
  const proven=[primary,archive].flatMap(result=>result.status==="fulfilled"?[result.value]:[]);
  return proven.find(result=>result.figure)||proven.find(result=>result.pdf)||proven.find(result=>result.status!=="unavailable")||unavailable;
}
