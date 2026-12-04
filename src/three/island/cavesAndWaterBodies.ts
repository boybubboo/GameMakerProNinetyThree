import type { IslandSceneHandles } from './types';
import { asIslandFloatUniformNode } from './waterAndMaterials';
import { createFacetedRockGeometry } from './scatterAndVista';
import * as THREE from 'three';
import {
  MeshStandardNodeMaterial,
} from 'three/webgpu';
import {
  Fn,
  clamp,
  cos,
  float,
  floor,
  length,
  max,
  min,
  positionLocal,
  positionWorld,
  sin,
  step,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import {
  createMaterialVariantInstance,
  enableDiffuseRoughnessEon,
  getSharedWeatheringBaseMaterial,
} from '../nodeMaterialUtils';
import {
  buildCarvedCaveTunnelGeometry,
} from '../caveSplineBuilder';
import type {
  CaveGrotto,
  DirtAndRoadConfig,
  GameLevel,
  TerrainData,
  VisualStyleId,
  WaterBodyConfig,
} from '../../types/maker';
import {
  applySurfaceTextureToMaterial,
} from '../customTextureManager';
import {
  createDefaultDirtAndRoadConfig,
  getTerrainRadius,
  getTerrainShoreRadius,
  IslandTerrain,
  MOUNTAIN_CAVE_ROOMS,
  MountainCave,
  normalizeCaveGrotto,
  sampleLevelHeight,
  sampleMountainCaveLocalSurface,
  sampleTerrainHeight,
  sampleTerrainWeathering,
} from '../../utils/terrain';
import {
  getTerrainTextureAtlas,
} from '../proceduralTextures';
import type { CaveBatRuntimeHandle, CaveDripRuntimeHandle, CaveInteractiveHandles, RiverFishHandle, TorchLightHandle } from './types';
import { createWaterSurfaceNodes } from './waterAndMaterials';
import { addWallTorch } from './indoorScenes';
import {
  buildBotwCaveMouth,
  buildSculptedCavernChamberGeometry,
  createChiseledCavernRockGeometry,
} from './botwCaveGeometry';

export function buildMountainCaveInterior(
  stoneMat: THREE.Material,
  darkInteriorMat: THREE.Material,
  mossMat: THREE.Material,
  mossBrightMat: THREE.Material,
  flameMeshes: IslandSceneHandles['flameMeshes'],
  torchLights: TorchLightHandle[]
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(MountainCave.x, MountainCave.floorY, MountainCave.z);
  g.rotation.y = MountainCave.yaw;

  const chiseledRockGeo = createChiseledCavernRockGeometry(1.0, 1.0, 1.0, 1.0, 43, 3);
  const boulderGeo = createChiseledCavernRockGeometry(1.0, 1.06, 0.9, 0.96, 89, 3);

  const cavernWallMat = (darkInteriorMat as THREE.MeshStandardMaterial).clone();
  cavernWallMat.color = new THREE.Color('#747185');
  cavernWallMat.roughness = 0.88;
  cavernWallMat.vertexColors = true;
  cavernWallMat.side = THREE.DoubleSide;

  const cavernFloorMat = (darkInteriorMat as THREE.MeshStandardMaterial).clone();
  cavernFloorMat.color = new THREE.Color('#666475');
  cavernFloorMat.roughness = 0.93;
  cavernFloorMat.vertexColors = true;
  cavernFloorMat.side = THREE.DoubleSide;

  const botwPillarMat = (stoneMat as THREE.MeshStandardMaterial).clone();
  botwPillarMat.color = new THREE.Color('#838094');
  botwPillarMat.roughness = 0.85;
  botwPillarMat.flatShading = true;
  botwPillarMat.vertexColors = true;

  const barkRootMat = new THREE.MeshStandardMaterial({
    color: '#6E5039',
    roughness: 0.92,
  });

  // 1. Breath of the Wild Exterior Cave Mouth (chiseled slate boulders, tree, gnarled roots, vines & trail)
  buildBotwCaveMouth(g, stoneMat, mossMat, mossBrightMat, flameMeshes, torchLights);

  // Local-coordinate wrapper matching physics sampleMountainCaveLocalSurface exactly
  const sampleLocalElev = (lx: number, lz: number) => {
    const s = sampleMountainCaveLocalSurface(lx, lz, 0.35);
    return {
      floorY: s.floorY - MountainCave.floorY,
      ceilingY: s.ceilingY - MountainCave.floorY,
    };
  };

  // 2. Sculpted Lofted Cavern Shells & Contoured Floors for all 8 interconnected underground zones
  const chamberSpecs = [
    {
      // Entry Corridor: long torchlit descent under Mount Shadowrock
      xMin: -3.3,
      xMax: 3.3,
      zMin: -25.0,
      zMax: 2.2,
      floorStartY: 0,
      floorEndY: -5.0,
      ceilingStartY: 4.85,
      ceilingEndY: 4.05,
      rampAxis: 'z' as const,
      openSouth: true,
      openNorth: true,
      zSteps: 16,
      sculptAmp: 0.32,
      seed: 11,
    },
    {
      // Echo Crossroads: 3-way hub splitting to Root Grotto, Crystal Chasm & Grand Descent
      xMin: -10.6,
      xMax: 10.6,
      zMin: -40.5,
      zMax: -22.0,
      floorStartY: -5.0,
      floorEndY: -8.0,
      ceilingStartY: 3.25,
      ceilingEndY: 1.65,
      rampAxis: 'z' as const,
      openSouth: true,
      openNorth: true,
      openWest: true,
      openEast: true,
      sideOpenZMin: -37.8,
      sideOpenZMax: -24.2,
      zSteps: 12,
      sculptAmp: 0.45,
      seed: 23,
    },
    {
      // West Branch: Root-Bound Waterfall Grotto
      xMin: -28.2,
      xMax: -7.5,
      zMin: -38.6,
      zMax: -23.4,
      floorStartY: -8.0,
      floorEndY: -9.4,
      ceilingStartY: -1.15,
      ceilingEndY: -1.15,
      rampAxis: 'x' as const,
      openEast: true,
      sideOpenZMin: -37.5,
      sideOpenZMax: -24.5,
      zSteps: 10,
      sculptAmp: 0.48,
      seed: 37,
    },
    {
      // East Branch: Whispering Crystal Chasm
      xMin: 7.5,
      xMax: 28.2,
      zMin: -38.6,
      zMax: -23.4,
      floorStartY: -8.0,
      floorEndY: -11.4,
      ceilingStartY: -2.95,
      ceilingEndY: -2.95,
      rampAxis: 'x' as const,
      openWest: true,
      sideOpenZMin: -37.5,
      sideOpenZMax: -24.5,
      zSteps: 10,
      sculptAmp: 0.5,
      seed: 53,
    },
    {
      // Grand Subterranean Descent Stairwell: plunging 11m downward beneath riverbed level
      xMin: -4.5,
      xMax: 4.5,
      zMin: -60.5,
      zMax: -37.5,
      floorStartY: -8.0,
      floorEndY: -19.05,
      ceilingStartY: 0.65,
      ceilingEndY: -5.75,
      rampAxis: 'z' as const,
      openSouth: true,
      openNorth: true,
      zSteps: 14,
      sculptAmp: 0.36,
      seed: 67,
    },
    {
      // The Abyssal Vault: colossal 34m x 32m cathedral with 13.3m ceiling height!
      xMin: -17.1,
      xMax: 17.1,
      zMin: -89.1,
      zMax: -56.9,
      floorStartY: -19.05,
      floorEndY: -19.05,
      ceilingStartY: -5.75,
      ceilingEndY: -5.75,
      openSouth: true,
      openWest: true,
      openEast: true,
      sideOpenZMin: -83.2,
      sideOpenZMax: -61.8,
      zSteps: 16,
      sculptAmp: 0.65,
      seed: 79,
    },
    {
      // Forgotten Beast Tomb: vast western burial crypt
      xMin: -34.2,
      xMax: -13.4,
      zMin: -84.1,
      zMax: -60.9,
      floorStartY: -19.05,
      floorEndY: -19.05,
      ceilingStartY: -6.35,
      ceilingEndY: -6.35,
      openEast: true,
      sideOpenZMin: -83.0,
      sideOpenZMax: -62.0,
      zSteps: 12,
      sculptAmp: 0.55,
      seed: 97,
    },
    {
      // Sunken Mirror Lake: tranquil luminous subterranean cavern lake & shrine dais
      xMin: 13.4,
      xMax: 34.2,
      zMin: -84.1,
      zMax: -60.9,
      floorStartY: -19.05,
      floorEndY: -19.75,
      ceilingStartY: -6.35,
      ceilingEndY: -6.35,
      rampAxis: 'x' as const,
      openWest: true,
      sideOpenZMin: -83.0,
      sideOpenZMax: -62.0,
      zSteps: 12,
      sculptAmp: 0.52,
      seed: 113,
    },
  ];

  for (const ch of chamberSpecs) {
    const built = buildSculptedCavernChamberGeometry(
      { ...ch, sampleElev: sampleLocalElev },
      { zSteps: ch.zSteps, archSegs: 14, seed: ch.seed, sculptAmp: ch.sculptAmp }
    );
    const shell = new THREE.Mesh(built.shellGeo, cavernWallMat);
    shell.castShadow = true;
    shell.receiveShadow = true;
    g.add(shell);

    const floorMesh = new THREE.Mesh(built.floorGeo, cavernFloorMat);
    floorMesh.receiveShadow = true;
    floorMesh.userData.isGround = true;
    g.add(floorMesh);
  }

  // 3. Recessed Stone Rib Arches along Entry Corridor & Portal Shoulders sealing room-width transitions
  const addRockShoulder = (
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    ry = 0
  ) => {
    const m = new THREE.Mesh(chiseledRockGeo, botwPillarMat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.set(0.06, ry, 0.04);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };

  // Entry Corridor dark carved stone arch ribs framing perspective down into the earth
  for (const rz of [-4.2, -9.8, -15.5, -20.8]) {
    const { floorY, ceilingY } = sampleLocalElev(0, rz);
    const h = ceilingY - floorY;
    addRockShoulder(-3.25, floorY + h * 0.45, rz, 0.95, h * 0.56, 1.05, 0.2);
    addRockShoulder(3.25, floorY + h * 0.45, rz, 0.95, h * 0.56, 1.05, -0.2);
    addRockShoulder(0, ceilingY + 0.35, rz, 3.6, 0.95, 1.1, rz * 0.1);
  }

  // Portal shoulders framing wide Echo Crossroads south & north portals + Abyssal Vault south portal
  const transitionShoulders: Array<[number, number, number, number, number, number, number]> = [
    // Entry -> Echo Crossroads (entry width ±3.2 into ±10.5)
    [-7.1, -3.5, -22.2, 4.1, 6.2, 1.9, 0.28],
    [7.1, -3.5, -22.2, 4.1, 6.2, 1.9, -0.28],
    // Echo Crossroads -> Grand Stairwell (±10.5 into ±4.4)
    [-7.6, -4.2, -40.3, 3.6, 5.8, 2.0, -0.25],
    [7.6, -4.2, -40.3, 3.6, 5.8, 2.0, 0.25],
    // Grand Stairwell -> Abyssal Vault (±4.4 into ±17.0)
    [-11.2, -13.2, -57.2, 7.2, 7.8, 2.5, 0.22],
    [11.2, -13.2, -57.2, 7.2, 7.8, 2.5, -0.22],
  ];
  for (const [x, y, z, sx, sy, sz, ry] of transitionShoulders) {
    addRockShoulder(x, y, z, sx, sy, sz, ry);
  }

  // 4. Carved Stone Masonry Steps (24-step Grand Subterranean Descent + branch terraces)
  const stepStoneMat = botwPillarMat;
  // 24 wide chiseled steps descending from lz = -40.5 (y=-8.0) to lz = -57.5 (y=-19.05)
  const stairSteps = 24;
  const stairZ0 = -40.5;
  const stairZ1 = -57.5;
  const stairStartY = -8.0;
  const stairEndY = -19.05;
  const stepDepth = Math.abs(stairZ1 - stairZ0) / stairSteps;
  const stepWidth = 8.4;
  const stepBoxGeo = new THREE.BoxGeometry(stepWidth, 0.62, stepDepth + 0.14);
  for (let si = 0; si < stairSteps; si++) {
    const t = (si + 0.5) / stairSteps;
    const sz = stairZ0 - (si + 0.5) * stepDepth;
    const sy = THREE.MathUtils.lerp(stairStartY, stairEndY, t);
    const stepMesh = new THREE.Mesh(stepBoxGeo, stepStoneMat);
    stepMesh.position.set(0, sy - 0.31, sz);
    stepMesh.receiveShadow = true;
    stepMesh.castShadow = true;
    stepMesh.userData.isGround = true;
    g.add(stepMesh);
  }
  // Carved sloped stone balustrades flanking the 24-step descent (matches collision at lx = ±4.55)
  const stairLen = Math.hypot(Math.abs(stairZ1 - stairZ0), stairStartY - stairEndY);
  const stairPitch = Math.atan2(stairStartY - stairEndY, Math.abs(stairZ1 - stairZ0));
  const curbGeo = new THREE.BoxGeometry(0.68, 1.35, stairLen + 1.2);
  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(curbGeo, stepStoneMat);
    curb.position.set(side * 4.55, (stairStartY + stairEndY) * 0.5 + 0.42, (stairZ0 + stairZ1) * 0.5);
    curb.rotation.x = stairPitch;
    curb.castShadow = true;
    curb.receiveShadow = true;
    g.add(curb);
  }

  // Carved stone steps into West Root Grotto & East Crystal Chasm & Mirror Lake
  for (let i = 0; i < 4; i++) {
    const t = (i + 1) / 4;
    const stepW = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.48, 12.2), stepStoneMat);
    stepW.position.set(-10.5 - (i + 0.5) * 1.375, THREE.MathUtils.lerp(-8.0, -9.4, t) - 0.22, -31.0);
    stepW.receiveShadow = true;
    stepW.userData.isGround = true;
    g.add(stepW);

    const stepE = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.55, 12.2), stepStoneMat);
    stepE.position.set(10.5 + (i + 0.5) * 1.5, THREE.MathUtils.lerp(-8.0, -11.4, t) - 0.25, -31.0);
    stepE.receiveShadow = true;
    stepE.userData.isGround = true;
    g.add(stepE);

    const stepLake = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.32, 16.0), stepStoneMat);
    stepLake.position.set(17.0 + (i + 0.5) * 1.0, THREE.MathUtils.lerp(-19.05, -19.75, t) - 0.14, -72.5);
    stepLake.receiveShadow = true;
    stepLake.userData.isGround = true;
    g.add(stepLake);
  }

  // 5. Soaring Fluted Chiseled Cavern Columns (exact positions & radii matching collision.ts!)
  const addCavernColumn = (x: number, z: number, floorY: number, ceilingY: number, radius: number, seedVal: number) => {
    const height = Math.max(4.5, ceilingY - floorY + 0.6);
    const segs = 5;
    for (let s = 0; s < segs; s++) {
      const u = s / (segs - 1);
      const flare = 1.0 + Math.pow(Math.abs(u - 0.5) * 2, 1.8) * 0.34;
      const segM = new THREE.Mesh(chiseledRockGeo, botwPillarMat);
      segM.position.set(x, floorY + u * (height - 0.4), z);
      segM.scale.set(radius * flare, (height / segs) * 0.85, radius * flare);
      segM.rotation.y = seedVal * 0.7 + s * 0.65;
      segM.castShadow = true;
      segM.receiveShadow = true;
      g.add(segM);
    }
  };

  // Echo Crossroads twin pillars at (±6.2, -31.0)
  addCavernColumn(-6.2, -31.0, -8.0, 2.2, 1.18, 1);
  addCavernColumn(6.2, -31.0, -8.0, 2.2, 1.18, 2);

  // The Abyssal Vault: 4 colossal 13.3m towering cathedral pillars!
  addCavernColumn(-9.2, -66.5, -19.05, -5.75, 1.48, 3);
  addCavernColumn(9.2, -66.5, -19.05, -5.75, 1.48, 4);
  addCavernColumn(-9.2, -79.5, -19.05, -5.75, 1.48, 5);
  addCavernColumn(9.2, -79.5, -19.05, -5.75, 1.48, 6);

  // 6. Monumental Ceiling Stalactites & Cavern Floor Stalagmites
  const stalactiteGeo = new THREE.ConeGeometry(0.45, 2.4, 8);
  const stalactiteSpots: Array<[number, number, number, number]> = [
    [-2.0, 3.8, -10.5, 0.75],
    [2.1, 3.7, -17.5, 0.82],
    [-4.2, 1.9, -27.5, 0.9],
    [4.4, 1.9, -35.2, 0.88],
    [-20.5, -1.2, -29.0, 1.05],
    [20.8, -3.0, -30.5, 1.1],
    [-4.5, -5.8, -64.0, 1.55],
    [4.8, -5.8, -65.5, 1.45],
    [0.2, -5.8, -72.0, 1.75],
    [-6.2, -5.8, -76.5, 1.6],
    [5.8, -5.8, -81.0, 1.5],
    [-12.5, -5.8, -71.5, 1.4],
    [12.2, -5.8, -74.0, 1.35],
    [-21.0, -6.4, -67.0, 1.35],
    [-26.5, -6.4, -77.5, 1.45],
    [22.5, -6.4, -66.5, 1.35],
    [28.0, -6.4, -77.0, 1.4],
  ];
  for (let i = 0; i < stalactiteSpots.length; i++) {
    const [sx, sy, sz, sc] = stalactiteSpots[i];
    const st = new THREE.Mesh(stalactiteGeo, botwPillarMat);
    st.position.set(sx, sy - sc * 0.7, sz);
    st.rotation.set(Math.PI, i * 0.8, 0);
    st.scale.set(sc * 0.85, sc, sc * 0.85);
    g.add(st);
  }

  // Soft translucent Abyssal Skylight Fissure Beam filtering softly down from high mountain crack
  const beamGeo = new THREE.CylinderGeometry(1.3, 4.4, 13.5, 18, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#A5F3FC',
    transparent: true,
    opacity: 0.085,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const skylightBeam = new THREE.Mesh(beamGeo, beamMat);
  skylightBeam.position.set(0.0, -12.3, -72.5);
  skylightBeam.rotation.z = 0.06;
  g.add(skylightBeam);

  // 7. Root-Bound Waterfall Grotto (West Branch: twisted descending ceiling roots + glowing waterfall)
  const ceilingRoots: Array<[number, number, number, number]> = [
    [-19.5, -1.2, -28.0, -9.4],
    [-23.5, -1.2, -32.5, -9.4],
    [-25.2, -1.2, -26.5, -9.4],
    [-16.2, -1.2, -35.2, -9.4],
  ];
  for (let ri = 0; ri < ceilingRoots.length; ri++) {
    const [rx, topY, rz, botY] = ceilingRoots[ri];
    const midY = (topY + botY) * 0.5;
    const pts = [
      new THREE.Vector3(rx, topY + 0.4, rz),
      new THREE.Vector3(rx + Math.sin(ri * 2.1) * 0.8, midY + 1.2, rz + Math.cos(ri) * 0.6),
      new THREE.Vector3(rx - Math.cos(ri * 1.4) * 0.6, midY - 1.4, rz - Math.sin(ri) * 0.5),
      new THREE.Vector3(rx + 0.3, botY - 0.1, rz + 0.2),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const rootMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.28, 7, false), barkRootMat);
    rootMesh.castShadow = true;
    g.add(rootMesh);
  }
  // Cascading Waterfall Curtain down the western wall of Root-Bound Grotto
  const waterfallMat = new THREE.MeshBasicMaterial({
    color: '#7DE8FF',
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
  });
  const waterfallSheet = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 8.2, 6, 8), waterfallMat);
  waterfallSheet.position.set(-27.1, -5.3, -31.0);
  waterfallSheet.rotation.y = Math.PI * 0.5;
  g.add(waterfallSheet);

  // 8. Forgotten Beast Tomb (West Deep Chamber): Elevated Mossy Tomb Plinth + Beast Carcass + Rune Monoliths
  const tombPlinth = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.72, 4.2), stepStoneMat);
  tombPlinth.position.set(-24.2, -19.05 + 0.26, -72.5);
  tombPlinth.castShadow = true;
  tombPlinth.receiveShadow = true;
  tombPlinth.userData.isGround = true;
  g.add(tombPlinth);

  const tombMossPad = new THREE.Mesh(boulderGeo, mossMat);
  tombMossPad.position.set(-24.2, -19.05 + 0.6, -72.5);
  tombMossPad.scale.set(2.9, 0.14, 1.95);
  g.add(tombMossPad);

  // 4 Ancient Rune Monoliths encircling the Beast Tomb
  const monolithRuneMat = new THREE.MeshStandardMaterial({
    color: '#34D399',
    emissive: '#10B981',
    emissiveIntensity: 1.35,
    roughness: 0.3,
  });
  for (const [mx, mz, rot] of [
    [-29.2, -67.0, 0.45],
    [-19.2, -67.0, -0.45],
    [-29.2, -78.0, -0.45],
    [-19.2, -78.0, 0.45],
  ]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.8, 0.65), stepStoneMat);
    slab.position.set(mx, -19.05 + 2.25, mz);
    slab.rotation.y = rot;
    slab.castShadow = true;
    g.add(slab);
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.4, 0.7), monolithRuneMat);
    rune.position.set(mx, -19.05 + 2.4, mz);
    rune.rotation.y = rot;
    g.add(rune);
  }

  // 9. Sunken Mirror Lake Center Shrine Dais (East Deep Chamber at (25.2, -72.5), matching collision r=1.05!)
  const shrineDais = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.85, 0.72, 16), stepStoneMat);
  shrineDais.position.set(25.2, -19.75 + 0.34, -72.5);
  shrineDais.receiveShadow = true;
  shrineDais.userData.isGround = true;
  g.add(shrineDais);

  const shrineSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.98, 4.2, 8), stepStoneMat);
  shrineSpire.position.set(25.2, -19.75 + 2.55, -72.5);
  shrineSpire.castShadow = true;
  g.add(shrineSpire);

  const shrineGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.62, 0),
    new THREE.MeshStandardMaterial({
      color: '#67E8F9',
      emissive: '#06B6D4',
      emissiveIntensity: 1.6,
      roughness: 0.18,
    })
  );
  shrineGem.position.set(25.2, -19.75 + 5.15, -72.5);
  shrineGem.scale.set(0.85, 1.45, 0.85);
  shrineGem.userData.floatSpin = true;
  g.add(shrineGem);

  // 10. Flickering Wall Torches on BOTH sides of Entry Corridor, Echo Crossroads & 24-step Grand Stairwell
  // Key strategic torches carry dynamic PointLights (capped cleanly for WebGPU performance)
  const torchPositions: [number, number, number, number, number, boolean, number][] = [
    // Entry corridor: 6 pairs (BOTH left & right walls!)
    [-2.75, 2.15, -2.5, 1.0, 0.0, false, 0.3],
    [2.75, 2.15, -2.5, -1.0, 0.0, true, 1.1],
    [-2.75, 1.15, -6.8, 1.0, 0.0, true, 1.9],
    [2.75, 1.15, -6.8, -1.0, 0.0, false, 2.7],
    [-2.75, 0.05, -11.4, 1.0, 0.0, false, 3.5],
    [2.75, 0.05, -11.4, -1.0, 0.0, true, 4.2],
    [-2.75, -1.1, -16.0, 1.0, 0.0, true, 5.0],
    [2.75, -1.1, -16.0, -1.0, 0.0, false, 5.8],
    [-2.75, -2.25, -20.5, 1.0, 0.0, false, 6.6],
    [2.75, -2.25, -20.5, -1.0, 0.0, true, 7.4],
    // Echo Crossroads junction torches
    [-9.6, -5.7, -25.2, 0.8, 0.5, false, 8.1],
    [9.6, -5.7, -25.2, -0.8, 0.5, false, 8.8],
    [-6.2, -5.7, -31.0, 0.0, 1.0, true, 9.5],
    [6.2, -5.7, -31.0, 0.0, 1.0, false, 10.2],
    [-9.6, -5.7, -37.2, 0.8, -0.5, false, 10.9],
    [9.6, -5.7, -37.2, -0.8, -0.5, false, 11.6],
    // 24-step Grand Subterranean Descent: 5 torch pairs lighting BOTH flanks down to -17.5m
    [-3.95, -6.8, -42.5, 1.0, 0.0, false, 12.1],
    [3.95, -6.8, -42.5, -1.0, 0.0, true, 12.7],
    [-3.95, -9.4, -46.5, 1.0, 0.0, false, 13.3],
    [3.95, -9.4, -46.5, -1.0, 0.0, false, 13.9],
    [-3.95, -12.0, -50.5, 1.0, 0.0, true, 14.5],
    [3.95, -12.0, -50.5, -1.0, 0.0, false, 15.1],
    [-3.95, -14.6, -54.5, 1.0, 0.0, false, 15.7],
    [3.95, -14.6, -54.5, -1.0, 0.0, true, 16.3],
    // Abyssal Vault Columns & North Wall + Beast Tomb Arch
    [-9.2, -16.6, -65.1, 0.0, 1.0, false, 17.0],
    [9.2, -16.6, -65.1, 0.0, 1.0, false, 17.6],
    [-9.2, -16.6, -78.1, 0.0, 1.0, true, 18.2],
    [9.2, -16.6, -78.1, 0.0, 1.0, false, 18.8],
    [-6.0, -16.6, -87.8, 0.0, 1.0, false, 19.4],
    [6.0, -16.6, -87.8, 0.0, 1.0, false, 20.0],
    [-24.2, -16.6, -62.5, 0.0, 1.0, true, 20.6],
    [-24.2, -16.6, -82.5, 0.0, -1.0, false, 21.2],
  ];
  for (const [tx, ty, tz, nx, nz, realPt, ph] of torchPositions) {
    addWallTorch(g, tx, ty, tz, nx, nz, flameMeshes, torchLights, realPt, ph);
  }

  // 11. Chamber Floor Boulders & Moss Accents tucked safely against outer walls (corridors kept wide open)
  const wallBoulders: Array<[number, number, number, number, number, boolean]> = [
    [-2.8, 0.35, -3.5, 0.85, 0.65, true],
    [2.8, 0.35, -3.8, 0.82, 0.62, true],
    [-9.8, -7.5, -24.5, 1.35, 0.95, true],
    [9.8, -7.5, -24.5, 1.35, 0.95, true],
    [-25.5, -8.8, -25.8, 1.55, 1.1, true],
    [25.5, -10.8, -25.8, 1.55, 1.1, false],
    [-15.6, -18.3, -59.5, 1.85, 1.35, true],
    [15.6, -18.3, -59.5, 1.85, 1.35, false],
    [-32.0, -18.3, -64.0, 1.8, 1.3, true],
    [-32.0, -18.3, -81.0, 1.8, 1.3, true],
    [32.0, -19.0, -64.0, 1.7, 1.2, false],
    [32.0, -19.0, -81.0, 1.7, 1.2, false],
  ];
  for (let i = 0; i < wallBoulders.length; i++) {
    const [x, y, z, r, h, hasMoss] = wallBoulders[i];
    const rock = new THREE.Mesh(boulderGeo, botwPillarMat);
    rock.position.set(x, y, z);
    rock.scale.set(r, h, r * 0.9);
    rock.rotation.set(i * 0.3, i * 1.1, i * 0.2);
    rock.castShadow = true;
    rock.receiveShadow = true;
    g.add(rock);

    if (hasMoss) {
      const cap = new THREE.Mesh(boulderGeo, i % 2 === 0 ? mossMat : mossBrightMat);
      cap.position.set(x, y + h * 0.56, z);
      cap.scale.set(r * 0.82, h * 0.35, r * 0.78);
      cap.rotation.y = i * 0.9;
      g.add(cap);
    }
  }

  // 12. Stylized Mid-Poly Beast Carcass resting atop the Tomb Plinth in Forgotten Beast Tomb (-24.2, -72.5)!
  const boneMat = new THREE.MeshStandardMaterial({
    color: '#E5DCC4',
    roughness: 0.78,
    flatShading: true,
  });
  const agedBoneMat = new THREE.MeshStandardMaterial({
    color: '#C7BC9F',
    roughness: 0.84,
    flatShading: true,
  });
  const socketMat = new THREE.MeshStandardMaterial({
    color: '#1A1C22',
    roughness: 0.95,
  });

  const carcass = new THREE.Group();
  const vertGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.34, 6);
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const vx = Math.sin(t * 2.1) * 0.42;
    const vz = -1.65 + t * 3.1;
    const vy = 0.14 + Math.sin(t * Math.PI) * 0.08;
    const vert = new THREE.Mesh(vertGeo, i % 2 === 0 ? boneMat : agedBoneMat);
    vert.position.set(vx, vy, vz);
    vert.rotation.x = Math.PI / 2;
    vert.rotation.z = -Math.cos(t * 2.1) * 0.35;
    vert.castShadow = true;
    carcass.add(vert);
  }
  const ribSegGeo = new THREE.CylinderGeometry(0.042, 0.055, 0.62, 5);
  for (let i = 0; i < 6; i++) {
    const t = (i + 1.3) / 8;
    const rx = Math.sin(t * 2.1) * 0.42;
    const rz = -1.65 + t * 3.1;
    const ribScale = 0.76 + Math.sin((i / 5) * Math.PI) * 0.44;
    for (const side of [-1, 1]) {
      const broken = i === 4 && side === 1;
      const ribGroup = new THREE.Group();
      ribGroup.position.set(rx, 0.16, rz);
      ribGroup.rotation.y = -Math.cos(t * 2.1) * 0.25;
      const lower = new THREE.Mesh(ribSegGeo, boneMat);
      lower.scale.set(1, ribScale, 1);
      lower.position.set(side * 0.28 * ribScale, 0.22 * ribScale, 0);
      lower.rotation.z = -side * 0.85;
      lower.castShadow = true;
      const upper = new THREE.Mesh(ribSegGeo, agedBoneMat);
      upper.scale.set(0.85, ribScale * 0.85, 0.85);
      if (broken) {
        upper.position.set(side * 0.72, 0.06, 0.24);
        upper.rotation.set(0.15, 0.6, Math.PI / 2);
      } else {
        upper.position.set(side * 0.48 * ribScale, 0.66 * ribScale, 0.02);
        upper.rotation.z = side * 0.24;
      }
      upper.castShadow = true;
      ribGroup.add(lower, upper);
      carcass.add(ribGroup);
    }
  }
  const pelvis = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), agedBoneMat);
  pelvis.scale.set(1.5, 0.55, 0.9);
  pelvis.position.set(0.02, 0.18, -1.68);
  pelvis.castShadow = true;
  carcass.add(pelvis);

  const skull = new THREE.Group();
  skull.position.set(0.42, 0.22, 1.72);
  skull.rotation.set(0.08, 0.42, -0.22);
  const cranium = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), boneMat);
  cranium.scale.set(0.95, 0.78, 1.15);
  cranium.castShadow = true;
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.58, 5), boneMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.05, 0.42);
  snout.castShadow = true;
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.46), agedBoneMat);
  jaw.position.set(0.04, -0.2, 0.26);
  jaw.rotation.set(0.16, 0.12, 0);
  const eyeL = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), socketMat);
  eyeL.position.set(-0.18, 0.04, 0.22);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.18;
  const hornGeo = new THREE.ConeGeometry(0.075, 0.68, 5);
  const hornL = new THREE.Mesh(hornGeo, agedBoneMat);
  hornL.position.set(-0.34, 0.28, -0.14);
  hornL.rotation.set(-0.45, 0, 0.68);
  hornL.castShadow = true;
  const hornR = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.36, 5), agedBoneMat);
  hornR.position.set(0.28, 0.22, -0.1);
  hornR.rotation.set(-0.35, 0, -0.62);
  hornR.castShadow = true;
  skull.add(cranium, snout, jaw, eyeL, eyeR, hornL, hornR);
  carcass.add(skull);

  carcass.position.set(-24.2, -19.05 + 0.64, -72.5);
  carcass.rotation.y = 0.24;
  g.add(carcass);

  // 13. Moody Cavern Room Accent Lighting (complementing flickering torches smoothly)
  const mouthBounce = new THREE.PointLight('#84B4E0', 3.2, 18, 1.45);
  mouthBounce.position.set(0, 3.2, -2.0);
  g.add(mouthBounce);

  const waterfallMistLight = new THREE.PointLight('#34D399', 3.4, 24, 1.3);
  waterfallMistLight.position.set(-20.0, -4.5, -31.0);
  g.add(waterfallMistLight);

  const crystalChasmLight = new THREE.PointLight('#38BDF8', 3.6, 24, 1.3);
  crystalChasmLight.position.set(19.5, -6.5, -31.0);
  g.add(crystalChasmLight);

  const abyssalVaultGlow = new THREE.PointLight('#67E8F9', 4.2, 38, 1.15);
  abyssalVaultGlow.position.set(0, -10.5, -72.5);
  g.add(abyssalVaultGlow);

  return g;
}

