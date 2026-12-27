import type { Settings } from "@/application/ports";
import type { Minutes, Period } from "@/domain/scheduling/types";

/**
 * Expediente do consultório fictício. Terça e quinta vão até a noite, para quem só pode depois do trabalho.
 * `openWeekdays` abre também dias de fim de semana.
 */
export function practiceSettings(pause: Period, openWeekdays: number[] = []): Settings {
  const until = (end: Minutes) => [
    { start: 8 * 60, end: pause.start },
    { start: pause.end, end },
  ];
  const [afternoon, evening] = [until(18 * 60), until(20 * 60)];
  const usual: Period[][] = [[], afternoon, evening, afternoon, evening, afternoon, []];
  return {
    rules: {
      weekHours: usual.map((hours, weekday) =>
        hours.length === 0 && openWeekdays.includes(weekday) ? afternoon : hours,
      ),
      kinds: {
        first: { durationMinutes: 60, modes: ["in_person", "online"] },
        return: { durationMinutes: 30, modes: ["in_person", "online"] },
      },
      bufferMinutes: 0,
      noticeMinutes: 1440,
      changeNoticeMinutes: 1440,
      horizonDays: 60,
      closesOnHolidays: true,
    },
    practice: {
      professionalName: "Marina Lopes",
      professionalCrn: "CRN-3 00000",
      privacyContact: "privacidade@exemplo.com.br",
      city: "São Paulo",
      address: "Rua das Acácias, 120, sala 4",
      meetingUrl: "https://chamada.exemplo.com.br/sala",
      phone: "11900000000",
    },
  };
}
