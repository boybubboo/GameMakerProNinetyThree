import * as THREE from 'three';
import type {
  BaddieAIConfig,
  BehaviorCard,
  BuildingBlockConfig,
  ChatBubbleStyle,
  CritterAttitude,
  CritterWarmTrigger,
  DialogueOutputMode,
  DialogueVoiceConfig,
  DoorConfig,
  EntityKind,
  LevelEntity,
  MisfitAbilityId,
  MonsterAbilityId,
  MonsterAttackType,
  MonsterBlueprint,
  MotionSequencePreset,
  ObjectInteractionAttributeId,
  ObjectInteractionCalibration,
  ObjectMechanism,
  PropPresetId,
  SkitBeatEmote,
} from '../../types/maker';
import type { CustomModelInstance } from '../../three/gltfAssetManager';
import type { StrollRuntimeState } from '../../three/strollSkillEngine';
import type { BaddieRig, CreatureAnimRefs, HeroRig } from '../../three/proceduralModels';
import type { QuadrupedMonsterRig } from '../../three/quadrupedMonsterBuilder';
import type { MechanismRuntimeController, TreasureChestAnimRig } from '../../three/mechanismController';
import type { FxEmitterRuntime } from '../../three/fxEmitterRuntime';
import type { EnemyHealthBar } from '../../features/play/systems/enemyHealthBar';
import type { ChestLootEntry } from './ChestLootModal';

export type BaddieAIState =
  | 'patrol'
  | 'chase'
  | 'landing'
  | 'windup'
  | 'strike'
  | 'recover'
  | 'stagger'
  | 'dying';

export interface ActiveCharacterSpeech {
  key: string;
  entityId: string | 'hero';
  speaker: string;
  roleLabel: string;
  kind: EntityKind | 'hero';
  lines: string[];
  lineIndex: number;
  style: ChatBubbleStyle;
  voiceConfig?: DialogueVoiceConfig;
  outputMode: DialogueOutputMode;
  isProximity: boolean;
  expiresAt: number | null;
  nonce: number;
}

export function splitDialogueLines(
  raw: string,
  conversationWords?: string[],
  voiceConfig?: DialogueVoiceConfig
): string[] {
  const fromRaw = raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const fromConv = (conversationWords ?? []).map((s) => s.trim()).filter(Boolean);
  const merged = [...fromRaw];
  for (const line of fromConv) {
    if (!merged.includes(line)) merged.push(line);
  }
  let maxVoiceIdx = -1;
  if (voiceConfig?.clipId) maxVoiceIdx = 0;
  if (voiceConfig?.lineClipIds) {
    for (const [k, v] of Object.entries(voiceConfig.lineClipIds)) {
      if (v) maxVoiceIdx = Math.max(maxVoiceIdx, Number(k));
    }
  }
  if (merged.length === 0 && maxVoiceIdx < 0) return ['Hello, traveller!'];
  while (merged.length <= maxVoiceIdx) merged.push('');
  return merged;
}

export function animateCreatureRig(
  refs: CreatureAnimRefs | null | undefined,
  time: number,
  moving: boolean,
  speedMult = 1,
  celebrating = false
) {
  if (!refs) return;
  const wagFreq = celebrating ? 13 : moving ? 8.5 * speedMult : 2.6;
  const wagAmp = celebrating ? 0.42 : moving ? 0.28 : 0.1;
  if (refs.tail) {
    refs.tail.rotation.y = Math.sin(time * wagFreq) * wagAmp;
    refs.tail.rotation.x = celebrating
      ? 0.16 + Math.abs(Math.sin(time * 9)) * 0.14
      : moving
      ? 0.08
      : Math.sin(time * 1.9) * 0.05;
  }
  if (refs.wingL && refs.wingR) {
    const flap = celebrating
      ? Math.sin(time * 12) * 0.65
      : moving
      ? Math.sin(time * 8.5) * 0.48
      : Math.sin(time * 2.2) * 0.08;
    refs.wingL.rotation.z = (moving || celebrating ? 0.35 : 0.12) + flap;
    refs.wingR.rotation.z = -(moving || celebrating ? 0.35 : 0.12) - flap;
  }
  if (refs.head && celebrating) {
    refs.head.rotation.z = Math.sin(time * 7) * 0.12;
  }
}

