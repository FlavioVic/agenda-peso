"use client";

import { useEffect, useState } from "react";
import { signIn } from "@/content/sign-in";
import { settings } from "@/content/settings";
import { system } from "@/content/system";
import { paths, useNavigation } from "@/features/shell";
import { Stage } from "@/features/stage";
import { Button, focusFirstProblem, HomeLink, Screen, Stack, TextField } from "@/features/ui";
import { useFirstAccess } from "./use-first-access";

const words = signIn.first;
const { fields } = settings.practice;

/** A primeira vez que alguém abre o consultório. Dali se vai direto para os horários, que ainda estão todos fechados. */
export function FirstAccessScreen() {
  const { step, written, write, problems, submit, back, isSending, isIn } = useFirstAccess();
  const navigation = useNavigation();
  const [isShown, setShown] = useState(false);

  useEffect(() => {
    if (isIn) navigation.replace(paths.settings);
  }, [isIn, navigation]);
  useEffect(() => {
    if (Object.keys(problems).length > 0) focusFirstProblem();
  }, [problems]);

  const isSecret = step === "secret";
  const { word, name } = isShown ? signIn.hide : signIn.show;
  return (
    <Stage state={{ scene: "sign-in", minutes: 420 }}>
      <Screen
        id={`first-access-${step}`}
        hasField
        exit={<HomeLink />}
        title={isSecret ? words.title : words.who}
        hint={isSecret ? words.hint : words.whoHint}
        onSubmit={() => void submit()}
        back={
          isSecret ? undefined : (
            <Button look="text" onClick={back}>
              {signIn.recover.back}
            </Button>
          )
        }
        action={
          <Button
            type="submit"
            wide
            waiting={isSending || isIn ? words.submitting : null}
            reserve={[words.submit, words.submitting]}
          >
            {isSecret ? words.next : words.submit}
          </Button>
        }
      >
        {isSecret ? (
          <Stack key="secret" gap="tight">
            <TextField
              label={words.setupCode}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={written.setupCode}
              onChange={write("setupCode")}
              problem={problems.setupCode ?? null}
            />
            {/* O gerenciador de senhas guarda um par. Aqui só existe uma conta, e o nome dela é o do produto. */}
            <input autoComplete="username" value={system.productName} readOnly tabIndex={-1} hidden />
            <TextField
              type={isShown ? "text" : "password"}
              label={words.password}
              hint={signIn.recover.nextHint}
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              value={written.password}
              onChange={write("password")}
              problem={problems.password ?? null}
              aside={
                <Button look="text" aria-label={name} reserve={[signIn.hide.word]} onClick={() => setShown(!isShown)}>
                  {word}
                </Button>
              }
            />
          </Stack>
        ) : (
          <Stack key="person" gap="tight">
            <TextField
              label={fields.professionalName}
              autoComplete="name"
              value={written.professionalName}
              onChange={write("professionalName")}
              problem={problems.professionalName ?? null}
            />
            <TextField
              label={fields.professionalCrn}
              autoComplete="off"
              value={written.professionalCrn}
              onChange={write("professionalCrn")}
              problem={problems.professionalCrn ?? null}
            />
            <TextField
              label={fields.city}
              autoComplete="address-level2"
              value={written.city}
              onChange={write("city")}
              problem={problems.city ?? null}
            />
            <TextField
              label={fields.privacyContact}
              hint={words.contactHint}
              autoComplete="email"
              value={written.privacyContact}
              onChange={write("privacyContact")}
              problem={problems.privacyContact ?? null}
            />
          </Stack>
        )}
      </Screen>
    </Stage>
  );
}
