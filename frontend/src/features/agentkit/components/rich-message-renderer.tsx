"use client";

import { motion, AnimatePresence } from "motion/react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { Badge } from "@/components/arc/badge/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/shared/components/collapsible";
import { SortableDataTable } from "@/components/arc/sortable-data-table/sortable-data-table";
import { CopyButton as ArcCopyButton } from "@/components/arc/copy-button/copy-button";
import { Progress } from "@/components/arc/progress/progress";
import { Wallet, TrendingUp, TrendingDown, Users, CheckCircle2, XCircle, ChevronDown, Copy, Check, Coins, Bot, FileText, ArrowUpRight, FlaskConical, BarChart2, Cpu } from "lucide-react";
import { createContext, useContext, useState, type ReactNode } from "react";
import { EnsAddress } from "./ens-address";

// ── Typed rich-content payloads ──────────────────────────────────────────────

export type WalletPayload = {
  type: "wallet";
  address: string;
  usdc: string | number;
  eth: string | number;
};

export type ProposalAnalysisPayload = {
  type: "proposal_analysis";
  title: string;
  should_fund: boolean;
  confidence: number;
  funding_amount: string | number;
  reasoning: string;
};

export type MarketplacePayload = {
  type: "marketplace";
  total: number;
  agents: Array<{ agent_name: string; agent_id?: string }>;
};

export type ProposalListPayload = {
  type: "proposal_list";
  proposals: Array<{
    title: string;
    budget_raised: string | number;
    budget_required: string | number;
    status?: string;
  }>;
};

export type ProposalCreatedPayload = {
  type: "proposal_created";
  title: string;
  description: string;
  budget: string;
};

export type ResearchProgressPayload = {
  type: "research_progress";
  researchType: "drug_discovery" | "finance" | "quantum";
  progress: number;
};

export type ResearchResultPayload = {
  type: "research_result";
  researchType: "drug_discovery" | "finance" | "quantum";
  compound?: string;
  target?: string;
  binding_affinity?: string;
  selectivity?: string;
  portfolio?: string;
  var_95?: string;
  sharpe?: string;
  max_drawdown?: string;
  circuit?: string;
  original_gates?: number;
  optimized_gates?: number;
  depth_reduction?: string;
  status: string;
};

export type RichContent =
  | WalletPayload
  | ProposalAnalysisPayload
  | MarketplacePayload
  | ProposalListPayload
  | ProposalCreatedPayload
  | ResearchProgressPayload
  | ResearchResultPayload;

// ── Copy button ──────────────────────────────────────────────────────────────

function CopyButton({ text }: { text: string }) {
  return <ArcCopyButton value={text} iconOnly variant="plain" label="Copy" />;
}

// ── Wallet card ──────────────────────────────────────────────────────────────