export interface RuntimeEntity {
  id: string;
  kind: string;
  name: string;
  mesh: THREE.Group;
  customInst: CustomModelInstance | null;
  baddieRig: BaddieRig | null;
  quadrupedRig: QuadrupedMonsterRig | null;
  npcRig: HeroRig | null;
  npcBaseBodyY: number;
  creatureHeroRig: HeroRig | null;
  creatureBaseBodyY: number;
  sourceEntity?: LevelEntity;
  resolvedMonster?: MonsterBlueprint | null;
  customFlashMats: Array<{ emissive: THREE.Color; emissiveIntensity: number }>;
  hpBar: EnemyHealthBar | null;
  x: number;
  z: number;
  startX: number;
  startZ: number;
  vx: number;
  vz: number;
  vy: number;
  yOffset: number;
  health: number;
  maxHealth: number;
  speed: number;
  isBoss: boolean;
  brain: string;
  alive: boolean;
  opened: boolean;
  dialogue: string;
  dialogueLines: string[];
  chatStyle: ChatBubbleStyle;
  voiceConfig?: DialogueVoiceConfig;
  lastProximityVoiceAt: number;
  headHeight: number;
  aggroShouted: boolean;
  lowHpShouted: boolean;
  patrolDir: number;
  attackCooldown: number;
  aiState: BaddieAIState;
  stateTimer: number;
  attackDirX: number;
  attackDirZ: number;
  strikeDidHit: boolean;
  hitFlashTimer: number;
  recoilPitch: number;
  recoilRoll: number;
  walkPhase: number;
  defeatSpin: number;
  monsterPrimaryAttack?: MonsterAttackType;
  monsterSecondaryAttack?: MonsterAttackType;
  monsterAbility?: MonsterAbilityId;
  monsterAttackPower?: number;
  monsterAttackRange?: number;
  monsterAttackCooldown?: number;
  activeAttack: MonsterAttackType;
  attackCycleCount: number;
  regenTimer: number;
  pickupable: boolean;
  pickupItemId?: string;
  pickupQty: number;
  giftGiven: boolean;
  treeHp?: number;
  mechanisms: ObjectMechanism[];
  mechController: MechanismRuntimeController | null;
  mechNearState: Record<string, boolean>;
  mechFlagFired: Record<string, boolean>;
  chestAnim: TreasureChestAnimRig | null;
  chestLootEntries: ChestLootEntry[];
  chestOpening: boolean;
  chestOpenTimer: number;
  fxRuntime: FxEmitterRuntime | null;
  isBuddy: boolean;
  buddyAreaLabel?: string;
  misfitAbility?: MisfitAbilityId;
  critterAttitude?: CritterAttitude;
  critterWarmOn?: CritterWarmTrigger;
  critterWarmFlag?: string;
  critterWarmLines?: string[];
  warmedUp: boolean;
  critterCelebrateTimer: number;
  lastCritterReactAt: number;
  puzzleRequires?: MisfitAbilityId;
  puzzleRewardText?: string;
  puzzleFlag?: string;
  propPreset?: PropPresetId;
  checkpointOrder?: number;
  recruited: boolean;
  creatureRefs: CreatureAnimRefs | null;
  floatSpinMeshes: THREE.Object3D[];
  cards: BehaviorCard[];
  elevationY?: number;
  buildingBlock?: BuildingBlockConfig;
  doorConfig?: DoorConfig;
  requiresKey?: boolean;
  wallTorchLight?: THREE.PointLight;
  torchFlames?: Array<{ mesh: THREE.Object3D; baseY: number; phase: number }>;
  skitEmote?: SkitBeatEmote | null;
  skitMoving?: boolean;
  interactionAttributes?: ObjectInteractionAttributeId[];
  interactionCalibrations?: Partial<
    Record<ObjectInteractionAttributeId, ObjectInteractionCalibration>
  >;
  entityYaw?: number;
  entityScale?: number;
  npcWanderAngle?: number;
  npcWanderTimer?: number;
  npcPauseTimer?: number;
  strollSkillEnabled?: boolean;
  autoHeadFocus?: boolean;
  strollState?: StrollRuntimeState;
  homeArchetype?: 'auto' | 'cave' | 'hollow' | 'nest' | 'cabin' | 'rock';
  villagerPropGroup?: THREE.Group | null;
  villagerPropLastSlot?: string;
  chickenMode?: 'walk' | 'peck' | 'idle';
  chickenTimer?: number;
  chickenYaw?: number;
  chickenSpeedVal?: number;
  propHp?: number;
  propMaxHp?: number;
  propShakeTimer?: number;
  propShakeDirX?: number;
  propShakeDirZ?: number;
  baddieAI?: BaddieAIConfig;
  flightY: number;
  targetFlightY: number;
  patrolAngle: number;
  lockedTargetX: number;
  lockedTargetZ: number;
  varietyCooldownMult: number;
  behaviorChaseOrdered: boolean;
  behaviorFleeOrdered: boolean;
  behaviorAttackQueue: MonsterAttackType | null;
  enraged: boolean;
  dyingDuration: number;
  deathFinalized: boolean;
  keyFillColor: string;
  keyBorderColor: string;
  airAttacksSinceLand: number;
  postAirHoverTimer: number;
  groundedHoldTimer: number;
  mustLandBeforeAttack: boolean;
  logicAnimName: string | null;
  logicAnimTimer: number;
  logicAnimDuration: number;
  logicSequence?: MotionSequencePreset | null;
  logicSequenceStepIdx?: number;
  motionBlend: number;
  motionElapsed: number;
  motionKey: string;
  cachedFallbackSeatH?: number;
  cachedFallbackSeatFwd?: number;
  farAnimAccumDt?: number;
  farAnimSkip?: boolean;
}

