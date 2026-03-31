# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

**すべてのコマンドは `.claude/` フォルダ内で実行すること。**

```bash
cd .claude
npm run dev    # Start dev server at http://localhost:3000
npm run build  # Production build
npm run lint   # Run ESLint
```

## Important: This is Next.js 16

This project uses **Next.js 16**, which has breaking changes from earlier versions. Before writing code, read the relevant guide in `node_modules/next/dist/docs/`. The AGENTS.md file (referenced here) flags this explicitly.

## Architecture

- **Framework**: Next.js 16 App Router with TypeScript and Tailwind CSS v4
- **Source root**: `src/app/` (App Router)
- **Routing**: File-based — `src/app/page.tsx` = `/`, subdirectories = nested routes
- **Layouts**: `layout.tsx` wraps child pages; root layout is `src/app/layout.tsx`

### Server vs Client Components

Pages and layouts are **Server Components by default**. Add `'use client'` at the top of any file that uses:
- `useState`, `useEffect`, `useCallback`, or other React hooks
- Event handlers (`onClick`, `onKeyDown`, etc.)
- Browser APIs (`window`, `localStorage`, `document`)

Interactive game components must be Client Components. Import them into Server Component pages.

### Tailwind CSS v4

No `tailwind.config.js` — Tailwind v4 is configured via PostCSS (`postcss.config.mjs`). Use standard utility classes; custom theme tokens go in `globals.css` with `@theme`.

### Path alias

`@/` resolves to `src/` (configured in `tsconfig.json`).
