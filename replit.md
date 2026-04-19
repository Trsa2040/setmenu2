# Workspace

## Overview

pnpm workspace monorepo using TypeScript. The project now includes Set Menu, an Arabic-first restaurant discovery and restaurant dashboard web app. Users can browse restaurants by city, search offers, save favorites, open restaurant details, and trigger call/location/share actions. Restaurant owners can manage profile data, galleries, set-menu packages, subscription status, and analytics. Super admin can manage cities, approvals, subscriptions, and click statistics.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite + Tailwind CSS

## Artifacts

- `artifacts/api-server` — shared Express API served under `/api`
- `artifacts/set-menu` — Set Menu web app served at `/`
- `artifacts/mockup-sandbox` — canvas/mockup preview environment

## Set Menu Data Model

The database schema for Set Menu lives in `lib/db/src/schema/set-menu.ts` and includes:

- Cities
- Restaurants
- Venue and full-menu image galleries
- Breakfast/lunch/dinner meal packages
- Restaurant analytics for call, location, and share clicks

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally
- `pnpm --filter @workspace/set-menu run dev` — run Set Menu web app locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
