"use client";

import { useEffect, useRef, useState } from "react";
import type { PatientListItem } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { booking } from "@/content/booking";
import { patients as patientWords } from "@/content/patients";
import { useGateway } from "@/features/shell";
import { Button, focusFirstProblem, PhoneField, SearchField, TextField } from "@/features/ui";
import { cleanPhone, formatPhone } from "@/features/ui/phone";
import styles from "./panel.module.css";
import type { FitInForm } from "./use-fit-in";

const words = agenda.fitIn;
/** Quem procura escreve mais uma letra; ninguém lê vinte nomes. */
const SHOWN = 4;
const PAUSE = 160;

/** Procura entre os cadastros. Quem não tem ficha vira paciente novo com o que já foi escrito. */
export function FindPerson({ form }: { form: FitInForm }) {
  const { query, known, newcomer, problems, write } = form;
  const area = useRef<HTMLDivElement>(null);
  const { found, isSearching } = useSearch(known || newcomer ? "" : query);

  const step = known ? "known" : newcomer ? "new" : "search";
  useEffect(() => {
    // Só no aparelho com teclado: no celular ele subiria por cima da hora que se acabou de escolher.
    if (step !== "search" || window.matchMedia("(pointer: fine)").matches)
      area.current?.querySelector<HTMLElement>("input")?.focus({ preventScroll: true });
  }, [step]);
  useEffect(() => {
    if (Object.keys(problems).length > 0) focusFirstProblem(area.current ?? document);
  }, [problems]);

  const again = (
    <Button look="text" onClick={() => write({ known: null, newcomer: null })}>
      {booking.person.changeTime}
    </Button>
  );
  if (known) {
    return (
      <div className={styles.line}>
        <p className={styles.person}>
          <b>{known.name}</b>
          <span className={styles.soft}>{formatPhone(known.phone)}</span>
        </p>
        {again}
      </div>
    );
  }
  if (newcomer) {
    const set = (change: Partial<typeof newcomer>) => write({ newcomer: { ...newcomer, ...change } });
    return (
      <div ref={area}>
        <div className={styles.line}>
          <p className={styles.soft}>{words.newPatient}</p>
          {again}
        </div>
        <TextField
          label={words.name}
          autoComplete="off"
          spellCheck={false}
          value={newcomer.name}
          problem={problems.name}
          onChange={(name) => set({ name })}
        />
        <PhoneField
          label={words.phone}
          example={booking.person.phoneExample}
          isOwn={false}
          enterKeyHint="done"
          value={newcomer.phone}
          problem={problems.phone}
          onChange={(phone) => set({ phone })}
        />
      </div>
    );
  }

  const typed = query.trim();
  const start = () => write({ newcomer: readQuery(typed) });
  const choose = (person: PatientListItem) => write({ known: person });
  return (
    <div
      ref={area}
      onKeyDown={(event) => {
        // Enter na busca escolhe o primeiro. Sem ninguém, começa a ficha.
        if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement) || !typed || isSearching) return;
        event.preventDefault();
        if (found[0]) choose(found[0]);
        else start();
      }}
    >
      <SearchField
        label={words.search}
        clear={patientWords.clearSearch}
        value={query}
        onChange={(query) => write({ query })}
      />
      {found.length > 0 && (
        <ul className={styles.found} aria-label={patientWords.title}>
          {found.slice(0, SHOWN).map((person) => (
            <li key={person.id}>
              <button type="button" onClick={() => choose(person)}>
                <span>{person.name}</span>
                <span>{formatPhone(person.phone)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button look="quiet" onClick={start}>
        {words.newPatient}
      </Button>
    </div>
  );
}

/** O que já foi escrito na busca é o nome ou o número: ninguém digita duas vezes. */
const readQuery = (typed: string) =>
  /\p{L}/u.test(typed) ? { name: typed, phone: "" } : { name: "", phone: cleanPhone(typed.replace(/\D/g, "")) };

function useSearch(query: string) {
  const gateway = useGateway("staff");
  const [answer, setAnswer] = useState<{ query: string; found: PatientListItem[] }>({ query: "", found: [] });
  const wanted = query.trim();
  useEffect(() => {
    if (!wanted) return;
    let isCurrent = true;
    const search = async () => {
      const found = await gateway.patients(wanted).catch(() => []);
      if (isCurrent) setAnswer({ query: wanted, found });
    };
    const timer = setTimeout(() => void search(), PAUSE);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [gateway, wanted]);
  return { found: wanted ? answer.found : [], isSearching: answer.query !== wanted };
}
