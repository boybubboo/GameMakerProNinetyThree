import type { VertexPaintStroke } from './assets';
import type { MonsterSculptData } from './creatureAndHero';

// ============================================================================
// Character Maker (SDF Smooth-Union Clay Sculpt + Hierarchical Skeleton Rig)
// ============================================================================

export type CharacterBodyPartKey =
  | 'head'
  | 'headCrown'
  | 'headJaw'
  | 'neck'
  | 'torso'
  | 'belly'
  | 'hips'
  | 'muzzle'
  | 'upperArm'
  | 'lowerArm'
  | 'upperLeg'
  | 'lowerLeg'
  | 'tail'
  | 'extraArm'
  | 'extraLeg';

export interface CharacterLimbProfile {
  /** Radius at proximal / root end (m) */
  startRadius: number;
  /** Radius at midpoint bulge / pinch (m) */
  midRadius: number;
  /** Radius at distal / tip end (m) */
  endRadius: number;
  /** Curvature transition factor (-1 = sleek concave taper, 0 = smooth S-curve, +1 = plump convex clay) */
  curvature: number;
  /** Segment length in meters */
  length: number;
  /** Optional cross-section ovalness (width vs depth) */
  squashX?: number;
  squashZ?: number;
  /** Region color (smoothly blended across clay joints) */
  color: string;
}

export interface CharacterHeadSegmentProfile extends CharacterLimbProfile {
  /** Vertical offset relative to skull anchor (m) */
  offsetY: number;
  /** Forward/back offset relative to skull anchor (m) */
  offsetZ: number;
  /** Smooth-min clay blend tightness multiplier (0.15..1.0) */
  blendScale: number;
}

export type CharacterMuzzlePresetId =
  | 'none'
  | 'bunnySplit'
  | 'squirrelPuff'
  | 'catWhiskerPad'
  | 'foxTaper'
  | 'dogSnout'
  | 'horseMuzzle'
  | 'bearBroad'
  | 'lizardSnout'
  | 'custom';

export interface CharacterMuzzleSegment {
  /** Half-width (X radius in meters) */
  rx: number;
  /** Half-height (Y radius in meters) */
  ry: number;
}

export interface CharacterMuzzleConfig {
  preset: CharacterMuzzlePresetId;
  length: number;
  yOffset: number;
  tiltDeg: number;
  /** 0 = unified snout, 0.1..1.0 = dual oval sphere whisker pads with center cleft */
  splitCleft: number;
  /** 5 segments from head root -> upper bridge -> mid -> pre-tip -> nose/lip tip */
  segments: [
    CharacterMuzzleSegment,
    CharacterMuzzleSegment,
    CharacterMuzzleSegment,
    CharacterMuzzleSegment,
    CharacterMuzzleSegment
  ];
  color: string;
}

export type CharacterBeakStyle =
  | 'none'
  | 'songbird'
  | 'duck'
  | 'owl'
  | 'eagleHawk'
  | 'storkCrane'
  | 'pelican';

export type CharacterNoseStyle =
  | 'none'
  | 'buttonSphere'
  | 'oval'
  | 'flatButton'
  | 'longHuman'
  | 'bulbous'
  | 'triangleAnimal'
  | 'wideSnoutNose';

export type CharacterNostrilStyle = 'teardrop' | 'round' | 'slit';

export type CharacterTeethStyle =
  | 'none'
  | 'strips'
  | 'canine'
  | 'buck'
  | 'stripsAndCanine';

export type CharacterHandStyle =
  | 'nub'
  | 'birdWing'
  | 'fingers2'
  | 'fingers3'
  | 'fingers4'
  | 'fingers5'
  | 'paw'
  | 'claw'
  | 'hoof';

export type CharacterFootStyle = 'biped' | 'paw' | 'claw' | 'hoof';

export type CharacterEarStyle =
  | 'none'
  | 'human'
  | 'elfPointed'
  | 'rabbitLong'
  | 'rabbitFloppy'
  | 'squirrelRound'
  | 'catFoxTriangle'
  | 'dogFloppy'
  | 'horsePerked'
  | 'animalPerk'
  | 'floppy'
  | 'bat'
  | 'fin'
  | 'antennae';

export type CharacterHornStyle =
  | 'straight'
  | 'curvedBack'
  | 'ramSpiral'
  | 'devilSweep'
  | 'antler';

export type CharacterWingStyle =
  | 'none'
  | 'birdRound'
  | 'birdSoaring'
  | 'birdLong'
  | 'dragon'
  | 'bat'
  | 'feather'
  | 'fairy'
  | 'fairyButterfly'
  | 'angelFeather';

