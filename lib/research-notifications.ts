// Read the same active reminders (they expire after 45 days) before
// deduplicating. Limiting unread rows first can hide a newer receipt.
// Both notification reads project the same saved edition against the
// currently eligible library. A reminder text alone is never a paper link.
export type NotificationRow = {
  id:string; kind:string; priority:string;
  title_zh:string; title_en:string; body_zh:string; body_en:string;
  action_view:string; entity_id:string|null; read_at:string|null; created_at:string;
  edition_ids:string|null;
};

export const NOTIFICATION_SELECT = `SELECT n.id,n.kind,n.priority,n.title_zh,n.title_en,n.body_zh,n.body_en,n.action_view,
    n.entity_id,n.read_at,n.created_at,
    CASE WHEN n.kind='must_read' THEN (
      SELECT b.paper_ids FROM monitor_daily_briefs b
      WHERE b.space_id=n.space_id AND b.status='ready'
        AND b.brief_date=substr(n.dedupe_key,length('must-read:')+1,10)
        AND n.dedupe_key='must-read:'||b.brief_date||CASE WHEN n.entity_id IS NULL THEN '' ELSE ':'||n.entity_id END
    ) END AS edition_ids
  FROM research_notifications n WHERE n.space_id=? AND (n.expires_at IS NULL OR n.expires_at>CURRENT_TIMESTAMP)
  ORDER BY CASE WHEN n.read_at IS NULL THEN 0 ELSE 1 END,n.created_at DESC,n.id`;

// A later scan can append to the same daily brief. Receipts must belong
// to the selected paper, so repeating an old scan cannot dismiss a new one.
export async function publishPriorityAlerts(database:D1Database,spaceId:string,date:string,ids:string[]) {
  const items=[...new Set(ids)].filter(id=>id.trim()).map(paper=>({paper,id:crypto.randomUUID()}));
  if (!items.length) return;
  await database.prepare(`INSERT INTO research_notifications
      (id,space_id,dedupe_key,kind,priority,title_zh,title_en,body_zh,body_en,action_view,entity_id,expires_at)
    SELECT json_extract(item.value,'$.id'),?, 'must-read:'||?||':'||json_extract(item.value,'$.paper'),
      'must_read','high','优先阅读','Read first','','','today',json_extract(item.value,'$.paper'),
      datetime('now', '+45 days')
    FROM json_each(?) item WHERE 1
    ON CONFLICT(space_id,dedupe_key) DO NOTHING`).bind(spaceId,date,JSON.stringify(items)).run();
}

export function priorityIds(row:NotificationRow):string[] {
  if (row.kind!=="must_read" || !row.edition_ids) return [];
  try {
    const ids=JSON.parse(row.edition_ids);
    if (!Array.isArray(ids)) return [];
    // Legacy groups have no entity and retain their original edition order.
    if (row.entity_id!==null) return row.entity_id && ids.includes(row.entity_id) ? [row.entity_id] : [];
    return [...new Set(ids.filter((id):id is string=>typeof id==="string" && !!id))];
  } catch { return []; }
}

type AlertPaper = {
  id:string; title:string; quality_stage:string; recommendation_tier:string;
  analysis_source:string; verification_status:string; publicationStatus?:string;
  feedback:string|null; snoozed_until:string|null; reading_status:string;
};

export function missingPriorityIds(rows:NotificationRow[],known:{id:string}[]=[]) {
  const ids=new Set(rows.flatMap(priorityIds));
  if (ids.size) for (const p of known) ids.delete(p.id);
  return [...ids];
}

export function eligiblePriorityPaper(p:AlertPaper,now:number) {
  return p.quality_stage==="recommended" && p.recommendation_tier==="must_read" &&
    !p.publicationStatus && p.analysis_source==="deepseek" && ["verified","revised"].includes(p.verification_status) &&
    !["read","mastered","cited"].includes(p.reading_status) && p.feedback!=="not_relevant" &&
    !(p.snoozed_until && Date.parse(p.snoozed_until)>now);
}

export function notificationCards(rows:NotificationRow[],papers:AlertPaper[],now:number) {
  const current=new Map<string,AlertPaper>();
  const matches=new Map<NotificationRow,string[]>();
  if (rows.some(row=>row.kind==="must_read")) {
    for (const p of papers) {
      if (!eligiblePriorityPaper(p,now)) continue;
      current.set(p.id,p);
    }
    // Newer editions take precedence even after a click changes unread order.
    const offered=new Set<string>();
    for (const row of [...rows].sort((a,b)=>b.created_at.localeCompare(a.created_at)||Number(!!b.entity_id)-Number(!!a.entity_id)||a.id.localeCompare(b.id))) {
      const ids=priorityIds(row).filter(id=>current.has(id)&&!offered.has(id));
      if (!ids.length) continue;
      ids.forEach(id=>offered.add(id));
      matches.set(row,ids);
    }
  }
  const cards=[];
  for (const row of rows) {
    const card={
      id:row.id,kind:row.kind,priority:row.priority,
      titleZh:row.title_zh,titleEn:row.title_en,bodyZh:row.body_zh,bodyEn:row.body_en,
      actionView:row.action_view,entityId:row.entity_id,readAt:row.read_at,createdAt:row.created_at,
    };
    if (row.kind==="must_read") {
      const ids=matches.get(row);
      const first=ids&&current.get(ids[0]);
      if (!first || !ids) continue;
      card.titleZh=ids.length===1?"优先阅读":"优先阅读 · "+ids.length+" 篇";
      card.titleEn=ids.length===1?"Read first":ids.length+" priority papers";
      card.bodyZh=card.bodyEn=first.title;
      card.entityId=first.id;
      card.actionView="today";
      // A receipt belongs to this edition, not just the first title.
      if (ids.length>1) {
        cards.push({...card,paperIds:ids});
        continue;
      }
    }
    cards.push(card);
  }
  return cards;
}
