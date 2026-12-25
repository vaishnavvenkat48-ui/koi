"use client";

import { EvidenceProvider } from "@/components/company/Evidence";
import { Factors, OutlookCard } from "@/components/company/Overview";
import { Segmented } from "@/components/ui";
import { useMode } from "@/lib/mode";
import type { Mode } from "@/lib/api";
import sample from "./sample.json"; // the engine's own output for the synthetic company in backend/tests

const DEPTHS: { key: Mode; label: string }[] = [
  { key: "beginner", label: "Beginner" },
  { key: "intermediate", label: "Intermediate" },
  { key: "advanced", label: "Advanced" },
];

export function Demo() {
  const { mode, setMode } = useMode();
  return (
    <div data-ui className="mt-10 space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <p className="text-[16px] font-semibold">Sample Industries <span className="font-normal text-ink-400">(made-up company)</span></p>
        <Segmented options={DEPTHS} value={mode} onChange={setMode} />
      </div>
      <EvidenceProvider>
        <div className="space-y-6">
          <OutlookCard a={sample.a} report={sample.report} />
          <Factors a={sample.a} />
        </div>
      </EvidenceProvider>
    </div>
  );
}