export type CharacterTailStyle =
  | 'none'
  | 'smooth'
  | 'bunnyCotton'
  | 'squirrelPlume'
  | 'horseTail'
  | 'catTail'
  | 'dogTail'
  | 'foxBrush'
  | 'lionTail'
  | 'geckoTail'
  | 'dragonTail'
  | 'fishTail'
  | 'birdTail'
  | 'bulbTip'
  | 'spiky'
  | 'fluffy'
  | 'fin';

export type CharacterHairStyle =
  | 'none'
  // Male / Unisex styles
  | 'shortCrop'
  | 'sidePart'
  | 'pompadour'
  | 'messySpiky'
  | 'undercut'
  | 'buzzFade'
  | 'surferCurtains'
  // Female / Long styles
  | 'longStraight'
  | 'longEndCurls'
  | 'bobCut'
  | 'bobFlip'
  | 'wavyShoulder'
  | 'twinPigtails'
  | 'highBun'
  | 'braidedCrown'
  | 'ponytail'
  | 'curlyAfro'
  // Creature & stylized presets
  | 'spikyTufts'
  | 'mohawk'
  | 'curlSwirl'
  | 'mushroomCap'
  | 'horseMane'
  | 'lionMane'
  | 'featherTuft'
  | 'fluffyBangs';

export type CharacterHairLayoutMode =
  | 'partedSides'
  | 'afroSides'
  | 'spikySides'
  | 'crest'
  | 'mane';

export type CharacterHairDetailStyle =
  | 'none'
  | 'endCurls'
  | 'bobFlip'
  | 'pigtails'
  | 'twinBuns'
  | 'ponytail'
  | 'highBun'
  | 'braidPlait'
  | 'pompCrest';

export interface CharacterHairSideConfig {
  enabled: boolean;
  /** Closeness / outward lift relative to skull (-0.03 = hugs tight .. +0.08 = lifted volume) */
  skinHug: number;
  /** Width & thickness of sculpted locks or puff clusters (0.4 .. 2.0) */
  fullness: number;
  /** Vertical flatten vs tall crown volume (0.35 = sleek/flat .. 1.8 = tall) */
  flatness: number;
  /** Draping length of locks / bangs reach (0.2 .. 2.2) */
  length: number;
  /** Sharpness/taper & spiky splay (0 = smooth rounded locks .. 1 = sharp spikes) */
  spikiness: number;
  /** Individual puff & curl cluster breakup (0 = sleek locks .. 1 = curly puffs) */
  puffiness: number;
  /** Scale of individual puffs/curls (0.4 .. 2.0) */
  puffScale: number;
  /** Side X offset (-0.12 .. +0.12) */
  offsetX: number;
  /** Side Y offset (-0.12 .. +0.12) */
  offsetY: number;
  /** Side Z offset (-0.12 .. +0.12) */
  offsetZ: number;
  /** Side scale multiplier (0.5 .. 1.8) */
  scale: number;
  /** Tip flare (-1 = tucked inward .. +1 = flared outward) */
  flare: number;
  /** Front bangs drop/coverage (0 = swept off forehead .. 1 = full framed bangs) */
  bangsDrop: number;
}

export interface CharacterHairSculptConfig {
  layout: CharacterHairLayoutMode;
  /** Center part gap width (-0.015 = overlapping .. +0.055 = clear scalp part) */
  partGap: number;
  /** Left/Right part line shift (-0.08 .. +0.08) */
  partShift: number;
  /** Mirror left & right side parameters until unlinked */
  mirrorSides: boolean;
  left: CharacterHairSideConfig;
  right: CharacterHairSideConfig;
  detailStyle: CharacterHairDetailStyle;
  detailScale: number;
  detailCurl: number;
  detailOffsetY: number;
}

export type CharacterSurfaceCoatMode =
  | 'none'
  | 'furFine'
  | 'furShort'
  | 'furLong'
  | 'furClumped'
  | 'furThickBear'
  | 'feathersAvian'
  | 'feathersPlush'
  | 'scalesFish'
  | 'scalesDragon'
  | 'scalesHex';

