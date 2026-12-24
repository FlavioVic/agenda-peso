/** Os 67 códigos nacionais em uso no plano de numeração brasileiro. */
const AREA_CODES = new Set(
  (
    "11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 " +
    "61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99"
  ).split(" "),
);

/** Celular tem 9 dígitos e começa com 9. Fixo tem 8 e começa de 2 a 5, e também recebe WhatsApp. */
const LOCAL_NUMBER = /^(9\d{8}|[2-5]\d{7})$/;

/** DDD e número, só dígitos, como ficam guardados. Nulo quando não é um número brasileiro completo. */
export function parsePhone(typed: string): string | null {
  const digits = typed.replace(/\D/g, "").replace(/^0+/, "");
  const isAbroad = typed.trim().startsWith("+") && !digits.startsWith("55");
  const national = digits.length > 11 && digits.startsWith("55") ? digits.slice(2) : digits;
  const isValid = !isAbroad && AREA_CODES.has(national.slice(0, 2)) && LOCAL_NUMBER.test(national.slice(2));
  return isValid ? national : null;
}

export const formatPhone = (phone: string) => `(${phone.slice(0, 2)}) ${phone.slice(2, -4)}-${phone.slice(-4)}`;

export const lastFourDigits = (phone: string) => phone.slice(-4);
