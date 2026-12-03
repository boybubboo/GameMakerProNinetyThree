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
  minSafeHeight = IslandTerrain.waterLevel + 0.55
) {
  const size = IslandTerrain.gridSize;
  const width = size + 1;
  const worldRadius = IslandTerrain.radius;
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
  layerIdx?: number
) {
  const size = IslandTerrain.gridSize;
  const width = size + 1;
  const worldRadius = IslandTerrain.radius;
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
  bedHeight: number
) {
  const size = IslandTerrain.gridSize;
  const width = size + 1;
  const worldRadius = IslandTerrain.radius;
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
    const size = IslandTerrain.gridSize;
    const width = size + 1;
    const worldRadius = IslandTerrain.radius;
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

  // Riverfront industry & timber yard pads
  levelDryPad(-1, 29, 4.6, 8.2, 1.32, 6, 5.4);    // Watermill & Grain Silo south bank
  levelDryPad(-7, 26, 3.8, 7.2, 1.34, 0, 5.8);    // Grain Silo mound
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
      [-92, 82],
      [-64, 68],
      [-40, 58],
      [-26, 56],
      [-10, 54],
      [6, 51],
      [10.8, 44.7],
    ],
    140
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
      [-11, 34],
      [-5, 30],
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

  carveRoadCorridor(heights, layers, mainApproachRoad, 2.15, 4.1, 6, 0.14);
  carveRoadCorridor(heights, layers, northBankRoad, 1.9, 3.6, 6, 0.14);
  carveRoadCorridor(heights, layers, southShopLoop, 1.85, 3.5, 6, 0.12);
  carveRoadCorridor(heights, layers, riverAndMillLane, 1.75, 3.4, 6, 0.12);
  carveRoadCorridor(heights, layers, lumberAndBoatLane, 1.8, 3.5, 6, 0.14);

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
    [-1, 29, 7.0, 5.2],     // Watermill
    [-7, 26, 5.6, 4.2],     // Grain Silo
    [-18, 14.5, 7.5, 5.8],  // Boathouse
    [-14, 10.2, 5.8, 4.6],  // River Dock
    [-36, 26, 9.2, 7.2],    // Lumber Mill
    [16, 39, 10.5, 8.8],    // Covered Bridge & approaches
    [30, 22, 12.2, 10.2],   // Orchard & Gardens
    [34, -2, 13.2, 10.8],   // Livestock Pastures
  ];

  const allRoads = [mainApproachRoad, northBankRoad, southShopLoop, riverAndMillLane, lumberAndBoatLane];
  const clearedScatter = base.scatter.filter((item) => {
    const isTree =
      item.kind === 'tree' || item.kind === 'pine' || item.kind === 'oak' || item.kind === 'birch';
    for (const [cx, cz, tr, fr] of clearCircles) {
      if (Math.hypot(item.x - cx, item.z - cz) < (isTree ? tr : fr)) return false;
    }
    for (const road of allRoads) {
      if (distToSpline(road, item.x, item.z) < (isTree ? 4.4 : 2.3)) return false;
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
  const base = createInitialTerrain();
  const heights = base.heights.slice();
  const layers = base.layers.slice();

  // Central sky-shrine flat plateau + eastern crescent cove lagoon
  levelPlazaCircle(heights, layers, 0, 0, 12, 20, 2.6, 5);
  carveLakeBasin(heights, layers, 64, 58, 24, 18, IslandTerrain.waterLevel - 1.9);
  levelPlazaCircle(heights, layers, -98, 86, 9, 14, 1.35, 0);
  levelPlazaCircle(heights, layers, 112, -74, 11, 18, 2.8, 5);

  const filtered = base.scatter.filter((item) => {
    if (Math.hypot(item.x, item.z) < 11.5) return false;
    if (Math.hypot((item.x - 64) / 25, (item.z - 58) / 19) < 1.05) return false;
    if (Math.hypot(item.x - 112, item.z - -74) < 10.5) return false;
    return true;
  });

  const shapedBase: TerrainData = {
    ...base,
    heights,
    layers,
    scatter: filtered,
    revision: base.revision + 1,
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

