import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { addDays, formatShortDay, fromInstant, mondayOf, WEEKDAYS, weekdayOf } from "@/domain/scheduling/time";
import { requireProfessional } from "@/server/session";
import styles from "../agenda.module.css";
import { DateNav } from "../date-nav";
import { DayColumn, Ruler, visibleRange } from "../day-column";
import { dayFromQuery, loadAgendaData } from "../load";

export const metadata: Metadata = { title: "Semana" };

const SCALE = 1.1;

export default async function WeekPage({ searchParams }: PageProps<"/agenda/semana">) {
  await requireProfessional();
  const now = new Date();
  const monday = mondayOf(dayFromQuery((await searchParams).dia, now));
  const sunday = addDays(monday, 6);
  const data = await loadAgendaData(monday, sunday);
  // Sábado e domingo só aparecem quando há atendimento ou consulta marcada.
  const days = Array.from({ length: 7 }, (_, index) => addDays(monday, index)).filter(
    (day, index) => index < 5 || data.rules.hours[weekdayOf(day)] || data.appointments.some((item) => item.day === day),
  );
  const range = visibleRange(data, days);
  const today = fromInstant(now).day;

  return (
    <>
      <DateNav title={`${formatShortDay(monday)} a ${formatShortDay(sunday)}`} path="/agenda/semana" day={monday} step={7} />
      <div className={styles.week} style={{ "--days": days.length } as CSSProperties}>
        <Ruler range={range} scale={SCALE} />
        {days.map((day, index) => (
          <div key={day} className={styles.weekday} style={{ "--column": index + 2 } as CSSProperties}>
            <Link href={`/agenda?dia=${day}`} className={day === today ? styles.today : undefined}>
              {WEEKDAYS[weekdayOf(day)]} {formatShortDay(day)}
            </Link>
            <DayColumn data={data} day={day} range={range} scale={SCALE} now={now} />
          </div>
        ))}
      </div>
    </>
  );
}
