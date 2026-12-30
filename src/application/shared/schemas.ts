import { z } from "zod";
import { DAY_MINUTES, isDay } from "@/domain/scheduling/time";
import { MODES, VISIT_KINDS } from "@/domain/scheduling/types";

/** Só o formato. O que cada valor pode ser é regra do domínio. */
export const day = z.string().refine(isDay);
export const minutes = z.int().min(0).max(DAY_MINUTES);
export const slot = z.object({ day, start: minutes });
export const kind = z.enum(VISIT_KINDS);
export const mode = z.enum(MODES);
export const id = z.uuid();
/** O teto é o do inteiro do Postgres, com lugar para somar um: daí em diante ele lançaria. */
export const revision = z.int().min(0).max(2_147_483_646);
/** Folga para espaço e pontuação. Quem diz se serve é `parseName` e `parsePhone`. */
export const person = z.object({ name: z.string().max(500), phone: z.string().max(60) });
/**
 * Texto livre de uma linha. Sai o que não aparece na tela: quebra e tabulação viram espaço, e os outros caracteres de
 * controle somem, porque o Postgres recusa o nulo.
 */
export const line = (maxLength: number) =>
  z
    .string()
    .transform((typed) =>
      typed
        .replace(/\s+/g, " ")
        .replace(/\p{Cc}/gu, "")
        .trim(),
    )
    .pipe(z.string().max(maxLength));
/** O mesmo, em campo que não pode ficar vazio. */
export const requiredLine = (maxLength: number) => line(maxLength).refine((text) => text !== "");
/** O mesmo, em campo que pode ficar vazio. */
export const optionalLine = (maxLength: number) =>
  line(maxLength)
    .nullable()
    .transform((text) => text || null);
