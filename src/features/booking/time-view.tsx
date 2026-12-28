import type { ComponentProps } from "react";
import type { Mode, VisitKind } from "@/application/contracts";
import { appointment } from "@/content/appointment";
import { booking as words, kindNames, modeNames } from "@/content/booking";
import { welcome } from "@/content/welcome";
import { whatsappUrl } from "@/domain/notices/whatsapp";
import { paths } from "@/features/shell";
import { Beside, Button, ButtonLink, ChooseOne, Days, Hours, Notice, type DayOption, type Screen } from "@/features/ui";
import { byPeriod, strip } from "@/features/ui/open-times";
import styles from "./booking.module.css";
import { startsOn, takenOn } from "./choice";
import type { Booking } from "./use-booking";

export type ScreenView = Omit<ComponentProps<typeof Screen>, "id">;

const { time } = words;
/** "Primeira", e não "Primeira consulta": ao lado de "Retorno" ninguém confunde, e as quatro cabem numa linha. */
export const shortKind = (kind: VisitKind) => kindNames[kind].split(" ", 1)[0] ?? kindNames[kind];
export const dayName = ({ day, isFree }: DayOption) => (isFree ? time.day(day) : time.dayWithoutTimes(day));

/** Passo 1: que consulta, que dia, que hora. */
export function timeView(booking: Booking): ScreenView {
  const { options, offer, choice, taken, trouble } = booking;
  const { day, start } = choice;
  const { responsible, practicePhone } = options;
  const view = { title: time.title(responsible.professionalName), hint: time.byline(crnAndCity(responsible)) };
  const hours = byPeriod(startsOn(offer, day));
  const isEmpty = offer === undefined || offer.days.length === 0;
  return {
    ...view,
    exit: (
      <ButtonLink look="text" to={paths.home}>
        {welcome.home}
      </ButtonLink>
    ),
    onSubmit: () => start !== null && booking.go("person"),
    children: (
      <div className={styles.time}>
        <div className={styles.kinds}>
          <Beside>
            {options.kinds.length > 1 && (
              <ChooseOne<VisitKind>
                layout="row"
                legend={time.groups.kind}
                options={options.kinds.map(({ kind }) => ({ id: kind, label: shortKind(kind) }))}
                value={choice.kind}
                onChange={(kind) => booking.change({ kind })}
              />
            )}
            {offer && offer.modes.length > 1 && (
              <ChooseOne<Mode>
                layout="row"
                legend={time.groups.mode}
                options={offer.modes.map((mode) => ({ id: mode, label: modeNames[mode] }))}
                value={choice.mode}
                onChange={(mode) => booking.change({ mode })}
              />
            )}
          </Beside>
        </div>
        {isEmpty ? (
          <Notice>{time.empty}</Notice>
        ) : (
          <>
            <Days
              legend={time.groups.days}
              days={strip(offer.days)}
              value={day}
              onChange={(chosen) => booking.change({ day: chosen })}
              nameOf={dayName}
              earlier={time.earlierDays}
              later={time.laterDays}
            />
            <div className={hours.length > 1 ? `${styles.hours} ${styles.many}` : styles.hours}>
              <Hours
                legend={time.groups.times}
                groups={hours}
                value={start}
                taken={takenOn(day, taken)}
                problem={trouble.hours}
                onChange={(chosen) => booking.change({ start: chosen })}
              />
            </div>
            {practicePhone && (
              <ButtonLink look="text" href={whatsappUrl(practicePhone, time.todayMessage)} target="_blank">
                {time.today}
              </ButtonLink>
            )}
          </>
        )}
      </div>
    ),
    action: isEmpty ? (
      <TalkButton phone={practicePhone} />
    ) : (
      <div className={start === null ? styles.early : styles.ready}>
        <Button wide type="submit" disabled={start === null}>
          {day === null || start === null ? time.pickTime : time.next}
        </Button>
      </div>
    ),
  };
}

const crnAndCity = ({ professionalCrn, city }: Booking["options"]["responsible"]) => ({ crn: professionalCrn, city });

/** Quando por aqui não dá, a ação da tela passa a ser a conversa com o consultório. */
export const TalkButton = ({ phone }: { phone: string | null }) =>
  phone && (
    <ButtonLink wide href={whatsappUrl(phone)} target="_blank">
      {appointment.talk}
    </ButtonLink>
  );
