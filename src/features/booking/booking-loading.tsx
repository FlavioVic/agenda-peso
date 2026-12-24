import { booking } from "@/content/booking";
import { Beside, Button, Days, Hours, Screen } from "@/features/ui";
import styles from "./booking.module.css";

const { time } = booking;
const nothing = () => {};

/** O lugar de cada coisa enquanto a agenda não chega. A mesa já está lá: o layout é que a põe. */
export const BookingLoading = () => (
  <Screen
    id="booking/time"
    title={<span className={styles.waiting}>{time.loading}</span>}
    hint="&nbsp;"
    action={
      <div className={styles.early}>
        <Button wide disabled>
          {time.pickTime}
        </Button>
      </div>
    }
  >
    <div className={styles.time}>
      <Beside>
        <span className={styles.row} />
      </Beside>
      <Days
        legend={time.groups.days}
        days={[]}
        value={null}
        onChange={nothing}
        nameOf={() => ""}
        earlier={time.earlierDays}
        later={time.laterDays}
        isLoading
      />
      <div className={styles.hours}>
        <Hours legend={time.groups.times} groups={[]} value={null} onChange={nothing} isLoading />
      </div>
    </div>
  </Screen>
);
