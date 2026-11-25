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

export function TodayDiscoveryStatus({state, phase, trigger, locale}: {
  state: "running" | "error" | "idle";
  phase: string;
  trigger: string;
  locale: "zh" | "en";
}) {
  if (state === "idle") return null;
  const zh = locale === "zh";
  const running = state === "running";
  const message = running
    ? phase
    : (zh ? "文献处理暂时中断" : "Literature processing paused");
  return (
    <span className="pi-today-discovery-status" role="status" title={running && trigger ? message + " · " + trigger : message}>
      {message}{running && trigger && <span className="pi-today-discovery-trigger"> · {trigger}</span>}
    </span>
  );
}
