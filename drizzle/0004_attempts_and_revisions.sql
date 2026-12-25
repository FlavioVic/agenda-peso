ALTER TYPE "public"."audit_action" ADD VALUE 'second_factor_on' BEFORE 'patient_exported';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'second_factor_off' BEFORE 'patient_exported';--> statement-breakpoint
ALTER TABLE "blocks" ADD COLUMN "idempotency_key" uuid;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "revision" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "measurements" ADD COLUMN "idempotency_key" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_idempotency_key" UNIQUE("professional_id","idempotency_key");--> statement-breakpoint
ALTER TABLE "measurements" ADD CONSTRAINT "measurements_idempotency_key" UNIQUE("professional_id","idempotency_key","patient_id","day","measure_id");