import type { PatientAppointment } from "@/application/contracts";
import { appointment as words } from "@/content/appointment";
import { system } from "@/content/system";
import { paths } from "@/features/shell";
import { ButtonLink } from "@/features/ui";
import styles from "./appointment.module.css";
import type { Moment } from "./moment";
import { said, type ScreenView } from "./screen-view";
import { Talk } from "./talk";

type Over = Exclude<Moment["name"], "coming">;

const { past, cancelled, cancelledByPractice } = words;
/** Quem veio e quem não veio leem a mesma coisa: a página nem sabe a diferença. */
const ENDS = {
  past: { title: past.title, action: past.bookAnother, to: paths.booking },
  cancelled: { title: cancelled.title, action: cancelled.bookAnother, to: paths.booking },
  cancelled_by_practice: {
    title: cancelledByPractice.title,
    action: cancelledByPractice.pickAnother,
    to: paths.reschedule,
  },
} as const;

/** Não há mais o que esperar desta consulta. O que resta é marcar outra. */
export function overView(appointment: PatientAppointment, name: Over, status: string | null): ScreenView {
  const { title, action, to } = ENDS[name];
  return {
    title,
    hint: cancelledByPractice.was(appointment),
    children: (
      <div className={styles.row}>
        <Talk phone={appointment.practicePhone} message={words.talkMessage(appointment)} />
      </div>
    ),
    ...said(status),
    action: (
      <ButtonLink wide to={to}>
        {action}
      </ButtonLink>
    ),
  };
}

/** Sem link, com link errado ou vencido: a mesma tela, para ela não contar qual dos três foi. */
export const noLinkView = (practicePhone: string | null): ScreenView => ({
  title: words.noLink.title,
  hint: words.noLink.hint,
  children: (
    <div className={styles.row}>
      <ButtonLink look="quiet" to={paths.booking}>
        {system.notFound.home}
      </ButtonLink>
    </div>
  ),
  action: practicePhone && (
    <div className={styles.arriving}>
      <Talk look="main" phone={practicePhone} />
    </div>
  ),
});
