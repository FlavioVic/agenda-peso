-- Duas consultas confirmadas nunca ocupam o mesmo horário, venha a escrita de onde vier.
-- O intervalo é [início, fim): uma pode começar no minuto em que a outra termina.
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_no_overlap"
  EXCLUDE USING gist (tstzrange("starts_at", "ends_at", '[)') WITH &&)
  WHERE ("status" = 'confirmed');
