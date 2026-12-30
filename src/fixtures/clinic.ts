import type { Draft, IntakeVersion, Measurement, NewAppointment, NewPatient, Settings } from "@/application/ports";
import type { Actor } from "@/domain/audit";
import { patientKey } from "@/domain/patient/name";
import { endsAt } from "@/domain/scheduling/appointment";
import { addDays, addMinutes, instantOf, slotAt } from "@/domain/scheduling/time";
import type { AppointmentStatus, Block, Day, Instant, Period, Slot } from "@/domain/scheduling/types";
import { answersOnReturn, draftAnswers, sentAnswers } from "./answers";
import { fixtureId } from "./ids";
import { PEOPLE, PERSON_IDS, type PersonId, phoneOf } from "./people";
import { createPlanner, type Planner, type PlannerOptions } from "./planner";
import { eveningOf, recently } from "./timeline";
import { NEXT_CANDIDATES, type VisitPlan, visitPlans } from "./visits";

/** O que aconteceu com a consulta depois de marcada, em ordem. */
export type VisitEvent = { by: Actor; at: Instant } & (
  { type: "moved"; to: Slot & Period } | { type: "status"; status: AppointmentStatus }
);

export interface FixtureVisit {
  person: PersonId;
  /** Na hora em que foi marcada. Quem mudou de hora tem um `moved` em `events`. */
  appointment: NewAppointment;
  booked: { by: Actor; at: Instant };
  events: VisitEvent[];
  intakes: Omit<IntakeVersion, "consentVersion">[];
  draft: Draft | null;
  note: { text: string; savedAt: Instant } | null;
  agreement: { text: string; savedAt: Instant } | null;
  leftBehind: VisitPlan["leftBehind"] | null;
}

/** Um consultório inteiro, com seis semanas de agenda em volta de `now`. Só dado fictício. */
export interface Clinic {
  now: Instant;
  settings: Settings;
  blocks: Block[];
  holidays: Planner["holidays"];
  patients: NewPatient[];
  visits: FixtureVisit[];
  measurements: Measurement[];
  /** Os dias de atendimento da última semana, do mais novo para o mais velho. */
  recentWorkdays: Day[];
}

export function createClinic(now: Instant, options?: PlannerOptions): Clinic {
  const planner = createPlanner(now, options);
  const visits = createVisits(now, planner);
  return {
    now,
    settings: planner.settings,
    blocks: planner.blocks,
    holidays: planner.holidays,
    patients: PERSON_IDS.map((person, index) => createPatient(person, index, visits)),
    visits,
    measurements: createMeasurements(visits),
    recentWorkdays: [-1, -2, -3, -4, -5].map(planner.workday),
  };
}

type PlannedVisit = FixtureVisit & { plan: VisitPlan | null };

