import * as THREE from 'three';
import type {
  CharacterAddonConfig,
  CharacterBeardStyle,
  CharacterBodyGearStyle,
  CharacterEyewearStyle,
  CharacterFacialHairConfig,
  CharacterHairStyle,
  CharacterHeadGearStyle,
  CharacterMustacheStyle,
  CharacterSideburnsStyle,
  CharacterStubbleStyle,
  CharacterMakerDoc,
  CustomAssetMeta,
  GameLevel,
  GameProject,
  LevelEntity,
  VisualStyleId,
} from '../types/maker';
import {
  DEFAULT_CHARACTER_PRESETS_STORAGE_KEY,
  getSavedCharacterSpeciesDefault,
  loadDefaultCharacterPresets,
} from '../utils/defaultCharacterPresets';
import { createCharacterPresetDoc } from './characterMaker/presets';
import {
  createDefaultAddonConfig,
  createHairPresetConfig,
} from './characterMaker/defaults';
import {
  createBeardPresetConfig,
  createDefaultFacialHairConfig,
  createDefaultStubbleConfig,
  createMustachePresetConfig,
  createSideburnsPresetConfig,
} from './facialHairBuilder';
import {
  instantiateCharacterDocModel,
  type CustomModelInstance,
} from './gltfAssetManager';

export type HumanoidGender = 'male' | 'female';

export type HumanoidSkirtStyle = 'none' | 'aLineDress' | 'midiPleated' | 'peasantSkirt' | 'rogueTunic';
export type HumanoidWeaponStyle = 'none' | 'sword' | 'axe' | 'dagger';

export interface HumanoidFacialHairPresetSpec {
  mustache?: CharacterMustacheStyle;
  beard?: CharacterBeardStyle;
  sideburns?: CharacterSideburnsStyle;
  stubble?: CharacterStubbleStyle;
  stubbleOpacity?: number;
}

export interface HumanoidCastProfile {
  key: string;
  gender: HumanoidGender;
  hairStyle: CharacterHairStyle;
  hairColor: string;
  hairAccentColor?: string;
  skinColor: string;
  shirtColor: string;
  bellyColor?: string;
  pantsColor: string;
  bootColor?: string;
  eyeColor?: string;
  lipColor?: string;
  /** Subtle multiplier around the user's saved Standard Humanoid stature */
  heightScale?: number;
  shoulderMult?: number;
  waistMult?: number;
  hipMult?: number;
  limbMult?: number;
  facialHair?: HumanoidFacialHairPresetSpec;
  skirtStyle?: HumanoidSkirtStyle;
  skirtColor?: string;
  skirtTrimColor?: string;
  apronColor?: string;
  weapon?: HumanoidWeaponStyle;
  eyewear?: CharacterEyewearStyle;
  headGear?: CharacterHeadGearStyle;
  headGearColor?: string;
  headGearAccentColor?: string;
  bodyGear?: CharacterBodyGearStyle;
  bodyGearColor?: string;
  bodyGearAccentColor?: string;
}

function cloneCharacterDoc(doc: CharacterMakerDoc): CharacterMakerDoc {
  return JSON.parse(JSON.stringify(doc)) as CharacterMakerDoc;
}

function hashString32(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function parseTimestampMs(raw?: string | number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function isStandardHumanoidCustomAsset(asset: CustomAssetMeta): boolean {
  if (asset.category !== 'character' || !asset.characterRecipe) return false;
  if (asset.characterRecipe.presetId === 'standardHumanoid') return true;
  return asset.name.toLowerCase().includes('standard humanoid');
}

/**
 * Resolves the user's saved Standard Humanoid CharacterMakerDoc across:
 * 1) Preset default save (`localStorage` `maker.defaultCharacterPresets.v1`)
 * 2) Character Maker custom asset save (`customAssets` in IndexedDB / store)
 * 3) Built-in `standardHumanoid` preset fallback.
 *
 * Returns both the untouched cloned document and a compact content-hashed `versionKey`.
 */
export function resolveSavedStandardHumanoidDoc(
  customAssets?: CustomAssetMeta[]
): { doc: CharacterMakerDoc; versionKey: string } {
  const defaultMap = loadDefaultCharacterPresets();
  const presetEntry = defaultMap.standardHumanoid;
  const savedPresetDoc = getSavedCharacterSpeciesDefault('standardHumanoid');
  const presetUpdatedAt = presetEntry?.updatedAt ?? 0;

  let latestCustomAsset: CustomAssetMeta | null = null;
  let latestCustomTs = -1;
  if (customAssets && customAssets.length > 0) {
    for (const asset of customAssets) {
      if (!isStandardHumanoidCustomAsset(asset)) continue;
      const ts = parseTimestampMs(asset.createdAt);
      if (!latestCustomAsset || ts >= latestCustomTs) {
        latestCustomAsset = asset;
        latestCustomTs = ts;
      }
    }
  }

  let chosenDoc: CharacterMakerDoc | null = null;
  let sourceTag = 'builtin';
  if (savedPresetDoc && latestCustomAsset?.characterRecipe) {
    if (latestCustomTs > presetUpdatedAt && latestCustomTs > 0) {
      chosenDoc = cloneCharacterDoc(latestCustomAsset.characterRecipe);
      sourceTag = `asset:${latestCustomAsset.id}:${latestCustomTs}`;
    } else {
      chosenDoc = savedPresetDoc;
      sourceTag = `preset:${presetUpdatedAt}`;
    }
  } else if (savedPresetDoc) {
    chosenDoc = savedPresetDoc;
    sourceTag = `preset:${presetUpdatedAt}`;
  } else if (latestCustomAsset?.characterRecipe) {
    chosenDoc = cloneCharacterDoc(latestCustomAsset.characterRecipe);
    sourceTag = `asset:${latestCustomAsset.id}:${latestCustomTs}`;
  } else {
    // Also double-check raw localStorage in case another tab modified it
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(DEFAULT_CHARACTER_PRESETS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            standardHumanoid?: { doc?: CharacterMakerDoc; updatedAt?: number };
          };
          if (parsed?.standardHumanoid?.doc) {
            chosenDoc = cloneCharacterDoc(parsed.standardHumanoid.doc);
            sourceTag = `preset:${parsed.standardHumanoid.updatedAt ?? 0}`;
          }
        }
      } catch {
        // ignore storage parse failure
      }
    }
  }

  if (!chosenDoc) {
    chosenDoc = createCharacterPresetDoc('standardHumanoid');
    sourceTag = 'builtin';
  }

  // Ensure presetId tag stays consistent cleanly
  if (!chosenDoc.presetId) {
    chosenDoc = { ...chosenDoc, presetId: 'standardHumanoid' };
  }

  const contentHash = hashString32(JSON.stringify(chosenDoc)).toString(36);
  return {
    doc: chosenDoc,
    versionKey: `stdHum:${sourceTag}:${contentHash}`,
  };
}