export interface CharacterSurfaceCoatConfig {
  mode: CharacterSurfaceCoatMode;
  /** Bump/texture contrast and 3D tuft relief intensity (0..1) */
  intensity: number;
  /** Coat coverage / tuft or shingle density (0.25..2.0) */
  density: number;
  /** Overall size multiplier for scales or fur tufts (0.4..2.2) */
  scaleSize: number;
  /** Fur clumping / lock grouping factor (0..1) */
  clumpiness: number;
  /** Tip or scale-edge highlight color */
  tipColor: string;
  /** Explicit strand length multiplier (0.35..2.4, default 1.0) */
  furLength?: number;
  /** Explicit strand width / thickness multiplier (0.35..2.4, default 1.0) */
  furThickness?: number;
  /** Base width / taper control (0.10 = thin hair needles .. 1.50 = wide triangular tufts, default 0.52) */
  furBaseWidth?: number;
  /** Strand root spread/scatter across surface (0 = tight locks, 1.5 = wide seamless full coverage, default 0.85) */
  furSpread?: number;
  /** Softness to Firmness flow control (0 = ultra-soft downward contour hug, 1 = firm fluffy outward stand) */
  furSoftness?: number;
  /** Custom root / undercoat color override (when useCustomBaseColor is true) */
  baseColor?: string;
  /** Whether to override the underlying body part color at the fur root */
  useCustomBaseColor?: boolean;
  /** Alias for useCustomBaseColor */
  customBaseColorEnabled?: boolean;
  /** Tip color blend strength from root to tip (0..1, default 0.65) */
  tipBlend?: number;
  /** Undercoat directional micro-strand texture contrast (0..1.5, default 1.0) */
  textureContrast?: number;
  /** Regional length multiplier for Head & Face (0..1.6, default 0.48) */
  faceLengthScale?: number;
  /** Regional thickness multiplier for Head & Face (0.1..1.5, default 0.65) */
  faceThicknessScale?: number;
  /** Regional density multiplier for Head & Face (0.25..3.0, default 1.35) */
  faceDensityScale?: number;
  /** Regional length multiplier for Neck, Chest, Belly & Hips (0.2..2.0, default 1.05) */
  torsoLengthScale?: number;
  /** Regional density multiplier for Neck & Torso (0.2..3.0, default 1.2) */
  torsoDensityScale?: number;
  /** Regional length multiplier for Arms, Hands, Legs & Paws (0.2..2.0, default 0.92) */
  limbLengthScale?: number;
  /** Regional density multiplier for Arms, Hands, Legs & Paws (0.2..3.0, default 1.15) */
  limbDensityScale?: number;
  /** Regional length multiplier for Tail (0.2..2.2, default 1.25) */
  tailLengthScale?: number;
  /** Regional density multiplier for Tail (0.2..3.0, default 1.25) */
  tailDensityScale?: number;
  /** Dedicated Muzzle / Snout fur toggle (default true) */
  muzzleFurEnabled?: boolean;
  /** Dedicated Muzzle fur length multiplier (0.1..1.5, default 0.36) */
  muzzleFurLength?: number;
  /** Dedicated Muzzle fur thickness multiplier (0.2..1.6, default 0.58) */
  muzzleFurThickness?: number;
  /** Dedicated Muzzle fur density multiplier (0.1..3.0, default 1.35) */
  muzzleFurDensity?: number;
  /** Dedicated Muzzle fur tip/highlight color override */
  muzzleFurColor?: string;
  /** Whether to use muzzleFurColor on the muzzle tips instead of global tipColor */
  useMuzzleFurColor?: boolean;
  /** Dedicated Belly pad fur toggle (default true) */
  bellyFurEnabled?: boolean;
  /** Dedicated Belly pad fur length multiplier (0..2.0, default 1.0) */
  bellyFurLength?: number;
  /** Dedicated Belly pad fur density multiplier (0.2..3.0, default 1.2) */
  bellyFurDensity?: number;
  /** Whether to use a separate fur/feather color on the belly patch */
  useBellyFurColor?: boolean;
  /** Separate root/base color for belly patch fur or feathers */
  bellyFurColor?: string;
  /** Separate tip highlight color for belly patch fur or feathers */
  bellyFurTipColor?: string;
  /** Normal outward offset for belly patch fur/feathers in meters (-0.006..0.032, default 0.0065) so belly coat sits proud over surrounding fur */
  bellyFurOffset?: number;
  /** Shorten & part surrounding darker body fur/feathers where their tips would hang over the belly patch (default true) */
  bellyFurTrimOverlap?: boolean;
  /** Dedicated Ear fur length multiplier to keep ears neat (0..1.5, default 0.28) */
  earFurLengthScale?: number;
  /** Dedicated Ear fur thickness multiplier (0.1..1.5, default 0.5) */
  earFurThicknessScale?: number;
  /** Dedicated Ear fur density multiplier (0.2..3.0, default 1.1) */
  earFurDensityScale?: number;
  /** Dedicated Inner ear fur toggle (default false - bare/smooth inner ear) */
  innerEarFurEnabled?: boolean;
  /** Painted 3D rest-space Fur Density Map brush stamps (add/thin coverage locally) */
  furDensityStrokes?: CharacterFurDensityStamp[];
}