const VILLAGER_PROP_SLOTS = new Set<string>([
  'sweep',
  'rake',
  'hoe',
  'waterGarden',
  'chopWood',
  'gatherWood',
  'drink',
  'eat',
  'pickFruit',
  'throwSnowball',
]);

import { createWarmDrinkCupMesh } from '../../three/procedural/warmDrinkCup';

function createVillagerPropBundle(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'VillagerHandPropRoot';

  const woodMat = new THREE.MeshStandardMaterial({ color: '#8B5A2B', roughness: 0.78 });
  const strawMat = new THREE.MeshStandardMaterial({ color: '#E3B963', roughness: 0.85 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#7D8794', roughness: 0.42, metalness: 0.45 });
  const tinMat = new THREE.MeshStandardMaterial({ color: '#4E9A74', roughness: 0.45, metalness: 0.25 });
  const appleMat = new THREE.MeshStandardMaterial({ color: '#E13D3D', roughness: 0.38 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#F3F8FF', roughness: 0.65 });

  // 1. Broom (sweep)
  const broom = new THREE.Group();
  broom.name = 'prop_sweep';
  const bHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.05, 8), woodMat);
  bHandle.position.set(0, -0.18, 0);
  const bHead = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 10), strawMat);
  bHead.position.set(0, -0.74, 0);
  broom.add(bHandle, bHead);
  broom.rotation.x = 0.55;
  root.add(broom);

  // 2. Rake (rake)
  const rake = new THREE.Group();
  rake.name = 'prop_rake';
  const rHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.05, 8), woodMat);
  rHandle.position.set(0, -0.18, 0);
  const rBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.04), ironMat);
  rBar.position.set(0, -0.7, 0);
  rake.add(rHandle, rBar);
  rake.rotation.x = 0.58;
  root.add(rake);

  // 3. Hoe (hoe)
  const hoe = new THREE.Group();
  hoe.name = 'prop_hoe';
  const hHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.95, 8), woodMat);
  hHandle.position.set(0, -0.12, 0);
  const hBlade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.16), ironMat);
  hBlade.position.set(0, -0.58, 0.08);
  hoe.add(hHandle, hBlade);
  hoe.rotation.x = 0.52;
  root.add(hoe);

  // 4. Watering can (waterGarden)
  const can = new THREE.Group();
  can.name = 'prop_waterGarden';
  const cBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.22, 12), tinMat);
  const cSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.22, 8), tinMat);
  cSpout.position.set(0, 0.03, 0.14);
  cSpout.rotation.x = 0.72;
  can.add(cBody, cSpout);
  can.position.set(0, -0.08, 0.06);
  root.add(can);

  // 5. Woodcutter axe (chopWood)
  const axe = new THREE.Group();
  axe.name = 'prop_chopWood';
  const aHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.78, 8), woodMat);
  aHandle.position.set(0, 0.12, 0);
  const aBlade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.17, 0.22), ironMat);
  aBlade.position.set(0, 0.42, 0.07);
  axe.add(aHandle, aBlade);
  axe.rotation.x = 0.45;
  root.add(axe);

  // 6. Firewood bundle (gatherWood)
  const logs = new THREE.Group();
  logs.name = 'prop_gatherWood';
  for (let i = -1; i <= 1; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.42, 8), woodMat);
    log.rotation.z = Math.PI * 0.5;
    log.position.set(0, -0.04 + Math.abs(i) * 0.04, i * 0.075);
    logs.add(log);
  }
  root.add(logs);

  // 7. Cozy kraft-paper coffee cup with black traveler lid (drink)
  const coffeeCup = createWarmDrinkCupMesh({ mountMode: 'handGrip', scale: 1.0 });
  root.add(coffeeCup);

  // 8. Ripe apple / fruit (eat, pickFruit)
  const apple = new THREE.Group();
  apple.name = 'prop_eat';
  const aSphere = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), appleMat);
  apple.add(aSphere);
  apple.position.set(0, -0.04, 0.04);
  root.add(apple);

  // 9. Snowball (throwSnowball)
  const snowball = new THREE.Group();
  snowball.name = 'prop_throwSnowball';
  const sSphere = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 10), snowMat);
  snowball.add(sSphere);
  snowball.position.set(0, -0.04, 0.05);
  root.add(snowball);

  return root;
}

