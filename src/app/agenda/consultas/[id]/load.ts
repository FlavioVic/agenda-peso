import { notFound } from "next/navigation";
import { z } from "zod";
import { db } from "@/server/db/client";
import { findAppointment } from "@/server/db/queries";
import { requireProfessional } from "@/server/session";

export async function loadAppointment(params: Promise<{ id: string }>) {
  await requireProfessional();
  const id = z.uuid().safeParse((await params).id);
  return (id.success && (await findAppointment(db(), { id: id.data }))) || notFound();
}
