"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { type ChosenSlot, SlotPicker } from "@/components/slot-picker";
import { useSubmit } from "@/components/use-submit";
import type { ContactErrors } from "@/domain/patient";
import { formatDuration, formatTime } from "@/domain/scheduling/time";
import type { OfferedService } from "@/server/offers";
import { bookForPatient } from "../actions";

/** Mantém o horário pedido se o serviço couber nele; senão, só o dia. */
function fitSlot(service: OfferedService, wanted: ChosenSlot | null): ChosenSlot | null {
  const slots = wanted && service.available[wanted.day];
  if (!slots) return null;
  return { day: wanted.day, start: wanted.start !== null && slots.includes(wanted.start) ? wanted.start : null };
}

export function NewAppointmentForm({ services, wanted }: { services: OfferedService[]; wanted: ChosenSlot }) {
  const router = useRouter();
  const [service, setService] = useState(services[0]!);
  const [mode, setMode] = useState<"presencial" | "online">("presencial");
  const [slot, setSlot] = useState(() => fitSlot(services[0]!, wanted));
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<ContactErrors>({});
  const { pending, failure, submit: send } = useSubmit();
  const doesNotFit = wanted.start !== null && slot?.day === wanted.day && slot.start === null;

  function chooseService(id: string) {
    const next = services.find((item) => item.id === id)!;
    setService(next);
    if (!next.allowsOnline) setMode("presencial");
    const changed = slot && (slot.start !== null || slot.day !== wanted.day);
    setSlot(fitSlot(next, changed ? slot : wanted));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!slot || slot.start === null) return setMessage("Escolha o dia e o horário.");
    const { day, start } = slot;
    const contact = Object.fromEntries(new FormData(event.currentTarget));
    send(async () => {
      const result = await bookForPatient({ serviceId: service.id, mode, day, start }, contact);
      setMessage(result.message);
      setErrors(result.errors ?? {});
      router.refresh();
    });
  }

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <div className="pair">
        <label>
          Tipo
          <select value={service.id} onChange={(event) => chooseService(event.target.value)}>
            {services.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({formatDuration(item.durationMinutes)})
              </option>
            ))}
          </select>
        </label>
        <label>
          Atendimento
          <select value={mode} onChange={(event) => setMode(event.target.value as typeof mode)}>
            <option value="presencial">Presencial</option>
            <option value="online" disabled={!service.allowsOnline}>
              Online
            </option>
          </select>
        </label>
      </div>
      {doesNotFit && (
        <p className="notice">
          Às {formatTime(wanted.start!)} não cabe uma consulta de {formatDuration(service.durationMinutes)}. Escolha outro horário.
        </p>
      )}
      <SlotPicker available={service.available} value={slot} onChange={setSlot} />
      <label>
        Nome do paciente
        <input name="name" autoComplete="off" aria-invalid={!!errors.name} />
        {errors.name && <span className="error">{errors.name}</span>}
      </label>
      <div className="pair">
        <label>
          WhatsApp com DDD
          <input name="phone" type="tel" autoComplete="off" aria-invalid={!!errors.phone} />
          {errors.phone && <span className="error">{errors.phone}</span>}
        </label>
        <label>
          E-mail (opcional)
          <input name="email" type="email" autoComplete="off" aria-invalid={!!errors.email} />
          {errors.email && <span className="error">{errors.email}</span>}
        </label>
      </div>
      {(failure || message) && (
        <p className="error" role="alert">
          {failure || message}
        </p>
      )}
      <div className="row">
        <button className="primary" disabled={pending}>
          Marcar
        </button>
        <Link
          className="button"
          href={`/agenda/bloqueios?dia=${slot?.day ?? wanted.day}${slot?.start != null ? `&hora=${formatTime(slot.start)}` : ""}`}
        >
          Bloquear em vez de marcar
        </Link>
      </div>
    </form>
  );
}
