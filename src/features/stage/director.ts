import { Answers } from "./answers";
import { hasWholeDay, keyPosition, layerPath, nearestKey, orEmpty, posterKey, sceneInfo } from "./catalog";
import { AT_REST, type Look } from "./change";
import { Day } from "./day";
import type { Orientation } from "./framing";
import { daylight, hourPosition, LAMP_AT, SUNSET } from "./light";
import { openingTime, settle, Wind } from "./motion";
import {
  emptyFor,
  flameAt,
  flickering,
  keepNear,
  kindOf,
  lacks,
  load,
  moodLevel,
  placeFor,
  type Placed,
} from "./placed";
import type { Shelf } from "./shelf";
import { type BakeSlots, type CellPatch, other, type SceneSlot, type Shot, type Side } from "./shot";
import { Swap } from "./swap";
import type { StageState } from "./types";

interface DirectorOptions {
  shelf: Pick<Shelf, "put" | "has" | "failed" | "fetch">;
  shrink: (slot: SceneSlot) => void;
  /** Fixa os objetos das respostas na versão sem eles, para liberar o lugar da outra. */
  bake: (cells: readonly CellPatch[], into: BakeSlots) => void;
}

export interface Frame {
  shot: Shot | null;
  /** Falso quando o próximo quadro seria igual a este. */
  moving: boolean;
}

const [QUICK, KINDLE, BLOW, SETTLE] = [1000, 240, 180, 900];

/** Decide o que cada quadro mostra. Não toca em tela, em rede nem em relógio: recebe a hora e devolve um `Shot`. */
export class Director {
  /** Sem movimento: preferência da pessoa, aparelho lento ou teste. */
  calm = false;

  private wanted: StageState | null = null;
  private next: StageState | null = null;
  private table: Placed | null = null;
  private change: Swap | null = null;
  private last = 0;
  private lastChange = -QUICK;
  private sweepUntil = 0;
  private settleFrom = -SETTLE;
  private smallOf = "";
  private readonly day = new Day();
  private readonly wind = new Wind();
  private readonly answers = new Answers();
  private readonly stock = {
    load: (place: Placed) => load(this.options.shelf, this.orientation, place),
    lacks: (place: Placed) => lacks(this.options.shelf, this.orientation, place),
  };

  constructor(
    private readonly orientation: Orientation,
    private readonly options: DirectorOptions,
  ) {}

  /** A primeira cena abre na hora do pôster e o sol corre até a hora pedida, se a folha chegar até `deadline`. */
  sweep(deadline: number): void {
    this.sweepUntil = deadline;
  }

  show(asked: StageState, next: StageState | null, now: number): void {
    const before = this.wanted;
    const state = orEmpty(asked);
    this.next = next && orEmpty(next);
    if (before && JSON.stringify(before) === JSON.stringify(state)) return;
    this.wanted = state;
    this.wind.blow(now);
    const place = this.change?.to.scene === state.scene ? this.change.to : this.table;
    if (place?.scene !== state.scene) return;
    if (moodLevel(state) !== place.mood.target) place.mood.to(moodLevel(state), now, this.calm ? 0 : 700);
    if (state.play === "blow-out") place.flame.to(0, now, this.calm ? 0 : BLOW);
  }

  /** A pessoa tocou na tela: a varredura de abertura para e a mesa dissolve na luz da hora. */
  touch(now: number): void {
    if (!this.sweepUntil) return;
    this.sweepUntil = 0;
    const { table, wanted, change } = this;
    if (table && wanted && !change && this.day.moving(now)) this.dissolve(table, wanted, now);
  }

  frame(now: number): Frame {
    const step = Math.max(0, now - this.last);
    this.last = now;
    const { wanted } = this;
    if (!wanted) return { shot: null, moving: false };
    if (!this.table) this.enter(wanted, now);
    this.advance(wanted, step, now);
    if (this.table && !this.change) this.tend(this.table, wanted, now);
    if (!this.table) return { shot: null, moving: false };
    return { shot: this.compose(this.table, now), moving: this.moving(this.table, now) };
  }

  // ---- entrar e trocar ----