function WalletCard({ data }: { data: WalletPayload }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="mt-2 overflow-hidden rounded-2xl ring-1 ring-border"
      style={{
        background:
          "var(--surface-muted)",
      }}
    >
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-warning/15">
          <Wallet className="h-3.5 w-3.5 text-warning" />
        </div>
        <span className="text-xs font-medium text-subtle">
          Wallet
        </span>
        <div className="ml-auto flex items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5">
          <EnsAddress address={data.address} className="text-xs text-subtle" />
          <CopyButton text={data.address} />
        </div>
      </div>
      <div className="grid grid-cols-2 divide-x divide-border">
        <div className="flex flex-col gap-0.5 px-5 py-4">
          <span className="flex items-center gap-1.5 text-xs text-faint">
            <Coins className="h-3 w-3 text-info" /> USDC
          </span>
          <span className="mt-1 font-mono text-2xl font-medium text-foreground">
            {Number(data.usdc).toLocaleString("en-US", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </span>
          <span className="text-xs text-faint">
            ≈ USD {Number(data.usdc).toFixed(2)}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 px-5 py-4">
          <span className="flex items-center gap-1.5 text-xs text-faint">
            <div className="h-2.5 w-2.5 rounded-full bg-accent/60" /> ETH
          </span>
          <span className="mt-1 font-mono text-2xl font-medium text-foreground">
            {Number(data.eth).toFixed(6)}
          </span>
          <span className="text-xs text-faint">Ethereum mainnet</span>
        </div>
      </div>
    </motion.div>
  );
}

// ── Proposal analysis card ───────────────────────────────────────────────────

function ProposalAnalysisCard({ data }: { data: ProposalAnalysisPayload }) {
  const [open, setOpen] = useState(false);
  const Icon = data.should_fund ? TrendingUp : TrendingDown;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="mt-2 overflow-hidden rounded-2xl ring-1 ring-border"
      style={{
        background: data.should_fund
          ? "var(--surface-muted)"
          : "var(--surface-muted)",
      }}
    >
      <div className="flex items-start gap-3 border-b border-border px-4 py-3">
        <div
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${data.should_fund ?"bg-success/15" : "bg-danger/15"}`}
        >
          <Icon
            className={`h-3.5 w-3.5 ${data.should_fund ?"text-success" : "text-danger"}`}
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-subtle">
            Proposal Analysis
          </p>
          <p className="mt-0.5 truncate text-sm font-medium text-foreground">
            {data.title}
          </p>
        </div>
        <Badge
          className={
            data.should_fund
              ? "bg-success/15 text-success border-success/20 shrink-0"
              : "bg-danger/15 text-danger border-danger/20 shrink-0"
          }
        >
          {data.should_fund ? (
            <CheckCircle2 className="mr-1 h-3 w-3" />
          ) : (
            <XCircle className="mr-1 h-3 w-3" />
          )}
          {data.should_fund ? "Recommend" : "Skip"}
        </Badge>
      </div>

      <div className="grid grid-cols-2 divide-x divide-border">
        <div className="px-5 py-4">
          <p className="text-xs text-faint">
            Funding Amount
          </p>
          <p className="mt-1 font-mono text-xl font-medium text-foreground">
            {data.funding_amount}{" "}
            <span className="text-sm text-subtle">USDC</span>
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-faint">
            Confidence
          </p>
          <p className="mt-1 font-mono text-xl font-medium text-foreground">
            {data.confidence}
            <span className="text-sm text-subtle">%</span>
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${data.confidence}%` }}
              transition={{ duration: 0.7, ease: "easeOut", delay: 0.2 }}
              className={`h-full rounded-full ${data.should_fund ?"bg-success" : "bg-danger"}`}
            />
          </div>
        </div>
      </div>

      <Collapsible
        open={open}
        onOpenChange={setOpen}
        className="border-t border-border"
      >
        <CollapsibleTrigger className="flex w-full items-center gap-2 px-4 py-2.5 text-xs text-subtle transition hover:text-foreground">
          <FileText className="h-3 w-3" />
          Reasoning
          <ChevronDown
            className={`ml-auto h-3 w-3 transition-transform ${open ?"rotate-180" : ""}`}
          />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <p className="px-4 pb-4 text-xs leading-relaxed text-subtle">
            {data.reasoning}
          </p>
        </CollapsibleContent>
      </Collapsible>
    </motion.div>
  );
}

// ── Marketplace card ─────────────────────────────────────────────────────────

function MarketplaceCard({ data }: { data: MarketplacePayload }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="mt-2 overflow-hidden rounded-2xl ring-1 ring-border"
      style={{
        background:
          "var(--surface-muted)",
      }}
    >
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/15">
          <Users className="h-3.5 w-3.5 text-accent" />
        </div>
        <span className="text-xs font-medium text-subtle">
          Marketplace
        </span>
        <Badge
          outline
          className="ml-auto border-border text-subtle text-xs"
        >
          {data.total} agent{data.total !== 1 ? "s" : ""}
        </Badge>
      </div>

      {data.agents.length === 0 ? (
        <p className="px-4 py-4 text-xs text-faint">
          No agents registered yet.
        </p>
      ) : (
        <div className="divide-y divide-border">
          {data.agents.map((agent, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.06, duration: 0.25 }}
              className="flex items-center gap-3 px-4 py-3 hover:bg-surface-muted transition-colors"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-muted text-sm">
                <Bot className="h-3.5 w-3.5 text-accent" />
              </div>
              <span className="text-sm text-foreground">{agent.agent_name}</span>
              <ArrowUpRight className="ml-auto h-3.5 w-3.5 text-faint" />
            </motion.div>
          ))}
        </div>
      )}
    </motion.div>
  );
}

// ── Proposal list card ───────────────────────────────────────────────────────

