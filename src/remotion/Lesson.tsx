import React from "react";
import {
  AbsoluteFill,
  OffthreadVideo,
  Sequence,
  Audio,
  useCurrentFrame,
  useVideoConfig,
  interpolate,
} from "remotion";
import type { Scene, Storyboard, StudioConfig } from "../core/schema.js";
import {
  IntroScene,
  OutroScene,
  AnimatedTextScene,
  TipScene,
  StepByStepScene,
  SummaryScene,
  ComparisonScene,
  CodeExplanationScene,
  DiagramScene,
  DemoScene,
  ImageShowcaseScene,
} from "./visuals";
import { BoundedRegion, type VisualProps } from "./primitives";

export type LessonProps = {
  board: Storyboard;
  style: StudioConfig["style"];
  sourceUrl: string;
  assetsBaseUrl: string;
  previewAudio?: boolean;
};
export function TalkingHeadScene({
  scene,
  sourceUrl,
  rect,
}: {
  scene: Scene;
  sourceUrl: string;
  rect: { left: number; top: number; width: number; height: number };
}) {
  return (
    <div
      style={{
        ...rect,
        position: "absolute",
        borderRadius: scene.layout === "camera" ? 0 : 20,
        overflow: "hidden",
        background: "#080b11",
      }}
    >
      <OffthreadVideo
        src={sourceUrl}
        muted
        trimBefore={scene.startFrame}
        style={{ width: "100%", height: "100%", objectFit: "contain" }}
      />
    </div>
  );
}
const visualComponents: Record<
  Scene["type"],
  React.ComponentType<VisualProps>
> = {
  intro: IntroScene,
  camera: AnimatedTextScene,
  split: AnimatedTextScene,
  code: CodeExplanationScene,
  text: AnimatedTextScene,
  diagram: DiagramScene,
  steps: StepByStepScene,
  comparison: ComparisonScene,
  image: ImageShowcaseScene,
  tip: TipScene,
  summary: SummaryScene,
  outro: OutroScene,
  demo: DemoScene,
};
function SceneGraphics({
  scene,
  style,
  assetsBaseUrl,
}: {
  scene: Scene;
  style: StudioConfig["style"];
  assetsBaseUrl: string;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const m = style.safeMargin;
  const rect =
    scene.layout === "left"
      ? { left: 636, top: 120, width: 1920 - 636 - m, height: 1080 - 200 }
      : scene.layout === "right"
        ? { left: m, top: 120, width: 1210 - m, height: 1080 - 200 }
        : scene.layout === "split"
          ? { left: 990, top: 120, width: 930 - m, height: 880 }
          : { left: m, top: 120, width: 1920 - m * 2, height: 880 };
  const Visual = visualComponents[scene.type];
  const remaining = scene.endFrame - scene.startFrame - frame;
  const fade =
    scene.transition === "fade"
      ? interpolate(remaining, [0, fps * 0.16], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 1;
  return (
    <BoundedRegion
      label={scene.id}
      style={{ ...rect, position: "absolute", opacity: fade }}
    >
      <Visual
        scene={scene}
        style={style}
        width={rect.width}
        height={rect.height}
        assetUrl={(p) =>
          assetsBaseUrl + p.split("/").map(encodeURIComponent).join("/")
        }
      />
    </BoundedRegion>
  );
}
export function SplitScreenScene({
  scene,
  ...props
}: LessonProps & { scene: Scene }) {
  const m = props.style.safeMargin;
  const cameraRect =
    scene.layout === "left"
      ? { left: m, top: 260, width: 500, height: 560 }
      : scene.layout === "right"
        ? { left: 1320, top: 260, width: 1920 - 1320 - m, height: 560 }
        : scene.layout === "split"
          ? { left: m, top: 160, width: 840, height: 760 }
          : { left: 0, top: 0, width: 1920, height: 1080 };
  return (
    <AbsoluteFill
      style={{
        background: props.style.background,
        color: props.style.text,
        fontFamily: props.style.fontFamily,
      }}
    >
      {scene.layout !== "full" ? (
        <TalkingHeadScene
          scene={scene}
          sourceUrl={props.sourceUrl}
          rect={cameraRect}
        />
      ) : null}
      {scene.layout !== "camera" ? (
        <>
          <div
            style={{
              position: "absolute",
              left: m,
              top: 54,
              fontSize: 21,
              color: props.style.muted,
              letterSpacing: 2,
              textTransform: "uppercase",
            }}
          >
            AI VIDEO STUDIO{" "}
            <span style={{ color: props.style.accent, marginLeft: 24 }}>
              {" "}
              / {props.board.lessonId}
            </span>
          </div>
          <SceneGraphics
            scene={scene}
            style={props.style}
            assetsBaseUrl={props.assetsBaseUrl}
          />
        </>
      ) : null}
    </AbsoluteFill>
  );
}
export function Lesson(props: LessonProps) {
  const { width, height } = useVideoConfig();
  const scale = Math.min(width / 1920, height / 1080);
  return (
    <AbsoluteFill style={{ background: props.style.background }}>
      <div
        style={{
          position: "absolute",
          width: 1920,
          height: 1080,
          left: (width - 1920 * scale) / 2,
          top: (height - 1080 * scale) / 2,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
      >
        {props.board.scenes.map((s) => (
          <Sequence
            key={s.id}
            name={s.heading}
            from={s.startFrame}
            durationInFrames={s.endFrame - s.startFrame}
          >
            <SplitScreenScene {...props} scene={s} />
          </Sequence>
        ))}
      </div>
      {props.previewAudio ? <Audio src={props.sourceUrl} /> : null}
    </AbsoluteFill>
  );
}
