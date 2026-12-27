import type { StaffAppointment } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { clock, shortSlot } from "@/content/format";
import { SendMessage } from "@/features/staff/shell";
import styles from "./panel.module.css";

interface ReachedProps {
  title: string;
  appointments: StaffAppointment[];
  /** Depois de gravado, cada um ganha o botão de avisar. Antes, a lista só conta. */
  onSent?: () => void;
}

/** Quem está marcado dentro do período. Bloquear não cancela ninguém: a lista fica até a pessoa resolver. */
export function Reached({ title, appointments, onSent }: ReachedProps) {
  if (appointments.length === 0) return null;
  const isOneDay = appointments.every(({ day }) => day === appointments[0]?.day);
  return (
    <div className={styles.reached}>
      <p>{title}</p>
      <ul>
        {appointments.map((visit) => {
          const when = <span className={styles.soft}>{isOneDay ? clock(visit.start) : shortSlot(visit)}</span>;
          return (
            <li key={visit.id} className={styles.item}>
              <div className={styles.who}>
                <span>{visit.patient.name}</span>
                {onSent && when}
              </div>
              {onSent ? (
                <SendMessage
                  appointmentId={visit.id}
                  kind="link"
                  label={agenda.block.tell}
                  spoken={agenda.block.tellWhom(visit.patient.name)}
                  onSent={onSent}
                />
              ) : (
                when
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
