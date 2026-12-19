"use client";

import { useEffect } from "react";
import { watchChunkPreloads } from "../../lib/client-chunk-recovery";
import ResearchApp from "../research-app";

export default function DemoWorkspace() {
  useEffect(watchChunkPreloads, []);
  return <ResearchApp demo user={{ userId: "demo-visitor", displayName: "Demo", email: "", fullName: null }} />;
}
