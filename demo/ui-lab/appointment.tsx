import { useState } from "react";
import { appointment } from "@/content/appointment";
import { BackIcon, CalendarIcon, WhatsAppIcon } from "@/design";
import { Stage } from "@/features/stage";
import { Button, ButtonLink, Confirm, Notice, Screen, Stack } from "@/features/ui";

const slot = { day: "2027-01-12", start: 1050 };

export function AppointmentSheet() {
  const [isCopied, setCopied] = useState(false);
  const { link, reschedule, cancel, answers } = appointment;
  return (
    <Stage state={{ scene: "booking", minutes: slot.start }}>
      <Screen
        id="appointment"
        title={appointment.when(slot)}
        hint={`${appointment.withWhom("Marina Prado")}. ${appointment.type("first", "in_person")}.`}
        action={<Button wide>{answers.start}</Button>}
      >
        <Stack gap="tight">
          <ButtonLink look="quiet" href="https://wa.me/" icon={<WhatsAppIcon size="1.25rem" />}>
            {link.saveToWhatsapp}
          </ButtonLink>
          <Button look="quiet" icon={<CalendarIcon size="1.25rem" />}>
            {link.addToCalendar}
          </Button>
          <Button look="quiet" reserve={[link.copy, link.copied]} onClick={() => setCopied(!isCopied)}>
            {isCopied ? link.copied : link.copy}
          </Button>
          <Button look="quiet">{reschedule.open}</Button>
          <Confirm
            open={cancel.open}
            question={cancel.question("Ana", slot)}
            confirm={cancel.confirm}
            keep={cancel.keep}
            onConfirm={() => {}}
          />
          <Notice>{appointment.changeUntil({ day: "2027-01-11", start: 1050 })}</Notice>
          <Button look="text" icon={<BackIcon size="1.25rem" />}>
            Voltar
          </Button>
        </Stack>
      </Screen>
    </Stage>
  );
}
