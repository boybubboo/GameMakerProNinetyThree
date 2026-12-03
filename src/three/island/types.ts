import * as THREE from 'three';
import {
  type BatchEntryRef,
} from '../batchedScatterBuilder';
import type {
  CustomAssetMeta,
  DirtAndRoadConfig,
  GameLevel,
  MountainProfileConfig,
  ProceduralTerrainConfig,
  RockSizeClass,
  TerrainQualityTier,
  WaterBodyConfig,
  WorldMapData,
} from '../../types/maker';
import {
  ChunkedTerrainSystem,
} from '../chunkedTerrainSystem';
import {
  StylizedGrassSystem,
} from '../stylizedGrassSystem';
import {
  VolumetricAtmosphereSystem,
} from '../volumetricAtmosphereSystem';

export interface TorchLightHandle {
  light: THREE.PointLight;
  baseIntensity: number;
  phase: number;
}

export interface ChoppableTreeHandle {
  id: string;
  kind: 'pine' | 'oak' | 'birch';
  x: number;
  y: number;
  z: number;
  size: number;
  rotation: number;
  colorHex: string;
  instanceIndex: number;
  meshes: THREE.InstancedMesh[];
  batchedEntries?: BatchEntryRef[];
  baseScale?: number;
  treeGroup?: THREE.Group;
  canopyPuffMeshes?: THREE.InstancedMesh[];
  canopyPuffIndices?: number[];
  canopyPuffLocalMatrices?: THREE.Matrix4[];
  hp: number;
  maxHp: number;
  chopped: boolean;
  shakeTimer: number;
  shakeDirX: number;
  shakeDirZ: number;
  hasFruit?: boolean;
  fruitCount?: number;
  fruitLabel?: string;
  fruitMeshes?: THREE.InstancedMesh[];
  fruitStemMesh?: THREE.InstancedMesh | null;
  fruitHolder?: THREE.Group;
  fruitTotalInstances?: number;
  fruitPickedCount?: number;
  /** World-space Y offset from tree base (tr.y) to the bottom/top of its raised canopy. */
  canopyBottomOffsetY?: number;
  canopyTopOffsetY?: number;
}

export interface HarvestableScatterHandle {
  id: string;
  scatterKind: 'mushroom' | 'berryBush' | 'bush' | 'fern' | 'broadleaf' | 'flower' | 'rock';
  rockClass?: RockSizeClass;
  x: number;
  y: number;
  z: number;
  size: number;
  collected: boolean;
  hp?: number;
  maxHp?: number;
  batchedEntries: BatchEntryRef[];
  group?: THREE.Object3D;
}

export interface WorldMapRenderContext {
  worldMap?: WorldMapData;
  mode: 'worldMap' | 'land';
  activeRegionCode?: number;
  activeRegionOrigin?: [number, number];
}

export interface RiverFishHandle {
  group: THREE.Group;
  tailGroup: THREE.Group;
  riverPoints: [number, number][];
  baseProgress: number;
  speed: number;
  lateralOffset: number;
  depthY: number;
  phase: number;
}

export interface CaveDripRuntimeHandle {
  dropMesh: THREE.Mesh;
  rippleMesh: THREE.Mesh;
  startY: number;
  endY: number;
  x: number;
  z: number;
  speed: number;
  phase: number;
}

export interface CaveBatRuntimeHandle {
  caveId: string;
  group: THREE.Group;
  leftWing: THREE.Object3D;
  rightWing: THREE.Object3D;
  roostPos: [number, number, number];
  roostWorldPos: [number, number, number];
  scareRadius: number;
  phase: number;
  state: 'hanging' | 'flying';
  scareTime: number;
  flightDir: [number, number, number];
}

export interface CaveInteractiveHandles {
  drips: CaveDripRuntimeHandle[];
  bats: CaveBatRuntimeHandle[];
  xRayOverlays?: THREE.Object3D[];
}

export interface IslandSceneHandles {
  group: THREE.Group;
  timeUniform: { value: number };
  windUniform: { value: number };
  customScatterGroups: THREE.Group;
  torchLights: TorchLightHandle[];
  flameMeshes: { mesh: THREE.Object3D; baseY: number; phase: number }[];
  riverFish?: RiverFishHandle[];
  caveInteractiveHandles?: CaveInteractiveHandles;
  choppableTrees: ChoppableTreeHandle[];
  harvestableScatter: HarvestableScatterHandle[];
  terrainMesh?: THREE.Object3D;
  chunkedTerrain?: ChunkedTerrainSystem;
  terrainRenderSize?: number;
  terrainWorldRadius?: number;
  grassSystem?: StylizedGrassSystem;
  waterDepthTex?: THREE.DataTexture;
  waterDepthTexData?: Float32Array;
  waterDepthTexHalfData?: Uint16Array;
  waterDepthTexSize?: number;
  pendingFoliagePromise?: Promise<void>;
  updateMountainUniforms?: (cfg?: MountainProfileConfig) => void;
  updateProceduralUniforms?: (cfg?: ProceduralTerrainConfig) => void;
  updateTerrainQualityUniforms?: (tier: TerrainQualityTier) => void;
  updateDirtUniforms?: (cfg?: DirtAndRoadConfig) => void;
  updateUnderlayerUniforms?: (contrast?: number) => void;
  setCaveXRayMode?: (enabled: boolean) => void;
  updateCavesInPlace?: (level: GameLevel) => void;
  reseatScatterInPlace?: (
    level: GameLevel,
    customAssets: CustomAssetMeta[],
    signal?: AbortSignal
  ) => Promise<void>;
  setSceneryVisible?: (visible: boolean) => void;
  updateWaterBodiesUniforms?: (bodies?: WaterBodyConfig[], selectedWaterBodyId?: string | null) => void;
  updateWorldMapUniforms?: (ctx?: WorldMapRenderContext) => void;
  updateTallGrassColor?: (hex?: string) => void;
  volumetricAtmosphere?: VolumetricAtmosphereSystem;
}

export interface BuildIslandMeshOptions {
  deferFoliage?: boolean;
  deferFoliageSignal?: AbortSignal;
  onDeferredBatchReady?: (obj: THREE.Object3D) => Promise<void> | void;
  worldMapContext?: WorldMapRenderContext;
  terrainQuality?: TerrainQualityTier;
}

export interface ComputedAtmosphere {
  zenithColor: THREE.Color;
  midColor: THREE.Color;
  horizonColor: THREE.Color;
  fogColor: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPos: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  nightFactor: number;
  envIntensity: number;
  warmGlow: number;
}