export function isFloatingIslandTemplateLevel(
  level?: GameLevel | null,
  project?: GameProject | null
): boolean {
  const projName = (project?.name ?? '').toLowerCase();
  const lvlName = (level?.name ?? '').toLowerCase();
  if (projName.includes('floating island') || lvlName.includes('floating island')) {
    return true;
  }
  if (!level || level.environmentType !== 'openWorld') return false;
  if (level.promotedVillagePieces?.some((p) => p.id.startsWith('rhv_'))) return true;
  if (
    level.entities?.some(
      (e) =>
        e.name === 'Skipper the Islander' ||
        e.name === 'Tavern Hitching Horses' ||
        e.name === 'Garrick the Lumberjack'
    )
  ) {
    return true;
  }
  return false;
}

const NON_HUMANOID_CREATURE_NAME_RE =
  /\b(crab|slime|golem|spider|wolf|dragon|bat|ghost|skeleton|chicken|hen|rooster|chick|cow|pig|piglet|horse|bird|owl|fox|duck|bear|turtle|rabbit|frog)\b/i;

export function shouldUseFloatingIslandHumanoidForEntity(
  entity: LevelEntity,
  level?: GameLevel | null,
  project?: GameProject | null
): boolean {
  if (!isFloatingIslandTemplateLevel(level, project)) return false;
  if (entity.customAssetId || entity.monsterConfig || entity.creatureType) return false;
  if (entity.isBoss || entity.isBuddy) return false;
  if (entity.kind === 'npc') return true;
  if (entity.kind === 'baddie') {
    return !NON_HUMANOID_CREATURE_NAME_RE.test(entity.name);
  }
  return false;
}

/**
 * Curated profiles for Floating Island named NPCs, humanoid enemies, Riverhaven villagers,
 * and indoor tavern/forge workers. Every character derives its base skeletal proportions
 * from the user's saved Standard Humanoid while contrasting genders, builds, hairstyles,
 * facial hair (clean-shaven / mustache-only / bearded), outfits, and weapons.
 */
