-- Permanent, append-only delivery ledger. Reel records may still be purged after 30 days;
-- this separate ledger is retained independently and is never auto-deleted.
CREATE TABLE IF NOT EXISTS public.delivery_ledger (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  party_name text NOT NULL DEFAULT '',
  ml_size text NOT NULL DEFAULT '',
  die_no text NOT NULL DEFAULT '',
  bundles_delivered integer NOT NULL DEFAULT 0 CHECK (bundles_delivered >= 0),
  weight_kg numeric(12,2) NOT NULL DEFAULT 0 CHECK (weight_kg >= 0),
  reel_count integer NOT NULL DEFAULT 0 CHECK (reel_count >= 0),
  reel_numbers text[] NOT NULL DEFAULT '{}',
  recorded_by text NOT NULL DEFAULT '',
  recorded_by_email text NOT NULL DEFAULT '',
  recorded_at timestamptz NOT NULL DEFAULT now(),
  created_by_id text,
  created_by text,
  created_date timestamptz NOT NULL DEFAULT now(),
  updated_date timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS delivery_ledger_recorded_at_idx
  ON public.delivery_ledger (recorded_at DESC);
CREATE INDEX IF NOT EXISTS delivery_ledger_party_idx
  ON public.delivery_ledger (lower(party_name));

ALTER TABLE public.delivery_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.delivery_ledger FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.delivery_ledger TO service_role;

-- Protect the historical ledger from updates/deletes, including accidental service-role changes.
CREATE OR REPLACE FUNCTION public.prevent_delivery_ledger_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Delivery ledger records are permanent and cannot be changed or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS delivery_ledger_immutable ON public.delivery_ledger;
CREATE TRIGGER delivery_ledger_immutable
  BEFORE UPDATE OR DELETE ON public.delivery_ledger
  FOR EACH ROW EXECUTE FUNCTION public.prevent_delivery_ledger_mutation();

COMMENT ON TABLE public.delivery_ledger IS
  'Permanent append-only history of recorded factory deliveries. Read through admin-checked server functions only.';