export function syncVillagerHandPropForSlot(
  rt: RuntimeEntity,
  slot: string,
  drinkPropVisibleOverride?: boolean
): void {
  const needsProp = VILLAGER_PROP_SLOTS.has(slot);
  if (!needsProp && !rt.villagerPropGroup) return;

  if (rt.villagerPropLastSlot === slot) {
    if (needsProp && rt.villagerPropGroup) {
      rt.villagerPropGroup.visible =
        slot === 'drink' && drinkPropVisibleOverride !== undefined
          ? drinkPropVisibleOverride
          : true;
    }
    return;
  }
  rt.villagerPropLastSlot = slot;

  if (!needsProp) {
    if (rt.villagerPropGroup) rt.villagerPropGroup.visible = false;
    return;
  }

  if (!rt.villagerPropGroup) {
    const bundle = createVillagerPropBundle();
    let mountNode: THREE.Object3D | null = null;
    if (rt.customInst?.proceduralRig) {
      mountNode =
        rt.customInst.proceduralRig.getRoleBoneNode('rightHand') ??
        rt.customInst.proceduralRig.getRoleBoneNode('rightLowerArm');
    } else if (rt.npcRig) {
      mountNode = rt.npcRig.forearmR ?? rt.npcRig.armR;
    } else if (rt.creatureHeroRig) {
      mountNode = rt.creatureHeroRig.forearmR ?? rt.creatureHeroRig.armR;
    }
    if (!mountNode) {
      mountNode = rt.mesh;
      bundle.position.set(0.28, 0.88, 0.34);
    }
    mountNode.add(bundle);
    rt.villagerPropGroup = bundle;
  }

  rt.villagerPropGroup.visible =
    slot === 'drink' && drinkPropVisibleOverride !== undefined
      ? drinkPropVisibleOverride
      : true;
  const targetPropName =
    slot === 'pickFruit' ? 'prop_eat' : `prop_${slot}`;
  for (const child of rt.villagerPropGroup.children) {
    child.visible = child.name === targetPropName;
  }
}