export const FLOATING_ISLAND_HUMANOID_PROFILES: Record<string, HumanoidCastProfile> = {
  // ---- Main Floating Island Named NPCs ----
  'skipper the islander': {
    key: 'npc_skipper',
    gender: 'male',
    hairStyle: 'surferCurtains',
    hairColor: '#5C3A21',
    skinColor: '#EBB990',
    shirtColor: '#0F766E',
    bellyColor: '#115E59',
    pantsColor: '#D6C7A9',
    bootColor: '#4A3222',
    eyeColor: '#0EA5E9',
    heightScale: 1.0,
    facialHair: { mustache: 'none', beard: 'none', sideburns: 'none', stubble: 'none' },
    bodyGear: 'scarf',
    bodyGearColor: '#F59E0B',
    bodyGearAccentColor: '#FEF3C7',
  },
  'garrick the lumberjack': {
    key: 'npc_garrick',
    gender: 'male',
    hairStyle: 'shortCrop',
    hairColor: '#4B2C18',
    skinColor: '#E5AE86',
    shirtColor: '#9A3412',
    bellyColor: '#7C2D12',
    pantsColor: '#374151',
    bootColor: '#29201B',
    eyeColor: '#5C3A21',
    heightScale: 1.07,
    shoulderMult: 1.12,
    waistMult: 1.08,
    limbMult: 1.08,
    facialHair: {
      mustache: 'chevron',
      beard: 'bushyLumberjack',
      sideburns: 'connectedFull',
      stubble: 'none',
    },
    weapon: 'axe',
  },
  'bran the orchard keeper': {
    key: 'npc_bran',
    gender: 'male',
    hairStyle: 'sidePart',
    hairColor: '#6B4226',
    skinColor: '#F0C09B',
    shirtColor: '#15803D',
    bellyColor: '#166534',
    pantsColor: '#574637',
    bootColor: '#3E2723',
    eyeColor: '#3B6E4C',
    heightScale: 1.02,
    // Mustache only — clean jaw & chin
    facialHair: { mustache: 'walrus', beard: 'none', sideburns: 'shortNeat', stubble: 'none' },
    apronColor: '#E7DCC8',
    headGear: 'adventurerCap',
    headGearColor: '#65A30D',
    headGearAccentColor: '#FEF08A',
  },
  'alder the town crier': {
    key: 'npc_alder',
    gender: 'male',
    hairStyle: 'pompadour',
    hairColor: '#3B2314',
    skinColor: '#F5CBB0',
    shirtColor: '#B45309',
    bellyColor: '#92400E',
    pantsColor: '#1F2937',
    bootColor: '#1C1917',
    eyeColor: '#2563EB',
    heightScale: 1.01,
    // Completely clean-shaven
    facialHair: { mustache: 'none', beard: 'none', sideburns: 'none', stubble: 'none' },
    bodyGear: 'cape',
    bodyGearColor: '#7C2D12',
    bodyGearAccentColor: '#FBBF24',
  },
  'maren the ferrywoman': {
    key: 'npc_maren',
    gender: 'female',
    hairStyle: 'braidedCrown',
    hairColor: '#7C3E24',
    skinColor: '#F4C7A6',
    shirtColor: '#0369A1',
    bellyColor: '#075985',
    pantsColor: '#1E293B',
    bootColor: '#4A3222',
    eyeColor: '#0284C7',
    lipColor: '#C4626E',
    heightScale: 0.96,
    skirtStyle: 'midiPleated',
    skirtColor: '#0E7490',
    skirtTrimColor: '#E0F2FE',
    bodyGear: 'scarf',
    bodyGearColor: '#FDE68A',
  },
  'rowan the shepherd': {
    key: 'npc_rowan_shepherd',
    gender: 'female',
    hairStyle: 'wavyShoulder',
    hairColor: '#9A5B25',
    skinColor: '#F7D0B5',
    shirtColor: '#4D7C0F',
    bellyColor: '#3F6212',
    pantsColor: '#44352B',
    bootColor: '#4A3423',
    eyeColor: '#4D7C0F',
    lipColor: '#C96978',
    heightScale: 0.95,
    skirtStyle: 'peasantSkirt',
    skirtColor: '#65A30D',
    skirtTrimColor: '#FEF3C7',
    apronColor: '#F5EFE2',
    headGear: 'flowerCrown',
    headGearColor: '#4D7C0F',
    headGearAccentColor: '#F472B6',
  },

  // ---- Floating Island Humanoid Enemies ----
  'corvus the shrine raider': {
    key: 'enemy_corvus',
    gender: 'male',
    hairStyle: 'undercut',
    hairColor: '#1E1B18',
    skinColor: '#E8B58F',
    shirtColor: '#7F1D1D',
    bellyColor: '#450A0A',
    pantsColor: '#1F2937',
    bootColor: '#111827',
    eyeColor: '#DC2626',
    heightScale: 1.05,
    shoulderMult: 1.06,
    // Stylized Dali mustache only, no beard
    facialHair: { mustache: 'dali', beard: 'none', sideburns: 'pointed', stubble: 'none' },
    bodyGear: 'pauldrons',
    bodyGearColor: '#475569',
    bodyGearAccentColor: '#EF4444',
    weapon: 'sword',
  },
  'vesper the cove cutthroat': {
    key: 'enemy_vesper',
    gender: 'female',
    hairStyle: 'ponytail',
    hairColor: '#311B47',
    skinColor: '#F2C5A5',
    shirtColor: '#581C87',
    bellyColor: '#3B0764',
    pantsColor: '#1E1B2E',
    bootColor: '#181420',
    eyeColor: '#A855F7',
    lipColor: '#9D3456',
    heightScale: 0.95,
    skirtStyle: 'rogueTunic',
    skirtColor: '#4C1D95',
    skirtTrimColor: '#F59E0B',
    bodyGear: 'scarf',
    bodyGearColor: '#991B1B',
    weapon: 'dagger',
  },
  'bram the ruin marauder': {
    key: 'enemy_bram',
    gender: 'male',
    hairStyle: 'messySpiky',
    hairColor: '#57341B',
    skinColor: '#E0AA83',
    shirtColor: '#44403C',
    bellyColor: '#292524',
    pantsColor: '#292524',
    bootColor: '#1C1917',
    eyeColor: '#EA580C',
    heightScale: 1.08,
    shoulderMult: 1.14,
    limbMult: 1.08,
    // Clean-shaven muscular marauder
    facialHair: { mustache: 'none', beard: 'none', sideburns: 'none', stubble: 'none' },
    bodyGear: 'quiver',
    bodyGearColor: '#78350F',
    bodyGearAccentColor: '#D97706',
    weapon: 'axe',
  },
  'gideon the sky-corsair': {
    key: 'enemy_gideon',
    gender: 'male',
    hairStyle: 'sidePart',
    hairColor: '#27272A',
    skinColor: '#E9BA94',
    shirtColor: '#1E3A8A',
    bellyColor: '#172554',
    pantsColor: '#334155',
    bootColor: '#1E1B18',
    eyeColor: '#38BDF8',
    heightScale: 1.03,
    // Chevron mustache + light 5 o'clock stubble, no beard
    facialHair: {
      mustache: 'chevron',
      beard: 'none',
      sideburns: 'shortNeat',
      stubble: 'fiveOClock',
      stubbleOpacity: 0.36,
    },
    eyewear: 'goggles',
    bodyGear: 'cape',
    bodyGearColor: '#991B1B',
    bodyGearAccentColor: '#FBBF24',
    weapon: 'sword',
  },

  // ---- Riverhaven Cottage Woodland Villagers ----
  pippin: {
    key: 'vil_pippin',
    gender: 'male',
    hairStyle: 'shortCrop',
    hairColor: '#5C3A21',
    skinColor: '#F3C9A6',
    shirtColor: '#8C4A27',
    pantsColor: '#44362B',
    eyeColor: '#2563EB',
    facialHair: { mustache: 'none', beard: 'none', sideburns: 'none', stubble: 'none' },
    apronColor: '#F3ECE0',
  },
  clover: {
    key: 'vil_clover',
    gender: 'female',
    hairStyle: 'longEndCurls',
    hairColor: '#7A4B2A',
    skinColor: '#F6CFB4',
    shirtColor: '#3E6B48',
    pantsColor: '#3E4C3A',
    eyeColor: '#16A34A',
    lipColor: '#C56474',
    heightScale: 0.94,
    skirtStyle: 'peasantSkirt',
    skirtColor: '#2F593A',
    skirtTrimColor: '#D9F99D',
    headGear: 'flowerCrown',
    headGearColor: '#4D7C0F',
    headGearAccentColor: '#FDE047',
  },
  gareth: {
    key: 'vil_gareth',
    gender: 'male',
    hairStyle: 'buzzFade',
    hairColor: '#292524',
    skinColor: '#E2AC85',
    shirtColor: '#374151',
    pantsColor: '#1F2937',
    eyeColor: '#4B5563',
    heightScale: 1.06,
    shoulderMult: 1.1,
    limbMult: 1.06,
    facialHair: { mustache: 'classicStraight', beard: 'shortBoxed', sideburns: 'connectedFull', stubble: 'none' },
    apronColor: '#5C3A24',
  },
  aldous: {
    key: 'vil_aldous',
    gender: 'male',
    hairStyle: 'sidePart',
    hairColor: '#9CA3AF',
    skinColor: '#EEBEA0',
    shirtColor: '#7C2D12',
    pantsColor: '#3B2F2F',
    eyeColor: '#475569',
    heightScale: 1.02,
    // Mustache only
    facialHair: { mustache: 'handlebar', beard: 'none', sideburns: 'shortNeat', stubble: 'none' },
    apronColor: '#D6C7A9',
  },
  marta: {
    key: 'vil_marta',
    gender: 'female',
    hairStyle: 'wavyShoulder',
    hairColor: '#78350F',
    skinColor: '#F5CBB0',
    shirtColor: '#4D7C0F',
    pantsColor: '#3F4A2E',
    eyeColor: '#65A30D',
    lipColor: '#BE5C6A',
    heightScale: 0.95,
    skirtStyle: 'aLineDress',
    skirtColor: '#3F6212',
    skirtTrimColor: '#FEF3C7',
    apronColor: '#FEF3C7',
  },
  barnaby: {
    key: 'vil_barnaby',
    gender: 'male',
    hairStyle: 'shortCrop',
    hairColor: '#451A03',
    skinColor: '#EAB896',
    shirtColor: '#991B1B',
    pantsColor: '#33302E',
    eyeColor: '#7C2D12',
    heightScale: 1.03,
    shoulderMult: 1.06,
    // Mustache only
    facialHair: { mustache: 'chevron', beard: 'none', sideburns: 'shortNeat', stubble: 'none' },
    apronColor: '#F5F5F4',
  },
  astrid: {
    key: 'vil_astrid',
    gender: 'female',
    hairStyle: 'highBun',
    hairColor: '#B45309',
    skinColor: '#F8D4BC',
    shirtColor: '#1E40AF',
    pantsColor: '#1E293B',
    eyeColor: '#0284C7',
    lipColor: '#C45368',
    heightScale: 0.96,
    skirtStyle: 'midiPleated',
    skirtColor: '#1D4ED8',
    skirtTrimColor: '#E5E7EB',
    apronColor: '#E5E7EB',
  },
  sterling: {
    key: 'vil_sterling',
    gender: 'male',
    hairStyle: 'sidePart',
    hairColor: '#D1D5DB',
    skinColor: '#F0C5A8',
    shirtColor: '#1F2937',
    pantsColor: '#111827',
    eyeColor: '#334155',
    heightScale: 1.01,
    // Mustache only + round glasses
    facialHair: { mustache: 'walrus', beard: 'none', sideburns: 'none', stubble: 'none' },
    eyewear: 'roundGlasses',
  },
  finn: {
    key: 'vil_finn',
    gender: 'male',
    hairStyle: 'messySpiky',
    hairColor: '#57534E',
    skinColor: '#ECC19C',
    shirtColor: '#92400E',
    pantsColor: '#44403C',
    eyeColor: '#0D9488',
    heightScale: 0.98,
    // Clean-shaven young miller
    facialHair: { mustache: 'none', beard: 'none', sideburns: 'none', stubble: 'none' },
    apronColor: '#EDE9DE',
  },
  hazel: {
    key: 'vil_hazel',
    gender: 'female',
    hairStyle: 'ponytail',
    hairColor: '#8C5230',
    skinColor: '#F2C6A5',
    shirtColor: '#48607A',
    pantsColor: '#334155',
    eyeColor: '#3B82F6',
    lipColor: '#C25E6F',
    heightScale: 0.95,
    skirtStyle: 'peasantSkirt',
    skirtColor: '#3B4F66',
    skirtTrimColor: '#FDE68A',
    apronColor: '#7A5638',
  },
  tansy: {
    key: 'vil_tansy',
    gender: 'female',
    hairStyle: 'twinPigtails',
    hairColor: '#422C1D',
    skinColor: '#F6CEB2',
    shirtColor: '#7E4D6B',
    pantsColor: '#4A3242',
    eyeColor: '#7E22CE',
    lipColor: '#CC637A',
    heightScale: 0.93,
    skirtStyle: 'aLineDress',
    skirtColor: '#6D3E5B',
    skirtTrimColor: '#FBCFE8',
    headGear: 'adventurerCap',
    headGearColor: '#5A7349',
    headGearAccentColor: '#FDE68A',
  },
  rowan: {
    key: 'vil_rowan',
    gender: 'female',
    hairStyle: 'bobCut',
    hairColor: '#B3A492',
    skinColor: '#F1C7AA',
    shirtColor: '#6E3B2B',
    pantsColor: '#3E2F29',
    eyeColor: '#64748B',
    lipColor: '#B55B68',
    heightScale: 0.96,
    skirtStyle: 'midiPleated',
    skirtColor: '#5C2F21',
    skirtTrimColor: '#F5E6D3',
  },

  // ---- Indoor Tavern / Forge / Yard Figures ----
  rpg_bartender: {
    key: 'rpg_bartender',
    gender: 'male',
    hairStyle: 'sidePart',
    hairColor: '#451A03',
    skinColor: '#EEBE9B',
    shirtColor: '#7C2D12',
    pantsColor: '#292524',
    eyeColor: '#78350F',
    heightScale: 1.02,
    facialHair: { mustache: 'handlebar', beard: 'none', sideburns: 'shortNeat', stubble: 'none' },
    apronColor: '#F5F5F4',
  },
  rpg_blacksmith: {
    key: 'rpg_blacksmith',
    gender: 'male',
    hairStyle: 'buzzFade',
    hairColor: '#1C1917',
    skinColor: '#E0AC8B',
    shirtColor: '#44403C',
    pantsColor: '#292524',
    eyeColor: '#44403C',
    heightScale: 1.07,
    shoulderMult: 1.12,
    limbMult: 1.08,
    facialHair: { mustache: 'chevron', beard: 'shortBoxed', sideburns: 'connectedFull', stubble: 'none' },
    apronColor: '#5C3419',
  },
  rpg_raker: {
    key: 'rpg_raker',
    gender: 'female',
    hairStyle: 'braidedCrown',
    hairColor: '#713F12',
    skinColor: '#F3C7A6',
    shirtColor: '#3F6212',
    pantsColor: '#3B3228',
    eyeColor: '#4D7C0F',
    lipColor: '#C25F6E',
    heightScale: 0.95,
    skirtStyle: 'peasantSkirt',
    skirtColor: '#365314',
    skirtTrimColor: '#FEF08A',
    apronColor: '#D6D3D1',
    headGear: 'adventurerCap',
    headGearColor: '#D97706',
    headGearAccentColor: '#FEF08A',
  },
  patron_0: {
    key: 'patron_0',
    gender: 'male',
    hairStyle: 'shortCrop',
    hairColor: '#3B2314',
    skinColor: '#EBB994',
    shirtColor: '#1E40AF',
    pantsColor: '#334155',
    eyeColor: '#2563EB',
    // Clean-shaven patron
    facialHair: { mustache: 'none', beard: 'none', sideburns: 'none', stubble: 'none' },
  },
  patron_1: {
    key: 'patron_1',
    gender: 'female',
    hairStyle: 'longEndCurls',
    hairColor: '#B45309',
    skinColor: '#F6CEB2',
    shirtColor: '#9A3412',
    pantsColor: '#3B2F2F',
    eyeColor: '#15803D',
    lipColor: '#C45B6E',
    heightScale: 0.94,
    skirtStyle: 'aLineDress',
    skirtColor: '#7C2D12',
    skirtTrimColor: '#FEF3C7',
  },
  patron_2: {
    key: 'patron_2',
    gender: 'male',
    hairStyle: 'pompadour',
    hairColor: '#57534E',
    skinColor: '#E5B28B',
    shirtColor: '#166534',
    pantsColor: '#292524',
    eyeColor: '#047857',
    // Mustache only — zero beard
    facialHair: { mustache: 'walrus', beard: 'none', sideburns: 'shortNeat', stubble: 'none' },
  },
  patron_3: {
    key: 'patron_3',
    gender: 'female',
    hairStyle: 'ponytail',
    hairColor: '#4A2C2A',
    skinColor: '#F3C7A6',
    shirtColor: '#6B21A8',
    pantsColor: '#1E1B2E',
    eyeColor: '#7E22CE',
    lipColor: '#B84D66',
    heightScale: 0.95,
    skirtStyle: 'midiPleated',
    skirtColor: '#581C87',
    skirtTrimColor: '#E9D5FF',
  },
  patron_4: {
    key: 'patron_4',
    gender: 'male',
    hairStyle: 'surferCurtains',
    hairColor: '#92400E',
    skinColor: '#F2C5A0',
    shirtColor: '#0F766E',
    pantsColor: '#334155',
    eyeColor: '#0284C7',
    // Mustache only (pencil style)
    facialHair: { mustache: 'pencil', beard: 'none', sideburns: 'none', stubble: 'none' },
  },
  patron_5: {
    key: 'patron_5',
    gender: 'female',
    hairStyle: 'highBun',
    hairColor: '#292524',
    skinColor: '#ECC1A2',
    shirtColor: '#991B1B',
    pantsColor: '#312E81',
    eyeColor: '#DC2626',
    lipColor: '#C25568',
    heightScale: 0.96,
    skirtStyle: 'peasantSkirt',
    skirtColor: '#7F1D1D',
    skirtTrimColor: '#FDE68A',
  },
};

