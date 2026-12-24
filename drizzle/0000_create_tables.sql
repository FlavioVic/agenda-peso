CREATE TYPE "public"."token_source" AS ENUM('booking', 'professional', 'notice');--> statement-breakpoint
CREATE TYPE "public"."token_use" AS ENUM('link', 'unlock');--> statement-breakpoint
CREATE TYPE "public"."actor" AS ENUM('patient', 'professional', 'system');--> statement-breakpoint
CREATE TYPE "public"."appointment_status" AS ENUM('confirmed', 'cancelled', 'completed', 'no_show');--> statement-breakpoint
CREATE TYPE "public"."change_type" AS ENUM('booked', 'rescheduled', 'cancelled', 'completed', 'no_show', 'reopened');--> statement-breakpoint
CREATE TYPE "public"."audit_action" AS ENUM('intake_read', 'intake_pdf', 'patient_read', 'patient_updated', 'link_renewed', 'answers_unlocked', 'signed_in', 'summary_read', 'measurement_removed', 'password_changed', 'patient_exported', 'patient_erased');--> statement-breakpoint
CREATE TYPE "public"."audit_outcome" AS ENUM('ok', 'denied');--> statement-breakpoint
CREATE TYPE "public"."audit_subject" AS ENUM('appointment', 'patient', 'account');--> statement-breakpoint
CREATE TYPE "public"."notice_kind" AS ENUM('booked', 'reminder', 'rescheduled', 'cancelled', 'link', 'missed', 'near_change');--> statement-breakpoint
CREATE TYPE "public"."notice_status" AS ENUM('pending', 'prepared', 'sent', 'dismissed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."block_source" AS ENUM('manual', 'holiday');--> statement-breakpoint
CREATE TYPE "public"."mode" AS ENUM('in_person', 'online');--> statement-breakpoint
CREATE TYPE "public"."visit_kind" AS ENUM('first', 'return');--> statement-breakpoint
CREATE TABLE "access_tokens" (
	"hash" "bytea" PRIMARY KEY NOT NULL,
	"insertion_order" bigint GENERATED ALWAYS AS IDENTITY (sequence name "access_tokens_insertion_order_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"professional_id" uuid NOT NULL,
	"appointment_id" uuid NOT NULL,
	"use" "token_use" NOT NULL,
	"link_hash" "bytea",
	"created_by" "token_source" NOT NULL,
	"created_at" timestamp (3) with time zone NOT NULL,
	"expires_at" timestamp (3) with time zone NOT NULL,
	"revoked_at" timestamp (3) with time zone,
	CONSTRAINT "access_tokens_hash_size" CHECK (octet_length("access_tokens"."hash") = 32),
	CONSTRAINT "access_tokens_unlock_has_link" CHECK (("access_tokens"."use" = 'unlock') = ("access_tokens"."link_hash" is not null))
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" "bytea" PRIMARY KEY NOT NULL,
	"hits" integer NOT NULL,
	"resets_at" timestamp (3) with time zone NOT NULL,
	CONSTRAINT "rate_limits_key_size" CHECK (octet_length("rate_limits"."key") = 32),
	CONSTRAINT "rate_limits_hits" CHECK ("rate_limits"."hits" >= 0)
);
--> statement-breakpoint
CREATE TABLE "recovery_codes" (
	"professional_id" uuid NOT NULL,
	"hash" "bytea" NOT NULL,
	"used_at" timestamp (3) with time zone,
	CONSTRAINT "recovery_codes_professional_id_hash_pk" PRIMARY KEY("professional_id","hash"),
	CONSTRAINT "recovery_codes_hash_size" CHECK (octet_length("recovery_codes"."hash") = 32)
);
--> statement-breakpoint
CREATE TABLE "staff_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"professional_id" uuid NOT NULL,
	"hash" "bytea" NOT NULL,
	"device" text NOT NULL,
	"started_at" timestamp (3) with time zone NOT NULL,
	"expires_at" timestamp (3) with time zone NOT NULL,
	"idle_until" timestamp (3) with time zone,
	"ended_at" timestamp (3) with time zone,
	CONSTRAINT "staff_sessions_hash" UNIQUE("hash"),
	CONSTRAINT "staff_sessions_hash_size" CHECK (octet_length("staff_sessions"."hash") = 32)
);
--> statement-breakpoint
CREATE TABLE "appointment_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"insertion_order" bigint GENERATED ALWAYS AS IDENTITY (sequence name "appointment_changes_insertion_order_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"professional_id" uuid NOT NULL,
	"appointment_id" uuid NOT NULL,
	"type" "change_type" NOT NULL,
	"by" "actor" NOT NULL,
	"at" timestamp (3) with time zone NOT NULL,
	"day" date NOT NULL,
	"start_minute" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "appointments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"professional_id" uuid NOT NULL,
	"patient_id" uuid NOT NULL,
	"kind" "visit_kind" NOT NULL,
	"mode" "mode" NOT NULL,
	"day" date NOT NULL,
	"start_minute" integer NOT NULL,
	"end_minute" integer NOT NULL,
	"status" "appointment_status" DEFAULT 'confirmed' NOT NULL,
	"cancelled_by" "actor",
	"sequence" integer DEFAULT 0 NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"created_at" timestamp (3) with time zone NOT NULL,
	CONSTRAINT "appointments_owner" UNIQUE("professional_id","id"),
	CONSTRAINT "appointments_idempotency_key" UNIQUE("professional_id","idempotency_key"),
	CONSTRAINT "appointments_period" CHECK (0 <= "appointments"."start_minute" and "appointments"."start_minute" < "appointments"."end_minute" and "appointments"."end_minute" <= 1440),
	CONSTRAINT "appointments_cancelled_by" CHECK (("appointments"."status" = 'cancelled') = ("appointments"."cancelled_by" is not null))
);
--> statement-breakpoint
CREATE TABLE "patients" (
	"id" uuid PRIMARY KEY NOT NULL,
	"professional_id" uuid NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"phone" text,
	"created_at" timestamp (3) with time zone NOT NULL,
	"erased_at" timestamp (3) with time zone,
	CONSTRAINT "patients_key" UNIQUE("professional_id","key"),
	CONSTRAINT "patients_owner" UNIQUE("professional_id","id"),
	CONSTRAINT "patients_name" CHECK ("patients"."name" <> ''),
	CONSTRAINT "patients_phone" CHECK ("patients"."phone" ~ '^[0-9]{10,11}$'),
	CONSTRAINT "patients_phone_until_erased" CHECK (("patients"."phone" is null) = ("patients"."erased_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY NOT NULL,
	"insertion_order" bigint GENERATED ALWAYS AS IDENTITY (sequence name "audit_log_insertion_order_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"at" timestamp (3) with time zone NOT NULL,
	"professional_id" uuid NOT NULL,
	"actor" "actor" NOT NULL,
	"action" "audit_action" NOT NULL,
	"subject_type" "audit_subject" NOT NULL,
	"subject_id" uuid,
	"intake_version" integer,
	"outcome" "audit_outcome" NOT NULL,
	"session_id" uuid,
	"request_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outbox" (
	"id" uuid PRIMARY KEY NOT NULL,
	"insertion_order" bigint GENERATED ALWAYS AS IDENTITY (sequence name "outbox_insertion_order_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"professional_id" uuid NOT NULL,
	"key" text NOT NULL,
	"kind" "notice_kind" NOT NULL,
	"appointment_id" uuid NOT NULL,
	"due_at" timestamp (3) with time zone NOT NULL,
	"status" "notice_status" DEFAULT 'pending' NOT NULL,
	"status_at" timestamp (3) with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"leased_until" timestamp (3) with time zone,
	CONSTRAINT "outbox_key" UNIQUE("professional_id","key"),
	CONSTRAINT "outbox_attempts" CHECK ("outbox"."attempts" >= 0)
);
--> statement-breakpoint
CREATE TABLE "blocks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"professional_id" uuid NOT NULL,
	"from_day" date NOT NULL,
	"to_day" date NOT NULL,
	"start_minute" integer NOT NULL,
	"end_minute" integer NOT NULL,
	"reason" text NOT NULL,
	"source" "block_source" NOT NULL,
	CONSTRAINT "blocks_days" CHECK ("blocks"."from_day" <= "blocks"."to_day"),
	CONSTRAINT "blocks_period" CHECK (0 <= "blocks"."start_minute" and "blocks"."start_minute" < "blocks"."end_minute" and "blocks"."end_minute" <= 1440)
);
--> statement-breakpoint
CREATE TABLE "holiday_years" (
	"professional_id" uuid NOT NULL,
	"year" smallint NOT NULL,
	CONSTRAINT "holiday_years_professional_id_year_pk" PRIMARY KEY("professional_id","year")
);
--> statement-breakpoint
CREATE TABLE "professionals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"password_hash" text,
	"totp_secret" "bytea",
	"totp_key_id" text,
	"pending_totp_secret" "bytea",
	"pending_totp_key_id" text,
	"last_totp_step" integer,
	"devices_valid_from" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "professionals_totp_has_key" CHECK (("professionals"."totp_secret" is null) = ("professionals"."totp_key_id" is null)),
	CONSTRAINT "professionals_pending_totp_has_key" CHECK (("professionals"."pending_totp_secret" is null) = ("professionals"."pending_totp_key_id" is null))
);
--> statement-breakpoint
CREATE TABLE "services" (
	"professional_id" uuid NOT NULL,
	"kind" "visit_kind" NOT NULL,
	"duration_minutes" integer NOT NULL,
	"modes" "mode"[] NOT NULL,
	CONSTRAINT "services_professional_id_kind_pk" PRIMARY KEY("professional_id","kind"),
	CONSTRAINT "services_duration" CHECK ("services"."duration_minutes" between 1 and 1440)
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"professional_id" uuid PRIMARY KEY NOT NULL,
	"buffer_minutes" integer NOT NULL,
	"notice_minutes" integer NOT NULL,
	"change_notice_minutes" integer NOT NULL,
	"horizon_days" integer NOT NULL,
	"closes_on_holidays" boolean NOT NULL,
	"professional_name" text NOT NULL,
	"professional_crn" text NOT NULL,
	"privacy_contact" text NOT NULL,
	"city" text NOT NULL,
	"address" text,
	"meeting_url" text,
	"phone" text,
	CONSTRAINT "settings_limits" CHECK ("settings"."buffer_minutes" >= 0 and "settings"."notice_minutes" >= 0 and "settings"."change_notice_minutes" >= 0 and "settings"."horizon_days" > 0)
);
--> statement-breakpoint
CREATE TABLE "working_hours" (
	"professional_id" uuid NOT NULL,
	"weekday" smallint NOT NULL,
	"start_minute" integer NOT NULL,
	"end_minute" integer NOT NULL,
	CONSTRAINT "working_hours_professional_id_weekday_start_minute_pk" PRIMARY KEY("professional_id","weekday","start_minute"),
	CONSTRAINT "working_hours_weekday" CHECK ("working_hours"."weekday" between 0 and 6),
	CONSTRAINT "working_hours_period" CHECK (0 <= "working_hours"."start_minute" and "working_hours"."start_minute" < "working_hours"."end_minute" and "working_hours"."end_minute" <= 1440)
);
--> statement-breakpoint
CREATE TABLE "consents" (
	"professional_id" uuid NOT NULL,
	"appointment_id" uuid NOT NULL,
	"version" text NOT NULL,
	"text_hash" "bytea" NOT NULL,
	"mode" "mode" NOT NULL,
	"accepted_at" timestamp (3) with time zone NOT NULL,
	CONSTRAINT "consents_appointment_id_version_pk" PRIMARY KEY("appointment_id","version"),
	CONSTRAINT "consents_text_hash_size" CHECK (octet_length("consents"."text_hash") = 32)
);
--> statement-breakpoint
CREATE TABLE "intake_drafts" (
	"appointment_id" uuid PRIMARY KEY NOT NULL,
	"professional_id" uuid NOT NULL,
	"screen_id" text NOT NULL,
	"revision" integer NOT NULL,
	"saved_at" timestamp (3) with time zone NOT NULL,
	"key_id" text NOT NULL,
	"sealed" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "intake_versions" (
	"appointment_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"professional_id" uuid NOT NULL,
	"consent_version" text NOT NULL,
	"submitted_at" timestamp (3) with time zone NOT NULL,
	"key_id" text NOT NULL,
	"sealed" "bytea" NOT NULL,
	CONSTRAINT "intake_versions_appointment_id_version_pk" PRIMARY KEY("appointment_id","version")
);
--> statement-breakpoint
CREATE TABLE "intakes" (
	"appointment_id" uuid PRIMARY KEY NOT NULL,
	"professional_id" uuid NOT NULL,
	"latest_version" integer NOT NULL,
	CONSTRAINT "intakes_version" CHECK ("intakes"."latest_version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "measurements" (
	"id" uuid PRIMARY KEY NOT NULL,
	"insertion_order" bigint GENERATED ALWAYS AS IDENTITY (sequence name "measurements_insertion_order_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"professional_id" uuid NOT NULL,
	"patient_id" uuid NOT NULL,
	"measure_id" text NOT NULL,
	"day" date NOT NULL,
	"key_id" text NOT NULL,
	"sealed" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notes" (
	"appointment_id" uuid PRIMARY KEY NOT NULL,
	"professional_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"saved_at" timestamp (3) with time zone NOT NULL,
	"key_id" text NOT NULL,
	"sealed" "bytea" NOT NULL
);
--> statement-breakpoint
ALTER TABLE "access_tokens" ADD CONSTRAINT "access_tokens_link_hash_access_tokens_hash_fk" FOREIGN KEY ("link_hash") REFERENCES "public"."access_tokens"("hash") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_tokens" ADD CONSTRAINT "access_tokens_appointment" FOREIGN KEY ("professional_id","appointment_id") REFERENCES "public"."appointments"("professional_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recovery_codes" ADD CONSTRAINT "recovery_codes_professional_id_professionals_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professionals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_sessions" ADD CONSTRAINT "staff_sessions_professional_id_professionals_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professionals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_changes" ADD CONSTRAINT "appointment_changes_appointment" FOREIGN KEY ("professional_id","appointment_id") REFERENCES "public"."appointments"("professional_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_professional_id_professionals_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professionals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_patient" FOREIGN KEY ("professional_id","patient_id") REFERENCES "public"."patients"("professional_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patients" ADD CONSTRAINT "patients_professional_id_professionals_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professionals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_professional_id_professionals_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professionals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outbox" ADD CONSTRAINT "outbox_appointment" FOREIGN KEY ("professional_id","appointment_id") REFERENCES "public"."appointments"("professional_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_professional_id_professionals_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professionals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holiday_years" ADD CONSTRAINT "holiday_years_professional_id_professionals_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professionals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_professional_id_professionals_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professionals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_professional_id_professionals_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professionals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "working_hours" ADD CONSTRAINT "working_hours_professional_id_professionals_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professionals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_appointment" FOREIGN KEY ("professional_id","appointment_id") REFERENCES "public"."appointments"("professional_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake_drafts" ADD CONSTRAINT "intake_drafts_appointment" FOREIGN KEY ("professional_id","appointment_id") REFERENCES "public"."appointments"("professional_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake_versions" ADD CONSTRAINT "intake_versions_appointment_id_intakes_appointment_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."intakes"("appointment_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake_versions" ADD CONSTRAINT "intake_versions_appointment" FOREIGN KEY ("professional_id","appointment_id") REFERENCES "public"."appointments"("professional_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intakes" ADD CONSTRAINT "intakes_appointment" FOREIGN KEY ("professional_id","appointment_id") REFERENCES "public"."appointments"("professional_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "measurements" ADD CONSTRAINT "measurements_patient" FOREIGN KEY ("professional_id","patient_id") REFERENCES "public"."patients"("professional_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_appointment" FOREIGN KEY ("professional_id","appointment_id") REFERENCES "public"."appointments"("professional_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_tokens_by_appointment" ON "access_tokens" USING btree ("appointment_id");--> statement-breakpoint
CREATE INDEX "access_tokens_by_link" ON "access_tokens" USING btree ("link_hash");--> statement-breakpoint
CREATE INDEX "staff_sessions_by_expiry" ON "staff_sessions" USING btree ("professional_id","expires_at");--> statement-breakpoint
CREATE INDEX "appointment_changes_by_time" ON "appointment_changes" USING btree ("professional_id","at" desc);--> statement-breakpoint
CREATE INDEX "appointments_by_day" ON "appointments" USING btree ("professional_id","day","start_minute");--> statement-breakpoint
CREATE INDEX "appointments_by_patient" ON "appointments" USING btree ("patient_id","day");--> statement-breakpoint
CREATE INDEX "appointments_confirmed_by_end" ON "appointments" USING btree ("professional_id","day","end_minute") WHERE "appointments"."status" = 'confirmed';--> statement-breakpoint
CREATE INDEX "patients_by_phone" ON "patients" USING btree ("professional_id","phone");--> statement-breakpoint
CREATE INDEX "audit_log_by_time" ON "audit_log" USING btree ("professional_id","at" desc,"insertion_order" desc);--> statement-breakpoint
CREATE INDEX "audit_log_by_subject" ON "audit_log" USING btree ("professional_id","subject_id","at" desc);--> statement-breakpoint
CREATE INDEX "outbox_open" ON "outbox" USING btree ("professional_id","due_at") WHERE "outbox"."status" in ('pending', 'prepared');--> statement-breakpoint
CREATE INDEX "outbox_by_appointment" ON "outbox" USING btree ("appointment_id");--> statement-breakpoint
CREATE INDEX "blocks_by_day" ON "blocks" USING btree ("professional_id","to_day");--> statement-breakpoint
CREATE INDEX "intake_versions_corrected" ON "intake_versions" USING btree ("professional_id","submitted_at") WHERE "intake_versions"."version" > 1;--> statement-breakpoint
CREATE INDEX "measurements_by_patient" ON "measurements" USING btree ("patient_id","day");