import { type CallToolResult, createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { StaffGateway } from "@/application/contracts";
import { InvalidRequest, TooManyRequests } from "@/application/shared/request";
import { connectorTools as words } from "@/content/connector";
import { lastFourDigits } from "@/domain/patient/phone";
import { addDays, mondayOf } from "@/domain/scheduling/time";
import { APPOINTMENT_STATUSES, type Day, MODES, VISIT_KINDS } from "@/domain/scheduling/types";
import { day, time, toFreeDay, toMinutes, toTime, toVisit } from "./format";

/** A parte do painel que um assistente alcança. O que é de saúde nem chega a este arquivo. */
export type AgendaGateway = Pick<
  StaffGateway,
  "week" | "freeSlots" | "patients" | "createAppointment" | "reschedule" | "setStatus" | "notices" | "sending"
>;

interface AgendaTools {
  staff: AgendaGateway;
  today: Day;
  newId: () => string;
  /** A agenda mudou: é a hora de mandar o que nasceu disso. */
  onChange: () => void;
  onError: (tool: string, error: unknown) => void;
}

const LONGEST_SEARCH = 31;
const MOST_PATIENTS = 20;

type ErrorCode = keyof typeof words.errors;

const answer = (structuredContent: Record<string, unknown>): CallToolResult => ({
  structuredContent,
  content: [{ type: "text", text: JSON.stringify(structuredContent) }],
});
const refuse = (code: ErrorCode): CallToolResult => ({
  isError: true,
  content: [{ type: "text", text: words.errors[code] }],
});

const READS = { readOnlyHint: true, openWorldHint: false } as const;
const WRITES = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;

/** Um servidor novo por pedido, já com a sessão de quem chamou: nada fica na memória entre um e outro. */
export const createAgendaHandler = (tools: AgendaTools) => createMcpHandler(() => createAgendaServer(tools));

function createAgendaServer({ staff, today, newId, onChange, onError }: AgendaTools): McpServer {
  const server = new McpServer(
    { name: "agenda-peso", title: "Agenda Peso", version: "1.0.0" },
    { instructions: words.instructions(today) },
  );

  /** O assistente lê o motivo e conserta sozinho. Defeito nosso vai para o log, sem detalhe na resposta. */
  const run =
    <Input>(tool: string, work: (input: Input) => Promise<CallToolResult>) =>
    async (input: Input): Promise<CallToolResult> => {
      try {
        return await work(input);
      } catch (error) {
        if (error instanceof TooManyRequests) return refuse("too_many_requests");
        if (!(error instanceof InvalidRequest)) onError(tool, error);
        return refuse("unexpected");
      }
    };

  const period = z.object({
    from: day.describe("Primeiro dia, como 2027-03-15"),
    days: z.int().min(1).max(LONGEST_SEARCH).default(7).describe("Quantos dias, contando o primeiro"),
  });

  server.registerTool(
    "list_appointments",
    { ...words.list_appointments, inputSchema: period, annotations: READS },
    run("list_appointments", async ({ from, days }: z.infer<typeof period>) => {
      const to = addDays(from, days - 1);
      const agenda = [];
      for (let monday = mondayOf(from); monday <= to; monday = addDays(monday, 7)) {
        agenda.push(...(await staff.week(monday)).days);
      }
      const shown = agenda.filter((item) => from <= item.day && item.day <= to);
      return answer({ appointments: shown.flatMap(({ items }) => items.map(toVisit)) });
    }),
  );

  const search = period.extend({ kind: z.enum(VISIT_KINDS).describe("first é a primeira consulta, return é retorno") });
  server.registerTool(
    "find_free_times",
    { ...words.find_free_times, inputSchema: search, annotations: READS },
    run("find_free_times", async (input: z.infer<typeof search>) =>
      answer({ days: (await staff.freeSlots(input)).filter(({ starts }) => starts.length > 0).map(toFreeDay) }),
    ),
  );

  const searched = z.object({ query: z.string().trim().min(2).max(100).describe("Parte do nome ou do telefone") });
  server.registerTool(
    "find_patients",
    { ...words.find_patients, inputSchema: searched, annotations: READS },
    run("find_patients", async ({ query }: z.infer<typeof searched>) => {
      const found = await staff.patients(query);
      return answer({
        patients: found.slice(0, MOST_PATIENTS).map(({ id, name, phone, next, lastVisit }) => ({
          id,
          name,
          phoneEnding: lastFourDigits(phone),
          next: next && { appointmentId: next.appointmentId, day: next.day, start: toTime(next.start) },
          lastVisit,
        })),
        more: Math.max(0, found.length - MOST_PATIENTS),
      });
    }),
  );

  const booking = z.object({
    patientId: z.uuid().optional().describe("De find_patients, para quem já tem ficha"),
    name: z.string().max(200).optional().describe("Nome e sobrenome, para quem é novo"),
    phone: z.string().max(40).optional().describe("WhatsApp com DDD, para quem é novo"),
    kind: z.enum(VISIT_KINDS).describe("first é a primeira consulta, return é retorno"),
    mode: z.enum(MODES).describe("in_person é no consultório, online é por chamada"),
    day,
    start: time,
  });
  server.registerTool(
    "book_appointment",
    { ...words.book_appointment, inputSchema: booking, annotations: WRITES },
    run("book_appointment", async (input: z.infer<typeof booking>) => {
      const { patientId, name, phone, kind, mode } = input;
      const isNew = name !== undefined && phone !== undefined;
      if ((patientId !== undefined) === isNew) return refuse("choose_patient");
      const booked = await staff.createAppointment({
        kind,
        mode,
        day: input.day,
        start: toMinutes(input.start),
        patient: patientId !== undefined ? { id: patientId } : { name: name!, phone: phone! },
        idempotencyKey: newId(),
      });
      if (!booked.ok) return refuse(booked.error);
      onChange();
      // O link abre a consulta do paciente. É dele, e não de quem está conversando aqui.
      return answer({ done: words.done, appointmentId: booked.value.id });
    }),
  );

  const move = z.object({ appointmentId: z.uuid(), day, start: time });
  server.registerTool(
    "reschedule_appointment",
    { ...words.reschedule_appointment, inputSchema: move, annotations: { ...WRITES, idempotentHint: true } },
    run("reschedule_appointment", async (input: z.infer<typeof move>) => {
      const moved = await staff.reschedule(input.appointmentId, { day: input.day, start: toMinutes(input.start) });
      if (!moved.ok) return refuse(moved.error);
      onChange();
      return answer({ done: words.done });
    }),
  );

  const change = z.object({ appointmentId: z.uuid(), status: z.enum(APPOINTMENT_STATUSES) });
  server.registerTool(
    "set_appointment_status",
    {
      ...words.set_appointment_status,
      inputSchema: change,
      annotations: { ...WRITES, destructiveHint: true, idempotentHint: true },
    },
    run("set_appointment_status", async ({ appointmentId, status }: z.infer<typeof change>) => {
      const changed = await staff.setStatus(appointmentId, status);
      if (!changed.ok) return refuse(changed.error);
      onChange();
      return answer({ done: words.done });
    }),
  );

  server.registerTool(
    "list_messages",
    { ...words.list_messages, annotations: READS },
    run("list_messages", async () => {
      const [waiting, { mode, sent }] = await Promise.all([staff.notices(), staff.sending()]);
      const about = ({ patient, day, start }: (typeof waiting)[number]["appointment"]) => ({
        patientName: patient.name,
        day,
        start: toTime(start),
      });
      return answer({
        sending: mode,
        waiting: waiting.map(({ kind, urgency, isStuck, appointment }) => ({
          kind,
          urgency,
          isStuck,
          ...about(appointment),
        })),
        sent: sent.map(({ kind, sentAt, appointment }) => ({ kind, sentAt, ...about(appointment) })),
      });
    }),
  );

  return server;
}
