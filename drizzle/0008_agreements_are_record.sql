-- O que ficou combinado também é prontuário: prova que houve atendimento, conta para os 20 anos e sai no pedido de
-- exclusão. As três funções são as de `expire_and_erase`, com esta tabela a mais.

CREATE OR REPLACE FUNCTION has_record(visit appointments) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT FROM notes WHERE appointment_id = visit.id)
      OR EXISTS (SELECT FROM agreements WHERE appointment_id = visit.id)
      OR EXISTS (SELECT FROM measurements WHERE patient_id = visit.patient_id AND day = visit.day)
$$;--> statement-breakpoint

CREATE OR REPLACE FUNCTION last_record(target uuid) RETURNS timestamptz LANGUAGE sql STABLE AS $$
  SELECT greatest(
    (SELECT max(starts_at(visit)) FROM appointments AS visit WHERE patient_id = target AND status = 'completed'),
    (SELECT max(saved_at) FROM notes JOIN appointments ON appointments.id = appointment_id WHERE patient_id = target),
    (SELECT max(saved_at) FROM agreements JOIN appointments ON appointments.id = appointment_id
      WHERE patient_id = target),
    (SELECT max(day)::timestamp AT TIME ZONE 'America/Sao_Paulo' FROM measurements WHERE patient_id = target))
$$;--> statement-breakpoint

CREATE OR REPLACE FUNCTION forget_patients(targets uuid[], as_of timestamptz) RETURNS void LANGUAGE plpgsql AS $$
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
  DELETE FROM agreements WHERE appointment_id = ANY(visits);
  DELETE FROM measurements WHERE patient_id = ANY(targets);
  DELETE FROM access_tokens WHERE appointment_id = ANY(visits);
  DELETE FROM outbox WHERE appointment_id = ANY(visits);
  UPDATE patients SET name = 'Cadastro apagado', phone = NULL, key = 'erased:' || id, erased_at = as_of
   WHERE id = ANY(targets);
END $$;
