import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PharmaStageInspector } from "../src/features/pharma/components/pharma-stage-inspector";
import { benchmarkMeasurements, benchmarkReference } from "../src/features/pharma/lib/pharma-benchmark";
import { parsePdbReference } from "../src/features/pharma/lib/pdb-reference";
import { parseScienceLog, recordedStageSeconds } from "../src/features/pharma/lib/pharma-science";
import { pharmaSubmission } from "../src/features/pharma/lib/pharma-submission";

test("recovers the actual working structure from an older run before its first score", () => {
  const report = parseScienceLog([
    { message: "Iteration 1/3" },
    { message: "Stage 3 — fragment decomposition: CCO" },
    { message: "Stage 4 — VQE for 2 fragment(s)" },
  ]);
  expect(report.workingCandidate).toEqual({ iteration: 1, smiles: "CCO" });
  expect(report.molecules).toEqual([]);
  const next = parseScienceLog([{ message: "Stage 3 — fragment decomposition: CCO" }, { message: "Iteration 2/3" }]);
  expect(next.workingCandidate).toBeNull();
});

test("custom submission normalizes PDB IDs and only sends a visible seed", () => {
  const fields = { target_pdb_id: " 1iep ", seed_source: "provided", initial_ligand_smiles: " CCO ", max_iterations: 4, candidate_count: 35 };
  expect(pharmaSubmission.parse({ ...fields, mode: "optimization" })).toEqual({
    mode: "optimization", target_pdb_id: "1IEP", initial_ligand_smiles: "CCO", max_iterations: 4, candidate_count: 35,
  });
  expect(pharmaSubmission.parse({ ...fields, mode: "discovery" }).initial_ligand_smiles).toBeUndefined();
  expect(pharmaSubmission.safeParse({ ...fields, mode: "discovery", initial_ligand_smiles: "C".repeat(501) }).success).toBe(true);
  expect(pharmaSubmission.safeParse({ ...fields, mode: "optimization", initial_ligand_smiles: "C".repeat(501) }).success).toBe(false);
  expect(pharmaSubmission.safeParse({ ...fields, mode: "discovery", target_pdb_id: "../1IEP" }).success).toBe(false);
});

test("a seed is submitted only when the user chooses one", () => {
  const fields = { mode: "optimization", target_pdb_id: "1IEP", max_iterations: 4, candidate_count: 35 };
  const pool = pharmaSubmission.parse({ ...fields, seed_source: "generated", initial_ligand_smiles: "CCO" });
  expect(pool.initial_ligand_smiles).toBeUndefined();
  expect(pool).not.toHaveProperty("seed_source");
  expect(pharmaSubmission.safeParse({ ...fields, seed_source: "provided", initial_ligand_smiles: " " }).success).toBe(false);
});

test("benchmarks only supplied matched-assay measurements against the curated reference", () => {
  const input = { endpoint: "IC50", unit: "nM", assay: "report-4", matched: true, candidateValue: 25, referenceValue: 50 };
  expect(benchmarkReference(" 1iep ")?.name).toBe("Imatinib");
  expect(benchmarkReference("4HHB")).toBeUndefined();
  expect(benchmarkMeasurements.parse(input)).toMatchObject({ direction: "lower", referenceToCandidateRatio: 2 });
  expect(benchmarkMeasurements.parse({ ...input, candidateValue: 50 }).direction).toBe("equal");
  expect(benchmarkMeasurements.parse({ ...input, candidateValue: 100 }).direction).toBe("higher");
  expect(benchmarkMeasurements.safeParse({ ...input, matched: false }).success).toBe(false);
  expect(benchmarkMeasurements.safeParse({ ...input, assay: " " }).success).toBe(false);
  expect(benchmarkMeasurements.safeParse({ ...input, candidateValue: 0 }).success).toBe(false);
  expect(benchmarkMeasurements.safeParse({ ...input, candidateValue: Infinity }).success).toBe(false);
});

test("uses the PubMed field returned by RCSB when the primary citation lacks a DOI", () => {
  const reference = parsePdbReference("1IEP", {
    struct: { title: "Crystal structure of the c-Abl kinase domain" },
    exptl: [{ method: "X-RAY DIFFRACTION" }],
    rcsb_entry_info: { resolution_combined: [2.1] },
    rcsb_primary_citation: { title: "Crystal structures of the kinase domain of c-Abl", year: 2002, pdbx_database_id_PubMed: 12154025 },
  });
  expect(reference.resolution).toBe(2.1);
  expect(reference.citation?.url).toBe("https://pubmed.ncbi.nlm.nih.gov/12154025/");
});

test("shows current activity before scoring and excludes the previous iteration's events", () => {
  const html = renderToStaticMarkup(createElement(PharmaStageInspector, {
    stage: "vqe_computing",
    current: "vqe_computing",
    isRunning: true,
    status: "running",
    live: { work: { label: "Preparing fragment tasks", completed: 2, total: 5 } },
    lines: [
      { ts: "1", level: "vqe", stage: "vqe_computing", message: "Old worker result" },
      { ts: "2", level: "iter", stage: "iteration", message: "Iteration 2/3" },
      { ts: "3", level: "vqe", stage: "vqe_computing", message: "Checking cache" },
    ],
    stageSeconds: "17s",
    delayed: false,
  }));
  expect(html).toContain("2 / 5");
  expect(html).toContain("17s in this stage");
  expect(html).toContain("Checking cache");
  expect(html).not.toContain("Old worker result");
});

test("counts the interval from entry to exit for each recorded pass through a stage", () => {
  const lines = [
    ["vqe_computing", "00:00:02"],
    ["vqe_computing", "00:00:13"],
    ["docking", "00:00:15"],
    ["iteration", "00:00:17"],
    ["vqe_computing", "00:00:20"],
    ["docking", "00:00:26"],
    ["completed", "00:00:28"],
  ].map(([stage, time]) => ({ stage, ts: `2026-01-01T${time}Z` }));
  const durations = recordedStageSeconds(lines);
  expect(durations.get("vqe_computing")).toBe(19);
  expect(durations.get("docking")).toBe(7);
  expect(durations.has("completed")).toBe(false);
});
