# Warrant admin-boundary audit (3 December 2026)

## Original problem and root cause

The MCP bearer-token gate protected tool calls, but `/admin` was mounted without an authentication middleware. Anyone who could reach the gateway could create grants, decide approvals, revoke grants, or invoke the provider fault controls. Several handlers also accepted a caller-supplied `x-user-id`, which is not an identity proof.

## Change

Every `/admin` path now passes a server-side bearer-token gate. `WARRANT_ADMIN_TOKEN` must have at least 32 characters; missing or short configuration returns 503, while missing or wrong credentials return 401. The credential comparison uses fixed-size SHA-256 digests and `timingSafeEqual`. The existing local demonstration is available only with explicit `WARRANT_DEMO_ADMIN_MODE=1` outside production; `npm run dev` sets this flag and binds the gateway to loopback. Production refuses demo mode even if the flag is set.

```mermaid
flowchart LR
  A[Admin request] --> G[Server-side credential gate]
  G -->|Valid bearer token| R[Grant and approval routes]
  G -->|Missing configuration| X[503: disabled]
  G -->|Wrong token| Y[401: denied]
  M[MCP bearer identity] --> T[Tool routes]
```

## Reproduce and measured checks

Run the project on Node 22, then `npm run build`, `npm run test`, and `npm run test:siege`. On this branch, the build passed, 66 gateway tests passed (including two new admin-boundary tests), the siege package test passed, and a separate 11/11 scenario run passed. `npm run audit:verify` verified an empty local genesis ledger; it did **not** verify a populated production ledger. These are local test results. No live endpoint or AWS account was changed.

## Remaining limits

The token is a shared administrative credential, not a per-user session. The current browser demo calls admin endpoints directly, so a protected public admin UI requires a backend session proxy and individual authorization; the admin secret must never be sent to the browser. With no configured token, production admin operations remain disabled. The mock providers and Alexa client remain simulations. A local siege scorecard does not certify a deployed system.

**Verified resume bullet:** “Closed an unauthenticated admin API in an MCP safety gateway; added production fail-closed bearer authorization and regression tests while preserving an explicit loopback demo mode.”
