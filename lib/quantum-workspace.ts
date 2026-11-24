import {
  quantumCommunicationPapers,
  quantumMemoryPapers,
  quantumTimingPapers,
} from "./quantum-experiment-additions.mjs";
import { quantumNetworkPapers, quantumPapers } from "./quantum-experiment-preview.mjs";

export const quantumWorkspaceRoutes = [
  {
    key: "quantum-platforms",
    titleZh: "量子纠错实验 · 装置、读出与指标",
    titleEn: "Quantum error correction experiments",
    summaryZh: "对比中性原子阵列与超导腔的纠错装置、读出方式和性能指标，逐篇记下适用条件。",
    summaryEn: "Compare how neutral-atom arrays and superconducting cavities implement and benchmark quantum error correction.",
    papers: quantumPapers,
  },
  {
    key: "quantum-network",
    titleZh: "量子通信与纠缠分发",
    titleEn: "Quantum communication and entanglement distribution",
    summaryZh: "从在用光纤上的纠缠分发与量子通信读起，分别核对链路长度、速率、保真度与经典信号共存条件。",
    summaryEn: "Read deployed-fiber communications and entanglement experiments side by side, comparing link length, rate and coexistence constraints.",
    papers: [...quantumNetworkPapers, ...quantumCommunicationPapers],
  },
  {
    key: "quantum-memory",
    titleZh: "量子存储与量子互联",
    titleEn: "Quantum memories and network interconnects",
    summaryZh: "沿存储器、光子接口、多节点互联三个环节看实验，关注成功事件如何判定、存储能保持多久。",
    summaryEn: "Follow memories, photon interfaces and node interconnects, with particular attention to heralding and storage time.",
    papers: quantumMemoryPapers,
  },
  {
    key: "quantum-timing",
    titleZh: "时钟同步与量子授时",
    titleEn: "Clock synchronization and quantum time transfer",
    summaryZh: "对照光纤和自由空间实验，区分时钟偏差估计、同步稳定度和测量积分时间。",
    summaryEn: "Compare fiber and free-space timing experiments by clock offset, transfer stability and integration time.",
    papers: quantumTimingPapers,
  },
];

export async function seedQuantumWorkspace(db: D1Database, spaceId: string) {
  const writes = quantumWorkspaceRoutes.flatMap((route, routeIndex) => {
    const trackId = route.key + "-" + spaceId;
    return [
      db.prepare(`INSERT INTO research_tracks
        (id,space_id,title_zh,title_en,summary_zh,summary_en,build_status,position)
        VALUES (?,?,?,?,?,?,'ready',?) ON CONFLICT(id) DO NOTHING`)
        .bind(trackId, spaceId, route.titleZh, route.titleEn, route.summaryZh, route.summaryEn, routeIndex),
      ...route.papers.flatMap((paper, paperIndex) => {
        const key = "doi:" + paper.doi;
        const url = "https://doi.org/" + paper.doi;
        const paperId = paper.key + "-" + spaceId;
        return [
          db.prepare(`INSERT OR IGNORE INTO monitored_papers
            (id,space_id,canonical_id,doi,title,authors,venue,url,published_at,horizon)
            VALUES (?,?,?,?,?,?,?,?,?,'years')`).bind(paperId, spaceId, key, paper.doi, paper.title, paper.authors, paper.venue, url, paper.date),
          db.prepare(`INSERT OR IGNORE INTO paper_insights
            (paper_id,space_id,abstract_text,summary_zh,contribution_zh,why_read_zh,reading_focus_zh,limitations_zh,
             analysis_source,ever_recommended,verification_status)
            SELECT id,space_id,?,?,?,?,?,?,'manual_editorial',1,'verified'
            FROM monitored_papers WHERE id=? AND space_id=? AND canonical_id=?`)
            .bind(paper.excerpt + " […]", paper.finding, paper.finding, paper.reason, paper.focus, paper.limit, paperId, spaceId, key),
          db.prepare(`INSERT OR IGNORE INTO research_track_papers
            (id,space_id,track_id,canonical_id,doi,title,authors,url,venue,published_at,role,position,summary_zh,rationale_zh)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
            .bind(trackId + "-" + paper.key, spaceId, trackId, key, paper.doi, paper.title, paper.authors, url, paper.venue,
              paper.date, paper.key === "atom-theory" ? "background" : "milestone", paperIndex, paper.finding, paper.reason),
        ];
      }),
    ];
  });
  await db.batch(writes);
}
