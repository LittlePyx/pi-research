// Network boundary for server-side requests. Article identity, license and file type
// are checked independently against Crossref before any of these URLs is fetched.
const publisherHosts = new Set([
  'www.beilstein-journals.org','iopscience.iop.org','www.nature.com','link.springer.com',
  'journals.plos.org','www.science.org','pubs.aip.org','pubs.acs.org','pubs.rsc.org',
  'onlinelibrary.wiley.com','academic.oup.com','www.mdpi.com','quantum-journal.org',
  'cjl.lightpublishing.cn','ope.lightpublishing.cn','cjlcd.lightpublishing.cn','www.ygxb.ac.cn',
  'www.jstage.jst.go.jp','www.chineseoptics.net.cn','scis.scichina.com','sol.sbc.org.br',
  'www.frontiersin.org','www.researchsquare.com','www.cambridge.org','www.spiedigitallibrary.org',
]);
export function publisherPdfHost(value:string){
  if(!URL.canParse(value))return false;
  const url=new URL(value);
  return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&!url.hash&&publisherHosts.has(url.hostname);
}

type Metadata = {
  DOI?:string; resource?:{primary?:{URL?:string}}; author?:{given?:string;family?:string;name?:string}[];
  license?:{URL?:string;'content-version'?:string;start?:{'date-time'?:string}}[];
  link?:{URL?:string;'content-type'?:string;'content-version'?:string}[];
};
export function registeredPublicationPdf(doi:string,record:Metadata|undefined,authors:string){
  const primary=record?.resource?.primary?.URL;
  if(record?.DOI?.toLowerCase()!==doi||!primary||!URL.canParse(primary))return;
  const licensed=record.license?.some(row=>row['content-version']==='vor'&&
    /^https?:\/\/creativecommons\.org\/licenses\/by\/4\.0\/?$/i.test(row.URL||'')&&
    (!row.start?.['date-time']||Date.parse(row.start['date-time'])<=Date.now()));
  if(!licensed)return;
  const host=new URL(primary).hostname;
  const file=record.link?.find(item=>item['content-version']==='vor'&&item['content-type']?.split(';')[0].trim()==='application/pdf'&&
    item.URL&&publisherPdfHost(item.URL)&&new URL(item.URL).hostname===host);
  const first=record.author?.[0];
  const credit=authors.trim()||first?.name||[first?.given,first?.family].filter(Boolean).join(' ');
  if(file?.URL&&credit)return {url:file.URL,version:'published' as const,license:'by/4.0' as const,credit:credit+' · '+doi,figures:[]};
}
