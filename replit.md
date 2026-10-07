# Workspace

## Overview

pnpm workspace monorepo using TypeScript. **Set Menu (سيت منيو)** is an Arabic-first restaurant discovery and management platform with three portals:

- **Visitor app** (`/`, `/cafes`, `/restaurant/:id`, `/favorites`) — browse restaurants by city, filter by cuisine/type, save favorites, view set-menu packages, call/navigate/share actions.
- **Owner dashboard** (`/vendor/*`) — manage profile, galleries, meal packages, branches, subscriptions, ads, invoices, and messages.
- **Admin dashboard** (`/admin`) — manage staff, approve/reject restaurants, manage subscriptions, owner accounts, audit trail, and ads.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec at `lib/api-spec/openapi.yaml`)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite + Tailwind CSS + shadcn/ui

## Artifacts

- `artifacts/api-server` — shared Express API served under `/api`
- `artifacts/set-menu` — Set Menu web app served at `/`
- `artifacts/mockup-sandbox` — canvas/mockup preview environment

## Routing Structure (set-menu)

| Path prefix | Layout | Auth |
|---|---|---|
| `/`, `/cafes`, `/restaurant/:id`, `/favorites` | `VisitorLayout` | Public |
| `/vendor/*` | `DashboardLayout` | Owner session |
| `/admin` | `DashboardLayout` | Admin session |
| `/management/*` | — | Redirects to new paths |

## Security Features

- **Session fixation prevention**: `session.regenerate()` on every login (owner + admin)
- **Brute-force protection**: In-memory rate limiter — 10 failures / 15 min → HTTP 429, keyed by IP+email. Applied to both owner login and admin login. (`src/lib/loginRateLimiter.ts`)
- **Password strength enforcement**: Server validates ≥ 8 chars + digit/symbol. Client shows real-time `PasswordStrengthBar` and disables submit on weak passwords.
- **Session invalidation**: Changing any password deletes all other sessions for that user (raw SQL `DELETE WHERE session_id ≠ current`).
- **Audit log**: Admin actions, failed logins, and owner-account changes are recorded in `admin_audit_log`.

## Data Model

Schema lives in `lib/db/src/schema/set-menu.ts`:

- Cities, Restaurants, Owner Accounts
- Venue and full-menu image galleries
- Breakfast/lunch/dinner meal packages
- Restaurant analytics (call, location, share clicks)
- Admin accounts + audit log
- Subscriptions + invoices + ads

## Key Commands

```bash
pnpm run typecheck                              # full typecheck across all packages
pnpm run build                                 # typecheck + build all packages
pnpm --filter @workspace/api-spec run codegen  # regenerate API hooks + Zod schemas from openapi.yaml
pnpm --filter @workspace/db run push           # push DB schema changes (dev only)
pnpm --filter @workspace/api-server run test   # run integration tests (15 tests)
pnpm --filter @workspace/api-server run dev    # run API server locally
pnpm --filter @workspace/set-menu run dev      # run Set Menu web app locally
```

## Fast Refresh Rule

Any file that exports React components must **only** export React components. Non-component exports (constants, plain functions) must live in a separate `.ts` file.
- Component exports → `admin-extensions.tsx`
- Non-component exports → `admin-constants.ts`

## User Preferences

- احترافية عالية جداً في كل شيء (high professionalism in everything)
- TypeScript strict — no `any` types
- Arabic-first UI (RTL)
