import { parsePhone } from "./phone";

const MAX_LENGTH = 120;

/** Controle e formatação: quebra de linha, espaço de largura zero, marca de direção. */
const INVISIBLE = /[\p{Cc}\p{Cf}]/gu;

/** O nome limpo, do jeito que a pessoa escreveu. Nulo quando não sobra uma letra ou passa de 120. */
export function parseName(typed: string): string | null {
  const name = typed.normalize("NFC").replace(/\s+/g, " ").replace(INVISIBLE, "").trim();
  return /\p{L}/u.test(name) && name.length <= MAX_LENGTH ? name : null;
}

/** Quem marca sozinho escreve nome e sobrenome. No painel, só o primeiro nome basta. */
export const isFullName = (name: string) => foldText(name).split(" ").length > 1;

export const firstName = (name: string) => name.split(" ", 1)[0] ?? name;

/** Sem acento, sem caixa, sem pontuação e sem o que não aparece: "D'Ávila" e "davila" ficam iguais. */
export const foldText = (text: string) =>
  text
    // O ™ sai antes da normalização, que o trocaria pelas letras "TM".
    .replace(/['’`™]/g, "")
    .normalize("NFKD")
    .replace(/[\p{M}\p{Cf}]/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Mesmo nome no mesmo WhatsApp é o mesmo cadastro. A busca do painel lê esta mesma chave. */
export const patientKey = (name: string, phone: string) => `${phone} ${foldText(name)}`;

/** O que procurar dentro da chave: só os dígitos quando a pessoa digitou um telefone, ou um pedaço dele. */
export function searchText(query: string) {
  const folded = foldText(query);
  if (!/^[\d ]+$/.test(folded)) return folded;
  return parsePhone(query) ?? folded.replaceAll(" ", "");
}
