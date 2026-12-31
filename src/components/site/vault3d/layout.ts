/* Shared by the page (to place the glass messages before any 3D has loaded)
   and by the 3D scene (to keep them pinned while it turns). */

export type V3 = [number, number, number];
export type CardId = "ask" | "reply" | "confirm" | "paid";

export type Layout = {
  /** Width / height of the picture. */
  aspect: number;
  /** Half the height of the scene, in scene units, at the wall. */
  halfHeight: number;
  /** Centre line of the coin's run in, and out. Cubic Béziers. */
  inn: [V3, V3, V3, V3];
  out: [V3, V3, V3, V3];
  /** Rail linking "Buyer confirms" to the dial. */
  link: [V3, V3, V3, V3];
  cards: Record<CardId, V3>;
};

const Z = 0.27;

export const WIDE: Layout = {
  aspect: 1.5,
  halfHeight: 2.75,
  inn: [
    [-3.35, 1.0, Z],
    [-2.6, 0.72, Z],
    [-2.1, 0.3, Z],
    [-0.75, 0.2, Z],
  ],
  out: [
    [0.75, 0.02, Z],
    [2.0, -0.12, Z],
    [2.2, -0.62, Z],
    [3.05, -0.86, Z],
  ],
  link: [
    [-1.6, -1.78, 0.2],
    [-1.2, -1.72, 0.2],
    [-0.9, -1.4, 0.2],
    [-0.62, -0.8, 0.2],
  ],
  cards: {
    ask: [-2.75, 2.2, 0.55],
    reply: [-2.5, 1.42, 0.7],
    confirm: [-2.45, -1.75, 0.55],
    paid: [2.65, -1.75, 0.6],
  },
};

export const TALL: Layout = {
  aspect: 2 / 3,
  halfHeight: 3.55,
  inn: [
    [-2.0, 1.62, Z],
    [-1.75, 1.2, Z],
    [-1.4, 0.75, Z],
    [-0.62, 0.5, Z],
  ],
  out: [
    [0.62, -0.12, Z],
    [1.4, -0.28, Z],
    [1.5, -1.0, Z],
    [2.0, -1.5, Z],
  ],
  link: [
    [-1.05, -1.75, 0.2],
    [-1.0, -1.5, 0.2],
    [-0.85, -1.25, 0.2],
    [-0.5, -0.85, 0.2],
  ],
  cards: {
    ask: [-0.95, 3.08, 0.55],
    reply: [-0.6, 2.14, 0.7],
    confirm: [-0.95, -2.0, 0.55],
    paid: [0.95, -3.04, 0.6],
  },
};

export const STILL_YAW = -0.16;
export const PITCH = 0.1;
const HALF_FOV = 0.2;

export function eyeDistance(l: Layout) {
  return l.halfHeight / Math.tan(HALF_FOV);
}

/** Scene point to a 0..1 position in the picture, from its top left. */
export function project(l: Layout, p: V3, yaw: number, pitch = PITCH) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const x = p[0] * cy - p[2] * sy;
  const z1 = p[0] * sy + p[2] * cy;
  const y = p[1] * cp - z1 * sp;
  const z = p[1] * sp + z1 * cp;
  const f = eyeDistance(l) / (eyeDistance(l) - z) / l.halfHeight;
  return { x: 0.5 + (x * f) / l.aspect / 2, y: 0.5 - (y * f) / 2 };
}