const FALLBACK_FEMALE_POOL: Omit<HumanoidCastProfile, 'key'>[] = [
  {
    gender: 'female',
    hairStyle: 'longStraight',
    hairColor: '#5C3317',
    skinColor: '#F4C9AA',
    shirtColor: '#9D174D',
    pantsColor: '#312E81',
    eyeColor: '#2563EB',
    lipColor: '#C55B73',
    heightScale: 0.95,
    skirtStyle: 'aLineDress',
    skirtColor: '#831843',
    skirtTrimColor: '#FDE68A',
  },
  {
    gender: 'female',
    hairStyle: 'bobFlip',
    hairColor: '#B45309',
    skinColor: '#F7D0B5',
    shirtColor: '#0F766E',
    pantsColor: '#1E293B',
    eyeColor: '#0D9488',
    lipColor: '#CA6676',
    heightScale: 0.94,
    skirtStyle: 'midiPleated',
    skirtColor: '#115E59',
    skirtTrimColor: '#CCFBF1',
  },
  {
    gender: 'female',
    hairStyle: 'highBun',
    hairColor: '#292524',
    skinColor: '#EBB995',
    shirtColor: '#6B21A8',
    pantsColor: '#312E81',
    eyeColor: '#7C3AED',
    lipColor: '#B84A63',
    heightScale: 0.96,
    skirtStyle: 'peasantSkirt',
    skirtColor: '#581C87',
    skirtTrimColor: '#F3E8FF',
  },
  {
    gender: 'female',
    hairStyle: 'wavyShoulder',
    hairColor: '#854D0E',
    skinColor: '#F2C5A2',
    shirtColor: '#B45309',
    pantsColor: '#3E2E24',
    eyeColor: '#15803D',
    lipColor: '#C86472',
    heightScale: 0.95,
    skirtStyle: 'aLineDress',
    skirtColor: '#92400E',
    skirtTrimColor: '#FEF3C7',
  },
];

