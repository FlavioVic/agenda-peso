/** Só o que faz parte de um número, com vírgula no lugar do ponto. Quem julga se ele serve é o domínio. */
export function cleanNumber(typed: string, decimals: number) {
  const [whole = "", ...rest] = typed
    .replace(/\./g, ",")
    .replace(/[^\d,]/g, "")
    .split(",");
  return rest.length > 0 && decimals > 0 ? `${whole},${rest.join("").slice(0, decimals)}` : whole;
}
