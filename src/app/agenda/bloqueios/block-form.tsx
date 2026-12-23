"use client";

import { type FormEvent, useState } from "react";
import { useSubmit } from "@/components/use-submit";
import { DAY_MINUTES, formatTime, parseTime } from "@/domain/scheduling/time";
import { addBlock } from "../actions";

export function BlockForm({ day, start }: { day: string; start: number | null }) {
  const initialStart = start ?? 8 * 60;
  const [wholeDay, setWholeDay] = useState(start === null);
  const [from, setFrom] = useState(day);
  const [to, setTo] = useState(day);
  const [status, setStatus] = useState<{ error?: string; conflict?: string; saved?: boolean }>({});
  const { pending, failure, submit: send } = useSubmit();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const block = {
      fromDay: from,
      toDay: to,
      start: wholeDay ? 0 : (parseTime(String(data.get("start"))) ?? 0),
      end: wholeDay ? DAY_MINUTES : (parseTime(String(data.get("end"))) ?? 0),
      reason: String(data.get("reason")),
    };
    send(async () => {
      const result = await addBlock(block, !!status.conflict);
      const saved = !result.error && !result.conflict;
      if (saved) form.reset();
      setStatus({ ...result, saved });
    });
  }

  return (
    // Qualquer mudança invalida o aviso de conflito que já foi mostrado.
    <form className="stack" onSubmit={submit} onChange={() => setStatus({})}>
      <h2>Novo bloqueio</h2>
      <div className="pair">
        <label>
          De
          <input
            type="date"
            required
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              if (to < event.target.value) setTo(event.target.value);
            }}
          />
        </label>
        <label>
          Até
          <input type="date" required value={to} min={from} onChange={(event) => setTo(event.target.value)} />
        </label>
      </div>
      <label className="check">
        <input type="checkbox" checked={wholeDay} onChange={(event) => setWholeDay(event.target.checked)} />
        <span>Dia inteiro</span>
      </label>
      {!wholeDay && (
        <div className="pair">
          <label>
            Início
            <input name="start" type="time" required defaultValue={formatTime(initialStart)} />
          </label>
          <label>
            Fim
            <input name="end" type="time" required defaultValue={formatTime(Math.min(initialStart + 60, DAY_MINUTES - 1))} />
          </label>
        </div>
      )}
      <label>
        Motivo, só você vê
        <input name="reason" maxLength={60} placeholder="Curso, férias, consulta médica" />
      </label>
      <p className="error" role="alert">
        {failure || status.error || status.conflict}
      </p>
      <p role="status">{status.saved && "Período bloqueado."}</p>
      <div>
        <button className="primary" disabled={pending}>
          {status.conflict ? "Bloquear mesmo assim" : "Bloquear"}
        </button>
      </div>
    </form>
  );
}
