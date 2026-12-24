"use client";

import { useId } from "react";
import styles from "./choice.module.css";
import { classes } from "./classes";
import { Group } from "./group";
import { Pick } from "./pick";

export interface Option<Id extends string = string> {
  id: Id;
  label: string;
  isOff?: boolean;
}

interface ChoiceProps<Id extends string> {
  legend: string;
  showLegend?: boolean;
  options: readonly Option<Id>[];
  /** `stack`: uma palavra grande por linha. `row`: poucas palavras curtas, lado a lado. */
  layout?: "stack" | "row";
  problem?: string | null | undefined;
  isOff?: boolean;
}

interface ChooseOneProps<Id extends string> extends ChoiceProps<Id> {
  value: Id | null;
  onChange: (id: Id) => void;
}

interface ChooseManyProps<Id extends string> extends ChoiceProps<Id> {
  values: readonly Id[];
  /** Quem sabe qual opção desmarca as outras é o domínio. */
  onToggle: (id: Id) => void;
}

/** Uma resposta só. Não avança sozinha: quem anda é o botão. */
export function ChooseOne<Id extends string>({ value, onChange, ...props }: ChooseOneProps<Id>) {
  return <Options {...props} type="radio" isChosen={(id) => id === value} onChoose={onChange} />;
}

export function ChooseMany<Id extends string>({ values, onToggle, ...props }: ChooseManyProps<Id>) {
  return <Options {...props} type="checkbox" isChosen={(id) => values.includes(id)} onChoose={onToggle} />;
}

interface OptionsProps<Id extends string> extends ChoiceProps<Id> {
  type: "radio" | "checkbox";
  isChosen: (id: Id) => boolean;
  onChoose: (id: Id) => void;
}

function Options<Id extends string>({
  options,
  layout = "stack",
  type,
  isChosen,
  onChoose,
  ...group
}: OptionsProps<Id>) {
  const name = useId();
  return (
    <Group {...group} role={type === "radio" ? "radiogroup" : "group"}>
      <div className={classes(styles.options, styles[layout], group.problem && styles.wrong)}>
        {options.map(({ id, label, isOff }) => (
          <Pick
            key={id}
            type={type}
            name={name}
            value={id}
            isChosen={isChosen(id)}
            isOff={isOff}
            hasProblem={type === "checkbox" && Boolean(group.problem)}
            wordClassName={styles.word}
            onChoose={() => onChoose(id)}
          >
            {label}
          </Pick>
        ))}
      </div>
    </Group>
  );
}
