import { catmullRom1D, quinticSmooth } from './core';
import type {
  BoardPoint,
  PlatformMotionType,
  RoadSpline,
  ScatterItem,
  TerrainData,
  WaterBodyConfig,
} from '../../types/maker';
import {
  MountainCave,
  toMountainCaveLocal,
  fromMountainCaveLocal,
  isLocalInsideMountainCave,
  isNearMountainCaveEntrance,
  IslandTerrain,
  IslandRiver,
  getTerrainRadius,
  uid,
  applyMountainCaveToTerrain,
  createInitialTerrain,
  ensureUpgradedTerrain,
} from './core';

export const PlatformMotion = {
  presets: [
    { id: 'stoneLift', title: 'Stone lift' },
    { id: 'swingingBridge', title: 'Swinging bridge' },
    { id: 'spinningDisc', title: 'Spinning disc' },
    { id: 'jungleVine', title: 'Jungle canopy platform' },
    { id: 'bouncePad', title: 'Giant bounce pad' },
    { id: 'crumbleStone', title: 'Mossy ledge' },
    { id: 'sawWheel', title: 'Spinning saw wheel' },
  ] as const,

  hover(preset: string): number {
    if (preset === 'spinningDisc' || preset === 'sawWheel') return 0.45;
    if (preset === 'bouncePad') return 0.15;
    return 0.55;
  },

  halfExtent(preset: string): number {
    if (preset === 'swingingBridge' || preset === 'jungleVine') return 1.45;
    if (preset === 'spinningDisc' || preset === 'sawWheel') return 1.25;
    if (preset === 'bouncePad') return 1.1;
    return 1.2;
  },

  pose(
    time: number,
    start: [number, number, number],
    end: [number, number, number],
    speed: number,
    wait: number,
    spinOrMotion: boolean | PlatformMotionType
  ): { position: [number, number, number]; yaw: number; swingAngle?: number } {
    const motion: PlatformMotionType =
      typeof spinOrMotion === 'boolean'
        ? spinOrMotion
          ? 'spin'
          : 'slide'
        : spinOrMotion;

    if (motion === 'spin') {
      const yaw = (time * Math.max(0.2, speed) * 1.4) % (Math.PI * 2);
      return { position: start, yaw };
    }

    if (motion === 'pendulum') {
      const freq = Math.max(0.25, speed * 0.7);
      const phase = Math.sin(time * freq * 2.0);
      const radiusX = Math.abs(end[0] - start[0]) > 0.2 ? end[0] - start[0] : 3.2;
      const arcDrop = Math.abs(Math.cos(phase * 0.65)) * 0.65 - 0.65;
      return {
        position: [start[0] + phase * radiusX, start[1] + arcDrop, start[2]],
        yaw: 0,
        swingAngle: phase * 0.38,
      };
    }

    const effEnd: [number, number, number] =
      motion === 'vertical' && Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]) <= 0.1
        ? [start[0], start[1] + 4.4, start[2]]
        : end;

    const dx = effEnd[0] - start[0];
    const dy = effEnd[1] - start[1];
    const dz = effEnd[2] - start[2];
    const dist = Math.hypot(dx, dy, dz);
    if (dist <= 0.05) return { position: start, yaw: 0 };

    const travel = dist / Math.max(0.15, speed);
    const pause = Math.max(0, wait);
    const cycle = Math.max(0.2, travel * 2 + pause * 2);
    const t = Math.max(0, time) % cycle;

    const smooth = (v: number) => {
      const c = Math.min(1, Math.max(0, v));
      return c * c * (3 - 2 * c);
    };

    let fraction = 0;
    if (t < travel) {
      fraction = smooth(t / travel);
    } else if (t < travel + pause) {
      fraction = 1;
    } else if (t < travel * 2 + pause) {
      fraction = 1 - smooth((t - travel - pause) / travel);
    }
    return {
      position: [
        start[0] + dx * fraction,
        start[1] + dy * fraction,
        start[2] + dz * fraction,
      ],
      yaw: 0,
    };
  },
};

export interface SplineSample {
  x: number;
  z: number;
  tx: number;
  tz: number;
}

function samplePolylineSpline(waypoints: [number, number][], totalSamples = 140): SplineSample[] {
  if (waypoints.length < 2) return [];
  const raw: { x: number; z: number }[] = [];
  const segs = waypoints.length - 1;
  for (let i = 0; i < totalSamples; i++) {
    const u = (i / (totalSamples - 1)) * segs;
    const idx = Math.min(segs - 1, Math.floor(u));
    const t = u - idx;
    const p0 = waypoints[Math.max(0, idx - 1)];
    const p1 = waypoints[idx];
    const p2 = waypoints[idx + 1];
    const p3 = waypoints[Math.min(segs, idx + 2)];
    raw.push({
      x: catmullRom1D(p0[0], p1[0], p2[0], p3[0], t),
      z: catmullRom1D(p0[1], p1[1], p2[1], p3[1], t),
    });
  }
  return raw.map((pt, i) => {
    const prev = raw[Math.max(0, i - 1)];
    const next = raw[Math.min(raw.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.max(0.001, Math.hypot(dx, dz));
    return { x: pt.x, z: pt.z, tx: dx / len, tz: dz / len };
  });
}

function distToSpline(samples: SplineSample[], x: number, z: number): number {
  let best = Number.POSITIVE_INFINITY;
  for (const s of samples) {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < best) best = d;
  }
  return best;
}

function carveRoadCorridor(
  heights: number[],
  layers: number[],
  samples: SplineSample[],
  innerHalfW: number,
  outerHalfW: number,
  layerIdx: number,
  recessDepth = 0.28,
  minSafeHeight = IslandTerrain.waterLevel + 0.55,
  terrainSize = IslandTerrain.gridSize,
  worldRadius = IslandTerrain.radius
) {
  const size = terrainSize;
  const width = size + 1;
  const step = (2 * worldRadius) / size;
  for (let row = 0; row < width; row++) {
    for (let col = 0; col < width; col++) {
      const vx = -worldRadius + col * step;
      const vz = -worldRadius + row * step;
      const d = distToSpline(samples, vx, vz);
      if (d > outerHalfW) continue;
      const idx = row * width + col;
      const rDist = IslandRiver.distanceTo(vx, vz);
      if (rDist < 6.4) continue;
      if (d <= innerHalfW) {
        heights[idx] = Math.max(minSafeHeight, heights[idx] - recessDepth);
        layers[idx] = layerIdx;
      } else {
        const s = (d - innerHalfW) / (outerHalfW - innerHalfW);
        const w = 1 - quinticSmooth(s);
        heights[idx] = Math.max(minSafeHeight, heights[idx] - recessDepth * w);
        if (w > 0.6) layers[idx] = layerIdx;
      }
    }
  }
}

function levelPlazaCircle(
  heights: number[],
  layers: number[],
  cx: number,
  cz: number,
  flatRadius: number,
  blendRadius: number,
  targetH: number,
  layerIdx?: number,
  terrainSize = IslandTerrain.gridSize,
  worldRadius = IslandTerrain.radius
) {
  const size = terrainSize;
  const width = size + 1;
  const step = (2 * worldRadius) / size;
  for (let row = 0; row < width; row++) {
    for (let col = 0; col < width; col++) {
      const vx = -worldRadius + col * step;
      const vz = -worldRadius + row * step;
      const d = Math.hypot(vx - cx, vz - cz);
      if (d > blendRadius) continue;
      const idx = row * width + col;
      if (d <= flatRadius) {
        heights[idx] = targetH;
        if (layerIdx !== undefined) layers[idx] = layerIdx;
      } else {
        const s = quinticSmooth((d - flatRadius) / Math.max(0.01, blendRadius - flatRadius));
        heights[idx] = targetH * (1 - s) + heights[idx] * s;
        if (layerIdx !== undefined && s < 0.35) layers[idx] = layerIdx;
      }
    }
  }
}

function carveLakeBasin(
  heights: number[],
  layers: number[],
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  bedHeight: number,
  terrainSize = IslandTerrain.gridSize,
  worldRadius = IslandTerrain.radius
) {
  const size = terrainSize;
  const width = size + 1;
  const step = (2 * worldRadius) / size;
  for (let row = 0; row < width; row++) {
    for (let col = 0; col < width; col++) {
      const vx = -worldRadius + col * step;
      const vz = -worldRadius + row * step;
      const u = Math.hypot((vx - cx) / rx, (vz - cz) / rz);
      if (u > 1.55) continue;
      const idx = row * width + col;
      if (u <= 0.72) {
        heights[idx] = bedHeight;
        layers[idx] = 1; // sandy lake bed
      } else {
        const t = quinticSmooth((u - 0.72) / (1.55 - 0.72));
        heights[idx] = bedHeight * (1 - t) + heights[idx] * t;
        if (u < 1.12) layers[idx] = 1; // sandy shoreline
        else if (u < 1.32 && layers[idx] === 0) layers[idx] = 4; // mossy bank
      }
    }
  }
}

export const BuddiesLandmarks = (() => {
  const caveMouthWorld: [number, number] = [MountainCave.x, MountainCave.z + 4.5];
  const caveInteriorWorld = fromMountainCaveLocal(0.6, -7.8);
  const homeClearingWorld: [number, number] = [34, 92];
  const lakeCenterWorld: [number, number] = [-48, -62];
  const dockSpotWorld: [number, number] = [-31, -55];
  const campfireWorld: [number, number] = [-23, -46];
  const tavernWorld: [number, number] = [104, -71];
  const portalWorld: [number, number] = [115, -77];
  const startWorld: [number, number] = [-112, 93];

  const toB = (wx: number, wz: number): BoardPoint => IslandTerrain.worldToBoard(wx, wz);

  return {
    startWorld,
    caveMouthWorld,
    caveInteriorWorld,
    homeClearingWorld,
    lakeCenterWorld,
    dockSpotWorld,
    campfireWorld,
    tavernWorld,
    portalWorld,
    startBoard: toB(...startWorld),
    caveSignBoard: toB(-90, 79),
    caveInteriorBoard: toB(...caveInteriorWorld),
    homeSignBoard: toB(-16, 63),
    homeCottageBoard: toB(38, 96),
    porcupineBoard: toB(31, 88),
    lakeSignBoard: toB(6, 4),
    dockBoard: toB(...dockSpotWorld),
    campfireBoard: toB(...campfireWorld),
    vultureBoard: toB(-27, -51),
    tavernBoard: toB(...tavernWorld),
    portalBoard: toB(...portalWorld),
  };
})();

export function createBuddiesTerrain(): TerrainData {
  const base = createInitialTerrain();
  const heights = base.heights.slice();
  const layers = base.layers.slice();

  // 1. Detour spur into the Mountain Cave mouth (SW trail -> cave)
  const caveSpur = samplePolylineSpline(
    [
      [-94, 83],
      [-86, 76],
      [MountainCave.x + 2, MountainCave.z + 5.5],
      [MountainCave.x, MountainCave.z + 1.5],
    ],
    60
  );
  carveRoadCorridor(heights, layers, caveSpur, 1.8, 3.8, 6, 0.2);

  // 2. Detour spur off-road South-Southeast to Porcupine's Home Clearing
  const homeSpur = samplePolylineSpline(
    [
      [-20, 62],
      [-2, 71],
      [17, 83],
      [33, 91],
    ],
    80
  );
  carveRoadCorridor(heights, layers, homeSpur, 1.9, 4.0, 6, 0.24);
  levelPlazaCircle(heights, layers, 35, 92, 11.5, 19.5, 1.45, 0);
  // Subtle sandy garden path inside clearing
  levelPlazaCircle(heights, layers, 32, 89, 5.2, 8.5, 1.45, 6);

  // 3. Long scenic Northern Detour off the main road to Whispering Forest Lake & Village Dock
  const lakeSpur = samplePolylineSpline(
    [
      [12, 0],
      [-4, -18],
      [-18, -38],
      [-28, -50],
    ],
    80
  );
  carveRoadCorridor(heights, layers, lakeSpur, 1.9, 4.1, 6, 0.25);

  // Carve shimmering natural Forest Lake basin below waterLevel (-1.65)
  carveLakeBasin(heights, layers, -48, -62, 22, 16, IslandTerrain.waterLevel - 1.75);
  // Level cozy lakeside Village Clearing beside the dock
  levelPlazaCircle(heights, layers, -24, -47, 9.0, 15.5, 1.15, 4);

  // 4. Final Destination Courtyard for Woodland Tavern + Feast Reward Altar
  levelPlazaCircle(heights, layers, 108, -73, 14.5, 23.0, 1.55, 5);

  // Add lush cattails/reeds/flowers around the lake & clearings while keeping paths/plazas clean
  const extraScatter: ScatterItem[] = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const rx = -48 + Math.cos(a) * (20.5 + (i % 3) * 1.4);
    const rz = -62 + Math.sin(a) * (15.0 + (i % 3) * 1.2);
    // Keep dock & village approach clear
    if (Math.hypot(rx - -30, rz - -54) < 5.2) continue;
    extraScatter.push({
      id: uid(),
      kind: i % 3 === 0 ? 'cattail' : i % 3 === 1 ? 'reed' : 'fern',
      x: rx,
      z: rz,
      size: 0.95 + (i % 4) * 0.14,
      rotation: a,
    });
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    extraScatter.push({
      id: uid(),
      kind: i % 2 === 0 ? 'flower' : 'berryBush',
      x: 35 + Math.cos(a) * 12.2,
      z: 92 + Math.sin(a) * 12.2,
      size: 0.9 + (i % 3) * 0.12,
      rotation: a * 1.3,
    });
  }

  const clearedScatter = base.scatter.filter((item) => {
    const isTree = item.kind === 'tree' || item.kind === 'pine' || item.kind === 'oak' || item.kind === 'birch';
    if (distToSpline(caveSpur, item.x, item.z) < (isTree ? 3.8 : 2.1)) return false;
    if (distToSpline(homeSpur, item.x, item.z) < (isTree ? 4.0 : 2.2)) return false;
    if (distToSpline(lakeSpur, item.x, item.z) < (isTree ? 4.2 : 2.2)) return false;
    if (Math.hypot(item.x - 35, item.z - 92) < (isTree ? 12.5 : 8.5)) return false;
    if (Math.hypot((item.x + 48) / 24, (item.z + 62) / 18) < 1.08) return false;
    if (Math.hypot(item.x - -24, item.z - -47) < (isTree ? 9.5 : 5.5)) return false;
    if (Math.hypot(item.x - 108, item.z - -73) < (isTree ? 15.5 : 9.0)) return false;
    return true;
  });

  return {
    ...base,
    heights,
    layers,
    scatter: [...clearedScatter, ...extraScatter],
    revision: base.revision + 1,
  };
}

