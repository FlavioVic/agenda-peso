"use client";

import { useEffect, useState } from "react";
import type { NoteView } from "@/application/contracts";
import { visit as words } from "@/content/visit";
import { useGateway } from "@/features/shell";
import { noteStorage, useAction } from "@/features/staff/shell";
import { type KeptNote, readKeptNote } from "@/features/staff/shell/kept-note";

export type AgreementState = ReturnType<typeof useAgreement>;

/** O combinado salvo e o que ainda se escreve. O que não foi salvo espera no aparelho, como a anotação. */
export function useAgreement(appointmentId: string, stored: NoteView) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem, setProblem } = useAction();
  const [own, setOwn] = useState(stored);
  // A página pode trazer o que outro aparelho gravou depois.
  const current = stored.revision > own.revision ? stored : own;
  const [draft, setDraft] = useState<string | null>(null);
  const [isRecovered, setRecovered] = useState(false);
  const [news, setNews] = useState<string | null>(null);
  const place = `agreement:${appointmentId}`;

  useEffect(() => {
    const kept = readKeptNote(noteStorage.read(place));
    if (!kept) return;
    // O que está no aparelho só se conhece depois da primeira pintura, que é igual à do servidor.
    const found = setTimeout(() => {
      setDraft(kept.text);
      setRecovered(true);
    });
    return () => clearTimeout(found);
  }, [place]);

  return {
    saved: current.text,
    draft: draft ?? current.text,
    isOpen: draft !== null,
    isWorking,
    isRecovered,
    news,
    problem,

    toggle() {
      setNews(null);
      setProblem(null);
      setRecovered(false);
      setDraft(draft === null ? current.text : null);
      noteStorage.forget(place);
    },
    write(text: string) {
      setDraft(text);
      setProblem(null);
      const kept: KeptNote = { text, revision: current.revision, writtenAt: Date.now() };
      noteStorage.write(place, JSON.stringify(kept));
    },
    save: () =>
      run(async () => {
        const text = (draft ?? "").trim();
        const saved = await gateway.saveAgreement(appointmentId, { text, revision: current.revision });
        if (!saved.ok) return setProblem(words.agreement.errors[saved.error]);
        noteStorage.forget(place);
        setOwn({ text, revision: saved.value.revision, savedAt: current.savedAt });
        setDraft(null);
        setRecovered(false);
        setNews(text ? words.agreement.saved : words.agreement.removed);
      }),
  };
}
