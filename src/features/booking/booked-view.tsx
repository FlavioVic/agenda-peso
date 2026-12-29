import type { PatientAppointment } from "@/application/contracts";
import { appointment as appointmentWords } from "@/content/appointment";
import { booking as words, modeNames } from "@/content/booking";
import { system } from "@/content/system";
import { CalendarIcon, WhatsAppIcon } from "@/design";
import { progressAt } from "@/domain/intake/screens";
import { whatsappUrl } from "@/domain/notices/whatsapp";
import { paths } from "@/features/shell";
import { Button, ButtonLink, HomeLink } from "@/features/ui";
import styles from "./booking.module.css";
import type { ScreenView } from "./time-view";
import type { Booking } from "./use-booking";

const { booked: text } = words;

/** Marcada. O título continua no lugar e ganha peso: é a mesma hora, agora de verdade. */
export function bookedView({ person, take }: Booking, appointment: PatientAppointment): ScreenView {
  const { links, copy } = take;
  const isReturn = appointment.kind === "return";
  const calendar = (look: "main" | "quiet") =>
    links && (
      <ButtonLink look={look} wide={look === "main"} icon={<CalendarIcon />} href={links.calendar}>
        {text.addToCalendar}
      </ButtonLink>
    );
  const note = links && { ...appointment, link: links.own };
  return {
    title: (
      <>
        <strong className={styles.when}>{text.when(appointment).replaceAll(" de ", "\u00a0de\u00a0")}</strong>{" "}
        <span className={styles.result}>{text.title}</span>
      </>
    ),
    // A mesma coluna em todos os passos: sem isto a tela seria outra, e o texto trocaria sem a luz passar.
    onSubmit: () => {},
    exit: <HomeLink />,
    hint: <Place {...appointment} />,
    children: (
      <div className={styles.booked}>
        <p>{text.keepLink}</p>
        {note ? (
          <div className={styles.takes}>
            <ButtonLink
              look="quiet"
              icon={<WhatsAppIcon />}
              href={whatsappUrl(person.phone, text.noteToSelf(note))}
              target="_blank"
            >
              {text.saveToWhatsapp}
            </ButtonLink>
            <Button look="quiet" onClick={() => void take.copyLink()}>
              {text.copyLink}
            </Button>
            {isReturn ? (
              <ButtonLink look="quiet" to={paths.intake}>
                {text.anythingNew}
              </ButtonLink>
            ) : (
              calendar("quiet")
            )}
          </div>
        ) : (
          <Button look="quiet" onClick={() => void take.fetchLinks()}>
            {system.retry}
          </Button>
        )}
        {copy === "by_hand" && <p className={styles.link}>{links?.own}</p>}
      </div>
    ),
    status: copy === "copied" ? text.linkCopied : null,
    action: isReturn ? (
      calendar("main")
    ) : (
      <>
        <p className={styles.optional}>{text.answerHint(questionsFor(appointment))}</p>
        <ButtonLink wide to={paths.intake}>
          {text.answer}
        </ButtonLink>
      </>
    ),
  };
}

/** O dia só muda perguntas sobre a idade, que não contam como tela. */
const questionsFor = ({ mode, day }: PatientAppointment) => progressAt("goals", { mode, today: day }).total;

/** O endereço abre o mapa do aparelho. No on-line a chamada mora em Minha consulta. */
const Place = ({ place, mode }: PatientAppointment) =>
  place ? (
    <ButtonLink
      look="text"
      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`}
      target="_blank"
      title={appointmentWords.openMap}
    >
      {place}
    </ButtonLink>
  ) : (
    modeNames[mode]
  );
