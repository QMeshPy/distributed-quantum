import { ExternalLink } from "lucide-react";
import type { LiveJobState } from "../types-live";
import type { PharmaJob, PipelineLogEntry } from "../types";
import { STAGE_ICONS } from "../lib/pharma-stage-config";

const SOURCES = {
  lipinski: { label: "Lipinski et al.", url: "https://doi.org/10.1016/S0169-409X%2896%2900423-1" },
  brics: { label: "Degen et al. on BRICS", url: "https://doi.org/10.1002/cmdc.200800178" },
  vqe: { label: "Peruzzo et al. on VQE", url: "https://doi.org/10.1038/ncomms5213" },
  qaoa: { label: "Farhi et al. on QAOA", url: "https://arxiv.org/abs/1411.4028" },
} as const;

const STAGES: Record<string, { title: string; explanation: string; output: string; source?: keyof typeof SOURCES }> = {
  queued: { title: "Queued for processing", explanation: "The server has accepted the run and is waiting for its background worker to start.", output: "The first stage will appear here when the worker starts." },
  init: { title: "Initialize the run", explanation: "The worker records the submitted PDB ID and initializes the pipeline with the requested settings.", output: "The deposited reference structure can already be viewed below." },
  filtering: { title: "Check the starting input", explanation: "If this run has an optimization seed, the pipeline checks its structure and estimates basic molecular properties.", output: "The workflow then carries the seed forward or starts from a generated pool.", source: "lipinski" },
  generating: { title: "Choose a working structure", explanation: "A supplied optimization seed is carried forward. Otherwise, the generator proposes a pool and the pipeline selects a structure to evaluate.", output: "The working structure becomes visible as soon as it is selected." },
  fragmenting: { title: "Split the working structure", explanation: "The pipeline identifies pieces of the current molecular graph to evaluate independently. The working drawing shows the whole structure for this iteration.", output: "The resulting fragments become inputs to the electronic-property calculations.", source: "brics" },
  vqe_computing: { title: "Evaluate fragments", explanation: "The coordinator checks cached results and prepares jobs for the remaining fragments. Connected workers then estimate each fragment’s electronic properties.", output: "Task counts update as workers report results. Once this stage finishes, the pipeline can evaluate placements.", source: "vqe" },
  docking: { title: "Evaluate fragment placements", explanation: "The optimizer evaluates placements on a simulated grid using the available fragment results. Larger sets may run in multiple passes.", output: "A placement estimate will be passed to scoring.", source: "qaoa" },
  scoring: { title: "Estimate affinity and check properties", explanation: "The scoring model estimates affinity from the simulated placement. A separate check evaluates properties such as molecular weight and lipophilicity.", output: "The score and property estimates populate the trajectory and the evaluated-ligand table." },
  refining: { title: "Review the working structure", explanation: "The workflow uses the current estimates to decide whether to keep the structure or try a revised one on the next iteration.", output: "An accepted revision appears as the working structure. Scored structures remain in the trajectory." },
  completed: { title: "Run complete", explanation: "The worker saved the available results and the run log.", output: "Select a pipeline stage to review its recorded activity." },
  failed: { title: "Run failed", explanation: "The worker reported an error while processing this run.", output: "Review the run error and the last recorded stage." },
  cancelled: { title: "Run cancelled", explanation: "The run was cancelled during processing.", output: "Previously recorded activity is shown below when available." },
};

export function PharmaStageInspector({ stage, current, isRunning, live, lines, status, lastUpdate, delayed, stageSeconds, recordedTime, onReturn }: {
  stage: string; current: string; isRunning: boolean; live?: LiveJobState | null; lines: PipelineLogEntry[];
  status: PharmaJob["status"]; lastUpdate: number; delayed: boolean; stageSeconds: string | null; onReturn: () => void;
  recordedTime?: string | null;
}) {
  const explanation = STAGES[stage] ?? STAGES.init;
  const active = isRunning && stage === current;
  const work = active ? live?.work : null;
  const source = explanation.source && SOURCES[explanation.source];
  const iterationStart = active && stage !== "init" && stage !== "filtering" && stage !== "generating"
    ? lines.findLastIndex((line) => line.level === "iter")
    : -1;
  const events = lines.slice(iterationStart + 1).filter((line) => line.stage === stage).slice(-3).reverse();

  return (
    <section className="grid gap-5 rounded-xl border border-sky-400/20 bg-sky-400/[0.045] p-4 sm:p-5 lg:grid-cols-[1.25fr_1fr]" aria-label="Pipeline stage details">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold text-white">{explanation.title}</h2>
          {active && <span className="rounded-full bg-sky-400/15 px-2 py-0.5 text-xs text-sky-200">{status === "queued" ? "Queued" : "In progress"}</span>}
          {active && stageSeconds && <span className="font-mono text-xs text-white/55">{stageSeconds} in this stage</span>}
        </div>
        <p className="text-sm leading-relaxed text-white/75">{explanation.explanation}</p>
        <p className="text-sm leading-relaxed text-white/60">{explanation.output}</p>
        {source && <a className="inline-flex items-center gap-1 text-xs text-sky-300 hover:underline" href={source.url} target="_blank" rel="noreferrer">{source.label} <ExternalLink className="size-3" aria-hidden /></a>}
      </div>
      <div className="min-w-0 space-y-2 border-white/10 lg:border-l lg:pl-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/60">
          <span>{active ? "Background activity" : "Recorded activity"}</span>
          {recordedTime && <span className="font-mono">{recordedTime} over finished passes</span>}
          {stage !== current && <button type="button" className="text-sky-300 hover:underline" onClick={onReturn}>{isRunning ? `Back to ${STAGE_ICONS[current]?.label ?? "current stage"}` : "Back to run outcome"}</button>}
        </div>
        {work && (
          <div className="rounded-lg bg-black/25 px-3 py-2 text-sm text-white/90" role="status">
            <span>{work.label}</span>
            {work.total != null && work.total > 0 && work.completed != null && <span className="ml-2 font-mono text-xs text-sky-200">{work.completed} / {work.total}</span>}
          </div>
        )}
        {events.length > 0 ? (
          <ul className="space-y-1.5 text-xs leading-relaxed text-white/70">
            {events.map((event, i) => <li key={`${event.ts}-${event.level}-${i}`} className="break-words [overflow-wrap:anywhere]">{event.message.replace(/\s+SMILES:\S+$/, "")}</li>)}
          </ul>
        ) : <p className="text-xs text-white/55">{active ? "Waiting for the next worker update." : "No events were recorded for this stage."}</p>}
        {active && <p className={`text-xs ${delayed ? "text-amber-300" : "text-white/55"}`}>{delayed ? "Updates delayed · showing the last received state" : lastUpdate ? `Last checked ${new Date(lastUpdate).toLocaleTimeString()}` : "Connecting to live updates…"}</p>}
      </div>
    </section>
  );
}
