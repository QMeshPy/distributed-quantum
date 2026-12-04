export const API = {
  AUTH: {
    ALL: "/api/auth/*",
    CHECK_EMAIL: "/api/auth/check-email",
    STRIPE_WEBHOOK: "/api/auth/stripe/webhook",
  },
  CHAINS: "/api/chains",
  BILLING: {
    CREDITS: "/api/billing/credits",
    CREDITS_CHECKOUT: "/api/billing/credits/checkout",
    CONNECT: "/api/billing/connect",
    CONNECT_ONBOARD: "/api/billing/connect/onboard",
    CONNECT_DASHBOARD: "/api/billing/connect/dashboard",
  },
  DASHBOARD: {
    ROOT: "/api/dashboard",
    STATS: "/api/dashboard/stats",
    ACTIVITY: "/api/dashboard/activity",
  },
  RUNS: {
    LIST: "/api/runs",
    CREATE: "/api/runs",
    DETAIL: (id: string) => `/api/runs/${id}` as const,
    PLAN: (planId: string) => `/api/runs/plan/${planId}` as const,
  },
  X402: {
    ROOT: "/api/x402",
    QUANTUM_RUNS: "/api/x402/quantum/runs",
    QUANTUM_RUN: (jobId: string) =>
      `/api/x402/quantum/runs/${jobId}` as const,
    OPTIONS_RUNS: "/api/x402/options/runs",
    OPTIONS_RUN: (jobId: string) =>
      `/api/x402/options/runs/${jobId}` as const,
    RISK_RUNS: "/api/x402/risk/runs",
    RISK_RUN: (jobId: string) => `/api/x402/risk/runs/${jobId}` as const,
    FINANCE_RUNS: "/api/x402/finance/runs",
    FINANCE_RUN: (jobId: string) => `/api/x402/finance/runs/${jobId}` as const,
    PHARMA_RUNS: "/api/x402/pharma/runs",
    PHARMA_RUN: (jobId: string) => `/api/x402/pharma/runs/${jobId}` as const,
  },
  PROVENANCE: {
    VERIFY: (bundleId: string) => `/api/provenance/${encodeURIComponent(bundleId)}/verify` as const,
  },
  OPTIONS: {
    LIST: "/api/options",
    CREATE: "/api/options",
    BATCH: "/api/options/batch",
    JOB: (jobId: string) => `/api/options/${jobId}` as const,
  },
  RISK: {
    LIST: "/api/risk",
    CREATE: "/api/risk",
    ANALYZE_WALLET: "/api/risk/analyze-wallet",
    JOB: (jobId: string) => `/api/risk/${jobId}` as const,
  },
  FINANCE: {
    LIST: "/api/finance",
    CREATE: "/api/finance",
    ARBITRUM_REPLAY: "/api/finance/arbitrum",
    TOKENIZED_ASSETS: "/api/finance/tokenized-assets",
    TOKENIZED_PORTFOLIO: "/api/finance/tokenized-portfolio",
    JOB: (jobId: string) => `/api/finance/${jobId}` as const,
    COMPARISON: (jobId: string) =>
      `/api/finance/${jobId}/comparison` as const,
  },
  NETWORK: {
    TOPOLOGY: "/api/network/topology",
    PEERS: "/api/network/peers",
    PEER: (id: string) => `/api/network/peers/${id}` as const,
    SERVICES: "/api/network/services",
    FIDELITY: (nodeId: string) =>
      `/api/network/fidelity/${nodeId}` as const,
    STATS: "/api/network/stats",
    NODES_MINE: "/api/network/nodes/mine",
    NODE_SCRIPT: "/api/network/node-script",
  },
  VAULT: {
    PIN: "/api/vault/pin",
    UNPIN: (cid: string) => `/api/vault/pin/${cid}` as const,
    QUOTA: (service: string) => `/api/vault/quota/${service}` as const,
    PINS: "/api/vault/pins",
    PIN_METADATA: (cid: string) => `/api/vault/pins/${cid}` as const,
  },
  PHARMA: {
    LIST: "/api/pharma",
    SUBMIT: "/api/pharma",
    STRUCTURE: (id: string) => `/api/pharma/structures/${encodeURIComponent(id)}` as const,
    JOB: (id: string) => `/api/pharma/${id}` as const,
    CANCEL: (id: string) => `/api/pharma/${id}` as const,
    LIVE: (id: string) => `/api/pharma/${id}/live` as const,
  },
} as const;


export const API_AGENTKIT = {
  WALLET:          "/api/agentkit/wallet",
  WALLET_CREATE:   "/api/agentkit/wallet",
  WALLET_TRANSFER: "/api/agentkit/wallet/transfer",
  WALLET_TX:       "/api/agentkit/wallet/transactions",
  ENS_RESOLVE:     "/api/agentkit/ens/resolve",
  ENS_REVERSE:     "/api/agentkit/ens/reverse",
  PROPOSALS:       "/api/agentkit/proposals",
  PROPOSAL:        (id: string) => `/api/agentkit/proposals/${id}` as const,
  MARKETPLACE:     "/api/agentkit/marketplace",
  AGENT:           (id: string) => `/api/agentkit/marketplace/${id}` as const,
  AGENTS:          "/api/agentkit/agents",
  AGENT_ANALYZE:   (id: string) => `/api/agentkit/agents/${id}/analyze` as const,
  NOTIFICATIONS:   "/api/agentkit/notifications",
  NEAR_PREPARE:    "/api/agentkit/near/prepare",
  NEAR_PUBLISH:    (requestId: string) =>
    `/api/agentkit/near/requests/${encodeURIComponent(requestId)}` as const,
  NEAR_STATUS:     (jobId: string) =>
    `/api/agentkit/near/jobs/${encodeURIComponent(jobId)}` as const,
} as const;
