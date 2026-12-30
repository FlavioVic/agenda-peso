-- O pedido de exclusão passa a caber no painel, e uma ficha pode ter sido juntada em outra.

-- Ficha juntada vale pela que ficou: a limpeza diária não esquece uma enquanto a outra tem prontuário.
CREATE OR REPLACE FUNCTION last_record(target uuid) RETURNS timestamptz LANGUAGE sql STABLE AS $$
  WITH person AS (SELECT coalesce(merged_into, id) AS id FROM patients WHERE id = target)
  SELECT greatest(
    (SELECT max(starts_at(visit)) FROM appointments AS visit JOIN person ON person.id = patient_id
      WHERE status = 'completed'),
    (SELECT max(saved_at) FROM notes JOIN appointments ON appointments.id = appointment_id
       JOIN person ON person.id = patient_id),
    (SELECT max(saved_at) FROM agreements JOIN appointments ON appointments.id = appointment_id
       JOIN person ON person.id = patient_id),
    (SELECT max(day)::timestamp AT TIME ZONE 'America/Sao_Paulo' FROM measurements
       JOIN person ON person.id = patient_id))
$$;--> statement-breakpoint

-- As juntadas são a mesma pessoa: o nome e o número delas saem junto.
CREATE OR REPLACE FUNCTION forget_patients(targets uuid[], as_of timestamptz) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  people uuid[] := ARRAY(SELECT id FROM patients WHERE id = ANY(targets) OR merged_into = ANY(targets));
  visits uuid[] := ARRAY(SELECT id FROM appointments WHERE patient_id = ANY(people));
BEGIN
  PERFORM set_config('agenda_peso.erasing', 'on', true);
  DELETE FROM intake_versions WHERE appointment_id = ANY(visits);
  PERFORM set_config('agenda_peso.erasing', 'off', true);
  DELETE FROM intakes WHERE appointment_id = ANY(visits);
  DELETE FROM intake_drafts WHERE appointment_id = ANY(visits);
  DELETE FROM consents WHERE appointment_id = ANY(visits);
  DELETE FROM notes WHERE appointment_id = ANY(visits);
  DELETE FROM agreements WHERE appointment_id = ANY(visits);
  DELETE FROM measurements WHERE patient_id = ANY(people);
  DELETE FROM access_tokens WHERE appointment_id = ANY(visits);
  DELETE FROM outbox WHERE appointment_id = ANY(visits);
  UPDATE patients SET name = 'Cadastro apagado', phone = NULL, key = 'erased:' || id, erased_at = as_of
   WHERE id = ANY(people) AND erased_at IS NULL;
END $$;--> statement-breakpoint

-- A regra e o apagar, sem a linha da trilha, que é de quem pede. As respostas são as de `erase_patient`.
CREATE FUNCTION erase_checked(target uuid, passes_retention boolean) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  PERFORM FROM patients WHERE id = target AND erased_at IS NULL AND merged_into IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;
  PERFORM FROM appointments WHERE patient_id = target FOR UPDATE;

  IF NOT passes_retention THEN
    IF last_record(target) >= now() - interval '20 years' THEN
      RETURN 'kept_record';
    END IF;
    IF EXISTS (SELECT FROM appointments AS visit
                WHERE patient_id = target AND status = 'confirmed' AND starts_at(visit) < now()) THEN
      RETURN 'unresolved_visit';
    END IF;
  END IF;

  -- O horário que ainda viria volta a ficar livre.
  WITH freed AS (
    UPDATE appointments AS visit SET status = 'cancelled', cancelled_by = 'professional', sequence = sequence + 1
     WHERE patient_id = target AND status = 'confirmed' AND starts_at(visit) >= now()
    RETURNING id, professional_id, day, start_minute
  )
  INSERT INTO appointment_changes (professional_id, appointment_id, type, by, at, day, start_minute)
  SELECT professional_id, id, 'cancelled', 'professional', now(), day, start_minute FROM freed;
  PERFORM forget_patients(ARRAY[target], now());
  RETURN 'erased';
END $$;--> statement-breakpoint

-- Do dono do banco, por script. O pedido negado também vai para a trilha.
CREATE OR REPLACE FUNCTION erase_patient(target uuid, reason text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  answer text;
BEGIN
  IF reason NOT IN ('request', 'legal_order') THEN
    RAISE EXCEPTION 'Motivo desconhecido: %. Use request ou legal_order.', reason USING ERRCODE = 'check_violation';
  END IF;
  answer := erase_checked(target, reason = 'legal_order');
  IF answer <> 'not_found' THEN
    INSERT INTO audit_log (id, at, professional_id, actor, action, subject_type, subject_id, outcome, request_id)
    SELECT gen_random_uuid(), now(), professional_id, 'system', 'patient_erased', 'patient', target,
           CASE answer WHEN 'erased' THEN 'ok' ELSE 'denied' END::audit_outcome, 'erase-patient:' || reason
      FROM patients WHERE id = target;
  END IF;
  RETURN answer;
END $$;--> statement-breakpoint

-- Do painel. Sem motivo para escolher: daqui ninguém passa por cima da guarda do prontuário.
CREATE FUNCTION erase_on_request(target uuid) RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT erase_checked(target, false)
$$;--> statement-breakpoint

REVOKE EXECUTE ON FUNCTION erase_checked(uuid, boolean), erase_on_request(uuid) FROM PUBLIC;
