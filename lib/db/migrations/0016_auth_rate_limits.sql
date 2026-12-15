-- 0016: Distributed rate limiting for authentication endpoints.
-- Global security-infrastructure table (no tenant scope, no RLS — same class
-- as the Better Auth tables documented in .kiro/specs/multitenant-isolation).
-- Accessible only by the trusted server runtime (app_role); never exposed
-- through any client-facing endpoint.

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  key                text PRIMARY KEY,
  attempts           integer NOT NULL,
  first_attempt_at   bigint  NOT NULL,
  last_attempt_at    bigint  NOT NULL,
  backoff_multiplier integer NOT NULL DEFAULT 1,
  blocked            boolean NOT NULL DEFAULT false,
  blocked_until      bigint
);

CREATE INDEX IF NOT EXISTS auth_rate_limits_last_attempt_idx
  ON auth_rate_limits (last_attempt_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON auth_rate_limits TO app_role;
