-- Duas consultas não canceladas do mesmo profissional nunca se cruzam, venha a escrita de onde vier.
-- O fim não faz parte do período: uma pode começar no minuto em que a outra termina.
-- `btree_gist` é o que deixa a igualdade de uuid e de dia entrar no mesmo índice que o período.
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_no_overlap"
  EXCLUDE USING gist ("professional_id" WITH =, "day" WITH =, int4range("start_minute", "end_minute") WITH &&)
  WHERE ("status" <> 'cancelled');--> statement-breakpoint
ALTER TABLE "working_hours" ADD CONSTRAINT "working_hours_no_overlap"
  EXCLUDE USING gist ("professional_id" WITH =, "weekday" WITH =, int4range("start_minute", "end_minute") WITH &&);
