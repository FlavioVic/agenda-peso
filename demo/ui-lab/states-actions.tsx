import { useState } from "react";
import { booking } from "@/content/booking";
import { system } from "@/content/system";
import { Button, Confirm, Disclosure, Notice, Switch } from "@/features/ui";
import { Case, Group, nothing } from "./case";

/** O que age, em todos os estados. */
export function Actions() {
  const [isOn, setOn] = useState(true);
  return (
    <Group title="Agir">
      <Case name="principal">
        <Button>Marcar terça, 17h30</Button>
      </Case>
      <Case name="principal, falta a hora">
        <Button disabled reserve={["Marcar terça, 17h30"]}>
          {booking.time.pickTime}
        </Button>
      </Case>
      <Case name="principal, esperando">
        <Button waiting="Marcando" reserve={["Marcar terça, 17h30"]}>
          Marcar terça, 17h30
        </Button>
      </Case>
      <Case name="secundário, esperando, desligado">
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          <Button look="quiet">Remarcar</Button>
          <Button look="quiet" waiting="Salvando" reserve={["Salvar"]}>
            Salvar
          </Button>
          <Button look="quiet" disabled>
            Avisar
          </Button>
        </div>
      </Case>
      <Case name="texto, perigo, desligado">
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          <Button look="text">Voltar</Button>
          <Button look="text" danger>
            Apagar
          </Button>
          <Button look="text" disabled>
            Sair
          </Button>
        </div>
      </Case>
      <Case name="confirmar no lugar">
        <Confirm
          open="Cancelar"
          question="Cancelar a consulta de terça, 12 de janeiro?"
          confirm="Cancelar a consulta"
          keep="Deixar marcada"
          onConfirm={nothing}
        />
      </Case>
      <Case name="abrir no lugar">
        <Disclosure open="Ler tudo" close="Fechar">
          <p>Suas respostas servem só para a consulta.</p>
        </Disclosure>
      </Case>
      <Case name="alternador: ligado, salvando, desligado">
        <Switch label="Fechar em feriado nacional" isOn={isOn} onChange={setOn} />
        <Switch label="Pedir um código ao entrar" isOn isWaiting onChange={nothing} />
        <Switch label="Não dá para mudar" isOn={false} isOff onChange={nothing} />
      </Case>
      <Case name="aviso">
        <Notice>{system.backOnline}</Notice>
        <Notice tone="alert" action={<Button look="quiet">{system.retry}</Button>}>
          {system.offline}
        </Notice>
      </Case>
    </Group>
  );
}
