import type { CalendarEvent, CalendarFile } from "@/application/ports";
import { calendarText } from "@/content/appointment";
import { addDays, DAY_MINUTES, TIME_ZONE } from "@/domain/scheduling/time";
import type { Day, Instant, Minutes } from "@/domain/scheduling/types";
import { escapeText, toFile } from "./ics-lines";

/**
 * A regra que vale desde que o horário de verão acabou, em 2019. Quem lê o arquivo reconhece o nome do fuso e
 * usa a própria tabela; o bloco é exigido pela RFC e serve a quem não reconhece.
 */
const zone = [
  "BEGIN:VTIMEZONE",
  `TZID:${TIME_ZONE}`,
  "BEGIN:STANDARD",
  "DTSTART:20190217T000000",
  "TZOFFSETFROM:-0200",
  "TZOFFSETTO:-0300",
  "TZNAME:-03",
  "END:STANDARD",
  "END:VTIMEZONE",
];

const alarm = [
  "BEGIN:VALARM",
  "ACTION:DISPLAY",
  `DESCRIPTION:${escapeText(calendarText.alarm)}`,
  "TRIGGER:-PT2H",
  "END:VALARM",
];

const pad = (number: number) => String(number).padStart(2, "0");
const compact = (text: string) => text.replaceAll("-", "").replaceAll(":", "");
const utc = (instant: Instant) => `${compact(instant).slice(0, 15)}Z`;

function wallClock(day: Day, minutes: Minutes): string {
  if (minutes === DAY_MINUTES) return wallClock(addDays(day, 1), 0);
  return `TZID=${TIME_ZONE}:${compact(day)}T${pad(Math.floor(minutes / 60))}${pad(minutes % 60)}00`;
}

/**
 * Sem METHOD de propósito: com ele o arquivo vira convite, que exige um organizador com e-mail (RFC 5546).
 * Sem ele, é só o retrato da consulta: o mesmo UID com SEQUENCE maior toma o lugar do anterior.
 */
function render({ id, sequence, updatedAt, day, start, end, mode, place, cancelled }: CalendarEvent): string {
  const location = place ?? (mode === "online" ? calendarText.online : null);
  return toFile([
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Agenda Peso//Agenda//PT",
    "CALSCALE:GREGORIAN",
    ...zone,
    "BEGIN:VEVENT",
    `UID:${id}`,
    `SEQUENCE:${sequence}`,
    `DTSTAMP:${utc(updatedAt)}`,
    `DTSTART;${wallClock(day, start)}`,
    `DTEND;${wallClock(day, end)}`,
    `SUMMARY:${escapeText(cancelled ? calendarText.cancelled : calendarText.summary)}`,
    ...(location === null ? [] : [`LOCATION:${escapeText(location)}`]),
    `STATUS:${cancelled ? "CANCELLED" : "CONFIRMED"}`,
    `TRANSP:${cancelled ? "TRANSPARENT" : "OPAQUE"}`,
    "CLASS:PRIVATE",
    ...(cancelled ? [] : alarm),
    "END:VEVENT",
    "END:VCALENDAR",
  ]);
}

export const calendarFile: CalendarFile = { render };
