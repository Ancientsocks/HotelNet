// Fixed layout coordinates for the interactive topology canvas.
// Positions are centres of each node inside a 1320 x 850 coordinate space.

export interface NodePosition {
  x: number;
  y: number;
}

export const NODE_POSITIONS: Record<string, NodePosition> = {
  internet: { x: 660, y: 44 },
  router: { x: 660, y: 126 },
  "core-switch": { x: 660, y: 226 },
  "access-switch": { x: 200, y: 356 },
  "ap-1": { x: 660, y: 356 },
  "ap-2": { x: 1040, y: 356 },
  "dhcp-service": { x: 420, y: 226 },
  "dns-service": { x: 900, y: 226 },
  ...Object.fromEntries(
    Array.from({ length: 10 }, (_, index) => {
      const n = 101 + index;
      const column = index % 2;
      const row = Math.floor(index / 2);
      return [`tv-${n}`, { x: column === 0 ? 78 : 240, y: 482 + row * 64 }];
    }),
  ),
  ...Object.fromEntries(
    Array.from({ length: 10 }, (_, index) => {
      const n = 101 + index;
      const column = n < 106 ? 660 : 1040;
      const row = n < 106 ? n - 101 : n - 106;
      return [`phone-${n}`, { x: column, y: 474 + row * 66 }];
    }),
  ),
};

export const CANVAS_WIDTH = 1320;
export const CANVAS_HEIGHT = 850;

export function shortNodeName(name: string): string {
  // "Guest Phone 101" -> "Phone 101" so it fits in the compact node box.
  return name.replace("Guest Phone", "Phone");
}
