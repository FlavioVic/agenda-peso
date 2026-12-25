"use client";

import { settings } from "@/content/settings";
import type { Practice } from "@/domain/scheduling/types";
import { PhoneField, TextField } from "@/features/ui";
import styles from "./settings.module.css";
import type { SettingsState } from "./use-settings";

const { fields } = settings.practice;
/** O endereço, a chamada e o WhatsApp vêm antes: são os que o paciente usa e os que mais mudam. */
const ORDER: Exclude<keyof Practice, "phone">[] = [
  "address",
  "city",
  "meetingUrl",
  "professionalName",
  "professionalCrn",
  "privacyContact",
];

export function PracticeFields({ state }: { state: SettingsState }) {
  const { practice } = state.draft;
  const setField = (field: keyof Practice) => (value: string) =>
    state.change((before) => ({ ...before, practice: { ...before.practice, [field]: value } }));

  return (
    <div className={styles.fields}>
      <PhoneField
        label={fields.phone}
        value={practice.phone}
        onChange={setField("phone")}
        problem={state.problemAt("phone")}
      />
      {ORDER.map((field) => (
        <TextField
          key={field}
          label={fields[field]}
          type={field === "meetingUrl" ? "url" : "text"}
          autoComplete="off"
          value={practice[field]}
          onChange={setField(field)}
          problem={state.problemAt(field)}
        />
      ))}
    </div>
  );
}
