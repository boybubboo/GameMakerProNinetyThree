import type {
  BehaviorCard,
  BuildingMaterialId,
  CottagePieceId,
  EntityKind,
  LevelEntity,
  PlayerBuiltPiece,
  TerrainData,
} from '../types/maker';
import { IslandTerrain, sampleTerrainHeight, uid } from '../utils/terrain';
import { createEntity } from './registries/catalogs';

function makeCard(whenKey: string, actionKeys: string[], detail = ''): BehaviorCard {
  return {
    id: uid(),
    when: { id: uid(), key: whenKey, detail: '' },
    conditions: [],
    actions: actionKeys.map((k) => ({
      id: uid(),
      key: k,
      detail: k === 'say' || k === 'playAnimation' ? detail : '',
    })),
    isOnce: false,
    isEnabled: true,
  };
}

interface PiecePlacementOptions {
  isUpperStory?: boolean;
  scale?: number;
  customDimensions?: { width: number; length: number; height: number };
  variantSeed?: number;
}

/**
 * Generates the complete, handcrafted storybook medieval village of Riverhaven
 * across the central riverside meadows of Floating Island Sanctuary.
 */
export function buildFloatingIslandVillagePieces(terrain: TerrainData): PlayerBuiltPiece[] {
  const pieces: PlayerBuiltPiece[] = [];
  let seq = 1;

  const ground = (x: number, z: number): number => sampleTerrainHeight(terrain, x, z);
  const normDeg = (deg: number): number => ((Math.round(deg) % 360) + 360) % 360;

  const addWorld = (
    pieceId: CottagePieceId,
    material: BuildingMaterialId,
    x: number,
    y: number,
    z: number,
    rotationDeg = 0,
    opts?: PiecePlacementOptions
  ) => {
    const idx = seq++;
    pieces.push({
      id: `rhv_${idx}_${pieceId}`,
      pieceId,
      material,
      stylePackId: 'woodlandCottage',
      worldPos: [
        Math.round(x * 1000) / 1000,
        Math.round(y * 1000) / 1000,
        Math.round(z * 1000) / 1000,
      ],
      rotationDeg: normDeg(rotationDeg),
      scale: opts?.scale ?? 1,
      variantSeed: opts?.variantSeed ?? idx * 17 + 7,
      placedAt: idx,
      ...(opts?.isUpperStory ? { isUpperStory: true } : {}),
      ...(opts?.customDimensions ? { customDimensions: opts.customDimensions } : {}),
    });
  };

  const addGrounded = (
    pieceId: CottagePieceId,
    material: BuildingMaterialId,
    x: number,
    z: number,
    rotationDeg = 0,
    yOffset = 0,
    opts?: PiecePlacementOptions
  ) => {
    addWorld(pieceId, material, x, ground(x, z) + yOffset, z, rotationDeg, opts);
  };

  /**
   * Local-space composer for a multi-piece building anchored at (cx, cz) facing `facingDeg`
   * (where local +Z faces the street / Town Square).
   */
  const makeComposer = (cx: number, cz: number, facingDeg: number, yShift = 0) => {
    const baseY = ground(cx, cz) + yShift;
    const rad = (facingDeg * Math.PI) / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);

    const toWorld = (lx: number, lz: number): [number, number] => [
      cx + lx * cosR + lz * sinR,
      cz - lx * sinR + lz * cosR,
    ];

    const put = (
      lx: number,
      ly: number,
      lz: number,
      localRotDeg: number,
      pieceId: CottagePieceId,
      material: BuildingMaterialId,
      opts?: PiecePlacementOptions
    ) => {
      const [wx, wz] = toWorld(lx, lz);
      addWorld(pieceId, material, wx, baseY + ly, wz, facingDeg + localRotDeg, opts);
    };

    const putGrounded = (
      lx: number,
      lz: number,
      localRotDeg: number,
      pieceId: CottagePieceId,
      material: BuildingMaterialId,
      yOffset = 0,
      opts?: PiecePlacementOptions
    ) => {
      const [wx, wz] = toWorld(lx, lz);
      addGrounded(pieceId, material, wx, wz, facingDeg + localRotDeg, yOffset, opts);
    };

    return { baseY, toWorld, put, putGrounded };
  };

  /**
   * Builds a modular fenced back storage lot behind any shop using rustic split-rail fences.
   */
  const addBackYardFence = (
    c: ReturnType<typeof makeComposer>,
    halfW: number,
    backWallZ: number,
    yardDepth: number
  ) => {
    const backZ = backWallZ - yardDepth;
    // Left & right side fence runs
    c.putGrounded(-halfW, backWallZ - yardDepth * 0.5, 90, 'rusticTimberFence', 'timberPlank');
    c.putGrounded(halfW, backWallZ - yardDepth * 0.5, 90, 'rusticTimberFence', 'timberPlank');
    // Rear fence panels
    if (halfW >= 2.6) {
      c.putGrounded(-1.6, backZ, 0, 'rusticTimberFence', 'timberPlank');
      c.putGrounded(1.6, backZ, 0, 'rusticTimberFence', 'timberPlank');
    } else {
      c.putGrounded(-0.85, backZ, 0, 'rusticTimberFence', 'timberPlank');
      c.putGrounded(1.15, backZ, 0, 'rusticTimberFence', 'timberPlank');
    }
  };

  // =========================================================================
  // 1. GRAND VILLAGE ENTRANCE ARCH, ROADWAY LANTERNS & ROOFED NOTICE BOARD
  // =========================================================================
  addGrounded('villageEntranceArch', 'timberPlank', -40.0, 58.0, 108);
  addGrounded('streetLampPost', 'rustedIron', -43.5, 55.2, 108);
  addGrounded('streetLampPost', 'rustedIron', -42.0, 62.2, 288);
  // Rustic split-rail fencing welcoming visitors along the entry lane
  addGrounded('rusticTimberFence', 'timberPlank', -46.2, 56.6, 18);
  addGrounded('rusticTimberFence', 'timberPlank', -48.6, 57.4, 18);
  addGrounded('rusticTimberFence', 'timberPlank', -44.8, 63.0, 18);
  addGrounded('rusticTimberFence', 'timberPlank', -47.2, 63.8, 18);
  addGrounded('wildflowerBed', 'mossyThatch', -38.8, 54.4, 18);
  addGrounded('wildflowerBed', 'mossyThatch', -38.0, 61.8, 198);

  // Roofed Town Notice Board at the west entrance to the Square
  addGrounded('roofedNoticeBoard', 'cedarShingle', -27.2, 55.2, -74);
  addGrounded('streetLampPost', 'rustedIron', -25.4, 57.4, 145);

  // =========================================================================
  // 2. TOWN SQUARE — STONE FOUNTAIN, GREAT OAK, BENCHES, 4 MARKET CARTS
  // =========================================================================
  addGrounded('townSquareFountain', 'hewnStone', -10.0, 54.0, 0);
  // Benches ringing the stone fountain
  addGrounded('gardenBench', 'timberPlank', -10.0, 58.2, 180);
  addGrounded('gardenBench', 'timberPlank', -10.0, 49.8, 0);
  addGrounded('gardenBench', 'timberPlank', -5.7, 54.0, -90);
  addGrounded('gardenBench', 'timberPlank', -14.3, 54.0, 90);

  // Great Oak Tree gathering spot on the west edge of the Square
  addGrounded('greatVillageOak', 'roundLogs', -18.2, 49.6, 24);
  addGrounded('gardenBench', 'timberPlank', -15.4, 50.8, -58);
  addGrounded('gardenBench', 'timberPlank', -19.2, 53.0, 22);

  // 4 Distinct Covered Market Carts (Fruit, Vegetables, Fish, Meat)
  addGrounded('coveredMarketCart', 'clayTile', -15.4, 58.0, 152, 0, { variantSeed: 0 });
  addGrounded('coveredMarketCart', 'mossyThatch', -5.2, 59.4, -148, 0, { variantSeed: 1 });
  addGrounded('coveredMarketCart', 'blueScallopSlate', -4.8, 48.2, -32, 0, { variantSeed: 2 });
  addGrounded('coveredMarketCart', 'thatchedStraw', -13.6, 46.2, 26, 0, { variantSeed: 3 });

  // Distressed Cobblestone Footpaths & Street Lanterns throughout the Square & main lanes
  const cobbleTiles: [number, number, number][] = [
    [-34.0, 56.8, 12],
    [-31.2, 56.3, 8],
    [-23.2, 55.6, 6],
    [-19.8, 55.2, 4],
    [-16.8, 54.6, 0],
    [-10.0, 61.2, 0],
    [-10.0, 46.4, 0],
    [-2.4, 54.0, 90],
    [1.6, 52.8, 76],
    [5.2, 50.6, 64],
    [8.2, 47.6, 48],
    [-10.8, 42.6, 6],
    [-16.4, 60.8, 34],
    [-2.2, 62.6, 12],
    [6.8, 61.6, -24],
    [23.4, 29.8, -40],
    [25.6, 26.8, -32],
  ];
  for (const [cx, cz, rot] of cobbleTiles) {
    addGrounded('cobbleRoadPatch', 'randomCobble', cx, cz, rot);
  }

  const squareLanterns: [number, number, number][] = [
    [-19.5, 58.2, 45],
    [-1.4, 58.8, -135],
    [-1.6, 48.6, -45],
    [-14.6, 43.2, 20],
    [6.6, 49.4, -40],
    [9.4, 42.4, -42],
    [22.4, 34.4, 138],
    [23.2, 27.6, 45],
    [-25.5, 47.6, 15],
    [-19.2, 24.4, 150],
  ];
  for (const [lx, lz, rot] of squareLanterns) {
    addGrounded('streetLampPost', 'rustedIron', lx, lz, rot);
  }

  // =========================================================================
  // 3. THE GOLDEN TANKARD TAVERN (-21, 70) — UNIQUE JETTED 2-STORY INN + HITCHING AREA
  // =========================================================================
  {
    const t = makeComposer(-21.0, 70.0, 148);
    // 6m × 4m Fieldstone plinth floor
    for (const fx of [-2, 0, 2]) {
      for (const fz of [-1, 1]) {
        t.put(fx, 0, fz, 0, 'cottageFoundation', 'mossyFieldstone');
      }
    }
    const wallY = 0.36;
    // Ground-story walls: mossy stone lower corners & warm plaster crossbeams
    t.put(-2, wallY, 2, 0, 'pictureBayWindowWall', 'wattlePlaster');
    t.put(0, wallY, 2, 0, 'archedDoorway', 'mossyFieldstone');
    t.put(2, wallY, 2, 0, 'shutteredWindowWall', 'wattlePlaster');
    t.put(-2, wallY, -2, 180, 'crossbeamTimberWall', 'mossyFieldstone');
    t.put(0, wallY, -2, 180, 'crossbeamTimberWall', 'wattlePlaster');
    t.put(2, wallY, -2, 180, 'archedWindowWall', 'wattlePlaster');
    t.put(-3, wallY, -1, 270, 'crossbeamTimberWall', 'mossyFieldstone');
    t.put(-3, wallY, 1, 270, 'shutteredWindowWall', 'wattlePlaster');
    t.put(3, wallY, -1, 90, 'crossbeamTimberWall', 'mossyFieldstone');
    t.put(3, wallY, 1, 90, 'roundWindowWall', 'wattlePlaster');

    // Signature overhanging jetted medieval second story on carved corbels!
    const upperY = wallY + 2.18;
    t.put(-2, upperY, 2, 0, 'jettedUpperWall', 'wattlePlaster', { isUpperStory: true });
    t.put(0, upperY, 2, 0, 'cottageLoftWindow', 'wattlePlaster', { isUpperStory: true });
    t.put(0, upperY + 1.1, 2, 0, 'cottageHalfWall', 'wattlePlaster', { isUpperStory: true });
    t.put(2, upperY, 2, 0, 'jettedUpperWall', 'wattlePlaster', { isUpperStory: true });
    t.put(-2, upperY, -2, 180, 'crossbeamTimberWall', 'wattlePlaster', { isUpperStory: true });
    t.put(0, upperY, -2, 180, 'archedWindowWall', 'wattlePlaster', { isUpperStory: true });
    t.put(2, upperY, -2, 180, 'crossbeamTimberWall', 'wattlePlaster', { isUpperStory: true });
    t.put(-3, upperY, -1, 270, 'crossbeamTimberWall', 'wattlePlaster', { isUpperStory: true });
    t.put(-3, upperY, 1, 270, 'archedWindowWall', 'wattlePlaster', { isUpperStory: true });
    t.put(3, upperY, -1, 90, 'crossbeamTimberWall', 'wattlePlaster', { isUpperStory: true });
    t.put(3, upperY, 1, 90, 'archedWindowWall', 'wattlePlaster', { isUpperStory: true });

    // Steep blue-slate roof with twin eyebrow dormers, central front gable & smoking chimney
    const roofY = upperY + 2.15;
    t.put(0, roofY, 0, 90, 'scallopedSlateRoof', 'blueScallopSlate', {
      customDimensions: { width: 5.2, length: 6.9, height: 2.1 },
    });
    t.put(0, roofY + 0.08, 2.12, 0, 'cottageGable', 'wattlePlaster', {
      customDimensions: { width: 2.35, length: 2.6, height: 1.75 },
    });
    t.put(-2.0, roofY + 0.45, 1.55, 0, 'eyebrowDormer', 'blueScallopSlate');
    t.put(2.0, roofY + 0.45, 1.55, 0, 'eyebrowDormer', 'blueScallopSlate');
    t.put(-2.2, roofY + 0.35, -1.25, 0, 'stoneChimney', 'mossyFieldstone');

    // Wide Tavern Front Veranda Porch, Lanterns, Flowers & Embossed Ale Tankard Sign
    t.put(0, 0, 3.05, 0, 'timberPorchShelter', 'blueScallopSlate');
    t.put(0, 0, 2.75, 0, 'stonePorchSteps', 'mossyFieldstone');
    t.put(-2.6, 0, 3.05, 0, 'timberBeamPost', 'timberPlank');
    t.put(2.6, 0, 3.05, 0, 'timberBeamPost', 'timberPlank');
    t.put(-1.12, wallY + 1.85, 2.32, 0, 'cottageLantern', 'rustedIron');
    t.put(1.12, wallY + 1.85, 2.32, 0, 'cottageLantern', 'rustedIron');
    t.put(2.92, wallY + 1.92, 2.52, 0, 'signTavern', 'timberPlank');
    t.put(-2.0, wallY + 0.72, 2.48, 0, 'windowFlowerBox', 'timberPlank');
    t.put(2.0, wallY + 0.72, 2.42, 0, 'windowFlowerBox', 'timberPlank');
    t.put(-3.24, wallY + 0.25, 0.0, 270, 'climbingIvyDrape', 'mossyThatch');
    t.putGrounded(-2.3, 3.55, 0, 'gardenBench', 'timberPlank');
    t.putGrounded(2.3, 3.55, 0, 'gardenBench', 'timberPlank');

    // Warm Stocked Tavern Interior
    t.put(1.65, wallY, -1.15, 0, 'tavernBarCounter', 'timberPlank');
    t.put(-2.15, wallY, -1.25, 0, 'stoneHearth', 'mossyFieldstone');
    t.put(-1.6, wallY, 0.55, 0, 'cottageTable', 'timberPlank');
    t.put(1.4, wallY, 0.65, 90, 'cottageTable', 'timberPlank');
    t.put(0, wallY, 0.2, 0, 'wovenRug', 'clayTile');

    // Back Yard Storage Lot
    addBackYardFence(t, 2.8, -2.2, 3.2);
    t.putGrounded(-1.6, -3.6, 15, 'bookshelf', 'timberPlank');
    t.putGrounded(1.2, -3.8, 0, 'gardenBench', 'timberPlank');
  }

  // Wooden Hitching Area with water trough & hay right in front of the Tavern (horses spawn alongside!)
  addGrounded('horseHitchingArea', 'timberPlank', -16.6, 62.6, 148);

  // =========================================================================
  // 4. IRONHEARTH BLACKSMITH (-11, 36) — RAISED TIMBER PLATFORM, FORGE & BELLOWS
  // =========================================================================
  {
    const b = makeComposer(-11.0, 36.0, 0);
    // Walkable raised wooden platform with front 3-step stairs, heavy corner posts & shingle shelter roof
    b.put(0, 0, 0, 0, 'blacksmithPlatform', 'cedarShingle');
    const deckY = 0.54;
    // Brick smelter, glowing coal forge, animated bellows, iron anvil & oversized hammer
    b.put(-0.85, deckY, -0.95, 18, 'blacksmithForge', 'masonryBrick');
    // Weapon & tool racks flanking the forge deck
    b.put(1.75, deckY, -0.85, -32, 'weaponToolRack', 'timberPlank');
    b.put(-1.88, deckY, 0.85, 82, 'weaponToolRack', 'timberPlank');
    // Embossed Blacksmith Guild Sign mounted on a stout front oak post
    b.putGrounded(2.75, 2.55, 0, 'timberBeamPost', 'timberPlank');
    b.put(2.75, 2.02, 3.05, 0, 'signBlacksmith', 'timberPlank');
    // Quench well & firewood/ore back yard behind the forge
    b.putGrounded(-3.55, 1.5, 25, 'stoneWell', 'mossyFieldstone');
    b.putGrounded(3.4, 1.1, -20, 'cottageTable', 'timberPlank');
    addBackYardFence(b, 2.7, -2.5, 3.0);
  }

  // =========================================================================
  // 5. HONEYCRUST BAKERY (-2, 70) — DOMED BRICK OVEN & FRONT BREAD DISPLAY
  // =========================================================================
  {
    const bk = makeComposer(-2.0, 70.0, 180);
    for (const fx of [-2, 0, 2]) {
      for (const fz of [-1, 1]) {
        bk.put(fx, 0, fz, 0, 'cottageFoundation', 'mossyFieldstone');
      }
    }
    const wallY = 0.36;
    bk.put(-2, wallY, 2, 0, 'pictureBayWindowWall', 'wattlePlaster');
    bk.put(0, wallY, 2, 0, 'hobbitDoor', 'mossyFieldstone');
    bk.put(2, wallY, 2, 0, 'shutteredWindowWall', 'wattlePlaster');
    bk.put(-2, wallY, -2, 180, 'crossbeamTimberWall', 'masonryBrick');
    bk.put(0, wallY, -2, 180, 'crossbeamTimberWall', 'wattlePlaster');
    bk.put(2, wallY, -2, 180, 'archedWindowWall', 'wattlePlaster');
    bk.put(-3, wallY, -1, 270, 'crossbeamTimberWall', 'wattlePlaster');
    bk.put(-3, wallY, 1, 270, 'roundWindowWall', 'wattlePlaster');
    bk.put(3, wallY, -1, 90, 'crossbeamTimberWall', 'wattlePlaster');
    bk.put(3, wallY, 1, 90, 'shutteredWindowWall', 'wattlePlaster');

    // Warm golden-straw thatch roof with street-facing gable, pitched dormer & smoking oven chimney
    const roofY = wallY + 2.15;
    bk.put(0, roofY, 0, 0, 'mossyThatchRoof', 'thatchedStraw', {
      customDimensions: { width: 6.8, length: 4.9, height: 2.05 },
    });
    bk.put(-1.75, roofY + 0.42, 0.25, 270, 'roofGableWindow', 'thatchedStraw');
    bk.put(1.85, roofY + 0.25, -1.1, 0, 'stoneChimney', 'masonryBrick');

    // Front Porch, Outdoor Bread & Pastry Display, Lanterns & Embossed Bread Sign
    bk.put(0, 0, 3.0, 0, 'timberPorchShelter', 'thatchedStraw');
    bk.put(0, 0, 2.7, 0, 'stonePorchSteps', 'mossyFieldstone');
    bk.putGrounded(-2.1, 3.05, 8, 'bakeryDisplayRack', 'timberPlank');
    bk.put(2.85, wallY + 1.78, 2.48, 0, 'signBakery', 'timberPlank');
    bk.put(-1.12, wallY + 1.82, 2.32, 0, 'cottageLantern', 'rustedIron');
    bk.put(1.12, wallY + 1.82, 2.32, 0, 'cottageLantern', 'rustedIron');
    bk.put(2.0, wallY + 0.72, 2.42, 0, 'windowFlowerBox', 'timberPlank');
    bk.putGrounded(2.2, 3.45, 0, 'wildflowerBed', 'mossyThatch');

    // Stocked Bakery Interior
    bk.put(1.75, wallY, -1.1, -18, 'bakeryBrickOven', 'masonryBrick');
    bk.put(-1.8, wallY, -1.1, 14, 'bakeryDisplayRack', 'timberPlank');
    bk.put(-1.35, wallY, 0.6, 0, 'cottageTable', 'timberPlank');
    bk.put(0, wallY, 0.25, 0, 'wovenRug', 'thatchedStraw');
    addBackYardFence(bk, 2.8, -2.2, 2.8);
  }

  // =========================================================================
  // 6. RIVERHAVEN TOWN BANK (15, 68) — CUT-STONE ASHLAR GUILD HALL & VAULT
  // =========================================================================
  {
    const bn = makeComposer(15.0, 68.0, -142);
    for (const fx of [-2, 0, 2]) {
      for (const fz of [-1, 1]) {
        bn.put(fx, 0, fz, 0, 'cottageFoundation', 'squareFlagstone');
      }
    }
    const wallY = 0.36;
    bn.put(-2, wallY, 2, 0, 'ashlarBankWall', 'hewnStone');
    bn.put(0, wallY, 2, 0, 'archedDoorway', 'hewnStone');
    bn.put(2, wallY, 2, 0, 'ashlarBankWall', 'hewnStone');
    bn.put(-2, wallY, -2, 180, 'ashlarBankWall', 'hewnStone');
    bn.put(0, wallY, -2, 180, 'ashlarBankWall', 'sandstone');
    bn.put(2, wallY, -2, 180, 'ashlarBankWall', 'hewnStone');
    bn.put(-3, wallY, -1, 270, 'ashlarBankWall', 'hewnStone');
    bn.put(-3, wallY, 1, 270, 'roundWindowWall', 'sandstone');
    bn.put(3, wallY, -1, 90, 'ashlarBankWall', 'hewnStone');
    bn.put(3, wallY, 1, 90, 'shutteredWindowWall', 'sandstone');

    // Upper stately clerestory knee-wall for grand bank height
    const kneeY = wallY + 2.22;
    bn.put(-2, kneeY, 2, 0, 'cottageLoftWindow', 'sandstone', { isUpperStory: true });
    bn.put(0, kneeY, 2, 0, 'cottageHalfWall', 'hewnStone', { isUpperStory: true });
    bn.put(2, kneeY, 2, 0, 'cottageLoftWindow', 'sandstone', { isUpperStory: true });
    bn.put(-2, kneeY, -2, 180, 'cottageHalfWall', 'hewnStone', { isUpperStory: true });
    bn.put(0, kneeY, -2, 180, 'cottageHalfWall', 'hewnStone', { isUpperStory: true });
    bn.put(2, kneeY, -2, 180, 'cottageHalfWall', 'hewnStone', { isUpperStory: true });
    bn.put(-3, kneeY, -1, 270, 'cottageHalfWall', 'hewnStone', { isUpperStory: true });
    bn.put(-3, kneeY, 1, 270, 'cottageHalfWall', 'hewnStone', { isUpperStory: true });
    bn.put(3, kneeY, -1, 90, 'cottageHalfWall', 'hewnStone', { isUpperStory: true });
    bn.put(3, kneeY, 1, 90, 'cottageHalfWall', 'hewnStone', { isUpperStory: true });

    const roofY = kneeY + 1.08;
    bn.put(0, roofY, 0, 90, 'scallopedSlateRoof', 'crackedSlate', {
      customDimensions: { width: 5.0, length: 6.8, height: 1.9 },
    });
    bn.put(0, roofY + 0.45, 1.48, 0, 'eyebrowDormer', 'crackedSlate');
    bn.put(2.0, roofY + 0.25, -1.0, 0, 'stoneChimney', 'hewnStone');

    // Bank Front Steps, Flanking Street Lamps & Embossed Gold Key Sign
    bn.put(0, 0, 2.72, 0, 'stonePorchSteps', 'squareFlagstone');
    bn.put(-1.2, wallY + 1.95, 2.34, 0, 'cottageLantern', 'rustedIron');
    bn.put(1.2, wallY + 1.95, 2.34, 0, 'cottageLantern', 'rustedIron');
    bn.put(-2.85, wallY + 1.92, 2.48, 0, 'signBank', 'timberPlank');
    bn.putGrounded(-2.35, 3.25, 0, 'streetLampPost', 'rustedIron');
    bn.putGrounded(2.35, 3.25, 0, 'streetLampPost', 'rustedIron');

    // Bank Interior: Barred Teller Counter, Vault Strongboxes & Ledger Bookshelves
    bn.put(0, wallY, -1.1, 0, 'bankTellerCounter', 'hewnStone');
    bn.put(-2.2, wallY, -1.0, 45, 'bookshelf', 'timberPlank');
    bn.put(2.2, wallY, -1.0, -45, 'bookshelf', 'timberPlank');
    bn.put(0, wallY, 0.55, 0, 'wovenRug', 'blueScallopSlate');
    addBackYardFence(bn, 2.8, -2.2, 2.8);
  }

  // =========================================================================
  // 7. CROSSROADS MERCANTILE STORE (12, 56) — GENERAL GOODS, SCALES & CRATES
  // =========================================================================
  {
    const m = makeComposer(12.0, 56.0, -110);
    for (const fx of [-2, 0, 2]) {
      for (const fz of [-1, 1]) {
        m.put(fx, 0, fz, 0, 'cottageFoundation', 'randomCobble');
      }
    }
    const wallY = 0.36;
    m.put(-2, wallY, 2, 0, 'pictureBayWindowWall', 'wattlePlaster');
    m.put(0, wallY, 2, 0, 'archedDoorway', 'timberPlank');
    m.put(2, wallY, 2, 0, 'shutteredWindowWall', 'wattlePlaster');
    m.put(-2, wallY, -2, 180, 'crossbeamTimberWall', 'wattlePlaster');
    m.put(0, wallY, -2, 180, 'crossbeamTimberWall', 'wattlePlaster');
    m.put(2, wallY, -2, 180, 'archedWindowWall', 'wattlePlaster');
    m.put(-3, wallY, -1, 270, 'crossbeamTimberWall', 'wattlePlaster');
    m.put(-3, wallY, 1, 270, 'shutteredWindowWall', 'wattlePlaster');
    m.put(3, wallY, -1, 90, 'crossbeamTimberWall', 'wattlePlaster');
    m.put(3, wallY, 1, 90, 'crossbeamTimberWall', 'wattlePlaster');

    // Warm terracotta clay-tile roof with gable end & attic dormer
    const roofY = wallY + 2.15;
    m.put(0, roofY, 0, 0, 'scallopedSlateRoof', 'clayTile', {
      customDimensions: { width: 6.7, length: 4.8, height: 1.85 },
    });
    m.put(1.75, roofY + 0.42, 0.2, 90, 'roofGableWindow', 'clayTile');
    m.put(-1.9, roofY + 0.2, -1.1, 0, 'stoneChimney', 'mossyFieldstone');

    // Front Porch, Outdoor Trade Goods Display & Embossed Merchant Scales Sign
    m.put(0, 0, 3.0, 0, 'timberPorchShelter', 'clayTile');
    m.put(0, 0, 2.7, 0, 'stonePorchSteps', 'randomCobble');
    m.putGrounded(2.15, 3.05, -10, 'mercantileCounter', 'timberPlank');
    m.putGrounded(-2.2, 3.05, 12, 'greengrocerProduceStall', 'timberPlank');
    m.put(-2.85, wallY + 1.78, 2.48, 0, 'signMercantile', 'timberPlank');
    m.put(-1.12, wallY + 1.82, 2.32, 0, 'cottageLantern', 'rustedIron');
    m.put(1.12, wallY + 1.82, 2.32, 0, 'cottageLantern', 'rustedIron');
    m.put(2.0, wallY + 0.72, 2.42, 0, 'windowFlowerBox', 'timberPlank');

    // Stocked General Store Interior
    m.put(0.1, wallY, -1.1, 0, 'mercantileCounter', 'timberPlank');
    m.put(-2.15, wallY, -1.1, 20, 'bookshelf', 'timberPlank');
    m.put(2.15, wallY, -0.8, -90, 'bookshelf', 'timberPlank');
    m.put(0, wallY, 0.45, 0, 'wovenRug', 'thatchedStraw');
    addBackYardFence(m, 2.8, -2.2, 2.8);
  }

  // =========================================================================
  // 8. ELDERBERRY APOTHECARY & HERBALIST (4, 46) — TURRET, HERBS & POTIONS
  // =========================================================================
  {
    const ap = makeComposer(4.0, 46.0, -126);
    for (const fx of [-1, 1]) {
      for (const fz of [-1, 1]) {
        ap.put(fx, 0, fz, 0, 'cottageFoundation', 'mossyFieldstone');
      }
    }
    const wallY = 0.36;
    ap.put(-1, wallY, 2, 0, 'hobbitDoor', 'mossyFieldstone');
    ap.put(1, wallY, 2, 0, 'pictureBayWindowWall', 'wattlePlaster');
    ap.put(-1, wallY, -2, 180, 'crossbeamTimberWall', 'wattlePlaster');
    ap.put(1, wallY, -2, 180, 'roundWindowWall', 'wattlePlaster');
    ap.put(-2, wallY, -1, 270, 'crossbeamTimberWall', 'wattlePlaster');
    ap.put(-2, wallY, 1, 270, 'shutteredWindowWall', 'wattlePlaster');
    ap.put(2, wallY, -1, 90, 'crossbeamTimberWall', 'wattlePlaster');
    ap.put(2, wallY, 1, 90, 'roundWindowWall', 'wattlePlaster');

    // Storybook Mossy Thatch Roof + Attached Round Herb Turret Tower with Pointed Spire!
    const roofY = wallY + 2.15;
    ap.put(0, roofY, 0, 90, 'mossyThatchRoof', 'mossyThatch', {
      customDimensions: { width: 4.8, length: 4.8, height: 1.82 },
    });
    ap.put(2.25, 0, 1.55, 25, 'cottageTurret', 'wattlePlaster');
    ap.put(2.25, 3.05, 1.55, 25, 'conicalTurretRoof', 'mossyThatch');
    ap.put(-1.2, roofY + 0.22, -1.0, 0, 'stoneChimney', 'mossyFieldstone');

    // Hanging Dried Herb Bundles out front & eaves + Herb Planters + Embossed Potion Sign
    ap.put(-1.0, 0, 2.7, 0, 'stonePorchSteps', 'mossyFieldstone');
    ap.put(-1.0, 0, 3.0, 0, 'timberPorchShelter', 'mossyThatch');
    ap.put(1.0, wallY + 1.88, 2.52, 0, 'hangingHerbBundles', 'timberPlank');
    ap.put(-1.0, wallY + 2.02, 3.35, 0, 'hangingHerbBundles', 'timberPlank');
    ap.put(-2.02, wallY + 1.78, 2.48, 0, 'signApothecary', 'timberPlank');
    ap.put(-1.95, wallY + 1.78, 2.28, 0, 'cottageLantern', 'rustedIron');
    ap.put(-2.22, wallY + 0.25, -0.4, 270, 'climbingIvyDrape', 'mossyThatch');
    ap.putGrounded(1.05, 3.15, 0, 'wildflowerBed', 'mossyThatch');
    ap.putGrounded(-2.45, 2.7, 15, 'wildflowerBed', 'mossyThatch');

    // Glowing Apothecary Interior: Potion Racks, Overhead Herb Drying Beam & Work Table
    ap.put(-1.1, wallY, -1.2, 0, 'apothecaryPotionShelf', 'timberPlank');
    ap.put(1.1, wallY, -1.1, -24, 'apothecaryPotionShelf', 'timberPlank');
    ap.put(0, wallY + 1.72, 0.2, 0, 'hangingHerbBundles', 'timberPlank');
    ap.put(0.8, wallY, 0.65, 90, 'cottageTable', 'timberPlank');
    ap.put(0, wallY, 0.25, 0, 'wovenRug', 'mossyThatch');
    addBackYardFence(ap, 2.2, -2.2, 2.6);
  }

  // =========================================================================
  // 9. MEADOWSWEET GREENGROCER (-25, 39) — OUTDOOR & INDOOR FRUIT & VEGGIE STALLS
  // =========================================================================
  {
    const gg = makeComposer(-25.0, 39.0, 42);
    for (const fx of [-2, 0, 2]) {
      for (const fz of [-1, 1]) {
        gg.put(fx, 0, fz, 0, 'cottageFoundation', 'mossyFieldstone');
      }
    }
    const wallY = 0.36;
    gg.put(-2, wallY, 2, 0, 'pictureBayWindowWall', 'agedWhitewash');
    gg.put(0, wallY, 2, 0, 'archedDoorway', 'mossyFieldstone');
    gg.put(2, wallY, 2, 0, 'shutteredWindowWall', 'agedWhitewash');
    gg.put(-2, wallY, -2, 180, 'crossbeamTimberWall', 'agedWhitewash');
    gg.put(0, wallY, -2, 180, 'crossbeamTimberWall', 'agedWhitewash');
    gg.put(2, wallY, -2, 180, 'archedWindowWall', 'agedWhitewash');
    gg.put(-3, wallY, -1, 270, 'crossbeamTimberWall', 'agedWhitewash');
    gg.put(-3, wallY, 1, 270, 'shutteredWindowWall', 'agedWhitewash');
    gg.put(3, wallY, -1, 90, 'crossbeamTimberWall', 'agedWhitewash');
    gg.put(3, wallY, 1, 90, 'roundWindowWall', 'agedWhitewash');

    // Weathered Cedar-Shingle Roof with Eyebrow Dormer & Chimney
    const roofY = wallY + 2.15;
    gg.put(0, roofY, 0, 90, 'scallopedSlateRoof', 'cedarShingle', {
      customDimensions: { width: 4.9, length: 6.7, height: 1.78 },
    });
    gg.put(-1.8, roofY + 0.42, 1.38, 0, 'eyebrowDormer', 'cedarShingle');
    gg.put(1.9, roofY + 0.25, -1.0, 0, 'stoneChimney', 'mossyFieldstone');

    // Abundant Outdoor Fruit & Vegetable Displays right out front!
    gg.put(0, 0, 3.0, 0, 'timberPorchShelter', 'cedarShingle');
    gg.put(0, 0, 2.7, 0, 'stonePorchSteps', 'mossyFieldstone');
    gg.putGrounded(-2.1, 3.12, 10, 'greengrocerProduceStall', 'timberPlank');
    gg.putGrounded(2.1, 3.12, -10, 'greengrocerProduceStall', 'timberPlank');
    gg.put(2.85, wallY + 1.78, 2.48, 0, 'signGreengrocer', 'timberPlank');
    gg.put(-1.12, wallY + 1.82, 2.32, 0, 'cottageLantern', 'rustedIron');
    gg.put(1.12, wallY + 1.82, 2.32, 0, 'cottageLantern', 'rustedIron');
    gg.put(-2.0, wallY + 0.72, 2.48, 0, 'windowFlowerBox', 'timberPlank');
    gg.put(2.0, wallY + 0.72, 2.42, 0, 'windowFlowerBox', 'timberPlank');

    // Stocked Indoor Produce Shop
    gg.put(-1.8, wallY, -1.05, 0, 'greengrocerProduceStall', 'timberPlank');
    gg.put(1.8, wallY, -1.05, 0, 'greengrocerProduceStall', 'timberPlank');
    gg.put(0, wallY, -1.15, 0, 'mercantileCounter', 'timberPlank');
    gg.put(0, wallY, 0.55, 0, 'wovenRug', 'thatchedStraw');
    addBackYardFence(gg, 2.8, -2.2, 2.8);
    gg.putGrounded(0, -3.5, 0, 'wildflowerBed', 'mossyThatch');
  }

  // =========================================================================
  // 10. CLEAVER & HEARTH BUTCHER (-33, 52) — CHOPPING BLOCK & SMOKEHOUSE
  // =========================================================================
  {
    const bu = makeComposer(-33.0, 52.0, 82);
    for (const fx of [-1, 1]) {
      for (const fz of [-1, 1]) {
        bu.put(fx, 0, fz, 0, 'cottageFoundation', 'randomCobble');
      }
    }
    const wallY = 0.36;
    bu.put(-1, wallY, 2, 0, 'archedDoorway', 'masonryBrick');
    bu.put(1, wallY, 2, 0, 'shutteredWindowWall', 'wattlePlaster');
    bu.put(-1, wallY, -2, 180, 'crossbeamTimberWall', 'masonryBrick');
    bu.put(1, wallY, -2, 180, 'crossbeamTimberWall', 'wattlePlaster');
    bu.put(-2, wallY, -1, 270, 'crossbeamTimberWall', 'masonryBrick');
    bu.put(-2, wallY, 1, 270, 'archedWindowWall', 'wattlePlaster');
    bu.put(2, wallY, -1, 90, 'crossbeamTimberWall', 'wattlePlaster');
    bu.put(2, wallY, 1, 90, 'shutteredWindowWall', 'wattlePlaster');

    const roofY = wallY + 2.15;
    bu.put(0, roofY, 0, 0, 'scallopedSlateRoof', 'woodShingle', {
      customDimensions: { width: 4.8, length: 4.8, height: 1.88 },
    });
    bu.put(-1.1, roofY + 0.25, -1.0, 0, 'stoneChimney', 'masonryBrick');

    // Front Porch, Outdoor Cured Meats Block, Lantern & Embossed Cleaver Sign
    bu.put(-1.0, 0, 2.95, 0, 'timberPorchShelter', 'woodShingle');
    bu.put(-1.0, 0, 2.7, 0, 'stonePorchSteps', 'randomCobble');
    bu.putGrounded(1.25, 3.05, -8, 'butcherCounterBlock', 'timberPlank');
    bu.put(2.02, wallY + 1.78, 2.48, 0, 'signButcher', 'timberPlank');
    bu.put(0.15, wallY + 1.82, 2.32, 0, 'cottageLantern', 'rustedIron');
    bu.put(1.0, wallY + 0.72, 2.42, 0, 'windowFlowerBox', 'timberPlank');

    // Stocked Butcher Interior
    bu.put(0.85, wallY, -1.05, -15, 'butcherCounterBlock', 'timberPlank');
    bu.put(-1.1, wallY, -1.15, 0, 'stoneHearth', 'masonryBrick');
    bu.put(0.8, wallY, 0.55, 90, 'cottageTable', 'timberPlank');
    addBackYardFence(bu, 2.2, -2.2, 2.6);
  }

  // =========================================================================
  // 11. RIVERSIDE WATERMILL (-1.5, 36.5) & TALL GRAIN SILO (-6.6, 40.2)
  // =========================================================================
  {
    const wm = makeComposer(-1.5, 36.5, -26);
    for (const fx of [-1, 1]) {
      for (const fz of [-1, 1]) {
        wm.put(fx, 0, fz, 0, 'cottageFoundation', 'mossyFieldstone');
      }
    }
    const wallY = 0.36;
    wm.put(-1, wallY, 2, 0, 'archedDoorway', 'mossyFieldstone');
    wm.put(1, wallY, 2, 0, 'roundWindowWall', 'wattlePlaster');
    wm.put(-1, wallY, -2, 180, 'crossbeamTimberWall', 'mossyFieldstone');
    wm.put(1, wallY, -2, 180, 'crossbeamTimberWall', 'mossyFieldstone');
    wm.put(-2, wallY, -1, 270, 'crossbeamTimberWall', 'wattlePlaster');
    wm.put(-2, wallY, 1, 270, 'shutteredWindowWall', 'wattlePlaster');
    wm.put(2, wallY, -1, 90, 'crossbeamTimberWall', 'mossyFieldstone');
    wm.put(2, wallY, 1, 90, 'archedWindowWall', 'wattlePlaster');

    const roofY = wallY + 2.15;
    wm.put(0, roofY, 0, 0, 'scallopedSlateRoof', 'cedarShingle', {
      customDimensions: { width: 4.85, length: 4.8, height: 1.9 },
    });
    wm.put(-1.1, roofY + 0.25, 0.6, 0, 'stoneChimney', 'mossyFieldstone');
    wm.put(-1.0, 0, 2.7, 0, 'stonePorchSteps', 'mossyFieldstone');
    wm.put(-1.85, wallY + 1.82, 2.32, 0, 'cottageLantern', 'rustedIron');
    wm.put(0.4, wallY, -0.9, 0, 'mercantileCounter', 'timberPlank');
    wm.put(-0.9, wallY, 0.4, 0, 'cottageTable', 'timberPlank');

    // Turning Overshot Waterwheel mounted on the river-facing back flank (-Z points NE toward IslandRiver!)
    wm.put(0.1, 0.25, -2.95, 90, 'watermillWheel', 'timberPlank');
  }
  // Tall Cylindrical Stone & Plaster Grain Silo beside the Watermill on dry ground
  addGrounded('grainSilo', 'wattlePlaster', -6.6, 40.2, 162);

  // =========================================================================
  // 12. LUMBER MILL & CHOPPING YARD (-36, 26)
  // =========================================================================
  {
    const lm = makeComposer(-36.0, 26.0, 48);
    // Open Timber Sawmill Shed (4 heavy posts + pitched cedar shingle roof)
    lm.put(-2.0, 0, -1.6, 0, 'timberBeamPost', 'roundLogs');
    lm.put(2.0, 0, -1.6, 0, 'timberBeamPost', 'roundLogs');
    lm.put(-2.0, 0, 1.6, 0, 'timberBeamPost', 'roundLogs');
    lm.put(2.0, 0, 1.6, 0, 'timberBeamPost', 'roundLogs');
    lm.put(0, 2.2, 0, 90, 'scallopedSlateRoof', 'cedarShingle', {
      customDimensions: { width: 4.2, length: 5.0, height: 1.45 },
    });
    // Stacked Sawn Planks, Timber Sawhorses & Felled Log Piles
    lm.putGrounded(0, 0.0, 0, 'lumberSawmillYard', 'roundLogs');
    lm.putGrounded(-4.2, 1.2, 28, 'lumberSawmillYard', 'timberPlank');
    lm.putGrounded(3.6, -0.8, -18, 'streetLampPost', 'rustedIron');
    // Rustic Split-Rail Timber Yard Border
    lm.putGrounded(-2.8, -3.2, 0, 'rusticTimberFence', 'roundLogs');
    lm.putGrounded(0.0, -3.2, 0, 'rusticTimberFence', 'roundLogs');
    lm.putGrounded(2.8, -3.2, 0, 'rusticTimberFence', 'roundLogs');
    lm.putGrounded(-4.6, -1.8, 90, 'rusticTimberFence', 'roundLogs');
  }

  // =========================================================================
  // 13. RIVERSIDE BOATHOUSE (-18, 14.5) & WEATHERED RIVER DOCK (-14.2, 10.4)
  // =========================================================================
  {
    const bh = makeComposer(-18.0, 14.5, 148);
    for (const fx of [-1, 1]) {
      for (const fz of [-1, 1]) {
        bh.put(fx, 0, fz, 0, 'cottageFoundation', 'weatheredSlats');
      }
    }
    const wallY = 0.36;
    // Open river-facing slip (+Z points toward IslandRiver!) with side walls & solid back wall
    bh.put(-2, wallY, -1, 270, 'crossbeamTimberWall', 'weatheredSlats');
    bh.put(-2, wallY, 1, 270, 'archedWindowWall', 'weatheredSlats');
    bh.put(2, wallY, -1, 90, 'crossbeamTimberWall', 'weatheredSlats');
    bh.put(2, wallY, 1, 90, 'shutteredWindowWall', 'weatheredSlats');
    bh.put(-1, wallY, -2, 180, 'crossbeamTimberWall', 'weatheredSlats');
    bh.put(1, wallY, -2, 180, 'archedDoorway', 'weatheredSlats');
    bh.put(-1.95, wallY, 1.95, 0, 'timberBeamPost', 'timberPlank');
    bh.put(1.95, wallY, 1.95, 0, 'timberBeamPost', 'timberPlank');

    const roofY = wallY + 2.15;
    bh.put(0, roofY, 0, 0, 'scallopedSlateRoof', 'woodShingle', {
      customDimensions: { width: 4.9, length: 5.1, height: 1.72 },
    });
    bh.put(-1.85, wallY + 1.85, 2.08, 0, 'cottageLantern', 'rustedIron');
    bh.put(1.85, wallY + 1.85, 2.08, 0, 'cottageLantern', 'rustedIron');
    // Stored wooden rowboat sheltered inside the Boathouse!
    bh.put(0, wallY + 0.04, 0.25, 0, 'woodenRowboat', 'timberPlank');
  }

  // Weathered River Dock jutting into IslandRiver with 2 moored rowboats
  const dockY = IslandTerrain.waterLevel + 0.85;
  addWorld('riverDock', 'weatheredSlats', -14.2, dockY, 10.4, 148);
  addWorld('woodenRowboat', 'timberPlank', -11.6, IslandTerrain.waterLevel - 0.04, 9.2, 58);
  addWorld('woodenRowboat', 'weatheredSlats', -16.4, IslandTerrain.waterLevel - 0.04, 7.8, 134);

  // =========================================================================
  // 14. COVERED WOODEN BRIDGE SPANNING ISLAND RIVER (16, 39)
  // =========================================================================
  const bridgeDeckBaseY = Math.max(
    ground(10.8, 44.6),
    ground(21.2, 33.0),
    IslandTerrain.waterLevel + 2.25
  );
  addWorld('coveredWoodBridge', 'cedarShingle', 16.0, bridgeDeckBaseY - 0.26, 38.85, -42);

  // =========================================================================
  // 15. NORTH BANK ORCHARD & PICK-YOUR-OWN GARDENS (30, 22)
  // =========================================================================
  {
    const oc = makeComposer(30.0, 22.0, -40);
    // Rustic split-rail fence perimeter around the Orchard & Gardens (~14m × 12m)
    const rx = 7.2;
    const rz = 6.2;
    // Front edge (facing bridge road at +Z in composer space -> facing (-40°) SW toward bridge!)
    oc.putGrounded(-5.6, rz, 0, 'rusticTimberFence', 'timberPlank');
    oc.putGrounded(-3.2, rz, 0, 'rusticTimberFence', 'timberPlank');
    // Swinging Orchard Entrance Gate
    oc.putGrounded(-0.6, rz, 0, 'rusticTimberGate', 'timberPlank');
    oc.putGrounded(2.2, rz, 0, 'rusticTimberFence', 'timberPlank');
    oc.putGrounded(4.8, rz, 0, 'rusticTimberFence', 'timberPlank');
    // Rear edge
    for (const fx of [-5.4, -2.8, -0.2, 2.4, 5.0]) {
      oc.putGrounded(fx, -rz, 0, 'rusticTimberFence', 'timberPlank');
    }
    // Side edges
    for (const fz of [-4.4, -1.8, 0.8, 3.6]) {
      oc.putGrounded(-rx, fz, 90, 'rusticTimberFence', 'timberPlank');
      oc.putGrounded(rx, fz, 90, 'rusticTimberFence', 'timberPlank');
    }
    // Orchard Merchant's Harvest Stall, Bench, Lanterns & Wildflower Borders
    oc.putGrounded(-2.8, rz - 1.5, 18, 'greengrocerProduceStall', 'timberPlank');
    oc.putGrounded(2.4, rz - 1.5, -18, 'gardenBench', 'timberPlank');
    oc.putGrounded(-2.2, rz + 1.0, 0, 'streetLampPost', 'rustedIron');
    oc.putGrounded(1.2, rz + 1.0, 0, 'streetLampPost', 'rustedIron');
    oc.putGrounded(-4.2, 0.4, 12, 'wildflowerBed', 'mossyThatch');
    oc.putGrounded(4.2, -0.5, -16, 'wildflowerBed', 'mossyThatch');
  }

  // =========================================================================
  // 16. NORTH BANK LIVESTOCK PASTURE YARDS (34, -2) — CHICKENS, PIGS & COWS
  // =========================================================================
  {
    const py = makeComposer(34.0, -2.0, 0);
    const px = 8.4;
    const pz = 7.2;
    // South edge (facing Orchard road) with wide swinging Rustic Pasture Gate
    py.putGrounded(-6.8, pz, 0, 'rusticTimberFence', 'timberPlank');
    py.putGrounded(-4.4, pz, 0, 'rusticTimberFence', 'timberPlank');
    py.putGrounded(-1.6, pz, 0, 'rusticTimberGate', 'timberPlank');
    py.putGrounded(1.2, pz, 0, 'rusticTimberFence', 'timberPlank');
    py.putGrounded(3.8, pz, 0, 'rusticTimberFence', 'timberPlank');
    py.putGrounded(6.4, pz, 0, 'rusticTimberFence', 'timberPlank');
    // North edge
    for (const fx of [-6.8, -4.2, -1.6, 1.0, 3.6, 6.2]) {
      py.putGrounded(fx, -pz, 0, 'rusticTimberFence', 'timberPlank');
    }
    // West edge (with second side gate toward Sky Shrine meadow)
    py.putGrounded(-px, -5.2, 90, 'rusticTimberFence', 'timberPlank');
    py.putGrounded(-px, -2.6, 90, 'rusticTimberFence', 'timberPlank');
    py.putGrounded(-px, 0.2, 90, 'rusticTimberGate', 'timberPlank');
    py.putGrounded(-px, 3.0, 90, 'rusticTimberFence', 'timberPlank');
    py.putGrounded(-px, 5.4, 90, 'rusticTimberFence', 'timberPlank');
    // East edge
    for (const fz of [-5.2, -2.6, 0.0, 2.6, 5.2]) {
      py.putGrounded(px, fz, 90, 'rusticTimberFence', 'timberPlank');
    }
    // Partial inner rail separating the Chicken Coop corner from the Cow & Pig meadow
    py.putGrounded(0.6, -4.6, 90, 'rusticTimberFence', 'weatheredSlats');
    py.putGrounded(0.6, -2.0, 90, 'rusticTimberFence', 'weatheredSlats');
    // Water trough, hay bale & cozy pasture lanterns
    py.putGrounded(-4.2, -4.2, 24, 'horseHitchingArea', 'timberPlank');
    py.putGrounded(5.2, 4.2, -145, 'stoneWell', 'mossyFieldstone');
    py.putGrounded(-3.4, pz + 1.0, 0, 'streetLampPost', 'rustedIron');
    py.putGrounded(0.4, pz + 1.0, 0, 'streetLampPost', 'rustedIron');
  }

  // =========================================================================
  // 17. SPOOKY WITCH'S HOLLOW COTTAGE (-378, 232) IN MIREHOLLOW SWAMP
  // =========================================================================
  {
    const wc = makeComposer(-378.0, 232.0, 42);
    for (const fx of [-2, 0, 2]) {
      for (const fz of [-1, 1]) {
        wc.put(fx, 0, fz, 0, 'cottageFoundation', 'crackedSlate');
      }
    }
    const wallY = 0.36;
    wc.put(-2, wallY, 2, 0, 'shutteredWindowWall', 'weatheredSlats');
    wc.put(0, wallY, 2, 0, 'hobbitDoor', 'crackedSlate');
    wc.put(2, wallY, 2, 0, 'roundWindowWall', 'weatheredSlats');
    wc.put(-2, wallY, -2, 180, 'crossbeamTimberWall', 'crackedSlate');
    wc.put(0, wallY, -2, 180, 'crossbeamTimberWall', 'weatheredSlats');
    wc.put(2, wallY, -2, 180, 'archedWindowWall', 'weatheredSlats');
    wc.put(-3, wallY, -1, 270, 'crossbeamTimberWall', 'crackedSlate');
    wc.put(-3, wallY, 1, 270, 'roundWindowWall', 'weatheredSlats');
    wc.put(3, wallY, -1, 90, 'crossbeamTimberWall', 'crackedSlate');
    wc.put(3, wallY, 1, 90, 'shutteredWindowWall', 'weatheredSlats');

    // Steep crooked slate Witch roof + tall dark conical Spire Turret
    const roofY = wallY + 2.15;
    wc.put(0, roofY, 0, 0, 'scallopedSlateRoof', 'crackedSlate', {
      customDimensions: { width: 6.9, length: 4.9, height: 2.35 },
    });
    wc.put(2.65, 0, 1.5, 22, 'cottageTurret', 'weatheredSlats');
    wc.put(2.65, 3.05, 1.5, 22, 'conicalTurretRoof', 'crackedSlate');
    wc.put(-2.0, roofY + 0.35, -1.0, 0, 'stoneChimney', 'crackedSlate');

    // Crooked porch, flickering bog lanterns, hanging herbs & potion shelves
    wc.put(0, 0, 2.75, 0, 'stonePorchSteps', 'crackedSlate');
    wc.put(0, 0, 3.05, 0, 'timberPorchShelter', 'crackedSlate');
    wc.put(-1.15, wallY + 1.82, 2.32, 0, 'cottageLantern', 'rustedIron');
    wc.put(1.15, wallY + 1.82, 2.32, 0, 'cottageLantern', 'rustedIron');
    wc.put(1.85, wallY + 1.9, 2.52, 0, 'hangingHerbBundles', 'weatheredSlats');
    wc.put(-1.85, wallY + 1.9, 2.52, 0, 'hangingHerbBundles', 'weatheredSlats');
    wc.put(-3.22, wallY + 0.25, 0, 270, 'climbingIvyDrape', 'mossyThatch');
    wc.putGrounded(-2.8, 3.6, 18, 'streetLampPost', 'rustedIron');
    wc.putGrounded(2.9, 3.7, -25, 'streetLampPost', 'rustedIron');

    // Interior potions, hearth & table
    wc.put(-1.95, wallY, -1.15, 0, 'stoneHearth', 'crackedSlate');
    wc.put(1.65, wallY, -1.1, -18, 'apothecaryPotionShelf', 'weatheredSlats');
    wc.put(0.15, wallY, -1.15, 0, 'apothecaryPotionShelf', 'weatheredSlats');
    wc.put(0, wallY + 1.72, 0.2, 0, 'hangingHerbBundles', 'weatheredSlats');
    wc.put(-0.9, wallY, 0.55, 25, 'cottageTable', 'weatheredSlats');
    wc.put(0, wallY, 0.2, 0, 'wovenRug', 'mossyThatch');
    addBackYardFence(wc, 2.8, -2.2, 2.8);
  }

  // =========================================================================
  // 18. WILDFLOWER DOWNS — MEADOWBROOK THATCH COTTAGE (-72, 265)
  // =========================================================================
  {
    const mc = makeComposer(-72.0, 265.0, -18);
    for (const fx of [-2, 0, 2]) {
      for (const fz of [-1, 1]) {
        mc.put(fx, 0, fz, 0, 'cottageFoundation', 'mossyFieldstone');
      }
    }
    const wallY = 0.36;
    mc.put(-2, wallY, 2, 0, 'pictureBayWindowWall', 'agedWhitewash');
    mc.put(0, wallY, 2, 0, 'hobbitDoor', 'mossyFieldstone');
    mc.put(2, wallY, 2, 0, 'shutteredWindowWall', 'agedWhitewash');
    mc.put(-2, wallY, -2, 180, 'crossbeamTimberWall', 'agedWhitewash');
    mc.put(0, wallY, -2, 180, 'archedWindowWall', 'agedWhitewash');
    mc.put(2, wallY, -2, 180, 'crossbeamTimberWall', 'agedWhitewash');
    mc.put(-3, wallY, -1, 270, 'crossbeamTimberWall', 'agedWhitewash');
    mc.put(-3, wallY, 1, 270, 'roundWindowWall', 'agedWhitewash');
    mc.put(3, wallY, -1, 90, 'crossbeamTimberWall', 'agedWhitewash');
    mc.put(3, wallY, 1, 90, 'shutteredWindowWall', 'agedWhitewash');

    const roofY = wallY + 2.15;
    mc.put(0, roofY, 0, 0, 'mossyThatchRoof', 'mossyThatch', {
      customDimensions: { width: 6.8, length: 4.9, height: 2.0 },
    });
    mc.put(-1.7, roofY + 0.42, 0.2, 270, 'roofGableWindow', 'mossyThatch');
    mc.put(1.85, roofY + 0.25, -1.0, 0, 'stoneChimney', 'mossyFieldstone');

    mc.put(0, 0, 2.7, 0, 'stonePorchSteps', 'mossyFieldstone');
    mc.put(0, 0, 3.0, 0, 'timberPorchShelter', 'mossyThatch');
    mc.put(-1.12, wallY + 1.82, 2.32, 0, 'cottageLantern', 'rustedIron');
    mc.put(1.12, wallY + 1.82, 2.32, 0, 'cottageLantern', 'rustedIron');
    mc.put(-2.0, wallY + 0.72, 2.48, 0, 'windowFlowerBox', 'timberPlank');
    mc.put(2.0, wallY + 0.72, 2.42, 0, 'windowFlowerBox', 'timberPlank');
    mc.putGrounded(-2.2, 3.45, 0, 'wildflowerBed', 'mossyThatch');
    mc.putGrounded(2.2, 3.45, 0, 'wildflowerBed', 'mossyThatch');
    mc.putGrounded(2.6, 3.9, -15, 'gardenBench', 'timberPlank');
    mc.put(-1.8, wallY, -1.15, 0, 'stoneHearth', 'mossyFieldstone');
    mc.put(1.6, wallY, -1.1, -15, 'bookshelf', 'timberPlank');
    mc.put(0, wallY, 0.4, 0, 'wovenRug', 'thatchedStraw');
    addBackYardFence(mc, 2.8, -2.2, 3.0);
  }

  // =========================================================================
  // 19. SOUTHERN SEA-BLUFF COTTAGE (74, 345)
  // =========================================================================
  {
    const bc = makeComposer(74.0, 345.0, -158);
    for (const fx of [-1, 1]) {
      for (const fz of [-1, 1]) {
        bc.put(fx, 0, fz, 0, 'cottageFoundation', 'mossyFieldstone');
      }
    }
    const wallY = 0.36;
    bc.put(-1, wallY, 2, 0, 'archedDoorway', 'mossyFieldstone');
    bc.put(1, wallY, 2, 0, 'pictureBayWindowWall', 'wattlePlaster');
    bc.put(-1, wallY, -2, 180, 'crossbeamTimberWall', 'wattlePlaster');
    bc.put(1, wallY, -2, 180, 'archedWindowWall', 'wattlePlaster');
    bc.put(-2, wallY, -1, 270, 'crossbeamTimberWall', 'wattlePlaster');
    bc.put(-2, wallY, 1, 270, 'roundWindowWall', 'wattlePlaster');
    bc.put(2, wallY, -1, 90, 'crossbeamTimberWall', 'wattlePlaster');
    bc.put(2, wallY, 1, 90, 'shutteredWindowWall', 'wattlePlaster');

    const roofY = wallY + 2.15;
    bc.put(0, roofY, 0, 90, 'scallopedSlateRoof', 'blueScallopSlate', {
      customDimensions: { width: 4.85, length: 4.85, height: 1.85 },
    });
    bc.put(-1.1, roofY + 0.25, -1.0, 0, 'stoneChimney', 'mossyFieldstone');
    bc.put(-1.0, 0, 2.7, 0, 'stonePorchSteps', 'mossyFieldstone');
    bc.put(-1.0, 0, 3.0, 0, 'timberPorchShelter', 'blueScallopSlate');
    bc.put(-1.9, wallY + 1.82, 2.3, 0, 'cottageLantern', 'rustedIron');
    bc.put(1.0, wallY + 0.72, 2.46, 0, 'windowFlowerBox', 'timberPlank');
    bc.putGrounded(1.8, 3.35, -10, 'gardenBench', 'timberPlank');
    bc.put(0.8, wallY, -1.1, 0, 'stoneHearth', 'mossyFieldstone');
    bc.put(-0.8, wallY, -0.9, 12, 'bookshelf', 'timberPlank');
    bc.put(0, wallY, 0.35, 0, 'wovenRug', 'blueScallopSlate');
    addBackYardFence(bc, 2.2, -2.2, 2.6);
  }

  // =========================================================================
  // 20. AZURE PINE LAKESIDE CABIN COTTAGE (146, -152) + SHORE ROWBOAT
  // =========================================================================
  {
    const lc = makeComposer(146.0, -152.0, 122);
    for (const fx of [-2, 0, 2]) {
      for (const fz of [-1, 1]) {
        lc.put(fx, 0, fz, 0, 'cottageFoundation', 'roundLogs');
      }
    }
    const wallY = 0.36;
    lc.put(-2, wallY, 2, 0, 'shutteredWindowWall', 'roundLogs');
    lc.put(0, wallY, 2, 0, 'archedDoorway', 'roundLogs');
    lc.put(2, wallY, 2, 0, 'pictureBayWindowWall', 'roundLogs');
    lc.put(-2, wallY, -2, 180, 'crossbeamTimberWall', 'roundLogs');
    lc.put(0, wallY, -2, 180, 'archedWindowWall', 'roundLogs');
    lc.put(2, wallY, -2, 180, 'crossbeamTimberWall', 'roundLogs');
    lc.put(-3, wallY, -1, 270, 'crossbeamTimberWall', 'roundLogs');
    lc.put(-3, wallY, 1, 270, 'roundWindowWall', 'roundLogs');
    lc.put(3, wallY, -1, 90, 'crossbeamTimberWall', 'roundLogs');
    lc.put(3, wallY, 1, 90, 'shutteredWindowWall', 'roundLogs');

    const roofY = wallY + 2.15;
    lc.put(0, roofY, 0, 0, 'scallopedSlateRoof', 'cedarShingle', {
      customDimensions: { width: 6.8, length: 4.9, height: 1.92 },
    });
    lc.put(1.85, roofY + 0.42, 0.2, 90, 'roofGableWindow', 'cedarShingle');
    lc.put(-1.9, roofY + 0.25, -1.0, 0, 'stoneChimney', 'mossyFieldstone');
    lc.put(0, 0, 2.7, 0, 'stonePorchSteps', 'mossyFieldstone');
    lc.put(0, 0, 3.0, 0, 'timberPorchShelter', 'cedarShingle');
    lc.put(-1.12, wallY + 1.82, 2.32, 0, 'cottageLantern', 'rustedIron');
    lc.put(1.12, wallY + 1.82, 2.32, 0, 'cottageLantern', 'rustedIron');
    lc.putGrounded(2.6, 3.6, 0, 'gardenBench', 'roundLogs');
    lc.putGrounded(-2.8, 3.7, 15, 'streetLampPost', 'rustedIron');
    lc.put(-1.8, wallY, -1.15, 0, 'stoneHearth', 'mossyFieldstone');
    lc.put(1.2, wallY, 0.45, 0, 'cottageTable', 'timberPlank');
    addBackYardFence(lc, 2.8, -2.2, 2.8);
  }
  addWorld('woodenRowboat', 'cedarShingle', 166.0, IslandTerrain.waterLevel + 0.2, -162.0, 48);

  // =========================================================================
  // 21. WHISPERING LILYPOND GLADE COTTAGE (192, 198)
  // =========================================================================
  {
    const pc = makeComposer(192.0, 198.0, 68);
    for (const fx of [-1, 1]) {
      for (const fz of [-1, 1]) {
        pc.put(fx, 0, fz, 0, 'cottageFoundation', 'mossyFieldstone');
      }
    }
    const wallY = 0.36;
    pc.put(-1, wallY, 2, 0, 'hobbitDoor', 'mossyFieldstone');
    pc.put(1, wallY, 2, 0, 'pictureBayWindowWall', 'wattlePlaster');
    pc.put(-1, wallY, -2, 180, 'crossbeamTimberWall', 'wattlePlaster');
    pc.put(1, wallY, -2, 180, 'roundWindowWall', 'wattlePlaster');
    pc.put(-2, wallY, -1, 270, 'crossbeamTimberWall', 'wattlePlaster');
    pc.put(-2, wallY, 1, 270, 'shutteredWindowWall', 'wattlePlaster');
    pc.put(2, wallY, -1, 90, 'crossbeamTimberWall', 'wattlePlaster');
    pc.put(2, wallY, 1, 90, 'archedWindowWall', 'wattlePlaster');

    const roofY = wallY + 2.15;
    pc.put(0, roofY, 0, 90, 'mossyThatchRoof', 'thatchedStraw', {
      customDimensions: { width: 4.85, length: 4.85, height: 1.86 },
    });
    pc.put(1.1, roofY + 0.25, -1.0, 0, 'stoneChimney', 'mossyFieldstone');
    pc.put(-1.0, 0, 2.7, 0, 'stonePorchSteps', 'mossyFieldstone');
    pc.put(-1.0, 0, 3.0, 0, 'timberPorchShelter', 'thatchedStraw');
    pc.put(-1.9, wallY + 1.82, 2.3, 0, 'cottageLantern', 'rustedIron');
    pc.put(1.0, wallY + 0.72, 2.46, 0, 'windowFlowerBox', 'timberPlank');
    pc.putGrounded(1.8, 3.4, -12, 'gardenBench', 'timberPlank');
    pc.putGrounded(-2.2, 3.4, 8, 'wildflowerBed', 'mossyThatch');
    pc.put(0.8, wallY, -1.1, 0, 'stoneHearth', 'mossyFieldstone');
    pc.put(0, wallY, 0.3, 0, 'wovenRug', 'thatchedStraw');
    addBackYardFence(pc, 2.2, -2.2, 2.6);
  }

  return pieces;
}

