"use client";

import { useEffect, useMemo, useState } from "react";
import type { SettingsInput, SettingsView, StaffAppointment } from "@/application/contracts";
import { useGateway, useNavigation } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { focusFirstProblem } from "@/features/ui";
import { draftOf, inputOf, isSame, lineOf, sayInvalid, type SettingsDraft } from "./settings-draft";

/** O que ficou por salvar quando a pessoa foi a outra tela. Só vale sobre os mesmos ajustes de quando ela saiu. */
let left: { base: SettingsInput; draft: SettingsDraft } | null = null;

export function useSettings(initial: SettingsView) {
  const gateway = useGateway("staff");
  const navigation = useNavigation();
  const { run, isWorking, problem: failure, setProblem: setFailure } = useAction();
  const [base, setBase] = useState<SettingsInput>(initial);
  const [draft, setDraft] = useState(() => (left && isSame(left.base, initial) ? left.draft : draftOf(initial)));
  const [openLine, setOpenLine] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [affected, setAffected] = useState<StaffAppointment[]>([]);
  const [isSaved, setSaved] = useState(false);
  const isDirty = useMemo(() => !isSame(inputOf(draft), base), [draft, base]);

  useEffect(() => {
    left = isDirty ? { base, draft } : null;
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty, base, draft]);

  useEffect(() => {
    // A linha do campo acabou de abrir: só no quadro seguinte ele aceita o foco.
    if (!invalid) return;
    const frame = requestAnimationFrame(() => focusFirstProblem());
    return () => cancelAnimationFrame(frame);
  }, [invalid]);

  /** Mexer em qualquer coisa desfaz o que a última tentativa disse. */
  const change = (next: (before: SettingsDraft) => SettingsDraft) => {
    setDraft(next);
    setInvalid(null);
    setAffected([]);
    setSaved(false);
    setFailure(null);
  };

  const save = (input: SettingsInput) =>
    run(async () => {
      const result = await gateway.saveSettings(input);
      setAffected([]);
      if (!result.ok) {
        const fieldId = result.fieldId ?? "";
        const line = lineOf(fieldId);
        if (line) setOpenLine(line);
        setInvalid(fieldId);
        return;
      }
      setBase(input);
      setOpenLine(null);
      setSaved(true);
      navigation.refresh();
    });

  /** Quem ficaria de fora aparece antes de gravar. Ninguém de fora, grava direto. */
  const submit = async () => {
    setInvalid(null);
    const input = inputOf(draft);
    const reached = await run(() => gateway.previewSettings(input));
    if (!reached) return;
    if (reached.length > 0) return setAffected(reached);
    await save(input);
  };

  return {
    draft,
    change,
    openLine,
    toggleLine: (line: string) => setOpenLine((before) => (before === line ? null : line)),
    /** A frase do campo, quando foi ele que o servidor recusou. */
    problemAt: (fieldId: string) => (invalid === fieldId ? sayInvalid(fieldId) : null),
    // O campo já diz o que há com ele e recebe o foco. Sem campo na tela para dizer, quem diz é o pé.
    problem: invalid === "" || invalid === "weekHours" ? sayInvalid(invalid) : failure,
    affected,
    isDirty,
    isSaved: isSaved && !isDirty,
    isWorking,
    submit,
    saveAnyway: () => save(inputOf(draft)),
    keepLooking: () => setAffected([]),
  };
}

export type SettingsState = ReturnType<typeof useSettings>;