export function buildRiverFishGroup(
  terrain: TerrainData,
  islandGroup: THREE.Group,
  _timeUniform: { value: number }
): RiverFishHandle[] {
  const handles: RiverFishHandle[] = [];
  const waterBodies = terrain.waterBodies ?? [];
  const riverPaths: { pts: [number, number][]; width: number; levelY: number }[] = [];

  for (const wb of waterBodies) {
    const levelY = IslandTerrain.waterLevel + (wb.waterLevelOffset ?? 0);
    if ((wb.kind === 'river' || wb.kind === 'stream') && (wb.points?.length ?? 0) >= 2) {
      riverPaths.push({ pts: wb.points!, width: Math.max(2.2, wb.width || 4.0), levelY });
    } else if (wb.kind === 'lake' || wb.kind === 'pond') {
      // Build an elliptical swim loop inside lakes/ponds so fish visibly cruise calm pools too!
      const rx = Math.max(2.4, (wb.radiusX || 6) * 0.56);
      const rz = Math.max(2.4, (wb.radiusZ || 6) * 0.56);
      const loopPts: [number, number][] = [];
      for (let s = 0; s <= 8; s++) {
        const a = (s / 8) * Math.PI * 2;
        loopPts.push([wb.center[0] + Math.cos(a) * rx, wb.center[1] + Math.sin(a) * rz]);
      }
      riverPaths.push({ pts: loopPts, width: Math.min(rx, rz) * 0.65, levelY });
    }
  }

  if (riverPaths.length === 0) {
    riverPaths.push({
      pts: [
        [-58, -12],
        [-26, -15],
        [0, -14],
        [26, -11],
        [58, -14],
      ],
      width: 4.5,
      levelY: IslandTerrain.waterLevel,
    });
  }

  // Stylized BotW-inspired streamlined trout/koi silhouette (clearly readable from banks & bridges!)
  const fishBodyGeo = new THREE.SphereGeometry(0.18, 9, 7);
  fishBodyGeo.scale(0.48, 0.66, 2.05);
  const tailGeo = new THREE.ConeGeometry(0.13, 0.26, 4);
  tailGeo.rotateX(-Math.PI / 2);
  tailGeo.scale(0.42, 1.05, 1.0);
  const finGeo = new THREE.ConeGeometry(0.075, 0.17, 4);
  finGeo.rotateX(Math.PI * 0.25);
  const pectGeo = new THREE.ConeGeometry(0.06, 0.14, 4);
  pectGeo.rotateZ(Math.PI * 0.42);

  const fishPalette = [
    '#F27E32', // bright sunset koi orange
    '#F2C14E', // golden river carp
    '#D95338', // crimson-spotted trout
    '#E89C45', // warm amber trout
    '#6AA8A2', // sunlit silver-jade river dace
  ];
  const fishMats = fishPalette.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: new THREE.Color(hex),
        emissiveIntensity: 0.12,
        roughness: 0.28,
        metalness: 0.08,
      })
  );

  const totalCount = Math.min(24, Math.max(16, riverPaths.length * 8));
  for (let i = 0; i < totalCount; i++) {
    const path = riverPaths[i % riverPaths.length];
    const grp = new THREE.Group();
    const mat = fishMats[i % fishMats.length];
    const body = new THREE.Mesh(fishBodyGeo, mat);
    const dorsal = new THREE.Mesh(finGeo, mat);
    dorsal.position.set(0, 0.13, -0.02);
    const pectL = new THREE.Mesh(pectGeo, mat);
    pectL.position.set(-0.1, -0.02, 0.08);
    const pectR = new THREE.Mesh(pectGeo, mat);
    pectR.scale.x = -1;
    pectR.position.set(0.1, -0.02, 0.08);

    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0, -0.31);
    const tail = new THREE.Mesh(tailGeo, mat);
    tail.position.z = -0.1;
    tailGroup.add(tail);

    grp.add(body, dorsal, pectL, pectR, tailGroup);
    grp.scale.setScalar(0.95 + (i % 4) * 0.16);
    islandGroup.add(grp);

    // Pair nearby fish into lively small schools along the clear shallow-mid channel
    const schoolCluster = Math.floor(i / 2);
    const pairMember = i % 2;
    const baseProg = ((schoolCluster * 0.19 + pairMember * 0.028) % 0.88) + 0.06;
    const maxLat = Math.min(1.65, path.width * 0.32);

    handles.push({
      group: grp,
      tailGroup,
      riverPoints: path.pts,
      baseProgress: baseProg,
      speed: (schoolCluster % 2 === 0 ? 1 : -1) * (0.012 + (i % 4) * 0.0032),
      lateralOffset: (((i % 5) - 2) / 2) * maxLat,
      depthY: path.levelY - (0.24 + (i % 3) * 0.09),
      phase: i * 1.37,
    });
  }
  return handles;
}

