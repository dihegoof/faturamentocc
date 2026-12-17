CREATE OR REPLACE FUNCTION public.import_agenda_batch(p_import_id uuid, p_loads jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v_positions jsonb; v_created integer; v_total integer;
BEGIN
  IF jsonb_typeof(p_loads) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid agenda batch'; END IF;
  v_total := jsonb_array_length(p_loads);
  IF v_total > 50 THEN RAISE EXCEPTION 'Agenda batch exceeds 50 loads'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_loads) r WHERE coalesce(r->>'dt', '') = '') THEN RAISE EXCEPTION 'Agenda batch requires DT'; END IF;
  -- Serializes concurrent agenda batches without changing cargo permissions.
  PERFORM pg_advisory_xact_lock(170617, 1);
  PERFORM id FROM public.agenda_imports WHERE id = p_import_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Agenda import not accessible'; END IF;
  WITH rows AS MATERIALIZED (
    SELECT value AS item, ordinality AS position FROM jsonb_array_elements(p_loads) WITH ORDINALITY
  ), first_dt AS MATERIALIZED (
    SELECT DISTINCT ON (item->>'dt') item, position FROM rows ORDER BY item->>'dt', position
  ), inserted AS (
    INSERT INTO public.cargo_loads (load_date, load_number, origin, destination, destination_code, dt, pallets, status, source, agenda_import_id)
    SELECT (r.item->>'load_date')::date, r.item->>'load_number', r.item->>'origin', r.item->>'destination', nullif(r.item->>'destination_code',''), r.item->>'dt', (r.item->>'pallets')::numeric, 'pendente_remessa', 'agenda', p_import_id
    FROM first_dt r WHERE NOT EXISTS (SELECT 1 FROM public.cargo_loads c WHERE c.dt = r.item->>'dt' AND c.deleted_at IS NULL)
    ON CONFLICT DO NOTHING RETURNING id, dt
  ), products AS (
    INSERT INTO public.cargo_products (load_id, code, description, boxes)
    SELECT i.id, p->>'code', p->>'description', (p->>'boxes')::numeric
    FROM inserted i JOIN first_dt r ON r.item->>'dt' = i.dt
    CROSS JOIN LATERAL jsonb_array_elements(coalesce(r.item->'products', '[]'::jsonb)) p
    RETURNING id
  )
  SELECT coalesce(jsonb_agg(r.position ORDER BY r.position), '[]'::jsonb), count(*)::integer
  INTO v_positions, v_created FROM inserted i JOIN first_dt r ON r.item->>'dt' = i.dt;
  UPDATE public.agenda_imports SET created_count = created_count + v_created, matched_count = matched_count + v_total - v_created WHERE id = p_import_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Agenda summary not writable'; END IF;
  RETURN jsonb_build_object('created_positions', v_positions, 'matched', v_total - v_created);
END;
$$;
REVOKE ALL ON FUNCTION public.import_agenda_batch(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_agenda_batch(uuid, jsonb) TO authenticated, service_role;