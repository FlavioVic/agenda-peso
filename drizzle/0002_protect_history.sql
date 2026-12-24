-- A permissão já impede a aplicação. Os gatilhos impedem também o dono do banco, por engano ou por pressa.
CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'A tabela % só recebe linha nova.', tg_table_name USING ERRCODE = 'insufficient_privilege';
END $$;--> statement-breakpoint

CREATE TRIGGER audit_log_only_grows BEFORE UPDATE OR DELETE OR TRUNCATE ON "audit_log"
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();--> statement-breakpoint

-- Anamnese enviada não muda. Duas exceções: trocar a chave da cifra, que não toca em mais nada da linha,
-- e apagar por prazo ou a pedido, que só acontece dentro de `purge_expired` e de `erase_patient`.
CREATE FUNCTION protect_sent_intake() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF tg_op = 'UPDATE' AND to_jsonb(new) - 'sealed' - 'key_id' = to_jsonb(old) - 'sealed' - 'key_id' THEN
    RETURN new;
  END IF;
  IF tg_op = 'DELETE' AND current_setting('agenda_peso.erasing', true) = 'on' THEN
    RETURN old;
  END IF;
  RAISE EXCEPTION 'Anamnese enviada não muda nem some.' USING ERRCODE = 'insufficient_privilege';
END $$;--> statement-breakpoint

CREATE TRIGGER intake_versions_never_change BEFORE UPDATE OR DELETE ON "intake_versions"
  FOR EACH ROW EXECUTE FUNCTION protect_sent_intake();--> statement-breakpoint
CREATE TRIGGER intake_versions_never_truncate BEFORE TRUNCATE ON "intake_versions"
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
