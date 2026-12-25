"use client";

import type { DayAgenda, Slot } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { intake } from "@/content/intake";
import { system } from "@/content/system";
import { Button, ChooseOne, DateField, HourField, Stack, Switch, TextField, Unfold } from "@/features/ui";
import { afternoonOf, type Quick } from "./block-draft";
import { Panel } from "./panel";
import styles from "./panel.module.css";
import { Reached } from "./reached";
import type { NewBlockForm } from "./use-new-block";

const words = agenda.block;
const QUICK = ["afternoon", "tomorrow", "other"] as const satisfies Quick[];

interface NewBlockPanelProps {
  form: NewBlockForm;
  now: Slot;
  today: DayAgenda | undefined;
  onClose: () => void;
}

/** Bloquear: um toque para o que acontece de repente, e o período inteiro para as férias. */
export function NewBlockPanel({ form, now, today, onClose }: NewBlockPanelProps) {
  const { draft, block, reached, wrong, problem, isWorking, write } = form;
  return (
    <Panel title={words.title} onClose={onClose}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.save();
        }}
      >
        <Stack>
          <ChooseOne
            legend={words.title}
            layout="row"
            options={QUICK.map((id) => ({
              id,
              label: words.quick[id],
              isOff: id === "afternoon" && afternoonOf(now, today) === null,
            }))}
            value={draft.quick}
            onChange={(quick) => write({ quick })}
          />
          <Unfold isOpen={draft.quick === "other"}>
            <div className={styles.pick}>
              <div className={styles.pair}>
                <DateField
                  names={intake.date}
                  label={words.fromDay}
                  value={draft.from}
                  onChange={(from) => write({ from })}
                />
                <DateField names={intake.date} label={words.toDay} value={draft.to} onChange={(to) => write({ to })} />
              </div>
              <Switch label={words.wholeDay} isOn={draft.isWholeDay} onChange={(isWholeDay) => write({ isWholeDay })} />
              {!draft.isWholeDay && (
                <div className={styles.pair}>
                  <HourField label={words.start} value={draft.start} onChange={(start) => write({ start })} />
                  <HourField label={words.end} value={draft.end} onChange={(end) => write({ end })} />
                </div>
              )}
            </div>
          </Unfold>
          <TextField
            label={words.reason}
            hint={words.reasonHint}
            example={words.reasonExample}
            maxLength={120}
            value={draft.reason}
            onChange={(reason) => write({ reason })}
          />
          <Reached title={words.affected(reached.length)} appointments={reached} />
          <div>
            <p role="status" className={styles.problem}>
              {problem ?? wrong}
            </p>
            <Button type="submit" wide disabled={!block} waiting={isWorking ? system.working : null}>
              {words.submit}
            </Button>
          </div>
        </Stack>
      </form>
    </Panel>
  );
}