const FALLBACK_MALE_POOL: Omit<HumanoidCastProfile, 'key'>[] = [
  {
    gender: 'male',
    hairStyle: 'shortCrop',
    hairColor: '#3B2314',
    skinColor: '#EBB892',
    shirtColor: '#1E40AF',
    pantsColor: '#334155',
    eyeColor: '#2563EB',
    heightScale: 1.0,
    // Clean-shaven
    facialHair: { mustache: 'none', beard: 'none', sideburns: 'none', stubble: 'none' },
  },
  {
    gender: 'male',
    hairStyle: 'undercut',
    hairColor: '#1F2937',
    skinColor: '#F0C3A0',
    shirtColor: '#166534',
    pantsColor: '#374151',
    eyeColor: '#047857',
    heightScale: 1.02,
    // Mustache only
    facialHair: { mustache: 'pencil', beard: 'none', sideburns: 'shortNeat', stubble: 'none' },
  },
  {
    gender: 'male',
    hairStyle: 'surferCurtains',
    hairColor: '#92400E',
    skinColor: '#F2C7A6',
    shirtColor: '#9A3412',
    pantsColor: '#3E3227',
    eyeColor: '#0284C7',
    heightScale: 0.99,
    // Mustache only
    facialHair: { mustache: 'classicStraight', beard: 'none', sideburns: 'none', stubble: 'none' },
  },
  {
    gender: 'male',
    hairStyle: 'pompadour',
    hairColor: '#57534E',
    skinColor: '#E6B28C',
    shirtColor: '#991B1B',
    pantsColor: '#1F2937',
    eyeColor: '#475569',
    heightScale: 1.03,
    facialHair: { mustache: 'handlebar', beard: 'vanDyke', sideburns: 'pointed', stubble: 'none' },
  },
];

export function resolveCastProfileForEntity(entity: Pick<LevelEntity, 'id' | 'name' | 'kind' | 'styleTint'>): HumanoidCastProfile {
  const normalizedName = entity.name.trim().toLowerCase();
  const exact = FLOATING_ISLAND_HUMANOID_PROFILES[normalizedName];
  if (exact) {
    return exact;
  }

  // Match any prefix/keyword inside name
  for (const [key, prof] of Object.entries(FLOATING_ISLAND_HUMANOID_PROFILES)) {
    if (normalizedName.includes(key)) {
      return prof;
    }
  }

  const h = hashString32(entity.name || entity.id);
  const femaleHint = /\b(woman|girl|lady|queen|princess|maiden|witch|sister|daughter|shepherdess|ferrywoman|barmaid|waitress|herbalist|seamstress|vesper|maren|clover|marta|astrid|hazel|tansy|rowan|elena|aria|lyra|sera)\b/i.test(
    entity.name
  );
  const isFemale = femaleHint || h % 2 === 1;
  const pool = isFemale ? FALLBACK_FEMALE_POOL : FALLBACK_MALE_POOL;
  const picked = pool[h % pool.length];
  const shirtColor = entity.styleTint && entity.styleTint !== '#FFFFFF' ? entity.styleTint : picked.shirtColor;
  const weapon: HumanoidWeaponStyle | undefined =
    entity.kind === 'baddie' ? (isFemale ? 'dagger' : h % 3 === 0 ? 'axe' : 'sword') : undefined;
  return {
    ...picked,
    key: `auto_${entity.kind}_${h.toString(36)}`,
    shirtColor,
    skirtColor: picked.skirtColor ?? shirtColor,
    weapon,
  };
}

/**
 * Adapts the user's saved Standard Humanoid `CharacterMakerDoc` cleanly for an individualized
 * male or female Floating Island NPC / villager / humanoid enemy.
 */
