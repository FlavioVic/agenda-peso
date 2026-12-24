import { useEffect, useReducer, useState } from "react";
import { Stage, StageRoot, StillLight, type SceneId, type StageState } from "@/features/stage";
import { sceneInfo } from "@/features/stage/catalog";
import { MANIFEST } from "@/features/stage/manifest.generated";
import { useStageEngine } from "@/features/stage/stage-root";
import type { CellId } from "@/features/stage/types";

const SCENES = Object.keys(MANIFEST) as SceneId[];
const clock = (minutes: number) => `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, "0")}`;
const HOURS = Array.from({ length: 24 }, (_, index) => 420 + index * 30);
const SPEEDS = [1, 0.1, 0];
const FRAMINGS = {
  tela: { width: "100%" },
  "390x844": { width: 390, height: 844 },
  "740x360": { width: 740, height: 360 },
  "820x1180": { width: 820, height: 1180 },
};

const DEV = { position: "fixed", right: 8, bottom: 8, display: "grid", gap: 6, padding: 10, maxWidth: 330 } as const;

export default function StageLab() {
  const embedded = new URLSearchParams(location.search).has("quadro");
  const [framing, setFraming] = useState<keyof typeof FRAMINGS>("tela");
  if (framing !== "tela" && !embedded) {
    return (
      <>
        <iframe title="Palco" src="?quadro=1&stage=full#/lab/stage" style={{ ...FRAMINGS[framing], border: 0 }} />
        <Framing value={framing} onChange={setFraming} />
      </>
    );
  }
  return (
    <StageRoot assets="./" sweeps={new URLSearchParams(location.search).has("abertura")}>
      <Table />
      {!embedded && <Framing value={framing} onChange={setFraming} />}
    </StageRoot>
  );
}

function Framing({
  value,
  onChange,
}: {
  value: keyof typeof FRAMINGS;
  onChange: (value: keyof typeof FRAMINGS) => void;
}) {
  return (
    <select
      aria-label="Enquadramento"
      value={value}
      onChange={(event) => onChange(event.target.value as keyof typeof FRAMINGS)}
      style={{ position: "fixed", left: 8, bottom: 8 }}
    >
      {Object.keys(FRAMINGS).map((name) => (
        <option key={name}>{name}</option>
      ))}
    </select>
  );
}

function Table() {
  const engine = useStageEngine();
  const [state, setState] = useState<StageState>({ scene: "booking", minutes: 540 });
  const [band, setBand] = useState(false);
  const [text, setText] = useState(false);
  const change = (part: Partial<StageState>) => setState((before) => ({ ...before, ...part }));
  const cells = Object.keys(sceneInfo(state.scene)?.cells?.portrait ?? {}) as CellId[];

  // As medidas e os roteiros de foto entram por aqui.
  useEffect(() => {
    Object.assign(window, { stage: { engine, show: setState } });
  }, [engine]);

  return (
    <Stage state={state}>
      {text && <SampleText />}
      {band && <StillLight assets="./" minutes={state.minutes} className="lab-band" />}
      {band && <style>{".lab-band{height:320px}"}</style>}
      <div data-lab style={{ ...DEV, background: "rgb(0 0 0 / 0.7)", color: "#fff", font: "13px system-ui" }}>
        <select
          aria-label="Cena"
          value={state.scene}
          onChange={(event) => setState({ scene: event.target.value as SceneId, minutes: state.minutes })}
        >
          {SCENES.map((scene) => (
            <option key={scene}>{scene}</option>
          ))}
        </select>
        <div>
          {HOURS.map((minutes) => (
            <button key={minutes} aria-pressed={state.minutes === minutes} onClick={() => change({ minutes })}>
              {clock(minutes)}
            </button>
          ))}
        </div>
        <div>
          {(["forward", "back"] as const).map((direction) => (
            <button key={direction} aria-pressed={state.direction === direction} onClick={() => change({ direction })}>
              {direction}
            </button>
          ))}
          {(["settle", "blow-out"] as const).map((play) => (
            <button key={play} onClick={() => change({ play })}>
              {play}
            </button>
          ))}
          {(["calm", "restless"] as const).map((mood) => (
            <button key={mood} aria-pressed={state.mood === mood} onClick={() => change({ mood })}>
              {mood}
            </button>
          ))}
          {cells.map((cell) => {
            const on = state.cells?.includes(cell) ?? false;
            const others = (state.cells ?? []).filter((id) => id !== cell);
            return (
              <button key={cell} aria-pressed={on} onClick={() => change({ cells: on ? others : [...others, cell] })}>
                {cell}
              </button>
            );
          })}
        </div>
        <div>
          {SPEEDS.map((speed) => (
            <button key={speed} onClick={() => (engine.clock.speed = speed)}>
              {speed}x
            </button>
          ))}
          <button onClick={() => engine.step(16)}>+16 ms</button>
          <button aria-pressed={text} onClick={() => setText(!text)}>
            texto
          </button>
          <button aria-pressed={band} onClick={() => setBand(!band)}>
            faixa do painel
          </button>
        </div>
        <Measures />
      </div>
    </Stage>
  );
}

/** Texto comprido na tinta mais fraca, no lugar em que as telas escrevem, para conferir leitura e rolagem. */
function SampleText() {
  const lines = Array.from({ length: 34 }, (_, index) => `Linha ${index + 1}, na tinta mais fraca que as telas usam.`);
  return (
    <div style={{ paddingTop: "max(var(--stage-text-top), 14vh)", paddingInline: "max(24px, 6vw)", maxWidth: 560 }}>
      {lines.map((line) => (
        <p key={line} style={{ color: "#a29c92", font: "17px/1.5 system-ui", margin: "0 0 12px" }}>
          {line}
        </p>
      ))}
    </div>
  );
}

function Measures() {
  const engine = useStageEngine();
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    const timer = setInterval(refresh, 250);
    return () => clearInterval(timer);
  }, []);
  const { bytes, textures, quality } = engine.stats;
  return (
    <output>
      {engine.gap > 0 ? Math.round(1000 / engine.gap) : 0} qps, {engine.frames} quadros, {Math.round(bytes / 1024)} KB,{" "}
      {textures} texturas, {quality}
    </output>
  );
}
