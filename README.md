# Smart Audit MFE playground

Angular **21** **Native Federation** (esbuild) **host** + **remote** for testing local builds of:

- `@smart-audit/helpers`
- `@smart-audit/ui-core`
- `@smart-audit/ui-library`
- `@smart-audit/organism-library`
- `@smart-audit/actions`, `@smart-audit/activity`, `@smart-audit/approval-system`, `@smart-audit/assessment`

This folder lives next to `smart-audit-library-workspace` and uses `file:` dependencies into that repo’s built outputs.

## Prerequisite: build the library workspace

From `../smart-audit-library-workspace`:

```bash
npm install
npm run build
npm run build:organism
npm run build:actions
npm run build:activity
npm run build:approval-system
npm run build:assessment
```

(`npm run build` already builds helpers, `ui-core`, and `ui-library`.)

## Install playground dependencies

```bash
cd smart-audit-mfe-playground
npm run install:all
```

Or install inside `host/` and `remote/` separately with `npm install`.

## Run (two terminals)

1. **Remote** (serves `remoteEntry.json` on port **4201**):

   ```bash
   cd remote
   npm start
   ```

2. **Host** (shell on port **4200**):

   ```bash
   cd host
   npm start
   ```

Open `http://localhost:4200/`. The host lazy-loads the remote’s `SmartAuditDemoComponent`, which renders Stencil-based wrappers, the organism card, and feature shells.

## Notes

- `remote/package.json` points at `file:../../smart-audit-library-workspace/...` paths. After library changes, rebuild the workspace and restart the remote dev server.
- **Native Federation** (not Webpack Module Federation) is used here to match Angular 21’s default esbuild pipeline; your expense app can stay on Webpack MF until you migrate.

### Stencil + Native Federation (`Unable to resolve specifier '@smart-audit/ui-core/components/...`)

The remote’s `federation.config.js` uses `shareAll(..., { overrides: { '@smart-audit/ui-core': { includeSecondaries: { resolveGlob: true } } } })` so wildcard `exports` (`./components/*`) get import-map entries. The library generator imports `@smart-audit/ui-core/components/<tag>` **without** a `.js` suffix so those keys match.

The **host** does not list `@smart-audit/ui-core` in `package.json`, so the host federation config keeps plain `shareAll` only (no `ui-core` override).

### Windows (`oxc-parser` native binding)

If `ng build` / `ng serve` fails with `Cannot find module '@oxc-parser/binding-win32-x64-msvc'`, run in `host/` and `remote/`:

```bash
npm install @oxc-parser/binding-win32-x64-msvc --save-optional
```

The playground `package.json` files list this under `optionalDependencies` so a normal `npm install` should pull it in when the registry provides the binary for your platform.
