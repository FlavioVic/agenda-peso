import { z } from "zod";

/** Guarda só DDD + número, sem o 55, para comparar o que foi digitado de jeitos diferentes. */
export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length > 11 && digits.startsWith("55") ? digits.slice(2) : digits;
}

export function formatPhone(digits: string): string {
  const match = /^(\d{2})(\d{4,5})(\d{4})$/.exec(digits);
  return match ? `(${match[1]}) ${match[2]}-${match[3]}` : digits;
}

const phone = z
  .string()
  .transform(normalizePhone)
  .refine((value) => /^[1-9]\d{9,10}$/.test(value), "Confira o WhatsApp: precisa ter DDD e número.");

const name = z.string().trim().max(120, "Use um nome mais curto.");
const email = z.string().trim().toLowerCase().max(200).pipe(z.email("Confira o e-mail."));

export const patientContact = z.object({
  name: name.refine((value) => value.split(/\s+/).length >= 2, "Escreva nome e sobrenome."),
  phone,
  email,
  consent: z.literal(true, "Marque a concordância para continuar."),
});

/** No encaixe feito pelo nutricionista, o e-mail é opcional. */
export const professionalContact = z.object({
  name: name.min(1, "Escreva o nome do paciente."),
  phone,
  email: z.union([z.literal("").transform(() => null), email]),
});

export type ContactErrors = Partial<Record<"name" | "phone" | "email" | "consent", string>>;

export function contactErrors(error: z.ZodError): ContactErrors {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}