/**
 * Generates living village NPCs, tethered tavern horses, lumberjack & chopping stumps,
 * orchard merchant & interactive garden beds, and pasture livestock (chickens, pigs, cows).
 */
export function createFloatingIslandVillageEntities(worldRadius = IslandTerrain.radius): LevelEntity[] {
  const place = (
    kind: EntityKind,
    label: string,
    wx: number,
    wz: number,
    extra?: Partial<LevelEntity>
  ): LevelEntity => {
    const r = Math.max(24, worldRadius);
    return createEntity(kind, label, 0.5 + (wx / r) * 0.5, 0.5 + (wz / r) * 0.5, extra);
  };

  return [
    // Tethered Saddle Horses right at the Tavern Wooden Hitching Area (-16.6, 62.6)
    place('prop', 'Tavern Hitching Horses', -16.8, 61.8, {
      notes: 'RPG Prop: tetheredHorses',
      scale: 1.0,
      rotation: 148,
    }),

    // Lumberjack with Axe + 3 interactive Chopping Stumps at the Lumber Mill (-36, 26)
    place('npc', 'Garrick the Lumberjack', -33.2, 27.8, {
      dialogue:
        'Fresh oak timber cut daily! Grab your Wood Axe and test your swing on my chopping stumps over here—plenty of logs to split!',
      styleTint: '#9A3412',
      pickupable: true,
      pickupItemId: 'wood_axe',
      pickupQty: 1,
      strollSkillEnabled: false,
      autoHeadFocus: true,
      notes: 'Riverhaven Lumberjack NPC',
      cards: [
        makeCard(
          'playerTalks',
          ['say', 'playAnimation'],
          'Take a swing at the chopping stumps with a Wood Axe whenever you need firewood!'
        ),
      ],
    }),
    place('prop', 'Sawmill Chopping Stump', -34.6, 29.2, {
      propPreset: 'choppingLog',
      scale: 1.05,
      rotation: 18,
      notes: 'Riverhaven Chopping Log',
    }),
    place('prop', 'Split-Oak Chopping Stump', -36.8, 29.8, {
      propPreset: 'choppingLog',
      scale: 1.0,
      rotation: -42,
      notes: 'Riverhaven Chopping Log',
    }),
    place('prop', 'Timber Yard Chopping Stump', -32.6, 25.0, {
      propPreset: 'choppingLog',
      scale: 0.96,
      rotation: 74,
      notes: 'Riverhaven Chopping Log',
    }),

    // Orchard & Gardens Merchant NPC (pay 2 Coins to pick orchard fruit!) + Interactive Garden Beds
    place('npc', 'Bran the Orchard Keeper', 25.2, 26.8, {
      dialogue:
        'Welcome to Riverhaven Orchard & Gardens! Pay 2 Coins for a harvest pass and pick all the crisp apples and garden greens you can carry!',
      styleTint: '#15803D',
      strollSkillEnabled: false,
      autoHeadFocus: true,
      notes: 'orchardMerchant',
      cards: [
        makeCard(
          'playerTalks',
          ['say', 'playAnimation'],
          '2 Coins buys you full run of the orchard—climb and shake the apple trees or tend the garden patches!'
        ),
      ],
    }),
    place('prop', 'Orchard Herb & Berry Garden Bed', 28.4, 21.6, {
      propPreset: 'gardenPatch',
      scale: 1.15,
      rotation: 14,
      notes: 'Riverhaven Orchard Garden',
    }),
    place('prop', 'Sunlit Vegetable Garden Bed', 32.0, 22.8, {
      propPreset: 'gardenPatch',
      scale: 1.15,
      rotation: -12,
      notes: 'Riverhaven Orchard Garden',
    }),
    place('prop', 'Heirloom Flower & Melon Patch', 30.2, 19.6, {
      propPreset: 'gardenPatch',
      scale: 1.1,
      rotation: 4,
      notes: 'Riverhaven Orchard Garden',
    }),
    // Pickable Orchard Apples resting in harvest baskets near the orchard trees
    place('treasure', 'Orchard Apple Basket', 26.8, 24.4, {
      pickupable: true,
      pickupItemId: 'orchard_apple',
      pickupQty: 3,
      notes: 'Riverhaven Orchard Basket',
    }),
    place('treasure', 'Sweet Cider Apples', 33.8, 20.6, {
      pickupable: true,
      pickupItemId: 'orchard_apple',
      pickupQty: 3,
      notes: 'Riverhaven Orchard Basket',
    }),

    // Strolling Village Townsfolk & Square Greeters
    place('npc', 'Alder the Town Crier', -12.6, 56.8, {
      brain: 'wander',
      speed: 1.15,
      dialogue:
        'Hear ye! Riverhaven Market is open—fresh loaves at the Bakery, glowing elixirs at the Apothecary, and horses hitched outside the Golden Tankard Tavern!',
      styleTint: '#B45309',
      strollSkillEnabled: true,
      autoHeadFocus: true,
      notes: 'RPG Villager: roadWalker',
    }),
    place('npc', 'Maren the Ferrywoman', -15.6, 16.4, {
      dialogue:
        'Our clinker rowboats rest snug in the Boathouse and moored along the dock. Follow the covered bridge east to reach the Orchard and Livestock Pastures!',
      styleTint: '#0369A1',
      strollSkillEnabled: false,
      autoHeadFocus: true,
      notes: 'Riverhaven Boathouse NPC',
    }),
    place('npc', 'Rowan the Shepherd', 29.2, 4.2, {
      dialogue:
        'Mind the rustic pasture gates! Our dairy cows, spotted pigs, and hens love the sunlit clover here north of the river.',
      styleTint: '#4D7C0F',
      strollSkillEnabled: true,
      autoHeadFocus: true,
      notes: 'Riverhaven Pasture NPC',
    }),

    // Livestock Pasture Yards (34, -2): Dairy Cows, Farm Pigs & Wandering Chickens
    place('prop', 'Riverhaven Dairy Cow', 29.2, -1.6, {
      notes: 'RPG Prop: pastureCow',
      scale: 1.02,
      rotation: 42,
    }),
    place('prop', 'Clover Spotted Cow', 31.6, -5.2, {
      notes: 'RPG Prop: pastureCow',
      scale: 0.96,
      rotation: -115,
    }),
    place('prop', 'Meadow Brown Cow', 28.4, 2.2, {
      notes: 'RPG Prop: pastureCow',
      scale: 1.0,
      rotation: 128,
    }),
    place('prop', 'Pasture Farm Pig', 33.4, 1.4, {
      notes: 'RPG Prop: pasturePig',
      scale: 0.98,
      rotation: 55,
    }),
    place('prop', 'Trough Spotted Pig', 31.4, 3.2, {
      notes: 'RPG Prop: pasturePig',
      scale: 0.92,
      rotation: -40,
    }),
    place('prop', 'Meadow Piglet', 34.0, -1.2, {
      notes: 'RPG Prop: pasturePig',
      scale: 0.82,
      rotation: 162,
    }),
    place('prop', 'White Pasture Hen', 37.6, -4.6, {
      notes: 'RPG Prop: chicken',
      scale: 0.92,
      styleTint: '#FFFBEB',
    }),
    place('prop', 'Speckled Farm Hen', 39.2, -3.2, {
      notes: 'RPG Prop: chicken',
      scale: 0.88,
      styleTint: '#FDE68A',
    }),
    place('prop', 'Russet Clucking Hen', 36.8, -1.8, {
      notes: 'RPG Prop: chicken',
      scale: 0.9,
      styleTint: '#D97706',
    }),
    place('prop', 'Copper Barnyard Rooster', 39.4, -5.6, {
      notes: 'RPG Prop: chicken',
      scale: 0.96,
      styleTint: '#B45309',
    }),
    place('prop', 'Golden Meadow Chick', 38.2, -0.4, {
      notes: 'RPG Prop: chicken',
      scale: 0.84,
      styleTint: '#FACC15',
    }),
  ];
}

export const RIVERHAVEN_ENTITY_MARKER = 'Tavern Hitching Horses';

export function buildRiverhavenStarterObjective(): { id: string; text: string; isOptional: boolean } {
  return {
    id: uid(),
    text: 'Explore Riverhaven Village, cross the Covered Bridge & visit the Orchard & Pastures',
    isOptional: false,
  };
}
