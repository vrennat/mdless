# mdless

[![CI](https://github.com/vrennat/mdless/actions/workflows/ci.yml/badge.svg)](https://github.com/vrennat/mdless/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

> A terminal markdown pager and a fast way to create shareable links.

```bash
mdless README.md
mdless share README.md
```

> The public site at mdless.net is offline. Sharing and slug links need a server you run yourself, set with `MDLESS_BASE_URL`. Reading local files, stdin and other URLs works without one.

## Features

- **Terminal pager** - Render local files, stdin, shared slugs, and markdown URLs
- **Explicit sharing** - `mdless share` publishes an immutable link; reading never uploads
- **Zero friction** - No signup required to create a public link
- **Full web rendering** - GFM, math (KaTeX), diagrams (Mermaid), callouts, and more
- **Unix-friendly** - Accept stdin and print only the created URL when sharing

## CLI

### Build from source

```bash
go build -o ./bin/mdless ./cmd/mdless
```

### Read markdown

```bash
mdless README.md                     # local file
cat README.md | mdless               # stdin
mdless grumpy-dancing-penguin        # mdless slug
mdless https://mdless.net/grumpy-dancing-penguin
```

Terminal output opens in `less` when available. Use `--no-pager` to write rendered markdown directly to stdout.

### Share markdown

```bash
mdless share README.md
cat README.md | mdless share
```

`share` prints only the public URL, so it composes with other commands. Set `MDLESS_BASE_URL` to target a local or self-hosted server.

## Development

### Prerequisites

- [Bun](https://bun.sh/) (v1.0+)
- [Go](https://go.dev/) (v1.23+)
- [Wrangler](https://developers.cloudflare.com/workers/wrangler/) (Cloudflare CLI)

### Setup

```bash
# Install dependencies
bun install

# Start development server
bun run dev

# Run with Cloudflare local emulation
bun run dev:wrangler
```

### Testing

```bash
# Run unit tests
bun run test

# Run unit tests in watch mode
bun run test:watch

# Run E2E tests
bun run test:e2e

# Run all web tests
bun run test:all

# Run CLI tests
go test ./...
```

### Building

```bash
# Build for production
bun run build

# Preview production build
bun run preview

# Type check
bun run check
```

## Deployment

### Initial Setup (One-time)

1. **Create Cloudflare resources:**

```bash
# Login to Cloudflare
wrangler login

# Create D1 database
wrangler d1 create mdless-db

# Create R2 bucket
wrangler r2 bucket create mdless-content
```

2. **Update `wrangler.toml`** with the D1 database ID from step 1

3. **Run database migrations:**

```bash
# Apply schema to production
bun run db:migrate

# Or for local development
bun run db:migrate:local
```

### Deploy

```bash
# Deploy to Cloudflare Workers
bun run deploy
```

### Environment Variables

Set these in the Cloudflare dashboard or via `wrangler secret`:

| Variable | Description |
|----------|-------------|
| `ENVIRONMENT` | `production`, `preview`, or `development` |

## Architecture

```
mdless/
├── cmd/mdless/            # Go CLI entry point
├── internal/cli/          # Pager, input, and sharing behavior
├── src/
│   ├── lib/
│   │   ├── clipboard.ts    # Copy/paste utilities
│   │   ├── markdown.ts     # Markdown rendering
│   │   ├── types.ts        # TypeScript types
│   │   └── server/
│   │       ├── db.ts       # D1 database operations
│   │       └── slug.ts     # Slug generation
│   └── routes/
│       ├── +page.svelte    # Editor (homepage)
│       ├── [slug]/         # Viewer page
│       ├── raw/[slug]/     # Raw markdown endpoint
│       ├── share/          # PWA share target
│       ├── health/         # Health check endpoint
│       └── api/            # REST API
├── static/
│   ├── manifest.json       # PWA manifest
│   └── favicon.svg
├── tests/
│   ├── unit/               # Vitest unit tests
│   └── e2e/                # Playwright E2E tests
├── go.mod                  # Go CLI dependencies
├── schema.sql              # D1 database schema
└── wrangler.toml           # Cloudflare Workers config
```

## API

### Create Link

```bash
# JSON
curl -X POST https://mdless.net/api/link \
  -H "Content-Type: application/json" \
  -d '{"content": "# Hello World"}'

# Plain text
cat README.md | curl -X POST --data-binary @- https://mdless.net/api/link
```

**Response:**
```json
{
  "slug": "grumpy-dancing-penguin",
  "url": "https://mdless.net/grumpy-dancing-penguin",
  "rawUrl": "https://mdless.net/raw/grumpy-dancing-penguin",
  "createdAt": "2025-01-04T12:00:00Z"
}
```

### Get Link

```bash
curl https://mdless.net/api/link/grumpy-dancing-penguin
```

### Raw Markdown

```bash
curl https://mdless.net/raw/grumpy-dancing-penguin
```

## Tech Stack

- **CLI:** Go + Glamour + `less`
- **Framework:** SvelteKit 2 + Svelte 5
- **Runtime:** Cloudflare Workers
- **Database:** Cloudflare D1 (SQLite)
- **Storage:** Cloudflare R2
- **Markdown:** markdown-it + plugins
- **Math:** KaTeX
- **Diagrams:** Mermaid
- **Testing:** Vitest + Playwright

## Contributing

Contributions are welcome! Please read our [Contributing Guide](CONTRIBUTING.md) and [Code of Conduct](CODE_OF_CONDUCT.md) before submitting a pull request.

For security vulnerabilities, please see our [Security Policy](SECURITY.md).

## License

[MIT](LICENSE)
