import { EXAMPLE_ANSWERS } from "@/domain/intake/example";
import { blocksOn } from "@/domain/scheduling/availability";
import { addDays, fromInstant, toInstant, weekdayOf } from "@/domain/scheduling/time";
import { newCode } from "./appointments";
import { db } from "./db/client";
import { listBlocks, loadRules } from "./db/queries";
import { appointments, intakes, rateLimits, services, settings, workingHours } from "./db/schema";
import { ensureHolidays } from "./holidays";
import { submitIntake } from "./intakes";

const SERVICES = [
  {
    id: "primeira",
    name: "Primeira consulta",
    description: "Conversa completa sobre rotina, objetivos e alimentação.",
    durationMinutes: 60,
    allowsOnline: true,
    position: 1,
  },
  {
    id: "retorno",
    name: "Retorno",
    description: "Acompanhamento e ajustes do plano.",
    durationMinutes: 30,
    allowsOnline: true,
    position: 2,
  },
  {
    id: "medidas",
    name: "Avaliação de medidas",
    description: "Peso, medidas e composição corporal. Só presencial.",
    durationMinutes: 30,
    allowsOnline: false,
    position: 3,
  },
];

const HOLIDAY_DAYS = 365;

/** Configuração inicial. Pode rodar de novo: não mexe no que já existe. */
export async function seedDefaults(now = new Date()) {
  await db().transaction(async (tx) => {
    const created = await tx.insert(settings).values({}).onConflictDoNothing().returning();
    if (created.length === 0) return;
    await tx.insert(services).values(SERVICES);
    await tx.insert(workingHours).values(
      [1, 2, 3, 4, 5].flatMap((weekday) => [
        { weekday, startMinute: 8 * 60, endMinute: 12 * 60 },
        { weekday, startMinute: 13 * 60 + 30, endMinute: 18 * 60 },
      ]),
    );
  });
  await ensureHolidays(db(), addDays(fromInstant(now).day, HOLIDAY_DAYS), now);
}

/** Consulta futura e sem anamnese, citada no README para abrir a visão do paciente. */
const DEMO_CODE = "DEMQ23";
const DEMO_PHONE = "11955550107";

const DEMO_PATIENTS = [
  "Marina Duarte",
  "Caio Bittencourt",
  "Lívia Tavares",
  "Renato Sales",
  "Joana Figueira",
  "Otávio Lemos",
  "Bruna Cardim",
  "Teo Vasques",
  "Alice Monteverde",
  "Davi Peçanha",
  "Clara Nogueira",
  "Hugo Sampaio",
];
const DEMO_DAYS: [start: number, serviceId: string][][] = [
  [
    [480, "primeira"],
    [600, "retorno"],
    [810, "primeira"],
    [930, "medidas"],
  ],
  [
    [540, "retorno"],
    [600, "primeira"],
    [960, "retorno"],
  ],
  [
    [480, "medidas"],
    [840, "primeira"],
    [1020, "retorno"],
  ],
];

/** Pacientes inventados. Apaga as consultas existentes, por isso só roda quando pedido. */
export async function seedDemo(now = new Date()) {
  await db().delete(rateLimits);
  await db().delete(intakes);
  await db().delete(appointments);
  const today = fromInstant(now).day;
  const [rules, blocked] = await Promise.all([loadRules(db()), listBlocks(db(), today)]);
  const queue = DEMO_PATIENTS.map((name, index) => ({ name, index }));

  for (let offset = 0, used = 0; queue.length > 0 && offset < 60; offset++) {
    const day = addDays(today, offset);
    if (!rules.hours[weekdayOf(day)] || blocksOn(blocked, day).length > 0) continue;
    for (const [start, serviceId] of DEMO_DAYS[used++ % DEMO_DAYS.length]!) {
      const patient = queue.shift();
      if (!patient) break;
      const service = SERVICES.find((item) => item.id === serviceId)!;
      const [created] = await db()
        .insert(appointments)
        .values({
          code: patient.index === 7 ? DEMO_CODE : newCode(),
          serviceId,
          mode: service.allowsOnline && patient.index % 4 === 1 ? "online" : "presencial",
          startsAt: toInstant(day, start),
          endsAt: toInstant(day, start + service.durationMinutes),
          patientName: patient.name,
          patientPhone: patient.index === 7 ? DEMO_PHONE : `11955550${100 + patient.index}`,
          patientEmail: `paciente${patient.index + 1}@example.com`,
          seenAt: patient.index % 5 === 4 ? null : now,
        })
        .returning({ id: appointments.id });
      if (patient.index % 3 === 0) {
        await submitIntake(created!.id, { consent: true, answers: EXAMPLE_ANSWERS }, now);
      }
    }
  }
}
