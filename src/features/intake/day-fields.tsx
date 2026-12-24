"use client";

import { intake, intakeFields } from "@/content/intake";
import { system } from "@/content/system";
import { FIELDS } from "@/domain/intake/fields";
import { Button, LongField } from "@/features/ui";
import styles from "./intake.module.css";
import { type Meal, MEALS } from "./scenes";
import type { Typed } from "./typed";

interface DayFieldsProps {
  typed: Typed;
  meal: Meal | null;
  onMeal: (meal: Meal) => void;
  onAnswer: (meal: Meal, text: string) => void;
}

/** O dia em quatro linhas. Entrar numa delas leva a mesa e a luz para aquela refeição. */
export function DayFields({ typed, meal, onMeal, onAnswer }: DayFieldsProps) {
  return (
    <div className={styles.day}>
      {MEALS.map((id) => {
        const text = typeof typed[id] === "string" ? typed[id] : "";
        const { label, example } = intakeFields[id];
        return (
          <div key={id} className={styles.meal}>
            <LongField
              label={label}
              example={meal === id ? example : undefined}
              value={text}
              onChange={(next) => onAnswer(id, next)}
              onFocus={() => onMeal(id)}
              limit={FIELDS[id].maxLength}
              lettersLeft={system.lettersLeft}
              className={styles.mealField}
            />
            {!text && (
              <Button
                look="text"
                aria-label={`${label}: ${intake.nothing}`}
                onClick={() => {
                  onMeal(id);
                  onAnswer(id, intake.nothing);
                }}
              >
                {intake.nothing}
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}
