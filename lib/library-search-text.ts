import {arxivPublicationUrl} from "./publication-versions.ts";
import {normalizePublicationDoi} from "./registry-doi.ts";

// Library search accepts a pasted paper URL as well as a literal title,
// author or note. Versioned PDF URLs should find the same stored work.
export function librarySearchText(input: string) {
  const value=input.trim().toLowerCase();
  let text=value;
  if (/^https?:\/\/(?:(?:dx\.)?doi\.org|(?:www\.|export\.)?arxiv\.org)\//iu.test(value)) {
    try {
      const url=new URL(value);
      text=url.origin+decodeURIComponent(url.pathname);
    } catch {return value;}
  }
  const doi=normalizePublicationDoi(text);
  const arxiv=arxivPublicationUrl(doi || text.replace(/^arxiv:\s*/iu,"https://arxiv.org/abs/"));
  return arxiv?.slice("https://arxiv.org/abs/".length) || doi || value;
}
