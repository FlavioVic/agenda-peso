"use client";

import { useEffect, useRef, useState } from "react";
import { patient as words } from "@/content/patients";
import { system } from "@/content/system";
import { paths, useGateway, useNavigation } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { Button, ButtonLink, focusFirstProblem, PhoneField, TextField } from "@/features/ui";
import styles from "./form.module.css";

interface EditPersonProps {
  patient: { id: string; name: string; phone: string };
  isOpen: boolean;
  onKeep: () => void;
  onDone: () => void;
}

type FieldName = "name" | "phone";

/** Corrigir quem é. Se já existe uma ficha com esse nome e esse WhatsApp, o caminho é ir para ela. */
export function EditPerson({ patient, isOpen, onKeep, onDone }: EditPersonProps) {
  const gateway = useGateway("staff");
  const navigation = useNavigation();
  const { run, isWorking, problem, setProblem } = useAction();
  const [name, setName] = useState(patient.name);
  const [phone, setPhone] = useState(patient.phone);
  const [wrong, setWrong] = useState<{ field: FieldName; words: string } | null>(null);
  const [existingId, setExistingId] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (isOpen) form.current?.querySelector("input")?.focus({ preventScroll: true });
  }, [isOpen]);

  const edit = (write: () => void) => {
    write();
    setWrong(null);
    setProblem(null);
    setExistingId(null);
  };

  const save = () =>
    run(async () => {
      const result = await gateway.updatePatient(patient.id, { name, phone });
      if (result.ok) {
        onDone();
        return navigation.refresh();
      }
      const reason = words.edit.errors[result.error];
      if (result.error === "invalid_name" || result.error === "invalid_phone") {
        setWrong({ field: result.error === "invalid_name" ? "name" : "phone", words: reason });
        return requestAnimationFrame(() => focusFirstProblem(form.current ?? document));
      }
      setProblem(reason);
      setExistingId(result.existingId ?? null);
    });

  /** Fica a outra, que já tem o nome e o número certos. */
  const joinInto = (otherId: string) =>
    run(async () => {
      const result = await gateway.joinPatients(otherId, patient.id);
      if (!result.ok) return setProblem(words.join.errors[result.error]);
      navigation.replace(paths.patient(otherId));
    });

  return (
    <form
      ref={form}
      className={styles.person}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <TextField
        label={words.edit.name}
        value={name}
        maxLength={120}
        autoComplete="off"
        spellCheck={false}
        problem={wrong?.field === "name" ? wrong.words : null}
        onChange={(value) => edit(() => setName(value))}
      />
      <PhoneField
        label={words.edit.phone}
        value={phone}
        isOwn={false}
        hint={words.edit.phoneHint}
        problem={wrong?.field === "phone" ? wrong.words : null}
        onChange={(value) => edit(() => setPhone(value))}
      />
      <div role="alert" className={styles.problem}>
        {problem}
      </div>
      <div className={styles.answers}>
        {existingId ? (
          <>
            <Button look="quiet" waiting={isWorking ? system.working : null} onClick={() => void joinInto(existingId)}>
              {words.edit.joinOther}
            </Button>
            <ButtonLink look="text" to={paths.patient(existingId)}>
              {words.edit.openOther}
            </ButtonLink>
          </>
        ) : (
          <Button type="submit" look="quiet" waiting={isWorking ? system.working : null} reserve={[system.working]}>
            {words.edit.submit}
          </Button>
        )}
        <Button look="text" disabled={isWorking} onClick={onKeep}>
          {words.edit.keep}
        </Button>
      </div>
    </form>
  );
}
