"use client";

import { useState } from "react";
import { security } from "@/content/settings";
import { useNavigation } from "@/features/shell";
import { Done } from "@/features/staff/visit/done";
import { RecoveryCodes } from "./recovery-codes";
import styles from "./settings.module.css";
import { TurnOff } from "./turn-off";
import { TurnOn } from "./turn-on";

const words = security.totp;

/**
 * Os códigos só aparecem uma vez, e ligar troca o cookie: o Next refaz a tela com eles ainda por guardar. Aqui fora
 * eles sobrevivem, e quem os apaga é "Já guardei".
 */
let unsaved: string[] | null = null;

interface SecondFactorProps {
  isOn: boolean;
  /** A instalação não abre mais nada sem ele. */
  isRequired?: boolean;
  onSwitch: (isOn: boolean) => void;
}

export function SecondFactor({ isOn, isRequired = false, onSwitch }: SecondFactorProps) {
  const navigation = useNavigation();
  const [codes, setCodes] = useState(() => unsaved);
  const [done, setDone] = useState<string | null>(null);

  const finish = () => {
    unsaved = null;
    setCodes(null);
    setDone(words.done);
    if (isRequired) navigation.refresh();
  };

  return (
    <div className={styles.topic}>
      <h3 className={styles.name}>{words.heading}</h3>
      {codes ? (
        <RecoveryCodes codes={codes} onDone={finish} />
      ) : (
        <>
          {done ? <Done key={done}>{done}</Done> : <p className={styles.soft}>{isOn ? words.on : words.off}</p>}
          {isOn ? (
            <TurnOff
              onDone={() => {
                setDone(words.turnedOff);
                onSwitch(false);
                // Onde o código é obrigatório, desligar fecha o resto do painel: a página precisa saber.
                navigation.refresh();
              }}
            />
          ) : (
            <TurnOn
              onDone={(recoveryCodes) => {
                unsaved = recoveryCodes;
                setCodes(recoveryCodes);
                onSwitch(true);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
