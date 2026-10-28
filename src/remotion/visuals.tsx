import React from "react";
import {
  Img,
  OffthreadVideo,
  useCurrentFrame,
  useVideoConfig,
  interpolate,
  Easing,
} from "remotion";
import Prism from "prismjs";
import "prismjs/components/prism-jsx";
import "prismjs/components/prism-typescript";
import { FitText, Reveal, cueFrame, type VisualProps } from "./primitives";

export function AnimatedTextScene({
  scene,
  style,
  width,
  height,
}: VisualProps) {
  return (
    <div
      style={{
        height,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 38,
      }}
    >
      <Reveal kind={scene.animation}>
        <div
          style={{
            height: 6,
            width: 82,
            background: style.accent,
            marginBottom: 34,
          }}
        />
        <FitText
          width={width}
          height={Math.min(height * 0.53, 310)}
          size={scene.type === "intro" ? 104 : 82}
          min={44}
          color={style.text}
        >
          {scene.heading}
        </FitText>
      </Reveal>
      {scene.body ? (
        <Reveal from={8} kind="fade">
          <FitText
            width={width * 0.89}
            height={160}
            size={36}
            min={27}
            weight={400}
            color={style.muted}
          >
            {scene.body}
          </FitText>
        </Reveal>
      ) : null}
    </div>
  );
}
export const IntroScene = AnimatedTextScene;
export const OutroScene = AnimatedTextScene;
export function TipScene(p: VisualProps) {
  return (
    <div
      style={{
        padding: 40,
        borderLeft: `7px solid ${p.style.accent}`,
        background: p.style.panel,
        borderRadius: 16,
      }}
    >
      <AnimatedTextScene {...p} width={p.width - 88} height={p.height - 80} />
    </div>
  );
}

export function StepByStepScene({ scene, style, width, height }: VisualProps) {
  const { fps } = useVideoConfig();
  const row = Math.min(146, (height - 180) / Math.max(1, scene.items.length));
  return (
    <>
      <FitText width={width} height={145} size={66} min={40} color={style.text}>
        {scene.heading}
      </FitText>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 14,
          marginTop: 20,
        }}
      >
        {scene.items.map((item, i) => (
          <Reveal
            key={i}
            from={cueFrame(scene, i, fps)}
            kind={scene.animation}
            style={{
              height: row - 14,
              boxSizing: "border-box",
              display: "flex",
              alignItems: "center",
              gap: 26,
              background: style.panel,
              borderRadius: 14,
              padding: "12px 24px",
            }}
          >
            <div
              style={{
                fontSize: 28,
                color: style.accent,
                width: 42,
                flexShrink: 0,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {String(i + 1).padStart(2, "0")}
            </div>
            <div>
              <FitText
                width={width - 146}
                height={item.detail ? (row - 40) * 0.5 : row - 40}
                size={36}
                min={24}
                color={style.text}
              >
                {item.label}
              </FitText>
              {item.detail ? (
                <FitText
                  width={width - 146}
                  height={(row - 40) * 0.5}
                  size={26}
                  min={21}
                  color={style.muted}
                  weight={400}
                >
                  {item.detail}
                </FitText>
              ) : null}
            </div>
          </Reveal>
        ))}
      </div>
    </>
  );
}
export const SummaryScene = StepByStepScene;
export function ComparisonScene({ scene, style, width, height }: VisualProps) {
  const { fps } = useVideoConfig();
  const w = (width - 24) / 2;
  return (
    <>
      <FitText width={width} height={150} size={64} min={40} color={style.text}>
        {scene.heading}
      </FitText>
      <div style={{ display: "flex", gap: 24, marginTop: 30 }}>
        {scene.items.map((item, i) => (
          <Reveal
            key={i}
            from={cueFrame(scene, i, fps)}
            kind="rise"
            style={{
              background: style.panel,
              borderTop: `4px solid ${i ? style.accent : style.secondary}`,
              borderRadius: 16,
              padding: 32,
              width: w,
              height: height - 200,
              boxSizing: "border-box",
            }}
          >
            <div
              style={{
                fontSize: 22,
                color: i ? style.accent : style.secondary,
                letterSpacing: 2,
                marginBottom: 30,
              }}
            >
              {i ? "ПОСЛЕ / B" : "ДО / A"}
            </div>
            <FitText
              width={w - 64}
              height={140}
              size={46}
              min={30}
              color={style.text}
            >
              {item.label}
            </FitText>
            {item.detail ? (
              <FitText
                width={w - 64}
                height={height - 440}
                size={31}
                min={24}
                weight={400}
                color={style.muted}
              >
                {item.detail}
              </FitText>
            ) : null}
          </Reveal>
        ))}
      </div>
    </>
  );
}