/**
 * Populates riverbeds, streams, and lakes with tactile underwater scenery in just 3 GPU-instanced draw calls:
 * 1) Smooth water-worn river rocks & partially emerging mossy bank cobbles
 * 2) Multi-toned rounded riverbed pebbles carpeting shallow-to-mid channels
 * 3) Underwater swaying aquatic ribbon greenery & bank reeds animated on the GPU via TSL
 */
export function buildRiverbedEcosystemGroup(
  terrain: TerrainData,
  timeUniform: { value: number }
): THREE.Group | null {
  const waterBodies = terrain.waterBodies ?? [];
  const sampleCenters: { x: number; z: number; waterY: number; bankDist: number }[] = [];

  // Deterministic lightweight hash PRNG so riverbed props stay identical across reloads
  let seed = 0x51a7b3d1;
  const nextRand = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Collect river/stream spine samples and lake basin rings
  const riverBodies = waterBodies.filter(
    (wb) => (wb.kind === 'river' || wb.kind === 'stream') && (wb.points?.length ?? 0) >= 2
  );
  const lakeBodies = waterBodies.filter((wb) => wb.kind === 'lake' || wb.kind === 'pond');

  const addRibbonSamples = (pts: [number, number][], width: number, waterY: number) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([px, pz]) => new THREE.Vector3(px, 0, pz)));
    const len = curve.getLength();
    const steps = Math.max(24, Math.min(95, Math.floor(len * 0.85)));
    const halfW = Math.max(1.4, width * 0.56);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const pt = curve.getPointAt(t);
      const tang = curve.getTangentAt(t);
      const nx = -tang.z;
      const nz = tang.x;
      for (let k = 0; k < 5; k++) {
        const latNorm = (nextRand() * 2 - 1) * 1.12;
        const px = pt.x + nx * latNorm * halfW + (nextRand() - 0.5) * 0.8;
        const pz = pt.z + nz * latNorm * halfW + (nextRand() - 0.5) * 0.8;
        sampleCenters.push({ x: px, z: pz, waterY, bankDist: Math.abs(latNorm) });
      }
    }
  };

  if (riverBodies.length > 0) {
    for (const wb of riverBodies) {
      addRibbonSamples(
        wb.points!,
        Math.max(2.6, wb.width || 4.2),
        IslandTerrain.waterLevel + (wb.waterLevelOffset ?? 0)
      );
    }
  } else {
    // Fallback default main island river channel
    addRibbonSamples(
      [
        [-58, -12],
        [-26, -15],
        [0, -14],
        [26, -11],
        [58, -14],
      ],
      5.2,
      IslandTerrain.waterLevel
    );
  }

  for (const wb of lakeBodies) {
    const waterY = IslandTerrain.waterLevel + (wb.waterLevelOffset ?? 0);
    const rx = Math.max(2.5, wb.radiusX || 6);
    const rz = Math.max(2.5, wb.radiusZ || 6);
    const count = Math.min(90, Math.max(28, Math.round((rx + rz) * 3.5)));
    for (let i = 0; i < count; i++) {
      const ang = nextRand() * Math.PI * 2;
      // Bias slightly toward shallow shores & clear mid-shallows so rocks & reeds frame lakes naturally
      const radNorm = Math.pow(nextRand(), 0.62);
      const px = wb.center[0] + Math.cos(ang) * rx * radNorm;
      const pz = wb.center[1] + Math.sin(ang) * rz * radNorm;
      sampleCenters.push({ x: px, z: pz, waterY, bankDist: radNorm });
    }
  }

  if (sampleCenters.length === 0) return null;

  const rockTransforms: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; rx: number; rz: number; col: string }[] = [];
  const pebbleTransforms: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; col: string }[] = [];
  const weedTransforms: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; col: string }[] = [];

  const rockColors = ['#697173', '#7A796E', '#56645B', '#887B68', '#5E666B'];
  const pebbleColors = ['#9E9583', '#7D8280', '#B3A48B', '#6A716A', '#8A7A66', '#A8A9A1'];
  const weedColors = ['#2E7D43', '#3E8E4B', '#256B45', '#529A46', '#2D734C'];

  for (let i = 0; i < sampleCenters.length; i++) {
    const s = sampleCenters[i];
    const groundY = sampleTerrainHeight(terrain, s.x, s.z);
    const depth = s.waterY - groundY;

    // 1. Smooth water-worn river rocks & emerging bank stones (-0.18m..1.65m water depth)
    if (depth > -0.16 && depth < 1.75 && rockTransforms.length < 155 && nextRand() < 0.24) {
      const isBankBoulder = depth < 0.42 && s.bankDist > 0.55;
      const baseR = isBankBoulder ? 0.34 + nextRand() * 0.48 : 0.22 + nextRand() * 0.34;
      rockTransforms.push({
        x: s.x,
        y: groundY + baseR * 0.22,
        z: s.z,
        sx: baseR * (0.95 + nextRand() * 0.55),
        sy: baseR * (0.48 + nextRand() * 0.28),
        sz: baseR * (0.85 + nextRand() * 0.55),
        ry: nextRand() * Math.PI * 2,
        rx: (nextRand() - 0.5) * 0.28,
        rz: (nextRand() - 0.5) * 0.28,
        col: rockColors[Math.floor(nextRand() * rockColors.length)],
      });
    }

    // 2. Smooth riverbed pebbles carpeting shallow-to-mid submerged floor (0.04m..2.15m depth)
    if (depth > 0.04 && depth < 2.2 && pebbleTransforms.length < 320 && nextRand() < 0.58) {
      const pScale = 0.09 + nextRand() * 0.14;
      pebbleTransforms.push({
        x: s.x + (nextRand() - 0.5) * 0.65,
        y: groundY + pScale * 0.24,
        z: s.z + (nextRand() - 0.5) * 0.65,
        sx: pScale * (0.95 + nextRand() * 0.55),
        sy: pScale * (0.38 + nextRand() * 0.24),
        sz: pScale * (0.85 + nextRand() * 0.55),
        ry: nextRand() * Math.PI * 2,
        col: pebbleColors[Math.floor(nextRand() * pebbleColors.length)],
      });
    }

    // 3. Underwater swaying aquatic greenery / ribbon grass & shallow reeds (0.08m..1.6m depth)
    if (depth > 0.08 && depth < 1.65 && weedTransforms.length < 185 && nextRand() < 0.34) {
      // Keep underwater weeds submerged neatly below the water surface, or emerging gently right at banks
      const maxH = depth < 0.35 ? 0.52 + nextRand() * 0.34 : Math.max(0.28, Math.min(0.88, depth * 0.82));
      weedTransforms.push({
        x: s.x + (nextRand() - 0.5) * 0.5,
        y: groundY - 0.03,
        z: s.z + (nextRand() - 0.5) * 0.5,
        sx: 0.72 + nextRand() * 0.58,
        sy: maxH,
        sz: 0.72 + nextRand() * 0.58,
        ry: nextRand() * Math.PI * 2,
        col: weedColors[Math.floor(nextRand() * weedColors.length)],
      });
    }
  }

  const group = new THREE.Group();
  group.name = 'RiverbedEcosystemGroup';
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();

  // Helper for smooth water-worn rounded stone geometry
  const createSmoothRiverStoneGeo = (detail: number) => {
    const geo = new THREE.IcosahedronGeometry(1.0, detail);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vy = pos.getY(v);
      const vz = pos.getZ(v);
      const n =
        1.0 +
        Math.sin(vx * 3.1 + vz * 2.4) * 0.11 +
        Math.cos(vy * 3.5 - vx * 2.2) * 0.08;
      // Gently flatten underside so stones nest snugly into riverbed sand
      const yFlat = vy < 0 ? vy * 0.68 : vy;
      pos.setXYZ(v, vx * n, yFlat * n, vz * n);
    }
    geo.computeVertexNormals();
    return geo;
  };

  if (rockTransforms.length > 0) {
    const rockGeo = createSmoothRiverStoneGeo(1);
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.68,
      metalness: 0.04,
    });
    const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockTransforms.length);
    rockMesh.name = 'RiverbedRocks';
    rockMesh.castShadow = false;
    rockMesh.receiveShadow = true;
    for (let i = 0; i < rockTransforms.length; i++) {
      const r = rockTransforms[i];
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(r.rx, r.ry, r.rz);
      dummy.scale.set(r.sx, r.sy, r.sz);
      dummy.updateMatrix();
      rockMesh.setMatrixAt(i, dummy.matrix);
      rockMesh.setColorAt(i, tmpCol.set(r.col));
    }
    rockMesh.instanceMatrix.needsUpdate = true;
    if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
    group.add(rockMesh);
  }

  if (pebbleTransforms.length > 0) {
    const pebbleGeo = createSmoothRiverStoneGeo(0);
    const pebbleMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.62,
      metalness: 0.02,
    });
    const pebbleMesh = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleTransforms.length);
    pebbleMesh.name = 'RiverbedPebbles';
    pebbleMesh.castShadow = false;
    pebbleMesh.receiveShadow = true;
    for (let i = 0; i < pebbleTransforms.length; i++) {
      const p = pebbleTransforms[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      pebbleMesh.setMatrixAt(i, dummy.matrix);
      pebbleMesh.setColorAt(i, tmpCol.set(p.col));
    }
    pebbleMesh.instanceMatrix.needsUpdate = true;
    if (pebbleMesh.instanceColor) pebbleMesh.instanceColor.needsUpdate = true;
    group.add(pebbleMesh);
  }

  if (weedTransforms.length > 0) {
    // Sculpted 5-blade aquatic ribbon grass / riverbed kelp tuft (1 single instanced draw call!)
    const positions: number[] = [];
    const normals: number[] = [];
    const indices: number[] = [];
    const bladeCount = 5;
    let vertOffset = 0;
    for (let b = 0; b < bladeCount; b++) {
      const ang = (b / bladeCount) * Math.PI * 2 + 0.25;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const sideX = -sinA;
      const sideZ = cosA;
      const leanOut = 0.16 + (b % 2) * 0.08;
      const bladeH = 0.78 + (b % 3) * 0.14;
      const segs = 3;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const halfW = 0.065 * (1 - t * 0.82);
        const y = t * bladeH;
        const out = Math.pow(t, 1.45) * leanOut;
        const cx = cosA * out;
        const cz = sinA * out;
        positions.push(cx - sideX * halfW, y, cz - sideZ * halfW);
        positions.push(cx + sideX * halfW, y, cz + sideZ * halfW);
        normals.push(cosA, 0.35, sinA, cosA, 0.35, sinA);
      }
      for (let s = 0; s < segs; s++) {
        const r0 = vertOffset + s * 2;
        const r1 = r0 + 2;
        indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
      }
      vertOffset += (segs + 1) * 2;
    }
    const weedGeo = new THREE.BufferGeometry();
    weedGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    weedGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    weedGeo.setIndex(indices);
    weedGeo.computeVertexNormals();

    const uTime = asIslandFloatUniformNode(timeUniform, 0);
    const weedMat = new MeshStandardNodeMaterial({
      color: '#FFFFFF',
      roughness: 0.76,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    // GPU-driven gentle underwater current sway (zero CPU cost!)
    weedMat.positionNode = Fn(() => {
      const pos = positionLocal;
      const wp = positionWorld;
      const bend = clamp(pos.y, 0.0, 1.0);
      const bendSq = bend.mul(bend);
      const phase = wp.x.mul(0.55).add(wp.z.mul(0.45)).add(uTime.mul(2.15));
      const swayX = sin(phase).mul(0.16).mul(bendSq);
      const swayZ = cos(phase.mul(0.85)).mul(0.11).mul(bendSq);
      return vec3(pos.x.add(swayX), pos.y, pos.z.add(swayZ));
    })();

    const weedMesh = new THREE.InstancedMesh(weedGeo, weedMat, weedTransforms.length);
    weedMesh.name = 'RiverbedGreenery';
    weedMesh.castShadow = false;
    weedMesh.receiveShadow = true;
    for (let i = 0; i < weedTransforms.length; i++) {
      const w = weedTransforms[i];
      dummy.position.set(w.x, w.y, w.z);
      dummy.rotation.set(0, w.ry, 0);
      dummy.scale.set(w.sx, w.sy, w.sz);
      dummy.updateMatrix();
      weedMesh.setMatrixAt(i, dummy.matrix);
      weedMesh.setColorAt(i, tmpCol.set(w.col));
    }
    weedMesh.instanceMatrix.needsUpdate = true;
    if (weedMesh.instanceColor) weedMesh.instanceColor.needsUpdate = true;
    group.add(weedMesh);
  }

  return group.children.length > 0 ? group : null;
}