function ProposalListCard({ data }: { data: ProposalListPayload }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="mt-2 overflow-hidden rounded-2xl ring-1 ring-border"
      style={{ background: "color-mix(in oklab, var(--foreground) 3%, transparent)" }}
    >
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-info/15">
          <FileText className="h-3.5 w-3.5 text-info" />
        </div>
        <span className="text-xs font-medium text-subtle">
          Proposals
        </span>
      </div>
      <div className="overflow-x-auto">
        <SortableDataTable
          caption="Proposals"
          rowKey="title"
          rows={data.proposals.map((p) => ({
            title: p.title,
            raised: p.budget_raised,
            required: p.budget_required,
            progress: Number(p.budget_required) > 0 ? Math.min(100, Math.round((Number(p.budget_raised) / Number(p.budget_required)) * 100)) : 0,
          }))}
          columns={[
            { key: "title", label: "Title", sortable: true },
            { key: "raised", label: "Raised", numeric: true },
            { key: "required", label: "Required", numeric: true },
            { key: "progress", label: "Progress", sortable: true, render: (v) => <Progress value={v as number} showValue /> },
          ]}
        />
      </div>
    </motion.div>
  );
}


// ── Proposal created card ────────────────────────────────────────────────────

function ProposalCreatedCard({ data }: { data: ProposalCreatedPayload }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="mt-2 overflow-hidden rounded-2xl ring-1 ring-border"
      style={{
        background:
          "var(--surface-muted)",
      }}
    >
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-success/15">
          <CheckCircle2 className="h-3.5 w-3.5 text-success" />
        </div>
        <span className="text-xs font-medium text-subtle">
          Proposal Submitted
        </span>
      </div>
      <div className="space-y-2 px-5 py-4">
        <div>
          <p className="text-xs text-faint">Title</p>
          <p className="mt-0.5 text-sm font-medium text-foreground">{data.title}</p>
        </div>
        <div>
          <p className="text-xs text-faint">Description</p>
          <p className="mt-0.5 text-xs text-foreground">{data.description}</p>
        </div>
        <div>
          <p className="text-xs text-faint">Budget</p>
          <p className="mt-0.5 font-mono text-sm font-medium text-success">
            {data.budget} <span className="text-xs font-normal text-subtle">USDC</span>
          </p>
        </div>
      </div>
    </motion.div>
  );
}

// ── Research progress card ───────────────────────────────────────────────────

const RESEARCH_LABELS: Record<ResearchProgressPayload["researchType"], string> = {
  drug_discovery: "Drug Discovery",
  finance: "Finance Analysis",
  quantum: "Quantum Circuit",
};

function ResearchProgressCard({ data }: { data: ResearchProgressPayload }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="mt-2 overflow-hidden rounded-2xl ring-1 ring-border"
      style={{ background: "color-mix(in oklab, var(--foreground) 4%, transparent)" }}
    >
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface-muted">
          <FlaskConical className="h-3.5 w-3.5 text-success" />
        </div>
        <span className="text-xs font-medium text-subtle">
          {RESEARCH_LABELS[data.researchType]}
        </span>
        <span className="ml-auto text-xs text-faint">Running…</span>
      </div>
      <div className="px-5 py-4">
        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
          <motion.div
            initial={{ width: "0%" }}
            animate={{ width: "100%" }}
            transition={{ duration: 3, ease: "easeInOut" }}
            className="h-full rounded-full bg-success"
          />
        </div>
      </div>
    </motion.div>
  );
}

// ── Research result card ─────────────────────────────────────────────────────

type MetricRow = { label: string; value: string };

