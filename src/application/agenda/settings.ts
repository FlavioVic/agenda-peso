import { z } from "zod";
import type { SettingsInput, StaffGateway } from "@/application/contracts";
import { replanReminders } from "@/application/notices";
import type { Dependencies } from "@/application/ports";
import { line, mode, optionalLine } from "@/application/shared/schemas";
import { parsePhone } from "@/domain/patient/phone";
import { fail, ok, type Result } from "@/domain/result";
import { blocksOn, type Calendar, hoursOn } from "@/domain/scheduling/agenda";
import { subtract } from "@/domain/scheduling/periods";
import { checkRules } from "@/domain/scheduling/rules";
import { addDays, slotAt } from "@/domain/scheduling/time";
import type { Day, Period } from "@/domain/scheduling/types";
import { loadAgenda } from "./load-agenda";
import { toStaffAppointment } from "./staff-appointment";

const required = line(200).refine((text) => text !== "");
const optional = optionalLine(500);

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
  (deps: Pick<Dependencies, "unitOfWork" | "clock" | "ids">): StaffGateway["previewSettings"] =>
  async (input) => {
    const checked = check(input);
    if (!checked.ok) return [];
    return deps.unitOfWork.run(async (repositories) => {
      const now = slotAt(deps.clock.now());
      const days = { from: now.day, to: addDays(now.day, DAYS_AHEAD) };
      const { rules, practice, blocks, appointments } = await loadAgenda(repositories, deps, days);
      // Bloqueio dele não muda com os ajustes. Feriado, sim: passa a fechar ou deixa de fechar.
      const holidays = blocks.filter(({ source }) => source === "holiday");
      return appointments
        .filter((visit) => visit.status === "confirmed" && (visit.day > now.day || visit.start > now.start))
        .filter((visit) => fits({ rules, blocks: holidays }, visit))
        .filter((visit) => !fits({ rules: checked.value.rules, blocks: holidays }, visit))
        .map(toStaffAppointment(practice));
    });
  };

const fits = (calendar: Calendar, visit: Period & { day: Day }) =>
  subtract([visit], subtract(hoursOn(calendar, visit.day), blocksOn(calendar, visit.day))).length === 0;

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