const syntaxColors: Record<string, string> = {
  keyword: "#bba5fa",
  tag: "#a7ef75",
  string: "#a7ef75",
  number: "#f4c780",
  operator: "#a8b4c7",
  function: "#78b7ff",
  punctuation: "#a8b4c7",
  comment: "#8290a7",
  "class-name": "#f4c780",
  property: "#78b7ff",
};
function tokens(
  content: string | Prism.Token | (string | Prism.Token)[],
): React.ReactNode {
  if (typeof content === "string") return content;
  if (Array.isArray(content))
    return content.map((x, i) => (
      <React.Fragment key={i}>{tokens(x)}</React.Fragment>
    ));
  return (
    <span style={{ color: syntaxColors[content.type] ?? "#f4f6fa" }}>
      {tokens(content.content)}
    </span>
  );
}
export function CodeExplanationScene({
  scene,
  style,
  width,
  height,
}: VisualProps) {
  const frame = useCurrentFrame();
  const code = scene.code!;
  const language =
    Prism.languages[code.language] ?? Prism.languages.javascript!;
  const lines = code.source.split("\n");
  const events = scene.events.filter(
    (e) => e.action === "highlight" && e.frame <= frame,
  );
  const active = events.at(-1)?.target;
  return (
    <>
      <FitText width={width} height={130} size={62} min={40} color={style.text}>
        {scene.heading}
      </FitText>
      <Reveal kind="fade">
        <div
          style={{
            height: height - 150,
            background: "#151b26",
            border: "1px solid #344052",
            borderRadius: 18,
            padding: 30,
            boxSizing: "border-box",
          }}
        >
          <div style={{ fontSize: 23, color: style.muted, marginBottom: 28 }}>
            {code.label} · ПРОВЕРЕННЫЙ ПРИМЕР
          </div>
          <FitText
            width={width - 60}
            height={height - 280}
            size={Math.min(34, (height - 290) / lines.length / 1.17)}
            min={20}
            color={style.text}
            mono
            weight={400}
          >
            {lines.map((line, i) => (
              <div
                key={i}
                style={{
                  background: active === i ? "#293c30" : "transparent",
                  borderLeft: `3px solid ${active === i ? style.accent : "transparent"}`,
                  paddingLeft: 12,
                }}
              >
                <span
                  style={{
                    color: "#6b7a92",
                    display: "inline-block",
                    width: 42,
                    userSelect: "none",
                  }}
                >
                  {i + 1}
                </span>
                {tokens(Prism.tokenize(line || " ", language))}
              </div>
            ))}
          </FitText>
        </div>
      </Reveal>
    </>
  );
}

