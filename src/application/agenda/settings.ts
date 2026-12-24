import { z } from "zod";
import { replanReminders } from "@/application/notices";
import type { SettingsInput, StaffGateway } from "@/application/contracts";
import type { Dependencies } from "@/application/ports";
import { mode } from "@/application/shared/schemas";
import { parsePhone } from "@/domain/patient/phone";
import { fail, ok, type Result } from "@/domain/result";
import { hoursOn } from "@/domain/scheduling/agenda";
import { subtract } from "@/domain/scheduling/periods";
import { checkRules } from "@/domain/scheduling/rules";
import { addDays, slotAt } from "@/domain/scheduling/time";
import type { AgendaRules, Period } from "@/domain/scheduling/types";
import { toStaffAppointment } from "./staff-appointment";

const required = z.string().trim().min(1).max(200);
const optional = z
  .string()
  .trim()
  .max(500)
  .nullable()
  .transform((text) => text || null);

const kindRules = z.object({ durationMinutes: z.number(), modes: z.array(mode) });

/** Os nomes dos campos com problema saem daqui: "weekHours.1.0", "professionalName", "meetingUrl". */
const rulesSchema = z.object({
  weekHours: z.array(z.array(z.object({ start: z.number(), end: z.number() })).max(12)),
  kinds: z.object({ first: kindRules, return: kindRules }),
  bufferMinutes: z.number(),
  noticeMinutes: z.number(),
  changeNoticeMinutes: z.number(),
  horizonDays: z.number(),
  closesOnHolidays: z.boolean(),
});

const practiceSchema = z.object({
  professionalName: required,
  professionalCrn: required,
  privacyContact: required,
  city: required,
  address: optional,
  // Vira link na tela do paciente: `javascript:` não entra.
  meetingUrl: optional.refine((url) => url === null || (URL.canParse(url) && new URL(url).protocol === "https:")),
  phone: optional.refine((phone) => phone === null || parsePhone(phone) !== null),
});

function check({ rules, practice }: SettingsInput): Result<SettingsInput, "invalid"> {
  const shape = rulesSchema.safeParse(rules);
  if (!shape.success) return invalidAt(shape.error);
  const checked = checkRules(shape.data);
  if (!checked.ok) return checked;
  const person = practiceSchema.safeParse(practice);
  if (!person.success) return invalidAt(person.error);
  const { phone } = person.data;
  return ok({ rules: checked.value, practice: { ...person.data, phone: phone && parsePhone(phone) } });
}

const invalidAt = ({ issues }: z.ZodError) => fail("invalid", { fieldId: issues[0]!.path.join(".") });

export const settings =
  ({ unitOfWork }: Pick<Dependencies, "unitOfWork">): StaffGateway["settings"] =>
  () =>
    unitOfWork.run((repositories) => repositories.settings.read());

/** Ninguém marca com mais antecedência que isto. */
const DAYS_AHEAD = 730;

/** As que deixariam de caber. Encaixe que já estava fora do expediente não é novidade. */
export const previewSettings =
  ({ unitOfWork, clock }: Pick<Dependencies, "unitOfWork" | "clock">): StaffGateway["previewSettings"] =>
  async (input) => {
    const checked = check(input);
    if (!checked.ok) return [];
    return unitOfWork.run(async ({ settings, appointments }) => {
      const now = slotAt(clock.now());
      const { rules, practice } = await settings.read();
      const ahead = await appointments.between(now.day, addDays(now.day, DAYS_AHEAD));
      return ahead
        .filter((visit) => visit.status === "confirmed" && (visit.day > now.day || visit.start > now.start))
        .filter((visit) => fits(rules, visit) && !fits(checked.value.rules, visit))
        .map(toStaffAppointment(practice));
    });
  };

const fits = (rules: AgendaRules, visit: Period & { day: string }) =>
  subtract([visit], hoursOn({ rules, blocks: [] }, visit.day)).length === 0;

export const saveSettings =
  ({ unitOfWork, clock }: Pick<Dependencies, "unitOfWork" | "clock">): StaffGateway["saveSettings"] =>
  async (input) => {
    const checked = check(input);
    if (!checked.ok) return checked;
    return unitOfWork.changeAgenda(async (repositories) => {
      await repositories.settings.save(checked.value);
      await replanReminders(repositories, { clock });
      return ok(null);
    });
  };
