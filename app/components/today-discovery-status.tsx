type ScanOrigin = {
  scanMode?: "full" | "fresh_only" | "quality_queue";
  triggerSource?: string;
  resumeOfJobId?: string | null;
};

export function discoveryTriggerLabel(job: ScanOrigin | null, locale: "zh" | "en") {
  if (!job) return "";
  const zh = locale === "zh";
  if (job.scanMode === "quality_queue") {
    return job.triggerSource === "manual"
      ? (zh ? "手动评审已有候选" : "Manually reviewing saved candidates")
      : (zh ? "自动接续已有候选" : "Automatically continuing saved candidates");
  }
  if (job.resumeOfJobId) {
    return job.triggerSource === "manual"
      ? (zh ? "手动恢复上次扫描" : "Manually resuming the previous scan")
      : (zh ? "自动恢复上次扫描" : "Automatically resuming the previous scan");
  }
  if (job.triggerSource === "manual") return zh ? "手动扫描" : "Manual scan";
  if (job.triggerSource === "visit") return zh ? "今日首次检索" : "First search of the day";
  return "";
}

export function TodayDiscoveryStatus({state, phase, trigger, href, locale}: {
  state: "running" | "error" | "idle";
  phase: string;
  trigger: string;
  href: string;
  locale: "zh" | "en";
}) {
  if (state === "idle") return null;
  const zh = locale === "zh";
  const running = state === "running";
  const message = running
    ? phase || (zh ? "正在读取扫描进度" : "Loading scan progress")
    : (zh ? "文献处理暂时中断" : "Literature processing paused");
  return (
    <div className="pi-today-discovery">
      <span className="pi-today-discovery-status" role="status">
        {message}{running && trigger && <span className="pi-today-discovery-trigger"> · {trigger}</span>}
      </span>
      <a href={href}>{running ? (zh ? "查看进度" : "View progress") : (zh ? "查看原因与恢复" : "View recovery options")} <span aria-hidden="true">→</span></a>
    </div>
  );
}
