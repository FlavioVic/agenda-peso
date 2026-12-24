import { consent, fullConsent } from "@/content/consent";
import { intake } from "@/content/intake";
import { Button } from "@/features/ui";
import styles from "./booking.module.css";
import type { ScreenView } from "./time-view";
import type { Booking } from "./use-booking";

/** "Como usamos seus dados", inteiro, antes de a pessoa dar o nome. Voltar traz o que ela já escreveu. */
export const privacyView = ({ options, back }: Booking): ScreenView => ({
  title: consent.fullTitle,
  onSubmit: back,
  children: (
    <div className={styles.reading}>
      {fullConsent(options.responsible).map(({ title, body }) => (
        <p key={title}>
          <strong>{title}</strong> {body}
        </p>
      ))}
    </div>
  ),
  action: (
    <Button wide type="submit">
      {intake.back}
    </Button>
  ),
});