export function updateRiverFishAnimations(fishList: RiverFishHandle[] | undefined, elapsedTime: number): void {
  if (!fishList || fishList.length === 0) return;
  for (let i = 0; i < fishList.length; i++) {
    const f = fishList[i];
    const pts = f.riverPoints;
    const segCount = pts.length - 1;
    if (segCount < 1) continue;

    let t = (f.baseProgress + elapsedTime * f.speed) % 1;
    if (t < 0) t += 1;
    // Ping-pong smoothly so fish never teleport across river ends
    const ping = t <= 0.5 ? t * 2 : 2 - t * 2;
    const dirSign = t <= 0.5 ? 1 : -1;

    const scaled = ping * segCount;
    const segIdx = Math.min(segCount - 1, Math.max(0, Math.floor(scaled)));
    const frac = scaled - segIdx;
    const p0 = pts[segIdx];
    const p1 = pts[segIdx + 1];

    const dx = p1[0] - p0[0];
    const dz = p1[1] - p0[1];
    const len = Math.max(0.001, Math.hypot(dx, dz));
    const nx = -dz / len;
    const nz = dx / len;

    const latWave = Math.sin(elapsedTime * 1.4 + f.phase) * 0.55;
    const wx = p0[0] + dx * frac + nx * (f.lateralOffset + latWave);
    const wz = p0[1] + dz * frac + nz * (f.lateralOffset + latWave);
    const wy = f.depthY + Math.sin(elapsedTime * 2.2 + f.phase) * 0.045;

    f.group.position.set(wx, wy, wz);
    f.group.rotation.y = Math.atan2(dx * dirSign, dz * dirSign) + Math.sin(elapsedTime * 4.5 + f.phase) * 0.09;
    f.tailGroup.rotation.y = Math.sin(elapsedTime * 11.5 + f.phase) * 0.44;
  }
}

export interface WaterBodyUniformBundle {
  uWaterCol: { value: THREE.Color };
  uMurkCol: { value: THREE.Color };
  uOpacity: { value: number };
  uClarity: { value: number };
  uMurkiness: { value: number };
  uDepth: { value: number };
  uFoam: { value: number };
  uWaveSpeed: { value: number };
  uWindRipple: { value: number };
  uFlowSpeed: { value: number };
  uFlowDirX: { value: number };
  uFlowDirZ: { value: number };
  uSelected: { value: number };
  mesh: THREE.Mesh;
}