  private enter(wanted: StageState, now: number): void {
    const info = sceneInfo(wanted.scene);
    const opening = info && hasWholeDay(info) && this.sweepUntil > now && !this.calm;
    // A folha de horas vem junto: sem ela em dois segundos, o sol não corre.
    if (opening) void this.options.shelf.fetch(layerPath(wanted.scene, this.orientation, "sheet"));
    const place = placeFor(wanted, { key: opening ? posterKey(info) : null, slot: 0, keySlot: 0 });
    if (!place) return;
    const { shelf } = this.options;
    const candle = place.info.glow && layerPath(place.scene, this.orientation, "glow");
    if (candle) shelf.put("extra", candle);
    if (this.stock.load(place)) {
      if (candle && !shelf.has("extra", candle) && !shelf.failed(candle)) return;
      // O pôster já mostra a vela acesa: a mesa entra por cima dele com a mesma luz.
      if (candle && shelf.has("extra", candle) && wanted.play !== "blow-out") place.flame.to(1, now, 0);
      this.land(place, now);
    } else if (this.stock.lacks(place)) {
      const empty = emptyFor(place, { slot: 1, keySlot: 1 });
      if (empty && this.stock.load(empty)) this.land(empty, now);
    }
  }

  private land(place: Placed, now: number): void {
    this.table = place;
    this.change = null;
    this.answers.clear();
    if (hasWholeDay(place.info)) this.day.land(keyPosition(place.key), place.keySlot);
    else if (place.scene !== "empty") keepNear(this.options.shelf, this.orientation, { scene: "empty", minutes: 0 });
    // Os objetos das respostas ocupam o lugar da próxima mesa: ela espera ao lado, ainda comprimida.
    if (place.info.cells && this.next) keepNear(this.options.shelf, this.orientation, this.next);
    if (this.wanted?.scene === place.scene && this.wanted.play === "settle") this.settleFrom = now;
  }

  /** A mesa já mostra o que foi pedido? Na cena do dia inteiro a hora não conta: quem cuida dela é o sol. */
  private shows(place: Placed, wanted: StageState): boolean {
    if (place.scene !== wanted.scene) return false;
    if (hasWholeDay(place.info) && !this.calm) return true;
    return place.key === nearestKey(place.info, wanted.minutes);
  }

  private begin(from: Placed, wanted: StageState, now: number): void {
    const { shelf } = this.options;
    // Outra hora da mesma mesa: ambiente e altura já estão lá, e só o sol é aberto de novo.
    const slot = from.scene === wanted.scene ? from.slot : other(from.slot);
    const to = placeFor(wanted, { slot, keySlot: other(from.keySlot) });
    if (!to) return;
    this.day.release(to.keySlot);
    // Com a pedra vazia na tela não há pressa nem sombra: ela espera acesa até a cena estar inteira.
    if (from.scene === "empty" && !this.stock.load(to)) return;
    const patches = this.answers.patches(from, this.orientation, now).filter(({ on }) => on > 0);
    if (patches.length > 0) this.options.bake(patches, { scene: from.slot, key: from.keySlot });
    this.answers.clear();
    if (from.info.glow) from.flame.to(0, now, 160);
    if (to.info.glow) shelf.put("extra", layerPath(to.scene, this.orientation, "glow"));
    const kind = this.calm || now - this.lastChange < QUICK ? "repeat" : kindOf(from, to, wanted.direction);
    this.change = new Swap(from, to, kind);
    this.lastChange = now;
  }

  private advance(wanted: StageState, step: number, now: number): void {
    const { table } = this;
    if (!table) return;
    if (!this.change) {
      if (this.shows(table, wanted) || !sceneInfo(wanted.scene)) return;
      if (hasWholeDay(table.info)) table.keySlot = this.day.keep(now);
      this.begin(table, wanted, now);
      return;
    }
    const { change } = this;
    const towards = this.shows(change.to, wanted) ? "forward" : this.shows(table, wanted) ? "back" : "another";
    change.advance(step, towards, this.stock);
    if (towards === "back" && change.undone) this.change = null;
    else if (change.landed) {
      this.land(change.to, now);
      // Pousou na pedra ou numa mesa que já não é a pedida: a certa é chamada agora, porque pode não haver outro quadro.
      this.advance(wanted, 0, now);
    }
  }

  // ---- com a cena na mesa ----

  private tend(table: Placed, wanted: StageState, now: number): void {
    if (hasWholeDay(table.info) && !this.calm) this.followDay(table, wanted, now);
    if (table.info.glow) this.lightCandle(table, wanted, now);
    if (table.info.cells) this.answer(table, wanted, now);
    else if (this.shows(table, wanted)) this.prepare(table, now);
  }