export function applyRiverhavenVillageToTerrain(base: TerrainData): TerrainData {
  const heights = base.heights.slice();
  const layers = base.layers.slice();
  const terrainSize = base.size;
  const terrainRadius = getTerrainRadius(base);

  // Safe plaza leveling that never fills in the meandering river channel
  const levelDryPad = (
    cx: number,
    cz: number,
    flatRadius: number,
    blendRadius: number,
    targetH: number,
    layerIdx?: number,
    minRiverDist = 6.2
  ) => {
    const size = terrainSize;
    const width = size + 1;
    const worldRadius = terrainRadius;
    const step = (2 * worldRadius) / size;
    for (let row = 0; row < width; row++) {
      for (let col = 0; col < width; col++) {
        const vx = -worldRadius + col * step;
        const vz = -worldRadius + row * step;
        const d = Math.hypot(vx - cx, vz - cz);
        if (d > blendRadius) continue;
        const rDist = IslandRiver.distanceTo(vx, vz);
        if (rDist < minRiverDist) continue;
        const idx = row * width + col;
        const riverFade = rDist < minRiverDist + 3.0 ? quinticSmooth((rDist - minRiverDist) / 3.0) : 1.0;
        if (d <= flatRadius) {
          heights[idx] = targetH * riverFade + heights[idx] * (1 - riverFade);
          if (layerIdx !== undefined && riverFade > 0.55) layers[idx] = layerIdx;
        } else {
          const s = quinticSmooth((d - flatRadius) / Math.max(0.01, blendRadius - flatRadius));
          const w = (1 - s) * riverFade;
          heights[idx] = targetH * w + heights[idx] * (1 - w);
          if (layerIdx !== undefined && s < 0.32 && riverFade > 0.65) layers[idx] = layerIdx;
        }
      }
    }
  };

  // 1. Gently grade all South Bank village shop pads & Town Square (~1.38m elevation)
  // Town Square cobblestone plaza (-10, 54) with packed-dirt apron
  levelDryPad(-10, 54, 10.5, 17.5, 1.38, 6);
  levelDryPad(-10, 54, 6.8, 10.2, 1.38, 5);

  // Shop pads ringing the Town Square & lanes
  levelDryPad(-11, 36, 5.2, 9.5, 1.38, 6); // Blacksmith raised forge yard
  levelDryPad(-25, 39, 5.0, 9.0, 1.38, 0); // Greengrocer
  levelDryPad(-33, 52, 5.0, 9.0, 1.38, 0); // Butcher
  levelDryPad(-21, 70, 6.5, 11.2, 1.42, 0); // Tavern & Hitching Yard
  levelDryPad(-2, 70, 5.2, 9.5, 1.4, 0);   // Bakery
  levelDryPad(15, 68, 5.4, 9.8, 1.42, 5);  // Cut-Stone Bank
  levelDryPad(12, 56, 5.0, 9.2, 1.4, 0);   // Mercantile Store
  levelDryPad(4, 46, 5.2, 9.2, 1.38, 0);   // Apothecary & Herbalist

  // Riverfront industry & timber yard pads (Watermill high & dry on south bank, Silo beside it)
  levelDryPad(-1.5, 36.5, 4.8, 8.4, 1.38, 6, 5.8); // Watermill & rotating wheel on dry bank
  levelDryPad(-6.6, 40.2, 3.4, 6.4, 1.38, 0, 6.2); // Grain Silo courtyard mound
  levelDryPad(-18, 14.5, 4.8, 8.2, 1.24, 6, 5.4); // Boathouse south riverbank
  levelDryPad(-36, 26, 6.5, 11.2, 1.42, 6);       // Lumber Mill & Chopping Yard

  // Covered Wooden Bridge abutments (South Bank -> North Bank across IslandRiver at (16, 39))
  levelDryPad(10.5, 44.8, 3.4, 6.6, 1.32, 6, 5.3);
  levelDryPad(21.5, 32.8, 3.4, 6.6, 1.32, 6, 5.3);

  // North Bank Orchard & Gardens (30, 22) and Livestock Pasture Yards (34, -2)
  levelDryPad(30, 22, 9.5, 15.5, 1.38, 0, 6.6);
  levelDryPad(34, -2, 10.5, 16.5, 1.42, 0, 7.0);

  // 2. Carve organic packed-dirt village streets & country lanes connecting every district
  const mainApproachRoad = samplePolylineSpline(
    [
      [-106, 84],
      [-92, 78],
      [-80, 72],
      [-62, 66],
      [-40, 58],
      [-26, 56],
      [-10, 54],
      [6, 51],
      [10.8, 44.7],
    ],
    180
  );
  const eastBridgeVillageRoad = samplePolylineSpline(
    [
      [6, 51],
      [18, 56],
      [34, 58],
      [48.3, 57.5],
    ],
    90
  );
  const northBankRoad = samplePolylineSpline(
    [
      [21.2, 33.0],
      [26, 26],
      [30, 22],
      [32, 10],
      [34, -2],
    ],
    100
  );
  const northBridgeLinkRoad = samplePolylineSpline(
    [
      [26, 26],
      [35, 34],
      [43.7, 41.0],
    ],
    65
  );
  const southShopLoop = samplePolylineSpline(
    [
      [-26, 56],
      [-21, 63],
      [-10, 64],
      [3, 64],
      [14, 62],
      [10, 52],
    ],
    100
  );
  const riverAndMillLane = samplePolylineSpline(
    [
      [-10, 54],
      [-11, 41],
      [-6.6, 40.2],
      [-2.5, 38.8],
    ],
    70
  );
  const lumberAndBoatLane = samplePolylineSpline(
    [
      [-26, 56],
      [-28, 44],
      [-33, 30],
      [-24, 21],
      [-17, 14],
    ],
    95
  );

  carveRoadCorridor(heights, layers, mainApproachRoad, 2.35, 4.4, 6, 0.14, IslandTerrain.waterLevel + 0.55, terrainSize, terrainRadius);
  carveRoadCorridor(heights, layers, eastBridgeVillageRoad, 2.3, 4.3, 6, 0.14, IslandTerrain.waterLevel + 0.55, terrainSize, terrainRadius);
  carveRoadCorridor(heights, layers, northBankRoad, 2.15, 4.0, 6, 0.14, IslandTerrain.waterLevel + 0.55, terrainSize, terrainRadius);
  carveRoadCorridor(heights, layers, northBridgeLinkRoad, 2.1, 3.9, 6, 0.12, IslandTerrain.waterLevel + 0.55, terrainSize, terrainRadius);
  carveRoadCorridor(heights, layers, southShopLoop, 2.0, 3.8, 6, 0.12, IslandTerrain.waterLevel + 0.55, terrainSize, terrainRadius);
  carveRoadCorridor(heights, layers, riverAndMillLane, 1.95, 3.6, 6, 0.12, IslandTerrain.waterLevel + 0.55, terrainSize, terrainRadius);
  carveRoadCorridor(heights, layers, lumberAndBoatLane, 2.0, 3.8, 6, 0.14, IslandTerrain.waterLevel + 0.55, terrainSize, terrainRadius);

  // Re-stamp cobblestone center over Town Square after road grading
  levelDryPad(-10, 54, 6.4, 9.2, 1.38, 5);

  // 3. Clear blocking wild scatter from town pads, streets, bridge, dock, orchard & pastures
  const clearCircles: [number, number, number, number][] = [
    // [cx, cz, treeClearR, floraClearR]
    [-10, 54, 13.5, 11.2],  // Town Square
    [-40, 58, 6.2, 4.2],    // Entrance Arch
    [-26, 56, 5.0, 3.4],    // Notice Board
    [-11, 36, 7.8, 6.2],    // Blacksmith
    [-25, 39, 7.6, 5.8],    // Greengrocer
    [-33, 52, 7.6, 5.8],    // Butcher
    [-21, 70, 9.6, 7.6],    // Tavern & Hitching Yard
    [-2, 70, 7.8, 6.0],     // Bakery
    [15, 68, 7.8, 6.0],     // Bank
    [12, 56, 7.4, 5.6],     // Mercantile
    [4, 46, 7.6, 5.8],      // Apothecary
    [-1.5, 36.5, 7.2, 5.4], // Watermill (relocated to dry land)
    [-6.6, 40.2, 5.4, 4.0], // Grain Silo
    [-18, 14.5, 7.5, 5.8],  // Boathouse
    [-14, 10.2, 5.8, 4.6],  // River Dock
    [-36, 26, 9.2, 7.2],    // Lumber Mill
    [16, 39, 10.5, 8.8],    // Covered Bridge & approaches
    [46, 49.2, 11.2, 9.0],  // East Stone Arch Bridge & approaches
    [30, 22, 12.2, 10.2],   // Orchard & Gardens
    [34, -2, 13.2, 10.8],   // Livestock Pastures
  ];

  const allRoads = [
    mainApproachRoad,
    eastBridgeVillageRoad,
    northBankRoad,
    northBridgeLinkRoad,
    southShopLoop,
    riverAndMillLane,
    lumberAndBoatLane,
  ];
  const clearedScatter = base.scatter.filter((item) => {
    const isTree =
      item.kind === 'tree' ||
      item.kind === 'pine' ||
      item.kind === 'oak' ||
      item.kind === 'birch' ||
      item.kind === 'deadTree';
    const isRoadDetail =
      (item.kind === 'rock' && item.rockClass === 'pebble') ||
      ((item.kind === 'tallGrass' || item.kind === 'flower' || item.kind === 'fern') &&
        Math.hypot(item.x + 10, item.z - 54) > 14.5);
    for (const [cx, cz, tr, fr] of clearCircles) {
      if (Math.hypot(item.x - cx, item.z - cz) < (isTree ? tr : isRoadDetail ? Math.min(4.2, fr) : fr)) {
        return false;
      }
    }
    for (const road of allRoads) {
      if (distToSpline(road, item.x, item.z) < (isTree ? 4.6 : isRoadDetail ? 0.0 : 2.3)) {
        return false;
      }
    }
    return true;
  });

  // 4. Plant neat rows of climbable & shakeable fruit-bearing Orchard Oak Trees + scenic village greenery
  const villageScatter: ScatterItem[] = [];
  const orchardTreeSpots: [number, number, number][] = [
    [25.5, 25.5, 0.94],
    [30.5, 26.8, 1.02],
    [35.2, 25.0, 0.96],
    [25.8, 17.5, 1.0],
    [31.0, 17.0, 0.92],
    [35.8, 18.2, 1.04],
  ];
  for (let i = 0; i < orchardTreeSpots.length; i++) {
    const [ox, oz, sz] = orchardTreeSpots[i];
    villageScatter.push({
      id: uid(),
      kind: 'oak',
      x: ox,
      z: oz,
      size: sz,
      rotation: (i * 1.15) % (Math.PI * 2),
    });
  }

  // Framing storybook village perimeter trees, wildflowers & riverside reeds
  const scenicTrees: [number, number, 'oak' | 'birch', number][] = [
    [-46, 52, 'oak', 1.12],
    [-43, 66, 'birch', 1.04],
    [-33, 67, 'oak', 1.08],
    [-12, 79, 'oak', 1.15],
    [9, 78, 'birch', 1.02],
    [24, 72, 'oak', 1.1],
    [23, 56, 'birch', 0.98],
    [-44, 36, 'oak', 1.18],
    [-26, 16, 'birch', 0.96],
    [45, 22, 'oak', 1.12],
    [46, -4, 'oak', 1.16],
    [22, -10, 'birch', 1.0],
  ];
  for (let i = 0; i < scenicTrees.length; i++) {
    const [tx, tz, kind, sz] = scenicTrees[i];
    villageScatter.push({
      id: uid(),
      kind,
      x: tx,
      z: tz,
      size: sz,
      rotation: (i * 1.61) % (Math.PI * 2),
    });
  }

  const floralBorders: [number, number, ScatterItem['kind']][] = [
    [-38, 54.5, 'flower'],
    [-38, 61.5, 'flower'],
    [-28, 53, 'flower'],
    [-23, 59, 'flower'],
    [-16, 46, 'flower'],
    [-3, 47, 'flower'],
    [1, 61, 'flower'],
    [9, 63, 'flower'],
    [-15, 62, 'bush'],
    [-5, 62, 'bush'],
    [27, 22.5, 'berryBush'],
    [33.5, 21.8, 'berryBush'],
    [-11, 13.5, 'cattail'],
    [-12.2, 11.8, 'reed'],
    [-17, 9.2, 'cattail'],
    [-4, 24.5, 'reed'],
    [3.5, 28.2, 'cattail'],
    [13.5, 42.5, 'reed'],
  ];
  for (let i = 0; i < floralBorders.length; i++) {
    const [fx, fz, kind] = floralBorders[i];
    villageScatter.push({
      id: uid(),
      kind,
      x: fx,
      z: fz,
      size: 0.92 + (i % 3) * 0.14,
      rotation: i * 0.9,
    });
  }

  return {
    ...base,
    heights,
    layers,
    scatter: [...clearedScatter, ...villageScatter],
    revision: base.revision + 1,
  };
}

