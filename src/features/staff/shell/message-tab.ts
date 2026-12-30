/**
 * A aba do WhatsApp nasce no próprio toque: depois da espera pelo servidor, o navegador já a trataria como propaganda.
 * Se ele a barrar mesmo assim, a mensagem aparece na tela para copiar.
 */
export function openMessageTab() {
  const tab = window.open("about:blank", "_blank");
  return {
    isBlocked: tab === null,
    close: () => tab?.close(),
    go(url: string) {
      if (!tab) return;
      tab.opener = null;
      tab.location.replace(url);
    },
  };
}
