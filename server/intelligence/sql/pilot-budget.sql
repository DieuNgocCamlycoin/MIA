-- Isolated pilot schema; NOT a production migration. No grants to browser roles.
CREATE SCHEMA IF NOT EXISTS mia_ai_private;
REVOKE ALL ON SCHEMA mia_ai_private FROM PUBLIC;
CREATE TABLE mia_ai_private.budget (
 scope text PRIMARY KEY,
 enabled boolean NOT NULL DEFAULT false,
 daily_micros bigint NOT NULL DEFAULT 0 CHECK(daily_micros BETWEEN 0 AND 9007199254740991),
 monthly_micros bigint NOT NULL DEFAULT 0 CHECK(monthly_micros BETWEEN 0 AND 9007199254740991)
);
CREATE TABLE mia_ai_private.reservations (
 request_id uuid PRIMARY KEY,
 user_id uuid NOT NULL,
 provider text NOT NULL CHECK(provider IN ('angel','independent')),
 created_at timestamptz NOT NULL,
 reserved_micros bigint NOT NULL CHECK(reserved_micros BETWEEN 1 AND 9007199254740991),
 state text NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','uncertain','reconciled')),
 actual_micros bigint CHECK(actual_micros BETWEEN 0 AND 9007199254740991),
 CHECK ((state='reconciled')=(actual_micros IS NOT NULL))
);
CREATE INDEX ON mia_ai_private.reservations(created_at);
CREATE INDEX ON mia_ai_private.reservations(user_id,created_at);
ALTER TABLE mia_ai_private.budget ENABLE ROW LEVEL SECURITY;
ALTER TABLE mia_ai_private.reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA mia_ai_private FROM PUBLIC;
INSERT INTO mia_ai_private.budget(scope) VALUES ('global');

-- Serialize all reservations against one global row. No automatic release.
-- Call via a dedicated trusted server database role only, after explicit provisioning.
CREATE FUNCTION mia_ai_private.reserve(p_request uuid,p_user uuid,p_provider text,p_micros bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 g mia_ai_private.budget%ROWTYPE;
 u mia_ai_private.budget%ROWTYPE;
 now_utc timestamptz;
 day_start timestamptz;
 month_start timestamptz;
 gd numeric; gm numeric; ud numeric; um numeric;
BEGIN
 IF p_request IS NULL OR p_user IS NULL OR p_provider IS NULL OR p_provider NOT IN ('angel','independent') OR p_micros IS NULL OR p_micros NOT BETWEEN 1 AND 9007199254740991 THEN RETURN false; END IF;
 SELECT * INTO g FROM mia_ai_private.budget WHERE scope='global' FOR UPDATE;
 IF NOT FOUND OR NOT g.enabled OR g.daily_micros=0 OR g.monthly_micros=0 THEN RETURN false; END IF;
 SELECT * INTO u FROM mia_ai_private.budget WHERE scope='user:'||p_user::text FOR UPDATE;
 IF NOT FOUND OR NOT u.enabled OR u.daily_micros=0 OR u.monthly_micros=0 THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM mia_ai_private.reservations WHERE request_id=p_request) THEN RETURN false; END IF;
 now_utc:=clock_timestamp();
 day_start:=date_trunc('day',now_utc AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
 month_start:=date_trunc('month',now_utc AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
 SELECT COALESCE(sum(GREATEST(reserved_micros,COALESCE(actual_micros,0))) FILTER(WHERE created_at>=day_start),0),
 COALESCE(sum(GREATEST(reserved_micros,COALESCE(actual_micros,0))),0),
 COALESCE(sum(GREATEST(reserved_micros,COALESCE(actual_micros,0))) FILTER(WHERE created_at>=day_start AND user_id=p_user),0),
 COALESCE(sum(GREATEST(reserved_micros,COALESCE(actual_micros,0))) FILTER(WHERE user_id=p_user),0)
 INTO gd,gm,ud,um FROM mia_ai_private.reservations WHERE created_at>=month_start;
 IF gd+p_micros>g.daily_micros OR gm+p_micros>g.monthly_micros OR ud+p_micros>u.daily_micros OR um+p_micros>u.monthly_micros THEN RETURN false; END IF;
 INSERT INTO mia_ai_private.reservations(request_id,user_id,provider,created_at,reserved_micros) VALUES(p_request,p_user,p_provider,now_utc,p_micros);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION mia_ai_private.reserve(uuid,uuid,text,bigint) FROM PUBLIC;

-- Ambiguous provider outcome: keep the reservation committed, never release it.
CREATE FUNCTION mia_ai_private.mark_uncertain(p_request uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_request IS NULL THEN RETURN false; END IF;
 UPDATE mia_ai_private.reservations SET state='uncertain'
  WHERE request_id=p_request AND state='reserved';
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION mia_ai_private.mark_uncertain(uuid) FROM PUBLIC;

-- Reconcile only with evidenced actual cost. Overage is reported so the caller
-- can block new reservations and alert the Owner; committed spend in reserve()
-- already counts GREATEST(reserved, actual), so overage is never hidden.
CREATE FUNCTION mia_ai_private.reconcile(p_request uuid,p_actual bigint)
RETURNS TABLE(ok boolean, overage_micros bigint)
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r mia_ai_private.reservations%ROWTYPE;
BEGIN
 IF p_request IS NULL OR p_actual IS NULL OR p_actual NOT BETWEEN 0 AND 9007199254740991 THEN
  RETURN QUERY SELECT false, 0::bigint; RETURN;
 END IF;
 SELECT * INTO r FROM mia_ai_private.reservations WHERE request_id=p_request FOR UPDATE;
 IF NOT FOUND OR r.state='reconciled' THEN
  RETURN QUERY SELECT false, 0::bigint; RETURN;
 END IF;
 UPDATE mia_ai_private.reservations SET state='reconciled', actual_micros=p_actual
  WHERE request_id=p_request;
 RETURN QUERY SELECT true, GREATEST(0::bigint, p_actual - r.reserved_micros);
END $$;
REVOKE ALL ON FUNCTION mia_ai_private.reconcile(uuid,bigint) FROM PUBLIC;
