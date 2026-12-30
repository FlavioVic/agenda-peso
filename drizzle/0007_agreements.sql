ALTER TYPE "public"."notice_kind" ADD VALUE 'agreed' BEFORE 'near_change';--> statement-breakpoint
CREATE TABLE "agreements" (
	"appointment_id" uuid PRIMARY KEY NOT NULL,
	"professional_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"saved_at" timestamp (3) with time zone NOT NULL,
	"key_id" text NOT NULL,
	"sealed" "bytea" NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agreements" ADD CONSTRAINT "agreements_appointment" FOREIGN KEY ("professional_id","appointment_id") REFERENCES "public"."appointments"("professional_id","id") ON DELETE no action ON UPDATE no action;