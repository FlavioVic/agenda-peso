import { PATIENT_ERRORS, STAFF_ERRORS } from "@/application/contracts";
import { isFailure } from "@/domain/result";

/** Entrar, senha e segundo fator têm casos próprios, em `tests/unit/security`. */
const TESTED_ELSEWHERE = [
  "signIn",
  "firstAccess",
  "beginTotp",
  "confirmTotp",
  "disableTotp",
  "changePassword",
  "createRecoveryCodes",
  "recoverPassword",
];

const seen = new Set<string>();

/** O mesmo gateway, anotando cada recusa que os casos provocam. */
export function noteErrors<Gateway extends object>(owner: "paciente" | "painel", gateway: Gateway): Gateway {
  return new Proxy(gateway, {
    get(target, name, receiver) {
      const method: unknown = Reflect.get(target, name, receiver);
      if (typeof method !== "function") return method;
      return async (...input: unknown[]) => {
        const result: unknown = await Reflect.apply(method, target, input);
        if (isFailure(result)) seen.add(`${owner}: ${String(name)}, ${result.error}`);
        return result;
      };
    },
  });
}

/** Os códigos do contrato que nenhum caso provocou até aqui. */
export function unseenErrors(): string[] {
  const listed = (owner: string, errors: Record<string, readonly string[]>) =>
    Object.entries(errors)
      .filter(([method]) => !TESTED_ELSEWHERE.includes(method))
      .flatMap(([method, codes]) => codes.map((code) => `${owner}: ${method}, ${code}`));
  return [...listed("paciente", PATIENT_ERRORS), ...listed("painel", STAFF_ERRORS)].filter((code) => !seen.has(code));
}