export interface CharacterFurDensityStamp {
  id: string;
  /** Rest-space world points along the brush stroke */
  points: [number, number, number][];
  /** Brush radius in meters */
  radius: number;
  /** Signed density delta (+ increases fur & fills gaps, - thins down to bare skin) */
  delta: number;
  /** Mirror stroke across character X=0 centerline (default true) */
  mirrorX?: boolean;
}

export type CharacterSpikesStyle =
  | 'porcupineQuills'
  | 'boneSpikes'
  | 'dorsalFins'
  | 'crystalSpines';

export type CharacterSpikesZone =
  | 'spine'
  | 'headAndBack'
  | 'shouldersAndBack'
  | 'fullBody';

export interface CharacterSpikesConfig {
  enabled: boolean;
  style: CharacterSpikesStyle;
  zone: CharacterSpikesZone;
  /** Density multiplier (0.25..1.6) */
  density: number;
  /** Spike/quill length in meters (0.05..0.38) */
  length: number;
  /** Thickness multiplier (0.5..2.0) */
  thickness: number;
  /** Backward sweep angle in degrees (-15..75) */
  sweepDeg: number;
  color: string;
  tipColor: string;
}

export type CharacterEyewearStyle =
  | 'none'
  | 'roundGlasses'
  | 'goggles'
  | 'cyberVisor'
  | 'monocle';

export type CharacterHeadGearStyle =
  | 'none'
  | 'adventurerCap'
  | 'wizardHat'
  | 'crown'
  | 'halo'
  | 'flowerCrown';

export type CharacterBodyGearStyle =
  | 'none'
  | 'backpack'
  | 'quiver'
  | 'cape'
  | 'scarf'
  | 'pauldrons';

export interface CharacterAddonConfig {
  eyewear: CharacterEyewearStyle;
  eyewearColor: string;
  eyewearLensColor: string;
  eyewearOffsetY: number;
  eyewearOffsetZ: number;
  eyewearScale: number;
  headGear: CharacterHeadGearStyle;
  headGearColor: string;
  headGearAccentColor: string;
  headGearOffsetY: number;
  headGearRotX: number;
  headGearScale: number;
  bodyGear: CharacterBodyGearStyle;
  bodyGearColor: string;
  bodyGearAccentColor: string;
  bodyGearScale: number;
}

export type CharacterEyePupilStyle = 'round' | 'catSlit' | 'oval' | 'starry' | 'glow';

export type CharacterEyebrowExpression = 'neutral' | 'determined' | 'friendly' | 'surprised' | 'sly';

export type CharacterMouthStyle =
  | 'none'
  | 'smile'
  | 'wideLine'
  | 'smirk'
  | 'frown'
  | 'catW'
  | 'fangs'
  | 'openSmile'
  | 'openSurprised'
  | 'openWorried'
  | 'openGrin'
  | 'beak';

export type CharacterMaterialFinish = 'clay' | 'toonSatin' | 'glossySlime' | 'velvetCreature';

export type CharacterPresetId =
  | 'standardHumanoid'
  | 'adventurer'
  | 'forestElf'
  | 'pocketCritter'
  | 'alienExplorer'
  | 'hornedMonster'
  | 'storyHorse'
  | 'storySquirrel'
  | 'storyRabbit'
  | 'storyFox'
  | 'storyGecko'
  | 'storyBear'
  | 'storyOwl'
  | 'storyTweety';

export type CharacterBellyPatchShape = 'oval' | 'chestBib' | 'teardrop' | 'shield' | 'hourglass';

export interface CharacterMakerDoc {
  version: 1;
  presetId?: CharacterPresetId;
  materialFinish: CharacterMaterialFinish;
  sculptData?: MonsterSculptData;
  /** Global smooth minimum blending radius k (0.015..0.18m) */
  blendSmoothness: number;
  /** Body proportions & posture */
  shoulderWidth: number;
  /** Vertical offset for shoulder / arm join height in meters (-0.08..0.18, default 0) */
  shoulderHeightOffset?: number;
  hipWidth: number;
  armSpreadDeg: number; // T-pose / A-pose bind spread angle downward (5..55 deg)
  legStanceWidth: number;
  /** Vertical offset for head / neck height in meters (-0.28..0.16, default 0; negative tucks head into shoulders) */
  headHeightOffset?: number;
  headForwardTilt: number;
  snoutLength: number;
  snoutWidth: number;
  snoutColor: string;
  /** Multi-segment sculpted muzzle (5 segments + optional rabbit/squirrel cheek split) */
  muzzle?: CharacterMuzzleConfig;
  bellyPatchEnabled: boolean;
  /** Silhouette shape of the chest/belly patch */
  bellyPatchShape?: CharacterBellyPatchShape;
  /** Vertical chest height of the main belly patch (-0.35..1.0, higher covers upper chest/collar) */
  bellyPatchTopHeight?: number;
  /** Lower reach of the belly patch toward hips/pelvis (-0.35..0.65, default 0) */
  bellyPatchBottomReach?: number;
  /** How crisp vs softly blended the belly patch border is (0..1, default 0.78) */
  bellyPatchEdgeCrispness?: number;
  /** How high the hourglass belly patch extends up the chest & neck toward the mouth base (0 = chest only, 1 = up neck to mouth base) */
  bellyPatchTopReach?: number;
  /** Horizontal width multiplier for the belly patch (0.45..1.65, default 1.0) */
  bellyPatchWidth?: number;
  bellyColor: string;
  extremityTipColor: string;

