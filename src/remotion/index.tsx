import React from "react";
import { Composition, registerRoot } from "remotion";
import { Lesson, type LessonProps } from "./Lesson";
import config from "../../config/studio.json";

const defaultBoard: LessonProps["board"] = {
  version: 1,
  lessonId: "welcome",
  title: "AI Video Studio",
  inputKey: "welcome",
  fps: 30,
  width: 1920,
  height: 1080,
  durationInFrames: 150,
  sourceDuration: 5,
  creative: {
    status: "reviewed",
    author: "Codex",
    rationale: "Studio welcome",
  },
  warnings: [],
  scenes: [
    {
      id: "welcome",
      type: "intro",
      layout: "full",
      startFrame: 0,
      endFrame: 150,
      heading: "Ваш курс.\nВ движении.",
      body: "Добавьте видео и сценарий. Codex создаст визуальное объяснение.",
      speech: "",
      confidence: 1,
      animation: "rise",
      transition: "fade",
      items: [],
      nodes: [],
      edges: [],
      events: [],
    },
  ],
};
function Root() {
  return (
    <Composition
      id="Lesson"
      component={Lesson}
      width={1920}
      height={1080}
      fps={30}
      durationInFrames={150}
      defaultProps={{
        board: defaultBoard,
        style: config.style,
        sourceUrl: "",
        assetsBaseUrl: "",
        previewAudio: false,
      }}
      calculateMetadata={({ props }) => ({
        durationInFrames: props.board.durationInFrames,
        fps: props.board.fps,
        width: props.board.width,
        height: props.board.height,
      })}
    />
  );
}
registerRoot(Root);
