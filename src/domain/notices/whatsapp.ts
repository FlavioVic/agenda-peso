/**
 * Abre a conversa com o texto já escrito; quem envia é a pessoa. `encodeURIComponent` e não `URLSearchParams`:
 * o segundo troca espaço por "+", e o "+" aparece na mensagem.
 */
export const whatsappUrl = (phone: string, text = "") =>
  `https://wa.me/55${phone}${text && `?text=${encodeURIComponent(text)}`}`;
