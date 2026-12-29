# Contributing to mdless

Thank you for your interest in contributing to mdless! This document provides guidelines and instructions for contributing.

## Code of Conduct

By participating in this project, you agree to abide by our [Code of Conduct](CODE_OF_CONDUCT.md).

## How to Contribute

### Reporting Bugs

Before submitting a bug report:

1. Check the [existing issues](https://github.com/vrennat/mdless/issues) to avoid duplicates
2. Use the bug report template when creating a new issue
3. Include as much detail as possible:
   - Steps to reproduce
   - Expected vs actual behavior
   - Browser/environment information
   - Screenshots if applicable

### Suggesting Features

Feature requests are welcome! Please:

1. Check existing issues and discussions first
2. Use the feature request template
3. Explain the use case and why it would benefit users

### Pull Requests

1. **Fork the repository** and create your branch from `main`
2. **Install dependencies:** `bun install`
3. **Make your changes** following our coding standards
4. **Add tests** for new functionality
5. **Run the test suite:** `bun run test:all`
6. **Run type checking:** `bun run check`
7. **Submit a pull request** with a clear description

## Development Setup

### Prerequisites

- [Bun](https://bun.sh/) (v1.0+)
- [Wrangler](https://developers.cloudflare.com/workers/wrangler/) (for Cloudflare local development)

### Getting Started

```bash
# Clone your fork
git clone https://github.com/YOUR_USERNAME/mdless.git
cd mdless

# Install dependencies
bun install

# Start development server
bun run dev

# Or with Cloudflare local emulation
bun run dev:wrangler
```

### Running Tests

```bash
# Unit tests
bun run test

# Unit tests in watch mode
bun run test:watch

# E2E tests
bun run test:e2e

# All tests
bun run test:all

# Type checking
bun run check
```

## Coding Standards

### TypeScript

- Use TypeScript strict mode
- Prefer explicit types over `any`
- Use meaningful variable and function names

### Svelte

- Follow Svelte 5 patterns and best practices
- Use runes (`$state`, `$derived`, `$effect`) appropriately
- Keep components focused and composable

### Testing

- Write unit tests for utility functions and logic
- Write E2E tests for user-facing features
- Aim for meaningful coverage, not 100% coverage

### Commits

- Write clear, concise commit messages
- Use present tense ("Add feature" not "Added feature")
- Reference issues when applicable (`Fixes #123`)

## Project Structure

```
src/
├── lib/           # Shared utilities and components
│   ├── components/  # Reusable Svelte components
│   ├── server/      # Server-side utilities
│   └── stores/      # Svelte stores
├── routes/        # SvelteKit routes
│   ├── api/         # API endpoints
│   └── [slug]/      # Dynamic routes
└── app.css        # Global styles

tests/
├── unit/          # Vitest unit tests
└── e2e/           # Playwright E2E tests
```

## Questions?

Feel free to open an issue for any questions about contributing.