  /** Core and limb radial circumference + curvature profiles */
  head: CharacterLimbProfile;
  /** Upper cranium / forehead / brow sculpt segment */
  headCrown?: CharacterHeadSegmentProfile;
  /** Lower jaw / chin / jowl sculpt segment */
  headJaw?: CharacterHeadSegmentProfile;
  /** Paired organic lower-head cheek puffs (0 = unseen, >0 puffs cheeks out) */
  cheekPuff?: number;
  /** Vertical offset for lower-head cheek puffs in meters */
  cheekPosY?: number;
  /** Horizontal inward/outward spread offset for cheek puffs in meters */
  cheekPosX?: number;
  /** Forward/back depth offset for cheek puffs in meters */
  cheekPosZ?: number;
  /** Sculpted fleshy brow ridges arching over the eyes and tapering smoothly into the nose bridge and cheeks */
  browRidgeEnabled?: boolean;
  /** Size / arch scale of the brow ridge (0.5..2.2, default 1.0) */
  browRidgeSize?: number;
  /** Forward protrusion depth over the eye (0.2..2.4, default 1.0) */
  browRidgeDepth?: number;
  /** Vertical position offset in meters (-0.05..0.05m, default 0) */
  browRidgePosY?: number;
  /** Thickness of the brow ridge fleshy roll (0.25..2.2, default 1.0) */
  browRidgeThickness?: number;
  /** Thickness / roundness of the protruding hooded ridge end (0.15..2.4, default 1.0) */
  browRidgeEdgeThickness?: number;
  /** Horizontal widening of the overall brow ridge past the outside edges of the eye (0.6..1.85, default 1.0) */
  browRidgeWidth?: number;
  /** Arc wrap span from nose bridge to cheek (0.4..1.7, default 1.0) */
  browRidgeSpan?: number;
  /** Back-to-head taper sweep (0.3..2.2, default 1.0) */
  browRidgeBackTaper?: number;
  /** Inner/outer corner end feather taper (0.2..1.8, default 1.0) */
  browRidgeTipTaper?: number;
  /** Crest lip definition from soft rounded roll (0) to crisp gecko ridge (1) */
  browRidgeSharpness?: number;
  /** Brow ridge tilt angle in degrees (-35 fierce .. 0 neutral .. +35 gentle) */
  browRidgeTiltDeg?: number;
  /** Whether sculpted brow ridges apply to all eye slots when eyeCount > 2 (default true) */
  browRidgeApplyAllEyes?: boolean;
  /** Optional custom color for brow ridge (defaults to head color) */
  browRidgeColor?: string;
  neck: CharacterLimbProfile;
  torso: CharacterLimbProfile;
  belly: CharacterLimbProfile;
  hips: CharacterLimbProfile;
  upperArm: CharacterLimbProfile;
  lowerArm: CharacterLimbProfile;
  upperLeg: CharacterLimbProfile;
  lowerLeg: CharacterLimbProfile;

  /** Hands & Feet */
  handStyle: CharacterHandStyle;
  handScale: number;
  fingerSpread: number;
  footStyle: CharacterFootStyle;
  footScale: number;

  /** Modular Appendages */
  extraArmsEnabled: boolean;
  extraArmHeightOffset: number;
  extraArmProfile: CharacterLimbProfile;

  extraLegsEnabled: boolean;
  extraLegRearOffset: number;
  extraLegProfile: CharacterLimbProfile;

  tailStyle: CharacterTailStyle;
  tailCurl: number;
  /** S-curve waist tuck & lower sweep (-0.4..1.5) for curved tails like squirrelPlume, catTail, dogTail, foxBrush */
  tailSCurve?: number;
  /** Upper crest arch & tip hook curl (-0.4..1.6) */
  tailTipCurl?: number;
  /** Root pivot pitch in degrees at the rump join (-60..60; negative tilts down / away from back, positive tilts up / toward back) */
  tailPitchDeg?: number;
  tailProfile: CharacterLimbProfile;

