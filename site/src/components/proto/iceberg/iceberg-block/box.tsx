// One shaded block under the camera of projection.ts. Shared with the Delta block.
import { type Camera, facePoints, shade, visibleFaces } from "./projection";

export const mix = (colour: string, percent: number, into: string) => `color-mix(in srgb, ${colour} ${percent.toFixed(0)}%, ${into})`;

export function Box({
  cam,
  x,
  y,
  z,
  top,
  side,
  edge,
  dashed,
  width = 1,
}: {
  cam: Camera;
  x: [number, number];
  y: [number, number];
  z: [number, number];
  top: string;
  side: string;
  edge: string;
  dashed?: boolean;
  width?: number;
}) {
  return visibleFaces(cam).map((face) => (
    <polygon
      key={face.id}
      points={facePoints(cam, face, x, y, z)}
      strokeWidth={width}
      strokeDasharray={dashed ? "3 4" : undefined}
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
      className="transition-[fill,stroke] duration-(--d-paint)"
      style={{ fill: face.id === "top" ? top : mix(side, shade(face.n) * 100, "black"), stroke: edge }}
    />
  ));
}
