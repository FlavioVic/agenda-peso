import type { Day, MeasureSeries, PatientView, PatientVisit } from "@/application/contracts";

export interface DayMeasure {
  measureId: string;
  label: string;
  value: number;
  unit: string;
  decimals: number;
}

export interface PastDay {
  key: string;
  day: Day;
  /** Nulo quando mediram fora de uma consulta. */
  visit: PatientVisit | null;
  measures: DayMeasure[];
}

export interface PastYear {
  year: string;
  days: PastDay[];
}

/** A história em anos, do mais novo para o mais velho: cada consulta com o que se mediu naquele dia. */
export function pastYears({ visits, measures }: Pick<PatientView, "visits" | "measures">): PastYear[] {
  const measured = measuresByDay(measures);
  const days: PastDay[] = [];
  // Com duas consultas no mesmo dia, a medida é de uma que aconteceu, e não da que foi cancelada.
  const owners = new Map<Day, PatientVisit>();
  for (const visit of visits) {
    const { day, status } = visit.appointment;
    const wasThere = status === "completed" || status === "confirmed";
    if (wasThere && !owners.has(day)) owners.set(day, visit);
  }
  for (const visit of visits) {
    const { id, day } = visit.appointment;
    const isOwner = owners.get(day) === visit;
    days.push({ key: id, day, visit, measures: isOwner ? (measured.get(day) ?? []) : [] });
  }
  for (const [day, values] of measured) {
    if (!owners.has(day)) days.push({ key: day, day, visit: null, measures: values });
  }

  const years: PastYear[] = [];
  for (const item of days.toSorted((a, b) => (a.day === b.day ? 0 : a.day < b.day ? 1 : -1))) {
    const year = item.day.slice(0, 4);
    const last = years.at(-1);
    if (last?.year === year) last.days.push(item);
    else years.push({ year, days: [item] });
  }
  return years;
}

function measuresByDay(series: readonly MeasureSeries[]) {
  const byDay = new Map<Day, DayMeasure[]>();
  for (const { id, label, unit, decimals, points } of series) {
    for (const { day, value } of points) {
      const same = byDay.get(day) ?? [];
      byDay.set(day, [...same, { measureId: id, label, value, unit, decimals }]);
    }
  }
  return byDay;
}