  earStyle: CharacterEarStyle;
  earSize: number;
  earTilt: number;
  /** Horizontal inward/outward ear placement offset in meters (-0.09..0.09) */
  earOffsetX?: number;
  /** Vertical up/down ear placement offset in meters (-0.14..0.14) */
  earOffsetY?: number;
  /** Forward/back ear placement offset in meters (-0.09..0.09) */
  earOffsetZ?: number;
  earColor: string;
  innerEarEnabled?: boolean;
  /** Inner ear size multiplier relative to the outer ear (0.25..1.15, default 0.74) */
  innerEarScale?: number;
  /** 0 = flush inner ear pad, 1 = deep smooth recessed cavity (default 0.42) */
  innerEarDepth?: number;
  /** Inner ear color (e.g. pinkish, peach, cream, #F9A8D4 or user custom) */
  innerEarColor?: string;

  hornCount: 0 | 1 | 2 | 4;
  hornStyle: CharacterHornStyle;
  hornLength: number;
  hornThickness: number;
  hornColor: string;

  wingStyle: CharacterWingStyle;
  wingSpan: number;
  wingTilt: number;
  wingFold?: number;
  wingColor: string;
  wingTipColor?: string;

  whiskerPairs: 0 | 1 | 2 | 3;
  whiskerLength: number;
  whiskerDroop: number;
  whiskerColor: string;

  hairStyle: CharacterHairStyle;
  hairSize: number;
  hairColor: string;
  hairAccentColor?: string;
  hairOffsetX?: number;
  hairOffsetY?: number;
  hairOffsetZ?: number;
  hairRotX?: number;
  hairRotY?: number;
  hairRotZ?: number;
  hairScale?: number;
  /** Dual-side sculpted hair parameters & detail attachments */
  hairConfig?: CharacterHairSculptConfig;
  /** Active custom hair preset ID if loaded from or saved to Custom Hair Presets */
  customHairPresetId?: string;

  /** Surface Coat: fur (short, long, clumped) and scales (fish, dragon, hex) */
  surfaceCoat?: CharacterSurfaceCoatConfig;
  /** Spikes & Quills layered onto dorsal/body bones */
  spikes?: CharacterSpikesConfig;
  /** Fun bone-attached character accessories (eyewear, hats/crowns, packs/capes) */
  addons?: CharacterAddonConfig;

  /** Beak */
  beakStyle?: CharacterBeakStyle;
  beakLength?: number;
  beakWidth?: number;
  beakHeight?: number;
  beakPosY?: number;
  beakPitchDeg?: number;
  beakRootThickness?: number;
  beakMidThickness?: number;
  beakTipThickness?: number;
  beakHook?: number;
  beakJoinFlatness?: number;
  beakOpen?: number;
  beakOpenAtBase?: boolean;
  beakColor?: string;
  beakLowerColor?: string;

  /** Shapeable Nose & Movable Muzzle Nostrils */
  noseStyle?: CharacterNoseStyle;
  noseSize?: number;
  noseScaleX?: number;
  noseScaleY?: number;
  noseScaleZ?: number;
  noseOffsetY?: number;
  noseOffsetZ?: number;
  noseColor?: string;

  nostrilsEnabled?: boolean;
  nostrilStyle?: CharacterNostrilStyle;
  /** 0 = front end of muzzle, 90 = outer side walls of muzzle */
  nostrilSideAngleDeg?: number;
  nostrilHeightOffset?: number;
  nostrilForwardOffset?: number;
  nostrilSize?: number;
  nostrilColor?: string;

  /** Surface-mounted Eyes, Full-closing Eyelids, Eyebrows & Mouth */
  eyeCount: 1 | 2 | 3 | 4 | 6;
  /** 0.14 = flat cartoon disc .. 1.0 = full 3D sphere eyeball */
  eyeFlatness: number;
  eyeSize: number;
  eyeAspectX: number;
  eyeAspectY: number;
  eyeSpacing: number;
  eyeHeight: number;
  eyeDepthOffset?: number;
  pupilStyle: CharacterEyePupilStyle;
  pupilSize: number;
  /** Horizontal pupil offset (-0.45 inward/cross .. 0 centered .. +0.45 outward) */
  pupilOffsetX?: number;
  /** Vertical pupil offset (-0.45 down .. 0 centered .. +0.45 up) */
  pupilOffsetY?: number;
  scleraColor: string;
  irisColor: string;
  pupilColor: string;

