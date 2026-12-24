import { useState } from "react";
import { intake, intakeFields, intakeOptions, intakeScreens } from "@/content/intake";
import { BackIcon } from "@/design";
import { Stage } from "@/features/stage";
import { Button, ChooseOne, Screen, type Direction } from "@/features/ui";

const STEPS = ["takesMedication", "allergy", "sexAtBirth"] as const;
const TITLES = [intakeScreens.medication, intakeScreens.allergy, intakeScreens.birth];

/** A mesma tela trocando de pergunta: é aqui que se olha o texto saindo, o foco e o toque repetido. */
export function WalkSheet() {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<Direction>("forward");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const id = STEPS[step] ?? "allergy";
  const text = TITLES[step] ?? intakeScreens.allergy;
  const go = (to: Direction) => {
    setDirection(to);
    setStep((step + (to === "forward" ? 1 : STEPS.length - 1)) % STEPS.length);
  };
  return (
    <Stage state={{ scene: "booking", minutes: 480 + step * 240, direction }}>
      <Screen
        id={id}
        direction={direction}
        title={text.title}
        hint={text.hint}
        progress={intake.progress(step + 1, STEPS.length)}
        back={
          <Button look="text" icon={<BackIcon size="1.25rem" />} onClick={() => go("back")}>
            {intake.back}
          </Button>
        }
        leave={<Button look="text">{intake.leave.open}</Button>}
        action={<Button onClick={() => go("forward")}>{answers[id] ? intake.next : intake.discuss}</Button>}
      >
        <ChooseOne
          legend={intakeFields[id].label}
          options={Object.entries(intakeOptions[id]).map(([option, label]) => ({ id: option, label }))}
          value={answers[id] ?? null}
          onChange={(option) => setAnswers({ ...answers, [id]: option })}
        />
      </Screen>
    </Stage>
  );
}
