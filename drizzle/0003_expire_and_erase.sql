-- Prazos de guarda e pedido de exclusão. Moram no banco porque a aplicação não tem permissão para apagar
-- anamnese: ela só pode pedir a limpeza, e a regra do que sai é esta aqui.

CREATE FUNCTION starts_at(visit appointments) RETURNS timestamptz LANGUAGE sql STABLE AS $$
  SELECT (visit.day + make_interval(mins => visit.start_minute)) AT TIME ZONE 'America/Sao_Paulo'
$$;--> statement-breakpoint

-- Anotação, ou medida no mesmo dia, prova que houve atendimento, mesmo que alguém tenha tocado em "Faltou".
CREATE FUNCTION has_record(visit appointments) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT FROM notes WHERE appointment_id = visit.id)
      OR EXISTS (SELECT FROM measurements WHERE patient_id = visit.patient_id AND day = visit.day)
$$;--> statement-breakpoint

-- Quando o prontuário deste paciente cresceu pela última vez. Nulo: nunca houve prontuário.
CREATE FUNCTION last_record(target uuid) RETURNS timestamptz LANGUAGE sql STABLE AS $$
  SELECT greatest(
    (SELECT max(starts_at(visit)) FROM appointments AS visit WHERE patient_id = target AND status = 'completed'),
    (SELECT max(saved_at) FROM notes JOIN appointments ON appointments.id = appointment_id WHERE patient_id = target),
    (SELECT max(day)::timestamp AT TIME ZONE 'America/Sao_Paulo' FROM measurements WHERE patient_id = target))
$$;--> statement-breakpoint

-- Apaga tudo o que diz quem eram ou o que contaram. A linha do cadastro e as consultas ficam, para a agenda
-- antiga continuar inteira, mas não apontam mais para ninguém: até a chave de busca trazia nome e telefone.
CREATE FUNCTION forget_patients(targets uuid[], as_of timestamptz) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  visits uuid[] := ARRAY(SELECT id FROM appointments WHERE patient_id = ANY(targets));
BEGIN
  PERFORM set_config('agenda_peso.erasing', 'on', true);
  DELETE FROM intake_versions WHERE appointment_id = ANY(visits);
  PERFORM set_config('agenda_peso.erasing', 'off', true);
  DELETE FROM intakes WHERE appointment_id = ANY(visits);
  DELETE FROM intake_drafts WHERE appointment_id = ANY(visits);
  DELETE FROM consents WHERE appointment_id = ANY(visits);
  DELETE FROM notes WHERE appointment_id = ANY(visits);
  DELETE FROM measurements WHERE patient_id = ANY(targets);
  DELETE FROM access_tokens WHERE appointment_id = ANY(visits);
  DELETE FROM outbox WHERE appointment_id = ANY(visits);
  UPDATE patients SET name = 'Cadastro apagado', phone = NULL, key = 'erased:' || id, erased_at = as_of
   WHERE id = ANY(targets);
END $$;--> statement-breakpoint