export function createFloatingIslandTerrain(): TerrainData {
  const size = 400;
  const worldRadius = 640;
  const width = size + 1;
  const step = (2 * worldRadius) / size;
  const heights = new Array<number>(width * width).fill(0);
  const layers = new Array<number>(width * width).fill(0);

  // Deterministic multi-octave BotW-style value noise helpers
  const hash2 = (x: number, z: number): number => {
    const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };
  const vNoise = (x: number, z: number): number => {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz);
    const b = hash2(ix + 1, iz);
    const c = hash2(ix, iz + 1);
    const d = hash2(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  };
  const fbm = (x: number, z: number, octaves = 4): number => {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    for (let o = 0; o < octaves; o++) {
      val += (vNoise(x * freq, z * freq) * 2 - 1) * amp;
      freq *= 2.04;
      amp *= 0.5;
    }
    return val;
  };
  const ridgedFbm = (x: number, z: number, octaves = 4): number => {
    let sum = 0;
    let amp = 0.55;
    let freq = 1;
    let weight = 1;
    for (let o = 0; o < octaves; o++) {
      let n = 1 - Math.abs(vNoise(x * freq, z * freq) * 2 - 1);
      n = n * n * weight;
      weight = Math.max(0.15, Math.min(1, n * 1.45));
      sum += n * amp;
      freq *= 2.12;
      amp *= 0.5;
    }
    return sum;
  };

  // Regional geometry constants
  const lakeCx = 272;
  const lakeCz = -195;
  const lakeRx = 112;
  const lakeRz = 88;
  const lakeWaterY = IslandTerrain.waterLevel + 0.22; // -1.43m emerald alpine surface

  const pondCx = 235;
  const pondCz = 215;
  const pondRx = 34;
  const pondRz = 27;
  const pondWaterY = IslandTerrain.waterLevel + 2.35; // +0.70m tranquil hillside spring pond

  const swampCx = -380;
  const swampCz = 225;
  const swampPools: { cx: number; cz: number; rx: number; rz: number }[] = [
    { cx: -395, cz: 282, rx: 32, rz: 24 },
    { cx: -318, cz: 192, rx: 28, rz: 22 },
    { cx: -432, cz: 145, rx: 26, rz: 20 },
  ];
  const swampWaterY = IslandTerrain.waterLevel + 0.14; // -1.51m murky dark bog water

  // Extended winding west & northeast river extensions connecting IslandRiver to sea cove & lake valley
  const islandRiverCenterZ = (x: number): number =>
    Math.sin(x * 0.036) * 32 + Math.cos(x * 0.017) * 16 + 6;
  const getFullRiverCenterZ = (vx: number): number => {
    if (vx >= -164 && vx <= 164) return islandRiverCenterZ(vx);
    if (vx < -164) {
      const dx = vx + 164;
      return islandRiverCenterZ(-164) - dx * 0.24 + Math.sin(dx * 0.025) * 14;
    }
    const dx = vx - 164;
    return islandRiverCenterZ(164) - dx * 0.55 + Math.cos(dx * 0.022) * 18;
  };
  const getFullRiverDist = (vx: number, vz: number): number => {
    if (vx >= -162 && vx <= 162) return IslandRiver.distanceTo(vx, vz);
    if (vx < -280 || vx > 250) return 999;
    return Math.abs(vz - getFullRiverCenterZ(vx)) * 0.88;
  };

  // Complete BotW open-world dirt road network linking Hero Start -> Cavern -> Riverhaven -> Bridges -> every biome & Titanspine Peak!
  const heroToTownRoadPts: [number, number][] = [
    [-106, 84], // Hero Start & Skipper's Glade
    [-92, 78],
    [-80, 72],  // Past Shadowrock Cavern entrance trail
    [-62, 66],  // Wildflower fork
    [-40, 58],  // Riverhaven Entrance Arch
  ];
  const heroToTownRoad = samplePolylineSpline(heroToTownRoadPts, 100);

  const lakeRoadPts: [number, number][] = [
    [43.7, 41.0], // North abutment of East Stone Arch Bridge
    [56, 26],
    [78, 6],
    [108, -28],
    [132, -88],
    [146, -148], // Lakeside Cabin Cottage & Azure Pine Lake Cove
  ];
  const lakeRoad = samplePolylineSpline(lakeRoadPts, 150);

  const pondRoadPts: [number, number][] = [
    [48.3, 57.5], // South abutment of East Stone Arch Bridge
    [82, 86],
    [132, 138],
    [182, 184],
    [194, 194], // Pondside Glade Cottage & Whispering Lilypond
  ];
  const pondRoad = samplePolylineSpline(pondRoadPts, 145);

  const downsRoadPts: [number, number][] = [
    [-62, 66],
    [-68, 128],
    [-72, 202],
    [-72, 258], // Meadowbrook Thatch Cottage in Wildflower Downs
    [-12, 314],
    [70, 342], // Southern Sea-Bluff Cottage
  ];
  const downsRoad = samplePolylineSpline(downsRoadPts, 170);

  const westBridgeSouthPts: [number, number][] = [
    [-106, 84],
    [-126, 62],
    [-136, 46],
    [-144.1, 32.0], // South abutment of West Creek Stone Arch Bridge (-140, 24.7)
  ];
  const westBridgeNorthPts: [number, number][] = [
    [-135.9, 17.4], // North abutment of West Creek Stone Arch Bridge
    [-124, -18],
    [-104, -76],
    [-68, -135],
    [10, -162],
    [64, -172], // Joins North Mountain Approach Road
  ];
  const westBridgeRoad = [
    ...samplePolylineSpline(westBridgeSouthPts, 85),
    ...samplePolylineSpline(westBridgeNorthPts, 150),
  ];

  const swampTrailPts: [number, number][] = [
    [-126, 62], // Forks cleanly southwest from Hero -> West Bridge trail
    [-182, 96],
    [-242, 134],
    [-298, 172],
    [-350, 218],
    [-374, 236], // Witch Morgana's Dark Hollow Cottage
  ];
  const swampTrail = samplePolylineSpline(swampTrailPts, 170);

  const mountainApproachPts: [number, number][] = [
    [78, 6], // Forks north off Azure Pine Lake Road
    [72, -55],
    [64, -125],
    [64, -195],
    [74, -210], // Alpine Overlook Sky Lift base
    [88, -248],
    [95, -265], // Smoothly feeds base of Titanspine Spiral Road!
  ];
  const mountainApproachRoad = samplePolylineSpline(mountainApproachPts, 165);

  // Titanspine Peak (-45, -345) Spiral Mountain Road — 1.65 gentle switchback turns climbing to the summit overlook!
  const spiralPeakX = -45;
  const spiralPeakZ = -345;
  const spiralRx0 = 179.3;
  const spiralRz0 = 128.06;
  const spiralTheta0 = Math.atan2(80 / spiralRz0, 140 / spiralRx0);
  const mountainSpiralPts: [number, number][] = [];
  const spiralControlCount = 56;
  for (let i = 0; i <= spiralControlCount; i++) {
    const t = i / spiralControlCount;
    const ang = spiralTheta0 + t * Math.PI * 2 * 1.65;
    const shrinkX = 1 - 0.93 * t;
    const shrinkZ = 1 - 0.92 * t;
    mountainSpiralPts.push([
      Math.round((spiralPeakX + Math.cos(ang) * spiralRx0 * shrinkX) * 100) / 100,
      Math.round((spiralPeakZ + Math.sin(ang) * spiralRz0 * shrinkZ) * 100) / 100,
    ]);
  }
  const mountainSpiralRoad = samplePolylineSpline(mountainSpiralPts, 260);

  // 1. Sculpt organic continent topography across 640m radius
  for (let row = 0; row < width; row++) {
    for (let col = 0; col < width; col++) {
      const vx = -worldRadius + col * step;
      const vz = -worldRadius + row * step;
      const idx = row * width + col;

      const rad = Math.hypot(vx, vz);
      const ang = Math.atan2(vz, vx);
      // Natural coves, headlands & peninsulas near full 640m radius
      const coastRadius =
        595 +
        Math.sin(ang * 3 + 0.4) * 18 +
        Math.cos(ang * 5 - 1.1) * 12 +
        Math.sin(ang * 9 + 0.7) * 6;
      const coastRatio = rad / coastRadius;

      // Rolling natural terrain baseline
      const macroRoll =
        fbm(vx * 0.0048 + 4.1, vz * 0.0048 - 2.3, 4) * 6.8 +
        fbm(vx * 0.014 - 1.7, vz * 0.014 + 3.4, 3) * 2.2;
      let h = 2.6 + macroRoll;
      let layer = 0;

      // Blend down smoothly toward Riverhaven central river basin around (-10, 50)
      const hubDist = Math.hypot(vx + 6, vz - 46);
      if (hubDist < 128) {
        const w = 1 - quinticSmooth(Math.max(0, (hubDist - 62) / 66));
        const valleyH = 1.42 + fbm(vx * 0.016, vz * 0.016, 2) * 0.45;
        h = h * (1 - w) + valleyH * w;
      }

      // Colossal Northern Alpine Mountain Range (z < -95) dwarfing the landscape!
      if (vz < -45) {
        const northEnvelope = quinticSmooth(Math.min(1, (-45 - vz) / 170));
        const eastWestFade = 1 - quinticSmooth(Math.max(0, (Math.abs(vx + 30) - 380) / 180));
        // Multi-peak spine: Titanspine (-45,-340), Frostcrest (-295,-275), Pinecrest (165,-365)
        const p1 = Math.exp(-((vx + 45) ** 2 / 29000 + (vz + 345) ** 2 / 18000)) * 84;
        const p2 = Math.exp(-((vx + 295) ** 2 / 22000 + (vz + 275) ** 2 / 16000)) * 68;
        const p3 = Math.exp(-((vx - 165) ** 2 / 20000 + (vz + 365) ** 2 / 15000)) * 64;
        const spine = Math.exp(-((vz + 325 + Math.sin(vx * 0.009) * 42) ** 2) / 14500) * 34;
        const ridgeDetail = ridgedFbm(vx * 0.0065 + 7.2, vz * 0.0065 - 3.8, 4);
        const ridgeSculpt = 0.56 + ridgeDetail * 0.72;
        const mountainAdd =
          (p1 + p2 * 0.92 + p3 * 0.9 + spine) * northEnvelope * eastWestFade * ridgeSculpt;
        // Keep the Grand Conifer Lake valley open east of x = 135, z > -295
        const lakeDropMask =
          1 -
          0.92 *
            (1 -
              quinticSmooth(
                Math.min(1, Math.hypot((vx - lakeCx) / (lakeRx + 55), (vz - lakeCz) / (lakeRz + 45)))
              ));
        h += mountainAdd * Math.max(0.08, lakeDropMask);
      }

      // Southern foothill shoulder cradling Shadowrock Cavern at (-80, 67)
      const dCaveHill = Math.hypot((vx + 86) / 42, (vz - 50) / 34);
      if (dCaveHill < 1.25) {
        const cw = 1 - quinticSmooth(Math.max(0, (dCaveHill - 0.35) / 0.9));
        h = h * (1 - cw * 0.7) + (14.5 + ridgedFbm(vx * 0.03, vz * 0.03, 3) * 5.2) * (cw * 0.7);
      }

      // Wildflower Downs (South-Central & South-West rolling sunlit meadows)
      const dDowns = Math.hypot((vx + 20) / 195, (vz - 285) / 165);
      if (dDowns < 1.15) {
        const dw = 1 - quinticSmooth(Math.max(0, (dDowns - 0.3) / 0.85));
        const gentleDowns =
          3.4 +
          Math.sin(vx * 0.015 + 0.5) * 1.65 +
          Math.cos(vz * 0.018 - 0.4) * 1.45 +
          fbm(vx * 0.025, vz * 0.025, 3) * 1.2;
        h = h * (1 - dw * 0.78) + gentleDowns * (dw * 0.78);
      }

      // Far West Spooky Swamp Basin & Hummocks
      const dSwamp = Math.hypot((vx - swampCx) / 170, (vz - swampCz) / 195);
      if (dSwamp < 1.15) {
        const sw = 1 - quinticSmooth(Math.max(0, (dSwamp - 0.35) / 0.8));
        // Undulating mossy swamp hummocks weaving around murky low ground
        const hummock =
          -0.25 +
          fbm(vx * 0.026 + 9.4, vz * 0.026 - 5.1, 3) * 1.55 +
          Math.sin(vx * 0.045) * Math.cos(vz * 0.042) * 0.55;
        h = h * (1 - sw) + hummock * sw;
        if (sw > 0.45) {
          layer = h < -0.65 ? 8 : 4; // dark clumpy mud & damp swamp moss
        }
      }

      // Carve Spooky Swamp Murky Bayou Pools (below swampWaterY = -1.51m)
      for (const sp of swampPools) {
        const u = Math.hypot((vx - sp.cx) / sp.rx, (vz - sp.cz) / sp.rz);
        const wNoise = fbm(vx * 0.07, vz * 0.07, 2) * 0.16;
        const uu = u + wNoise;
        if (uu < 1.38) {
          if (uu < 0.75) {
            h = swampWaterY - 1.15;
            layer = 8;
          } else {
            const bt = quinticSmooth((uu - 0.75) / (1.38 - 0.75));
            h = (swampWaterY - 1.15) * (1 - bt) + h * bt;
            layer = bt < 0.55 ? 8 : 4;
          }
        }
      }

      // North-East Grand Conifer Lake & Central Island
      const lakeAng = Math.atan2(vz - lakeCz, vx - lakeCx);
      const lakeShoreWobble =
        1 + 0.14 * Math.sin(lakeAng * 3 + 0.8) + 0.08 * Math.cos(lakeAng * 5 - 1.4);
      const uLake = Math.hypot(
        (vx - lakeCx) / (lakeRx * lakeShoreWobble),
        (vz - lakeCz) / (lakeRz * lakeShoreWobble)
      );
      if (uLake < 1.38) {
        const dIsland = Math.hypot((vx - lakeCx) / 28, (vz - lakeCz) / 23);
        const islWobble = 1 + 0.12 * Math.sin(lakeAng * 4 - 0.5);
        const uIsl = dIsland / islWobble;
        const sandbarBlend =
          vx < lakeCx - 20 && vx > lakeCx - lakeRx * 0.95 && Math.abs(vz - lakeCz) < 12
            ? Math.exp(-((vz - lakeCz) ** 2) / 52) * 2.15
            : 0;
        const deepBedY = lakeWaterY - 3.6 + sandbarBlend;
        if (uIsl < 1.18) {
          // Central Pine Island rising proudly from the middle of the lake!
          if (uIsl < 0.62) {
            h = 5.4 + fbm(vx * 0.08, vz * 0.08, 3) * 1.9;
            layer = 4;
          } else {
            const it = quinticSmooth((uIsl - 0.62) / (1.18 - 0.62));
            h = (5.4 + fbm(vx * 0.08, vz * 0.08, 3) * 1.4) * (1 - it) + deepBedY * it;
            layer = it > 0.68 ? 1 : 0;
          }
        } else if (uLake < 0.82) {
          h = deepBedY;
          layer = 1;
        } else {
          const lt = quinticSmooth((uLake - 0.82) / (1.38 - 0.82));
          h = deepBedY * (1 - lt) + Math.max(h, lakeWaterY + 1.8) * lt;
          if (lt < 0.42) layer = 1;
          else if (lt < 0.72) layer = 4;
        }
      }

      // South-East Serene Lilypad Pond (elevated tranquil hillside spring at +0.70m)
      const uPond = Math.hypot((vx - pondCx) / pondRx, (vz - pondCz) / pondRz);
      const pondWobble = uPond + fbm(vx * 0.09, vz * 0.09, 2) * 0.11;
      if (pondWobble < 1.55) {
        const pondBedY = pondWaterY - 1.35;
        const rimTarget = pondWaterY + 0.95;
        if (pondWobble < 0.74) {
          h = pondBedY;
          layer = 1;
        } else if (pondWobble < 1.08) {
          const pt = quinticSmooth((pondWobble - 0.74) / (1.08 - 0.74));
          h = pondBedY * (1 - pt) + rimTarget * pt;
          layer = pt < 0.45 ? 1 : 4;
        } else {
          const rt = quinticSmooth((pondWobble - 1.08) / (1.55 - 1.08));
          h = rimTarget * (1 - rt) + h * rt;
          if (rt < 0.55) layer = 4;
        }
      }

      // Carve flowing IslandRiver channel cleanly through central valley + connect toward Lake & West cove
      const dRiv = getFullRiverDist(vx, vz);
      const rivHalfW = vx >= -162 && vx <= 162 ? 5.2 : 4.4;
      if (dRiv < rivHalfW + 5.8) {
        const rivBed = IslandTerrain.waterLevel - 1.85;
        if (dRiv <= rivHalfW * 0.72) {
          h = Math.min(h, rivBed);
          layer = 1;
        } else {
          const rt = quinticSmooth((dRiv - rivHalfW * 0.72) / (rivHalfW + 5.8 - rivHalfW * 0.72));
          h = rivBed * (1 - rt) + Math.max(h, IslandTerrain.waterLevel + 0.9) * rt;
          if (rt < 0.44) layer = 1;
          else if (rt < 0.76 && layer === 0) layer = 4;
        }
      }

      // Organic ocean coastline falloff near 600m radius
      if (coastRatio > 0.87) {
        const ct = quinticSmooth(Math.min(1, (coastRatio - 0.87) / 0.14));
        const seaBed = IslandTerrain.waterLevel - 3.3;
        h = h * (1 - ct) + seaBed * ct;
        if (h < IslandTerrain.waterLevel + 0.75) layer = 1;
      }

      // Natural elevation & biome splatting (snowy alpine crests, sheer rock cliffs, forest leaf-floor)
      const rockCheck = fbm(vx * 0.04, vz * 0.04, 2) * 3.5;
      if (h > 36 + rockCheck) {
        layer = 3; // alpine snow
      } else if (h > 14 + rockCheck * 0.8 && coastRatio <= 0.94) {
        layer = 2; // rugged cliff stone
      } else if (layer === 0) {
        const floorNoise = fbm(vx * 0.022 + 3.1, vz * 0.022 - 1.9, 2);
        if (vx > 110 && vz < -20 && floorNoise > 0.08) {
          layer = 7; // conifer pine needle & leaf forest floor
        } else if (floorNoise < -0.22) {
          layer = 4; // mossy hollows
        } else if (floorNoise > 0.24 && dDowns < 1.0) {
          layer = 9; // lush vibrant wildflower meadow patches
        }
      }

      heights[idx] = Math.round(h * 1000) / 1000;
      layers[idx] = layer;
    }
  }

  // 2. Grade Scenic BotW Country Roads, Bridge Abutments, Summit Overlook & Walkable Spiral Mountain Road
  const padHeightAt = (wx: number, wz: number, fallback: number): number => {
    const col = Math.max(0, Math.min(size, Math.round(((wx + worldRadius) / (2 * worldRadius)) * size)));
    const row = Math.max(0, Math.min(size, Math.round(((wz + worldRadius) / (2 * worldRadius)) * size)));
    return Math.max(IslandTerrain.waterLevel + 0.75, heights[row * width + col] ?? fallback);
  };

  // Level bridge abutments right up to the riverbank lip without filling the river channel
  const levelBridgeAbutment = (cx: number, cz: number, targetH: number) => {
    const stepM = (2 * worldRadius) / size;
    const flatR = 3.2;
    const blendR = 6.2;
    for (let row = 0; row < width; row++) {
      for (let col = 0; col < width; col++) {
        const vx = -worldRadius + col * stepM;
        const vz = -worldRadius + row * stepM;
        const d = Math.hypot(vx - cx, vz - cz);
        if (d > blendR) continue;
        if (IslandRiver.distanceTo(vx, vz) < 4.9) continue;
        const idx = row * width + col;
        if (d <= flatR) {
          heights[idx] = targetH;
          layers[idx] = 6;
        } else {
          const s = quinticSmooth((d - flatR) / (blendR - flatR));
          heights[idx] = targetH * (1 - s) + heights[idx] * s;
          if (s < 0.42) layers[idx] = 6;
        }
      }
    }
  };

  // Grade a smooth, flat-cross-section walkable mountain trail shelf along any steep climb spline
  const carveGradedMountainShelf = (
    samples: SplineSample[],
    enforceMonotonicClimb: boolean,
    anchorEndH?: number
  ) => {
    const n = samples.length;
    if (n < 2) return;
    const rawH = samples.map((s) => padHeightAt(s.x, s.z, 12));
    if (anchorEndH !== undefined) rawH[n - 1] = anchorEndH;
    // 11-tap Gaussian-style smoothing pass across sample heights
    const smoothH = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      let acc = 0;
      let wSum = 0;
      for (let k = -5; k <= 5; k++) {
        const j = Math.max(0, Math.min(n - 1, i + k));
        const w = 6 - Math.abs(k);
        acc += rawH[j] * w;
        wSum += w;
      }
      smoothH[i] = acc / wSum;
    }
    smoothH[0] = rawH[0];
    if (anchorEndH !== undefined) smoothH[n - 1] = anchorEndH;
    if (enforceMonotonicClimb) {
      const targetEnd = anchorEndH ?? Math.max(...smoothH);
      const startH = smoothH[0];
      for (let i = 1; i < n; i++) {
        const t = i / (n - 1);
        const eased = startH + (targetEnd - startH) * (t * t * (3 - 2 * t));
        const blended = smoothH[i] * 0.42 + eased * 0.58;
        smoothH[i] = Math.max(smoothH[i - 1] + 0.02, blended);
      }
    }

    const innerHalf = 2.55;
    const shoulderOuter = 3.55;
    const blendOuter = 7.4;
    for (let row = 0; row < width; row++) {
      for (let col = 0; col < width; col++) {
        const vx = -worldRadius + col * step;
        const vz = -worldRadius + row * step;
        let bestD = Number.POSITIVE_INFINITY;
        let bestIdx = 0;
        for (let i = 0; i < n; i++) {
          const d = Math.hypot(samples[i].x - vx, samples[i].z - vz);
          if (d < bestD) {
            bestD = d;
            bestIdx = i;
          }
        }
        if (bestD > blendOuter) continue;
        if (IslandRiver.distanceTo(vx, vz) < 6.0) continue;
        const idx = row * width + col;
        const targetH = Math.max(IslandTerrain.waterLevel + 0.75, smoothH[bestIdx]);
        if (bestD <= innerHalf) {
          heights[idx] = targetH - 0.07;
          layers[idx] = 6;
        } else {
          const s = (bestD - innerHalf) / (blendOuter - innerHalf);
          const w = 1 - quinticSmooth(s);
          heights[idx] = (targetH - 0.05) * w + heights[idx] * (1 - w);
          if (bestD <= shoulderOuter) {
            layers[idx] = bestD <= innerHalf + 0.45 ? 6 : 8;
          }
        }
      }
    }
  };

  carveRoadCorridor(heights, layers, heroToTownRoad, 2.4, 4.5, 6, 0.14, IslandTerrain.waterLevel + 0.65, size, worldRadius);
  carveRoadCorridor(heights, layers, lakeRoad, 2.35, 4.4, 6, 0.14, IslandTerrain.waterLevel + 0.65, size, worldRadius);
  carveRoadCorridor(heights, layers, pondRoad, 2.3, 4.3, 6, 0.12, IslandTerrain.waterLevel + 0.65, size, worldRadius);
  carveRoadCorridor(heights, layers, downsRoad, 2.35, 4.4, 6, 0.14, IslandTerrain.waterLevel + 0.65, size, worldRadius);
  carveRoadCorridor(heights, layers, westBridgeRoad, 2.3, 4.3, 6, 0.14, IslandTerrain.waterLevel + 0.65, size, worldRadius);
  carveRoadCorridor(heights, layers, swampTrail, 2.15, 4.1, 8, 0.12, IslandTerrain.waterLevel + 0.35, size, worldRadius);
  carveRoadCorridor(heights, layers, mountainApproachRoad, 2.35, 4.4, 6, 0.14, IslandTerrain.waterLevel + 0.65, size, worldRadius);

  // Smoothly grade the upper mountain approach & the 1.65-turn Spiral Road all the way to Titanspine Peak!
  const summitH = Math.max(76, padHeightAt(spiralPeakX, spiralPeakZ, 82));
  carveGradedMountainShelf(mountainApproachRoad.slice(72), false);
  carveGradedMountainShelf(mountainSpiralRoad, true, summitH - 0.6);

  // Titanspine Peak Summit Overlook Pad (-45, -345)
  levelPlazaCircle(heights, layers, spiralPeakX, spiralPeakZ, 8.0, 14.5, summitH, 3, size, worldRadius);
  // Stamp dirt trail landing right at summit signpost (-42, -335)
  levelPlazaCircle(heights, layers, -42, -335, 3.4, 6.2, summitH - 0.15, 6, size, worldRadius);

  // East Stone Arch Bridge near Riverhaven (46, 49.2, rot 16) dry flush abutments
  levelBridgeAbutment(48.3, 57.5, 1.38);
  levelBridgeAbutment(43.7, 41.0, 1.38);

  // West Creek Stone Arch Bridge (-140, 24.7, rot -29) dry flush abutments over IslandRiver
  levelBridgeAbutment(-144.1, 32.0, 1.38);
  levelBridgeAbutment(-135.9, 17.4, 1.38);

  // Witch's Hollow pad in the Spooky Swamp (-378, 232)
  levelPlazaCircle(heights, layers, -378, 232, 7.6, 13.5, 0.55, 4, size, worldRadius);
  // Wildflower Downs Cottage (-72, 265)
  levelPlazaCircle(heights, layers, -72, 265, 6.8, 12.2, padHeightAt(-72, 265, 3.2), 0, size, worldRadius);
  // Southern Bluff Cottage (74, 345)
  levelPlazaCircle(heights, layers, 74, 345, 6.8, 12.2, padHeightAt(74, 345, 3.5), 0, size, worldRadius);
  // Lakeside Conifer Cottage (146, -152)
  levelPlazaCircle(heights, layers, 146, -152, 6.8, 12.2, Math.max(1.8, padHeightAt(146, -152, 2.4)), 7, size, worldRadius);
  // Pondside Glade Cottage (192, 198)
  levelPlazaCircle(heights, layers, 192, 198, 6.4, 11.4, pondWaterY + 1.15, 0, size, worldRadius);
  // Central Island Treasure Shrine Nook (272, -195)
  levelPlazaCircle(heights, layers, lakeCx, lakeCz, 6.5, 11.5, 5.45, 5, size, worldRadius);
  // Mountain Overlook Sky Lift Landing Nooks
  levelPlazaCircle(heights, layers, 74, -210, 6.5, 11.5, 14.2, 6, size, worldRadius);
  levelPlazaCircle(heights, layers, 86, -242, 7.2, 12.5, 24.5, 6, size, worldRadius);

  // Carve Shadowrock Cavern accessible mouth pocket at (-80, 67)
  for (let row = 0; row < width; row++) {
    for (let col = 0; col < width; col++) {
      const vx = -worldRadius + col * step;
      const vz = -worldRadius + row * step;
      const loc = toMountainCaveLocal(vx, vz);
      if (loc.lz <= 10.5 && loc.lz >= -6.5 && Math.abs(loc.lx) <= 8.5) {
        const edgeFadeX = Math.max(0, 1 - Math.abs(loc.lx) / 8.5);
        const edgeFadeZ = loc.lz > 5.0 ? Math.max(0, 1 - (loc.lz - 5.0) / 5.5) : 1;
        const w = Math.min(1, edgeFadeX * edgeFadeZ * 1.4);
        const idx = row * width + col;
        heights[idx] = heights[idx] * (1 - w) + (MountainCave.floorY - 0.14) * w;
        if (w > 0.4) layers[idx] = 2;
      }
    }
  }

  // 3. Populate Rich Regional Scatter Across Every Biome
  const scatter: ScatterItem[] = [];
  const sampleH = (wx: number, wz: number): number => {
    const col = Math.max(0, Math.min(size, Math.round(((wx + worldRadius) / (2 * worldRadius)) * size)));
    const row = Math.max(0, Math.min(size, Math.round(((wz + worldRadius) / (2 * worldRadius)) * size)));
    return heights[row * width + col] ?? 0;
  };
  const isNearRoad = (wx: number, wz: number, tol: number): boolean =>
    distToSpline(heroToTownRoad, wx, wz) < tol ||
    distToSpline(lakeRoad, wx, wz) < tol ||
    distToSpline(pondRoad, wx, wz) < tol ||
    distToSpline(downsRoad, wx, wz) < tol ||
    distToSpline(westBridgeRoad, wx, wz) < tol ||
    distToSpline(swampTrail, wx, wz) < tol ||
    distToSpline(mountainApproachRoad, wx, wz) < tol ||
    distToSpline(mountainSpiralRoad, wx, wz) < tol;

  const isClearingPad = (wx: number, wz: number): boolean =>
    Math.hypot(wx + 378, wz - 232) < 10.5 || // Witch's Cottage
    Math.hypot(wx + 72, wz - 265) < 9.5 || // Wildflower Cottage
    Math.hypot(wx - 74, wz - 345) < 9.5 || // Bluff Cottage
    Math.hypot(wx - 146, wz + 152) < 9.5 || // Lakeside Cottage
    Math.hypot(wx - 192, wz - 198) < 9.0 || // Pondside Cottage
    Math.hypot(wx - 46, wz - 49.2) < 12.0 || // East Stone Arch Bridge
    Math.hypot(wx + 140, wz - 24.7) < 12.0 || // West Creek Stone Arch Bridge
    Math.hypot(wx + 106, wz - 84) < 8.5 || // Hero Start & Skipper clearing
    Math.hypot(wx + 80, wz - 67) < 12.5 || // MountainCave mouth
    Math.hypot(wx - 74, wz + 210) < 8.0 ||
    Math.hypot(wx - 86, wz + 242) < 8.0 ||
    Math.hypot(wx - spiralPeakX, wz - spiralPeakZ) < 12.5 || // Titanspine Summit overlook
    (wx > -48 && wx < 52 && wz > -12 && wz < 84); // Riverhaven central town (handled by applyRiverhavenVillageToTerrain)

  // Deterministic pseudo-random scatter generator (Fibonacci / golden-angle organic spacing)
  const goldenAngle = 2.399963229728653;

  // A) Grand Conifer Lake District (ultra-dense towering pine forests blanketing coves, shores & eastern ridges)
  for (let i = 0; i < 5400; i++) {
    const a = i * goldenAngle;
    const dist = 34 + Math.sqrt(i / 5400) * 310;
    const wx = lakeCx + Math.cos(a) * dist * 1.15;
    const wz = lakeCz + Math.sin(a) * dist * 0.96;
    if (wx < 45 || wx > 595 || wz < -555 || wz > 65) continue;
    if (isClearingPad(wx, wz) || isNearRoad(wx, wz, 4.5) || getFullRiverDist(wx, wz) < 7.5) continue;
    const h = sampleH(wx, wz);
    if (h < lakeWaterY + 0.55 || h > 47) continue;
    const groveNoise = fbm(wx * 0.014 + 1.4, wz * 0.014 - 2.8, 2);
    const r = hash2(wx, wz);
    // Keep only tiny scenic clearings in an otherwise deep, towering evergreen forest
    if (groveNoise < -0.44 && r < 0.35) continue;
    const kind: ScatterItem['kind'] =
      r < 0.78
        ? 'pine'
        : r < 0.85
        ? 'birch'
        : r < 0.9
        ? 'rock'
        : r < 0.95
        ? 'fern'
        : r < 0.98
        ? 'bush'
        : 'mushroom';
    scatter.push({
      id: uid(),
      kind,
      x: wx,
      z: wz,
      size:
        kind === 'pine'
          ? 0.98 + hash2(wz, wx) * 0.88
          : kind === 'birch'
          ? 0.92 + hash2(wz, wx) * 0.54
          : 0.8 + hash2(wz, wx) * 0.55,
      rotation: (r * Math.PI * 2) % (Math.PI * 2),
    });
  }

  // Central Conifer Island trees & boulders
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2 + 0.2;
    const rDist = 6.2 + (i % 5) * 3.1;
    const wx = lakeCx + Math.cos(a) * rDist;
    const wz = lakeCz + Math.sin(a) * rDist * 0.84;
    if (Math.hypot(wx - lakeCx, wz - lakeCz) < 5.5) continue;
    scatter.push({
      id: uid(),
      kind: i % 6 === 0 ? 'rock' : i % 7 === 0 ? 'fern' : 'pine',
      x: wx,
      z: wz,
      size: 0.94 + (i % 4) * 0.22,
      rotation: a * 1.3,
    });
  }

  // Grand Lake shoreline reeds & cattails
  for (let i = 0; i < 84; i++) {
    const a = (i / 84) * Math.PI * 2;
    const wob = 1 + 0.14 * Math.sin(a * 3 + 0.8) + 0.08 * Math.cos(a * 5 - 1.4);
    const wx = lakeCx + Math.cos(a) * (lakeRx * wob * (0.95 + (i % 3) * 0.04));
    const wz = lakeCz + Math.sin(a) * (lakeRz * wob * (0.95 + (i % 3) * 0.04));
    if (Math.hypot(wx - 146, wz + 152) < 12) continue;
    scatter.push({
      id: uid(),
      kind: i % 2 === 0 ? 'cattail' : 'reed',
      x: wx,
      z: wz,
      size: 0.9 + (i % 4) * 0.14,
      rotation: a,
    });
  }

  // B) South-East Serene Lilypad Pond — dense floating lilypads + lotus blooms + reeds + cattails
  for (let i = 0; i < 72; i++) {
    const a = i * goldenAngle;
    const rr = 0.16 + Math.sqrt(i / 72) * 0.72;
    const wx = pondCx + Math.cos(a) * pondRx * rr;
    const wz = pondCz + Math.sin(a) * pondRz * rr;
    scatter.push({
      id: uid(),
      kind: 'lilypad',
      x: wx,
      z: wz,
      size: 0.82 + hash2(wx * 3, wz * 3) * 0.56,
      rotation: (hash2(wz, wx) * Math.PI * 2) % (Math.PI * 2),
    });
  }
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const rScale = 0.94 + (i % 3) * 0.06;
    const wx = pondCx + Math.cos(a) * pondRx * rScale;
    const wz = pondCz + Math.sin(a) * pondRz * rScale;
    scatter.push({
      id: uid(),
      kind: i % 3 === 0 ? 'cattail' : i % 3 === 1 ? 'reed' : 'fern',
      x: wx,
      z: wz,
      size: 0.92 + (i % 4) * 0.16,
      rotation: a + 0.4,
    });
  }

  // B2) Whispering Lilypond Glade Woods — lush dense birches, oaks & pines framing the pond & cottage
  for (let i = 0; i < 920; i++) {
    const a = i * goldenAngle + 0.35;
    const dist = 31 + Math.sqrt(i / 920) * 135;
    const wx = pondCx + Math.cos(a) * dist * 1.08;
    const wz = pondCz + Math.sin(a) * dist * 0.98;
    if (Math.hypot((wx - pondCx) / (pondRx + 5.0), (wz - pondCz) / (pondRz + 5.0)) < 1.0) continue;
    if (isClearingPad(wx, wz) || isNearRoad(wx, wz, 4.2)) continue;
    const h = sampleH(wx, wz);
    if (h < IslandTerrain.waterLevel + 0.65 || h > 24) continue;
    const r = hash2(wx * 1.5, wz * 1.9);
    const kind: ScatterItem['kind'] =
      r < 0.38 ? 'birch' : r < 0.68 ? 'oak' : r < 0.84 ? 'pine' : r < 0.92 ? 'fern' : 'berryBush';
    scatter.push({
      id: uid(),
      kind,
      x: wx,
      z: wz,
      size: 0.92 + hash2(wz, wx) * 0.58,
      rotation: (r * Math.PI * 2) % (Math.PI * 2),
    });
  }

  // C) Wildflower Downs — lush undulating meadows full of colorful flower drifts & tallGrass
  for (let i = 0; i < 1450; i++) {
    const a = i * goldenAngle + 0.5;
    const dist = 24 + Math.sqrt(i / 1450) * 335;
    const wx = -15 + Math.cos(a) * dist * 1.05;
    const wz = 245 + Math.sin(a) * dist * 0.9;
    if (wx < -235 || wx > 390 || wz < 75 || wz > 555) continue;
    if (Math.hypot((wx - pondCx) / (pondRx + 6), (wz - pondCz) / (pondRz + 6)) < 1.05) continue;
    if (isClearingPad(wx, wz) || isNearRoad(wx, wz, 4.0)) continue;
    const h = sampleH(wx, wz);
    if (h < IslandTerrain.waterLevel + 0.65 || h > 20) continue;
    const r = hash2(wx * 1.7, wz * 1.3);
    scatter.push({
      id: uid(),
      kind:
        r < 0.52
          ? 'flower'
          : r < 0.78
          ? 'tallGrass'
          : r < 0.88
          ? 'bush'
          : 'berryBush',
      x: wx,
      z: wz,
      size: 0.88 + hash2(wz, wx) * 0.48,
      rotation: (r * Math.PI * 2) % (Math.PI * 2),
    });
  }

  // C2) Dense Countryside Woodland Groves & Copses weaving around sunlit Wildflower Downs clearings
  for (let i = 0; i < 2900; i++) {
    const a = i * goldenAngle + 1.85;
    const dist = 20 + Math.sqrt(i / 2900) * 350;
    const wx = 10 + Math.cos(a) * dist * 1.08;
    const wz = 250 + Math.sin(a) * dist * 0.92;
    if (wx < -245 || wx > 440 || wz < 65 || wz > 565) continue;
    if (Math.hypot((wx - pondCx) / (pondRx + 6), (wz - pondCz) / (pondRz + 6)) < 1.08) continue;
    if (isClearingPad(wx, wz) || isNearRoad(wx, wz, 4.4) || getFullRiverDist(wx, wz) < 7.2) continue;
    const h = sampleH(wx, wz);
    if (h < IslandTerrain.waterLevel + 0.7 || h > 26) continue;
    // Domain-modulated copses: dense wooded belts framing open flower-meadow clearings
    const copseNoise = fbm(wx * 0.0115 - 2.3, wz * 0.0115 + 1.9, 2);
    if (copseNoise < -0.2) continue;
    const r = hash2(wx * 2.3, wz * 1.1);
    const kind: ScatterItem['kind'] =
      r < 0.44 ? 'oak' : r < 0.76 ? 'birch' : r < 0.9 ? 'pine' : r < 0.96 ? 'bush' : 'berryBush';
    scatter.push({
      id: uid(),
      kind,
      x: wx,
      z: wz,
      size: 0.94 + hash2(wz, wx) * 0.64,
      rotation: (r * Math.PI * 2) % (Math.PI * 2),
    });
  }

  // D) Far West Spooky Swamp & Witch's Hollow — thick brooding deadwood forest draped in Spanish moss
  for (let i = 0; i < 2100; i++) {
    const a = i * goldenAngle + 1.1;
    const dist = 12 + Math.sqrt(i / 2100) * 245;
    const wx = swampCx + Math.cos(a) * dist * 0.98;
    const wz = swampCz + Math.sin(a) * dist * 1.08;
    if (wx < -585 || wx > -190 || wz < -60 || wz > 515) continue;
    if (isClearingPad(wx, wz) || isNearRoad(wx, wz, 4.3)) continue;
    const h = sampleH(wx, wz);
    if (h < swampWaterY - 0.38 || h > 13.5) continue;
    const r = hash2(wx * 2.1, wz * 2.7);
    const inPoolWater = h < swampWaterY - 0.12;
    if (inPoolWater) {
      if (r < 0.55) {
        scatter.push({
          id: uid(),
          kind: r < 0.25 ? 'lilypad' : r < 0.42 ? 'reed' : 'cattail',
          x: wx,
          z: wz,
          size: 0.9 + hash2(wz, wx) * 0.42,
          rotation: (r * Math.PI * 2) % (Math.PI * 2),
        });
      }
    } else {
      scatter.push({
        id: uid(),
        kind:
          r < 0.66
            ? 'deadTree'
            : r < 0.79
            ? 'fern'
            : r < 0.88
            ? 'mushroom'
            : r < 0.94
            ? 'rock'
            : 'reed',
        x: wx,
        z: wz,
        size: r < 0.66 ? 0.95 + hash2(wz, wx) * 0.72 : 0.85 + hash2(wz, wx) * 0.45,
        rotation: (r * Math.PI * 2) % (Math.PI * 2),
      });
    }
  }

  // E1) Colossal Northern Mountain Range — thick evergreen conifer forests blanketing ridges, flanks & alpine slopes
  for (let i = 0; i < 3600; i++) {
    const a = i * goldenAngle + 0.77;
    const dist = 30 + Math.sqrt(i / 3600) * 435;
    const wx = -90 + Math.cos(a) * dist * 1.18;
    const wz = -270 + Math.sin(a) * dist * 0.62;
    if (wx < -560 || wx > 215 || wz < -550 || wz > -36) continue;
    if (isClearingPad(wx, wz) || isNearRoad(wx, wz, 4.5) || getFullRiverDist(wx, wz) < 7.5) continue;
    const h = sampleH(wx, wz);
    if (h < IslandTerrain.waterLevel + 0.7 || h > 48) continue;
    const slopeNoise = fbm(wx * 0.015 + 3.1, wz * 0.015 - 1.7, 2);
    const r = hash2(wx * 1.37, wz * 1.91);
    if (slopeNoise < -0.46 && r < 0.35) continue;
    const kind: ScatterItem['kind'] =
      r < 0.84 ? 'pine' : r < 0.91 ? 'birch' : r < 0.97 ? 'rock' : 'bush';
    scatter.push({
      id: uid(),
      kind,
      x: wx,
      z: wz,
      size:
        kind === 'pine'
          ? 0.95 + hash2(wz, wx) * 0.85
          : kind === 'birch'
          ? 0.9 + hash2(wz, wx) * 0.48
          : 0.82 + hash2(wz, wx) * 0.55,
      rotation: (r * Math.PI * 2) % (Math.PI * 2),
    });
  }

  // F1) Dense Riverhaven Oak Woods — lush storybook oak forests ringing the village & nearby bridges
  for (let i = 0; i < 1250; i++) {
    const a = i * goldenAngle + 1.42;
    const dist = 44 + Math.sqrt(i / 1250) * 128;
    const wx = -2 + Math.cos(a) * dist;
    const wz = 42 + Math.sin(a) * dist;
    if (isClearingPad(wx, wz) || isNearRoad(wx, wz, 4.2) || getFullRiverDist(wx, wz) < 7.2) continue;
    const h = sampleH(wx, wz);
    if (h < IslandTerrain.waterLevel + 0.65 || h > 24) continue;
    const gladeNoise = fbm(wx * 0.016 - 4.1, wz * 0.016 + 2.6, 2);
    const r = hash2(wx * 2.13, wz * 1.73);
    if (gladeNoise < -0.4 && r < 0.4) continue;
    const kind: ScatterItem['kind'] =
      r < 0.72 ? 'oak' : r < 0.88 ? 'birch' : r < 0.95 ? 'bush' : 'fern';
    scatter.push({
      id: uid(),
      kind,
      x: wx,
      z: wz,
      size:
        kind === 'oak' || kind === 'birch'
          ? 0.94 + hash2(wz, wx) * 0.62
          : 0.85 + hash2(wz, wx) * 0.45,
      rotation: (r * Math.PI * 2) % (Math.PI * 2),
    });
  }

  // E2) Western Woods, River Valleys & Outer Coastal Bluffs (dense mixed BotW forests across remaining landmass)
  for (let i = 0; i < 3600; i++) {
    const a = i * goldenAngle + 2.1;
    const dist = 54 + Math.sqrt(i / 3600) * 530;
    const wx = Math.cos(a) * dist;
    const wz = Math.sin(a) * dist;
    if (wx > 55 && wz < 58) continue; // NE lake district covered above
    if (wx < -195 && wz > -55) continue; // Swamp covered above
    if (wz < -38 && wx > -555 && wx < 210) continue; // Mountain range covered above
    if (wx > -235 && wx < 420 && wz > 70 && wz < 555) continue; // Wildflower Downs covered above
    if (Math.hypot(wx + 2, wz - 42) < 162) continue; // Village Oak Belt covered above
    if (isClearingPad(wx, wz) || isNearRoad(wx, wz, 4.4) || getFullRiverDist(wx, wz) < 7.6) continue;
    const h = sampleH(wx, wz);
    if (h < IslandTerrain.waterLevel + 0.6 || h > 42) continue;
    const forestNoise = fbm(wx * 0.011 + 5.2, wz * 0.011 - 3.7, 2);
    const r = hash2(wx * 0.9, wz * 1.1);
    if (forestNoise < -0.4 && r < 0.35) continue;
    const kind: ScatterItem['kind'] =
      h > 13.5
        ? r < 0.78
          ? 'pine'
          : r < 0.9
          ? 'birch'
          : 'rock'
        : r < 0.42
        ? 'oak'
        : r < 0.68
        ? 'birch'
        : r < 0.88
        ? 'pine'
        : r < 0.94
        ? 'bush'
        : r < 0.98
        ? 'rock'
        : 'fern';
    scatter.push({
      id: uid(),
      kind,
      x: wx,
      z: wz,
      size:
        kind === 'pine' || kind === 'oak' || kind === 'birch'
          ? 0.94 + hash2(wz, wx) * 0.68
          : 0.84 + hash2(wz, wx) * 0.48,
      rotation: (r * Math.PI * 2) % (Math.PI * 2),
    });
  }

  // F2) BotW Road Details — Pebbles, Roadside Rocks, Weeds, Odd Wildflowers & Intermittent Center-Strip Grass Rows
  const decorateBotwDirtRoad = (
    samples: SplineSample[],
    opts: {
      sampleStep?: number;
      flowerChance?: number;
      allowCenterGrass?: boolean;
      maxElevation?: number;
    } = {}
  ) => {
    const stepN = opts.sampleStep ?? 1;
    const flowerChance = opts.flowerChance ?? 0.22;
    const allowCenter = opts.allowCenterGrass ?? true;
    const maxElev = opts.maxElevation ?? 38;
    for (let i = 2; i < samples.length - 2; i += stepN) {
      const s = samples[i];
      if (getFullRiverDist(s.x, s.z) < 7.6) continue;
      if (Math.hypot(s.x + 10, s.z - 54) < 28) continue; // Keep Village center clean
      if (Math.hypot(s.x - 46, s.z - 49.2) < 10.2) continue; // Keep East Stone Bridge clear
      if (Math.hypot(s.x + 140, s.z - 24.7) < 10.2) continue; // Keep West Stone Bridge clear
      if (isClearingPad(s.x, s.z)) continue;
      const h = sampleH(s.x, s.z);
      if (h < IslandTerrain.waterLevel + 0.35 || h > maxElev) continue;

      const nx = -s.tz;
      const nz = s.tx;
      const r0 = hash2(s.x * 1.13, s.z * 1.71);
      const r1 = hash2(s.x * 2.31 + 7.1, s.z * 0.93);
      const r2 = hash2(s.x * 0.67, s.z * 2.47 - 4.3);

      // 1. Intermittent small rows of grass right down the middle of worn two-track dirt roads
      if (allowCenter && h < 28) {
        const medianField = fbm(s.x * 0.048 + 2.1, s.z * 0.048 - 1.7, 2);
        if (medianField > 0.14 && r0 < 0.78) {
          const jitterLat = (r1 - 0.5) * 0.36;
          scatter.push({
            id: uid(),
            kind: 'tallGrass',
            x: s.x + nx * jitterLat,
            z: s.z + nz * jitterLat,
            size: 0.48 + r2 * 0.3,
            rotation: (r0 * Math.PI * 2) % (Math.PI * 2),
          });
        }
      }

      // 2. Shoulder pebbles (non-blocking), roadside weeds (tallGrass/fern), odd wildflowers & occasional rocks
      for (const side of [-1, 1]) {
        const rs = side < 0 ? r1 : r2;
        const rs2 = side < 0 ? r2 : r0;
        // Pebbles tucked naturally along the edge of the dirt track
        if (rs < 0.68) {
          const pebOff = 1.75 + rs2 * 1.25;
          scatter.push({
            id: uid(),
            kind: 'rock',
            rockClass: 'pebble',
            x: s.x + nx * side * pebOff + (r0 - 0.5) * 0.6,
            z: s.z + nz * side * pebOff + (r1 - 0.5) * 0.6,
            size: 0.18 + rs2 * 0.15,
            rotation: (rs * Math.PI * 2) % (Math.PI * 2),
          });
        }
        // Weeds, ferns & odd wildflowers along grassy verges
        if (rs2 < 0.62) {
          const vergeOff = 2.45 + rs * 1.45;
          const vx = s.x + nx * side * vergeOff;
          const vz = s.z + nz * side * vergeOff;
          let kind: ScatterItem['kind'] = 'tallGrass';
          if (s.x < -215 && s.z > 80) {
            kind = rs < 0.45 ? 'fern' : rs < 0.78 ? 'tallGrass' : 'mushroom';
          } else if (rs < flowerChance) {
            kind = 'flower';
          } else if (rs < flowerChance + 0.24) {
            kind = 'fern';
          }
          scatter.push({
            id: uid(),
            kind,
            x: vx,
            z: vz,
            size: kind === 'flower' ? 0.8 + rs2 * 0.35 : 0.68 + rs2 * 0.42,
            rotation: (rs2 * Math.PI * 2) % (Math.PI * 2),
          });
        }
        // Occasional small/medium boulders along outer verge or alpine bends
        if (rs > 0.86 || (h > 14 && rs > 0.74)) {
          const rockOff = 3.25 + rs2 * 1.1;
          scatter.push({
            id: uid(),
            kind: 'rock',
            rockClass: rs > 0.94 ? 'boulder' : 'rock',
            x: s.x + nx * side * rockOff,
            z: s.z + nz * side * rockOff,
            size: 0.42 + rs2 * 0.46,
            rotation: (r0 * Math.PI * 2) % (Math.PI * 2),
          });
        }
      }
    }
  };

  decorateBotwDirtRoad(heroToTownRoad, { flowerChance: 0.28 });
  decorateBotwDirtRoad(lakeRoad, { flowerChance: 0.22 });
  decorateBotwDirtRoad(pondRoad, { flowerChance: 0.34 });
  decorateBotwDirtRoad(downsRoad, { flowerChance: 0.38 });
  decorateBotwDirtRoad(westBridgeRoad, { flowerChance: 0.22 });
  decorateBotwDirtRoad(swampTrail, { flowerChance: 0.08, allowCenterGrass: true });
  decorateBotwDirtRoad(mountainApproachRoad, { flowerChance: 0.16, maxElevation: 42 });
  decorateBotwDirtRoad(mountainSpiralRoad, {
    sampleStep: 2,
    flowerChance: 0.1,
    allowCenterGrass: true,
    maxElevation: 72,
  });

  // 4. WaterBodies (Emerald Conifer Lake, Hillside Lilypad Pond, 3 Dark Swamp Bayous)
  const waterBodies: WaterBodyConfig[] = [
    {
      id: 'wb-conifer-lake',
      name: 'Azure Pine Lake',
      kind: 'lake',
      center: [lakeCx, lakeCz],
      radiusX: lakeRx,
      radiusZ: lakeRz,
      width: 24,
      waterLevelOffset: 0.22,
      waterColor: '#1E828E',
      deepMurkColor: '#0A2C3B',
      opacity: 0.88,
      clarity: 0.72,
      murkiness: 0.2,
      depth: 3.6,
      foamAmount: 0.72,
      waveSpeed: 0.82,
      windRipple: 0.68,
      flowSpeed: 0.14,
      flowAngleDeg: 35,
      bankSlope: 0.48,
      bankSmoothness: 0.7,
      shoreNoise: 0.28,
    },
    {
      id: 'wb-lilypad-pond',
      name: 'Whispering Lilypond',
      kind: 'pond',
      center: [pondCx, pondCz],
      radiusX: pondRx,
      radiusZ: pondRz,
      width: 12,
      waterLevelOffset: 2.35,
      waterColor: '#2E917B',
      deepMurkColor: '#123B32',
      opacity: 0.84,
      clarity: 0.78,
      murkiness: 0.18,
      depth: 1.5,
      foamAmount: 0.26,
      waveSpeed: 0.42,
      windRipple: 0.35,
      flowSpeed: 0.05,
      flowAngleDeg: 0,
      bankSlope: 0.55,
      bankSmoothness: 0.8,
      shoreNoise: 0.18,
    },
    ...swampPools.map((sp, idx): WaterBodyConfig => ({
      id: `wb-swamp-bog-${idx + 1}`,
      name: `Mirehollow Bog Pool ${idx + 1}`,
      kind: 'pond',
      center: [sp.cx, sp.cz],
      radiusX: sp.rx,
      radiusZ: sp.rz,
      width: 10,
      waterLevelOffset: 0.14,
      waterColor: '#2E3D26',
      deepMurkColor: '#10170C',
      opacity: 0.94,
      clarity: 0.14,
      murkiness: 0.92,
      depth: 1.4,
      foamAmount: 0.06,
      waveSpeed: 0.18,
      windRipple: 0.14,
      flowSpeed: 0.02,
      flowAngleDeg: 180,
      bankSlope: 0.68,
      bankSmoothness: 0.7,
      shoreNoise: 0.32,
    })),
  ];

  // Store authored RoadSplines on terrain so minimap & village walkers follow every island trail
  const toRoadSpline = (name: string, points: [number, number][], width = 4.6): RoadSpline => ({
    id: `road-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name,
    points,
    width,
    recessDepth: 0.14,
    bankSlopeAngle: 0.55,
    edgeTransition: 0.5,
    borderScatter: 'mixed',
    borderDensity: 0.45,
    borderRandomness: 0.55,
  });
  const worldRoads: RoadSpline[] = [
    toRoadSpline('Hero Trail to Riverhaven', heroToTownRoadPts, 4.8),
    toRoadSpline('Azure Pine Lake Road', lakeRoadPts, 4.7),
    toRoadSpline('Whispering Lilypond Road', pondRoadPts, 4.6),
    toRoadSpline('Wildflower Downs Lane', downsRoadPts, 4.7),
    toRoadSpline('West Creek Bridge Road', westBridgeSouthPts, 4.6),
    toRoadSpline('North Foothills Road', westBridgeNorthPts, 4.6),
    toRoadSpline('Mirehollow Swamp Trail', swampTrailPts, 4.3),
    toRoadSpline('Titanspine Mountain Approach', mountainApproachPts, 4.7),
    toRoadSpline('Titanspine Summit Spiral', mountainSpiralPts, 4.9),
  ];

  const shapedBase: TerrainData = {
    size,
    worldRadius,
    freeformWorld: true,
    heights,
    layers,
    scatter,
    waterBodies,
    roads: worldRoads,
    tallGrassPatchColor: '#7AC449',
    mountainConfig: {
      rockStartHeight: 14,
      snowStartHeight: 35,
      bandTransition: 0.35,
      roughness: 0.72,
      noiseType: 'ridged',
      noiseScale: 1.15,
      randomness: 0.6,
      autoSlopeWeathering: 0.75,
    },
    caves: [
      {
        id: 'cave-shadowrock-main',
        name: 'Shadowrock Cavern',
        x: MountainCave.x,
        z: MountainCave.z,
        rotation: 0,
        scale: 1,
        surfacePreset: 'mossyDrip',
        floorElevation: MountainCave.floorY,
      },
    ],
    revision: 2,
  };
  return applyRiverhavenVillageToTerrain(shapedBase);
}

export const DrivingWaypoints: [number, number][] = [
  [-98, 72],
  [-48, 88],
  [22, 84],
  [78, 48],
  [92, -16],
  [66, -74],
  [-4, -92],
  [-68, -68],
  [-98, -12],
  [-96, 42],
  [-98, 72],
];

export function createDrivingTerrain(): TerrainData {
  const base = createInitialTerrain();
  const heights = base.heights.slice();
  const layers = base.layers.slice();
  const trackSamples = samplePolylineSpline(DrivingWaypoints, 240);

  const size = IslandTerrain.gridSize;
  const width = size + 1;
  const worldRadius = IslandTerrain.radius;
  const step = (2 * worldRadius) / size;

  // Grade a fast, smooth, driveable forest rally loop (including raised earthen river causeways where loop crosses the river)
  for (let row = 0; row < width; row++) {
    for (let col = 0; col < width; col++) {
      const vx = -worldRadius + col * step;
      const vz = -worldRadius + row * step;
      const d = distToSpline(trackSamples, vx, vz);
      if (d > 9.8) continue;
      const idx = row * width + col;
      // Target gentle banked elevation (~1.2m, gently rising near scenic ridges)
      const targetTrackH = 1.15 + Math.sin(vx * 0.025) * 0.35 + Math.cos(vz * 0.025) * 0.3;
      if (d <= 4.4) {
        heights[idx] = targetTrackH;
        layers[idx] = 6; // wide packed forest dirt rally surface
      } else {
        const s = quinticSmooth((d - 4.4) / (9.8 - 4.4));
        heights[idx] = targetTrackH * (1 - s) + heights[idx] * s;
        if (d < 5.6) layers[idx] = 6;
      }
    }
  }

  // Clear trees & tall rocks cleanly off the racing corridor so vehicles never get snagged
  const cleared = base.scatter.filter((item) => {
    const isTree = item.kind === 'tree' || item.kind === 'pine' || item.kind === 'oak' || item.kind === 'birch';
    const d = distToSpline(trackSamples, item.x, item.z);
    if (d < (isTree ? 7.6 : 5.4)) return false;
    return true;
  });

  return {
    ...base,
    heights,
    layers,
    scatter: cleared,
    revision: base.revision + 1,
  };
}

export interface DrivingChasmGap {
  x: number;
  z: number;
  yawRad: number;
  width: number;
  length: number;
}

export interface CustomDrivingTrackOptions {
  waypoints: [number, number][];
  trackHalfWidth?: number;
  elevationBoost?: number;
  surfaceLayer?: number;
  chasmGaps?: DrivingChasmGap[];
  baseTerrain?: TerrainData;
}

export function createCustomDrivingTrackTerrain(options: CustomDrivingTrackOptions): TerrainData {
  const base = options.baseTerrain
    ? ensureUpgradedTerrain(options.baseTerrain)
    : createInitialTerrain();
  const heights = base.heights.slice();
  const layers = base.layers.slice();
  const pts = options.waypoints.length >= 2 ? options.waypoints : DrivingWaypoints;
  const trackSamples = samplePolylineSpline(pts, Math.max(200, pts.length * 24));

  const size = base.size;
  const width = size + 1;
  const worldRadius = getTerrainRadius(base);
  const step = (2 * worldRadius) / size;
  const trackHalfW = Math.max(3.2, Math.min(7.5, options.trackHalfWidth ?? 4.5));
  const shoulderW = trackHalfW + 5.2;
  const surfaceLayer = options.surfaceLayer ?? 6;
  const elevBoost = options.elevationBoost ?? 0.55;
  const chasms = options.chasmGaps ?? [];

  for (let row = 0; row < width; row++) {
    for (let col = 0; col < width; col++) {
      const vx = -worldRadius + col * step;
      const vz = -worldRadius + row * step;
      const d = distToSpline(trackSamples, vx, vz);
      const idx = row * width + col;

      if (d <= shoulderW) {
        const scenicWave =
          1.28 +
          elevBoost *
            (Math.sin(vx * 0.032) * 0.75 + Math.cos(vz * 0.028) * 0.65);
        const targetTrackH = Math.max(0.95, scenicWave);
        if (d <= trackHalfW) {
          heights[idx] = targetTrackH;
          layers[idx] = surfaceLayer;
        } else {
          const s = quinticSmooth((d - trackHalfW) / (shoulderW - trackHalfW));
          heights[idx] = targetTrackH * (1 - s) + Math.max(0.25, heights[idx]) * s;
          if (d < trackHalfW + 1.1) layers[idx] = surfaceLayer;
        }
      }

      // Carve jumpable canyon/water chasms across track segments
      for (const ch of chasms) {
        const dx = vx - ch.x;
        const dz = vz - ch.z;
        const sy = Math.sin(ch.yawRad);
        const cy = Math.cos(ch.yawRad);
        const along = dx * sy + dz * cy;
        const perp = dx * cy - dz * sy;
        const hl = Math.max(4.5, ch.length * 0.5);
        const hw = Math.max(6.0, ch.width * 0.5);
        const ax = Math.abs(along) / hl;
        const az = Math.abs(perp) / hw;
        if (ax <= 1.25 && az <= 1.18) {
          const rim = Math.max(ax, az);
          if (rim <= 0.78) {
            heights[idx] = IslandTerrain.waterLevel - 4.4;
            layers[idx] = 1;
          } else {
            const blend = quinticSmooth((rim - 0.78) / 0.47);
            const canyonFloor = IslandTerrain.waterLevel - 4.0;
            heights[idx] = canyonFloor * (1 - blend) + heights[idx] * blend;
            if (blend < 0.6) layers[idx] = 2; // rocky cliff rim
          }
        }
      }
    }
  }

  const cleared = base.scatter.filter((item) => {
    const isTree =
      item.kind === 'tree' || item.kind === 'pine' || item.kind === 'oak' || item.kind === 'birch';
    const d = distToSpline(trackSamples, item.x, item.z);
    if (d < (isTree ? trackHalfW + 3.4 : trackHalfW + 1.2)) return false;
    for (const ch of chasms) {
      if (Math.hypot(item.x - ch.x, item.z - ch.z) < Math.max(ch.width, ch.length) * 0.65) {
        return false;
      }
    }
    return true;
  });

  return {
    ...base,
    heights,
    layers,
    scatter: cleared,
    revision: base.revision + 1,
  };
}

export function carveWaterBodyIntoTerrain(
  rawTerrain: TerrainData,
  wb: WaterBodyConfig
): TerrainData {
  const terrain = ensureUpgradedTerrain(rawTerrain);
  const size = terrain.size;
  const width = size + 1;
  const worldRadius = getTerrainRadius(terrain);
  const step = (2 * worldRadius) / size;
  const heights = [...terrain.heights];
  const layers = [...terrain.layers];

  const waterY = IslandTerrain.waterLevel + wb.waterLevelOffset;
  const bedY = waterY - Math.max(0.5, wb.depth * 0.82);
  const bankSpread = 0.24 + wb.bankSlope * 0.9; // steeper = smaller shoulder
  const outerMult = 1 + bankSpread;

  if (wb.kind === 'river' || wb.kind === 'stream') {
    const pts: [number, number][] =
      wb.points && wb.points.length >= 2
        ? wb.points
        : [
            [wb.center[0] - wb.radiusX * 0.5, wb.center[1]],
            [wb.center[0] + wb.radiusX * 0.5, wb.center[1]],
          ];
    const samples = samplePolylineSpline(pts, 120);
    const innerHalf = Math.max(1.2, wb.width * 0.5);
    const outerHalf = innerHalf * (1 + 0.55 + wb.bankSlope * 1.1);
    for (let row = 0; row < width; row++) {
      for (let col = 0; col < width; col++) {
        const vx = -worldRadius + col * step;
        const vz = -worldRadius + row * step;
        const noise =
          wb.shoreNoise *
          (Math.sin(vx * 0.35 + vz * 0.28) * 0.8 + Math.cos(vz * 0.5 - vx * 0.2) * 0.5);
        const d = distToSpline(samples, vx, vz) + noise;
        if (d > outerHalf) continue;
        const idx = row * width + col;
        if (d <= innerHalf) {
          heights[idx] = Math.min(heights[idx], bedY);
          layers[idx] = 1;
        } else {
          const t = (d - innerHalf) / Math.max(0.1, outerHalf - innerHalf);
          const shaped = Math.pow(quinticSmooth(t), 1.35 - wb.bankSmoothness * 0.65);
          heights[idx] = bedY * (1 - shaped) + heights[idx] * shaped;
          if (t < 0.52) layers[idx] = 1;
          else if (t < 0.78 && layers[idx] === 0) layers[idx] = 4;
        }
      }
    }
  } else {
    const rx = Math.max(2, wb.radiusX);
    const rz = Math.max(2, wb.radiusZ);
    for (let row = 0; row < width; row++) {
      for (let col = 0; col < width; col++) {
        const vx = -worldRadius + col * step;
        const vz = -worldRadius + row * step;
        const ang = Math.atan2(vz - wb.center[1], vx - wb.center[0]);
        const wobble =
          1 +
          wb.shoreNoise *
            0.22 *
            (Math.sin(ang * 3 + wb.center[0] * 0.1) + Math.cos(ang * 5 - wb.center[1] * 0.1));
        const u = Math.hypot((vx - wb.center[0]) / (rx * wobble), (vz - wb.center[1]) / (rz * wobble));
        if (u > outerMult) continue;
        const idx = row * width + col;
        if (u <= 0.68) {
          heights[idx] = bedY;
          layers[idx] = 1;
        } else {
          const t = (u - 0.68) / Math.max(0.05, outerMult - 0.68);
          const shaped = Math.pow(quinticSmooth(t), 1.35 - wb.bankSmoothness * 0.65);
          heights[idx] = bedY * (1 - shaped) + heights[idx] * shaped;
          if (t < 0.45) layers[idx] = 1;
          else if (t < 0.75 && layers[idx] === 0) layers[idx] = 4;
        }
      }
    }
  }

  return {
    ...terrain,
    heights,
    layers,
    revision: terrain.revision + 1,
  };
}

/**
 * Carves the Nottingham Forest RPG Valley:
 * - Craggy 18-26m outer mountain perimeter framing the forest
 * - Meandering variable-width river with gravel ford, mossy banks (zero sand beach!), & stone-arch bridge crossing at (0, -14)
 * - Twin mountain crag peaks (-32, -26) & (-32, -40) separated by a steep chasm at (-32, -33) for the peak-to-peak rope bridge
 * - Level crossroads at (0, 34), village plaza terraces, sawmill riverbank, hilltop windmill mound, and trail to The Cursed Caves
 * - Lush leaves, dark clumpy dirt, moss, long grass patches, dense riverbank reeds/cattails & hedgerow borders
 */
export function carveRpgRiverGorgeTerrain(
  rawTerrain: TerrainData,
  bridgeX = 0,
  bridgeZ = -14
): TerrainData {
  const terrain = ensureUpgradedTerrain(rawTerrain);
  const size = terrain.size;
  const width = size + 1;
  const worldRadius = getTerrainRadius(terrain);
  const step = (2 * worldRadius) / size;
  const heights = [...terrain.heights];
  const layers = [...terrain.layers];

  const riverWaterY = IslandTerrain.waterLevel + 0.15;
  const riverBedY = riverWaterY - 2.25;
  const southBankTargetY = 1.65;
  const northBankTargetY = 1.85;

  const getRiverCenterZ = (vx: number): number => {
    const dxB = vx - bridgeX;
    // Passes directly under (bridgeX, bridgeZ) with smooth natural bends upstream & downstream
    return (
      bridgeZ +
      Math.sin(dxB * 0.062) * 3.65 * Math.min(1, Math.abs(dxB) / 7.5) +
      Math.sin(dxB * 0.145) * 1.15 * Math.min(1, Math.abs(dxB) / 14.0)
    );
  };

  const getRiverInnerHalfW = (vx: number): number => {
    // Variable width: wide pool near sawmill (x~20), tighter narrows under bridge
    const varMod = 0.5 + 0.5 * Math.sin(vx * 0.095 + 0.7);
    return 3.7 + varMod * 1.45;
  };

  // Helper distance to polyline for forest trails
  const distToPathSegs = (px: number, pz: number, pts: [number, number][]): number => {
    let minD = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const abx = bx - ax;
      const abz = bz - az;
      const lenSq = abx * abx + abz * abz || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
      const cx = ax + abx * t;
      const cz = az + abz * t;
      const d = Math.hypot(px - cx, pz - cz);
      if (d < minD) minD = d;
    }
    return minD;
  };

  const mainVillageRoad: [number, number][] = [
    [0, 42],
    [0, 34], // Hero Forest Crossroads
    [0, 14], // Village Plaza
    [0, -4],
    [bridgeX, bridgeZ], // Stone Arch Bridge
    [0, -25],
    [0, -34], // North Temple
  ];
  const caveTrail: [number, number][] = [
    [0, 34], // Branches west from Forest Crossroads
    [-16, 40],
    [-38, 49],
    [-62, 59],
    [-77, 66], // Mouth of The Cursed Caves
  ];
  const millTrail: [number, number][] = [
    [0, 34],
    [16, 30],
    [28, 27], // Windmill Hilltop
  ];
  const sawmillTrail: [number, number][] = [
    [0, 14],
    [14, 7],
    [22, -4], // River Sawmill
  ];
  const peakRampTrail: [number, number][] = [
    [0, -24],
    [-18, -24],
    [-32, -25], // Approach up to South Crag Peak for the Rope Bridge
  ];

  for (let row = 0; row < width; row++) {
    for (let col = 0; col < width; col++) {
      const vx = -worldRadius + col * step;
      const vz = -worldRadius + row * step;
      const idx = row * width + col;

      const radialDist = Math.hypot(vx, vz);
      if (radialDist > worldRadius * 0.92) continue;

      const riverCenterZ = getRiverCenterZ(vx);
      const dzRiver = vz - riverCenterZ;
      const absDz = Math.abs(dzRiver);
      const innerWaterHalfW = getRiverInnerHalfW(vx);
      const bankRimHalfW = innerWaterHalfW + 2.15;
      const plateauBlendHalfW = bankRimHalfW + 6.5;

      let h = Math.max(1.5, heights[idx]);
      let layer = 0;

      // Craggy Mountain Perimeter Ring (18-26m tall rugged forest rim beyond radius 54m)
      if (radialDist > 54 && absDz > 9.0) {
        const rimT = Math.min(1, (radialDist - 54) / 28);
        const ridgeNoise =
          0.68 +
          0.32 * Math.sin(vx * 0.08 + vz * 0.06) +
          0.18 * Math.cos(vx * 0.19 - vz * 0.17);
        const cragH = 1.65 + quinticSmooth(rimT) * (20.5 * ridgeNoise);
        h = Math.max(h, cragH);
      }

      // Twin High Crag Peaks connected by Peak-to-Peak Mountain Rope Bridge at (-32, -33)
      const dSouthPeak = Math.hypot((vx + 32) / 9.2, (vz + 25) / 6.8);
      const dNorthPeak = Math.hypot((vx + 32) / 9.2, (vz + 41) / 6.8);
      const dChasm = Math.hypot((vx + 32) / 6.2, (vz + 33) / 4.2);
      if (dSouthPeak < 1.35) {
        const pt = quinticSmooth(Math.max(0, 1 - dSouthPeak / 1.35));
        const plateauY = 8.4 + Math.sin(vx * 0.3) * 0.12;
        h = Math.max(h, 1.85 * (1 - pt) + plateauY * pt);
      }
      if (dNorthPeak < 1.35) {
        const pt = quinticSmooth(Math.max(0, 1 - dNorthPeak / 1.35));
        const plateauY = 8.6 + Math.cos(vz * 0.3) * 0.12;
        h = Math.max(h, 1.85 * (1 - pt) + plateauY * pt);
      }
      if (dChasm < 1.0) {
        // Steep craggy drop between the two mountain peaks so ONLY the rope bridge connects them
        const ct = quinticSmooth(1 - dChasm);
        h = h * (1 - ct) + (riverWaterY - 0.8) * ct;
      }

      // Sloped access trail climbing from (-16, -24) up to (-32, -25)
      if (vx <= -10 && vx >= -31 && Math.abs(vz + 24.5) < 4.2) {
        const climbU = Math.max(0, Math.min(1, (-10 - vx) / 18));
        const rampH = 1.85 + quinticSmooth(climbU) * 6.5;
        const sideW = 1 - quinticSmooth(Math.abs(vz + 24.5) / 4.2);
        h = h * (1 - sideW * 0.85) + rampH * (sideW * 0.85);
      }

      // Hilltop Windmill Mound at (28, 28)
      const dWindmill = Math.hypot((vx - 28) / 13.5, (vz - 28) / 13.5);
      if (dWindmill < 1.0) {
        const wt = quinticSmooth(1 - dWindmill);
        h = Math.max(h, 1.65 * (1 - wt) + 4.45 * wt);
      }

      // Meandering Nottingham River Channel & Mossy Banks (ZERO forced sand beach!)
      if (absDz <= innerWaterHalfW) {
        const depthFactor = 1 - Math.pow(absDz / innerWaterHalfW, 2) * 0.35;
        // Shallow gravel ford zone around vx in [14, 21] so heroes can wade or cross stone arch bridge
        const fordT =
          vx > 13 && vx < 22 ? Math.sin(((vx - 13) / 9) * Math.PI) : 0;
        const localBedY = riverBedY + fordT * 1.45;
        h = localBedY * depthFactor + (riverWaterY - 0.52) * (1 - depthFactor);
        layer = fordT > 0.35 ? 5 : 8; // cobble ford / dark river earth bed
      } else if (absDz <= bankRimHalfW) {
        const t = (absDz - innerWaterHalfW) / (bankRimHalfW - innerWaterHalfW);
        const s = quinticSmooth(t);
        const bankHighY = dzRiver >= 0 ? southBankTargetY : northBankTargetY;
        h = (riverWaterY - 0.45) * (1 - s) + bankHighY * s;
        // Lush mossy banks & dark damp clumpy earth meeting the water cleanly (no sand!)
        layer = t < 0.45 ? 8 : t < 0.82 ? 4 : 0;
      } else if (absDz <= plateauBlendHalfW) {
        const t = (absDz - bankRimHalfW) / (plateauBlendHalfW - bankRimHalfW);
        const s = quinticSmooth(t);
        const bankHighY = dzRiver >= 0 ? southBankTargetY : northBankTargetY;
        h = bankHighY * (1 - s) + Math.max(h, bankHighY) * s;
      } else {
        const minLandY = dzRiver >= 0 ? southBankTargetY - 0.15 : northBankTargetY - 0.1;
        if (radialDist < 54 && h < minLandY) {
          h = minLandY;
        }
      }

      // Level Oakhollow Village Plaza, Tavern/Blacksmith/Cottage Lots, Crossroads & Sawmill Pad
      const dPlaza = Math.hypot(vx / 22, (vz - 11) / 14);
      const dCrossroads = Math.hypot(vx / 11, (vz - 34) / 8);
      const dSawmill = Math.hypot((vx - 23) / 7, (vz + 5.5) / 5.5);
      if (dPlaza < 1.0 && absDz > bankRimHalfW) {
        const pt = quinticSmooth(1 - dPlaza);
        h = h * (1 - pt * 0.9) + 1.65 * (pt * 0.9);
      }
      if (dCrossroads < 1.0) {
        const ct = quinticSmooth(1 - dCrossroads);
        h = h * (1 - ct * 0.92) + 1.55 * (ct * 0.92);
      }
      if (dSawmill < 1.0 && absDz > innerWaterHalfW + 0.6) {
        const st = quinticSmooth(1 - dSawmill);
        h = h * (1 - st * 0.88) + 1.62 * (st * 0.88);
      }

      // Surface layers: Roads, Leaves, Clumpy Dirt, Moss, Tall Grass Patches & Crag Rock
      const dMainRoad = distToPathSegs(vx, vz, mainVillageRoad);
      const dCaveRoad = distToPathSegs(vx, vz, caveTrail);
      const dMillRoad = distToPathSegs(vx, vz, millTrail);
      const dSawRoad = distToPathSegs(vx, vz, sawmillTrail);
      const dPeakRoad = distToPathSegs(vx, vz, peakRampTrail);

      if (absDz > bankRimHalfW - 0.2) {
        if (h > 6.8 && dPeakRoad > 2.2) {
          layer = 2; // rocky mountain crags
        } else if (dMainRoad < 2.25) {
          // Weathered village cobble inside town, worn clumpy dirt road outside town
          layer = vz > -6 && vz < 24 ? 5 : 6;
          h = Math.max(riverWaterY + 0.6, h - 0.08);
        } else if (dCaveRoad < 2.05 || dMillRoad < 1.85 || dSawRoad < 1.8 || dPeakRoad < 1.85) {
          layer = 8; // dark organic clumpy woodland trail
          h = Math.max(riverWaterY + 0.6, h - 0.08);
        } else if (
          Math.hypot(vx - 11, vz - 19) < 4.5 ||
          Math.hypot(vx - 11, vz - 2) < 4.8 ||
          Math.hypot(vx + 11, vz - 12) < 3.5
        ) {
          // Livestock pens & tavern hitching yard -> dark textured clumpy earth
          layer = 8;
        } else {
          // Organic forest floor mosaic: fallen leaves near woods, lush long-grass patches in meadows, moss near banks
          const patchN = Math.sin(vx * 0.14 + vz * 0.11) + Math.cos(vx * 0.09 - vz * 0.16);
          const leafN = Math.sin(vx * 0.18 - vz * 0.13) + Math.cos(vx * 0.07 + vz * 0.21);
          if (radialDist > 33 && leafN > 0.72) {
            layer = 7; // woodland leaf litter
          } else if (patchN > 0.78 && radialDist < 50) {
            layer = 9; // vibrant customizable longer-grass patch
          } else if (absDz < bankRimHalfW + 3.2 || patchN < -0.75) {
            layer = 4; // shaded forest moss
          } else {
            layer = 0; // lush meadow grass
          }
        }
      }

      // Preserve MountainCave floor cleanly
      const caveLoc = toMountainCaveLocal(vx, vz);
      if (isLocalInsideMountainCave(caveLoc.lx, caveLoc.lz, 0.8)) {
        h = MountainCave.floorY;
        layer = 2;
      }

      heights[idx] = Math.round(h * 1000) / 1000;
      layers[idx] = layer;
    }
  }

  // Flowing variable-width meandering river spline
  const riverPoints: [number, number][] = [];
  for (let vx = -worldRadius * 0.86; vx <= worldRadius * 0.86; vx += 14) {
    riverPoints.push([vx, getRiverCenterZ(vx)]);
  }

  const existingWater = (terrain.waterBodies ?? []).filter((w) => w.id !== 'wb-rpg-gorge-river');
  const gorgeRiver: WaterBodyConfig = {
    id: 'wb-rpg-gorge-river',
    name: 'Nottingham Emerald River',
    kind: 'river',
    center: [bridgeX, bridgeZ],
    points: riverPoints,
    radiusX: worldRadius * 1.65,
    radiusZ: 5.2,
    width: 9.0,
    waterLevelOffset: 0.15,
    waterColor: '#248F84',
    deepMurkColor: '#0F3D3A',
    opacity: 0.86,
    depth: 2.25,
    foamAmount: 0.68,
    waveSpeed: 0.95,
    windRipple: 0.65,
    flowSpeed: 0.95,
    flowAngleDeg: 0,
    bankSlope: 0.35,
    bankSmoothness: 0.65,
    shoreNoise: 0.16,
  };

  // Clear trees from river, roads, village structures & cave; keep fine ground plants & dense riverbank reeds/hedgerows
  const clearZone = (x: number, z: number): boolean => {
    const rZ = getRiverCenterZ(x);
    if (Math.abs(z - rZ) < getRiverInnerHalfW(x) + 1.8) return true;
    if (distToPathSegs(x, z, mainVillageRoad) < 3.6) return true;
    if (distToPathSegs(x, z, caveTrail) < 3.4) return true;
    if (distToPathSegs(x, z, millTrail) < 3.2) return true;
    if (distToPathSegs(x, z, sawmillTrail) < 3.2) return true;
    if (Math.hypot(x - -13, z - 11) < 9.5) return true; // Tavern
    if (Math.hypot(x - 13, z - 11) < 8.5) return true; // Blacksmith
    if (Math.hypot(x - -16.5, z - -1.5) < 7.8) return true; // Cottage
    if (Math.hypot(x - 0, z - -33) < 8.5) return true; // Temple
    if (Math.hypot(x - 28, z - 28) < 7.5) return true; // Windmill
    if (Math.hypot(x - 23, z - -5) < 7.5) return true; // Sawmill
    if (Math.hypot(x - 11, z - 19) < 6.5) return true; // Chicken pen
    if (Math.hypot(x - 11, z - 2) < 6.5) return true; // Cow/Pig pasture
    if (Math.hypot(x - 0, z - 34) < 6.5) return true; // Hero Crossroads
    if (Math.hypot(x + 32, z + 33) < 12) return true; // Twin peaks & rope bridge
    if (isNearMountainCaveEntrance(x, z)) return true;
    return false;
  };

  const filteredScatter = (terrain.scatter ?? []).filter((item) => !clearZone(item.x, item.z));

  // Add lush riverbank reeds, cattails, ferns, wildflowers, boulders & hedgerow bushes right up to water's edge
  const extraFlora: ScatterItem[] = [];
  for (let vx = -72; vx <= 72; vx += 3.2) {
    if (Math.abs(vx) < 4.5) continue; // keep main stone arch bridge opening clear
    const rZ = getRiverCenterZ(vx);
    const wHalf = getRiverInnerHalfW(vx);
    for (const side of [-1, 1]) {
      const bz = rZ + side * (wHalf + 0.65 + (Math.abs(Math.sin(vx * 1.7 + side)) * 1.1));
      if (Math.hypot(vx - 23, bz + 5) < 5.2) continue; // keep sawmill dock open
      const pick = Math.abs(Math.sin(vx * 3.1 + side * 2.1));
      extraFlora.push({
        id: uid(),
        kind: pick < 0.42 ? 'cattail' : pick < 0.72 ? 'reed' : pick < 0.88 ? 'fern' : 'rock',
        x: vx + Math.cos(vx * 2.3) * 0.55,
        z: bz,
        size: 0.78 + pick * 0.48,
        rotation: (vx * 0.9 + side) % (Math.PI * 2),
      });
    }
  }

  // Organic hedgerow bush lines bordering the village lane & cottage yard
  const hedgerowLines: [number, number, number, number][] = [
    [-7.5, 24.0, -7.5, 16.5],
    [7.2, 25.0, 7.2, 16.5],
    [-19.5, 4.5, -19.5, -5.5],
    [6.5, -26.0, 14.5, -26.0],
  ];
  for (const [ax, az, bx, bz] of hedgerowLines) {
    const steps = 6;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const hx = ax + (bx - ax) * t + Math.sin(s * 2.1) * 0.25;
      const hz = az + (bz - az) * t + Math.cos(s * 1.7) * 0.25;
      extraFlora.push({
        id: uid(),
        kind: s % 3 === 0 ? 'berryBush' : 'bush',
        x: hx,
        z: hz,
        size: 0.88 + (s % 2) * 0.18,
        rotation: s * 0.8,
      });
    }
  }

  // Re-ensure main MountainCave is registered in terrain.caves
  const nextTerrain: TerrainData = applyMountainCaveToTerrain({
    ...terrain,
    heights,
    layers,
    tallGrassPatchColor: terrain.tallGrassPatchColor ?? '#76BD44',
    scatter: [...filteredScatter, ...extraFlora].slice(0, 3600),
    waterBodies: [...existingWater, gorgeRiver],
    revision: terrain.revision + 1,
  });

  return nextTerrain;
}

export function applyRoadSplineToTerrain(
  rawTerrain: TerrainData,
  road: RoadSpline,
  regenerateBorder = true
): TerrainData {
  const terrain = ensureUpgradedTerrain(rawTerrain);
  if (road.points.length < 2) return terrain;
  const samples = samplePolylineSpline(road.points, Math.max(48, road.points.length * 16));
  const size = terrain.size;
  const width = size + 1;
  const worldRadius = getTerrainRadius(terrain);
  const step = (2 * worldRadius) / size;
  const heights = [...terrain.heights];
  const layers = [...terrain.layers];

  const innerHalf = Math.max(0.6, road.width * 0.5);
  const bankSpread = Math.max(0.35, (1.1 - road.bankSlopeAngle) * 1.4 + road.edgeTransition * 1.6);
  const outerHalf = innerHalf + bankSpread;
  const minSafeH = IslandTerrain.waterLevel + 0.45;

  for (let row = 0; row < width; row++) {
    for (let col = 0; col < width; col++) {
      const vx = -worldRadius + col * step;
      const vz = -worldRadius + row * step;
      const d = distToSpline(samples, vx, vz);
      if (d > outerHalf) continue;
      if (IslandRiver.distanceTo(vx, vz) < 5.2) continue;
      const idx = row * width + col;
      if (d <= innerHalf) {
        heights[idx] = Math.max(minSafeH, heights[idx] - road.recessDepth);
        layers[idx] = 6;
      } else {
        const s = (d - innerHalf) / Math.max(0.05, outerHalf - innerHalf);
        const w = 1 - quinticSmooth(s);
        heights[idx] = Math.max(minSafeH, heights[idx] - road.recessDepth * w);
        const edgeThreshold = 0.25 + (1 - road.edgeTransition) * 0.5;
        if (w > edgeThreshold) layers[idx] = 6;
      }
    }
  }

  let scatter = terrain.scatter;
  if (regenerateBorder && road.borderScatter !== 'none') {
    const rand = Math.max(0, Math.min(1, road.borderRandomness));
    const stepIdx = Math.max(2, Math.round(7 - road.borderDensity * 3.5));
    const added: ScatterItem[] = [];
    for (let i = 2; i < samples.length - 2; i += stepIdx) {
      const s = samples[i];
      if (IslandRiver.distanceTo(s.x, s.z) < 6.0) continue;
      const nx = -s.tz;
      const nz = s.tx;
      for (const side of [-1, 1]) {
        if (Math.random() > Math.min(1, road.borderDensity * 0.82)) continue;
        const offset = innerHalf + 0.65 + Math.random() * (0.8 + rand * 1.4);
        const sx = s.x + nx * side * offset + (Math.random() - 0.5) * rand * 0.8;
        const sz = s.z + nz * side * offset + (Math.random() - 0.5) * rand * 0.8;
        if (
          terrain.freeformWorld
            ? Math.abs(sx) > worldRadius * 0.95 || Math.abs(sz) > worldRadius * 0.95
            : Math.hypot(sx, sz) > worldRadius * 0.93
        ) {
          continue;
        }
        let kind: ScatterItem['kind'] = 'flower';
        if (road.borderScatter === 'grass') kind = 'tallGrass';
        else if (road.borderScatter === 'boulders') kind = 'rock';
        else if (road.borderScatter === 'custom' && road.borderCustomAssetId) kind = 'custom';
        else if (road.borderScatter === 'mixed') {
          const pick = Math.random();
          kind = pick < 0.42 ? 'flower' : pick < 0.78 ? 'tallGrass' : 'rock';
        }
        added.push({
          id: uid(),
          kind,
          customAssetId: kind === 'custom' ? road.borderCustomAssetId : undefined,
          x: sx,
          z: sz,
          size: 0.78 + Math.random() * (0.25 + rand * 0.45),
          rotation: Math.random() * Math.PI * 2,
        });
      }
    }
    scatter = [...scatter.slice(0, Math.max(0, 3600 - added.length)), ...added];
  }

  return {
    ...terrain,
    heights,
    layers,
    scatter,
    revision: terrain.revision + 1,
  };
}

