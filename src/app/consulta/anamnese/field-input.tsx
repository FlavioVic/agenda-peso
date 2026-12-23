import { Choice } from "@/components/choice";
import { list, text } from "@/domain/intake/answers";
import type { Answers, AnswerValue, Field } from "@/domain/intake/types";
import { optionsOf } from "@/domain/intake/validation";
import styles from "./intake.module.css";

interface FieldProps {
  field: Field;
  answers: Answers;
  onChange: (value: AnswerValue | undefined) => void;
  error?: string;
  /** A pergunta apareceu com a tela já aberta, por causa de outra resposta. */
  revealed?: boolean;
  /** O título da tela já faz a pergunta, então o rótulo fica só para leitores de tela. */
  labelHidden?: boolean;
}

const LENGTH = { short: 300, long: 3000 };

/** 14051992 vira 14/05/1992 enquanto a pessoa digita. */
function maskDate(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
}

/** Quem digita 1,68 no campo de altura quis dizer 168 cm. */
function metersToCentimeters(value: string) {
  const meters = Number(value.replace(",", "."));
  return meters >= 1 && meters < 2.4 ? String(Math.round(meters * 100)) : value;
}

interface OptionsProps {
  name: string;
  type: "radio" | "checkbox";
  options: readonly string[];
  selected: readonly string[];
  onToggle: (option: string, checked: boolean) => void;
}

/** A partir daqui, a lista se divide em colunas para não ficar longa demais. */
const MANY = 6;

const Options = ({ name, type, options, selected, onToggle }: OptionsProps) => (
  <div className={options.length > MANY ? styles.columns : undefined}>
    {options.map((option, order) => (
      <Choice
        key={option}
        type={type}
        name={name}
        order={order}
        checked={selected.includes(option)}
        onChange={(event) => onToggle(option, event.target.checked)}
      >
        {option}
      </Choice>
    ))}
  </div>
);

export function FieldInput({ field, answers, onChange, error, revealed, labelHidden }: FieldProps) {
  const value = text(answers, field.id);
  const raw = typeof answers[field.id] === "string" ? (answers[field.id] as string) : "";
  const className = `${styles.field} ${revealed ? styles.revealed : ""} ${error ? styles.invalid : ""}`;
  const errorId = `${field.id}-error`;
  const labelClass = labelHidden ? "visually-hidden" : undefined;
  const hint = !labelHidden && field.hint && <span className={styles.hint}>{field.hint}</span>;
  const errorText = (
    <p className="error" id={errorId} role="alert">
      {error}
    </p>
  );

  if (field.kind === "single" || field.kind === "multiple") {
    const toggleMultiple = (option: string, checked: boolean) => {
      const exclusive = field.kind === "multiple" ? field.exclusive : undefined;
      const kept = option === exclusive ? [] : list(answers, field.id).filter((item) => item !== option && item !== exclusive);
      onChange(checked ? [...kept, option] : list(answers, field.id).filter((item) => item !== option));
    };
    return (
      <fieldset className={className} data-field={field.id} aria-describedby={error ? errorId : undefined}>
        <legend className={labelClass}>{field.label}</legend>
        {hint}
        {field.kind === "multiple" && (
          <Options
            name={field.id}
            type="checkbox"
            options={optionsOf(field)}
            selected={list(answers, field.id)}
            onToggle={toggleMultiple}
          />
        )}
        {field.kind === "single" && (
          <Options name={field.id} type="radio" options={optionsOf(field)} selected={[value]} onToggle={onChange} />
        )}
        {errorText}
      </fieldset>
    );
  }

  const common = {
    id: field.id,
    value: raw,
    placeholder: field.placeholder,
    "aria-invalid": !!error,
    "aria-describedby": error ? errorId : undefined,
  };
  return (
    <div className={className} data-field={field.id}>
      <label htmlFor={field.id} className={labelClass}>
        {field.label}
      </label>
      {hint}
      {field.kind === "longtext" && <textarea {...common} maxLength={LENGTH.long} onChange={(event) => onChange(event.target.value)} />}
      {field.kind === "text" && (
        <input {...common} maxLength={LENGTH.short} autoComplete="off" onChange={(event) => onChange(event.target.value)} />
      )}
      {field.kind === "date" && (
        <input
          {...common}
          className={styles.short}
          inputMode="numeric"
          placeholder="dd/mm/aaaa"
          autoComplete="off"
          onChange={(event) => onChange(maskDate(event.target.value))}
        />
      )}
      {field.kind === "number" && (
        <input
          {...common}
          className={styles.short}
          inputMode="decimal"
          autoComplete="off"
          maxLength={10}
          onChange={(event) => onChange(event.target.value)}
          onBlur={field.id === "height" ? () => onChange(metersToCentimeters(raw)) : undefined}
        />
      )}
      {errorText}
    </div>
  );
}