export function buildWaterBodiesGroup(
  waterBodies: WaterBodyConfig[],
  waterDepthTex: THREE.DataTexture,
  waterDepthTexSize: number,
  timeUniform: { value: number },
  style: VisualStyleId,
  terrainWorldRadius: number = IslandTerrain.radius
): {
  group: THREE.Group;
  updateUniforms: (bodies?: WaterBodyConfig[], selectedWaterBodyId?: string | null) => void;
} {
  const group = new THREE.Group();
  const bundleMap = new Map<string, WaterBodyUniformBundle>();

  for (const wb of waterBodies) {
    let geo: THREE.BufferGeometry;
    if ((wb.kind === 'river' || wb.kind === 'stream') && wb.points && wb.points.length >= 2) {
      const pts3 = wb.points.map(([px, pz]) => new THREE.Vector3(px, 0, pz));
      const curve = new THREE.CatmullRomCurve3(pts3);
      const segs = Math.max(20, pts3.length * 10);
      const samples = curve.getSpacedPoints(segs);
      const halfW = Math.max(0.8, wb.width * 0.5);
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      let accumDist = 0;

      for (let i = 0; i < samples.length; i++) {
        const cur = samples[i];
        if (i > 0) accumDist += cur.distanceTo(samples[i - 1]);
        const prev = samples[Math.max(0, i - 1)];
        const next = samples[Math.min(samples.length - 1, i + 1)];
        let tx = next.x - prev.x;
        let tz = next.z - prev.z;
        const len = Math.max(0.0001, Math.hypot(tx, tz));
        tx /= len;
        tz /= len;
        const nx = -tz;
        const nz = tx;
        const edgeWobble = Math.sin(i * 0.72 + wb.center[0] * 0.3) * (wb.shoreNoise * 0.42 * halfW);
        const w = halfW + edgeWobble;
        positions.push(cur.x - nx * w, 0, cur.z - nz * w);
        positions.push(cur.x + nx * w, 0, cur.z + nz * w);
        uvs.push(0, accumDist * 0.2);
        uvs.push(1, accumDist * 0.2);
        if (i < samples.length - 1) {
          const base = i * 2;
          indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
        }
      }
      geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
    } else {
      const radialSegs = 40;
      const rings = 4;
      geo = new THREE.CircleGeometry(1, radialSegs);
      geo.rotateX(-Math.PI / 2);
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        const r = Math.hypot(vx, vz);
        if (r > 0.001) {
          const ang = Math.atan2(vz, vx);
          const jitter =
            1 +
            (Math.sin(ang * 3 + wb.center[0] * 0.25) * 0.14 +
              Math.cos(ang * 5 - wb.center[1] * 0.3) * 0.08) *
              wb.shoreNoise;
          posAttr.setXYZ(
            i,
            vx * wb.radiusX * jitter,
            0,
            vz * wb.radiusZ * jitter
          );
        }
      }
      void rings;
      geo.translate(wb.center[0], 0, wb.center[1]);
      geo.computeVertexNormals();
    }

    const uWaterCol = uniform(new THREE.Color(wb.waterColor));
    const uMurkCol = uniform(new THREE.Color(wb.deepMurkColor));
    const uOpacity = uniform(THREE.MathUtils.clamp(wb.opacity, 0.2, 1));
    const uClarity = uniform(THREE.MathUtils.clamp(wb.clarity ?? 0.76, 0, 1));
    const uMurkiness = uniform(THREE.MathUtils.clamp(wb.murkiness ?? 0.22, 0, 1));
    const uDepth = uniform(Math.max(0.25, wb.depth));
    const uFoam = uniform(Math.max(0, wb.foamAmount));
    const uWaveSpeed = uniform(Math.max(0, wb.waveSpeed));
    const uWindRipple = uniform(Math.max(0, wb.windRipple));
    const uFlowSpeed = uniform(Math.max(0, wb.flowSpeed));
    const rad = (wb.flowAngleDeg * Math.PI) / 180;
    const uFlowDirX = uniform(Math.cos(rad));
    const uFlowDirZ = uniform(Math.sin(rad));
    const uSelected = uniform(0);

    const mat = new MeshStandardNodeMaterial({
      color: new THREE.Color(wb.waterColor),
      roughness: style === 'celToon' ? 0.28 : 0.14,
      metalness: 0.08,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const uTime = asIslandFloatUniformNode(timeUniform, 0);
    const bodyNodes = createWaterSurfaceNodes({
      waterDepthTex,
      waterDepthTexSize,
      terrainWorldRadius,
      surfaceYNode: float(IslandTerrain.waterLevel + wb.waterLevelOffset + 0.03),
      timeNode: uTime,
      baseColorNode: uWaterCol,
      deepColorNode: uMurkCol,
      maxDepthNode: uDepth,
      opacityNode: uOpacity,
      clarityNode: uClarity,
      murkinessNode: uMurkiness,
      foamAmountNode: uFoam,
      waveSpeedNode: uWaveSpeed,
      windRippleNode: uWindRipple,
      flowVecNode: vec2(uFlowDirX, uFlowDirZ).mul(uFlowSpeed),
      selectedGlowNode: uSelected,
      boundsFade: false,
    });
    mat.positionNode = bodyNodes.positionNode;
    mat.normalNode = bodyNodes.normalNode;
    mat.colorNode = bodyNodes.colorNode;

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = IslandTerrain.waterLevel + wb.waterLevelOffset + 0.03;
    mesh.receiveShadow = true;
    mesh.userData.waterBodyId = wb.id;
    mesh.userData.skipBotwStyle = true;
    group.add(mesh);

    bundleMap.set(wb.id, {
      uWaterCol,
      uMurkCol,
      uOpacity,
      uClarity,
      uMurkiness,
      uDepth,
      uFoam,
      uWaveSpeed,
      uWindRipple,
      uFlowSpeed,
      uFlowDirX,
      uFlowDirZ,
      uSelected,
      mesh,
    });
  }

  return {
    group,
    updateUniforms: (bodies?: WaterBodyConfig[], selectedWaterBodyId?: string | null) => {
      for (const wb of bodies ?? []) {
        const b = bundleMap.get(wb.id);
        if (!b) continue;
        b.uWaterCol.value.set(wb.waterColor);
        b.uMurkCol.value.set(wb.deepMurkColor);
        b.uOpacity.value = THREE.MathUtils.clamp(wb.opacity, 0.2, 1);
        b.uClarity.value = THREE.MathUtils.clamp(wb.clarity ?? 0.76, 0, 1);
        b.uMurkiness.value = THREE.MathUtils.clamp(wb.murkiness ?? 0.22, 0, 1);
        b.uDepth.value = Math.max(0.25, wb.depth);
        b.uFoam.value = Math.max(0, wb.foamAmount);
        b.uWaveSpeed.value = Math.max(0, wb.waveSpeed);
        b.uWindRipple.value = Math.max(0, wb.windRipple);
        b.uFlowSpeed.value = Math.max(0, wb.flowSpeed);
        const rad = (wb.flowAngleDeg * Math.PI) / 180;
        b.uFlowDirX.value = Math.cos(rad);
        b.uFlowDirZ.value = Math.sin(rad);
        b.uSelected.value = selectedWaterBodyId === wb.id ? 1 : 0;
        b.mesh.position.y = IslandTerrain.waterLevel + wb.waterLevelOffset + 0.03;
      }
    },
  };
}

export function buildDirtPebblesGroup(
  terrain: TerrainData,
  dirtConfig?: DirtAndRoadConfig
): THREE.InstancedMesh | null {
  const cfg = dirtConfig ?? createDefaultDirtAndRoadConfig();
  if (cfg.pebbleDensity <= 0.02) return null;

  const dirtCells: [number, number][] = [];
  const terrainRadius = getTerrainRadius(terrain);
  const step = (terrainRadius * 2) / terrain.size;
  for (let row = 1; row < terrain.size; row++) {
    for (let col = 1; col < terrain.size; col++) {
      const idx = row * (terrain.size + 1) + col;
      const layer = terrain.layers[idx];
      const h = terrain.heights[idx];
      if ((layer === 6 || layer === 8 || layer === 1) && h > IslandTerrain.waterLevel + 0.08) {
        const wx = -terrainRadius + col * step;
        const wz = -terrainRadius + row * step;
        if (terrain.freeformWorld || Math.hypot(wx, wz) < getTerrainShoreRadius(terrain) - 4) {
          dirtCells.push([wx, wz]);
        }
      }
    }
  }
  if (dirtCells.length === 0) return null;

  const maxPebbles = terrain.size >= 256 ? 2600 : 880;
  const targetCount = Math.min(maxPebbles, Math.max(16, Math.round(dirtCells.length * cfg.pebbleDensity * 1.25)));
  const pebbleGeo = createFacetedRockGeometry(0.14, 1.22, 0.65, 1.05, 19);
  const mat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.88,
    flatShading: true,
  });
  const instMesh = new THREE.InstancedMesh(pebbleGeo, mat, targetCount);
  instMesh.castShadow = false;
  instMesh.receiveShadow = true;

  const baseColor = new THREE.Color(cfg.pebbleColor || '#7B746C');
  const tmpColor = new THREE.Color();
  const dummy = new THREE.Object3D();

  let placed = 0;
  for (let i = 0; i < targetCount; i++) {
    const cellIdx = (i * 37 + 11) % dirtCells.length;
    const [cx, cz] = dirtCells[cellIdx];
    const hash1 = Math.sin(i * 12.9898 + cx * 0.47 + cz * 0.83) * 43758.5453;
    const r1 = hash1 - Math.floor(hash1);
    const hash2 = Math.sin(i * 78.233 - cz * 0.61) * 29432.1234;
    const r2 = hash2 - Math.floor(hash2);
    const hash3 = Math.sin(i * 45.164 + cx * 0.91) * 19341.732;
    const r3 = hash3 - Math.floor(hash3);

    const spreadRange = (0.35 + cfg.pebbleSpread * 1.45) * step;
    const px = cx + (r1 - 0.5) * spreadRange;
    const pz = cz + (r2 - 0.5) * spreadRange;
    const py = sampleTerrainHeight(terrain, px, pz);
    if (py < IslandTerrain.waterLevel + 0.1) continue;

    const jitter = cfg.pebbleShapeRandomness;
    const baseScale = 0.58 + r3 * 0.98;
    const sx = baseScale * (1 + (r1 - 0.5) * 0.7 * jitter);
    const sy = baseScale * (0.7 + (r2 - 0.5) * 0.5 * jitter);
    const sz = baseScale * (1 + (r3 - 0.5) * 0.7 * jitter);

    dummy.position.set(px, py + 0.02 * sy, pz);
    dummy.rotation.set((r1 - 0.5) * 0.5 * jitter, r2 * Math.PI * 2, (r3 - 0.5) * 0.5 * jitter);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    instMesh.setMatrixAt(placed, dummy.matrix);

    tmpColor.copy(baseColor).offsetHSL(
      (r1 - 0.5) * 0.08 * cfg.pebbleHueVariance,
      (r2 - 0.5) * 0.14 * cfg.pebbleHueVariance,
      (r3 - 0.5) * 0.22 * cfg.pebbleHueVariance
    );
    instMesh.setColorAt(placed, tmpColor);
    placed++;
  }
  instMesh.count = placed;
  instMesh.instanceMatrix.needsUpdate = true;
  if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
  return instMesh;
}