export function adaptHumanoidDocForProfile(
  baseDoc: CharacterMakerDoc,
  profile: HumanoidCastProfile
): CharacterMakerDoc {
  const doc = cloneCharacterDoc(baseDoc);
  const skin = profile.skinColor || doc.head.color || '#F2C6A0';
  const shirt = profile.shirtColor || doc.torso.color || '#2563EB';
  const bellyCloth = profile.bellyColor || shirt;
  const pants = profile.pantsColor || doc.hips.color || '#334155';
  const boots = profile.bootColor || doc.lowerLeg.color || '#3B2F2F';
  const hairColor = profile.hairColor || doc.hairColor || '#4A3123';

  doc.presetId = 'standardHumanoid';
  doc.head.color = skin;
  doc.neck.color = skin;
  doc.earColor = skin;
  doc.noseColor = skin;
  doc.eyelidColor = skin;

  doc.torso.color = shirt;
  doc.belly.color = bellyCloth;
  doc.hips.color = profile.skirtStyle && profile.skirtStyle !== 'none' ? shirt : pants;
  doc.upperLeg.color = pants;
  doc.lowerLeg.color = boots;
  doc.extremityTipColor = boots;

  // Exposed delicate forearms for female figures wearing shorter/fitted bodice sleeves
  if (profile.gender === 'female') {
    doc.upperArm.color = shirt;
    doc.lowerArm.color = skin;
  } else {
    doc.upperArm.color = shirt;
    doc.lowerArm.color = skin;
  }

  // Eye, brow & mouth colors
  doc.irisColor = profile.eyeColor ?? doc.irisColor ?? '#2563EB';
  doc.hairColor = hairColor;
  doc.hairAccentColor = profile.hairAccentColor ?? doc.hairAccentColor;
  doc.eyebrowColor = hairColor;
  doc.hairStyle = profile.hairStyle;
  doc.hairConfig = createHairPresetConfig(profile.hairStyle);
  doc.hairScale = profile.gender === 'female' ? 1.02 : 1.0;

  if (profile.gender === 'female') {
    const shMult = profile.shoulderMult ?? 0.80;
    const waistMult = profile.waistMult ?? 0.77;
    const hipMult = profile.hipMult ?? 1.07;
    const limbMult = profile.limbMult ?? 0.76;

    doc.shoulderWidth = doc.shoulderWidth * shMult;
    doc.hipWidth = doc.hipWidth * hipMult;
    doc.legStanceWidth = doc.legStanceWidth * 0.90;
    doc.armSpreadDeg = Math.min(36, Math.max(24, doc.armSpreadDeg * 0.92));

    // Smaller feminine cranium & more delicate jaw/neck
    doc.head.startRadius *= 0.90;
    doc.head.midRadius *= 0.95;
    doc.head.endRadius *= 0.93;
    doc.neck.startRadius *= 0.82;
    doc.neck.midRadius *= 0.82;
    doc.neck.endRadius *= 0.84;

    // Tapered ribcage & cinched waist curving cleanly to hips
    doc.torso.startRadius *= 0.86;
    doc.torso.midRadius *= 0.88;
    doc.torso.endRadius *= 0.85;
    doc.torso.squashX = (doc.torso.squashX ?? 1.25) * 0.88;
    doc.torso.squashZ = (doc.torso.squashZ ?? 0.84) * 0.96;

    doc.belly.startRadius *= waistMult;
    doc.belly.midRadius *= waistMult * 0.97;
    doc.belly.endRadius *= 0.88;
    doc.belly.squashX = (doc.belly.squashX ?? 1.15) * 0.86;
    doc.belly.squashZ = (doc.belly.squashZ ?? 0.88) * 0.90;

    doc.hips.startRadius *= 0.94;
    doc.hips.midRadius *= hipMult;
    doc.hips.endRadius *= 1.02;
    doc.hips.squashX = (doc.hips.squashX ?? 1.18) * 1.05;

    // Slender delicate limbs, hands, feet, ears & nose
    doc.upperArm.startRadius *= limbMult;
    doc.upperArm.midRadius *= limbMult;
    doc.upperArm.endRadius *= limbMult;
    doc.upperArm.length *= 0.94;

    doc.lowerArm.startRadius *= limbMult * 0.96;
    doc.lowerArm.midRadius *= limbMult * 0.95;
    doc.lowerArm.endRadius *= limbMult * 0.92;
    doc.lowerArm.length *= 0.94;

    doc.upperLeg.startRadius *= 0.92;
    doc.upperLeg.midRadius *= 0.88;
    doc.upperLeg.endRadius *= 0.85;
    doc.upperLeg.length *= 0.98;

    doc.lowerLeg.startRadius *= 0.84;
    doc.lowerLeg.midRadius *= 0.80;
    doc.lowerLeg.endRadius *= 0.78;
    doc.lowerLeg.length *= 0.98;

    doc.handScale = (doc.handScale ?? 0.95) * 0.78;
    doc.footScale = (doc.footScale ?? 1.0) * 0.82;
    doc.earSize = (doc.earSize ?? 0.92) * 0.80;
    doc.noseSize = (doc.noseSize ?? 0.017) * 0.74;

    // Soft arched eyebrows, gentle almond eyes, warm lip color
    doc.eyebrowEnabled = true;
    doc.eyebrowExpression = 'friendly';
    doc.eyebrowThickness = Math.max(0.0045, (doc.eyebrowThickness ?? 0.01) * 0.58);
    doc.eyebrowWidth = (doc.eyebrowWidth ?? 0.052) * 0.88;
    doc.eyebrowArch = Math.max(doc.eyebrowArch ?? 0, 0.42);
    doc.eyebrowTiltDeg = 6;
    doc.eyebrowHeight = (doc.eyebrowHeight ?? 0.018) + 0.003;

    doc.eyeSize = (doc.eyeSize ?? 0.034) * 1.04;
    doc.eyeAspectX = 1.08;
    doc.eyeAspectY = 0.94;
    doc.eyelidTiltDeg = 7;

    doc.mouthStyle = doc.mouthStyle === 'none' ? 'smile' : doc.mouthStyle;
    doc.mouthSize = (doc.mouthSize ?? 0.85) * 0.86;
    doc.mouthColor = profile.lipColor ?? '#C25E70';

    // Strictly remove facial hair for women
    const cleanFH = createDefaultFacialHairConfig(hairColor);
    doc.facialHair = cleanFH;
  } else {
    const shMult = profile.shoulderMult ?? 1.0;
    const waistMult = profile.waistMult ?? 1.0;
    const limbMult = profile.limbMult ?? 1.0;

    if (shMult !== 1.0) {
      doc.shoulderWidth *= shMult;
      doc.torso.startRadius *= 0.98 + (shMult - 1) * 0.5;
      doc.torso.midRadius *= shMult;
      doc.torso.endRadius *= shMult;
    }
    if (waistMult !== 1.0) {
      doc.belly.startRadius *= waistMult;
      doc.belly.midRadius *= waistMult;
      doc.belly.endRadius *= waistMult;
    }
    if (limbMult !== 1.0) {
      doc.upperArm.startRadius *= limbMult;
      doc.upperArm.midRadius *= limbMult;
      doc.upperArm.endRadius *= limbMult;
      doc.lowerArm.startRadius *= limbMult;
      doc.lowerArm.midRadius *= limbMult;
      doc.lowerArm.endRadius *= limbMult;
      doc.upperLeg.startRadius *= limbMult;
      doc.upperLeg.midRadius *= limbMult;
    }

    // Apply explicit clean-shaven / mustache-only / beard combo
    const fh: CharacterFacialHairConfig = createDefaultFacialHairConfig(hairColor);
    fh.matchHairColor = true;
    fh.color = hairColor;
    const spec = profile.facialHair;
    if (spec) {
      fh.mustache = createMustachePresetConfig(spec.mustache ?? 'none');
      fh.beard = createBeardPresetConfig(spec.beard ?? 'none');
      fh.sideburns = createSideburnsPresetConfig(spec.sideburns ?? 'none');
      const st = createDefaultStubbleConfig();
      st.style = spec.stubble ?? 'none';
      st.opacity = spec.stubbleOpacity ?? 0.36;
      st.color = hairColor;
      fh.stubble = st;
    }
    doc.facialHair = fh;
  }

  // Configure built-in character addons (eyewear / hats / capes / scarves / packs / pauldrons)
  const addons: CharacterAddonConfig = {
    ...createDefaultAddonConfig(),
    ...(doc.addons ?? {}),
  };
  if (profile.eyewear) addons.eyewear = profile.eyewear;
  if (profile.headGear) {
    addons.headGear = profile.headGear;
    if (profile.headGearColor) addons.headGearColor = profile.headGearColor;
    if (profile.headGearAccentColor) addons.headGearAccentColor = profile.headGearAccentColor;
  }
  if (profile.bodyGear) {
    addons.bodyGear = profile.bodyGear;
    if (profile.bodyGearColor) addons.bodyGearColor = profile.bodyGearColor;
    if (profile.bodyGearAccentColor) addons.bodyGearAccentColor = profile.bodyGearAccentColor;
  }
  doc.addons = addons;

  return doc;
}

function buildPleatedSkirtGeometry(
  topRadiusX: number,
  topRadiusZ: number,
  bottomRadiusX: number,
  bottomRadiusZ: number,
  height: number,
  pleatCount: number,
  pleatDepth: number,
  asymmetry = 0
): THREE.BufferGeometry {
  const radialSegs = 28;
  const heightSegs = 8;
  const geom = new THREE.CylinderGeometry(1, 1, height, radialSegs, heightSegs, true);
  geom.translate(0, -height * 0.5, 0);

  const pos = geom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const v = THREE.MathUtils.clamp(-y / Math.max(0.01, height), 0, 1); // 0 = waist, 1 = hem
    const theta = Math.atan2(z, x);

    const curve = Math.pow(v, 0.85);
    const rx = THREE.MathUtils.lerp(topRadiusX, bottomRadiusX, curve);
    const rz = THREE.MathUtils.lerp(topRadiusZ, bottomRadiusZ, curve);
    const pleat = Math.sin(theta * pleatCount) * pleatDepth * curve;
    const flutter = asymmetry > 0 ? Math.sin(theta * 3 + 0.6) * asymmetry * curve : 0;

    const unitX = Math.cos(theta);
    const unitZ = Math.sin(theta);
    pos.setX(i, unitX * (rx + pleat));
    pos.setZ(i, unitZ * (rz + pleat));
    pos.setY(i, y + flutter);
  }
  geom.computeVertexNormals();
  return geom;
}

