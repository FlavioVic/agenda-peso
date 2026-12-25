import { intake as words } from "@/content/intake";
import { Button } from "@/features/ui";
import { questionAt } from "./flow";
import { ToldTable } from "./told-table";
import { noticeOf, type ScreenView, type ViewOptions } from "./views";

/** Tudo o que a pessoa contou, posto na mesa. Tocar numa resposta abre a pergunta e volta para cá. */
export function reviewView({ intake }: ViewOptions): ScreenView {
  const { answers, context, hasChanges, waiting } = intake;
  return {
    title: words.review.title,
    hint: words.review.editable,
    children: (
      <>
        {noticeOf(intake)}
        <ToldTable
          answers={answers}
          context={context}
          onOpen={(screen, meal) => {
            if (screen === "day") intake.setMeal(meal ?? "morning");
            intake.open(questionAt(screen, 1, true));
          }}
        />
      </>
    ),
    onSubmit: () => (hasChanges ? void intake.send() : intake.exit()),
    action: (
      <Button type="submit" wide waiting={waiting === "send" ? words.sending : null}>
        {hasChanges ? words.review.send : words.review.unchanged}
      </Button>
    ),
  };
}
