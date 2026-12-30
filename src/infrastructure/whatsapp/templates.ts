import { automaticMessages } from "@/content/notices";
import { PATIENT_NOTICE_KINDS, type PatientNoticeKind } from "@/domain/notices/types";
import { LANGUAGE, postGraph } from "./graph";

/** O nome com que o modelo fica guardado na Meta. Texto novo com o mesmo nome espera nova aprovação. */
export const templateName = (kind: PatientNoticeKind) => `agenda_peso_${kind}`;

/** Quem aprova lê o modelo com estes valores. */
const EXAMPLES = {
  nome: "Helena",
  profissional: "Marina Lopes",
  quando: "terça, 12 de janeiro, às 10h30",
  link: "https://agenda.exemplo.com.br/c#exemplo",
};

/** Oferecer hora nova a quem faltou é convite, e a Meta cobra como propaganda. O resto é sobre a consulta que existe. */
const categoryOf = (kind: PatientNoticeKind) => (kind === "missed" ? "marketing" : "utility");

export function templateOf(kind: PatientNoticeKind) {
  const { body, buttons } = automaticMessages[kind];
  return {
    name: templateName(kind),
    language: LANGUAGE,
    category: categoryOf(kind),
    parameter_format: "named",
    components: [
      {
        type: "BODY",
        text: body,
        example: {
          body_text_named_params: Object.entries(EXAMPLES).map(([param_name, example]) => ({ param_name, example })),
        },
      },
      ...(buttons
        ? [{ type: "BUTTONS", buttons: Object.values(buttons).map((text) => ({ type: "QUICK_REPLY", text })) }]
        : []),
    ],
  };
}

/** Manda os seis para aprovação. Devolve o que aconteceu com cada um, para um repetido não esconder os outros. */
export async function createTemplates(
  { businessAccountId, token }: { businessAccountId: string; token: string },
  options: { fetch?: typeof fetch } = {},
): Promise<{ name: string; error: string | null }[]> {
  const results = [];
  for (const kind of PATIENT_NOTICE_KINDS) {
    const error = await postGraph(`${businessAccountId}/message_templates`, templateOf(kind), {
      token,
      ...options,
    }).then(
      () => null,
      (reason: unknown) => (reason instanceof Error ? reason.message : "erro"),
    );
    results.push({ name: templateName(kind), error });
  }
  return results;
}
