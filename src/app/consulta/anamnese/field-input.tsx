import { BristolFigure } from "@/components/bristol-figure";
import { entries, list, record, text } from "@/domain/intake/answers";
import { FREQUENCIES, MEALS } from "@/domain/intake/questions";
import type { Answers, AnswerValue, EntriesField, Field, FrequencyField, Meal, MealsField } from "@/domain/intake/types";
import { optionsOf } from "@/domain/intake/validation";
import styles from "./intake.module.css";

interface FieldProps<F extends Field = Field> {
  field: F;
  answers: Answers;
  onChange: (value: AnswerValue | undefined) => void;
  error?: string;
  /** A pergunta apareceu com a tela já aberta, por causa de outra resposta. */
  revealed?: boolean;
  /** O título da tela já faz a pergunta, então o rótulo fica só para leitores de tela. */
  labelHidden?: boolean;
  mealId?: string;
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
  illustrated?: boolean;
  /** Barra dividida em vez de lista. */
  segmented?: boolean;
  className?: string;
}

const MANY = 6;

function Options({ name, type, options, selected, onToggle, illustrated, segmented, className = "" }: OptionsProps) {
  const layout = segmented ? styles.segmented : `${styles.options} ${options.length > MANY && !illustrated ? styles.columns : ""}`;
  return (
    <div className={`${layout} ${className}`}>
      {options.map((option, index) => (
        <label key={option}>
          <input type={type} name={name} checked={selected.includes(option)} onChange={(event) => onToggle(option, event.target.checked)} />
          {illustrated && <BristolFigure type={index + 1} />}
          <span>{option}</span>
        </label>
      ))}
    </div>
  );
}

/** Duas ou três respostas curtas cabem lado a lado, mesmo em um celular estreito. */
const isShort = (options: readonly string[]) => options.length <= 3 && options.join("").length <= 24;

function EntriesInput({ field, answers, onChange }: FieldProps<EntriesField>) {
  const saved = entries(answers, field.id);
  const items = saved.length ? saved : [{}];
  const update = (index: number, change: object) => onChange(items.map((item, at) => (at === index ? { ...item, ...change } : item)));
  return (
    <>
      {items.map((item, index) => (
        <div key={index} className={styles.group}>
          {(["name", "detail"] as const).map((part) => (
            <label key={part} className={styles.subLabel}>
              {field[part].label}
              <input
                value={item[part] ?? ""}
                placeholder={field[part].placeholder}
                maxLength={LENGTH.short}
                autoComplete="off"
                onChange={(event) => update(index, { [part]: event.target.value })}
              />
            </label>
          ))}
          {items.length > 1 && (
            <button type="button" className="quiet" onClick={() => onChange(items.filter((_, at) => at !== index))}>
              Remover
            </button>
          )}
        </div>
      ))}
      <button type="button" className="quiet" onClick={() => onChange([...items, {}])}>
        Adicionar outro item
      </button>
    </>
  );
}

function MealInput({ field, answers, onChange, mealId }: FieldProps<MealsField> & { mealId: string }) {
  const meals = record<Meal>(answers, field.id) as Record<string, Meal>;
  const meal = meals[mealId] ?? {};
  const update = (change: Meal) => onChange({ ...meals, [mealId]: { ...meal, ...change } });
  return (
    <div className={styles.field}>
      <fieldset>
        <legend className="visually-hidden">{MEALS.find((item) => item.id === mealId)?.label}</legend>
        <Options
          name={`${field.id}-${mealId}`}
          type="radio"
          segmented
          options={["Fiz", "Não fiz"]}
          selected={meal.eaten ? [meal.eaten] : []}
          onToggle={(eaten) => update({ eaten: eaten as Meal["eaten"] })}
        />
      </fieldset>
      {meal.eaten === "Fiz" && (
        <div className={styles.mealDetails}>
          <div className={styles.timePlace}>
            <label className={styles.subLabel}>
              Hora
              <input type="time" value={meal.time ?? ""} onChange={(event) => update({ time: event.target.value })} />
            </label>
            <label className={styles.subLabel}>
              Onde
              <input
                value={meal.place ?? ""}
                placeholder="Ex.: casa"
                maxLength={LENGTH.short}
                onChange={(event) => update({ place: event.target.value })}
              />
            </label>
          </div>
          <label className={styles.subLabel}>
            O que e quanto
            <textarea
              value={meal.food ?? ""}
              placeholder="Ex.: 1 concha de feijão, 1 copo de suco"
              maxLength={LENGTH.long}
              onChange={(event) => update({ food: event.target.value })}
            />
          </label>
        </div>
      )}
    </div>
  );
}

function FrequencyInput({ field, answers, onChange }: FieldProps<FrequencyField>) {
  const values = record<string>(answers, field.id) as Record<string, string>;
  return field.foods.map((food) => (
    <fieldset key={food.id} className={styles.frequency}>
      <legend>{food.label}</legend>
      <div className={styles.segmented}>
        {FREQUENCIES.map((name, index) => (
          <label key={name}>
            <input
              type="radio"
              name={`${field.id}-${food.id}`}
              checked={values[food.id] === String(index)}
              onChange={() => onChange({ ...values, [food.id]: String(index) })}
            />
            <span>{name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  ));
}

export function FieldInput({ field, answers, onChange, error, revealed, labelHidden, mealId }: FieldProps) {
  if (field.kind === "meals") return mealId ? <MealInput field={field} answers={answers} onChange={onChange} mealId={mealId} /> : null;
  if (field.kind === "frequency") return <FrequencyInput field={field} answers={answers} onChange={onChange} />;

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

  if (field.kind === "single" || field.kind === "scale" || field.kind === "multiple" || field.kind === "entries") {
    const toggleMultiple = (option: string, checked: boolean) => {
      const exclusive = field.kind === "multiple" ? field.exclusive : undefined;
      const kept = option === exclusive ? [] : list(answers, field.id).filter((item) => item !== option && item !== exclusive);
      onChange(checked ? [...kept, option] : list(answers, field.id).filter((item) => item !== option));
    };
    return (
      <fieldset className={className} data-field={field.id} aria-describedby={error ? errorId : undefined}>
        <legend className={labelClass}>{field.label}</legend>
        {hint}
        {field.kind === "entries" && <EntriesInput field={field} answers={answers} onChange={onChange} />}
        {field.kind === "multiple" && (
          <Options
            name={field.id}
            type="checkbox"
            options={optionsOf(field)}
            selected={list(answers, field.id)}
            onToggle={toggleMultiple}
          />
        )}
        {(field.kind === "single" || field.kind === "scale") && (
          <Options
            name={field.id}
            type="radio"
            options={optionsOf(field)}
            selected={[value]}
            onToggle={onChange}
            illustrated={field.kind === "single" && field.illustrated}
            segmented={field.kind === "scale" || isShort(field.options)}
            className={field.kind === "scale" ? styles.scale : ""}
          />
        )}
        {field.kind === "scale" && (
          <div className={styles.ends}>
            <span>{field.ends[0]}</span>
            <span>{field.ends[1]}</span>
          </div>
        )}
        {errorText}
      </fieldset>
    );
  }

  const common = { id: field.id, value: raw, "aria-invalid": !!error, "aria-describedby": error ? errorId : undefined };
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
      {field.kind === "time" && (
        <input {...common} type="time" className={styles.short} onChange={(event) => onChange(event.target.value)} />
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
