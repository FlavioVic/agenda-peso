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
/** Folga para espaço e pontuação. Quem diz se serve é `parseName` e `parsePhone`. */
export const person = z.object({ name: z.string().max(500), phone: z.string().max(60) });
