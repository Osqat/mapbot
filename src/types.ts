export interface Block {
  sceneID: string; blockID: number; x: number; y: number; z: number;
  rx: number; ry: number; rz: number; sx: number; sy: number;
  color: [number, number, number] | null;
  parentID?: string; mainID?: string; subElement?: string; placeableID: number; damage: number;
}
export interface Moved { path: string; x: number; y: number; rz: number; sx: number; sy: number; }
export interface Level {
  scene: string; background: number | null; blocks: Block[];
  moved: Moved[]; destroyed: string[]; mods: Record<string, string>;
}

/** One sprite of a prefab or scene object, as exported from the game. */
export interface Part {
  sprite: string; m: [number, number, number, number, number, number];
  ppu: number; pivot: [number, number]; rect: [number, number]; off: [number, number];
  color: [number, number, number, number]; layer: number; order: number; z: number;
  flip: [boolean, boolean]; piece: string | null; pieceOrigin: [number, number];
  tintable: boolean; path: string;
  shader: "additive" | "lit" | "unlit";
  tile: [number, number] | null;   // repeat the sprite over this many units
}
export interface Lighting {
  light: [number, number, number];
  gradient: { color: [number, number, number]; top: number; bottom: number } | null;
}
export interface Background extends Lighting { name: string; parts: Part[]; }
export interface SceneArt extends Lighting {
  bounds: [number, number, number, number] | null;  // x0, y0, x1, y1
  walls: Record<string, [number, number]>;
  background: [number, number, number];
  objects: Record<string, { x: number; y: number; parts: Part[] }>;
  scenery: Part[];
}
export interface Manifest {
  version: string;
  pieces: Record<string, { name: string; parts: Part[] }>;
  scenes: Record<string, SceneArt>;
  backgrounds: Record<string, Background>;
}
