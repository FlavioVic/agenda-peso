import Link from "next/link";
import { Photo } from "@/components/photo-page";
import { freeSlots, SLOT_STEP } from "@/domain/scheduling/availability";
import { formatLongDay, formatTime, minutesUntil, weekdayOf } from "@/domain/scheduling/time";
import { requireProfessional } from "@/server/session";
import styles from "./agenda.module.css";
import { DateNav } from "./date-nav";
import { DayColumn, Ruler, visibleRange } from "./day-column";
import { dayFromQuery, loadAgendaData } from "./load";

const SCALE = 1.5;

export default async function DayPage({ searchParams }: PageProps<"/agenda">) {
  await requireProfessional();
  const now = new Date();
  const day = dayFromQuery((await searchParams).dia, now);
  const data = await loadAgendaData(day, day);
  const { appointments, cancelled, rules, blocks } = data;
  const range = visibleRange(data, [day]);
  const next = appointments.find((item) => minutesUntil(day, item.start, now) > 0);
  const openings = freeSlots({ rules, blocks, booked: appointments }, day, SLOT_STEP, { now }).length;

  return (
    <>
      <DateNav title={formatLongDay(day)} path="/agenda" day={day} step={1} />
      <div className={styles.day}>
        <div className={styles.grid}>
          <Ruler range={range} scale={SCALE} />
          <DayColumn data={data} day={day} range={range} scale={SCALE} now={now} detailed />
        </div>
        <aside className="stack">
          <dl className={styles.figures}>
            <div>
              <dt>Consultas</dt>
              <dd>{appointments.length}</dd>
            </div>
            <div>
              <dt>Sem anamnese</dt>
              <dd>{appointments.filter((item) => !item.hasIntake).length}</dd>
            </div>
            <div>
              <dt>Vagas de 30 min</dt>
              <dd>{openings}</dd>
            </div>
          </dl>
          {next && (
            <p>
              A próxima é <b>{next.patientName}</b>, às {formatTime(next.start)}.
            </p>
          )}
          {cancelled > 0 && <p className="muted">{cancelled === 1 ? "1 cancelada" : `${cancelled} canceladas`} neste dia.</p>}
          {!rules.hours[weekdayOf(day)] && <p className="muted">Você não atende neste dia da semana.</p>}
          <div className="row">
            <Link className="button primary" href={`/agenda/marcar?dia=${day}`}>
              Marcar consulta
            </Link>
            <Link className="button" href={`/agenda/bloqueios?dia=${day}`}>
              Bloquear horário
            </Link>
          </div>
          <p className="muted">Toque em um espaço livre da agenda para marcar direto.</p>
          <Photo photo="prato" className={styles.photo} />
        </aside>
      </div>
    </>
  );
}
