import type { ReactNode } from "react";
import type { PatientAppointment } from "@/application/contracts";
import { appointment as words } from "@/content/appointment";
import { intake } from "@/content/intake";
import { CalendarIcon } from "@/design";
import { progressAt } from "@/domain/intake/screens";
import { paths } from "@/features/shell";
import { Button, ButtonLink } from "@/features/ui";
import styles from "./appointment.module.css";
import { type Coming, type MainAction, mainActionOf } from "./moment";
import { Talk } from "./talk";
import type { Visit } from "./use-appointment";

const { answers: text } = words;
type Answers = Extract<MainAction, "start" | "resume" | "review">;

export const mapUrl = (place: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;

/** A chapa da tela, com a linha que a explica quando há o que explicar. */
export function Main({
  visit,
  appointment,
  moment,
}: {
  visit: Visit;
  appointment: PatientAppointment;
  moment: Coming;
}) {
  const action = mainActionOf(appointment, moment);
  switch (action) {
    case "join":
      return (
        <ButtonLink wide href={appointment.meetingUrl ?? ""} target="_blank">
          {words.call.join}
        </ButtonLink>
      );
    case "map":
      return (
        <ButtonLink wide href={mapUrl(appointment.place ?? "")} target="_blank">
          {words.openMap}
        </ButtonLink>
      );
    case "talk":
      return <Talk look="main" phone={appointment.practicePhone} message={words.talkMessage(appointment)} />;
    case "calendar":
      return <Calendar visit={visit} look="main" />;
    default:
      return (
        <>
          <Above visit={visit} appointment={appointment} action={action} />
          <ButtonLink wide to={paths.intake}>
            {text[action]}
          </ButtonLink>
        </>
      );
  }
}

/** Uma linha só: quantas são, mandar o que já existe ou quem já recebeu. */
function Above({ visit, appointment, action }: { visit: Visit; appointment: PatientAppointment; action: Answers }) {
  const { mode, day, professionalName } = appointment;
  // O dia só muda perguntas sobre a idade, que não contam como tela.
  const questions = progressAt("goals", { mode, today: day }).total;
  if (action === "resume")
    return (
      visit.canSend && (
        <div className={styles.above}>
          <SendPart visit={visit} />
        </div>
      )
    );
  // Uma notícia de cada vez: o aviso mora na mesma altura.
  if (visit.status) return null;
  return <p className={styles.above}>{action === "start" ? text.startHint(questions) : text.sent(professionalName)}</p>;
}

/** Quando responder não é o principal, continua ao alcance: no retorno, e na espera da chamada. */
export function OtherAnswers({ visit, appointment, moment }: Parameters<typeof Main>[0]): ReactNode {
  if (moment.intake === "closed" || ["start", "resume", "review"].includes(mainActionOf(appointment, moment)))
    return null;
  const isReturn = appointment.kind === "return";
  const label = { not_started: isReturn ? text.anythingNew : text.start, draft: text.resume, sent: text.review };
  return (
    <div className={styles.row}>
      <ButtonLink look="quiet" to={paths.intake}>
        {label[moment.intake]}
      </ButtonLink>
      {visit.canSend && <SendPart visit={visit} />}
    </div>
  );
}

const SendPart = ({ visit }: { visit: Visit }) => (
  <div className={styles.above}>
    <Button
      look="quiet"
      waiting={visit.waiting === "send" ? intake.sending : null}
      onClick={() => void visit.sendPart()}
    >
      {text.sendPart}
    </Button>
  </div>
);

export const Calendar = ({ visit, look }: { visit: Visit; look: "main" | "text" }) => (
  <ButtonLink look={look} wide={look === "main"} icon={look === "main" && <CalendarIcon />} href={visit.calendar}>
    {words.link.addToCalendar}
  </ButtonLink>
);