  eyelidEnabled: boolean;
  /** 0 = wide open tucked up, 0.5 = half-closed sleepy, 1.0 = fully closed */
  eyelidRestHeight: number;
  /** Rotates entire eyelid assembly in degrees (-45 angry inward .. 0 level .. +45 gentle/soft) */
  eyelidTiltDeg?: number;
  eyelidLowerEnabled: boolean;
  eyelidColor: string;
  autoBlink: boolean;

  eyebrowEnabled: boolean;
  eyebrowExpression: CharacterEyebrowExpression;
  eyebrowSpacing?: number;
  eyebrowHeight: number;
  eyebrowTiltDeg: number;
  eyebrowArch: number;
  eyebrowThickness: number;
  eyebrowWidth: number;
  eyebrowColor: string;

  /** Optional per-side (Left / Right / Both) facial overrides */
  eyeSideConfig?: CharacterEyeSculptConfig;
  browRidgeSideConfig?: CharacterBrowRidgeSculptConfig;
  eyebrowSideConfig?: CharacterEyebrowSculptConfig;
  mouthSideConfig?: CharacterMouthSculptConfig;

  mouthStyle: CharacterMouthStyle;
  mouthSize: number;
  mouthColor: string;
  mouthWidthScale?: number;
  mouthOpenAmount?: number;
  mouthOffsetY?: number;
  mouthOffsetZ?: number;
  mouthTiltDeg?: number;
  mouthRecessEnabled?: boolean;
  mouthTongueEnabled?: boolean;
  mouthTongueColor?: string;
  mouthTeethStyle?: CharacterTeethStyle;
  buckTeethSize?: number;
  buckTeethTopWidth?: number;
  buckTeethBottomWidth?: number;
  vertexPaintStrokes?: VertexPaintStroke[];
  /** Beard, Mustache, Sideburns & Painted-On Stubble configuration */
  facialHair?: CharacterFacialHairConfig;
}

export interface CharacterEyeSideConfig {
  enabled: boolean;
  flatness: number;
  size: number;
  aspectX: number;
  aspectY: number;
  spacing: number;
  height: number;
  depthOffset: number;
  pupilStyle: CharacterEyePupilStyle;
  pupilSize: number;
  pupilOffsetX?: number;
  pupilOffsetY?: number;
  irisColor: string;
  scleraColor: string;
  eyelidEnabled: boolean;
  eyelidRestHeight: number;
  eyelidTiltDeg?: number;
  eyelidLowerEnabled: boolean;
  eyelidColor: string;
}

export interface CharacterEyeSculptConfig {
  mirrorSides: boolean;
  left: CharacterEyeSideConfig;
  right: CharacterEyeSideConfig;
}

export interface CharacterEyebrowSideConfig {
  enabled: boolean;
  expression: CharacterEyebrowExpression;
  spacing: number;
  height: number;
  tiltDeg: number;
  arch: number;
  thickness: number;
  width: number;
  color: string;
}

export interface CharacterBrowRidgeSideConfig {
  enabled: boolean;
  size: number;
  depth: number;
  posY: number;
  thickness: number;
  edgeThickness: number;
  width: number;
  span: number;
  backTaper: number;
  tipTaper: number;
  sharpness: number;
  tiltDeg: number;
  color: string;
}

export interface CharacterBrowRidgeSculptConfig {
  mirrorSides: boolean;
  left: CharacterBrowRidgeSideConfig;
  right: CharacterBrowRidgeSideConfig;
}

export interface CharacterEyebrowSculptConfig {
  mirrorSides: boolean;
  left: CharacterEyebrowSideConfig;
  right: CharacterEyebrowSideConfig;
}

export interface CharacterMouthSideConfig {
  enabled: boolean;
  size: number;
  widthScale: number;
  openAmount: number;
  offsetY: number;
  offsetZ: number;
  tiltDeg: number;
  color: string;
}

export interface CharacterMouthSculptConfig {
  mirrorSides: boolean;
  left: CharacterMouthSideConfig;
  right: CharacterMouthSideConfig;
}

export type CharacterMustacheStyle =
  | 'none'
  | 'pencil'
  | 'classicStraight'
  | 'chevron'
  | 'handlebar'
  | 'imperial'
  | 'dali'
  | 'walrus'
  | 'bushyBrush'
  | 'horseshoe'
  | 'fuManchu'
  | 'toothbrush';

