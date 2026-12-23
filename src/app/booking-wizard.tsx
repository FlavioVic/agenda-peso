"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Choice } from "@/components/choice";
import { PhotoPage } from "@/components/photo-page";
import { type ChosenSlot, SlotPicker } from "@/components/slot-picker";
import { Unmask } from "@/components/unmask";
import { useSubmit } from "@/components/use-submit";
import { type ContactErrors, contactErrors, patientContact } from "@/domain/patient";
import { formatDuration, formatLongDay, formatTime } from "@/domain/scheduling/time";
import type { OfferedService } from "@/server/offers";
import { book } from "./actions";
import styles from "./booking.module.css";

type Mode = "presencial" | "online";
type Step = 1 | 2 | 3;

const TITLES: Record<Step, string> = {
  1: "Marque sua consulta",
  2: "Escolha o dia e a hora",
  3: "Seus dados",
};

const MESSAGES = {
  slot_taken: "Esse horário acabou de ser ocupado. Escolha outro, por favor.",
  rate_limited: "Muitas tentativas em pouco tempo. Tente de novo mais tarde.",
  other: "Não deu para marcar. Confira os dados e tente de novo.",
};

interface Props {
  services: OfferedService[];
  changeNoticeMinutes: number;
}

export function BookingWizard({ services, changeNoticeMinutes }: Props) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [slot, setSlot] = useState<ChosenSlot | null>(null);
  const [contact, setContact] = useState({ name: "", phone: "" });
  const [errors, setErrors] = useState<ContactErrors>({});
  const [message, setMessage] = useState("");
  const { pending, failure, submit } = useSubmit();
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) firstRender.current = false;
    else {
      window.scrollTo(0, 0);
      heading.current?.focus({ preventScroll: true });
    }
  }, [step]);

  const service = services.find((item) => item.id === serviceId);
  const start = slot?.start ?? null;

  function goTo(next: Step, text = "") {
    setMessage(text);
    setStep(next);
  }

  function chooseService(item: OfferedService) {
    setServiceId(item.id);
    if (!item.allowsOnline) setMode("presencial");
    const firstDay = Object.keys(item.available).sort()[0];
    setSlot(firstDay ? { day: firstDay, start: null } : null);
  }

  function confirm(event: FormEvent) {
    event.preventDefault();
    if (!service || !mode || !slot || start === null) return;
    const parsed = patientContact.safeParse(contact);
    const found = parsed.success ? {} : contactErrors(parsed.error);
    setErrors(found);
    const firstInvalid = Object.keys(found)[0];
    if (firstInvalid) return document.getElementById(firstInvalid)?.focus();
    submit(async () => {
      const result = await book({ serviceId: service.id, mode, day: slot.day, start }, contact);
      if (result.reason === "slot_taken") {
        setSlot({ day: slot.day, start: null });
        goTo(2, MESSAGES.slot_taken);
        router.refresh();
      } else if (result.errors) setErrors(result.errors);
      else setMessage(result.reason === "rate_limited" ? MESSAGES.rate_limited : MESSAGES.other);
    });
  }

  const textField = (id: "name" | "phone") => ({
    id,
    value: contact[id],
    "aria-invalid": !!errors[id],
    "aria-describedby": errors[id] ? `${id}-error` : undefined,
    onChange: (event: { target: { value: string } }) => setContact({ ...contact, [id]: event.target.value }),
  });
  const errorFor = (id: keyof ContactErrors) =>
    errors[id] && (
      <span className="error" id={`${id}-error`}>
        {errors[id]}
      </span>
    );

  const choice = service &&
    step > 1 && [
      service.name,
      mode,
      slot && start !== null && step > 2 && `${formatLongDay(slot.day).toLowerCase()}, ${formatTime(start)}`,
    ];

  return (
    <PhotoPage photo="prato">
      <div className={styles.progress} role="img" aria-label={`Etapa ${step} de 3`}>
        {[1, 2, 3].map((item) => (
          <i key={item} className={item <= step ? styles.done : undefined} />
        ))}
      </div>
      <div key={step} className="stack">
        <h1 ref={heading} tabIndex={-1}>
          <Unmask>{TITLES[step]}</Unmask>
        </h1>
        <p className="lead">{choice ? choice.filter(Boolean).join(", ") : "Nutrição, presencial ou online."}</p>
        {(failure || message) && (
          <p className="error" role="alert">
            {failure || message}
          </p>
        )}

        {step === 1 && (
          <>
            <div role="radiogroup" aria-label="Tipo de consulta">
              {services.map((item, order) => (
                <Choice
                  key={item.id}
                  type="radio"
                  name="service"
                  order={order}
                  checked={item.id === serviceId}
                  onChange={() => chooseService(item)}
                >
                  <span className={styles.description}>
                    {item.name}
                    <small>
                      {item.description} {formatDuration(item.durationMinutes)}
                    </small>
                  </span>
                </Choice>
              ))}
            </div>
            {service && (
              <div className={`stack tight ${styles.modes}`}>
                <h3>Como prefere o atendimento?</h3>
                <div className="row">
                  {(["presencial", "online"] as const).map(
                    (item) =>
                      (item === "presencial" || service.allowsOnline) && (
                        <button key={item} type="button" aria-pressed={mode === item} onClick={() => setMode(item)}>
                          {item === "presencial" ? "Presencial" : "Online"}
                        </button>
                      ),
                  )}
                </div>
              </div>
            )}
            <div>
              <button type="button" className="primary" disabled={!service || !mode} onClick={() => goTo(2)}>
                Escolher dia e horário
              </button>
            </div>
            <p className="muted">
              É nutricionista?{" "}
              <Link href="/agenda" prefetch={false}>
                Entre na agenda
              </Link>
            </p>
          </>
        )}

        {step === 2 && service && (
          <>
            <SlotPicker available={service.available} value={slot} onChange={setSlot} />
            <div className="row">
              <button type="button" className="quiet" onClick={() => goTo(1)}>
                Voltar
              </button>
              <button type="button" className="primary" disabled={start === null} onClick={() => goTo(3)}>
                Continuar
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <form className="stack" noValidate onSubmit={confirm}>
            <label>
              Nome completo
              <input autoComplete="name" {...textField("name")} />
              {errorFor("name")}
            </label>
            <label>
              WhatsApp com DDD
              <input type="tel" autoComplete="tel" placeholder="(11) 95555-0100" {...textField("phone")} />
              {errorFor("phone")}
            </label>
            <p className="muted">
              Seu contato só é usado para esta consulta. Você pode remarcar ou cancelar{" "}
              {changeNoticeMinutes > 0 ? `até ${formatDuration(changeNoticeMinutes)} antes.` : "até a hora marcada."}
            </p>
            <div className="row">
              <button type="button" className="quiet" disabled={pending} onClick={() => goTo(2)}>
                Voltar
              </button>
              <button className="primary" disabled={pending}>
                {pending ? "Confirmando…" : "Confirmar consulta"}
              </button>
            </div>
          </form>
        )}
      </div>
    </PhotoPage>
  );
}
