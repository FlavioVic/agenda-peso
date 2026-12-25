/** `false` quando o navegador não deixa: sem permissão, janela sem foco, navegador de dentro de outro aplicativo. */
export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
