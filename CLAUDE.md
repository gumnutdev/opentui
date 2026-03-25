# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

OpenTUI is a native terminal UI core written in Zig with TypeScript bindings. It's a Bun workspace monorepo with four packages:

- **@opentui/core** (`packages/core/`) - Zig native core + TypeScript bindings, component system, layout (Yoga), 40+ renderables
- **@opentui/react** (`packages/react/`) - React 19 reconciler for OpenTUI
- **@opentui/solid** (`packages/solid/`) - SolidJS reconciler for OpenTUI
- **@opentui/web** (`packages/web/`) - Astro documentation site

## Commands

**Always use Bun**, not Node/npm/yarn/pnpm.

```bash
# Install
bun install

# Build all packages (run from repo root)
bun run build

# Build native only (from packages/core)
bun run build:native

# Format and lint (from repo root)
bun run fmt              # oxfmt --write
bun run fmt:check        # oxfmt --check
bun run lint             # oxlint
bun run lint:fix         # oxlint --fix

# Tests (from packages/core)
bun test                 # all tests (native + JS)
bun run test:js          # TypeScript tests only
bun run test:native      # Zig tests only

# Filter native tests (from packages/core)
bun run test:native -Dtest-filter="test name"

# Run all package tests (from repo root)
bun run test

# Run examples (from packages/core)
bun run src/examples/index.ts
```

**You do NOT need to rebuild when only changing TypeScript.** Build is only needed for Zig native code changes.

## Architecture

**Dual-language design:** Zig handles terminal I/O, rendering, buffer management, and grapheme processing via C ABI. TypeScript provides FFI bindings, the component system, and framework reconcilers.

**Component model:** `Renderable` (extends EventEmitter) is the base class for all components. Layout uses Yoga (flexbox). The renderer (`renderer.ts`) orchestrates the render loop and buffer management.

**Reconciler pattern:** Both React and Solid packages implement custom reconcilers that bridge their respective frameworks to the shared core renderer and Renderable tree.

**Module resolution:** TypeScript uses NodeNext (ESM). Packages point `main`/`module`/`types` directly at source `.ts` files.

## Code Style

- **Formatter:** oxfmt (no semicolons, 120 char width, 2-space indent)
- **Linter:** oxlint with react, typescript, import plugins
- **No JSDoc comments**
- **No bun-specific APIs** in library code - must work in Bun, Node.js, and Deno
- **Tests:** Use `import { test, expect } from "bun:test"`

## Debugging

This is a terminal UI library - **console.log output is captured by the TUI** and won't be visible when running apps. Ask the user to run examples and provide output.

Always reproduce issues in a test case before fixing. Do not guess - use debug logs to understand what's actually happening.
