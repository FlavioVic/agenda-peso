/** Os 67 códigos nacionais em uso no plano de numeração brasileiro. */
const AREA_CODES = new Set(
  (
    "11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 " +
    "61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99"
  ).split(" "),
);

/** Celular tem 9 dígitos e começa com 9. Fixo tem 8 e começa de 2 a 5, e também recebe WhatsApp. */
const LOCAL_NUMBER = /^(9\d{8}|[2-5]\d{7})$/;

const LONGEST = 11;
const COUNTRY = "55";

const digitsOf = (text: string) => text.replace(/\D/g, "").replace(/^0+/, "");
const isComplete = (digits: string) => AREA_CODES.has(digits.slice(0, 2)) && LOCAL_NUMBER.test(digits.slice(2));
const withoutCountry = (digits: string) =>
  digits.length > LONGEST && digits.startsWith(COUNTRY) ? digits.slice(COUNTRY.length) : digits;

/**
 * DDD e número, só dígitos, como ficam guardados. Nulo quando não é um número brasileiro completo.
 *
 * 55 é o país e é também o DDD de Santa Maria. "55 99234-5678" com um dígito a mais seria um fixo do Maranhão, e o link
 * da consulta iria para outra pessoa: sem o "+" na frente, na dúvida, não é número nenhum.
 */
export function parsePhone(typed: string): string | null {
  const digits = digitsOf(typed);
  const saysCountry = /^\s*(\+|00)/.test(typed);
  if (saysCountry && !digits.startsWith(COUNTRY)) return null;
  const isAmbiguous = digits.length === LONGEST + 1 && isComplete(digits.slice(0, LONGEST));
  if (isAmbiguous && !saysCountry) return null;
  const national = withoutCountry(digits);
  return isComplete(national) ? national : null;
}

/**
 * O que fica no campo enquanto se escreve. O 55 e o zero que vêm num número colado saem; o dígito a mais depois de um
 * número que já estava completo é só um dígito a mais.
 */
export function cleanPhone(text: string, before = ""): string {
  const digits = digitsOf(text);
  const isOneTooMany = isComplete(before) && digits.length === before.length + 1;
  return (isOneTooMany ? digits : withoutCountry(digits)).slice(0, LONGEST);
}

/** Como o número inteiro aparece. Enquanto é escrito, quem mostra é a máscara do campo. */
export const formatPhone = (phone: string) => `(${phone.slice(0, 2)}) ${phone.slice(2, -4)}-${phone.slice(-4)}`;

export const lastFourDigits = (phone: string) => phone.slice(-4);

/**
 * Como o WhatsApp escreve o número: só dígitos, com o 55 na frente. Conta antiga de vários DDDs ainda vem sem o nono
 * dígito, e sem ele o cadastro não seria encontrado.
 */
export function parseWhatsappPhone(id: string): string | null {
  const national = /^55(\d{10,11})$/.exec(id)?.[1];
  if (!national) return null;
  const isOldMobile = national.length === LONGEST - 1 && /[6-9]/.test(national.charAt(2));
  return parsePhone(isOldMobile ? `${national.slice(0, 2)}9${national.slice(2)}` : national);
}
