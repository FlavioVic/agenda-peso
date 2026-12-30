"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { PatientListItem, ScreenProps } from "@/application/contracts";
import { capitalize, longSlot } from "@/content/format";
import { patients as words } from "@/content/patients";
import { formatPhone } from "@/domain/patient/phone";
import { Link, paths, useNavigation } from "@/features/shell";
import { Page } from "@/features/staff/shell";
import { ChooseOne, SearchField } from "@/features/ui";
import { classes } from "@/features/ui/classes";
import { findPatients, isWithoutReturn, matchPieces } from "./find-patients";
import { InviteBack } from "./invite-back";
import styles from "./patients.module.css";

type Shown = "everyone" | "without_return";

/** Todo mundo numa lista só, na ordem em que vão entrar pela porta. Escreve-se um pedaço do nome e Enter abre. */
export function PatientsScreen({ initial }: ScreenProps<"PatientsScreen">) {
  const navigation = useNavigation();
  const [query, setQuery] = useState("");
  const search = useRef<HTMLFormElement>(null);
  // Com duzentos nomes, a letra aparece antes de a lista se refazer.
  const settled = useDeferredValue(query);
  const [shown, setShown] = useState<Shown>("everyone");
  const withoutReturn = useMemo(() => initial.filter(isWithoutReturn), [initial]);
  const among = shown === "everyone" ? initial : withoutReturn;
  const found = useMemo(() => findPatients(among, settled), [among, settled]);
  const isSearching = settled.trim() !== "";

  useEffect(() => {
    // Com teclado de verdade, a página abre pronta para escrever. No celular, o teclado cobriria a lista.
    if (matchMedia("(pointer: fine)").matches) search.current?.querySelector("input")?.focus({ preventScroll: true });
  }, []);

  if (initial.length === 0) {
    return (
      <Page id="patients" title={words.title}>
        <p className={styles.nobody}>{words.empty}</p>
      </Page>
    );
  }

  const open = () => {
    // A lista adiada pode estar uma letra atrás do que foi escrito.
    const [first] = findPatients(among, query);
    if (query.trim() && first) navigation.push(paths.patient(first.id));
  };

  return (
    <Page id="patients" title={words.title}>
      <form
        ref={search}
        className={styles.search}
        onSubmit={(event) => {
          event.preventDefault();
          open();
        }}
      >
        <SearchField
          label={words.search}
          hideLabel
          example={words.search}
          clear={words.clearSearch}
          value={query}
          onChange={setQuery}
          enterKeyHint="go"
        />
        <p role="status" className={styles.amount}>
          {words.amount(found.length)}
        </p>
      </form>
      {(withoutReturn.length > 0 || shown !== "everyone") && (
        <div className={styles.shown}>
          <ChooseOne
            legend={words.show}
            layout="row"
            options={[
              { id: "everyone", label: words.everyone },
              { id: "without_return", label: words.withoutReturn(withoutReturn.length) },
            ]}
            value={shown}
            onChange={setShown}
          />
        </div>
      )}
      {found.length === 0 ? (
        <p className={styles.nobody}>{isSearching ? words.notFound(settled.trim()) : words.nobodyWithoutReturn}</p>
      ) : (
        <ul className={styles.list}>
          {found.map((patient, index) => (
            <PatientLine
              key={patient.id}
              patient={patient}
              query={isSearching ? settled : ""}
              isFirst={isSearching && index === 0}
              canCall={shown === "without_return"}
            />
          ))}
        </ul>
      )}
    </Page>
  );
}

interface PatientLineProps {
  patient: PatientListItem;
  query: string;
  /** É a que o Enter abre. */
  isFirst: boolean;
  /** Está olhando quem não tem retorno: dali mesmo se chama. */
  canCall: boolean;
}

function PatientLine({ patient, query, isFirst, canCall }: PatientLineProps) {
  const { id, name, phone, next, lastVisit } = patient;
  return (
    <li className={classes(styles.line, isFirst && styles.first)}>
      <Link to={paths.patient(id)} className={styles.name}>
        {matchPieces(name, query).map(({ text, isMatch }, index) =>
          isMatch ? <b key={index}>{text}</b> : <span key={index}>{text}</span>,
        )}
      </Link>
      {next && (
        <span className={styles.next}>
          <span className={styles.unseen}>{words.next(next)}</span>
          <span aria-hidden="true">{capitalize(longSlot(next))}</span>
        </span>
      )}
      {(!next || lastVisit) && (
        <span className={styles.last}>{lastVisit ? words.lastVisit(lastVisit) : words.neverCame}</span>
      )}
      <span className={styles.phone}>{formatPhone(phone)}</span>
      {canCall && <InviteBack patient={patient} inLine />}
    </li>
  );
}
