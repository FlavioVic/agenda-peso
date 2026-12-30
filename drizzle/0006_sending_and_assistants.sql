CREATE TYPE "public"."session_use" AS ENUM('panel', 'code', 'connector');--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'summary_written' BEFORE 'measurement_removed';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'connector_added' BEFORE 'patient_exported';--> statement-breakpoint
CREATE TABLE "intake_summaries" (
	"appointment_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"professional_id" uuid NOT NULL,
	"created_at" timestamp (3) with time zone NOT NULL,
	"key_id" text NOT NULL,
	"sealed" "bytea" NOT NULL,
	CONSTRAINT "intake_summaries_appointment_id_version_pk" PRIMARY KEY("appointment_id","version")
);
--> statement-breakpoint
ALTER TABLE "staff_sessions" ADD COLUMN "use" "session_use" DEFAULT 'panel' NOT NULL;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "coming_sequence" integer;--> statement-breakpoint
ALTER TABLE "intake_summaries" ADD CONSTRAINT "intake_summaries_appointment" FOREIGN KEY ("professional_id","appointment_id") REFERENCES "public"."appointments"("professional_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake_summaries" ADD CONSTRAINT "intake_summaries_version" FOREIGN KEY ("appointment_id","version") REFERENCES "public"."intake_versions"("appointment_id","version") ON DELETE cascade ON UPDATE no action;