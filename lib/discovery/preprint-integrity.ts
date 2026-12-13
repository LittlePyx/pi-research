import { arxivPublicationUrl } from "../publication-versions.ts";
import type { PublicationNotice } from "./publication-notice.ts";

type Edition = {
  url?: string;
  doi?: string|null;
  canonicalId: string;
  preprintNotice?: PublicationNotice;
};

// The primary record must identify the preprint. A journal article that
// merely links to a preprint does not inherit that preprint's status.
export function repositoryDoi(item: Edition): string|undefined {
  const link=arxivPublicationUrl(item.url) || arxivPublicationUrl(item.doi) ||
    (/^arxiv:/i.test(item.canonicalId) ? arxivPublicationUrl("10.48550/arxiv."+item.canonicalId.slice(6)) : null);
  const id=link?.slice("https://arxiv.org/abs/".length);
  if(!id || id.length>62)return;
  const month=Number(id.split("/").at(-1)!.slice(2,4));
  return month>=1 && month<=12 ? "10.48550/arxiv."+id : undefined;
}

// A copy from an earlier index must not supply an abstract or silently
// become the preferred record. Separate it before title/version merging.
export function partitionPreprintNotices<T extends Edition>(records:T[]) {
  const blocked=new Map<string,PublicationNotice>();
  for(const item of records){
    if(!item.preprintNotice)continue;
    const key=repositoryDoi(item);
    if(key)blocked.set(key,item.preprintNotice);
  }
  const held:T[]=[],available:T[]=[];
  for(const item of records){
    const reason=item.preprintNotice || (blocked.size ? blocked.get(repositoryDoi(item)||"") : undefined);
    if(reason)held.push(item.preprintNotice ? item : {...item,preprintNotice:reason});
    else available.push(item);
  }
  return {available,held};
}