-- Cada prazo trava as linhas candidatas em um comando e confere de novo no seguinte: quem estava anotando ou
-- remarcando naquele instante termina primeiro, e o segundo comando já enxerga o que ele gravou.
CREATE FUNCTION purge_expired(as_of timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  candidates uuid[];
  expired uuid[];
  kept uuid[];
  forgotten uuid[];
  past_retention uuid[];
  drafts_gone integer;
  links_gone integer;
  sessions_gone integer;
  notices_gone integer;
  counters_gone integer;
BEGIN
  IF as_of > now() + interval '1 hour' AND session_user <> current_user THEN
    RAISE EXCEPTION 'Só o dono do banco pode limpar com data no futuro.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Consulta que não aconteceu: respostas e aceite saem 30 dias depois do horário.
  candidates := ARRAY(
    SELECT visit.id FROM appointments AS visit
     WHERE status IN ('cancelled', 'no_show') AND starts_at(visit) < as_of - interval '30 days'
       AND (EXISTS (SELECT FROM intakes WHERE appointment_id = visit.id)
         OR EXISTS (SELECT FROM consents WHERE appointment_id = visit.id))
       FOR UPDATE);
  kept := ARRAY(SELECT visit.id FROM appointments AS visit WHERE id = ANY(candidates) AND has_record(visit));
  expired := ARRAY(SELECT unnest(candidates) EXCEPT SELECT unnest(kept));
  PERFORM set_config('agenda_peso.erasing', 'on', true);
  DELETE FROM intake_versions WHERE appointment_id = ANY(expired);
  PERFORM set_config('agenda_peso.erasing', 'off', true);
  DELETE FROM intakes WHERE appointment_id = ANY(expired);
  DELETE FROM consents WHERE appointment_id = ANY(expired);

  -- O que a pessoa não enviou nunca virou prontuário: sai em 7 dias, seja qual for o estado da consulta.
  DELETE FROM intake_drafts USING appointments AS visit
   WHERE visit.id = appointment_id AND starts_at(visit) < as_of - interval '7 days';
  GET DIAGNOSTICS drafts_gone = ROW_COUNT;

  -- Quem nunca foi atendido é esquecido 12 meses depois da última consulta marcada.
  candidates := ARRAY(
    SELECT id FROM patients
     WHERE erased_at IS NULL AND created_at < as_of - interval '12 months' AND last_record(id) IS NULL
       AND NOT EXISTS (SELECT FROM appointments AS visit WHERE visit.patient_id = patients.id
                        AND (status = 'confirmed' OR starts_at(visit) >= as_of - interval '12 months'))
       FOR UPDATE);
  forgotten := ARRAY(
    SELECT id FROM patients
     WHERE id = ANY(candidates) AND last_record(id) IS NULL
       AND NOT EXISTS (SELECT FROM appointments AS visit WHERE visit.patient_id = patients.id
                        AND (status = 'confirmed' OR starts_at(visit) >= as_of - interval '12 months')));
  PERFORM forget_patients(forgotten, as_of);

  DELETE FROM access_tokens WHERE least(revoked_at, expires_at) < as_of - interval '30 days';
  GET DIAGNOSTICS links_gone = ROW_COUNT;
  DELETE FROM staff_sessions WHERE least(ended_at, idle_until, expires_at) < as_of - interval '90 days';
  GET DIAGNOSTICS sessions_gone = ROW_COUNT;
  DELETE FROM outbox WHERE status IN ('sent', 'dismissed', 'failed') AND status_at < as_of - interval '90 days';
  GET DIAGNOSTICS notices_gone = ROW_COUNT;
  DELETE FROM rate_limits WHERE resets_at < as_of - interval '24 hours';
  GET DIAGNOSTICS counters_gone = ROW_COUNT;

  -- Prontuário nunca sai sozinho. Passados 20 anos do último registro, a lista vai para uma pessoa decidir.
  past_retention := ARRAY(SELECT id FROM patients WHERE last_record(id) < as_of - interval '20 years');

  RETURN jsonb_build_object(
    'intakes', cardinality(expired), 'drafts', drafts_gone, 'patients', cardinality(forgotten), 'links', links_gone,
    'sessions', sessions_gone, 'notices', notices_gone, 'counters', counters_gone,
    'keptVisits', to_jsonb(kept), 'pastRetention', to_jsonb(past_retention));
END $$;--> statement-breakpoint

-- Pedido do paciente. A resposta é `erased`, `not_found` ou o motivo de não apagar:
--   `kept_record`: há prontuário com menos de 20 anos, e a norma manda guardar;
--   `unresolved_visit`: uma consulta já passou e ninguém disse se a pessoa veio.
-- Só ordem da Justiça passa por cima dos dois. O pedido negado também vai para a trilha.
CREATE FUNCTION erase_patient(target uuid, reason text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  patient patients;
  answer text := 'erased';
BEGIN
  IF reason NOT IN ('request', 'legal_order') THEN
    RAISE EXCEPTION 'Motivo desconhecido: %. Use request ou legal_order.', reason USING ERRCODE = 'check_violation';
  END IF;
  SELECT * INTO patient FROM patients WHERE id = target AND erased_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;
  PERFORM FROM appointments WHERE patient_id = target FOR UPDATE;

  IF reason <> 'legal_order' THEN
    IF last_record(target) >= now() - interval '20 years' THEN
      answer := 'kept_record';
    ELSIF EXISTS (SELECT FROM appointments AS visit
                   WHERE patient_id = target AND status = 'confirmed' AND starts_at(visit) < now()) THEN
      answer := 'unresolved_visit';
    END IF;
  END IF;

  INSERT INTO audit_log (id, at, professional_id, actor, action, subject_type, subject_id, outcome, request_id)
  VALUES (gen_random_uuid(), now(), patient.professional_id, 'system', 'patient_erased', 'patient', target,
          CASE answer WHEN 'erased' THEN 'ok' ELSE 'denied' END::audit_outcome, 'erase-patient:' || reason);
  IF answer <> 'erased' THEN
    RETURN answer;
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
  RETURN answer;
END $$;--> statement-breakpoint

REVOKE EXECUTE ON FUNCTION purge_expired(timestamptz), erase_patient(uuid, text), forget_patients(uuid[], timestamptz)
  FROM PUBLIC;
