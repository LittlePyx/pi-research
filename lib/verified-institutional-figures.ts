import type { PaperFigure, PaperFigureResult } from './paper-figure.ts';

// Keep the report's numbering and the paper's numbering independent. Only a verified match gets pixels.
const ntscReport = 'https://ntsc.cas.cn/xwzx_/kyjz/202412/t20241201_7448648.html';
type InstitutionReport = {
  doi: string; pdf: string; report: string; alternative?: string; credit: string; license: PaperFigure['license'];
  paperFigures: [label: string, page: number, caption: string, captionEn: string][];
  reproductions: {reportLabel: string; paperLabel: string; original: string; bundled: string}[];
};

export const verifiedInstitutionReports: InstitutionReport[] = [{
  doi: '10.1364/oe.536691', report: ntscReport,
  pdf: 'https://opg.optica.org/viewmedia.cfm?URI=oe-32-25-43805&seq=0',
  alternative: 'https://www.researchgate.net/publication/385716258_Quantum_two-way_time_transfer_over_a_250_km_direct_fiber-optic_link',
  credit: 'Bingke Shi et al. · NTSC, CAS · Opt. Express 32, 43805–43814 (2024) · © 2024 Optica Publishing Group',
  license: 'optica-vor-oa',
  paperFigures: [
    ['1',3,'光纤瑞利后向散射的测量装置','Setup for measuring Rayleigh backscattering'],
    ['2',4,'透射与后向散射光功率及光谱','Transmitted and backscattered power and spectra'],
    ['3',6,'量子与经典方法的信噪比随链长的变化','Signal-to-noise ratio versus fiber length'],
    ['4',6,'250 公里双向时间传递实验装置','250 km two-way time-transfer setup'],
    ['5',8,'有无波分滤波时的光子到达时间关联','Arrival-time correlations with and without wavelength filtering'],
    ['6',8,'双向时间偏差与传递稳定度','Two-way clock offset and time-transfer stability'],
  ],
  reproductions: [
    {reportLabel:'1', paperLabel:'4', original:'W020241201348816448457_ORIGIN.png', bundled:'shi-250km-time-transfer-figure-4.png'},
    {reportLabel:'2', paperLabel:'6', original:'W020241201348816864943_ORIGIN.png', bundled:'shi-250km-time-transfer-figure-6.png'},
  ],
}];

export function verifiedInstitutionalFigures(doi?: string | null): PaperFigureResult | undefined {
  const record = verifiedInstitutionReports.find(entry => entry.doi === doi?.toLowerCase());
  if (!record) return;
  const linkedFigures = record.paperFigures.map(([label,page,caption,captionEn]) => ({
    label, sourceUrl: record.pdf + '#page=' + page, caption, captionEn,
  }));
  const images = record.reproductions.flatMap(item => {
    const source = linkedFigures.find(link => link.label === item.paperLabel);
    return source ? [{...source, url: '/brief-demo/' + item.bundled, credit: record.credit,
      creditUrl: record.report, license: record.license, version: 'published' as const}] : [];
  });
  const [figure,...moreFigures] = images;
  if (figure) return {status:'available',figure,moreFigures,linkedFigures,sourceUrl:record.pdf,alternateFullTextUrl:record.alternative};
}
