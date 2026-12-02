import { boundedFigureHtml, hasThirdPartyFigureCredit, paperFigureLabel, selectPaperFigures, type PaperFigure } from './paper-figure.ts';
import { publicationText } from './publication-text.ts';

type Deposit = {
  id: number; doi: string; resource_doi?: string; defined_type_name: string; title: string;
  description?: string; license?: { url?: string }; is_embargoed?: boolean;
  authors?: { full_name?: string }[];
  files?: { id: number; size: number; is_link_only?: boolean; name: string; mimetype: string; download_url: string }[];
};

function depositedLabel(text: string) {
  return paperFigureLabel(text.replace(/^SI\s+/i, 'Supplementary ').replaceAll('_', ' '));
}

function plosFigureNumber(component: string, parent: string) {
  if (!/^10\.1371\/journal\.pone\.\d+$/.test(parent) || !component.startsWith(parent + '.')) return '';
  const match = /^g(\d{3})$/.exec(component.slice(parent.length + 1));
  return match && Number(match[1]) ? String(Number(match[1])) : '';
}

export function depositedFigure(record: Deposit, doi: string): PaperFigure | undefined {
  if (record.defined_type_name !== 'figure' || record.resource_doi?.toLowerCase() !== doi || record.is_embargoed ||
      !/^https?:\/\/creativecommons\.org\/licenses\/by\/4\.0\/?$/i.test(record.license?.url || '') ||
      !/^10\.\d{4,9}\/[a-z0-9._/-]+$/i.test(record.doi) || record.files?.length !== 1) return;
  const file = record.files[0];
  if (!Number.isSafeInteger(file.id) || file.id <= 0 || file.is_link_only || !(file.size > 0 && file.size <= 20_000_000) ||
      file.download_url !== 'https://ndownloader.figshare.com/files/' + file.id) return;
  const title = publicationText(record.title || '');
  const caption = publicationText(record.description || '') || title;
  const author = record.authors?.[0]?.full_name?.trim();
  if (!author || !caption || hasThirdPartyFigureCredit(title + ' ' + caption)) return;
  const component = record.doi.toLowerCase();
  let label = plosFigureNumber(component, doi);
  let url = file.download_url;
  if (label) {
    const filename = file.name.toLowerCase();
    if (filename !== component.split('journal.')[1] + '.tif' && depositedLabel(filename) !== label) return;
    url = 'https://journals.plos.org/plosone/article/figure/image?size=large&id=' + component;
  } else {
    const extension = /\.(png|jpe?g|webp)$/i.exec(file.name)?.[1].toLowerCase();
    if (!extension || file.mimetype !== 'image/' + (extension === 'jpg' ? 'jpeg' : extension)) return;
    label = depositedLabel(title);
    if (!label || depositedLabel(file.name) !== label || (component.startsWith(doi + '.s') && !label.startsWith('S'))) return;
  }
  const sourceUrl = 'https://doi.org/' + component;
  return { label, url, sourceUrl, caption: caption.slice(0, 1600), version: 'published', license: 'by/4.0',
    credit: author + ((record.authors?.length || 0) > 1 ? ' et al.' : '') + ' · Figshare', creditUrl: sourceUrl };
}

export async function repositoryPaperFigures(doi: string, fetchRecord: (url: string) => Promise<Response>) {
  const endpoint = 'https://api.figshare.com/v2/articles';
  const query = new URLSearchParams({ resource_doi: doi, item_type: '1', page_size: '50' });
  const read = async (url: string) => JSON.parse(await boundedFigureHtml(await fetchRecord(url), 'application/json') || 'null');
  const listed: Deposit[] = await read(endpoint + '?' + query);
  if (!Array.isArray(listed)) return selectPaperFigures([]);
  // Prefer the first numbered original over supplementary items and later figures.
  const rank = (row: Deposit) => {
    const label = plosFigureNumber(row.doi || '', doi) || depositedLabel(publicationText(row.title || ''));
    if (/^\d+$/.test(label)) return Number(label);
    return label ? 1000 + Number(label.replace(/^\D+/, '')) : Infinity;
  };
  const rows = listed.filter(row => row?.defined_type_name === 'figure' && Number.isSafeInteger(row.id) && row.id > 0)
    .sort((a,b) => rank(a) - rank(b)).slice(0, 4);
  const figures: PaperFigure[] = [];
  for (const row of rows) {
    const detail: Deposit | null = await read(endpoint + '/' + row.id).catch(() => null);
    const figure = detail?.id === row.id && depositedFigure(detail, doi);
    if (figure) figures.push(figure);
  }
  return selectPaperFigures(figures.filter(figure => !figures.some(other => other.label === figure.label && other.url !== figure.url)));
}
