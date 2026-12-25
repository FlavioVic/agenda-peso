import type { NoticeView } from "@/application/contracts";
import type { NoticeUrgency } from "@/domain/notices/types";

export interface NoticeGroup {
  urgency: NoticeUrgency;
  items: NoticeView[];
}

/** O servidor já mandou na ordem: aqui só se separa onde a urgência muda. */
export function groupNotices(notices: readonly NoticeView[]): NoticeGroup[] {
  const groups: NoticeGroup[] = [];
  for (const notice of notices) {
    const last = groups.at(-1);
    if (last?.urgency === notice.urgency) last.items.push(notice);
    else groups.push({ urgency: notice.urgency, items: [notice] });
  }
  return groups;
}

export const isDue = ({ urgency }: NoticeView) => urgency !== "later";

/**
 * De quem é a vez: quem a pessoa escolheu ou o primeiro que vence. O que é para depois só entra quando alguém o escolhe,
 * para ninguém mandar cedo demais só por estar com a mão no botão.
 */
export const turnOf = (notices: readonly NoticeView[], chosenId: string | null): NoticeView | null =>
  notices.find(({ id }) => id === chosenId) ?? notices.find(isDue) ?? null;