export function DiagramScene({ scene, style, width, height }: VisualProps) {
  const { fps } = useVideoConfig();
  const frame = useCurrentFrame();
  const count = scene.nodes.length;
  const cols = count > 3 ? 3 : count;
  const rows = Math.ceil(count / cols);
  const nodeW = (width - 80 * (cols - 1)) / cols;
  const nodeH = Math.min(180, (height - 230) / rows - 55);
  const positions = scene.nodes.map((_, i) => ({
    x: (i % cols) * (nodeW + 80),
    y: 195 + Math.floor(i / cols) * (nodeH + 70),
  }));
  return (
    <div style={{ position: "relative", height }}>
      <FitText width={width} height={150} size={64} min={40} color={style.text}>
        {scene.heading}
      </FitText>
      <svg
        width={width}
        height={height}
        style={{ position: "absolute", top: 0, left: 0 }}
      >
        <defs>
          <marker
            id={`arrow-${scene.id}`}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill={style.accent} />
          </marker>
        </defs>
        {scene.edges.map((e, i) => {
          const from =
            positions[scene.nodes.findIndex((n) => n.id === e.from)]!;
          const to = positions[scene.nodes.findIndex((n) => n.id === e.to)]!;
          const sameRow = from.y === to.y;
          const x1 = from.x + nodeW;
          const y1 = from.y + nodeH / 2;
          const x2 = to.x;
          const y2 = to.y + nodeH / 2;
          const edgeStart =
            Math.max(
              cueFrame(
                scene,
                scene.nodes.findIndex((n) => n.id === e.from),
                fps,
              ),
              cueFrame(
                scene,
                scene.nodes.findIndex((n) => n.id === e.to),
                fps,
              ),
            ) +
            fps * 0.15;
          const p = interpolate(
            frame,
            [edgeStart, edgeStart + fps * 0.65],
            [0, 1],
            { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
          );
          return (
            <path
              key={i}
              d={
                sameRow
                  ? `M ${x1 + 7} ${y1} L ${x2 - 14} ${y2}`
                  : `M ${from.x + nodeW / 2} ${from.y + nodeH + 6} L ${to.x + nodeW / 2} ${to.y - 14}`
              }
              fill="none"
              stroke={style.accent}
              strokeWidth={3}
              pathLength={1}
              strokeDasharray={1}
              strokeDashoffset={1 - p}
              markerEnd={`url(#arrow-${scene.id})`}
            />
          );
        })}
      </svg>
      {scene.nodes.map((node, i) => (
        <Reveal
          key={node.id}
          from={cueFrame(scene, i, fps)}
          kind={scene.animation}
          style={{
            position: "absolute",
            left: positions[i]!.x,
            top: positions[i]!.y,
            width: nodeW,
            height: nodeH,
            background: style.panel,
            border: "1px solid #3a475b",
            borderRadius: 18,
            padding: 24,
            boxSizing: "border-box",
            display: "flex",
            alignItems: "center",
          }}
        >
          <FitText
            width={nodeW - 48}
            height={nodeH - 48}
            size={38}
            min={26}
            color={style.text}
          >
            {node.label}
          </FitText>
        </Reveal>
      ))}
    </div>
  );
}

export function DemoScene({ scene, style, width, height }: VisualProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = interpolate(frame, [fps * 0.6, fps * 2.7], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.77, 0, 0.175, 1),
  });
  return (
    <>
      <FitText width={width} height={140} size={66} min={40} color={style.text}>
        {scene.heading}
      </FitText>
      <div
        style={{
          height: height - 180,
          marginTop: 20,
          border: "1px solid #344052",
          borderRadius: 20,
          padding: 36,
          position: "relative",
          overflow: "hidden",
          boxSizing: "border-box",
        }}
      >
        <div style={{ fontSize: 21, color: style.muted, letterSpacing: 2 }}>
          ЖИВАЯ ИЛЛЮСТРАЦИЯ
        </div>
        {scene.demo === "components" ? (
          <div
            style={{
              display: "flex",
              gap: 22,
              height: height - 300,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {["Заголовок", "Карточка", "Кнопка"].map((label, i) => (
              <Reveal
                key={label}
                from={Math.round(fps * (0.4 + i * 0.65))}
                kind="scale"
                style={{
                  background: style.panel,
                  padding: 24,
                  borderRadius: 14,
                  border: `2px solid ${i === 2 ? style.accent : style.secondary}`,
                  width: (width - 160) / 3,
                  translate: `0 ${(1 - p) * (i - 1) * 90}px`,
                }}
              >
                <FitText
                  width={(width - 160) / 3 - 48}
                  height={90}
                  size={34}
                  min={24}
                  color={style.text}
                >
                  {label}
                </FitText>
              </Reveal>
            ))}
          </div>
        ) : null}
        {scene.demo === "color" ? (
          <div
            style={{
              height: height - 320,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                width: 260,
                height: 180,
                borderRadius: 24,
                background: `rgb(${Math.round(120 + 47 * p)},${Math.round(183 + 56 * p)},${Math.round(255 - 138 * p)})`,
                display: "grid",
                placeItems: "center",
                fontSize: 36,
                fontWeight: 700,
                color: "#10141d",
              }}
            >
              Кнопка
            </div>
          </div>
        ) : null}
        {scene.demo === "motion" ? (
          <div
            style={{
              marginTop: 90,
              width: width - 150,
              borderBottom: "2px solid #344052",
              height: 200,
            }}
          >
            <div
              style={{
                translate: `${p * (width - 430)}px 0`,
                width: 260,
                height: 120,
                borderRadius: 18,
                background: style.accent,
                color: style.background,
                fontSize: 38,
                display: "grid",
                placeItems: "center",
              }}
            >
              Текст
            </div>
          </div>
        ) : null}
        {scene.body ? (
          <div style={{ position: "absolute", bottom: 30 }}>
            <FitText
              width={width - 72}
              height={70}
              size={27}
              min={23}
              weight={400}
              color={style.muted}
            >
              {scene.body}
            </FitText>
          </div>
        ) : null}
      </div>
    </>
  );
}

export function ImageShowcaseScene({
  scene,
  style,
  width,
  height,
  assetUrl,
}: VisualProps) {
  return (
    <>
      <FitText width={width} height={130} size={60} min={38} color={style.text}>
        {scene.heading}
      </FitText>
      <div style={{ height: height - 240, marginTop: 20 }}>
        {scene.media!.kind === "image" ? (
          <Img
            src={assetUrl(scene.media!.path)}
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        ) : (
          <OffthreadVideo
            muted
            src={assetUrl(scene.media!.path)}
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        )}
      </div>
      <div style={{ marginTop: 20 }}>
        <FitText
          width={width}
          height={70}
          size={26}
          min={23}
          color={style.muted}
          weight={400}
        >
          {scene.media!.caption}
        </FitText>
      </div>
    </>
  );
}
