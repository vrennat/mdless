# mdless Design Manifest

> Source of truth for AI-assisted UI work. Read this before changing the interface.

## Design Philosophy

mdless is a quiet, keyboard-first markdown workspace: dense enough for serious writing, but never busier than the document. The Gruvbox palette gives it a warm terminal character without sacrificing readable contrast. Public sharing remains immediate; private workspace controls should feel like an editor, not an admin dashboard. Motion is restrained and all state changes must remain legible without relying on color alone.

## Technical Constraints

| Constraint | Value |
|---|---|
| Framework | SvelteKit 2, Svelte 5 runes |
| Language | Strict TypeScript |
| Styling | Component CSS plus global custom properties |
| Component library | None |
| Tokens | `src/app.css` |
| Accessibility | Keyboard complete, visible focus, reduced-motion support |

## Design Tokens

`src/app.css` defines 58 canonical tokens. Components must use these tokens instead of hardcoded visual values.

- **Surfaces:** `--bg-primary`, `--bg-surface`, `--bg-elevated`
- **Text:** `--text-primary`, `--text-secondary`, `--text-tertiary`
- **Actions/status:** `--accent`, `--accent-hover`, `--accent-text`, `--link`, `--link-hover`, `--error`, `--warning`, `--success`, `--gray`
- **Borders:** `--border`, `--border-focus`, `--radius-sm`, `--radius-md`, `--radius-lg`
- **Typography:** `--font-sans`, `--font-mono`, `--text-xs` through `--text-2xl`, `--leading-tight`, `--leading-normal`, `--leading-relaxed`
- **Spacing:** `--space-1`, `--space-2`, `--space-3`, `--space-4`, `--space-5`, `--space-6`, `--space-8`, `--space-10`, `--space-12`, `--space-16`
- **Layout:** `--max-w-prose`, `--max-w-reading`, `--max-w-editor`, `--max-w-container`
- **Motion:** `--transition-fast`, `--transition-normal`
- **Elevation:** `--shadow-sm`, `--shadow-md`, `--shadow-lg`
- **Syntax:** `--syntax-keyword`, `--syntax-string`, `--syntax-function`, `--syntax-variable`, `--syntax-comment`, `--syntax-number`, `--syntax-operator`, `--syntax-class`

Dark Gruvbox is the default; `[data-theme='light']` overrides semantic color tokens.

## Layout & Navigation

The root shell in `src/routes/+layout.svelte` provides a reveal-on-scroll top header for reading routes and a full-bleed main area for `/workspace`.

- Public editor: centered, prose-oriented, optional split preview.
- Public viewer: reading-width content with focus and table-of-contents controls.
- Workspace: full-height file sidebar, horizontal tabs, CodeMirror editor, optional preview, and compact status bar.
- Mobile workspace: collapsible file sidebar and editor/preview switching; horizontal tab overflow.

### Routes

| Route | Description |
|---|---|
| `/` | Anonymous markdown editor and public-link creation |
| `/workspace` | Local-first multi-file editor; cloud sync when authenticated |
| `/login` | Magic-link and passkey sign-in |
| `/settings/passkeys` | Register a passkey after email verification |
| `/:slug` | Public or owner-gated paste viewer |
| `/raw/:slug` | Raw markdown response |
| `/share` | Web Share Target ingestion |
| `/report` | Abuse reporting |
| `/privacy`, `/terms` | Legal pages |

## Components

- **Auth:** `MagicLinkForm`, `PasskeyRegisterButton`, `PasskeySignInButton`
- **Workspace:** `CodeEditor`, `FileSidebar`, `OfflineBanner`, `SyncStatus`, `TabBar`
- **Reading:** `ReadingProgress`, `TableOfContents`
- **Shared:** `Icon`, `KeyboardShortcuts`, `Toast`

## Interaction Rules

1. Local persistence happens before cloud status changes to synced.
2. Never silently overwrite concurrent edits; preserve a conflict copy.
3. Large files remain editable even when automatic preview is disabled.
4. Public sharing is an explicit immutable snapshot action.
5. All tab and file operations have keyboard equivalents and visible focus.
6. Error, offline, and sync states use text/icon cues in addition to color.

## Maintaining This Document

Update this file when routes, components, tokens, or interaction principles change. Refresh `.design-ctx.snapshot.json` after structural UI changes.
