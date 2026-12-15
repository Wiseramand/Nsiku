-- 0022: Autenticação de dois factores (Better Auth twoFactor plugin).
-- Tabelas auth globais (sem RLS, como user/session/account/verification):
-- o plugin filtra sempre por userId a partir da sessão autenticada.

ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "twoFactorEnabled" boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "twoFactor" (
  id text PRIMARY KEY,
  secret text NOT NULL,
  "backupCodes" text NOT NULL,
  "userId" text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  verified boolean NOT NULL DEFAULT true,
  "failedVerificationCount" integer NOT NULL DEFAULT 0,
  "lockedUntil" timestamptz
);

CREATE INDEX IF NOT EXISTS two_factor_secret_idx ON "twoFactor" (secret);
CREATE INDEX IF NOT EXISTS two_factor_user_id_idx ON "twoFactor" ("userId");

GRANT SELECT, INSERT, UPDATE, DELETE ON "twoFactor" TO app_role;