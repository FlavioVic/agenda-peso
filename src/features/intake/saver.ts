import type { Answers, DraftInput, IntakeState, PatientError, PatientGateway, Result } from "@/application/contracts";
import { fail } from "@/domain/result";

type Draft = Pick<DraftInput, "answers" | "screenId">;
type Refusal = PatientError<"intake" | "saveDraft" | "submitIntake">;

interface SaverListener {
  /** `waiting`: não chegou, e ele tenta de novo sozinho. */
  onStatus: (status: "saved" | "waiting") => void;
  /** Outro aparelho gravou. Quem conhece a tela junta as duas partes e devolve o que passa a valer. */
  onOther: (common: Answers, theirs: Answers) => Draft;
  onRefused: (code: Refusal) => void;
}

export const PAUSE = 600;
const RETRIES = [2_000, 5_000, 15_000, 30_000];
const isEqual = (a: Answers, b: Answers) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const sorted = (answers: Answers) => Object.entries(answers).sort(([a], [b]) => (a < b ? -1 : 1));

type Gateway = Pick<PatientGateway, "intake" | "saveDraft" | "submitIntake">;

/** Guarda as respostas sozinho: espera a pessoa parar, manda um envio por vez e não perde nada sem internet. */
export class Saver {
  private pending: Draft | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<boolean> | null = null;
  private failures = 0;
  private revision: number;
  /** O que o servidor tinha da última vez que os dois concordaram. */
  private common: Answers;

  private listener: SaverListener | null = null;

  constructor(
    private readonly gateway: Gateway,
    start: Pick<IntakeState, "answers" | "revision">,
  ) {
    this.revision = start.revision;
    this.common = start.answers;
  }

  listen(listener: SaverListener): void {
    this.listener = listener;
  }

  change(draft: Draft): void {
    this.pending = draft;
    this.schedule(PAUSE);
  }

  /** Grava já o que falta. `false` quando não chegou. */
  flush(): Promise<boolean> {
    clearTimeout(this.timer);
    this.running ??= this.drain().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  /** Manda para o nutricionista. Sem rede, lança, e o que faltava salvar volta para a fila. */
  async send(answers: Answers): Promise<Result<unknown, Refusal>> {
    clearTimeout(this.timer);
    await this.running;
    const unsaved = this.pending;
    this.pending = null;
    try {
      const sent = await this.submit(answers);
      if (!sent.ok) this.pending ??= unsaved;
      return sent;
    } catch (error) {
      this.pending ??= unsaved;
      if (this.pending) this.retry();
      throw error;
    }
  }

  private async submit(answers: Answers): Promise<Result<unknown, Refusal>> {
    for (;;) {
      const sent = await this.gateway.submitIntake({ answers, revision: this.revision });
      if (sent.ok) this.common = answers;
      if (sent.ok || sent.error !== "conflict") return sent;
      const caughtUp = await this.catchUp();
      if (!caughtUp.ok) return caughtUp;
      // Só o número estava atrás: as respostas são as mesmas, e ninguém precisa conferir nada.
      if (!caughtUp.value) continue;
      this.schedule(PAUSE);
      return fail("conflict");
    }
  }

  stop(): void {
    clearTimeout(this.timer);
  }

  private schedule(delay: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), delay);
  }

  private retry(): void {
    this.schedule(RETRIES[Math.min(this.failures++, RETRIES.length - 1)]!);
  }

  private async drain(): Promise<boolean> {
    while (this.pending) {
      const draft = this.pending;
      this.pending = null;
      try {
        if (!(await this.save(draft))) return false;
      } catch {
        this.pending ??= draft;
        this.listener?.onStatus("waiting");
        this.retry();
        return false;
      }
    }
    return true;
  }

  private async save(draft: Draft): Promise<boolean> {
    const saved = await this.gateway.saveDraft({ ...draft, revision: this.revision });
    if (saved.ok) {
      this.revision = saved.value.revision;
      this.common = draft.answers;
      this.failures = 0;
      this.listener?.onStatus("saved");
      return true;
    }
    if (saved.error === "conflict") {
      const caughtUp = await this.catchUp();
      if (caughtUp.ok) {
        if (!caughtUp.value) this.pending ??= draft;
        return true;
      }
      this.listener?.onRefused(caughtUp.error);
      return false;
    }
    this.listener?.onRefused(saved.error);
    return false;
  }

  /** Busca o que o outro aparelho gravou. `true` quando havia resposta diferente, e aí já junta. */
  private async catchUp(): Promise<Result<boolean, PatientError<"intake">>> {
    const fresh = await this.gateway.intake();
    if (!fresh.ok) return fresh;
    const { answers, revision } = fresh.value;
    const { common } = this;
    this.revision = revision;
    this.common = answers;
    if (isEqual(common, answers)) return { ok: true, value: false };
    this.pending = this.listener?.onOther(common, answers) ?? null;
    return { ok: true, value: true };
  }
}
