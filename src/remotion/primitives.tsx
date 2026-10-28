import React, { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  cancelRender,
  continueRender,
  delayRender,
  Easing,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { Scene, StudioConfig } from "../core/schema.js";

export const motion = {
  enterSeconds: 0.55,
  exitSeconds: 0.16,
  staggerSeconds: 0.09,
  ease: Easing.bezier(0.23, 1, 0.32, 1),
};
export type VisualProps = {
  scene: Scene;
  style: StudioConfig["style"];
  width: number;
  height: number;
  assetUrl: (path: string) => string;
};
export function Reveal({
  children,
  from = 0,
  kind = "rise",
  style = {},
}: {
  children: React.ReactNode;
  from?: number;
  kind?: Scene["animation"];
  style?: CSSProperties;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = interpolate(frame - from, [0, motion.enterSeconds * fps], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: motion.ease,
  });
  return (
    <div
      style={{
        ...style,
        opacity: p,
        translate: kind === "rise" ? `0 ${(1 - p) * 22}px` : undefined,
        scale: kind === "scale" ? 0.96 + 0.04 * p : undefined,
      }}
    >
      {children}
    </div>
  );
}

/** Fail the render instead of delivering clipped text. Local fonts need no network. */
export function FitText({
  children,
  width,
  height,
  size = 56,
  min = 30,
  color,
  weight = 600,
  mono = false,
  style = {},
}: {
  children: React.ReactNode;
  width: number;
  height: number;
  size?: number;
  min?: number;
  color?: string;
  weight?: number;
  mono?: boolean;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [handle] = useState(() => delayRender("Fit and verify text"));
  useEffect(() => {
    let mounted = true;
    document.fonts.ready
      .then(() => {
        if (!mounted || !ref.current) return;
        const el = ref.current;
        let font = size;
        el.style.fontSize = `${font}px`;
        while (
          (el.scrollHeight > el.clientHeight + 2 ||
            el.scrollWidth > el.clientWidth + 2) &&
          font > min
        ) {
          font -= 1;
          el.style.fontSize = `${font}px`;
        }
        if (
          el.scrollHeight > el.clientHeight + 2 ||
          el.scrollWidth > el.clientWidth + 2
        )
          cancelRender(
            new Error(
              `Text overflow at minimum ${min}px: ${el.textContent?.slice(0, 100)}`,
            ),
          );
        else continueRender(handle);
      })
      .catch(cancelRender);
    return () => {
      mounted = false;
      continueRender(handle);
    };
  }, [children, width, height, size, min, handle]);
  return (
    <div
      ref={ref}
      style={{
        width,
        height,
        fontSize: size,
        lineHeight: 1.17,
        fontWeight: weight,
        color,
        overflowWrap: mono ? "normal" : "break-word",
        whiteSpace: mono ? "pre" : "normal",
        fontFamily: mono ? '"SF Mono", Menlo, monospace' : undefined,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
export function cueFrame(scene: Scene, index: number, fps: number) {
  return (
    scene.events.find((e) => e.target === index && e.action === "reveal")
      ?.frame ?? Math.round(index * motion.staggerSeconds * fps)
  );
}

export function BoundedRegion({
  children,
  style,
  label,
}: {
  children: React.ReactNode;
  style: CSSProperties;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [handle] = useState(() => delayRender(`Verify region ${label}`));
  useEffect(() => {
    let mounted = true;
    document.fonts.ready
      .then(() => {
        if (!mounted || !ref.current) return;
        const el = ref.current;
        if (
          el.scrollWidth > el.clientWidth + 3 ||
          el.scrollHeight > el.clientHeight + 3
        )
          cancelRender(
            new Error(
              `Scene region overflow: ${label} (${el.scrollWidth}×${el.scrollHeight} inside ${el.clientWidth}×${el.clientHeight})`,
            ),
          );
        else continueRender(handle);
      })
      .catch(cancelRender);
    return () => {
      mounted = false;
      continueRender(handle);
    };
  }, [handle, label]);
  return (
    <div ref={ref} style={style}>
      {children}
    </div>
  );
}
