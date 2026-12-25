"use client";

import type { Day } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { system } from "@/content/system";
import { DAY_MINUTES } from "@/domain/scheduling/time";
import type { Block } from "@/domain/scheduling/types";
import { useGateway } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { Done } from "@/features/staff/visit/done";
import { Button } from "@/features/ui";
import { Panel } from "./panel";
import styles from "./panel.module.css";
import { Reached } from "./reached";
import { useReached } from "./use-new-block";
import { nameOfBlock } from "./visit-words";

const words = agenda.block;

interface BlockPanelProps {
  block: Block;
  /** O dia que foi tocado, quando o bloqueio tem mais de um. */
  day: Day;
  /** Acabou de ser criado: diz que deu certo antes de tudo. */
  isNew: boolean;
  /** Nulo em dia que já passou. */
  onFitIn: (() => void) | null;
  onChange: () => void;
  onClose: () => void;
}

export function BlockPanel({ block, day, isNew, onFitIn, onChange, onClose }: BlockPanelProps) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem } = useAction();
  const { reached } = useReached({ ...block, keepAppointments: true });
  const { fromDay, toDay, start, end } = block;
  const isWholeDay = start === 0 && end === DAY_MINUTES;

  const remove = () =>
    run(async () => {
      await gateway.removeBlock(block.id);
      onClose();
      onChange();
    });

  return (
    <Panel
      title={nameOfBlock(block)}
      onClose={onClose}
      about={
        <div>
          <p className={styles.when}>
            <b>{fromDay === toDay ? agenda.day(day) : agenda.range(fromDay, toDay)}</b>
          </p>
          <p className={styles.soft}>{isWholeDay ? words.wholeDay : words.period(block)}</p>
        </div>
      }
    >
      {isNew && <Done>{words.done}</Done>}
      <Reached title={words.tellThem} appointments={reached} onSent={onChange} />
      <div className={styles.links}>
        {onFitIn && (
          <Button look="quiet" onClick={onFitIn}>
            {agenda.fitIn.open}
          </Button>
        )}
        <Button look="quiet" waiting={isWorking ? system.working : null} onClick={() => void remove()}>
          {words.remove}
        </Button>
      </div>
      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
    </Panel>
  );
}