export interface CharacterMustacheSideConfig {
  enabled: boolean;
  /** Strand thickness multiplier (0.25 = ultra-thin pencil .. 2.2 = thick bushy) */
  thickness: number;
  /** Outward span / wing length (0.3 .. 2.2) */
  length: number;
  /** Tip curvature (-1.2 = drooping .. 0 = straight .. +1.8 = handlebar curl up) */
  curl: number;
  /** Layered strand density & fluffiness (0 = sleek single sweep .. 1 = lush multi-layer bushy) */
  bushiness: number;
  /** Pitch/droop angle in degrees (-45 .. +45) */
  angleDeg: number;
  /** Horizontal philtrum gap / lateral shift (-0.03 .. +0.06 m) */
  offsetX: number;
  /** Vertical position offset (-0.05 .. +0.05 m) */
  offsetY: number;
  /** Depth offset (-0.035 = embedded into face .. +0.045 = lifted off face) */
  offsetZ: number;
  /** Overall side scale multiplier (0.4 .. 1.8) */
  scale: number;
}

export interface CharacterMustacheConfig {
  style: CharacterMustacheStyle;
  mirrorSides: boolean;
  left: CharacterMustacheSideConfig;
  right: CharacterMustacheSideConfig;
}

export type CharacterBeardStyle =
  | 'none'
  | 'soulPatch'
  | 'goatee'
  | 'vanDyke'
  | 'circleBeard'
  | 'chinStrap'
  | 'chinCurtain'
  | 'shortBoxed'
  | 'fullTrimmed'
  | 'bushyLumberjack'
  | 'ducktail'
  | 'wizardLong'
  | 'vikingBraided'
  | 'muttonChops';

export interface CharacterBeardConfig {
  style: CharacterBeardStyle;
  /** Overall beard drape length (0.25 .. 2.2) */
  length: number;
  /** Strand thickness & volume (0.35 .. 2.0) */
  thickness: number;
  /** Multi-layer bushiness & fluffiness (0 = sleek sculpted .. 1 = wild bushy layers) */
  bushiness: number;
  /** Width / cheek wrap spread (0.4 .. 1.8) */
  width: number;
  /** Tip curl / wave (0 = straight soft drape .. 1 = curled/wavy strands) */
  curl: number;
  /** Pointed taper vs rounded/broad bottom (-1 = broad rounded .. +1 = tapered point) */
  taper: number;
  /** Cheek hairline coverage height (0 = low jawline .. 1 = high cheekbones) */
  cheekHeight: number;
  /** Depth offset (-0.035 = embedded into face .. +0.045 = lifted off face) */
  depthOffset: number;
  /** Vertical offset (-0.05 .. +0.05 m) */
  offsetY: number;
  /** Forward/back offset (-0.04 .. +0.04 m) */
  offsetZ: number;
}

export type CharacterSideburnsStyle =
  | 'none'
  | 'shortNeat'
  | 'pointed'
  | 'flared'
  | 'muttonChops'
  | 'connectedFull';

export interface CharacterSideburnsConfig {
  style: CharacterSideburnsStyle;
  /** Extend upper root seamlessly into the temple/hairline */
  connectToHair: boolean;
  /** Curve lower sweep along jawline seamlessly into beard */
  connectToBeard: boolean;
  /** Vertical length down cheek/jaw (0.25 .. 1.7) */
  length: number;
  /** Width across cheek (0.3 .. 2.0) */
  width: number;
  /** Strand layer thickness (0.35 .. 2.0) */
  thickness: number;
  /** Outward tip flare / chop bushiness (-0.4 .. +1.0) */
  flare: number;
  /** Depth offset (-0.035 = embedded into face .. +0.045 = lifted off face) */
  depthOffset: number;
  /** Vertical offset (-0.04 .. +0.04 m) */
  offsetY: number;
  /** Forward/back offset (-0.04 .. +0.04 m) */
  offsetZ: number;
}

export type CharacterStubbleStyle =
  | 'none'
  | 'fiveOClock'
  | 'designer'
  | 'goatee'
  | 'mustache'
  | 'chinJaw'
  | 'fullHeavy';

export interface CharacterStubbleConfig {
  style: CharacterStubbleStyle;
  /** Painted-on skin shading opacity (0 .. 1) */
  opacity: number;
  /** Follicle grain / texture intensity (0 .. 1) */
  density: number;
  /** Softness of edge feathering (0.1 .. 1.0) */
  softness: number;
  /** Cheek coverage height (0 = low jaw .. 1 = high cheek) */
  cheekHeight: number;
  /** Custom stubble color override */
  color: string;
}

export interface CharacterFacialHairConfig {
  /** Base facial hair color */
  color: string;
  /** Optional subtle highlight/tip color */
  accentColor: string;
  /** Link facial hair color directly to head hairColor */
  matchHairColor: boolean;
  /** Global facial hair depth offset (-0.035 = embedded into face .. +0.045 = lifted off face) */
  depthOffset: number;
  mustache: CharacterMustacheConfig;
  beard: CharacterBeardConfig;
  sideburns: CharacterSideburnsConfig;
  stubble: CharacterStubbleConfig;
}

// ============================================================================