function buildEnemyMeleeWeaponMesh(weapon: Exclude<HumanoidWeaponStyle, 'none'>): THREE.Group {
  const grp = new THREE.Group();
  grp.name = `HumanoidWeapon_${weapon}`;
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#CBD5E1',
    roughness: 0.28,
    metalness: 0.82,
  });
  const guardMat = new THREE.MeshStandardMaterial({
    color: '#D97706',
    roughness: 0.36,
    metalness: 0.72,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: '#451A03',
    roughness: 0.82,
  });

  if (weapon === 'sword') {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.14, 8), gripMat);
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), guardMat);
    pommel.position.y = -0.078;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.022, 0.032), guardMat);
    guard.position.y = 0.068;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.48, 0.012), steelMat);
    blade.position.y = 0.31;
    blade.castShadow = true;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.09, 4), steelMat);
    tip.rotation.y = Math.PI * 0.25;
    tip.position.y = 0.58;
    grp.add(grip, pommel, guard, blade, tip);
  } else if (weapon === 'axe') {
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.021, 0.58, 8), gripMat);
    haft.position.y = 0.20;
    haft.castShadow = true;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.08, 8), guardMat);
    collar.position.y = 0.44;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 0.03), steelMat);
    head.position.set(0, 0.44, 0.075);
    head.castShadow = true;
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.022, 10, 1, false, -0.7, 1.4), steelMat);
    edge.rotation.z = Math.PI * 0.5;
    edge.position.set(0, 0.44, 0.14);
    grp.add(haft, collar, head, edge);
  } else {
    // rogue dagger
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.11, 8), gripMat);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.018, 0.026), guardMat);
    guard.position.y = 0.055;
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.28, 4), steelMat);
    blade.rotation.y = Math.PI * 0.25;
    blade.position.y = 0.20;
    blade.castShadow = true;
    grp.add(grip, guard, blade);
  }

  // Orient forward (+Z/+Y) out of the Standard Humanoid hand bone
  grp.rotation.x = Math.PI * 0.42;
  grp.position.set(0, -0.025, 0.025);
  return grp;
}

/**
 * Attaches sculpted 3D feminine skirts/dresses, waist sashes, worker aprons,
 * and enemy melee weapons onto the actual `Hips` and `RightHand` bones inside the
 * rig clone so sitting, walking, running, and combat swing naturally with the skeleton.
 */
export function decorateHumanoidCustomInstance(
  inst: CustomModelInstance,
  doc: CharacterMakerDoc,
  profile: HumanoidCastProfile
): void {
  const hipsBone = inst.modelRoot.getObjectByName('Hips');
  const rightHandBone = inst.modelRoot.getObjectByName('RightHand');

  if (hipsBone && profile.skirtStyle && profile.skirtStyle !== 'none') {
    const skirtColor = profile.skirtColor || profile.shirtColor || '#3B82F6';
    const trimColor = profile.skirtTrimColor || '#FEF3C7';
    const isDress = profile.skirtStyle === 'aLineDress' || profile.skirtStyle === 'midiPleated';
    const isRogue = profile.skirtStyle === 'rogueTunic';
    const skirtLen =
      profile.skirtStyle === 'midiPleated'
        ? 0.52
        : profile.skirtStyle === 'aLineDress'
        ? 0.46
        : isRogue
        ? 0.34
        : 0.44;
    const waistR = Math.max(0.115, doc.belly.endRadius * 1.06);
    const waistX = waistR * (doc.belly.squashX ?? 1.02) + 0.018;
    const waistZ = waistR * (doc.belly.squashZ ?? 0.90) + 0.016;
    const flareMult =
      profile.skirtStyle === 'midiPleated'
        ? 2.15
        : profile.skirtStyle === 'aLineDress'
        ? 1.95
        : isRogue
        ? 1.68
        : 2.05;

    const skirtMat = new THREE.MeshStandardMaterial({
      color: skirtColor,
      roughness: 0.72,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: trimColor,
      roughness: 0.65,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });

    const skirtGroup = new THREE.Group();
    skirtGroup.name = 'FeminineSkirtAttachment';
    // Sit right above pelvis waist line on Hips bone
    skirtGroup.position.set(0, Math.max(0.055, doc.hips.length * 0.46), 0);

    const mainGeom = buildPleatedSkirtGeometry(
      waistX,
      waistZ,
      waistX * flareMult,
      waistZ * (flareMult * 0.94),
      skirtLen,
      isRogue ? 8 : 12,
      isRogue ? 0.012 : 0.022,
      isRogue ? 0.032 : 0
    );
    const mainMesh = new THREE.Mesh(mainGeom, skirtMat);
    mainMesh.castShadow = true;
    mainMesh.receiveShadow = true;
    skirtGroup.add(mainMesh);

    // Waist sash / belt band
    const sashGeom = new THREE.CylinderGeometry(waistX * 1.02, waistX * 1.03, 0.055, 20, 1, true);
    sashGeom.scale(1, 1, waistZ / Math.max(0.05, waistX));
    const sashMesh = new THREE.Mesh(sashGeom, isDress ? trimMat : new THREE.MeshStandardMaterial({ color: '#5C3A21', roughness: 0.7 }));
    sashMesh.position.y = -0.015;
    skirtGroup.add(sashMesh);

    // Subtle decorative lower hem ribbon
    if (!isRogue) {
      const hemGeom = buildPleatedSkirtGeometry(
        waistX * (flareMult * 0.94),
        waistZ * (flareMult * 0.94 * 0.94),
        waistX * flareMult * 1.015,
        waistZ * (flareMult * 0.94) * 1.015,
        0.045,
        12,
        0.022
      );
      const hemMesh = new THREE.Mesh(hemGeom, trimMat);
      hemMesh.position.y = -(skirtLen - 0.043);
      skirtGroup.add(hemMesh);
    }

    hipsBone.add(skirtGroup);
  }

  // Front worker/villager apron draped from lower Spine down past Hips
  if (hipsBone && profile.apronColor) {
    const apronMat = new THREE.MeshStandardMaterial({
      color: profile.apronColor,
      roughness: 0.78,
      side: THREE.DoubleSide,
    });
    const frontZ = (doc.belly.midRadius * (doc.belly.squashZ ?? 0.9)) + 0.032;
    const apronGroup = new THREE.Group();
    apronGroup.name = 'VillagerApronAttachment';

    const bib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.02), apronMat);
    bib.position.set(0, doc.hips.length * 0.5 + 0.16, frontZ - 0.008);
    bib.rotation.x = -0.08;
    const skirtPanel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.30, 0.024), apronMat);
    skirtPanel.position.set(0, doc.hips.length * 0.5 - 0.10, frontZ + 0.018);
    skirtPanel.rotation.x = -0.11;
    skirtPanel.castShadow = true;

    const strap = new THREE.Mesh(new THREE.TorusGeometry(Math.max(0.11, doc.belly.midRadius * 1.06), 0.014, 6, 18), apronMat);
    strap.rotation.x = Math.PI * 0.5;
    strap.scale.y = 0.86;
    strap.position.set(0, doc.hips.length * 0.5 + 0.04, 0);

    apronGroup.add(bib, skirtPanel, strap);
    hipsBone.add(apronGroup);
  }

  if (rightHandBone && profile.weapon && profile.weapon !== 'none') {
    const weaponMesh = buildEnemyMeleeWeaponMesh(profile.weapon);
    rightHandBone.add(weaponMesh);
  }
}

