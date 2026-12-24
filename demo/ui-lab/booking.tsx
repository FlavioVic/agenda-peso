import { useState } from "react";
import type { Day, Minutes, Mode, VisitKind } from "@/application/contracts";
import { booking } from "@/content/booking";
import { Stage } from "@/features/stage";
import { Beside, Button, ChooseOne, Days, Hours, Screen, Stack, type DayOption } from "@/features/ui";

export const DAYS: DayOption[] = [11, 12, 13, 14, 15, 18, 19, 20, 21, 22, 25, 26, 27, 28, 29, 32, 33, 34].map(
  (date) => ({
    day: date > 31 ? `2027-02-0${date - 31}` : `2027-01-${date}`,
    isFree: date !== 14 && date !== 26,
  }),
);

export const FEW_HOURS = [
  { label: "Manhã", starts: [450, 540, 630, 720] },
  { label: "Tarde", starts: [840, 930, 1050] },
  { label: "Noite", starts: [1140] },
];

export const MANY_HOURS = [
  { label: "Manhã", starts: [450, 480, 510, 540, 600, 630, 690] },
  { label: "Tarde", starts: [780, 810, 870, 930, 990, 1050] },
  { label: "Noite", starts: [1110, 1140] },
];

const { time, person } = booking;
export const dayName = ({ day, isFree }: DayOption) => (isFree ? time.day(day) : time.dayWithoutTimes(day));

export function BookingSheet() {
  const [kind, setKind] = useState<VisitKind>("first");
  const [mode, setMode] = useState<Mode>("in_person");
  const [day, setDay] = useState<Day>("2027-01-12");
  const query = new URLSearchParams(location.search);
  const [start, setStart] = useState<Minutes | null>(query.has("vazio") ? null : 1050);
  return (
    <Stage state={{ scene: "booking", minutes: start ?? 540 }}>
      <Screen
        id="booking"
        title="Marque sua consulta"
        action={
          <Button wide disabled={start === null}>
            {start === null ? time.pickTime : person.submit({ day, start })}
          </Button>
        }
      >
        <Stack>
          <Beside>
            <ChooseOne
              layout="row"
              legend={time.groups.kind}
              options={[
                { id: "first", label: "Primeira" },
                { id: "return", label: "Retorno" },
              ]}
              value={kind}
              onChange={setKind}
            />
            <ChooseOne
              layout="row"
              legend={time.groups.mode}
              options={[
                { id: "in_person", label: "Presencial" },
                { id: "online", label: "On-line" },
              ]}
              value={mode}
              onChange={setMode}
            />
          </Beside>
          <Days
            legend={time.groups.days}
            days={DAYS}
            value={day}
            onChange={setDay}
            nameOf={dayName}
            earlier={time.earlierDays}
            later={time.laterDays}
          />
          <Hours
            legend={time.groups.times}
            groups={query.has("cheio") ? MANY_HOURS : FEW_HOURS}
            value={start}
            onChange={setStart}
          />
        </Stack>
      </Screen>
    </Stage>
  );
}
