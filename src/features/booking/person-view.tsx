import type { KeyboardEvent } from "react";
import { appointment } from "@/content/appointment";
import { booking as words } from "@/content/booking";
import { Button, PhoneField, TextField } from "@/features/ui";
import styles from "./booking.module.css";
import { type ScreenView, TalkButton } from "./time-view";
import type { Booking } from "./use-booking";

const { person: text } = words;

/** Passo 2: quem vem e para onde vão os avisos. A escolha é o título. */
export function personView(booking: Booking): ScreenView {
  const { choice, person, trouble, isBooking, options } = booking;
  const { day, start, kind, mode } = choice;
  // Sem hora ninguém chega aqui: `useSteps` devolve à agenda.
  if (day === null || start === null) return { title: null };
  const slot = { day, start };
  return {
    title: text.title(slot),
    hint: (
      <span className={styles.chosen}>
        {appointment.type(kind, mode)}
        <Button look="text" aria-label={text.changeTimeName} onClick={booking.back}>
          {text.changeTime}
        </Button>
      </span>
    ),
    hasField: true,
    onSubmit: () => void booking.book(),
    children: (
      <div className={styles.person} onKeyDown={(event) => toPhone(event, person.phone)}>
        <TextField
          label={text.name}
          example={text.nameExample}
          autoComplete="name"
          enterKeyHint="next"
          spellCheck={false}
          value={person.name}
          problem={trouble.person.name}
          onChange={(name) => booking.write({ name })}
        />
        <div className={styles.phone}>
          <PhoneField
            label={text.phone}
            example={text.phoneExample}
            enterKeyHint="done"
            value={person.phone}
            problem={trouble.person.phone}
            onChange={(phone) => booking.write({ phone })}
          />
        </div>
        <div className={styles.privacy}>
          <Button look="text" onClick={() => booking.go("privacy")}>
            {text.privacy}
          </Button>
        </div>
      </div>
    ),
    status: trouble.status,
    action: (
      <div className={trouble.status ? styles.told : undefined}>
        {trouble.mustTalk ? (
          <TalkButton phone={options.practicePhone} />
        ) : (
          <Button wide type="submit" waiting={isBooking ? text.submitting : null}>
            {text.submit(slot)}
          </Button>
        )}
      </div>
    ),
  };
}

/** "Próximo" no teclado do celular leva ao número. Enquanto falta escrever, ninguém tentou marcar. */
function toPhone(event: KeyboardEvent<HTMLElement>, phone: string) {
  const { target, currentTarget } = event;
  if (event.key !== "Enter" || phone || !(target instanceof HTMLInputElement) || target.type === "tel") return;
  event.preventDefault();
  currentTarget.querySelector<HTMLInputElement>('input[type="tel"]')?.focus();
}