function ResearchResultCard({ data }: { data: ResearchResultPayload }) {
  let accent = "teal";
  let rows: MetricRow[] = [];
  let Icon = FlaskConical;

  if (data.researchType === "drug_discovery") {
    accent = "teal";
    Icon = FlaskConical;
    rows = [
      { label: "Compound", value: data.compound ?? "-" },
      { label: "Target", value: data.target ?? "-" },
      { label: "Binding Affinity", value: data.binding_affinity ?? "-" },
      { label: "Selectivity", value: data.selectivity ?? "-" },
      { label: "Status", value: data.status },
    ];
  } else if (data.researchType === "finance") {
    accent = "sky";
    Icon = BarChart2;
    rows = [
      { label: "Portfolio", value: data.portfolio ?? "-" },
      { label: "VaR 95%", value: data.var_95 ?? "-" },
      { label: "Sharpe Ratio", value: data.sharpe ?? "-" },
      { label: "Max Drawdown", value: data.max_drawdown ?? "-" },
      { label: "Status", value: data.status },
    ];
  } else {
    accent = "violet";
    Icon = Cpu;
    rows = [
      { label: "Circuit", value: data.circuit ?? "-" },
      { label: "Original Gates", value: String(data.original_gates ?? "-") },
      { label: "Optimized Gates", value: String(data.optimized_gates ?? "-") },
      { label: "Depth Reduction", value: data.depth_reduction ?? "-" },
      { label: "Status", value: data.status },
    ];
  }

  const accentClasses: Record<string, { bg: string; text: string; bar: string }> = {
    teal: { bg: "bg-success/15", text: "text-success", bar: "bg-success" },
    sky: { bg: "bg-info/15", text: "text-info", bar: "bg-info" },
    violet: { bg: "bg-accent/15", text: "text-accent", bar: "bg-accent" },
  };
  const ac = accentClasses[accent];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="mt-2 overflow-hidden rounded-2xl ring-1 ring-border"
      style={{ background: "color-mix(in oklab, var(--foreground) 4%, transparent)" }}
    >
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <div className={"flex h-7 w-7 items-center justify-center rounded-lg" + ac.bg}>
          <Icon className={"h-3.5 w-3.5" + ac.text} />
        </div>
        <span className="text-xs font-medium text-subtle">
          {RESEARCH_LABELS[data.researchType]}, Result
        </span>
      </div>
      <div className="divide-y divide-border">
        {rows.map((row, i) => (
          <div key={i} className="flex items-center justify-between px-5 py-2.5">
            <span className="text-xs text-subtle">{row.label}</span>
            <span className={"font-mono text-xs font-medium" + ac.text}>{row.value}</span>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

// ── Markdown prose ───────────────────────────────────────────────────────────

type HastNode = { type: string; value?: string; children?: HastNode[]; properties?: { className?: unknown } };

function hastText(node: HastNode | undefined): string {
  if (!node) return "";
  return node.value ?? (node.children ?? []).map(hastText).join("");
}

// Lets `code` know it sits inside a fenced block, which react-markdown v10 no longer passes.
const InCodeBlock = createContext(false);

function CodeCopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }, () => undefined);
      }}
      className="flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-white/50 transition-colors hover:bg-white/8 hover:text-white/85"
      aria-label={copied ? "Copied" : "Copy code"}
    >
      {copied ? <Check className="h-3 w-3" aria-hidden /> : <Copy className="h-3 w-3" aria-hidden />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function CodeBlock({ node, children }: { node?: HastNode; children?: ReactNode }) {
  const code = node?.children?.find((child) => child.type === "element");
  const classes = code?.properties?.className;
  const language = (Array.isArray(classes) ? classes : [])
    .map(String)
    .find((name) => name.startsWith("language-"))
    ?.slice("language-".length);
  return (
    <div className="my-3 overflow-hidden rounded-lg bg-black/40 ring-1 ring-white/8">
      <div className="flex items-center justify-between border-b border-white/6 px-3 py-1">
        <span className="font-mono text-[11px] text-white/40">{language ?? "text"}</span>
        <CodeCopyButton text={hastText(code).replace(/\n$/, "")} />
      </div>
      <pre className="overflow-x-auto px-3 py-2.5 font-mono text-[12px] leading-relaxed text-white/85">
        <InCodeBlock.Provider value>{children}</InCodeBlock.Provider>
      </pre>
    </div>
  );
}

function InlineOrBlockCode({ className, children }: { className?: string; children?: ReactNode }) {
  const inBlock = useContext(InCodeBlock);
  return inBlock ? (
    <code className={className}>{children}</code>
  ) : (
    <code className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[12px] text-amber-300/85 [overflow-wrap:anywhere]">
      {children}
    </code>
  );
}

const MARKDOWN_COMPONENTS: Components = {
  p: ({ children }) => (
    <p className="mb-3 text-[13px] leading-relaxed text-white/85 last:mb-0">{children}</p>
  ),
  strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
  em: ({ children }) => <em className="italic text-white/75">{children}</em>,
  del: ({ children }) => <del className="text-white/45 line-through">{children}</del>,
  // Omit `...props` — react-markdown's @types/react copy conflicts with the
  // project's Ref types when `ref` is spread onto intrinsic elements.
  pre: ({ node, children }) => <CodeBlock node={node as HastNode | undefined}>{children}</CodeBlock>,
  code: ({ className, children }) => (
    <InlineOrBlockCode className={className}>{children}</InlineOrBlockCode>
  ),
  ul: ({ children, className }) => (
    <ul
      className={`my-2 space-y-1 pl-5 text-[13px] text-white/80 marker:text-white/35 ${
        className?.includes("contains-task-list") ? "list-none pl-1" : "list-disc"
      }`}
    >
      {children}
    </ul>
  ),
  ol: ({ children, start }) => (
    <ol start={start} className="my-2 list-decimal space-y-1 pl-5 text-[13px] text-white/80 marker:text-white/45">
      {children}
    </ol>
  ),
  li: ({ children }) => (
    <li className="pl-0.5 leading-relaxed [&>ol]:my-1 [&>p]:mb-1 [&>ul]:my-1">{children}</li>
  ),
  input: ({ checked }) => (
    <input type="checkbox" checked={Boolean(checked)} readOnly disabled className="mr-1.5 align-middle accent-amber-400" />
  ),
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto rounded-lg ring-1 ring-white/8">
      <table className="w-full border-collapse text-[12px]">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-white/5">{children}</thead>,
  th: ({ children, style }) => (
    <th style={style} className="px-3 py-2 text-left text-[11px] font-semibold text-white/60">
      {children}
    </th>
  ),
  td: ({ children, style }) => (
    <td style={style} className="border-t border-white/5 px-3 py-2 align-top text-white/75">
      {children}
    </td>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-3 border-l-2 border-amber-400/40 pl-3 text-white/60 [&>p]:text-white/60">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-4 border-white/10" />,
  h1: ({ children }) => <h1 className="mb-2 mt-4 text-base font-bold text-white first:mt-0">{children}</h1>,
  h2: ({ children }) => (
    <h2 className="mb-2 mt-4 text-[15px] font-semibold text-white/95 first:mt-0">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-1.5 mt-3 text-[14px] font-semibold text-white/90 first:mt-0">{children}</h3>
  ),
  h4: ({ children }) => (
    <h4 className="mb-1 mt-3 text-[13px] font-semibold text-white/85 first:mt-0">{children}</h4>
  ),
  h5: ({ children }) => <h5 className="mb-1 mt-2 text-[13px] font-medium text-white/80">{children}</h5>,
  h6: ({ children }) => <h6 className="mb-1 mt-2 text-[12px] font-medium text-white/60">{children}</h6>,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="text-amber-400/85 underline underline-offset-2 transition-colors [overflow-wrap:anywhere] hover:text-amber-300"
    >
      {children}
    </a>
  ),
  img: ({ src, alt }) =>
    typeof src === "string" ? (
      // Agent-supplied URLs of unknown size; next/image needs known hosts and dimensions.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt ?? ""} loading="lazy" className="my-2 max-h-96 max-w-full rounded-lg" />
    ) : null,
};

function MarkdownContent({ content }: { content: string }) {
  return (
    <div className="min-w-0 break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={MARKDOWN_COMPONENTS}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

// ── Main export ──────────────────────────────────────────────────────────────

interface RichMessageRendererProps {
  content: string;
  richContent?: RichContent;
}

export function RichMessageRenderer({
  content,
  richContent,
}: RichMessageRendererProps) {
  return (
    <AnimatePresence>
      <div>
        {content && <MarkdownContent content={content} />}
        {richContent?.type === "wallet" && <WalletCard data={richContent} />}
        {richContent?.type === "proposal_analysis" && (
          <ProposalAnalysisCard data={richContent} />
        )}
        {richContent?.type === "marketplace" && (
          <MarketplaceCard data={richContent} />
        )}
        {richContent?.type === "proposal_list" && (
          <ProposalListCard data={richContent} />
        )}
        {richContent?.type === "proposal_created" && (
          <ProposalCreatedCard data={richContent} />
        )}
        {richContent?.type === "research_progress" && (
          <ResearchProgressCard data={richContent} />
        )}
        {richContent?.type === "research_result" && (
          <ResearchResultCard data={richContent} />
        )}
      </div>
    </AnimatePresence>
  );
}