/**
 * Instantiates the user's saved Standard Humanoid directly as the Hero rig
 * (Play Mode, World Editor, Cast Stage, Scale Stage).
 */
export function instantiateSavedStandardHumanoidHero(
  customAssets?: CustomAssetMeta[],
  opts?: {
    scaleAdjust?: number;
    offsetY?: number;
    visualStyle?: VisualStyleId;
    resolution?: number;
  }
): CustomModelInstance {
  const { doc, versionKey } = resolveSavedStandardHumanoidDoc(customAssets);
  return instantiateCharacterDocModel(doc, `hero:${versionKey}`, {
    scaleAdjust: opts?.scaleAdjust ?? 1,
    offsetY: opts?.offsetY ?? 0,
    visualStyle: opts?.visualStyle,
    resolution: opts?.resolution ?? 40,
  });
}

/**
 * Instantiates a Floating Island NPC or humanoid enemy directly on top of the
 * user's saved Standard Humanoid anatomy.
 */
export function instantiateFloatingIslandHumanoidEntity(
  entity: Pick<LevelEntity, 'id' | 'name' | 'kind' | 'styleTint' | 'modelScaleAdjust' | 'modelOffsetY'>,
  customAssets?: CustomAssetMeta[],
  opts?: {
    scaleAdjust?: number;
    offsetY?: number;
    visualStyle?: VisualStyleId;
    resolution?: number;
    cloneMaterials?: boolean;
  }
): CustomModelInstance {
  const { doc: baseDoc, versionKey } = resolveSavedStandardHumanoidDoc(customAssets);
  const profile = resolveCastProfileForEntity(entity);
  const adapted = adaptHumanoidDocForProfile(baseDoc, profile);
  const res = opts?.resolution ?? 34;
  const cacheKey = `fiHum:${versionKey}:${profile.key}:res${res}`;
  const inst = instantiateCharacterDocModel(adapted, cacheKey, {
    scaleAdjust: (opts?.scaleAdjust ?? entity.modelScaleAdjust ?? 1) * (profile.heightScale ?? 1),
    offsetY: opts?.offsetY ?? entity.modelOffsetY ?? 0,
    visualStyle: opts?.visualStyle,
    resolution: res,
    cloneMaterials: opts?.cloneMaterials ?? entity.kind === 'baddie',
  });
  decorateHumanoidCustomInstance(inst, adapted, profile);
  return inst;
}

export interface MiniHumanoidFigureHandle {
  root: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  torso: THREE.Group;
  rightHandBone: THREE.Object3D | null;
  leftHandBone: THREE.Object3D | null;
  customInst: CustomModelInstance;
  profile: HumanoidCastProfile;
}

/**
 * Drop-in companion for `buildMiniVillagerFigure` in `rpgBuildings.ts` and
 * `playerBuildingRuntime.ts`, building the villager/worker/patron on the user's
 * saved Standard Humanoid rig with optional seated pose, apron, hat, or feminine dress.
 */
export function instantiateHumanoidMiniFigure(options: {
  profileKeyOrSeed: string;
  customAssets?: CustomAssetMeta[];
  tunicColor?: string;
  hairColor?: string;
  skinColor?: string;
  apronColor?: string;
  hatColor?: string;
  seated?: boolean;
  visualStyle?: VisualStyleId;
  resolution?: number;
}): MiniHumanoidFigureHandle {
  const { doc: baseDoc, versionKey } = resolveSavedStandardHumanoidDoc(options.customAssets);
  const seedKey = options.profileKeyOrSeed.trim().toLowerCase();
  const baseProfile =
    FLOATING_ISLAND_HUMANOID_PROFILES[seedKey] ??
    resolveCastProfileForEntity({
      id: seedKey,
      name: options.profileKeyOrSeed,
      kind: 'npc',
      styleTint: options.tunicColor,
    });

  const mergedProfile: HumanoidCastProfile = {
    ...baseProfile,
    shirtColor: options.tunicColor ?? baseProfile.shirtColor,
    hairColor: options.hairColor ?? baseProfile.hairColor,
    skinColor: options.skinColor ?? baseProfile.skinColor,
    apronColor: options.apronColor ?? baseProfile.apronColor,
    headGear: options.hatColor ? 'adventurerCap' : baseProfile.headGear,
    headGearColor: options.hatColor ?? baseProfile.headGearColor,
  };

  const adapted = adaptHumanoidDocForProfile(baseDoc, mergedProfile);
  const res = options.resolution ?? 28;
  const variantSig = hashString32(
    `${mergedProfile.shirtColor}|${mergedProfile.hairColor}|${mergedProfile.apronColor ?? ''}|${mergedProfile.headGearColor ?? ''}`
  ).toString(36);
  const cacheKey = `miniHum:${versionKey}:${mergedProfile.key}:${variantSig}:res${res}`;

  const customInst = instantiateCharacterDocModel(adapted, cacheKey, {
    scaleAdjust: mergedProfile.heightScale ?? 0.96,
    visualStyle: options.visualStyle,
    resolution: res,
  });
  decorateHumanoidCustomInstance(customInst, adapted, mergedProfile);

  if (options.seated) {
    customInst.setAction('sit', 0);
    customInst.update(0.016, 1);
  } else {
    customInst.setAction('idle', 0);
    customInst.update(0.016, 1);
  }

  const headBone = customInst.modelRoot.getObjectByName('Head');
  const armLBone = customInst.modelRoot.getObjectByName('LeftUpperArm');
  const armRBone = customInst.modelRoot.getObjectByName('RightUpperArm');
  const spineBone = customInst.modelRoot.getObjectByName('Spine');
  const rightHandBone = customInst.modelRoot.getObjectByName('RightHand') ?? null;
  const leftHandBone = customInst.modelRoot.getObjectByName('LeftHand') ?? null;

  const head = new THREE.Group();
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  const torso = new THREE.Group();

  if (headBone) headBone.add(head);
  if (armLBone) armLBone.add(armL);
  if (armRBone) armRBone.add(armR);
  if (spineBone) spineBone.add(torso);

  return {
    root: customInst.group,
    head,
    armL,
    armR,
    torso,
    rightHandBone,
    leftHandBone,
    customInst,
    profile: mergedProfile,
  };
}
