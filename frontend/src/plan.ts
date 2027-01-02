// Doors, windows and furniture are derived from room shapes and names (display only).
export interface Box { x: number; y: number; w: number; h: number }
export interface Item extends Box { z: number; color: string }
export interface Opening { a: [number, number]; b: [number, number]; door: boolean; main?: boolean }
type Named = Box & { name: string };

export function tint(name: string): string {
  if (/BED|CABIN|CONSULT/.test(name)) return "#dbe2f1";
  if (/BATH|TOILET/.test(name)) return "#d8e8ee";
  if (/KITCHEN|PANTRY|DINING/.test(name)) return "#f6e6b8";
  if (/GARDEN/.test(name)) return "#d3e8c9";
  if (/PASSAGE|LOBBY|PARKING/.test(name)) return "#e6e6e2";
  return "#f3dfc4";
}

export function openings(rooms: Named[]): Opening[] {
  const found: Opening[] = [];
  const hubs = rooms.filter((r) => /PASSAGE|LOBBY/.test(r.name));
  for (const r of rooms) {
    if (/GARDEN|PARKING/.test(r.name)) continue;
    // each wall: horizontal?, fixed coordinate, from, to
    const walls: [boolean, number, number, number][] = [
      [true, r.y, r.x, r.x + r.w], [true, r.y + r.h, r.x, r.x + r.w],
      [false, r.x, r.y, r.y + r.h], [false, r.x + r.w, r.y, r.y + r.h]];
    const shared = (o: Box, [flat, at, from, to]: (typeof walls)[number]): [number, number] | null => {
      const near = flat ? [o.y, o.y + o.h] : [o.x, o.x + o.w];
      const lo = Math.max(from, flat ? o.x : o.y), hi = Math.min(to, flat ? o.x + o.w : o.y + o.h);
      return near.some((n) => Math.abs(n - at) < 0.01) && hi - lo >= 1 ? [lo, hi] : null;
    };
    const add = (flat: boolean, at: number, mid: number, size: number, door: boolean) =>
      found.push({ door, a: flat ? [mid - size / 2, at] : [at, mid - size / 2], b: flat ? [mid + size / 2, at] : [at, mid + size / 2] });
    let entrance = -1;
    if (/RECEPTION|LIVING|SALES/.test(r.name) && !found.some((o) => o.door && o.main)) {
      entrance = walls.findIndex((w) => !rooms.some((o) => o !== r && shared(o, w)));
      if (entrance >= 0) {
        const [flat, at, from, to] = walls[entrance];
        add(flat, at, (from + to) / 2, 1.2, true);
        found[found.length - 1].main = true;
      }
    }
    let done = /PASSAGE/.test(r.name);
    const main = rooms.filter((o) => /OPEN OFFICE|DINING|SALES|WAITING|LIVING/.test(o.name));
    for (const other of [...hubs, ...main, ...rooms]) {
      if (done) break;
      if (other === r) continue;
      for (const wall of walls) {
        const s = shared(other, wall);
        if (s) { add(wall[0], wall[1], (s[0] + s[1]) / 2, 0.9, true); done = true; break; }
      }
    }
    if (/PASSAGE|LOBBY|BATH|TOILET|STORE/.test(r.name)) continue;
    for (const wall of walls.filter((_, i) => i !== entrance)) {
      const outside = !rooms.some((o) => o !== r && shared(o, wall));
      const length = wall[3] - wall[2];
      if (outside && length >= 2) add(wall[0], wall[1], (wall[2] + wall[3]) / 2, Math.min(1.5, length / 2), false);
    }
  }
  return found;
}

export function furniture(r: Named): Item[] {
  const items: Item[] = [];
  const put = (fx: number, fy: number, w: number, h: number, z: number, color: string) => {
    w = Math.min(w, r.w - 0.3); h = Math.min(h, r.h - 0.3);
    if (w > 0.15 && h > 0.15) items.push({ x: r.x + 0.15 + fx * (r.w - 0.3 - w), y: r.y + 0.15 + fy * (r.h - 0.3 - h), w, h, z, color });
  };
  const grid = (w: number, h: number, gap: number, color: string) => {
    const limit = Number(/\((\d+)\)/.exec(r.name)?.[1] ?? 20); // "(95)" in the name means 95 desks
    const cols = Math.max(1, Math.floor(r.w / (w + gap))), rows = Math.floor(r.h / (h + gap));
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if (j * cols + i < limit) put((i + 0.5) / cols, (j + 0.5) / rows, w, h, 0.4, color);
  };
  const n = r.name;
  if (/BED/.test(n)) { put(0.5, 0, 1.6, 2, 0.4, "#8fa9c4"); put(0, 1, 1.4, 0.6, 0.9, "#8a6a4a"); }
  else if (/LIVING|WAITING/.test(n)) { put(0, 0.5, 0.9, 2.2, 0.45, "#6f8f86"); put(0.45, 0.5, 0.7, 1.2, 0.25, "#8a6a4a"); }
  else if (/KITCHEN|PANTRY/.test(n)) { put(0, 0, r.w, 0.6, 0.7, "#9a9a94"); put(1, 1, 0.7, 0.7, 0.9, "#dfe3e6"); }
  else if (/TOILET/.test(n)) { put(0.5, 1, 0.45, 0.65, 0.45, "#ffffff"); put(0, 0, 0.6, 0.4, 0.8, "#ffffff"); }
  else if (/BATH/.test(n)) { put(0, 0, 0.6, 0.5, 0.45, "#ffffff"); put(1, 1, 0.8, 1.4, 0.3, "#bfe0ea"); }
  else if (/OPEN OFFICE/.test(n)) grid(1.2, 0.6, 0.8, "#8a6a4a");
  else if (/DINING/.test(n)) grid(0.9, 0.9, 0.8, "#8a6a4a");
  else if (/SALES/.test(n)) grid(0.5, 1.6, 1, "#9a9a94");
  else if (/CABIN|CONSULT|STUDY/.test(n)) { put(0.5, 0.3, 1.4, 0.7, 0.55, "#8a6a4a"); put(0.5, 0.75, 0.5, 0.5, 0.45, "#444444"); }
  else if (/MEETING/.test(n)) put(0.5, 0.5, 2.4, 1.1, 0.5, "#8a6a4a");
  else if (/RECEPTION|BILLING/.test(n)) put(0.5, 0.5, 1.8, 0.6, 0.7, "#8a6a4a");
  else if (/STORE|UTILITY|PHARMACY/.test(n)) put(0, 0, r.w, 0.5, 1, "#b59b78");
  else if (/PARKING/.test(n)) put(0.5, 0.5, 1.8, 4, 0.7, "#b94a3a");
  else if (/GARDEN/.test(n)) grid(0.5, 0.5, 0.7, "#4f8a4b");
  return items;
}
