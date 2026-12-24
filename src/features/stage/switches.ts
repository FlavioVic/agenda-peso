/**
 * Chaves para testar e fotografar, só em desenvolvimento. `?stage=full` segura a qualidade em máquina sem placa de
 * vídeo; `?stage=still` tira o movimento e mostra cada estado já parado. No `build` esta função devolve `null` e some.
 */
export function stageSwitch(): "full" | "still" | null {
  if (process.env.NODE_ENV === "production" || typeof location === "undefined") return null;
  const value = /[?&]stage=(full|still)\b/.exec(location.href)?.[1];
  return value === "full" || value === "still" ? value : null;
}
