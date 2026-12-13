// The metrics belong to the captured edition, not to the latest job in a
// possibly different day or space. Explicit zero counts must stay zero.
export function emptyReviewSummary(metrics:Record<string,number|undefined>={},locale:"zh"|"en"="zh") {
  const zh=locale==="zh";
  const n=(key:string)=>Math.max(0,Math.floor(Number(metrics[key])||0));
  const deep=metrics.deepReviewed===undefined?n("reviewed"):n("deepReviewed");
  const screened=metrics.screened===undefined?deep:n("screened");
  const pending=n("verificationPending"), waiting=n("awaitingAbstract"), failed=n("verificationFailed");
  const total=n("checkedQueries"), missed=Math.min(total,n("failedQueries")), deferred=n("deepDeferred");
  const incomplete=missed>0 && total>0 && !n("qualityContinuation");
  const progress=zh?"初筛 "+screened+" 篇 · 深评 "+deep+" 篇":"Screened "+screened+" · Reviewed "+deep;
  const counts=progress+(metrics.checked!==undefined?(zh?" · 核验 "+n("checked")+" 篇":" · Checked "+n("checked")):"");
  const coverage=zh?"检索覆盖有限，"+total+" 条来源查询中有 "+missed+" 条未完成。":
    "Coverage was limited. "+missed+" of "+total+" source queries did not complete.";
  const result=(headline:string,detail:string,code:string)=>({
    headline,counts,code,
    detail:incomplete&&code!=="source"&&code!=="library"?detail+(zh?"":" ")+coverage:detail,
  });
  if (n("recommended")) return result(zh?"入选论文暂未显示":"Selected papers are not visible",
    zh?"可在论文库查看已入选的论文。":"Check the library for selected papers.","library");
  if (pending) return result(zh?pending+" 篇正在等待证据核验":pending+" awaiting verification",
    zh?"核验通过后才能入选，进度已保存。":"Progress is saved. Only verified work can be selected.","pending");
  if (n("analysisUnavailable") || deferred && deep===0) return result(zh?"深度评审尚未完成":"Review is incomplete",
    zh?"候选已保存，可在发现进度中查看续评状态。":"Candidates are saved. Check discovery progress for review status.","deferred");
  if (waiting && !failed) {
    const delayed=n("delayedAbstract");
    const detail=delayed ? (zh?delayed+" 篇的来源暂未返回可用摘要，可查看重试时间。":"Sources for "+delayed+" did not return usable abstracts in time. Check the retry times.") :
      (zh?"暂未找到与论文身份相符的完整摘要，可查看已查来源。":"No usable abstract could be matched to these papers. Check the sources tried.");
    return result(zh?waiting+" 篇待补摘要":waiting+" awaiting abstracts",detail,"abstract");
  }
  const delayedPassages=n("delayedPassages");
  if(delayedPassages && !n("publicationHeld") && (n("scopeFailed") || screened && !deep))
    return result(zh?"本轮暂无入选论文":"No papers selected this round",
      zh?(deep?"现有证据不足。":"初筛后暂无论文进入深评。")+delayedPassages+" 篇暂未取得补充正文，可在论文库核对原文。":
        (deep?"Evidence was insufficient. ":"No paper proceeded to full review. ")+"Additional text was unavailable for "+delayedPassages+" papers. Check the originals in the library.",
      deep?"evidence":"screened");
  if (failed) {
    const held=n("publicationHeld");
    if (held) return result(zh?"本轮暂无入选论文":"No papers selected this round",
      zh?held+" 条记录带有撤稿、撤回或相关通知标记，已排除。可到论文库核对原始记录。":
        held+" records were excluded due to retraction or withdrawal flags, including notices. Check the original records in the library.","evidence");
    const scope=n("scopeFailed");
    return result(zh?"本轮证据不足，暂未推荐":"Insufficient evidence for selection",
      scope?(zh?scope+" 篇缺少研究条件所需的直接证据。":"Direct evidence for required criteria was missing in "+scope+" papers."):
        (zh?failed+" 篇未通过证据核验。可到论文库查看评审记录。":failed+" failed verification. Review records are available in the library."),"evidence");
  }
  if (!screened && incomplete) return result(missed>=total?(zh?"本轮检索未完成":"Search did not complete"):(zh?"部分检索未完成":"Search coverage was incomplete"),
    zh?total+" 条来源查询中有 "+missed+" 条未完成，暂未取得可初筛的新论文。":missed+" of "+total+" source queries did not complete. No new paper reached screening.","source");
  if (screened && !deep) return result(zh?"本轮暂无入选论文":"No papers selected this round",
    zh?"初筛后暂无论文进入深评。可查看候选记录，核对研究范围。":"No paper proceeded to full review. Check candidates against the research scope.","screened");
  if (deep) return result(zh?"本轮暂无入选论文":"No papers selected this round",
    deferred?(zh?deferred+" 篇仍待续评，其余未入选。":deferred+" remain deferred. No completed review led to selection."):
      (zh?"深评后暂无论文符合全部推荐条件，可查看评审记录。":"No reviewed paper met all criteria. Review records are available in the library."),"reviewed");
  if (n("qualityContinuation")) return result(zh?"本轮续评暂无入选论文":"No selections from saved candidates",
    zh?"本轮只处理已保存的候选。":"This round only considered previously saved candidates.","continuation");
  if (total>0 && metrics.admissionExamined===0 && metrics.scanned===0 && !n("newCandidates"))
    return result(zh?"本轮没有可供初筛的论文":"No records reached screening",
      zh?"已完成 "+total+" 次来源查询，未获得可供评审的题录。可在发现进度里核对方法名和研究对象的检索词。":
        total+" source queries completed without records for review. Check the method and subject terms in Discovery.","empty");
  if (n("admissionHeld") && !n("admissionEligible")) return result(zh?"本轮暂无可送审论文":"No papers ready for review",
    zh?"检索结果中有撤稿、撤回或相关通知标记，已在送审前排除。其余记录未匹配研究范围。":
      "Retractions, withdrawals and related notices were excluded before screening. No other record matched the scope.","scope");
  if (n("admissionExamined") && !n("admissionEligible")) return result(zh?"本轮未找到切题候选":"No matching candidates found",
    zh?"合并后检查了 "+n("admissionExamined")+" 篇，暂未匹配研究范围。可核对检索词。":
      "Checked "+n("admissionExamined")+" distinct records within the search windows. Review the search terms.","scope");
  if (n("scanned") && !n("newCandidates")) return result(zh?"本轮没有新增候选":"No new candidates",
    zh?"可查看已保存的论文和本轮检索范围。":"Review saved papers and the search scope.","known");
  return result(zh?"本期暂无入选论文":"No papers selected for this edition",
    zh?"可查看检索范围和来源记录。":"Review the search scope and source records.","unknown");
}
