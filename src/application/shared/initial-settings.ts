import type { Settings } from "@/application/ports";

/**
 * O consultório no primeiro dia. Nenhum horário aberto: quem atende é que diz quando, em Ajustes, e até lá
 * ninguém marca em hora errada. Nome, registro e contato vêm de quem instala.
 */
export const initialSettings = (practice: Partial<Settings["practice"]> = {}): Settings => ({
  rules: {
    weekHours: [[], [], [], [], [], [], []],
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
    professionalName: "",
    professionalCrn: "",
    privacyContact: "",
    city: "",
    address: null,
    meetingUrl: null,
    phone: null,
    ...practice,
  },
});
