import { ImageResponse } from "next/og";

/*
 * App icons drawn from the brand mark (waves and the clownfish of icon.svg),
 * rendered to PNG by next/og at build time. Colors mirror the design tokens
 * (primary blue, coral); next/og can't read CSS variables.
 */

const MARK =
  '<path d="M6 21q3.5-3 7 0t7 0 8 0" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>' +
  '<path d="M6 26.5q3.5-3 7 0t7 0 8 0" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2.2" stroke-linecap="round"/>' +
  '<ellipse cx="18" cy="11.5" rx="5" ry="3.4" fill="#ff8a4c"/><path d="M13.5 11.5l-3.2-2.6v5.2z" fill="#ff8a4c"/>' +
  '<path d="M17.4 8.4v6.2" stroke="#fff" stroke-width="1.5"/><circle cx="20.6" cy="10.8" r=".9" fill="#1c3354"/>';

const svg = (inner: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 34">${inner}</svg>`)}`;

/**
 * `padded`: full-bleed blue square with the mark inside the maskable safe zone
 * (Android adaptive icons, iOS home screen). Otherwise the rounded tile itself.
 */
export function brandIcon(size: number, padded: boolean) {
  const inner = Math.round(size * (padded ? 0.72 : 1));
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: padded ? "#1e4e8c" : "transparent",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          alt=""
          width={inner}
          height={inner}
          src={svg(padded ? MARK : `<rect width="34" height="34" rx="10" fill="#1e4e8c"/>${MARK}`)}
        />
      </div>
    ),
    { width: size, height: size },
  );
}
