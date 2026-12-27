import type { PatientAppointment } from "@/application/contracts";
import { appointment as words } from "@/content/appointment";
import { consent } from "@/content/consent";
import { paths } from "@/features/shell";
import { ButtonLink, Confirm, Disclosure } from "@/features/ui";
import { classes } from "@/features/ui/classes";
import styles from "./appointment.module.css";
import { Keep } from "./keep";
import { Calendar, Main, mapUrl, OtherAnswers } from "./main-action";
import { CALL_OPENS_BEFORE, type Coming, mainActionOf } from "./moment";
import { said, type ScreenView } from "./screen-view";
import { Talk } from "./talk";
import type { Visit } from "./use-appointment";

/** A consulta que vem: quando, onde, e o que dá para resolver daqui mesmo. */
export function visitView(visit: Visit, appointment: PatientAppointment, moment: Coming): ScreenView {
  const parts = { visit, appointment, moment };
  // Com a chamada aberta ou a consulta em andamento, só interessa chegar.
  const isArriving = moment.hasStarted || moment.isCallOpen;
  return {
    title: <When {...appointment} />,
    hint: `${words.startsIn(moment)}. ${words.withWhom(appointment.professionalName)}.`,
    children: (
      <div className={visit.hasLanded ? `${styles.visit} ${styles.landing}` : styles.visit}>
        <Facts {...parts} />
        {/* Em tela baixa a barra vai para o fim do texto e ninguém a acha: a ação sobe para cá. */}
        <div className={styles.lowAction}>
          <Main {...parts} />
        </div>
        <OtherAnswers {...parts} />
        <Changes {...parts} isArriving={isArriving} />
        {!isArriving && (
          <Disclosure
            // Trocou o link: o novo está aqui dentro, e quem trocou precisa dele agora.
            key={String(visit.link.isNew)}
            startsOpen={visit.link.isNew}
            look="text"
            open={words.link.more}
            close={consent.readLess}
          >
            <Keep visit={visit} />
            <Private
              key={visit.answered}
              visit={visit}
              canHide={!visit.isHidden && ["draft", "sent"].includes(moment.intake)}
            />
          </Disclosure>
        )}
      </div>
    ),
    ...said(visit.status),
    action: (
      <div className={classes(styles.barAction, visit.hasLanded && styles.arriving)}>
        <Main {...parts} />
      </div>
    ),
  };
}

/** "31 de dezembro" partido em duas linhas para de ser lido de uma vez. */
const held = (words: string) => words.replaceAll(" de ", "\u00a0de\u00a0");

/** A hora marcada pesa mais que uma hora escolhida: é a mesma do fim de "Marcar". */
export const When = (slot: Pick<PatientAppointment, "day" | "start">) => (
  <strong className={styles.when}>{held(words.when(slot))}</strong>
);

type Part = { appointment: PatientAppointment; moment: Coming };

export function Facts({ appointment, moment }: Part) {
  const { patientFirstName, kind, mode, place, meetingUrl } = appointment;
  return (
    <div className={styles.facts}>
      <p>{words.whose(patientFirstName, kind, mode)}</p>
      {place && (
        <ButtonLink look="text" href={mapUrl(place)} target="_blank" title={words.openMap}>
          {place}
        </ButtonLink>
      )}
      {mode === "online" && !(moment.isCallOpen && meetingUrl) && (
        <p>{moment.isCallOpen ? words.call.missing : words.call.soon(CALL_OPENS_BEFORE)}</p>
      )}
    </div>
  );
}

/** Mudar, cancelar, falar com alguém e pôr no calendário. Depois do prazo, uma linha diz por que só sobrou a conversa. */
function Changes({ visit, appointment, moment, isArriving }: Part & { visit: Visit; isArriving: boolean }) {
  const { reschedule, cancel } = words;
  const { canChange, limit } = moment;
  const isTooLate = !canChange && !isArriving;
  return (
    <div>
      {/* Se a recusa acabou de chegar, o aviso acima do botão já está dizendo isto. */}
      {isTooLate && visit.status !== cancel.errors.too_late && <p>{words.tooLate}</p>}
      <div className={styles.row}>
        {canChange && (
          <>
            <ButtonLink look="quiet" to={paths.reschedule}>
              {reschedule.open}
            </ButtonLink>
            <Confirm
              open={cancel.open}
              question={cancel.question(appointment.patientFirstName, appointment)}
              confirm={cancel.confirm}
              keep={cancel.keep}
              waiting={visit.waiting === "cancel" ? cancel.submitting : null}
              onConfirm={() => void visit.cancel()}
            />
          </>
        )}
        {mainActionOf(appointment, moment) !== "talk" && (
          <Talk
            phone={appointment.practicePhone}
            message={isTooLate ? words.changeMessage(appointment) : words.talkMessage(appointment)}
          />
        )}
        {!isArriving && mainActionOf(appointment, moment) !== "calendar" && <Calendar visit={visit} look="text" />}
      </div>
      {limit && <p className={styles.limit}>{held(words.changeUntil(limit))}</p>}
    </div>
  );
}

/** Para celular emprestado e link que foi parar na mão errada. É raro: mora no fim, com o link. */
function Private({ visit, canHide }: { visit: Visit; canHide: boolean }) {
  const { hide, wrongPerson } = words;
  const waitingFor = (what: Visit["waiting"], label: string) => (visit.waiting === what ? label : null);
  return (
    <div className={styles.private}>
      {canHide && (
        <Confirm look="text" {...hide} waiting={waitingFor("hide", hide.confirm)} onConfirm={() => void visit.hide()} />
      )}
      <Confirm
        look="text"
        {...wrongPerson}
        waiting={waitingFor("replace", wrongPerson.confirm)}
        onConfirm={() => void visit.replaceLink()}
      />
    </div>
  );
}
