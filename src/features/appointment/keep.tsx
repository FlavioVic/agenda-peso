import { appointment as words } from "@/content/appointment";
import { system } from "@/content/system";
import { Button, ButtonLink } from "@/features/ui";
import styles from "./appointment.module.css";
import type { Visit } from "./use-appointment";

/** Nasce atrás da ação presa: sem isto, quem tocou em copiar não veria nada acontecer. */
const bringIntoView = (written: HTMLElement | null) => written?.scrollIntoView({ block: "nearest" });

/** O que a pessoa leva daqui. O lugar de cada um já existe enquanto o link não chega. */
export function Keep({ visit }: { visit: Visit }) {
  const { link } = visit;
  const { saveToWhatsapp, copy, share } = words.link;
  if (link.hasFailed)
    return (
      <Button look="text" onClick={() => void link.fetchLink()}>
        {system.retry}
      </Button>
    );
  return (
    <>
      <div className={styles.row}>
        <Button look="text" disabled={!link.own} onClick={visit.copyLink}>
          {copy}
        </Button>
        {link.toWhatsapp ? (
          <ButtonLink look="text" href={link.toWhatsapp} target="_blank">
            {saveToWhatsapp}
          </ButtonLink>
        ) : (
          <Button look="text" disabled>
            {saveToWhatsapp}
          </Button>
        )}
        {link.canShare && (
          <Button look="text" disabled={!link.own} onClick={() => void link.share()}>
            {share}
          </Button>
        )}
      </div>
      {link.copy === "by_hand" && (
        <p ref={bringIntoView} className={styles.link}>
          {link.own}
        </p>
      )}
    </>
  );
}
