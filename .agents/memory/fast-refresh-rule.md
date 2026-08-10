---
name: Fast Refresh separation rule
description: Why non-component exports must be separated from component files in the set-menu frontend.
---

## Rule
Any file that exports React components must ONLY export React components (JSX-returning functions). Non-component exports (plain functions, constants, types) must live in a separate `.ts` file.

In this project:
- Component exports → `admin-extensions.tsx`
- Non-component exports → `admin-constants.ts` (ROLE_LABELS, ACTION_LABELS, checkPasswordStrength, apiErrorMsg, syncApiErrorMsg)

## Why
Vite's Fast Refresh (vite-plugin-react) requires all exports from a component file to be React components. If a non-component is exported, Vite falls back to a full page reload instead of HMR. The error: "Could not Fast Refresh ('<name>' export is incompatible)".

## How to apply
Before adding any new export to `admin-extensions.tsx`, ask: "Is this a React component?" If no, put it in `admin-constants.ts` instead.
