ALTER TYPE "public"."audit_action" ADD VALUE 'patient_joined';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'patient_separated';--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "moved_from" uuid;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "merged_into" uuid;--> statement-breakpoint
ALTER TABLE "measurements" ADD COLUMN "moved_from" uuid;--> statement-breakpoint
ALTER TABLE "patients" ADD CONSTRAINT "patients_merged_into" FOREIGN KEY ("professional_id","merged_into") REFERENCES "public"."patients"("professional_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "patients_merged" ON "patients" USING btree ("merged_into") WHERE "patients"."merged_into" is not null;--> statement-breakpoint
ALTER TABLE "patients" ADD CONSTRAINT "patients_merged_into_other" CHECK ("patients"."merged_into" <> "patients"."id");