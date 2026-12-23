"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Choice } from "@/components/choice";
import { PatientShell } from "@/components/patient-shell";
import { type ChosenSlot, SlotPicker } from "@/components/slot-picker";
import { Ticket } from "@/components/ticket";
import { Unmask } from "@/components/unmask";
import { useSubmit } from "@/components/use-submit";
import { type ContactErrors, contactErrors, formatPhone, normalizePhone, patientContact } from "@/domain/patient";
import { formatDuration, formatLongDay, formatTime } from "@/domain/scheduling/time";
import type { OfferedService } from "@/server/offers";
import { book } from "./actions";
import styles from "./booking.module.css";

type Mode = "presencial" | "online";
type Step = 1 | 2 | 3 | 4;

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
  const [contact, setContact] = useState({ name: "", phone: "", email: "", consent: false });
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

  function review(event: FormEvent) {
    event.preventDefault();
    const parsed = patientContact.safeParse(contact);
    const found = parsed.success ? {} : contactErrors(parsed.error);
    setErrors(found);
    const firstInvalid = Object.keys(found)[0];
    if (firstInvalid) document.getElementById(firstInvalid)?.focus();
    else goTo(4);
  }

  function confirm() {
    if (!service || !mode || !slot || start === null) return;
    submit(async () => {
      const result = await book({ serviceId: service.id, mode, day: slot.day, start }, contact);
      if (result.reason === "slot_taken") {
        setSlot({ day: slot.day, start: null });
        goTo(2, MESSAGES.slot_taken);
        router.refresh();
      } else if (result.errors) {
        setErrors(result.errors);
        goTo(3);
      } else setMessage(result.reason === "rate_limited" ? MESSAGES.rate_limited : MESSAGES.other);
    });
  }

  const textField = (id: "name" | "phone" | "email") => ({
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

  const summary = service && (
    <dl className={styles.summary}>
      <div>
        <dt>Consulta</dt>
        <dd>
          {service.name}
          {mode && `, ${mode}`}
        </dd>
      </div>
      {slot && start !== null && step > 1 && (
        <div>
          <dt>Quando</dt>
          <dd>
            {formatLongDay(slot.day)}, {formatTime(start)}
          </dd>
        </div>
      )}
    </dl>
  );

  return (
    <PatientShell
      title="Marque sua consulta"
      lead="Nutrição, presencial ou online, no horário que couber na sua rotina."
      photo="prato"
      aside={summary}
    >
      <div className={styles.progress} role="img" aria-label={`Etapa ${step} de 4`}>
        {[1, 2, 3, 4].map((item) => (
          <i key={item} className={item <= step ? styles.done : undefined} />
        ))}
      </div>
      <div key={step} className={`stack ${styles.step}`}>
        <h2 ref={heading} tabIndex={-1}>
          <Unmask>
            {["Que consulta você quer marcar?", "Qual dia e horário?", "Como a gente fala com você?", "Está tudo certo?"][step - 1]}
          </Unmask>
        </h2>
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
            <p>
              Já marcou? <Link href="/consulta">Veja, remarque ou cancele sua consulta</Link>.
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
          <form className="stack" noValidate onSubmit={review}>
            <label>
              Nome completo
              <input autoComplete="name" {...textField("name")} />
              {errorFor("name")}
            </label>
            <div className="pair">
              <label>
                WhatsApp com DDD
                <input type="tel" autoComplete="tel" placeholder="(11) 95555-0100" {...textField("phone")} />
                {errorFor("phone")}
              </label>
              <label>
                E-mail
                <input type="email" autoComplete="email" placeholder="nome@example.com" {...textField("email")} />
                {errorFor("email")}
              </label>
            </div>
            <label className="check">
              <input
                id="consent"
                type="checkbox"
                checked={contact.consent}
                onChange={(event) => setContact({ ...contact, consent: event.target.checked })}
              />
              <span>
                Concordo com o uso do meu contato para tratar desta consulta. <small>Texto em rascunho.</small>
              </span>
            </label>
            {errorFor("consent")}
            <p className="muted">Informações de saúde ficam para a anamnese, depois da confirmação.</p>
            <div className="row">
              <button type="button" className="quiet" onClick={() => goTo(2)}>
                Voltar
              </button>
              <button className="primary">Revisar</button>
            </div>
          </form>
        )}

        {step === 4 && service && slot && start !== null && (
          <>
            <Ticket day={slot.day} start={start} end={start + service.durationMinutes} serviceName={service.name} mode={mode!}>
              <b>{contact.name}</b>
              <br />
              {formatPhone(normalizePhone(contact.phone))}
              <br />
              {contact.email}
            </Ticket>
            <p className="muted">
              {changeNoticeMinutes > 0
                ? `Você pode remarcar ou cancelar até ${formatDuration(changeNoticeMinutes)} antes.`
                : "Você pode remarcar ou cancelar até a hora da consulta."}
            </p>
            <div className="row">
              <button type="button" className="quiet" disabled={pending} onClick={() => goTo(3)}>
                Voltar
              </button>
              <button type="button" className="primary" disabled={pending} onClick={confirm}>
                {pending ? "Confirmando…" : "Confirmar consulta"}
              </button>
            </div>
          </>
        )}
      </div>
    </PatientShell>
  );
}
