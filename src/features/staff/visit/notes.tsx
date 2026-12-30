"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { NoteView } from "@/application/contracts";
import { visit as words } from "@/content/visit";
import { slotAt } from "@/domain/scheduling/time";
import { useGateway, useNow } from "@/features/shell";
import { noteStorage, SAVE_NOW } from "@/features/staff/shell";
import { Button, useEarly } from "@/features/ui";
import { createNoteKeeper, type NoteState } from "./note-keeper";
import styles from "./notes.module.css";

/** O mesmo limite do servidor. */
const LONGEST = 20_000;

export function useNote(appointmentId: string, note: NoteView) {
  const gateway = useGateway("staff");
  const now = useNow();
  const [keeper] = useState(() =>
    createNoteKeeper({
      appointmentId,
      note,
      storage: noteStorage,
      save: (input) => gateway.saveNote(appointmentId, input),
      load: async () => (await gateway.visit(appointmentId))?.note ?? null,
      now,
    }),
  );
  const state = useSyncExternalStore(keeper.subscribe, keeper.get, keeper.get);

  useEffect(() => keeper.tick(now), [keeper, now]);
  useEffect(() => keeper.accept(note), [keeper, note]);
  useEffect(() => {
    keeper.recover();
    const flush = () => void keeper.flush();
    const moments = ["online", "pagehide", SAVE_NOW];
    for (const moment of moments) window.addEventListener(moment, flush);
    return () => {
      for (const moment of moments) window.removeEventListener(moment, flush);
      keeper.stop();
    };
  }, [keeper]);

  return { keeper, state };
}

type Note = ReturnType<typeof useNote>;

/** Escreve e esquece: salva sozinha, e diz em palavra quando não conseguiu. */
export function Notes({ keeper, state }: Note) {
  const id = useId();
  const paper = useRef<HTMLTextAreaElement>(null);
  useEarly(paper, ({ value: early }) => {
    if (early === state.text.replaceAll("\r\n", "\n")) return;
    // Só depois de procurar o que ficou guardado de antes: aquele texto é maior, e não pode ser trocado por este.
    queueMicrotask(() => {
      const { isRecovered, there } = keeper.get();
      if (!isRecovered && there === null) keeper.type(early);
    });
  });
  const status = statusOf(state);
  const isUnsaved = state.status === "unsaved";
  /** Escolheu o texto, volta a escrever: o botão tocado some, e o foco não pode sumir junto. */
  const choose = (text: string) => {
    keeper.choose(text);
    requestAnimationFrame(() => document.getElementById(id)?.focus());
  };
  return (
    <div className={styles.notes}>
      <div className={styles.head}>
        <label htmlFor={id} className={styles.label}>
          {words.note.label}
        </label>
        <p className={isUnsaved ? styles.unsaved : styles.status}>
          {/* Só o problema interrompe quem ouve a tela: "Salvo" a cada frase seria ruído. */}
          <span role="status">{isUnsaved && status}</span>
          {!isUnsaved && status}
        </p>
      </div>
      {state.there !== null ? (
        <Conflict here={state.text} there={state.there} onChoose={choose} />
      ) : (
        <textarea
          ref={paper}
          id={id}
          className={styles.paper}
          value={state.text}
          maxLength={LONGEST}
          onChange={(event) => keeper.type(event.target.value)}
          onBlur={() => void keeper.flush()}
        />
      )}
      {state.isRecovered && <p className={styles.status}>{words.note.recovered}</p>}
    </div>
  );
}

function statusOf({ status, savedAt }: NoteState) {
  if (status === "saving") return words.note.saving;
  if (status === "unsaved") return words.note.unsaved;
  return status === "saved" && savedAt ? words.note.savedAt(slotAt(savedAt).start) : null;
}

function Conflict({ here, there, onChoose }: { here: string; there: string; onChoose: (text: string) => void }) {
  const { conflict, errors } = words.note;
  return (
    <div role="alert">
      <h3 className={styles.title}>{conflict.title}</h3>
      <p className={styles.status}>{errors.conflict}</p>
      {[
        { name: conflict.here, text: here },
        { name: conflict.there, text: there },
      ].map(({ name, text }) => (
        <div key={name} className={styles.version}>
          <h4 className={styles.status}>{name}</h4>
          <p className={styles.text}>{text}</p>
          <Button look="quiet" aria-label={`${conflict.keepThis}: ${name}`} onClick={() => onChoose(text)}>
            {conflict.keepThis}
          </Button>
        </div>
      ))}
      <Button wide onClick={() => onChoose(`${there}\n\n${here}`)}>
        {conflict.keepBoth}
      </Button>
    </div>
  );
}