export function buildCavesGroup(
  level: GameLevel,
  caves: CaveGrotto[],
  timeUniform: { value: number },
  flameMeshes: IslandSceneHandles['flameMeshes'],
  torchLights: TorchLightHandle[],
  caveInteractiveHandles?: CaveInteractiveHandles
): THREE.Group {
  const group = new THREE.Group();
  const uCaveTime = asIslandFloatUniformNode(timeUniform, 0);
  const atlas = getTerrainTextureAtlas();
  const customCaveTex = level.sceneryTextures?.cave;

  const markXRayMesh = <T extends THREE.Object3D>(obj: T, order = 42): T => {
    obj.renderOrder = order;
    obj.userData.skipBotwStyle = true;
    obj.traverse((c) => {
      c.renderOrder = order;
      c.userData.skipBotwStyle = true;
    });
    return obj;
  };

  // Shared see-through X-Ray materials (depthTest: false) so carved cave interiors are visible right through the solid mountain
  const xRaySafeDomeMat = new THREE.MeshBasicMaterial({
    color: '#38BDF8',
    transparent: true,
    opacity: 0.22,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const xRaySafeWireMat = new THREE.MeshBasicMaterial({
    color: '#38BDF8',
    transparent: true,
    opacity: 0.58,
    depthTest: false,
    depthWrite: false,
    wireframe: true,
  });
  const xRayFloorDiscMat = new THREE.MeshBasicMaterial({
    color: '#0EA5E9',
    transparent: true,
    opacity: 0.34,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const registerXRayOverlay = (overlay: THREE.Object3D) => {
    overlay.visible = false;
    markXRayMesh(overlay, 42);
    caveInteractiveHandles?.xRayOverlays?.push(overlay);
  };

  const resolveCaveMaterialPair = (x: number, z: number) => {
    const baseStone = enableDiffuseRoughnessEon(
      new THREE.MeshStandardMaterial({
        map: atlas.craggyCaveRock,
        color: '#6C7382',
        roughness: 0.9,
        flatShading: true,
      }),
      0.92
    ) as THREE.MeshStandardMaterial;
    const baseDark = enableDiffuseRoughnessEon(
      new THREE.MeshStandardMaterial({
        map: atlas.craggyCaveRock,
        color: '#464C59',
        roughness: 0.94,
        flatShading: true,
      }),
      0.94
    ) as THREE.MeshStandardMaterial;

    if (customCaveTex?.enabled && customCaveTex.textureId) {
      applySurfaceTextureToMaterial(baseStone, customCaveTex, {
        baseTintHex: '#8E96A6',
        preserveFlatShading: true,
      });
      applySurfaceTextureToMaterial(baseDark, customCaveTex, {
        baseTintHex: '#5E6573',
        preserveFlatShading: true,
      });
      baseDark.color.multiplyScalar(0.76);
    }

    let wPreset = customCaveTex?.enabled && customCaveTex.weathering ? customCaveTex.weathering : 'none';
    let wIntensity = customCaveTex?.enabled ? customCaveTex.weatheringIntensity ?? 0.65 : 0.65;
    if (wPreset === 'none') {
      const tw = sampleTerrainWeathering(level.terrain, x, z);
      const candidates: Array<{ p: 'moss' | 'cracked' | 'scorched' | 'muddy' | 'snow'; v: number }> = [
        { p: 'cracked', v: tw.cracks },
        { p: 'moss', v: tw.moss },
        { p: 'scorched', v: tw.scorch },
        { p: 'muddy', v: tw.mud },
        { p: 'snow', v: tw.frost },
      ];
      let best = candidates[0];
      for (const c of candidates) {
        if (c.v > best.v) best = c;
      }
      if (best.v > 0.1) {
        wPreset = best.p;
        wIntensity = Math.min(1, best.v * 1.15);
      }
    }

    if (wPreset === 'none') {
      return { stone: baseStone as THREE.Material, dark: baseDark as THREE.Material };
    }

    const wrap = (src: THREE.MeshStandardMaterial, roughFallback: number): THREE.Material => {
      const base = getSharedWeatheringBaseMaterial({
        hasMap: Boolean(src.map),
        doubleSide: src.side === THREE.DoubleSide,
        transparent: src.transparent,
        vertexColors: src.vertexColors,
      });
      const inst = createMaterialVariantInstance(base, {
        colorHex: `#${src.color.getHexString()}`,
        roughness: src.roughness ?? roughFallback,
        metalness: src.metalness ?? 0.04,
        diffuseRoughness: 0.92,
        map: src.map ?? null,
        normalMap: src.normalMap ?? null,
        bumpMap: src.bumpMap ?? null,
        bumpScale: src.bumpScale ?? 1,
        weathering: wPreset,
        weatheringIntensity: wIntensity,
      });
      src.dispose();
      return inst;
    };

    return {
      stone: wrap(baseStone, 0.9),
      dark: wrap(baseDark, 0.94),
    };
  };

  const mossMat = enableDiffuseRoughnessEon(
    new THREE.MeshStandardMaterial({
      map: atlas.moss,
      color: '#4D8B4C',
      roughness: 0.84,
      flatShading: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    0.88
  ) as THREE.MeshStandardMaterial;
  const mossBrightMat = enableDiffuseRoughnessEon(
    new THREE.MeshStandardMaterial({
      map: atlas.moss,
      color: '#62A354',
      roughness: 0.82,
      flatShading: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    0.86
  ) as THREE.MeshStandardMaterial;

  const puddleWaterMat = new THREE.MeshStandardMaterial({
    color: '#1E5E7E',
    roughness: 0.06,
    metalness: 0.38,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const caveGrassMat = new THREE.MeshStandardMaterial({
    color: '#539E46',
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const dripDropGeo = new THREE.SphereGeometry(0.065, 6, 6);
  dripDropGeo.scale(0.72, 1.6, 0.72);
  const dripDropMat = new THREE.MeshStandardMaterial({
    color: '#BAE6FD',
    emissive: '#38BDF8',
    emissiveIntensity: 0.45,
    roughness: 0.08,
    transparent: true,
    opacity: 0.9,
  });
  const dripRippleGeo = new THREE.RingGeometry(0.11, 0.24, 18);
  dripRippleGeo.rotateX(-Math.PI / 2);

  const batBodyGeo = new THREE.CapsuleGeometry(0.11, 0.2, 5, 7);
  const batEarGeo = new THREE.ConeGeometry(0.055, 0.14, 4);
  const batWingGeo = new THREE.BufferGeometry();
  batWingGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        0, 0, 0,
        0.42, 0.08, 0.04,
        0.24, -0.18, 0.02,
        0.42, 0.08, 0.04,
        0.74, 0.02, -0.02,
        0.52, -0.2, 0.01,
      ],
      3
    )
  );
  batWingGeo.computeVertexNormals();
  const batFurMat = new THREE.MeshStandardMaterial({
    color: '#26232B',
    roughness: 0.85,
  });
  const batWingMat = new THREE.MeshStandardMaterial({
    color: '#19161D',
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const batEyeMat = new THREE.MeshBasicMaterial({ color: '#FBBF24' });

  const spawnCeilingDrip = (
    parent: THREE.Group,
    localX: number,
    startY: number,
    endY: number,
    localZ: number,
    worldX: number,
    worldZ: number,
    rate: number,
    phase: number
  ) => {
    const dropMesh = new THREE.Mesh(dripDropGeo, dripDropMat);
    dropMesh.position.set(localX, startY, localZ);
    const rippleMat = new THREE.MeshBasicMaterial({
      color: '#7DD3FC',
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const rippleMesh = new THREE.Mesh(dripRippleGeo, rippleMat);
    rippleMesh.position.set(localX, endY + 0.075, localZ);
    parent.add(dropMesh, rippleMesh);
    caveInteractiveHandles?.drips.push({
      dropMesh,
      rippleMesh,
      startY,
      endY,
      x: worldX,
      z: worldZ,
      speed: 0.55 + Math.max(0.15, rate) * 0.65,
      phase,
    });
  };

  const spawnHangingBat = (
    parent: THREE.Group,
    caveId: string,
    localX: number,
    hangY: number,
    localZ: number,
    worldX: number,
    worldY: number,
    worldZ: number,
    scareRadius: number,
    phase: number
  ) => {
    const batGroup = new THREE.Group();
    batGroup.position.set(localX, hangY, localZ);
    // Hang upside-down by default
    batGroup.rotation.z = Math.PI;

    const body = new THREE.Mesh(batBodyGeo, batFurMat);
    const earL = new THREE.Mesh(batEarGeo, batFurMat);
    earL.position.set(-0.06, 0.18, 0.03);
    earL.rotation.z = 0.25;
    const earR = new THREE.Mesh(batEarGeo, batFurMat);
    earR.position.set(0.06, 0.18, 0.03);
    earR.rotation.z = -0.25;

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 5, 5), batEyeMat);
    eyeL.position.set(-0.04, 0.1, 0.1);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.04;

    const leftWing = new THREE.Group();
    leftWing.position.set(-0.08, 0.02, 0);
    const lwMesh = new THREE.Mesh(batWingGeo, batWingMat);
    lwMesh.scale.x = -1;
    leftWing.add(lwMesh);

    const rightWing = new THREE.Group();
    rightWing.position.set(0.08, 0.02, 0);
    const rwMesh = new THREE.Mesh(batWingGeo, batWingMat);
    rightWing.add(rwMesh);

    // Folded wings while roosting upside down
    leftWing.rotation.y = 0.85;
    rightWing.rotation.y = -0.85;

    batGroup.add(body, earL, earR, eyeL, eyeR, leftWing, rightWing);
    parent.add(batGroup);

    caveInteractiveHandles?.bats.push({
      caveId,
      group: batGroup,
      leftWing,
      rightWing,
      roostPos: [localX, hangY, localZ],
      roostWorldPos: [worldX, worldY, worldZ],
      scareRadius: Math.max(2, scareRadius),
      phase,
      state: 'hanging',
      scareTime: 0,
      flightDir: [Math.cos(phase * 1.7), 0.18, Math.sin(phase * 1.7)],
    });
  };

  const spawnCaveGrassTuft = (parent: THREE.Group, lx: number, ly: number, lz: number, scale: number, seed: number) => {
    const tuft = new THREE.Group();
    tuft.position.set(lx, ly, lz);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.06 * scale, 0.42 * scale, 4), caveGrassMat);
      const ang = (b / 4) * Math.PI * 2 + seed;
      blade.position.set(Math.cos(ang) * 0.08 * scale, 0.18 * scale, Math.sin(ang) * 0.08 * scale);
      blade.rotation.z = Math.cos(ang) * 0.25;
      blade.rotation.x = Math.sin(ang) * 0.25;
      tuft.add(blade);
    }
    parent.add(tuft);
  };

  const tagCaveId = (root: THREE.Object3D, caveId: string) => {
    root.userData.caveId = caveId;
    root.traverse((child) => {
      child.userData.caveId = caveId;
    });
  };

  const attachInteriorSpring = (
    parent: THREE.Group,
    cx: number,
    cz: number,
    widthSpan: number,
    depthSpan: number,
    flow: number,
    localY = 0.08
  ) => {
    const springMat = new MeshStandardNodeMaterial({
      color: new THREE.Color('#2AA8DF'),
      roughness: 0.16,
      metalness: 0.08,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    springMat.colorNode = Fn(() => {
      const p = positionLocal;
      const shimmer = sin(p.z.mul(2.4).add(uCaveTime.mul(2.5 * Math.max(0.2, flow)))).mul(0.08);
      return vec4(vec3(0.18, 0.68, 0.88).add(vec3(0.1, 0.14, 0.16).mul(shimmer)), 0.84);
    })();
    const creek = new THREE.Mesh(
      new THREE.PlaneGeometry(widthSpan, depthSpan, 8, 12),
      springMat
    );
    creek.rotation.x = -Math.PI / 2;
    creek.position.set(cx, localY, cz);
    parent.add(creek);
  };

  const renderCarvedTunnelNodes = (
    cave: CaveGrotto,
    mats: { stone: THREE.Material; dark: THREE.Material },
    crystalMat: THREE.Material
  ) => {
    if (!cave.tunnelNodes || cave.tunnelNodes.length === 0) return;

    const tunnelGroup = new THREE.Group();
    const xRayTunnelGroup = new THREE.Group();
    const baseFloorY =
      cave.floorElevation ??
      cave.tunnelNodes[0]?.floorY ??
      sampleLevelHeight(level, cave.x, cave.z);

    // 1. Continuous organically sculpted rock tunnel shell, walkable floor & unified vertex-colored X-ray vault
    const tunnelGeo = buildCarvedCaveTunnelGeometry(
      cave.tunnelNodes,
      baseFloorY,
      (x, z) => sampleTerrainHeight(level.terrain, x, z)
    );

    const wallMat = (mats.stone as THREE.MeshStandardMaterial).clone();
    wallMat.vertexColors = true;
    wallMat.side = THREE.DoubleSide;
    const floorMat = (mats.dark as THREE.MeshStandardMaterial).clone();
    floorMat.vertexColors = true;
    floorMat.side = THREE.DoubleSide;

    const rockWallMesh = new THREE.Mesh(tunnelGeo.rockWallGeo, wallMat);
    rockWallMesh.castShadow = true;
    rockWallMesh.receiveShadow = true;
    tunnelGroup.add(rockWallMesh);

    const rockFloorMesh = new THREE.Mesh(tunnelGeo.rockFloorGeo, floorMat);
    rockFloorMesh.receiveShadow = true;
    rockFloorMesh.userData.isGround = true;
    tunnelGroup.add(rockFloorMesh);

    // Unified X-ray see-through vault + wireframe + floor ribbon (vertex-colored by mountain clearance)
    const xRayVaultMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.24,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const xRayVaultWireMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.64,
      depthTest: false,
      depthWrite: false,
      wireframe: true,
    });
    const xRayRibbonMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.36,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const xVaultMesh = new THREE.Mesh(tunnelGeo.xRayVaultGeo, xRayVaultMat);
    markXRayMesh(xVaultMesh, 41);
    const xWireMesh = new THREE.Mesh(tunnelGeo.xRayVaultGeo, xRayVaultWireMat);
    markXRayMesh(xWireMesh, 43);
    const xFloorMesh = new THREE.Mesh(tunnelGeo.xRayFloorGeo, xRayRibbonMat);
    markXRayMesh(xFloorMesh, 42);
    xRayTunnelGroup.add(xVaultMesh, xWireMesh, xFloorMesh);

    // 2. Collect instanced matrices across tunnel nodes so stalactites, stalagmites, crystals, moss & grass render in 5 draw calls!
    const mossMatrices: THREE.Matrix4[] = [];
    const stalactiteMatrices: THREE.Matrix4[] = [];
    const stalagmiteMatrices: THREE.Matrix4[] = [];
    const crystalMatrices: THREE.Matrix4[] = [];
    const grassMatrices: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    let torchLightCount = 0;

    cave.tunnelNodes.forEach((node, nIdx) => {
      const nodeFloorY = cave.floorElevation ?? node.floorY ?? baseFloorY;
      const rad = Math.max(2.0, node.radius || 3.4);
      const ceilH = Math.max(2.8, node.height || 4.0);

      // Moss carpets
      const mossAmt = node.moss ?? cave.mossDensity ?? 0.65;
      if (mossAmt > 0.08) {
        const mossCount = Math.max(1, Math.min(5, Math.round(mossAmt * 4)));
        for (let m = 0; m < mossCount; m++) {
          const ang = (m / mossCount) * Math.PI * 2 + nIdx * 1.1;
          const dist = ((m * 0.37) % 0.68) * rad;
          dummy.position.set(
            node.x + Math.cos(ang) * dist,
            nodeFloorY + 0.05 + (m % 3) * 0.004,
            node.z + Math.sin(ang) * dist
          );
          dummy.rotation.set(0, ang, 0);
          dummy.scale.set(0.65 + mossAmt * 0.5, 0.09, 0.55 + mossAmt * 0.48);
          dummy.updateMatrix();
          mossMatrices.push(dummy.matrix.clone());
        }
      }

      // Reflective floor puddles (spaced gently to avoid clutter)
      const puddleAmt = node.puddle ?? cave.puddleDensity ?? 0.45;
      if (puddleAmt > 0.12 && nIdx % 2 === 0) {
        const puddleDisc = new THREE.Mesh(
          new THREE.CircleGeometry(Math.min(rad * 0.66, (0.7 + puddleAmt * 1.1) * (rad / 3.2)), 18),
          puddleWaterMat
        );
        puddleDisc.rotation.x = -Math.PI / 2;
        puddleDisc.position.set(
          node.x + 0.15 * Math.sin(nIdx),
          nodeFloorY + 0.04 + (nIdx % 3) * 0.003,
          node.z - 0.15 * Math.cos(nIdx)
        );
        tunnelGroup.add(puddleDisc);
      }

      // Cave grass tufts (instanced)
      const grassAmt = node.grass ?? cave.grassDensity ?? 0.25;
      if (grassAmt > 0.08) {
        const tuftCount = Math.max(1, Math.min(5, Math.round(grassAmt * 4)));
        for (let gi = 0; gi < tuftCount; gi++) {
          const ang = (gi / tuftCount) * Math.PI * 2 + nIdx * 0.7;
          const dist = (0.28 + ((gi * 0.29) % 0.52)) * rad;
          const gx = node.x + Math.cos(ang) * dist;
          const gz = node.z + Math.sin(ang) * dist;
          const sc = 0.82 + (gi % 3) * 0.2;
          for (let b = 0; b < 3; b++) {
            const bAng = (b / 3) * Math.PI * 2 + gi + nIdx;
            dummy.position.set(
              gx + Math.cos(bAng) * 0.08 * sc,
              nodeFloorY + 0.16 * sc,
              gz + Math.sin(bAng) * 0.08 * sc
            );
            dummy.rotation.set(Math.sin(bAng) * 0.25, bAng, Math.cos(bAng) * 0.25);
            dummy.scale.setScalar(sc);
            dummy.updateMatrix();
            grassMatrices.push(dummy.matrix.clone());
          }
        }
      }

      // Ceiling stalactites (instanced)
      const stalAmt = node.stalactites ?? cave.stalactiteDensity ?? 0.65;
      const stalCount = Math.min(6, Math.round(stalAmt * 5));
      for (let si = 0; si < stalCount; si++) {
        const ang = (si / Math.max(1, stalCount)) * Math.PI * 2 + nIdx * 0.9;
        const dist = (0.18 + ((si * 0.31) % 0.56)) * rad;
        const sc = 0.75 + (si % 3) * 0.26;
        dummy.position.set(
          node.x + Math.cos(ang) * dist,
          nodeFloorY + ceilH * (0.94 - (dist / rad) * 0.18) - 0.25,
          node.z + Math.sin(ang) * dist
        );
        dummy.rotation.set(Math.PI, ang, 0);
        dummy.scale.set(sc, sc * 1.15, sc);
        dummy.updateMatrix();
        stalactiteMatrices.push(dummy.matrix.clone());
      }

      // Floor stalagmites (instanced)
      const stagAmt = node.stalagmites ?? cave.stalagmiteDensity ?? 0.5;
      const stagCount = Math.min(4, Math.round(stagAmt * 3.5));
      for (let smi = 0; smi < stagCount; smi++) {
        const ang = (smi / Math.max(1, stagCount)) * Math.PI * 2 + nIdx * 1.4 + 0.5;
        const dist = (0.58 + ((smi * 0.19) % 0.28)) * rad;
        const sc = 0.72 + (smi % 3) * 0.22;
        dummy.position.set(
          node.x + Math.cos(ang) * dist,
          nodeFloorY + 0.4 * sc,
          node.z + Math.sin(ang) * dist
        );
        dummy.rotation.set(0, ang, 0);
        dummy.scale.set(sc, sc * 1.08, sc);
        dummy.updateMatrix();
        stalagmiteMatrices.push(dummy.matrix.clone());
      }

      // Glowing crystal clusters (instanced)
      const cryAmt = node.crystals ?? cave.crystalDensity ?? 0.5;
      const cryCount = Math.min(4, Math.round(cryAmt * 3.5));
      for (let ci = 0; ci < cryCount; ci++) {
        const ang = (ci / Math.max(1, cryCount)) * Math.PI * 2 + nIdx * 1.9;
        const dist = (0.55 + ((ci * 0.23) % 0.32)) * rad;
        dummy.position.set(
          node.x + Math.cos(ang) * dist,
          nodeFloorY + 0.38 + (ci % 2) * 0.18,
          node.z + Math.sin(ang) * dist
        );
        dummy.rotation.set(0.2, ang, 0.18);
        dummy.scale.set(0.75, 1.55, 0.75);
        dummy.updateMatrix();
        crystalMatrices.push(dummy.matrix.clone());
      }

      // Animated ceiling drips (capped sensibly per tunnel)
      const hasDrips = node.hasDrips ?? cave.hasCeilingDrips !== false;
      if (hasDrips && (cave.dripRate ?? 0.6) > 0.05 && nIdx % 2 === 0) {
        const dripsInNode = Math.max(1, Math.min(2, Math.round((cave.dripRate ?? 0.6) * 2)));
        for (let di = 0; di < dripsInNode; di++) {
          const ang = di * 2.2 + nIdx * 1.3;
          const dist = (0.14 + (di % 3) * 0.2) * rad;
          const wx = node.x + Math.cos(ang) * dist;
          const wz = node.z + Math.sin(ang) * dist;
          spawnCeilingDrip(
            tunnelGroup,
            wx,
            nodeFloorY + ceilH - 0.35,
            nodeFloorY + 0.02,
            wz,
            wx,
            wz,
            cave.dripRate ?? 0.6,
            nIdx * 1.7 + di * 2.3
          );
        }
      }

      // Upside-down hanging bats
      const nodeBats =
        typeof node.batCount === 'number'
          ? node.batCount
          : node.hasBats || cave.hasHangingBats !== false
          ? Math.max(
              0,
              Math.min(
                2,
                Math.round((cave.batCount ?? 5) / Math.max(1, cave.tunnelNodes!.length))
              )
            )
          : 0;
      for (let bi = 0; bi < nodeBats; bi++) {
        const ang = (bi / Math.max(1, nodeBats)) * Math.PI * 2 + nIdx * 1.5;
        const dist = (0.16 + ((bi * 0.25) % 0.4)) * rad;
        const wx = node.x + Math.cos(ang) * dist;
        const wz = node.z + Math.sin(ang) * dist;
        const hangY = nodeFloorY + ceilH - 0.38;
        spawnHangingBat(
          tunnelGroup,
          cave.id,
          wx,
          hangY,
          wz,
          wx,
          hangY,
          wz,
          cave.batScareRadius ?? 6.5,
          nIdx * 2.1 + bi * 1.4
        );
      }

      // Flickering cave wall torches (cap dynamic PointLights to keep WebGPU light count fast!)
      const wantsTorch =
        Boolean(node.hasTorch) ||
        ((cave.torchCount ?? 2) > 0 &&
          nIdx % Math.max(2, Math.floor(cave.tunnelNodes!.length / Math.max(1, cave.torchCount ?? 2))) === 0);
      if (wantsTorch) {
        const tAng = nIdx * 1.8 + 0.6;
        const tx = node.x + Math.cos(tAng) * (rad * 0.84);
        const tz = node.z + Math.sin(tAng) * (rad * 0.84);
        const addLight = torchLightCount < 3;
        if (addLight) torchLightCount++;
        addWallTorch(
          tunnelGroup,
          tx,
          nodeFloorY + Math.min(ceilH * 0.58, 2.05),
          tz,
          -Math.cos(tAng),
          -Math.sin(tAng),
          flameMeshes,
          torchLights,
          addLight,
          nIdx * 1.9
        );
      }
    });

    const addInstancedBatch = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      matrices: THREE.Matrix4[],
      castShadow = false
    ) => {
      if (matrices.length === 0) {
        geo.dispose();
        return;
      }
      const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
      for (let i = 0; i < matrices.length; i++) {
        inst.setMatrixAt(i, matrices[i]);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.castShadow = castShadow;
      inst.receiveShadow = true;
      tunnelGroup.add(inst);
    };

    addInstancedBatch(createFacetedRockGeometry(1.0, 1.0, 1.0, 1.0, 73), mossMat, mossMatrices);
    addInstancedBatch(new THREE.ConeGeometry(0.17, 0.88, 7), mats.dark, stalactiteMatrices);
    addInstancedBatch(new THREE.ConeGeometry(0.21, 0.98, 7), mats.dark, stalagmiteMatrices);
    addInstancedBatch(new THREE.OctahedronGeometry(0.26, 0), crystalMat, crystalMatrices);
    addInstancedBatch(new THREE.ConeGeometry(0.06, 0.42, 4), caveGrassMat, grassMatrices);

    registerXRayOverlay(xRayTunnelGroup);
    tunnelGroup.add(xRayTunnelGroup);
    tagCaveId(tunnelGroup, cave.id);
    group.add(tunnelGroup);
  };

  let builtMainMountainCave = false;
  for (const rawCave of caves) {
    const cave = normalizeCaveGrotto(rawCave);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: cave.crystalColor ?? '#6CE5FF',
      emissive: cave.crystalColor ?? '#38BDF8',
      emissiveIntensity: 1.45,
      roughness: 0.2,
    });

    // Primary reachable Mountain-Base Cave with full multi-room enterable interior
    if (!builtMainMountainCave && Math.hypot(cave.x - MountainCave.x, cave.z - MountainCave.z) < 6) {
      builtMainMountainCave = true;
      const mats = resolveCaveMaterialPair(cave.x, cave.z);
      const mainG = buildMountainCaveInterior(
        mats.stone,
        mats.dark,
        mossMat,
        mossBrightMat,
        flameMeshes,
        torchLights
      );
      mainG.scale.set(
        cave.entranceWidth ?? 1,
        cave.entranceHeight ?? 1,
        cave.cavityDepth ?? 1
      );

      // X-Ray see-through interior overlay for all 8 stepped & subterranean chambers of Shadowrock Cavern
      const mainXRayGroup = new THREE.Group();
      for (let rIdx = 0; rIdx < MOUNTAIN_CAVE_ROOMS.length; rIdx++) {
        const r = MOUNTAIN_CAVE_ROOMS[rIdx];
        const rw = r.xMax - r.xMin;
        const rd = r.zMax - r.zMin;
        const rcx = (r.xMin + r.xMax) * 0.5;
        const rcz = (r.zMin + r.zMax) * 0.5;
        const localBaseY = r.floorY - MountainCave.floorY;
        const localTopY = r.ceilingY - MountainCave.floorY;
        const rh = Math.max(3.6, localTopY - localBaseY);
        const roomBoxGeo = new THREE.BoxGeometry(rw, rh, rd, 2, 2, 3);
        const roomShell = new THREE.Mesh(roomBoxGeo, xRaySafeDomeMat);
        roomShell.position.set(rcx, localBaseY + rh * 0.5, rcz);
        const roomWire = new THREE.Mesh(roomBoxGeo, xRaySafeWireMat);
        roomWire.position.set(rcx, localBaseY + rh * 0.5, rcz);
        const roomFloor = new THREE.Mesh(new THREE.PlaneGeometry(rw * 0.94, rd * 0.94), xRayFloorDiscMat);
        roomFloor.rotation.x = -Math.PI / 2;
        roomFloor.position.set(rcx, localBaseY + 0.08 + rIdx * 0.005, rcz);
        mainXRayGroup.add(roomShell, roomWire, roomFloor);
      }
      registerXRayOverlay(mainXRayGroup);
      mainG.add(mainXRayGroup);

      // Glowing Crystal Clusters across Whispering Crystal Chasm, Abyssal Vault & Mirror Lake
      if ((cave.crystalDensity ?? 0.5) > 0.1) {
        const extraCrystals = Math.max(8, Math.round((cave.crystalDensity ?? 0.5) * 14));
        for (let ci = 0; ci < extraCrystals; ci++) {
          const crys = new THREE.Mesh(new THREE.OctahedronGeometry(0.45 + (ci % 3) * 0.18, 0), crystalMat);
          const cx = 15.5 + (ci % 4) * 2.9;
          const cz = -25.2 - ((ci * 2.15) % 11.5);
          const localFloor = sampleMountainCaveLocalSurface(cx, cz).floorY - MountainCave.floorY;
          crys.position.set(cx, localFloor + 0.55 + (ci % 2) * 0.25, cz);
          crys.scale.set(0.85, 2.2 + (ci % 3) * 0.4, 0.85);
          crys.rotation.set(0.18, ci * 0.7, 0.14);
          mainG.add(crys);
        }
        // Colossal Abyssal Vault & Mirror Lake glowing crystal clusters
        const subCrystalSpots: [number, number, number, number][] = [
          [-15.2, -18.4, -64.0, 1.3],
          [15.2, -18.4, -64.0, 1.3],
          [-15.2, -83.5, -83.5, 1.4],
          [15.2, -18.4, -83.5, 1.4],
          [0.0, -18.3, -87.4, 1.75],
          [30.8, -19.0, -65.5, 1.35],
          [30.8, -19.0, -79.5, 1.35],
        ];
        for (let si = 0; si < subCrystalSpots.length; si++) {
          const [sx, _, sz, sc] = subCrystalSpots[si];
          const localFloor = sampleMountainCaveLocalSurface(sx, sz).floorY - MountainCave.floorY;
          const crys = new THREE.Mesh(new THREE.OctahedronGeometry(0.48 + (si % 2) * 0.15, 0), crystalMat);
          crys.position.set(sx, localFloor + 0.68, sz);
          crys.scale.set(0.9 * sc, 2.2 * sc, 0.9 * sc);
          crys.rotation.y = si * 0.9;
          mainG.add(crys);
        }
      }
      // Root-Bound Grotto plunge pool (-7.85m world) & Sunken Mirror Lake (-18.2m world)
      if (cave.hasSpring !== false) {
        attachInteriorSpring(mainG, -22.2, -31.0, 9.6, 12.2, cave.springFlow ?? 0.75, -9.32);
        attachInteriorSpring(mainG, 26.8, -72.5, 12.6, 18.8, cave.springFlow ?? 0.75, -19.32);
      }
      // Reflective Floor Puddles across entry, crossroads & towering cathedral floor
      if ((cave.puddleDensity ?? 0.45) > 0.08) {
        const puddleSpots: [number, number, number][] = [
          [-1.2, -7.2, 1.4],
          [1.6, -15.4, 1.6],
          [-2.8, -30.5, 2.4],
          [3.6, -34.2, 2.1],
          [-3.8, -68.4, 3.2],
          [4.2, -77.6, 2.9],
        ];
        puddleSpots.forEach(([px, pz, pr], pIdx) => {
          const localY = sampleMountainCaveLocalSurface(px, pz).floorY - MountainCave.floorY;
          const pMesh = new THREE.Mesh(
            new THREE.CircleGeometry(pr * (0.65 + (cave.puddleDensity ?? 0.45) * 0.65), 20),
            puddleWaterMat
          );
          pMesh.rotation.x = -Math.PI / 2;
          pMesh.position.set(px, localY + 0.045 + pIdx * 0.004, pz);
          mainG.add(pMesh);
        });
      }
      // Subterranean cave moss & grass tufts near sunlit mouth + Root-Bound Waterfall Grotto
      if ((cave.grassDensity ?? 0.25) > 0.08) {
        const tuftCount = Math.round((cave.grassDensity ?? 0.25) * 16);
        for (let gi = 0; gi < tuftCount; gi++) {
          const inGrotto = gi % 2 === 1;
          const gx = inGrotto ? -19.5 - (gi % 4) * 1.4 : ((gi % 4) - 1.5) * 1.3;
          const gz = inGrotto ? -26.5 - (gi % 5) * 1.9 : -1.5 - gi * 1.6;
          const localY = sampleMountainCaveLocalSurface(gx, gz).floorY - MountainCave.floorY;
          spawnCaveGrassTuft(mainG, gx, localY + 0.01, gz, 0.95, gi);
        }
      }
      // Ceiling Drips falling smoothly from exact sculpted ceiling heights across chambers
      if (cave.hasCeilingDrips !== false && (cave.dripRate ?? 0.6) > 0.05) {
        const dripAnchors: [number, number][] = [
          [-1.2, -7.2],
          [1.6, -15.4],
          [-21.4, -30.5],
          [19.5, -31.0],
          [-3.8, -68.4],
          [23.5, -67.5],
        ];
        dripAnchors.forEach(([dx, dz], idx) => {
          const surf = sampleMountainCaveLocalSurface(dx, dz);
          const localFloorY = surf.floorY - MountainCave.floorY;
          const localCeilY = surf.ceilingY - MountainCave.floorY - 0.35;
          const [worldX, worldZ] = [
            MountainCave.x + dx * Math.cos(MountainCave.yaw) + dz * Math.sin(MountainCave.yaw),
            MountainCave.z - dx * Math.sin(MountainCave.yaw) + dz * Math.cos(MountainCave.yaw),
          ];
          spawnCeilingDrip(
            mainG,
            dx,
            localCeilY,
            localFloorY + 0.02,
            dz,
            worldX,
            worldZ,
            cave.dripRate ?? 0.6,
            idx * 1.45
          );
        });
      }
      // Upside-down Hanging Bats high up on Shadowrock Cavern vaulted ceilings
      if (cave.hasHangingBats !== false && (cave.batCount ?? 6) > 0) {
        const batTotal = Math.max(6, cave.batCount ?? 8);
        for (let bi = 0; bi < batTotal; bi++) {
          const bx = (((bi * 37) % 15) - 7) * 1.1;
          const bz = -7.0 - (bi / batTotal) * 74.0;
          const surf = sampleMountainCaveLocalSurface(bx, bz);
          const by = (surf.inside ? surf.ceilingY : 4.2) - MountainCave.floorY - 0.4;
          spawnHangingBat(
            mainG,
            cave.id,
            bx,
            by,
            bz,
            MountainCave.x + bx * Math.cos(MountainCave.yaw) + bz * Math.sin(MountainCave.yaw),
            MountainCave.floorY + by,
            MountainCave.z - bx * Math.sin(MountainCave.yaw) + bz * Math.cos(MountainCave.yaw),
            cave.batScareRadius ?? 7.5,
            bi * 1.3
          );
        }
      }
      if (cave.tunnelNodes && cave.tunnelNodes.length > 0) {
        renderCarvedTunnelNodes(cave, mats, crystalMat);
      }
      tagCaveId(mainG, cave.id);
      group.add(mainG);
      continue;
    }

    const mats = resolveCaveMaterialPair(cave.x, cave.z);
    const y = cave.floorElevation ?? sampleLevelHeight(level, cave.x, cave.z);
    const g = new THREE.Group();
    g.position.set(cave.x, y, cave.z);
    g.rotation.y = cave.rotation;
    g.scale.setScalar(cave.scale);

    const ew = cave.entranceWidth ?? 1.0;
    const eh = cave.entranceHeight ?? 1.0;
    const cw = cave.cavityWidth ?? 1.0;
    const cd = cave.cavityDepth ?? 1.0;
    const archSharp = cave.archSharpness ?? 0.45;
    const hasCarvedTunnel = Boolean(cave.tunnelNodes && cave.tunnelNodes.length > 0);

    // X-Ray see-through interior overlay for standard non-tunnel grotto (carved tunnels draw their own unified continuous X-ray vault!)
    if (!hasCarvedTunnel) {
      const grottoXRayG = new THREE.Group();
      const grottoDomeGeo = new THREE.SphereGeometry(1.65 * Math.max(cw, cd), 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.52);
      const grottoXDome = new THREE.Mesh(grottoDomeGeo, xRaySafeDomeMat);
      grottoXDome.position.set(0, 0.1, -0.95 * cd);
      grottoXDome.scale.set(cw / Math.max(cw, cd), (1.8 * eh) / Math.max(1, 1.65 * Math.max(cw, cd)), cd / Math.max(cw, cd));
      const grottoXWire = new THREE.Mesh(grottoDomeGeo, xRaySafeWireMat);
      grottoXWire.position.copy(grottoXDome.position);
      grottoXWire.scale.copy(grottoXDome.scale);
      const grottoXFloor = new THREE.Mesh(new THREE.CircleGeometry(1.45 * Math.min(cw, cd), 20), xRayFloorDiscMat);
      grottoXFloor.rotation.x = -Math.PI / 2;
      grottoXFloor.position.set(0, 0.09, -0.9 * cd);
      grottoXRayG.add(grottoXDome, grottoXWire, grottoXFloor);
      registerXRayOverlay(grottoXRayG);
      g.add(grottoXRayG);
    }

    const pillarGeo = createFacetedRockGeometry(1.45, 1.0, 1.0, 1.0, 31);
    const leftP = new THREE.Mesh(pillarGeo, mats.stone);
    leftP.scale.set(0.95 + archSharp * 0.2, 1.8 * eh, 1.45 * cd);
    leftP.position.set(-1.65 * ew, 1.1 * eh, 0);
    leftP.castShadow = true;
    leftP.receiveShadow = true;

    const rightP = new THREE.Mesh(pillarGeo, mats.stone);
    rightP.scale.set(0.95 + archSharp * 0.2, 1.8 * eh, 1.45 * cd);
    rightP.position.set(1.65 * ew, 1.1 * eh, 0);
    rightP.castShadow = true;
    rightP.receiveShadow = true;

    const arch = new THREE.Mesh(createFacetedRockGeometry(1.85, 1.0, 1.0, 1.0, 41), mats.stone);
    arch.scale.set(1.65 * ew, (0.62 + archSharp * 0.35) * eh, 1.55 * cd);
    arch.position.set(0, 2.75 * eh, -0.2 * cd);
    arch.castShadow = true;

    const sideWallL = new THREE.Mesh(pillarGeo, mats.dark);
    sideWallL.scale.set(0.75, 1.45 * eh, 1.75 * cd);
    sideWallL.position.set(-1.75 * cw, 1.2 * eh, -1.2 * cd);
    const sideWallR = sideWallL.clone();
    sideWallR.position.x = 1.75 * cw;

    const mossCap = new THREE.Mesh(createFacetedRockGeometry(1.5, 1.0, 1.0, 1.0, 67), mossMat);
    mossCap.scale.set(1.4 * ew, 0.35, 1.25 * cd);
    mossCap.position.set(0, 3.25 * eh, -0.15 * cd);

    g.add(leftP, rightP, arch, sideWallL, sideWallR, mossCap);
    if (!hasCarvedTunnel) {
      const backWall = new THREE.Mesh(createFacetedRockGeometry(1.75, 1.0, 1.0, 1.0, 53), mats.dark);
      backWall.scale.set(1.45 * cw, 1.55 * eh, 0.9 * cd);
      backWall.position.set(0, 1.35 * eh, -1.9 * cd);
      backWall.castShadow = true;
      g.add(backWall);
    }

    // Multi-Surface Floor Moss Patches
    const mossDensity = cave.mossDensity ?? 0.65;
    if (mossDensity > 0.08) {
      const mossPadCount = Math.max(1, Math.round(mossDensity * 4));
      for (let mi = 0; mi < mossPadCount; mi++) {
        const mPad = new THREE.Mesh(pillarGeo, mi % 2 === 0 ? mossMat : mossBrightMat);
        mPad.position.set(
          ((mi % 2 === 0 ? -1 : 1) * 0.65 + (mi - 1.5) * 0.25) * cw,
          0.08 + mi * 0.004,
          -0.35 - mi * 0.38 * cd
        );
        mPad.scale.set(0.55 * cw, 0.08, 0.45 * cd);
        g.add(mPad);
      }
    }

    // Multi-Surface Reflective Puddles
    const puddleDensity = cave.puddleDensity ?? 0.45;
    if (puddleDensity > 0.08) {
      const puddle = new THREE.Mesh(
        new THREE.CircleGeometry((0.65 + puddleDensity * 0.75) * Math.min(cw, cd), 18),
        puddleWaterMat
      );
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(0, 0.065, -0.82 * cd);
      g.add(puddle);
    }

    // Multi-Surface Subterranean Grass Tufts
    const grassDensity = cave.grassDensity ?? 0.25;
    if (grassDensity > 0.08) {
      const gCount = Math.max(2, Math.round(grassDensity * 6));
      for (let gi = 0; gi < gCount; gi++) {
        const gx = (((gi * 31) % 10) / 10 - 0.5) * 1.8 * cw;
        const gz = -0.25 - (gi / gCount) * 1.35 * cd;
        spawnCaveGrassTuft(g, gx, 0.03, gz, 0.85, gi);
      }
    }

    // Stalactites
    const stalCount = Math.round((cave.stalactiteDensity ?? 0.65) * 6);
    if (stalCount > 0) {
      const stGeo = new THREE.ConeGeometry(0.16, 0.78, 7);
      for (let i = 0; i < stalCount; i++) {
        const st = new THREE.Mesh(stGeo, mats.dark);
        const rx = (((i * 37) % 10) / 10 - 0.5) * 1.9 * cw;
        const rz = -0.35 - ((i + 1) / (stalCount + 1)) * 1.45 * cd;
        st.position.set(rx, 2.25 * eh, rz);
        st.rotation.x = Math.PI;
        st.scale.setScalar(0.75 + (i % 3) * 0.25);
        g.add(st);
      }
    }

    // Stalagmites
    const stagCount = Math.round((cave.stalagmiteDensity ?? 0.5) * 5);
    if (stagCount > 0) {
      const smGeo = new THREE.ConeGeometry(0.2, 0.9, 7);
      for (let i = 0; i < stagCount; i++) {
        const sm = new THREE.Mesh(smGeo, mats.dark);
        const side = i % 2 === 0 ? -1 : 1;
        sm.position.set(side * (0.9 + (i % 2) * 0.4) * cw, 0.42, -0.4 - i * 0.28 * cd);
        sm.scale.setScalar(0.75 + (i % 3) * 0.22);
        g.add(sm);
      }
    }

    // Glowing Crystals
    const cryCount = Math.max(0, Math.round((cave.crystalDensity ?? 0.5) * 5));
    for (let i = 0; i < cryCount; i++) {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), crystalMat);
      crystal.position.set(
        (((i * 29) % 10) / 10 - 0.5) * 1.4 * cw,
        0.55 + (i % 2) * 0.2,
        -0.55 - (i / Math.max(1, cryCount)) * 1.15 * cd
      );
      crystal.scale.set(0.75, 1.45, 0.75);
      crystal.rotation.set((i % 3) * 0.2, i * 0.8, 0.15);
      g.add(crystal);
    }

    // Ceiling Drips -> Puddle below
    if (cave.hasCeilingDrips !== false && (cave.dripRate ?? 0.6) > 0.05) {
      const dripCount = Math.max(1, Math.round((cave.dripRate ?? 0.6) * 3));
      for (let di = 0; di < dripCount; di++) {
        const lx = ((di - (dripCount - 1) * 0.5) * 0.55) * cw;
        const lz = (-0.55 - di * 0.35) * cd;
        spawnCeilingDrip(
          g,
          lx,
          2.2 * eh,
          0.03,
          lz,
          cave.x + lx,
          cave.z + lz,
          cave.dripRate ?? 0.6,
          di * 1.9
        );
      }
    }

    // Upside-Down Hanging Bats with Scare & Fly-Away Rule
    if (cave.hasHangingBats !== false && (cave.batCount ?? 5) > 0) {
      const batCount = Math.min(8, Math.max(1, cave.batCount ?? 5));
      for (let bi = 0; bi < batCount; bi++) {
        const lx = (((bi * 41) % 9) / 9 - 0.5) * 1.5 * cw;
        const lz = (-0.45 - (bi / batCount) * 1.1) * cd;
        const hangY = 2.22 * eh;
        spawnHangingBat(
          g,
          cave.id,
          lx,
          hangY,
          lz,
          cave.x + lx * cave.scale,
          y + hangY * cave.scale,
          cave.z + lz * cave.scale,
          cave.batScareRadius ?? 6.5,
          bi * 1.55
        );
      }
    }

    // Wall Torches inside Grotto
    const torchCount = Math.max(0, cave.torchCount ?? 2);
    for (let ti = 0; ti < Math.min(4, torchCount); ti++) {
      const side = ti % 2 === 0 ? -1 : 1;
      const tz = -0.35 - Math.floor(ti / 2) * 0.85 * cd;
      addWallTorch(
        g,
        side * 1.28 * ew,
        1.45 * eh,
        tz,
        -side,
        0,
        flameMeshes,
        torchLights,
        ti < 2,
        ti * 2.1
      );
    }

    // Optional Interior Spring / Creek
    if (cave.hasSpring) {
      attachInteriorSpring(g, 0, -0.75 * cd, 1.8 * cw, 2.2 * cd, cave.springFlow ?? 0.75);
    }

    if (hasCarvedTunnel) {
      renderCarvedTunnelNodes(cave, mats, crystalMat);
    }

    tagCaveId(g, cave.id);
    group.add(g);
  }

  return group;
}

export function updateCaveInteractiveAnimations(
  handles: CaveInteractiveHandles | undefined,
  elapsedTime: number,
  playerWorldPos?: [number, number, number] | null,
  forceScareCaveId?: string | null
): void {
  if (!handles) return;

  // 1. Animate falling ceiling water drips & expanding puddle splash rings
  for (let i = 0; i < handles.drips.length; i++) {
    const d = handles.drips[i];
    const cycle = (elapsedTime * d.speed + d.phase) % 1;
    if (cycle < 0.72) {
      // Falling droplet accelerating under gravity
      const t = cycle / 0.72;
      const gravT = t * t;
      d.dropMesh.visible = true;
      d.dropMesh.position.y = THREE.MathUtils.lerp(d.startY, d.endY, gravT);
      d.rippleMesh.visible = false;
    } else {
      // Puddle impact -> expanding concentric ripple ring
      const rt = (cycle - 0.72) / 0.28;
      d.dropMesh.visible = false;
      d.rippleMesh.visible = true;
      const rippleScale = 0.35 + rt * 2.35;
      d.rippleMesh.scale.set(rippleScale, rippleScale, 1);
      const rMat = d.rippleMesh.material as THREE.MeshBasicMaterial;
      if (rMat) {
        rMat.opacity = Math.max(0, (1 - rt) * 0.82);
      }
    }
  }

  // 2. Animate upside-down hanging bats & proximity scare-and-fly-away rule
  for (let i = 0; i < handles.bats.length; i++) {
    const b = handles.bats[i];
    let shouldScare = Boolean(forceScareCaveId && (forceScareCaveId === 'all' || forceScareCaveId === b.caveId));
    if (!shouldScare && playerWorldPos) {
      const dx = playerWorldPos[0] - b.roostWorldPos[0];
      const dy = playerWorldPos[1] - b.roostWorldPos[1];
      const dz = playerWorldPos[2] - b.roostWorldPos[2];
      const dist = Math.hypot(dx, dy * 0.55, dz);
      if (dist <= b.scareRadius) {
        shouldScare = true;
      }
    }

    if (b.state === 'hanging') {
      if (shouldScare) {
        b.state = 'flying';
        b.scareTime = elapsedTime;
      } else {
        // Hanging upside down with folded wings & subtle breathing sway
        b.group.position.set(b.roostPos[0], b.roostPos[1], b.roostPos[2]);
        b.group.rotation.set(
          Math.sin(elapsedTime * 1.9 + b.phase) * 0.08,
          b.phase,
          Math.PI + Math.cos(elapsedTime * 1.6 + b.phase) * 0.06
        );
        b.leftWing.rotation.set(0, 0.85, 0);
        b.rightWing.rotation.set(0, -0.85, 0);
      }
    } else {
      const flightElapsed = elapsedTime - b.scareTime;
      const flightDuration = 4.8;
      if (flightElapsed >= flightDuration && !shouldScare) {
        b.state = 'hanging';
      } else {
        // Flip right-side up, drop from ceiling, and swoop through the cavern flapping wings
        const flap = Math.sin(elapsedTime * 22.0 + b.phase) * 0.82;
        b.leftWing.rotation.set(0, 0.05, flap);
        b.rightWing.rotation.set(0, -0.05, -flap);

        const loopT = Math.min(1, flightElapsed / flightDuration);
        const returnBlend = loopT > 0.75 && !shouldScare ? (loopT - 0.75) / 0.25 : 0;
        const orbitAngle = elapsedTime * 2.8 + b.phase;
        const swoopRadius = 1.65 + (i % 3) * 0.45;
        const flyX = b.roostPos[0] + Math.cos(orbitAngle) * swoopRadius * (1 - returnBlend);
        const flyZ = b.roostPos[2] + Math.sin(orbitAngle) * swoopRadius * (1 - returnBlend);
        const dropDip = Math.sin(Math.min(1, flightElapsed * 1.4) * Math.PI) * 1.35 * (1 - returnBlend);
        const flyY = b.roostPos[1] - dropDip + Math.sin(elapsedTime * 5.5 + b.phase) * 0.18 * (1 - returnBlend);

        b.group.position.set(flyX, flyY, flyZ);
        b.group.rotation.set(
          0.25 * (1 - returnBlend),
          -orbitAngle + Math.PI * 0.5,
          THREE.MathUtils.lerp(0, Math.PI, returnBlend)
        );
      }
    }
  }
}

