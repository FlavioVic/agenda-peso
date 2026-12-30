import { type CSSProperties, Fragment } from "react";
import type { DayAgenda, Slot, StaffAppointment } from "@/application/contracts";
import { appointment as appointmentWords } from "@/content/appointment";
import { clock } from "@/content/format";
import { intakeStatusNames, saidComing as comingWords, statusNames, today as words } from "@/content/today";
import { Link, paths } from "@/features/shell";
import { classes } from "@/features/ui/classes";
import { type DayLine, planDay } from "./day-lines";
import styles from "./day-list.module.css";
import nowLine from "./now-line.module.css";

interface DayListProps {
  agenda: DayAgenda;
  now: Slot;
  /** A consulta que está no alto da tela. */
  next: string | null;
}

/** O dia inteiro, uma linha por hora ocupada ou livre, e o fio de latão andando com o relógio. */
export function DayList({ agenda, now, next }: DayListProps) {
  const plan = planDay(agenda, agenda.day === now.day ? now.start : null);
  const hasVisits = agenda.items.length > 0;
  return (
    <section className={styles.day} aria-labelledby="the-day">
      <h2 id="the-day" className={styles.date}>
        {words.date(agenda.day)}
      </h2>
      {!hasVisits && <p className={styles.empty}>{words.day.empty}</p>}
      <ol className={styles.lines}>
        {plan.lines.map((line, index) => (
          <Fragment key={`${line.type}-${line.start}`}>
            {plan.now?.index === index && plan.now.progress === null && <Between time={clock(now.start)} />}
            <Line
              line={line}
              isNext={line.type === "visit" && line.appointment.id === next}
              progress={plan.now?.index === index ? plan.now.progress : null}
              time={clock(now.start)}
            />
          </Fragment>
        ))}
        {plan.lines.length > 0 && plan.now?.index === plan.lines.length && <Between time={clock(now.start)} />}
      </ol>
    </section>
  );
}

const MOST_BLANK = 3;

/** Quantas horas em branco a folha mostra no fim da linha. Depois de três já se entendeu. */
const blankHours = ({ start, end }: DayLine) => Math.min(MOST_BLANK, (end - start) / 60);

interface LineProps {
  line: DayLine;
  isNext: boolean;
  /** De 0 a 1, quanto da linha de agora já passou. Nulo nas outras. */
  progress: number | null;
  time: string;
}

function Line({ line, isNext, progress, time }: LineProps) {
  const isNow = progress !== null;
  const style = { ...(isNow && { "--done": progress }), "--blank": blankHours(line) } as CSSProperties;
  return (
    <li
      className={classes(
        styles.line,
        styles[line.type],
        line.isPast && styles.past,
        isNext && styles.next,
        isNow && nowLine.running,
      )}
      style={style}
      aria-current={isNow ? "time" : undefined}
    >
      {/* "Livre das 13h às 15h" já diz a hora. */}
      <span className={styles.hour}>{line.type !== "free" && clock(line.start)}</span>
      {line.type === "visit" ? (
        <Visit appointment={line.appointment} now={isNow ? time : null} />
      ) : (
        <span className={styles.quiet}>
          {line.type === "free" ? words.day.free(line) : words.day.blocked(line.reason)}
        </span>
      )}
      {isNow && line.type !== "visit" && (
        <span className={styles.time}>
          {words.day.now}, {time}
        </span>
      )}
    </li>
  );
}

/** Antes de abrir, no almoço e depois da última, a hora de agora tem a linha dela. */
function Between({ time }: { time: string }) {
  return (
    <li className={classes(styles.line, styles.free, nowLine.running)} aria-current="time">
      <span className={styles.time}>
        {words.day.now}, {time}
      </span>
    </li>
  );
}

/** `now` só na que está acontecendo: quem está sendo atendido já não tem situação para conferir. */
function Visit({ appointment, now }: { appointment: StaffAppointment; now: string | null }) {
  const { id, patient, kind, mode } = appointment;
  const situation = situationOf(appointment);
  return (
    <Link to={paths.visit(id)} className={styles.visit}>
      <span className={styles.name}>{patient.name}</span>
      <span className={styles.type}>{appointmentWords.type(kind, mode)}</span>
      {now ? (
        <span className={classes(styles.situation, styles.time)}>
          {words.day.now}, {now}
        </span>
      ) : (
        situation && <span className={styles.situation}>{situation}</span>
      )}
    </Link>
  );
}

/** No retorno as respostas são opcionais: "Sem anamnese" em toda linha ensinaria a não ler nenhuma. */
function situationOf({ status, kind, intake, saidComing }: StaffAppointment) {
  if (status !== "confirmed") return statusNames[status];
  const answers = kind === "return" && intake === "not_started" ? null : intakeStatusNames[intake];
  return [saidComing && comingWords, answers].filter(Boolean).join(". ") || null;
}
