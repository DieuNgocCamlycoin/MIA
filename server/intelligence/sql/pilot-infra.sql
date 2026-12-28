-- MIA controlled-pilot infrastructure. PREPARED ONLY — do not run until the
-- Owner-approved gate in docs/MIA_PILOT_INFRA_CHECKLIST.vi.md is reached.
--
-- Target: the ISOLATED Supabase pilot project only. Never production.
-- Order: apply pilot-budget.sql first, then this file, in the pilot project
-- SQL editor (or psql) as the project owner. Replace the two placeholders:
--   :pilot_user_id  -> uuid of the single pilot account (Auth > Users)
--   role password   -> set afterwards from the secret manager, never in Git
--
-- Everything created here starts disabled: budget rows enabled=false and the
-- revocation row present, so applying this file cannot spend anything.

-- 1. Server-only database role: least privilege, no browser access.
--    Created NOLOGIN; the operator enables LOGIN and sets the password from
--    the secret manager at the activation gate (see checklist step 6).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mia_pilot_server') THEN
    CREATE ROLE mia_pilot_server NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
END $$;
REVOKE ALL ON SCHEMA mia_ai_private FROM PUBLIC;
GRANT USAGE ON SCHEMA mia_ai_private TO mia_pilot_server;
-- Execute-only access to the three budget functions; no direct table access.
GRANT EXECUTE ON FUNCTION mia_ai_private.reserve(uuid,uuid,text,bigint) TO mia_pilot_server;
GRANT EXECUTE ON FUNCTION mia_ai_private.mark_uncertain(uuid) TO mia_pilot_server;
GRANT EXECUTE ON FUNCTION mia_ai_private.reconcile(uuid,bigint) TO mia_pilot_server;
REVOKE ALL ON ALL TABLES IN SCHEMA mia_ai_private FROM mia_pilot_server;

-- 2. Owner revocation source of truth. The permission checker must consult
--    this on every request; any row with revoked=true, a missing row, or a
--    lookup error means deny (fail-closed in permission.mjs).
CREATE TABLE IF NOT EXISTS mia_ai_private.revocation (
  user_id uuid PRIMARY KEY,
  revoked boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  note text NOT NULL DEFAULT ''
);
ALTER TABLE mia_ai_private.revocation ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mia_ai_private.revocation FROM PUBLIC;
REVOKE ALL ON mia_ai_private.revocation FROM mia_pilot_server;

CREATE OR REPLACE FUNCTION mia_ai_private.is_revoked(p_user uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(
    (SELECT revoked FROM mia_ai_private.revocation WHERE user_id = p_user),
    true  -- unknown user is revoked by default
  );
$$;
REVOKE ALL ON FUNCTION mia_ai_private.is_revoked(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION mia_ai_private.is_revoked(uuid) TO mia_pilot_server;

-- 3. Provision budget rows for the approved frame (1 USD/day, 5 USD/month),
--    still DISABLED. Enabling is a separate, later, explicit step.
--    INSERT INTO mia_ai_private.budget(scope, enabled, daily_micros, monthly_micros)
--    VALUES ('global', false, 1000000, 5000000)
--    ON CONFLICT (scope) DO UPDATE
--      SET enabled = false, daily_micros = 1000000, monthly_micros = 5000000;
--    INSERT INTO mia_ai_private.budget(scope, enabled, daily_micros, monthly_micros)
--    VALUES ('user:' || :'pilot_user_id', false, 1000000, 5000000)
--    ON CONFLICT (scope) DO UPDATE
--      SET enabled = false, daily_micros = 1000000, monthly_micros = 5000000;
--    INSERT INTO mia_ai_private.revocation(user_id, revoked, note)
--    VALUES (:'pilot_user_id'::uuid, true, 'pilot prepared; unrevoke only at activation gate')
--    ON CONFLICT (user_id) DO UPDATE SET revoked = true, updated_at = now();

-- 4. Browser roles get nothing: no schema usage, no table or function access.
--    (Supabase roles anon/authenticated exist only in a real Supabase project;
--    these REVOKEs are harmless no-ops if a role is absent in a test database
--    only when run through the checklist's guarded variant.)
--    REVOKE ALL ON SCHEMA mia_ai_private FROM anon, authenticated;
--    REVOKE ALL ON ALL TABLES IN SCHEMA mia_ai_private FROM anon, authenticated;
--    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA mia_ai_private FROM anon, authenticated;

-- Emergency stop at the database layer (independent of the env switch):
--    UPDATE mia_ai_private.budget SET enabled = false;
--    UPDATE mia_ai_private.revocation SET revoked = true, updated_at = now();
