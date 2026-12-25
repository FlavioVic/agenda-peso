const SWEPT = "agenda-peso:sol";

/** Verdadeiro uma vez por aparelho: perguntar já conta como ter visto o sol correr. */
export function isFirstVisit(): boolean {
  try {
    if (localStorage.getItem(SWEPT)) return false;
    localStorage.setItem(SWEPT, "1");
    return true;
  } catch {
    // Navegação privada pode negar o armazenamento. Sem memória, a mesa abre direto na hora.
    return false;
  }
}
