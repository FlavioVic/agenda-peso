import type { ReactNode } from "react";
import { formatDuration, formatLongDay, formatTime, type Day, type Minutes } from "@/domain/scheduling/time";
import styles from "./ticket.module.css";

interface Props {
  day: Day;
  start: Minutes;
  end: Minutes;
  serviceName: string;
  mode: string;
  children: ReactNode;
}

export function Ticket({ day, start, end, serviceName, mode, children }: Props) {
  return (
    <div className={styles.ticket}>
      <div>
        <p className="big">
          {formatLongDay(day)}, {formatTime(start)}
        </p>
        <p>
          {serviceName}, {mode}, {formatDuration(end - start)}
        </p>
      </div>
      <div>{children}</div>
    </div>
  );
}
