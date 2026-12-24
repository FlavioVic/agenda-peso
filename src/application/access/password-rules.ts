const MIN_LETTERS = 15;
const MAX_LETTERS = 128;
/** O que qualquer pessoa tentaria primeiro neste sistema. */
const OBVIOUS = ["agendapeso", "nutri"];

/** Só tamanho e obviedade. Exigir símbolo e número leva a senha curta e previsível. */
export function isAcceptablePassword(password: string): boolean {
  const letters = [...password.normalize("NFKC")].length;
  if (letters < MIN_LETTERS || letters > MAX_LETTERS) return false;
  if (/(.)\1{3}/su.test(password.normalize("NFC"))) return false;
  const plain = password
    .normalize("NFD")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]/g, "");
  return !OBVIOUS.some((word) => plain.includes(word));
}