function createVisits(now: Instant, planner: Planner): PlannedVisit[] {
  const today = slotAt(now).day;
  const intakes = sentAnswers(today);
  const newer = answersOnReturn(today);
  const drafts = draftAnswers(today);
  /** Quando terminou a última consulta de cada pessoa: é aí que o retorno é marcado. */
  const lastEnd = new Map<PersonId, Instant>();
  const durations = planner.settings.rules.kinds;

  const create = (plan: VisitPlan | null, person: PersonId, first: Slot, final: Slot, index: number): PlannedVisit => {
    const kind = plan?.kind ?? planner.next.kind;
    const mode = plan?.mode ?? "in_person";
    const id = fixtureId("visit", index + 1);
    const withEnd = ({ day, start }: Slot) => ({ day, start, end: start + durations[kind].durationMinutes });
    const appointment = {
      id,
      patientId: patientId(person),
      kind,
      mode,
      ...withEnd(first),
      idempotencyKey: fixtureId("attempt", index + 1),
    };
    const previousEnd = kind === "return" ? lastEnd.get(person) : undefined;
    const booked = bookingOf(plan, final.day, previousEnd, index);
    const events = eventsOf(plan, withEnd(final));
    const isOver = endsAt(withEnd(final)) <= now;
    if (isOver && !plan?.outcome) {
      events.push({ type: "status", status: "completed", by: "professional", at: endsAt(withEnd(final)) });
      lastEnd.set(person, endsAt(withEnd(final)));
    }

    const answers = kind === "first" ? ((plan?.comesBack ? newer : intakes)[person] ?? []) : [];
    const draft = kind === "first" ? drafts[person] : undefined;
    const submittedAt = [addMinutes(booked.at, 14), recently(now, 190)];
    return {
      plan,
      person,
      appointment,
      booked,
      events,
      intakes: answers.map((version, position) => ({
        appointmentId: id,
        version: position + 1,
        answers: version,
        submittedAt: submittedAt[position]!,
      })),
      draft: draft ? { appointmentId: id, ...draft, revision: 1, savedAt: addMinutes(booked.at, 9) } : null,
      note: plan?.note && isOver ? { text: plan.note, savedAt: addMinutes(endsAt(withEnd(final)), 4) } : null,
      agreement:
        plan?.agreed && isOver
          ? { text: plan.agreed.join("\n"), savedAt: addMinutes(endsAt(withEnd(final)), -3) }
          : null,
      leftBehind: plan?.leftBehind ?? null,
    };
  };

  /** Primeira consulta quem marca é o paciente, dias antes. Retorno, os dois marcam no fim da anterior. */
  function bookingOf(plan: VisitPlan | null, day: Day, previousEnd: Instant | undefined, index: number) {
    if (plan?.news?.change === "booked") return { by: "patient", at: recently(now, 35) } as const;
    if (previousEnd) return { by: "professional", at: previousEnd } as const;
    const reference = day < today ? day : today;
    return { by: "patient", at: eveningOf(addDays(reference, -6 - (index % 4)), index) } as const;
  }

  function eventsOf(plan: VisitPlan | null, slot: Slot & Period): VisitEvent[] {
    if (plan?.news?.change === "rescheduled")
      return [{ type: "moved", to: slot, by: "patient", at: recently(now, 95) }];
    switch (plan?.outcome) {
      case "no_show":
        return [{ type: "status", status: "no_show", by: "professional", at: addMinutes(endsAt(slot), -20) }];
      case "cancelled_by_patient":
        // Na véspera, pouco antes de fechar o prazo de 24 horas.
        return [{ type: "status", status: "cancelled", by: "patient", at: addMinutes(instantOf(slot), -1500) }];
      case "cancelled_by_practice":
        return [
          {
            type: "status",
            status: "cancelled",
            by: "professional",
            at: instantOf({ day: planner.workday(-1), start: 1050 }),
          },
        ];
      default:
        return [];
    }
  }

  const plans = visitPlans(planner.next.kind);
  const slots = placeAll(plans, planner);
  const planned = plans.map((plan, index) => {
    const { first, final } = slots[index]!;
    return create(plan, plan.who, first, final, index);
  });
  return [...planned, create(null, NEXT_CANDIDATES[planner.next.kind], planner.next, planner.next, plans.length)];
}

/** Encaixe e hora antiga entram primeiro, porque não procuram lugar: ocupam o que o plano diz. */
function placeAll(plans: VisitPlan[], planner: Planner) {
  const fitIns = new Map(
    plans
      .filter(({ fitIn }) => fitIn)
      .map((plan) => [plan, planner.hold({ day: planner.workday(plan.workday), start: plan.at }, plan.kind)]),
  );
  return plans.map((plan) => {
    const { news } = plan;
    const first = news?.change === "rescheduled" ? planner.place({ ...plan, workday: news.from }) : null;
    const final = fitIns.get(plan) ?? planner.place(plan);
    return { first: first ?? final, final };
  });
}

const patientId = (person: PersonId) => fixtureId("patient", PERSON_IDS.indexOf(person) + 1);

function createPatient(person: PersonId, index: number, visits: FixtureVisit[]): NewPatient {
  const [name] = PEOPLE[person];
  const phone = phoneOf(person);
  const bookings = visits.filter((visit) => visit.person === person).map(({ booked }) => booked.at);
  return {
    id: fixtureId("patient", index + 1),
    name,
    phone,
    key: patientKey(name, phone),
    createdAt: bookings.sort()[0]!,
  };
}

const createMeasurements = (visits: PlannedVisit[]): Measurement[] =>
  visits
    .flatMap(({ plan, appointment }) =>
      Object.entries(plan?.measured?.values ?? {}).map(([measureId, value]) => ({
        patientId: appointment.patientId,
        measureId,
        value,
        day: appointment.day,
        method: plan?.measured?.method ?? null,
      })),
    )
    .map((item, index) => ({ id: fixtureId("measurement", index + 1), ...item }));
