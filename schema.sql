-- mdless D1 Database Schema

-- Users table (LEGACY - preserved for existing sessions)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,              -- UUID
  provider TEXT NOT NULL,           -- 'google' | 'apple'
  provider_id TEXT NOT NULL,        -- ID from OAuth provider
  email TEXT,                       -- May be null (Apple privacy)
  display_name TEXT,
  created_at INTEGER NOT NULL,      -- Unix timestamp
  last_login_at INTEGER NOT NULL,

  UNIQUE(provider, provider_id)
);

-- Accounts table (NEW auth foundation)
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,              -- UUID
  email TEXT UNIQUE NOT NULL,
  created_at INTEGER NOT NULL,      -- Unix timestamp
  last_login_at INTEGER NOT NULL
);

-- Passkey credentials
CREATE TABLE IF NOT EXISTS passkey_credentials (
  id TEXT PRIMARY KEY,              -- credential ID (base64url)
  account_id TEXT NOT NULL,
  public_key TEXT NOT NULL,         -- base64url-encoded public key
  counter INTEGER NOT NULL DEFAULT 0,
  transports TEXT,                  -- JSON array of AuthenticatorTransport
  created_at INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL,

  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

-- WebAuthn authentication challenges
CREATE TABLE IF NOT EXISTS auth_challenges (
  id TEXT PRIMARY KEY,              -- UUID
  account_id TEXT,                  -- NULL for registration pre-auth
  challenge TEXT NOT NULL,          -- base64url-encoded challenge
  type TEXT NOT NULL,               -- 'registration' | 'authentication'
  expires_at INTEGER NOT NULL,      -- Unix timestamp
  created_at INTEGER NOT NULL
);

-- Sessions
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,              -- UUID
  account_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,  -- SHA-256 hash of raw token
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,

  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

-- Magic link tokens
CREATE TABLE IF NOT EXISTS magic_links (
  id TEXT PRIMARY KEY,              -- UUID
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,  -- SHA-256 hash of raw token
  consumed_at INTEGER,              -- NULL until used
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

-- Workspace files metadata
CREATE TABLE IF NOT EXISTS workspace_files (
  id TEXT PRIMARY KEY,              -- UUID
  account_id TEXT NOT NULL,
  name TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  content_hash TEXT NOT NULL,       -- SHA-256 hex of content
  r2_key TEXT NOT NULL,              -- Current R2 object key: workspace/{accountId}/{fileId}/{version}-{contentHash}.md
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,               -- Soft delete marker

  FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

-- Pastes metadata (LEGACY - preserved for existing content)
CREATE TABLE IF NOT EXISTS pastes (
  id TEXT PRIMARY KEY,              -- UUID
  slug TEXT UNIQUE NOT NULL,        -- URL slug (auto or custom)
  user_id TEXT,                     -- NULL for anonymous pastes
  is_private INTEGER DEFAULT 0,     -- 1 = private (auth'd only)
  size_bytes INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER,

  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Reserved/blocked slugs
CREATE TABLE IF NOT EXISTS reserved_slugs (
  slug TEXT PRIMARY KEY,
  reason TEXT                       -- 'system' | 'offensive' | etc.
);

-- Rate limiting uses Cloudflare Cache API (transient, no DB persistence)

-- Indexes
CREATE INDEX IF NOT EXISTS idx_pastes_user_id ON pastes(user_id);
CREATE INDEX IF NOT EXISTS idx_pastes_created_at ON pastes(created_at);
CREATE INDEX IF NOT EXISTS idx_pastes_slug ON pastes(slug);
CREATE INDEX IF NOT EXISTS idx_pastes_expires_at ON pastes(expires_at);
CREATE INDEX IF NOT EXISTS idx_accounts_email ON accounts(email);
CREATE INDEX IF NOT EXISTS idx_passkey_credentials_account ON passkey_credentials(account_id);
CREATE INDEX IF NOT EXISTS idx_auth_challenges_expires ON auth_challenges(expires_at);
CREATE INDEX IF NOT EXISTS idx_sessions_account ON sessions(account_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_magic_links_email ON magic_links(email);
CREATE INDEX IF NOT EXISTS idx_magic_links_token_hash ON magic_links(token_hash);
CREATE INDEX IF NOT EXISTS idx_workspace_files_account ON workspace_files(account_id);
CREATE INDEX IF NOT EXISTS idx_workspace_files_updated ON workspace_files(account_id, updated_at DESC);

-- Insert system reserved slugs
INSERT OR IGNORE INTO reserved_slugs (slug, reason) VALUES
  ('raw', 'system'),
  ('api', 'system'),
  ('auth', 'system'),
  ('login', 'system'),
  ('logout', 'system'),
  ('callback', 'system'),
  ('dashboard', 'system'),
  ('settings', 'system'),
  ('new', 'system'),
  ('create', 'system'),
  ('edit', 'system'),
  ('delete', 'system'),
  ('admin', 'system'),
  ('help', 'system'),
  ('about', 'system'),
  ('terms', 'system'),
  ('privacy', 'system'),
  ('health', 'system'),
  ('status', 'system'),
  ('share', 'system');
