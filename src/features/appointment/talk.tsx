import type { ReactNode } from "react";
import { appointment as words } from "@/content/appointment";
import { whatsappUrl } from "@/domain/notices/whatsapp";
import { ButtonLink } from "@/features/ui";

interface TalkProps {
  phone: string | null;
  /** Já escrita na conversa que se abre; quem manda é a pessoa. */
  message?: string;
  look?: "main" | "quiet";
}

/** A saída que nunca falta. Sem número do consultório, não há botão que leve a lugar nenhum. */
export const Talk = ({ phone, message, look = "quiet" }: TalkProps): ReactNode =>
  phone && (
    <ButtonLink look={look} wide={look === "main"} href={whatsappUrl(phone, message)} target="_blank">
      {words.talk}
    </ButtonLink>
  );
