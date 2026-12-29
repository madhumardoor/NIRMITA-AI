export type Point = [number, number];
export interface Entity {
  handle: string | null; type: string; layer: string;
  data: {
    start?: Point; end?: Point; center?: Point; insert?: Point; points?: Point[];
    radius?: number; start_angle?: number; end_angle?: number; closed?: boolean;
    text?: string; block?: string; length?: number; measurement?: number | null;
  };
}
export interface Drawing {
  version_id: number; drawing_id: number; project_id: number;
  file_name: string; version: number; uploaded_at: string;
  summary: {
    units: string | null; entity_count: number; warnings: string[];
    layers: Record<string, number>;
    entity_types: Record<string, number>;
    bounding_box: { min: Point; max: Point } | null;
  };
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(typeof body?.detail === "string" ? body.detail
      : "Request failed. Check that the backend is running.");
  }
  return res.json();
}

export const listDrawings = () => request<Drawing[]>("/api/drawings");

export function uploadDrawing(file: File, project: string) {
  const form = new FormData();
  form.append("file", file);
  form.append("project", project);
  return request<Drawing>("/api/drawings", { method: "POST", body: form });
}

export async function getEntities(versionId: number) {
  const all: Entity[] = [];
  for (;;) {
    const page = await request<Entity[]>(
      `/api/versions/${versionId}/entities?offset=${all.length}&limit=2000`);
    all.push(...page);
    if (page.length < 2000) return all;
  }
}

export interface Rooms {
  area_unit: string; length_unit: string; total_area: number; warnings: string[];
  rooms: { name: string | null; layer: string; area: number; perimeter: number;
    contains_others: boolean; confidence: string }[];
}

export const getRooms = (versionId: number) => request<Rooms>(`/api/versions/${versionId}/rooms`);