  private followDay(table: Placed, wanted: StageState, now: number): void {
    const { shelf } = this.options;
    const sheet = layerPath(table.scene, this.orientation, "sheet");
    shelf.put("extra", sheet);
    const target = hourPosition(wanted.minutes);
    if (this.day.target !== target) {
      if (shelf.has("extra", sheet)) {
        if (this.smallOf !== sheet) this.options.shrink(table.slot);
        this.smallOf = sheet;
        this.day.aim(target, now, this.sweepUntil ? openingTime(target) : undefined);
      } else if (now >= this.sweepUntil || shelf.failed(sheet)) {
        this.dissolve(table, wanted, now);
        return;
      }
    }
    this.day.update(now, {
      put: (slot, key) => shelf.put(`key${slot}`, layerPath(table.scene, this.orientation, { key })),
      has: (slot, key) => shelf.has(`key${slot}`, layerPath(table.scene, this.orientation, { key })),
    });
    const resting = this.day.resting(now);
    if (resting === null) return;
    this.sweepUntil = this.day.target === target ? 0 : this.sweepUntil;
    table.keySlot = resting;
    table.key = nearestKey(table.info, wanted.minutes);
  }

  /** Sem percurso: a mesa da hora de agora dá lugar à da hora pedida. */
  private dissolve(table: Placed, wanted: StageState, now: number): void {
    table.keySlot = this.day.keep(now);
    this.begin(table, wanted, now);
  }

  private lightCandle(table: Placed, wanted: StageState, now: number): void {
    const path = layerPath(table.scene, this.orientation, "glow");
    this.options.shelf.put("extra", path);
    if (table.flame.target > 0 || wanted.play === "blow-out" || !this.options.shelf.has("extra", path)) return;
    table.flame.to(1, now, this.calm ? 0 : KINDLE);
    table.litAt = now;
  }

  private answer(table: Placed, wanted: StageState, now: number): void {
    const full = { ...table, slot: other(table.slot), keySlot: other(table.keySlot) };
    if (!load(this.options.shelf, this.orientation, full, "full")) return;
    this.answers.aim(table, this.orientation, wanted.cells ?? [], now, this.calm);
  }

  /** A tela seguinte vem enquanto a pessoa lê esta. */
  private prepare(table: Placed, now: number): void {
    const next = this.next && placeFor(this.next, { slot: other(table.slot), keySlot: other(table.keySlot) });
    if (!next || next.scene === table.scene) return;
    if (hasWholeDay(table.info) && !this.calm) {
      if (this.day.resting(now) === null) return;
      this.day.release(next.keySlot);
    }
    this.stock.load(next);
  }

  // ---- o quadro ----

  private side(place: Placed, look: Look, now: number): Side {
    const walking = place === this.table && hasWholeDay(place.info);
    const { light, power } = daylight(walking ? this.day.position(now) : keyPosition(place.key));
    const landing = place === this.table ? now - this.settleFrom : 0;
    const weight = this.wanted?.play === "settle" && place.scene === this.wanted.scene && !this.calm;
    return {
      slot: place.slot,
      key: place.keySlot,
      light,
      power: power * look.power * place.mood.at(now) * (weight ? 0.8 + 0.2 * settle(landing / SETTLE) : 1),
      air: look.air,
      retreat: look.retreat,
      opening: place.info.opening ?? 1,
      glow: this.calm ? place.flame.at(now) : flameAt(place, now),
    };
  }

  private compose(table: Placed, now: number): Shot {
    const { change } = this;
    const look = change?.look ?? AT_REST;
    // Também sem movimento: quando o aparelho não acompanha e o palco desiste no meio, a luz sai de onde está.
    const walking = hasWholeDay(table.info) && this.day.resting(now) === null;
    const position = this.day.position(now);
    const strength = this.calm ? 0 : this.wind.strength(now);
    return {
      orientation: this.orientation,
      table: this.side(table, look.leaving, now),
      arriving: change ? this.side(change.to, look.arriving, now) : null,
      shown: look.shown,
      blade: look.blade,
      walk: walking ? this.day.steps(now) : null,
      gnomon: position <= SUNSET ? (table.info.gnomon?.[this.orientation] ?? null) : null,
      cells: change ? [] : this.answers.patches(table, this.orientation, now),
      wind: { strength, seconds: strength > 0 ? this.wind.clock(now) : 0 },
    };
  }

  private moving(table: Placed, now: number): boolean {
    if (this.change) return true;
    if (this.calm) return false;
    const day = hasWholeDay(table.info);
    if (day && this.day.moving(now)) return true;
    if (!table.mood.done(now) || !table.flame.done(now) || !this.answers.done(now)) return true;
    if (flickering(table, now) || now < this.settleFrom + SETTLE) return true;
    const outdoors = day ? this.day.position(now) < LAMP_AT : table.key !== "lamp";
    return outdoors && !this.wind.done(now);
  }
}
