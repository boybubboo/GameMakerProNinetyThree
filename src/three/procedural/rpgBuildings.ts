import * as THREE from 'three';
import type {
  LevelEntity,
} from '../../types/maker';
import {
  getTerrainTextureAtlas,
} from '../proceduralTextures';
import {
  createOrganicTrunkGeometry,
  createSculptedCanopyLobeGeometry,
} from '../treeGeometry';
import {
  getWalkInBuildingSpec,
  isRopeBridgeEntity,
  isStoneArchBridgeEntity,
  type WalkInBuildingSpec,
} from '../../utils/terrain';
import {
  createSoftVolumetricLightPoolMesh,
  createStylizedLanternHaloMesh,
} from '../stylizedVfxMaterials';
import { instantiateHumanoidMiniFigure } from '../floatingIslandHumanoidCast';
import type { CustomModelInstance } from '../gltfAssetManager';

export function buildRpgRewardCardsShrineMesh(entity: LevelEntity): THREE.Group {
  const root = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#5A626A', roughness: 0.88 });
  const mossMat = new THREE.MeshStandardMaterial({ color: '#3E6B3C', roughness: 0.9 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.25, metalness: 0.85 });

  // Organic stepped octagonal stone pedestal
  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.74, 0.22, 8), stoneMat);
  base1.position.y = 0.11;
  base1.castShadow = true;
  base1.receiveShadow = true;
  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.38, 7), stoneMat);
  base2.position.y = 0.4;
  base2.rotation.y = 0.35;
  base2.castShadow = true;
  const mossCap = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.48, 0.08, 7), mossMat);
  mossCap.position.y = 0.6;
  root.add(base1, base2, mossCap);

  // 3 colorful fanned-out reward cards hovering above the shrine
  const cardPivot = new THREE.Group();
  cardPivot.position.set(0, 1.28, 0);
  cardPivot.userData.floatSpin = true;

  const cardSpecs = [
    { color: '#EF4444', border: '#F59E0B', x: -0.36, y: -0.04, z: 0.03, rotZ: 0.28, rotY: 0.18 },
    { color: '#8B5CF6', border: '#FDE047', x: 0, y: 0.06, z: 0.08, rotZ: 0, rotY: 0 },
    { color: '#10B981', border: '#F59E0B', x: 0.36, y: -0.04, z: 0.03, rotZ: -0.28, rotY: -0.18 },
  ];

  for (const spec of cardSpecs) {
    const cardGroup = new THREE.Group();
    cardGroup.position.set(spec.x, spec.y, spec.z);
    cardGroup.rotation.set(0, spec.rotY, spec.rotZ);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.62, 0.04),
      new THREE.MeshStandardMaterial({ color: spec.border, roughness: 0.28, metalness: 0.8 })
    );
    frame.castShadow = true;
    const face = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.54, 0.05),
      new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 0.45,
        roughness: 0.3,
      })
    );
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), goldMat);
    emblem.position.z = 0.035;
    cardGroup.add(frame, face, emblem);
    cardPivot.add(cardGroup);
  }

  root.add(cardPivot);
  root.userData.isRpgCardShrine = true;
  root.userData.entityTint = entity.styleTint;
  return root;
}

export function buildMiniVillagerFigure(options: {
  tunicColor: string;
  hairColor: string;
  skinColor?: string;
  seated?: boolean;
  apronColor?: string;
  hatColor?: string;
  profileKeyOrSeed?: string;
  customAssets?: import('../../types/maker').CustomAssetMeta[];
}): {
  root: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  torso: THREE.Group;
  rightHandBone?: THREE.Object3D | null;
  leftHandBone?: THREE.Object3D | null;
  customInst?: CustomModelInstance;
} {
  const fig = instantiateHumanoidMiniFigure({
    profileKeyOrSeed:
      options.profileKeyOrSeed ??
      (options.seated ? 'patron_0' : options.apronColor ? 'rpg_bartender' : 'pippin'),
    customAssets: options.customAssets,
    tunicColor: options.tunicColor,
    hairColor: options.hairColor,
    skinColor: options.skinColor,
    apronColor: options.apronColor,
    hatColor: options.hatColor,
    seated: options.seated,
    resolution: 26,
  });
  return {
    root: fig.root,
    head: fig.head,
    armL: fig.armL,
    armR: fig.armR,
    torso: fig.torso,
    rightHandBone: fig.rightHandBone,
    leftHandBone: fig.leftHandBone,
    customInst: fig.customInst,
  };
}

export function buildWalkInBuildingMesh(entity: LevelEntity, spec: WalkInBuildingSpec): THREE.Group {
  const root = new THREE.Group();
  // Walk-in building coordinates in spec are scaled by entity.scale in terrain.ts,
  // while Three.js scales the root group by entity.scale automatically. Use unscaled base dimensions here!
  const s = Math.max(0.65, entity.scale ?? 1);
  const halfW = spec.halfW / s;
  const halfD = spec.halfD / s;
  const doorHalfW = spec.doorHalfW / s;
  const floorY = spec.floorOffset;
  const wallH = (spec.wallHeight / s) * 0.62;
  const wallT = spec.wallThick / s;

  const isScifi = spec.buildingType === 'scifiBuilding';
  const isModern = spec.buildingType === 'modernBuilding';
  const isTemple = spec.buildingType === 'stoneShrine';

  const stoneMat = new THREE.MeshStandardMaterial({
    color: isScifi ? '#1E293B' : isModern ? '#334155' : '#6A707A',
    roughness: isScifi ? 0.45 : 0.9,
    metalness: isScifi ? 0.55 : 0.05,
  });
  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: isScifi ? '#0F172A' : '#474C55',
    roughness: 0.88,
  });
  const woodFloorMat = new THREE.MeshStandardMaterial({
    color: isScifi ? '#1E293B' : isTemple ? '#57534E' : isModern ? '#855836' : '#6E472B',
    roughness: isModern ? 0.55 : 0.82,
    metalness: isScifi ? 0.45 : 0.05,
  });
  const plankSeamMat = new THREE.MeshStandardMaterial({
    color: isScifi ? '#0EA5E9' : isTemple ? '#44403C' : '#4A2E1A',
    emissive: isScifi ? '#0284C7' : '#000000',
    emissiveIntensity: isScifi ? 0.45 : 0,
    roughness: 0.85,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color:
      entity.styleTint ??
      (isScifi
        ? '#334155'
        : isModern
          ? '#F1F5F9'
          : isTemple
            ? '#78716C'
            : spec.buildingType === 'blacksmith'
              ? '#B8A996'
              : '#E5D7C1'),
    roughness: isScifi ? 0.38 : 0.84,
    metalness: isScifi ? 0.42 : 0.04,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    color: isScifi ? '#0F172A' : isModern ? '#1E293B' : '#4E321D',
    roughness: 0.84,
  });
  const furnitureWoodMat = new THREE.MeshStandardMaterial({
    color: isScifi ? '#334155' : '#7C5132',
    roughness: 0.78,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: isScifi ? '#0F172A' : isModern ? '#1E293B' : isTemple ? '#57534E' : '#7A3424',
    roughness: 0.8,
  });
  const mossMat = new THREE.MeshStandardMaterial({ color: '#3F6E38', roughness: 0.88 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#374151', roughness: 0.35, metalness: 0.82 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.32, metalness: 0.72 });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: isScifi ? '#38BDF8' : '#FFD584',
    emissive: isScifi ? '#0EA5E9' : '#FF8F00',
    emissiveIntensity: 1.75,
    roughness: 0.2,
  });
  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: isScifi ? '#7DD3FC' : '#FFE4A0',
    emissive: isScifi ? '#0284C7' : '#F59E0B',
    emissiveIntensity: 0.65,
    transparent: true,
    opacity: 0.72,
    roughness: 0.18,
  });

  // Helper to tag paintable architectural sub-meshes consistently
  const tagArchPart = (
    m: THREE.Object3D,
    archPartId: string,
    archPartLabel: string,
    archRole: 'wall' | 'roof' | 'stone' | 'trim' | 'door' | 'sign' | 'floor',
    archExterior: boolean
  ) => {
    m.userData.archPartId = archPartId;
    m.userData.archPartLabel = archPartLabel;
    m.userData.archRole = archRole;
    m.userData.archExterior = archExterior;
  };

  // 1. Stone Foundation Plinth & Detailed Wooden Plank Floor
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(halfW * 2 + 0.6, floorY, halfD * 2 + 0.6, 8, 2, 8),
    stoneMat
  );
  plinth.geometry.translate(0, floorY * 0.5, 0);
  plinth.position.y = 0;
  plinth.receiveShadow = true;
  tagArchPart(plinth, 'foundation', 'Stone Foundation', 'stone', true);
  root.add(plinth);

  const floorDeck = new THREE.Mesh(
    new THREE.BoxGeometry(halfW * 2 - 0.1, 0.08, halfD * 2 - 0.1, 8, 1, 8),
    woodFloorMat
  );
  floorDeck.position.y = floorY + 0.02;
  floorDeck.receiveShadow = true;
  tagArchPart(floorDeck, 'woodFloor', 'Wood Plank Floor', 'floor', false);
  root.add(floorDeck);

  // Visible wooden plank floor boards & entrance stone threshold
  const plankCount = Math.floor((halfW * 2 - 0.6) / 0.85);
  for (let i = 0; i <= plankCount; i++) {
    const px = -halfW + 0.4 + i * 0.85;
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.02, halfD * 2 - 0.3), plankSeamMat);
    seam.position.set(px, floorY + 0.055, 0);
    seam.userData.skipArchPick = true;
    root.add(seam);
  }
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(doorHalfW * 2.4, 0.1, 1.35, 4, 1, 2), darkStoneMat);
  threshold.position.set(0, floorY * 0.65, halfD + 0.32);
  threshold.receiveShadow = true;
  tagArchPart(threshold, 'foundation', 'Stone Foundation', 'stone', true);
  root.add(threshold);

  // 2. Perimeter Walls with Front Doorway Gap & Framed Windows (subdivided + base-aligned at Y=0 for organic weathering)
  const backWallGeo = new THREE.BoxGeometry(halfW * 2, wallH, wallT, 10, 6, 1);
  backWallGeo.translate(0, wallH * 0.5, 0);
  const backWall = new THREE.Mesh(backWallGeo, wallMat);
  backWall.position.set(0, floorY, -halfD);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  tagArchPart(backWall, 'backWall', 'Back Wall', 'wall', true);

  const leftWallGeo = new THREE.BoxGeometry(wallT, wallH, halfD * 2, 1, 6, 10);
  leftWallGeo.translate(0, wallH * 0.5, 0);
  const leftWall = new THREE.Mesh(leftWallGeo, wallMat);
  leftWall.position.set(-halfW, floorY, 0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  tagArchPart(leftWall, 'leftWall', 'Left Wall', 'wall', true);

  const rightWallGeo = new THREE.BoxGeometry(wallT, wallH, halfD * 2, 1, 6, 10);
  rightWallGeo.translate(0, wallH * 0.5, 0);
  const rightWall = new THREE.Mesh(rightWallGeo, wallMat);
  rightWall.position.set(halfW, floorY, 0);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  tagArchPart(rightWall, 'rightWall', 'Right Wall', 'wall', true);

  const frontSegW = Math.max(0.6, halfW - doorHalfW);
  const frontSegCenter = doorHalfW + frontSegW * 0.5;
  const frontLeftWallGeo = new THREE.BoxGeometry(frontSegW, wallH, wallT, 5, 6, 1);
  frontLeftWallGeo.translate(0, wallH * 0.5, 0);
  const frontLeftWall = new THREE.Mesh(frontLeftWallGeo, wallMat);
  frontLeftWall.position.set(-frontSegCenter, floorY, halfD);
  frontLeftWall.castShadow = true;
  frontLeftWall.receiveShadow = true;
  tagArchPart(frontLeftWall, 'frontLeftWall', 'Front Left Wall', 'wall', true);

  const frontRightWallGeo = new THREE.BoxGeometry(frontSegW, wallH, wallT, 5, 6, 1);
  frontRightWallGeo.translate(0, wallH * 0.5, 0);
  const frontRightWall = new THREE.Mesh(frontRightWallGeo, wallMat);
  frontRightWall.position.set(frontSegCenter, floorY, halfD);
  frontRightWall.castShadow = true;
  frontRightWall.receiveShadow = true;
  tagArchPart(frontRightWall, 'frontRightWall', 'Front Right Wall', 'wall', true);

  // Doorway header beam above front entrance
  const doorH = Math.min(wallH - 0.55, 2.55);
  const doorHeaderH = Math.max(0.35, wallH - doorH);
  const doorHeader = new THREE.Mesh(
    new THREE.BoxGeometry(doorHalfW * 2 + 0.2, doorHeaderH, wallT + 0.06, 4, 2, 1),
    timberMat
  );
  doorHeader.position.set(0, floorY + doorH + doorHeaderH * 0.5, halfD);
  tagArchPart(doorHeader, 'timberTrim', 'Timber Framing & Beams', 'trim', true);
  root.add(backWall, leftWall, rightWall, frontLeftWall, frontRightWall, doorHeader);

  // Corner & intermediate timber framing posts + stone corner quoins + half-timber X-bracing
  for (const px of [-halfW, -doorHalfW, doorHalfW, halfW]) {
    for (const pz of [-halfD, halfD]) {
      if (Math.abs(px) === doorHalfW && pz < 0) continue;
      const post = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.14, wallH + 0.12, wallT + 0.14, 1, 5, 1), timberMat);
      post.position.set(px, floorY + wallH * 0.5, pz);
      post.castShadow = true;
      tagArchPart(post, 'timberTrim', 'Timber Framing & Beams', 'trim', true);
      root.add(post);
      if (!isScifi && !isModern && Math.abs(px) === halfW) {
        // Chamfered corner stone quoins anchoring timber corners into plinth
        for (let q = 0; q < 3; q++) {
          const quoin = new THREE.Mesh(
            new THREE.BoxGeometry(wallT + 0.24, 0.36, wallT + 0.24, 2, 2, 2),
            q % 2 === 0 ? stoneMat : darkStoneMat
          );
          quoin.position.set(px, floorY + 0.24 + q * 0.44, pz);
          quoin.castShadow = true;
          tagArchPart(quoin, 'stoneTrim', 'Corner Stonework & Sills', 'stone', true);
          root.add(quoin);
        }
      }
    }
  }

  if (!isScifi && !isModern && !isTemple) {
    // Upper half-timber horizontal wall plate & refined X-bracing on front & side walls
    for (const zWall of [-halfD, halfD]) {
      const topPlate = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.14, 0.14, wallT + 0.12, 6, 1, 1), timberMat);
      topPlate.position.set(0, floorY + wallH - 0.12, zWall);
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.08, 0.1, wallT + 0.1, 6, 1, 1), timberMat);
      midRail.position.set(0, floorY + wallH * 0.44, zWall);
      tagArchPart(topPlate, 'timberTrim', 'Timber Framing & Beams', 'trim', true);
      tagArchPart(midRail, 'timberTrim', 'Timber Framing & Beams', 'trim', true);
      root.add(topPlate, midRail);
    }
    const braceLen = Math.hypot(frontSegW * 0.86, wallH * 0.44);
    const braceAng = Math.atan2(wallH * 0.44, frontSegW * 0.86);
    for (const side of [-1, 1]) {
      for (const diag of [-1, 1]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(braceLen, 0.09, wallT + 0.1, 4, 1, 1), timberMat);
        brace.position.set(side * frontSegCenter, floorY + wallH * 0.72, halfD);
        brace.rotation.z = diag * braceAng;
        tagArchPart(brace, 'timberTrim', 'Timber Framing & Beams', 'trim', true);
        root.add(brace);
      }
      const sidePlate = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.12, 0.14, halfD * 2 + 0.14, 1, 1, 6), timberMat);
      sidePlate.position.set(side * halfW, floorY + wallH - 0.12, 0);
      tagArchPart(sidePlate, 'timberTrim', 'Timber Framing & Beams', 'trim', true);
      root.add(sidePlate);
    }
  }

  // Paned Windows on Front, Left, and Right Walls
  const addWindow = (wx: number, wy: number, wz: number, rotY: number, winW = 1.38, winH = 1.12) => {
    const winGroup = new THREE.Group();
    winGroup.position.set(wx, wy, wz);
    winGroup.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.18, winH + 0.18, wallT + 0.12), timberMat);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, wallT + 0.16), windowGlassMat);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.07, winH, wallT + 0.18), timberMat);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.07, wallT + 0.18), timberMat);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.34, 0.1, wallT + 0.32), stoneMat);
    sill.position.y = -winH * 0.5 - 0.06;
    tagArchPart(frame, 'timberTrim', 'Timber Framing & Beams', 'trim', true);
    tagArchPart(mullionV, 'timberTrim', 'Timber Framing & Beams', 'trim', true);
    tagArchPart(mullionH, 'timberTrim', 'Timber Framing & Beams', 'trim', true);
    tagArchPart(sill, 'stoneTrim', 'Corner Stonework & Sills', 'stone', true);
    pane.userData.skipArchPick = true;
    pane.userData.noVertexWeathering = true;
    winGroup.add(frame, pane, mullionV, mullionH, sill);
    root.add(winGroup);
  };
  addWindow(-frontSegCenter, floorY + wallH * 0.52, halfD, 0);
  addWindow(frontSegCenter, floorY + wallH * 0.52, halfD, 0);
  addWindow(-halfW, floorY + wallH * 0.52, -halfD * 0.32, Math.PI / 2);
  addWindow(-halfW, floorY + wallH * 0.52, halfD * 0.34, Math.PI / 2);
  addWindow(halfW, floorY + wallH * 0.52, -halfD * 0.32, Math.PI / 2);
  addWindow(halfW, floorY + wallH * 0.52, halfD * 0.34, Math.PI / 2);

  // 3. Hinged Interactive Front Door (swings open when player presses E / Use)
  const frontDoorPivot = new THREE.Group();
  frontDoorPivot.position.set(-doorHalfW, floorY, halfD);
  const doorW = doorHalfW * 2;
  const doorLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(doorW, doorH, 0.16, 4, 5, 1),
    new THREE.MeshStandardMaterial({
      color: isScifi ? '#0284C7' : '#5C371C',
      roughness: 0.75,
      metalness: isScifi ? 0.5 : 0.08,
    })
  );
  doorLeaf.position.set(doorW * 0.5, doorH * 0.5, 0);
  doorLeaf.castShadow = true;
  tagArchPart(doorLeaf, 'frontDoor', 'Front Door', 'door', true);
  frontDoorPivot.add(doorLeaf);

  // Iron hinge straps & brass door ring handle on both faces of door
  for (const hy of [0.55, doorH - 0.55]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.72, 0.1, 0.2), ironMat);
    strap.position.set(doorW * 0.38, hy, 0);
    strap.userData.skipArchPick = true;
    frontDoorPivot.add(strap);
  }
  const doorHandle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 14), goldMat);
  doorHandle.position.set(doorW - 0.32, doorH * 0.48, 0.12);
  doorHandle.userData.skipArchPick = true;
  const doorHandleBack = doorHandle.clone();
  doorHandleBack.position.z = -0.12;
  doorHandleBack.userData.skipArchPick = true;
  frontDoorPivot.add(doorHandle, doorHandleBack);
  root.add(frontDoorPivot);

  // 4. Interior Wall Lanterns & Framed Wall Pictures (for ALL walk-in buildings)
  const addWallLantern = (lx: number, ly: number, lz: number) => {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.24), ironMat);
    bracket.position.set(lx, ly + 0.14, lz);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.28, 6), lanternGlowMat);
    lantern.position.set(lx, ly, lz);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.12, 6), ironMat);
    cap.position.set(lx, ly + 0.18, lz);
    const halo = createStylizedLanternHaloMesh(0.46, false);
    halo.position.set(lx, ly, lz);
    const lightPool = createSoftVolumetricLightPoolMesh(0.18, 1.38, 2.15, false);
    lightPool.position.set(lx, ly - 1.05, lz);
    bracket.userData.skipArchPick = true;
    lantern.userData.skipArchPick = true;
    cap.userData.skipArchPick = true;
    halo.userData.skipArchPick = true;
    halo.userData.noVertexWeathering = true;
    lightPool.userData.skipArchPick = true;
    lightPool.userData.noVertexWeathering = true;
    root.add(bracket, lantern, cap, halo, lightPool);
  };
  addWallLantern(-halfW + 0.32, floorY + wallH * 0.68, -halfD * 0.45);
  addWallLantern(-halfW + 0.32, floorY + wallH * 0.68, halfD * 0.45);
  addWallLantern(halfW - 0.32, floorY + wallH * 0.68, -halfD * 0.45);
  addWallLantern(halfW - 0.32, floorY + wallH * 0.68, halfD * 0.45);
  addWallLantern(-doorHalfW - 0.45, floorY + 2.15, halfD + 0.28);
  addWallLantern(doorHalfW + 0.45, floorY + 2.15, halfD + 0.28);

  // Framed Wall Pictures / Paintings hanging on interior walls
  const pictureColors = ['#1D4ED8', '#15803D', '#B45309', '#7E22CE', '#BE123C'];
  const addFramedPicture = (px: number, py: number, pz: number, rotY: number, colorIdx: number) => {
    const picGroup = new THREE.Group();
    picGroup.position.set(px, py, pz);
    picGroup.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.82, 0.08), goldMat);
    const canvas = new THREE.Mesh(
      new THREE.BoxGeometry(0.98, 0.66, 0.1),
      new THREE.MeshStandardMaterial({
        color: pictureColors[colorIdx % pictureColors.length],
        roughness: 0.55,
      })
    );
    const sunMotif = new THREE.Mesh(new THREE.CircleGeometry(0.14, 12), lanternGlowMat);
    sunMotif.position.set(0.18, 0.1, 0.06);
    picGroup.add(frame, canvas, sunMotif);
    root.add(picGroup);
  };
  addFramedPicture(0.2, floorY + wallH * 0.58, -halfD + 0.22, 0, 0);
  addFramedPicture(-halfW + 0.22, floorY + wallH * 0.58, 0, Math.PI / 2, 1);
  addFramedPicture(halfW - 0.22, floorY + wallH * 0.58, 0, -Math.PI / 2, 2);

  // Helper to build a refined compact dining table with benches
  const addTableWithBenches = (tx: number, tz: number, tableW = 1.85, tableD = 0.92, withCandles = true) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, floorY, tz);
    const top = new THREE.Mesh(new THREE.BoxGeometry(tableW, 0.1, tableD), furnitureWoodMat);
    top.position.y = 0.74;
    top.castShadow = true;
    top.receiveShadow = true;
    tGroup.add(top);
    for (const [lx, lz] of [
      [-tableW * 0.42, -tableD * 0.38],
      [tableW * 0.42, -tableD * 0.38],
      [-tableW * 0.42, tableD * 0.38],
      [tableW * 0.42, tableD * 0.38],
    ]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.72, 6), timberMat);
      leg.position.set(lx, 0.36, lz);
      tGroup.add(leg);
    }
    for (const bz of [-tableD * 0.78, tableD * 0.78]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(tableW * 0.9, 0.075, 0.32), furnitureWoodMat);
      bench.position.set(0, 0.42, bz);
      bench.castShadow = true;
      tGroup.add(bench);
    }
    if (withCandles) {
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.045, 0.16, 8), lanternGlowMat);
      candle.position.set(0, 0.87, 0);
      const mug1 = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.074, 0.15, 8), timberMat);
      mug1.position.set(-0.42, 0.86, 0.18);
      const mug2 = mug1.clone();
      mug2.position.set(0.44, 0.86, -0.18);
      tGroup.add(candle, mug1, mug2);
    }
    root.add(tGroup);
  };

  // 5. Building-Specific Detailed Interiors & Animated NPCs
  if (spec.buildingType === 'tavern') {
    // A. Roaring Stone Fireplace on Back-Left Wall
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.6, 1.3), stoneMat);
    hearth.position.set(-3.2, floorY + 1.3, -halfD + 0.72);
    hearth.castShadow = true;
    const firebox = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 1.15, 0.65),
      new THREE.MeshBasicMaterial({ color: '#1A0F0A' })
    );
    firebox.position.set(-3.2, floorY + 0.62, -halfD + 1.12);
    const embers = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.42, 1),
      new THREE.MeshStandardMaterial({ color: '#FF6D00', emissive: '#FF3D00', emissiveIntensity: 2.1 })
    );
    embers.position.set(-3.2, floorY + 0.42, -halfD + 1.18);
    const mantleBeam = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.22, 1.5), timberMat);
    mantleBeam.position.set(-3.2, floorY + 1.65, -halfD + 0.75);
    root.add(hearth, firebox, embers, mantleBeam);

    // B. Long Oak Bar Counter + Stacked Kegs + Bartender Behind the Bar
    const barCounter = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.12, 0.95), furnitureWoodMat);
    barCounter.position.set(2.2, floorY + 0.56, -2.9);
    barCounter.castShadow = true;
    const barTop = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.12, 1.12), timberMat);
    barTop.position.set(2.2, floorY + 1.14, -2.9);
    root.add(barCounter, barTop);

    // Back bar kegs & bottle shelves
    for (const kx of [0.6, 2.2, 3.8]) {
      const keg = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 0.78, 10), furnitureWoodMat);
      keg.rotation.x = Math.PI / 2;
      keg.position.set(kx, floorY + 1.35, -halfD + 0.62);
      keg.castShadow = true;
      root.add(keg);
    }

    // Bartender NPC standing behind the bar counter
    const bartender = buildMiniVillagerFigure({
      profileKeyOrSeed: 'rpg_bartender',
      tunicColor: '#7C2D12',
      hairColor: '#451A03',
      apronColor: '#F5F5F4',
    });
    bartender.root.position.set(2.2, floorY, -4.15);
    root.add(bartender.root);

    // C. Multiple Dining Tables & Benches with Seated Patrons Chatting & Raising Mugs
    const tableCoords: [number, number][] = [
      [-3.7, -0.3],
      [-3.7, 2.7],
      [3.1, 0.2],
      [3.1, 2.9],
    ];
    const patronColors = ['#1E40AF', '#9A3412', '#166534', '#6B21A8', '#0F766E', '#991B1B'];
    const tavernPatrons: {
      head: THREE.Group;
      armR: THREE.Group;
      phase: number;
      customInst?: CustomModelInstance;
    }[] = [];
    tableCoords.forEach(([tx, tz], idx) => {
      addTableWithBenches(tx, tz, 2.2, 1.08, true);
      // 1-2 seated patrons per table
      for (const side of idx % 2 === 0 ? [-1, 1] : [1]) {
        const pIdx = tavernPatrons.length;
        const patronSeed = `patron_${pIdx % 6}`;
        const patron = buildMiniVillagerFigure({
          profileKeyOrSeed: patronSeed,
          tunicColor: patronColors[pIdx % patronColors.length],
          hairColor: pIdx % 2 === 0 ? '#3B2314' : '#B45309',
          seated: true,
        });
        patron.root.position.set(tx + (side > 0 ? -0.35 : 0.35), floorY, tz + side * 0.82);
        patron.root.rotation.y = side > 0 ? Math.PI : 0;
        const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.07, 0.15, 8), goldMat);
        if (patron.rightHandBone) {
          mug.position.set(0, -0.02, 0.055);
          mug.rotation.x = Math.PI * 0.35;
          patron.rightHandBone.add(mug);
        } else {
          patron.armR.rotation.x = -0.85;
          mug.position.set(0, -0.44, 0.08);
          patron.armR.add(mug);
        }
        root.add(patron.root);
        tavernPatrons.push({
          head: patron.head,
          armR: patron.armR,
          phase: pIdx * 1.3,
          customInst: patron.customInst,
        });
      }
    });
    root.userData.tavernPatrons = tavernPatrons;
    root.userData.bartenderNpc = bartender;

    // D. Wooden Staircase & Upstairs Inn Mezzanine Loft with Beds
    const loftY = floorY + 2.55;
    const loftDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 3.8), furnitureWoodMat);
    loftDeck.position.set(-halfW + 2.3, loftY, -halfD + 2.0);
    loftDeck.castShadow = true;
    loftDeck.receiveShadow = true;
    const loftRailing = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.72, 0.12), timberMat);
    loftRailing.position.set(-halfW + 2.3, loftY + 0.42, -halfD + 3.85);
    root.add(loftDeck, loftRailing);

    // Stairs leading up to the Upstairs Inn Loft along left wall
    const stepCount = 8;
    for (let sIdx = 0; sIdx < stepCount; sIdx++) {
      const stepT = (sIdx + 1) / stepCount;
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.38), furnitureWoodMat);
      step.position.set(-halfW + 0.75, floorY + stepT * 2.45, 2.2 - sIdx * 0.42);
      step.castShadow = true;
      root.add(step);
    }

    // Two Cozy Upstairs Inn Beds on the Loft
    const quiltMat1 = new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.8 });
    const quiltMat2 = new THREE.MeshStandardMaterial({ color: '#1D4ED8', roughness: 0.8 });
    const pillowMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.75 });
    for (let b = 0; b < 2; b++) {
      const bx = -halfW + 1.25 + b * 1.85;
      const bz = -halfD + 1.45;
      const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 1.95), timberMat);
      bedFrame.position.set(bx, loftY + 0.22, bz);
      const mattress = new THREE.Mesh(
        new THREE.BoxGeometry(1.04, 0.18, 1.82),
        b === 0 ? quiltMat1 : quiltMat2
      );
      mattress.position.set(bx, loftY + 0.42, bz);
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.12, 0.38), pillowMat);
      pillow.position.set(bx, loftY + 0.54, bz - 0.64);
      root.add(bedFrame, mattress, pillow);
    }
  } else if (spec.buildingType === 'blacksmith') {
    // A. Roaring Red-Hot Coal Forge with Chimney Hood & Bellows
    const forgeHearth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.25, 2.2), darkStoneMat);
    forgeHearth.position.set(-2.3, floorY + 0.62, -2.5);
    forgeHearth.castShadow = true;
    const forgeHood = new THREE.Mesh(new THREE.ConeGeometry(1.65, 1.85, 4), stoneMat);
    forgeHood.position.set(-2.3, floorY + 2.65, -2.5);
    forgeHood.rotation.y = Math.PI / 4;
    const redHotCoals = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.75, 1),
      new THREE.MeshStandardMaterial({
        color: '#FF5722',
        emissive: '#FF2A00',
        emissiveIntensity: 2.4,
        roughness: 0.3,
      })
    );
    redHotCoals.scale.set(1.2, 0.45, 1.1);
    redHotCoals.position.set(-2.3, floorY + 1.28, -2.45);
    root.add(forgeHearth, forgeHood, redHotCoals);

    // B. Heavy Iron Anvil on Oak Stump with Glowing Red-Hot Metal Blade
    const anvilStump = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.64, 10), timberMat);
    anvilStump.position.set(-0.4, floorY + 0.32, -0.8);
    const anvilBody = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.38, 0.42), ironMat);
    anvilBody.position.set(-0.4, floorY + 0.82, -0.8);
    anvilBody.castShadow = true;
    const anvilHorn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.45, 6), ironMat);
    anvilHorn.rotation.z = -Math.PI / 2;
    anvilHorn.position.set(0.22, floorY + 0.85, -0.8);

    const hotMetalMat = new THREE.MeshStandardMaterial({
      color: '#FFAB40',
      emissive: '#FF3D00',
      emissiveIntensity: 2.6,
      roughness: 0.25,
    });
    const hotBlade = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.06, 0.14), hotMetalMat);
    hotBlade.position.set(-0.35, floorY + 1.04, -0.8);
    root.add(anvilStump, anvilBody, anvilHorn, hotBlade);

    // C. Animated Blacksmith Forging with a Large Hammer & Flying Sparks!
    const smith = buildMiniVillagerFigure({
      profileKeyOrSeed: 'rpg_blacksmith',
      tunicColor: '#44403C',
      hairColor: '#1C1917',
      skinColor: '#E0AC8B',
      apronColor: '#5C3419',
    });
    smith.root.position.set(-0.4, floorY, -1.62);
    smith.root.rotation.y = 0; // faces +Z toward the anvil

    // Large Two-Pound Forging Hammer attached to smith's right hand
    const hammerGroup = new THREE.Group();
    const hShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.56, 8), timberMat);
    hShaft.rotation.x = Math.PI * 0.45;
    hShaft.position.set(0, 0.04, 0.20);
    const hHead = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.16), ironMat);
    hHead.position.set(0, 0.06, 0.46);
    hammerGroup.add(hShaft, hHead);
    if (smith.rightHandBone) {
      hammerGroup.position.set(0, -0.02, 0.02);
      smith.rightHandBone.add(hammerGroup);
    } else {
      hammerGroup.position.set(0, -0.4, 0.08);
      smith.armR.add(hammerGroup);
    }

    // Tongs in smith's left hand gripping the glowing metal
    const tongs = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.46, 6), ironMat);
    tongs.rotation.x = Math.PI * 0.45;
    if (smith.leftHandBone) {
      tongs.position.set(0, -0.02, 0.22);
      smith.leftHandBone.add(tongs);
    } else {
      tongs.position.set(0, -0.38, 0.28);
      smith.armL.rotation.x = -0.95;
      smith.armL.add(tongs);
    }
    root.add(smith.root);

    // Flying Spark Particles bursting from the anvil impact point
    const sparksGroup = new THREE.Group();
    sparksGroup.position.set(-0.35, floorY + 1.06, -0.8);
    const sparkMat = new THREE.MeshBasicMaterial({ color: '#FDE047' });
    const sparkDirections: [number, number, number][] = [];
    for (let sp = 0; sp < 14; sp++) {
      const ang = (sp / 14) * Math.PI * 2;
      const spMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), sparkMat);
      sparksGroup.add(spMesh);
      sparkDirections.push([
        Math.cos(ang) * (0.45 + (sp % 3) * 0.22),
        0.55 + (sp % 4) * 0.25,
        Math.sin(ang) * (0.45 + ((sp + 1) % 3) * 0.22),
      ]);
    }
    root.add(sparksGroup);

    root.userData.blacksmithHammerer = {
      armR: smith.armR,
      torso: smith.torso,
      head: smith.head,
      customInst: smith.customInst,
      hotBlade,
      sparksGroup,
      sparkDirections,
    };

    // D. Weapon Racks, Quenching Barrel & Workbenches
    const quenchBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.4, 0.88, 10), furnitureWoodMat);
    quenchBarrel.position.set(1.1, floorY + 0.44, -1.2);
    const weaponRack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.55, 0.45), timberMat);
    weaponRack.position.set(2.8, floorY + 0.78, -halfD + 0.55);
    root.add(quenchBarrel, weaponRack);
    addTableWithBenches(2.9, 1.4, 2.2, 1.0, true);
  } else {
    // Cottage, Stone Temple, Sci-Fi Outpost, or Modern Lodge Interior Furnishings
    addTableWithBenches(-2.1, -0.6, 2.2, 1.05, true);
    addTableWithBenches(2.2, 1.2, 2.0, 0.95, true);

    if (isTemple) {
      // Glowing Rune Altar in back center
      const altar = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 0.92, 8), stoneMat);
      altar.position.set(0, floorY + 0.46, -2.4);
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshStandardMaterial({ color: '#34D399', emissive: '#10B981', emissiveIntensity: 1.5 })
      );
      crystal.position.set(0, floorY + 1.45, -2.4);
      crystal.userData.floatSpin = true;
      root.add(altar, crystal);
    } else if (isScifi) {
      // Holographic Command Projector Table
      const holoBase = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.35, 0.85, 12), stoneMat);
      holoBase.position.set(0, floorY + 0.42, -1.8);
      const holoGlobe = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 14, 12),
        new THREE.MeshStandardMaterial({
          color: '#38BDF8',
          emissive: '#0284C7',
          emissiveIntensity: 1.4,
          wireframe: true,
        })
      );
      holoGlobe.position.set(0, floorY + 1.38, -1.8);
      holoGlobe.userData.floatSpin = true;
      root.add(holoBase, holoGlobe);
    } else {
      // Cozy Fireplace & Bookshelf for Cottage / Modern Lodge
      const hearth = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.2, 1.05), stoneMat);
      hearth.position.set(0, floorY + 1.1, -halfD + 0.62);
      const embers = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), lanternGlowMat);
      embers.position.set(0, floorY + 0.38, -halfD + 0.96);
      root.add(hearth, embers);
    }
  }

  // 6. Pitched Intact Roof Group (kept visible in 'close' interior camera with dormers & stone chimney)
  const cutawayRoofGroup = new THREE.Group();
  const roofPeakH = spec.buildingType === 'tavern' ? 3.2 : 2.6;
  const roofCone = new THREE.Mesh(
    new THREE.ConeGeometry(Math.max(halfW, halfD) * 1.46, roofPeakH, 4, 4),
    roofMat
  );
  roofCone.position.y = floorY + wallH + roofPeakH * 0.48;
  roofCone.rotation.y = Math.PI / 4;
  roofCone.scale.set((halfW + 0.55) / Math.max(halfW, halfD), 1, (halfD + 0.55) / Math.max(halfW, halfD));
  roofCone.castShadow = true;
  tagArchPart(roofCone, 'roofMain', 'Pitched Roof', 'roof', true);
  cutawayRoofGroup.add(roofCone);

  // Pitched Dormer Windows along front roof slope for classic fantasy village silhouette
  if (!isScifi && !isModern && !isTemple) {
    const dormerOffsets = spec.buildingType === 'tavern' ? [-2.2, 2.2] : [0];
    for (const dx of dormerOffsets) {
      const dBox = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 1.3, 3, 3, 3), wallMat);
      dBox.position.set(dx, floorY + wallH + 0.68, halfD * 0.62);
      dBox.castShadow = true;
      tagArchPart(dBox, 'dormerWalls', 'Dormer Walls', 'wall', true);
      const dRoof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.68, 4, 2), roofMat);
      dRoof.rotation.y = Math.PI / 4;
      dRoof.position.set(dx, floorY + wallH + 1.44, halfD * 0.62);
      tagArchPart(dRoof, 'dormerRoofs', 'Dormer Roofs', 'roof', true);
      const dPane = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.55, 0.1), windowGlassMat);
      dPane.position.set(dx, floorY + wallH + 0.72, halfD * 0.62 + 0.64);
      dPane.userData.skipArchPick = true;
      dPane.userData.noVertexWeathering = true;
      cutawayRoofGroup.add(dBox, dRoof, dPane);
    }
  }

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.5, 1.05, 3, 5, 3), stoneMat);
  chimney.position.set(-halfW * 0.52, floorY + wallH + 1.5, -halfD * 0.52);
  chimney.castShadow = true;
  tagArchPart(chimney, 'chimney', 'Stone Chimney', 'stone', true);
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.16, 1.25, 2, 1, 2), darkStoneMat);
  chimneyCap.position.set(-halfW * 0.52, floorY + wallH + 2.78, -halfD * 0.52);
  tagArchPart(chimneyCap, 'chimney', 'Stone Chimney', 'stone', true);
  cutawayRoofGroup.add(chimney, chimneyCap);

  // Hanging Building Signboard above Front Entrance
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.58, 0.14, 4, 2, 1), goldMat);
  signBoard.position.set(0, floorY + wallH - 0.15, halfD + 0.32);
  tagArchPart(signBoard, 'signBoard', 'Hanging Signboard', 'sign', true);
  root.add(signBoard, cutawayRoofGroup);

  root.userData.walkInBuilding = true;
  root.userData.walkInSpec = spec;
  root.userData.cutawayRoofGroup = cutawayRoofGroup;
  root.userData.frontDoorPivot = frontDoorPivot;
  return root;
}

export function updateRpgLivingVillageAnimations(mesh: THREE.Object3D, elapsed: number): void {
  const ud = mesh.userData;
  if (!ud) return;
  const prevElapsed = typeof ud._prevRpgElapsed === 'number' ? ud._prevRpgElapsed : elapsed - 0.016;
  const dt = THREE.MathUtils.clamp(elapsed - prevElapsed, 0.001, 0.05);
  ud._prevRpgElapsed = elapsed;

  // 1. Blacksmith hammering red-hot metal over the forge with flying sparks bursting on impact
  if (ud.blacksmithHammerer) {
    const bh = ud.blacksmithHammerer as {
      armR: THREE.Group;
      torso: THREE.Group;
      head: THREE.Group;
      customInst?: CustomModelInstance;
      hotBlade: THREE.Mesh;
      sparksGroup: THREE.Group;
      sparkDirections: [number, number, number][];
    };
    const cyclePeriod = 1.15;
    const phase = (elapsed % cyclePeriod) / cyclePeriod; // 0 -> 1
    if (bh.customInst) {
      bh.customInst.setAction(phase < 0.75 ? 'chopWood' : 'tinker', 0.08);
      bh.customInst.setHeadLookTarget(0, -0.18, 0.7);
      bh.customInst.update(dt, 1.35);
    } else {
      // Wind up from 0..0.55, rapid downward hammer strike 0.55..0.72, rebound 0.72..1.0
      let armAngle = -0.95;
      let torsoLean = 0;
      if (phase < 0.55) {
        const u = phase / 0.55;
        armAngle = -0.95 - Math.sin(u * Math.PI * 0.5) * 1.15; // raise hammer high
        torsoLean = -u * 0.14;
      } else if (phase < 0.72) {
        const u = (phase - 0.55) / 0.17;
        armAngle = -2.1 + u * 1.55; // slam down onto anvil
        torsoLean = -0.14 + u * 0.34;
      } else {
        const u = (phase - 0.72) / 0.28;
        armAngle = -0.55 - u * 0.4;
        torsoLean = 0.2 * (1 - u);
      }
      bh.armR.rotation.x = armAngle;
      bh.torso.rotation.x = torsoLean;
    }

    // Spark burst starts at phase = 0.70 when hammer strikes the glowing blade
    const sparksVisible = phase >= 0.68 || phase < 0.18;
    bh.sparksGroup.visible = sparksVisible;
    if (sparksVisible) {
      const burstT = phase >= 0.68 ? (phase - 0.68) / 0.32 : 0.6 + phase * 2.0;
      const children = bh.sparksGroup.children;
      for (let i = 0; i < children.length; i++) {
        const sp = children[i];
        const dir = bh.sparkDirections[i] ?? [0.4, 0.6, 0.4];
        sp.position.set(
          dir[0] * burstT * 1.35,
          dir[1] * burstT * 1.1 - burstT * burstT * 1.45,
          dir[2] * burstT * 1.35
        );
        const sc = Math.max(0.05, 1.25 - burstT * 0.95);
        sp.scale.setScalar(sc);
      }
    }
    // Pulse red-hot blade emissive glow on strike
    const mat = bh.hotBlade.material as THREE.MeshStandardMaterial;
    if (mat && 'emissiveIntensity' in mat) {
      mat.emissiveIntensity = phase >= 0.68 && phase <= 0.85 ? 3.8 : 2.3 + Math.sin(elapsed * 8) * 0.3;
    }
  }

  // 2. Tavern seated patrons chatting & toasting mugs + Bartender behind the bar
  if (ud.tavernPatrons) {
    const patrons = ud.tavernPatrons as {
      head: THREE.Group;
      armR: THREE.Group;
      phase: number;
      customInst?: CustomModelInstance;
    }[];
    for (let i = 0; i < patrons.length; i++) {
      const p = patrons[i];
      if (p.customInst) {
        p.customInst.setAction('sit', 0.12);
        p.customInst.setHeadLookTarget(
          Math.sin(elapsed * 1.4 + p.phase) * 0.32,
          Math.cos(elapsed * 1.9 + p.phase) * 0.08,
          0.75
        );
        p.customInst.setSeatedWave(Math.sin(elapsed * 1.3 + p.phase) > 0.35);
        p.customInst.update(dt, 1);
      } else {
        p.head.rotation.y = Math.sin(elapsed * 1.7 + p.phase) * 0.28;
        p.head.rotation.x = Math.cos(elapsed * 2.3 + p.phase) * 0.08;
        const toastWave = Math.max(0, Math.sin(elapsed * 1.4 + p.phase));
        p.armR.rotation.x = -0.85 - toastWave * 0.52;
      }
    }
  }
  if (ud.bartenderNpc) {
    const bt = ud.bartenderNpc as {
      root: THREE.Group;
      head: THREE.Group;
      armR: THREE.Group;
      customInst?: CustomModelInstance;
    };
    bt.root.rotation.y = Math.sin(elapsed * 0.9) * 0.35;
    if (bt.customInst) {
      bt.customInst.setAction('idle', 0.12);
      bt.customInst.setHeadLookTarget(Math.cos(elapsed * 1.5) * 0.28, 0, 0.72);
      bt.customInst.setWaveOverlay(Math.sin(elapsed * 0.9) > 0.42);
      bt.customInst.update(dt, 1);
    } else {
      bt.head.rotation.y = Math.cos(elapsed * 1.5) * 0.25;
      bt.armR.rotation.z = Math.sin(elapsed * 4.5) * 0.22;
    }
  }

  // 3. Villager raking their yard
  if (ud.rakingVillager) {
    const rv = ud.rakingVillager as {
      torso: THREE.Group;
      armL: THREE.Group;
      armR: THREE.Group;
      rakePivot: THREE.Group;
      customInst?: CustomModelInstance;
    };
    const sweep = Math.sin(elapsed * 2.8);
    if (rv.customInst) {
      rv.customInst.setAction('rake', 0.12);
      rv.customInst.setHeadLookTarget(sweep * 0.18, -0.18, 0.65);
      rv.customInst.update(dt, 1);
    } else {
      rv.torso.rotation.y = sweep * 0.24;
      rv.torso.rotation.x = 0.12 + Math.abs(sweep) * 0.08;
    }
    rv.rakePivot.rotation.x = sweep * 0.28;
    rv.rakePivot.rotation.z = Math.cos(elapsed * 2.8) * 0.16;
  }

  // 4. Tethered saddle horses outside the tavern
  if (ud.tetheredHorses) {
    const horses = ud.tetheredHorses as {
      headPivot: THREE.Group;
      tailPivot: THREE.Group;
      phase: number;
    }[];
    for (let i = 0; i < horses.length; i++) {
      const h = horses[i];
      h.headPivot.rotation.x = Math.sin(elapsed * 1.6 + h.phase) * 0.14;
      h.headPivot.rotation.y = Math.cos(elapsed * 1.1 + h.phase) * 0.1;
      h.tailPivot.rotation.z = Math.sin(elapsed * 3.2 + h.phase) * 0.26;
    }
  }

  // 5. River Sawmill Waterwheel & Hilltop Windmill Lattice Sails
  if (ud.spinningWaterwheel) {
    (ud.spinningWaterwheel as THREE.Group).rotation.x = elapsed * 1.15;
  }
  if (ud.spinningWindmillRotor) {
    (ud.spinningWindmillRotor as THREE.Group).rotation.z = elapsed * 0.85;
  }

  // 6. Pasture Livestock (Grazing Cows & Rooting Pigs)
  if (ud.grazingCow) {
    const gc = ud.grazingCow as { headPivot: THREE.Group; tailPivot: THREE.Group; phase: number };
    gc.headPivot.rotation.x = 0.24 + Math.sin(elapsed * 1.2 + gc.phase) * 0.18;
    gc.tailPivot.rotation.z = Math.sin(elapsed * 2.8 + gc.phase) * 0.24;
  }
  if (ud.rootingPig) {
    const rp = ud.rootingPig as { headPivot: THREE.Group; phase: number };
    rp.headPivot.rotation.x = 0.18 + Math.sin(elapsed * 3.2 + rp.phase) * 0.16;
    rp.headPivot.rotation.y = Math.cos(elapsed * 1.7 + rp.phase) * 0.12;
  }
}


export function buildRpgCustomPropOrBuildingMesh(entity: LevelEntity): THREE.Group | null {
  const lowerName = entity.name.toLowerCase();
  const lowerNotes = (entity.notes ?? '').toLowerCase();

  // Check if this prop is a Full-Sized Walk-In Building (Medieval, Modern, or Sci-Fi)
  const walkInSpec = getWalkInBuildingSpec(entity);
  if (walkInSpec) {
    return buildWalkInBuildingMesh(entity, walkInSpec);
  }

  const isRpg =
    lowerNotes.includes('rpg') ||
    isRopeBridgeEntity(entity) ||
    isStoneArchBridgeEntity(entity) ||
    lowerName.includes('cutaway') ||
    lowerName.includes('weathered stone') ||
    lowerName.includes('stone path') ||
    lowerName.includes('wandering chicken') ||
    lowerName.includes('chicken') ||
    lowerName.includes('village well') ||
    lowerName.includes('stone well') ||
    lowerName.includes('hollow magic tree') ||
    lowerName.includes('tropical') ||
    lowerName.includes('distressed') ||
    lowerName.includes('fence') ||
    lowerName.includes('hanging lamp') ||
    lowerName.includes('lamp post') ||
    lowerNotes.includes('hanginglamppost') ||
    lowerName.includes('horse') ||
    lowerNotes.includes('tetheredhorses') ||
    lowerName.includes('raking') ||
    lowerNotes.includes('rakingvillager') ||
    lowerName.includes('watermill') ||
    lowerName.includes('sawmill') ||
    lowerNotes.includes('watermill') ||
    lowerName.includes('windmill') ||
    lowerNotes.includes('windmill') ||
    lowerName.includes('market stall') ||
    lowerNotes.includes('marketstall') ||
    lowerName.includes('crossroads signpost') ||
    lowerNotes.includes('crossroadssignpost') ||
    lowerName.includes('cow') ||
    lowerName.includes('pig');

  if (!isRpg) return null;

  const root = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#6E737B', roughness: 0.9 });
  const darkStoneMat = new THREE.MeshStandardMaterial({ color: '#4B5058', roughness: 0.92 });
  const mossMat = new THREE.MeshStandardMaterial({ color: '#3F6E38', roughness: 0.88 });
  const timberMat = new THREE.MeshStandardMaterial({ color: '#5A3A22', roughness: 0.85 });
  const weatheredWoodMat = new THREE.MeshStandardMaterial({ color: '#7D583A', roughness: 0.88 });
  const plasterMat = new THREE.MeshStandardMaterial({ color: entity.styleTint ?? '#DFD3BE', roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#6E3224', roughness: 0.82 });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: '#FFB74D',
    emissive: '#FF8F00',
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });

  // 1. Cutaway Isometric Interior Diorama
  if (
    lowerNotes.includes('interior') ||
    lowerName.includes('cutaway') ||
    lowerName.includes('interior')
  ) {
    const isCave = lowerNotes.includes('cave') || lowerName.includes('cave');
    const wallMat = isCave ? darkStoneMat : plasterMat;
    const floorMat = isCave
      ? new THREE.MeshStandardMaterial({ color: '#3D4047', roughness: 0.92 })
      : weatheredWoodMat;

    const floor = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.18, 7.6), floorMat);
    floor.position.y = 0.09;
    floor.receiveShadow = true;
    root.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.8, 0.28), wallMat);
    backWall.position.set(0, 1.48, -3.66);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.8, 7.6), wallMat);
    leftWall.position.set(-3.66, 1.48, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    root.add(backWall, leftWall);

    const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.85, 0.82), stoneMat);
    hearth.position.set(-1.1, 0.98, -3.15);
    hearth.castShadow = true;
    const fireEmbers = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), warmGlowMat);
    fireEmbers.position.set(-1.1, 0.42, -2.85);
    root.add(hearth, fireEmbers);

    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 1.15), timberMat);
    tableTop.position.set(0.85, 0.76, 0.45);
    tableTop.castShadow = true;
    root.add(tableTop);
    return root;
  }

  // 2. River-Spanning Wooden Slat & Rope Bridge (13.6m span along Z axis across the water gorge)
  if (isRopeBridgeEntity(entity)) {
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#A38655', roughness: 0.92 });
    const halfSpan = 6.8;
    const halfWidth = 1.82;

    // 4 heavy timber anchor bents on the north and south cliff banks + mid-span posts
    for (const pz of [-halfSpan + 0.3, -halfSpan * 0.48, 0, halfSpan * 0.48, halfSpan - 0.3]) {
      const u = Math.min(1, Math.abs(pz) / halfSpan);
      const camberY = (1 - u * u) * 0.28;
      for (const px of [-halfWidth, halfWidth]) {
        const isEndPost = Math.abs(pz) > halfSpan - 0.8;
        const postH = isEndPost ? 1.75 : 1.18;
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(isEndPost ? 0.15 : 0.09, isEndPost ? 0.18 : 0.11, postH, 8),
          timberMat
        );
        post.position.set(px, camberY + postH * 0.48, pz);
        post.rotation.z = px > 0 ? -0.04 : 0.04;
        post.castShadow = true;
        root.add(post);
      }
    }

    // Arched bottom deck cables & upper rope handrails running along both sides
    const segs = 14;
    for (const sideX of [-halfWidth, halfWidth]) {
      for (let i = 0; i < segs; i++) {
        const z0 = -halfSpan + (i / segs) * (halfSpan * 2);
        const z1 = -halfSpan + ((i + 1) / segs) * (halfSpan * 2);
        const zm = (z0 + z1) * 0.5;
        const u = Math.min(1, Math.abs(zm) / halfSpan);
        const camberY = (1 - u * u) * 0.28;
        const segLen = (halfSpan * 2) / segs + 0.06;

        const deckCable = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, segLen, 7), ropeMat);
        deckCable.rotation.x = Math.PI / 2;
        deckCable.position.set(sideX, camberY + 0.1, zm);

        const handrail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, segLen, 7), ropeMat);
        handrail.rotation.x = Math.PI / 2;
        handrail.position.set(sideX, camberY + 1.05, zm);
        root.add(deckCable, handrail);
      }
    }

    // 26 Weathered Wooden Slats across the 13.6m bridge span (with broken/splintered slats for realism)
    const slatCount = 26;
    for (let i = 0; i < slatCount; i++) {
      const sz = -halfSpan + 0.35 + (i / (slatCount - 1)) * (halfSpan * 2 - 0.7);
      const u = Math.min(1, Math.abs(sz) / halfSpan);
      const deckY = (1 - u * u) * 0.28 + 0.14;
      const mat = i % 2 === 0 ? weatheredWoodMat : timberMat;

      if (i === 9 || i === 17) {
        // Broken / splintered wooden slat with a gap in the middle showing the rushing water below
        const leftPiece = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.1, 0.42), mat);
        leftPiece.position.set(-1.02, deckY - 0.01, sz);
        leftPiece.rotation.set(0.05, 0.08, -0.07);
        leftPiece.castShadow = true;
        const rightPiece = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.1, 0.4), mat);
        rightPiece.position.set(1.06, deckY - 0.02, sz);
        rightPiece.rotation.set(-0.06, -0.09, 0.08);
        rightPiece.castShadow = true;
        root.add(leftPiece, rightPiece);
      } else {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2 + 0.15, 0.11, 0.44), mat);
        slat.position.set(0, deckY, sz);
        slat.rotation.set((i % 3 - 1) * 0.018, (i % 2 === 0 ? 1 : -1) * 0.022, (i % 5 - 2) * 0.01);
        slat.castShadow = true;
        slat.receiveShadow = true;
        root.add(slat);
      }
    }
    return root;
  }

  // 3. Village Hanging Lamp on Curved Timber & Iron Post
  if (
    lowerName.includes('hanging lamp') ||
    lowerName.includes('lamp post') ||
    lowerName.includes('streetlamp') ||
    lowerNotes.includes('hanginglamppost')
  ) {
    const ironMat = new THREE.MeshStandardMaterial({ color: '#27272A', roughness: 0.4, metalness: 0.78 });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.38, 8), stoneMat);
    plinth.position.y = 0.19;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 3.1, 8), timberMat);
    post.position.y = 1.72;
    post.castShadow = true;
    const crossArm = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.11, 0.11), timberMat);
    crossArm.position.set(0.42, 3.12, 0);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.09, 0.09), timberMat);
    brace.position.set(0.26, 2.86, 0);
    brace.rotation.z = Math.PI / 4;

    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 6), ironMat);
    chain.position.set(0.84, 2.92, 0);
    const lanternCage = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.36, 6), warmGlowMat);
    lanternCage.position.set(0.84, 2.62, 0);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 6), ironMat);
    lanternCap.position.set(0.84, 2.86, 0);

    const lightPool = createSoftVolumetricLightPoolMesh(0.22, 1.55, 2.55, false);
    lightPool.position.set(0.84, 1.32, 0);
    const lanternHalo = createStylizedLanternHaloMesh(0.56, false);
    lanternHalo.position.set(0.84, 2.62, 0);

    root.add(plinth, post, crossArm, brace, chain, lanternCage, lanternCap, lanternHalo, lightPool);
    return root;
  }

  // 4. Tethered Saddle Horses at Hitching Post & Water Trough (Outside Tavern)
  if (lowerName.includes('horse') || lowerNotes.includes('tetheredhorses')) {
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#A38655', roughness: 0.9 });
    // Hitching rail & water trough
    for (const px of [-1.35, 1.35]) {
      const hPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 1.15, 7), timberMat);
      hPost.position.set(px, 0.57, -0.78);
      hPost.castShadow = true;
      root.add(hPost);
    }
    const hRail = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.9, 7), weatheredWoodMat);
    hRail.rotation.z = Math.PI / 2;
    hRail.position.set(0, 1.02, -0.78);
    const trough = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.42, 0.54), timberMat);
    trough.position.set(0, 0.21, -1.18);
    const troughWater = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.06, 0.42),
      new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.18 })
    );
    troughWater.position.set(0, 0.39, -1.18);
    root.add(hRail, trough, troughWater);

    // Build two sculpted horses (Bay & Chestnut) with saddle, bridle, mane & tail
    const horseAnims: { headPivot: THREE.Group; tailPivot: THREE.Group; phase: number }[] = [];
    const horseSpecs = [
      { x: -0.78, coat: '#6B3410', mane: '#1F1209', saddle: '#3F2312', phase: 0 },
      { x: 0.78, coat: '#9A5B2C', mane: '#F3E5AB', saddle: '#4A2511', phase: 1.9 },
    ];
    for (const hs of horseSpecs) {
      const hGroup = new THREE.Group();
      hGroup.position.set(hs.x, 0, 0.15);
      const coatMat = new THREE.MeshStandardMaterial({ color: hs.coat, roughness: 0.74 });
      const maneMat = new THREE.MeshStandardMaterial({ color: hs.mane, roughness: 0.85 });
      const saddleMat = new THREE.MeshStandardMaterial({ color: hs.saddle, roughness: 0.65 });
      const hoofMat = new THREE.MeshStandardMaterial({ color: '#1C1917', roughness: 0.6 });

      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 1.28, 10), coatMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 1.05, 0);
      barrel.castShadow = true;
      const chest = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 10), coatMat);
      chest.position.set(0, 1.06, -0.52);
      const rump = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 10), coatMat);
      rump.position.set(0, 1.07, 0.52);

      const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.56), saddleMat);
      saddle.position.set(0, 1.36, -0.04);
      hGroup.add(barrel, chest, rump, saddle);

      // Four horse legs & hooves
      for (const [lx, lz] of [
        [-0.19, -0.48],
        [0.19, -0.48],
        [-0.2, 0.48],
        [0.2, 0.48],
      ]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.88, 8), coatMat);
        leg.position.set(lx, 0.48, lz);
        leg.castShadow = true;
        const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 8), hoofMat);
        hoof.position.set(lx, 0.06, lz);
        hGroup.add(leg, hoof);
      }

      // Neck & Head Pivot (facing -Z toward the hitching rail)
      const headPivot = new THREE.Group();
      headPivot.position.set(0, 1.24, -0.62);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.68, 8), coatMat);
      neck.position.set(0, 0.26, -0.18);
      neck.rotation.x = -0.55;
      const mane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.16), maneMat);
      mane.position.set(0, 0.3, -0.05);
      mane.rotation.x = -0.55;
      const skull = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.48), coatMat);
      skull.position.set(0, 0.52, -0.44);
      skull.rotation.x = 0.35;
      for (const ex of [-0.09, 0.09]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.15, 5), coatMat);
        ear.position.set(ex, 0.69, -0.28);
        headPivot.add(ear);
      }
      headPivot.add(neck, mane, skull);
      hGroup.add(headPivot);

      // Swishing Tail Pivot
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 1.18, 0.82);
      const tailMesh = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.68, 7), maneMat);
      tailMesh.position.set(0, -0.28, 0.14);
      tailMesh.rotation.x = 2.65;
      tailPivot.add(tailMesh);
      hGroup.add(tailPivot);

      // Rope lead tying horse to hitching rail
      const ropeLead = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6), ropeMat);
      ropeLead.position.set(hs.x, 1.22, -0.68);
      ropeLead.rotation.x = 0.75;
      root.add(hGroup, ropeLead);

      horseAnims.push({ headPivot, tailPivot, phase: hs.phase });
    }
    root.userData.tetheredHorses = horseAnims;
    return root;
  }

  // 5. Villager Raking Their Yard (with animated wooden rake & leaf pile)
  if (lowerName.includes('raking') || lowerNotes.includes('rakingvillager')) {
    const villager = buildMiniVillagerFigure({
      profileKeyOrSeed: 'rpg_raker',
      tunicColor: '#3F6212',
      hairColor: '#713F12',
      apronColor: '#D6D3D1',
      hatColor: '#D97706',
    });
    root.add(villager.root);

    // Long wooden yard rake held across hands
    const rakePivot = new THREE.Group();
    rakePivot.position.set(0.12, 1.05, 0.22);
    const rakeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.48, 7), weatheredWoodMat);
    rakeHandle.position.set(0, -0.35, 0.25);
    rakeHandle.rotation.x = 0.45;
    const rakeBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.06), timberMat);
    rakeBar.position.set(0, -0.96, 0.56);
    rakePivot.add(rakeHandle, rakeBar);
    for (let t = -3; t <= 3; t++) {
      const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.008, 0.14, 5), timberMat);
      tine.position.set(t * 0.085, -1.02, 0.56);
      rakePivot.add(tine);
    }
    if (!villager.customInst) {
      villager.armL.rotation.x = -0.75;
      villager.armR.rotation.x = -0.85;
    }
    root.add(rakePivot);

    // Small pile of raked golden-autumn leaves in front of villager
    const leafColors = ['#D97706', '#B45309', '#65A30D', '#CA8A04'];
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.15 + (i % 3) * 0.04, 0),
        new THREE.MeshStandardMaterial({ color: leafColors[i % leafColors.length], roughness: 0.9 })
      );
      leaf.scale.set(1.3, 0.35, 1.2);
      leaf.position.set(-0.25 + (i % 3) * 0.24, 0.05, 0.72 + Math.floor(i / 3) * 0.18);
      root.add(leaf);
    }

    root.userData.rakingVillager = {
      torso: villager.torso,
      armL: villager.armL,
      armR: villager.armR,
      rakePivot,
      customInst: villager.customInst,
    };
    return root;
  }

  // 6. Weathered Broken Organic Stone Path
  if (lowerName.includes('weathered stone') || lowerNotes.includes('weatheredstone') || lowerName.includes('stone path')) {
    const offsets = [
      { x: -0.78, z: -0.15, r: 0.44, sides: 6, rot: 0.2, y: 0.05 },
      { x: -0.22, z: 0.18, r: 0.52, sides: 7, rot: 0.85, y: 0.06 },
      { x: 0.36, z: -0.12, r: 0.48, sides: 6, rot: 1.4, y: 0.055 },
      { x: 0.88, z: 0.14, r: 0.42, sides: 5, rot: 2.1, y: 0.045 },
      { x: -0.52, z: 0.42, r: 0.24, sides: 5, rot: 0.5, y: 0.04 },
      { x: 0.12, z: -0.44, r: 0.28, sides: 6, rot: 1.8, y: 0.04 },
    ];
    for (let i = 0; i < offsets.length; i++) {
      const o = offsets[i];
      const slab = new THREE.Mesh(
        new THREE.CylinderGeometry(o.r * 0.92, o.r, 0.09, o.sides),
        i % 2 === 0 ? stoneMat : darkStoneMat
      );
      slab.position.set(o.x, o.y, o.z);
      slab.rotation.set((i % 3 - 1) * 0.03, o.rot, ((i + 1) % 3 - 1) * 0.03);
      slab.receiveShadow = true;
      slab.castShadow = true;
      root.add(slab);
    }
    for (const [mx, mz] of [
      [-0.48, 0.02],
      [0.08, 0.05],
      [0.62, -0.02],
    ]) {
      const moss = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), mossMat);
      moss.scale.set(1.4, 0.35, 1.2);
      moss.position.set(mx, 0.04, mz);
      root.add(moss);
    }
    return root;
  }

  // 7. Distressed Organic Split-Rail Wood Fence (Non-Cube Crooked Timber Logs)
  if (lowerName.includes('fence') || lowerNotes.includes('fence')) {
    for (const px of [-1.05, 0, 1.05]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.098, 1.02, 6), timberMat);
      post.position.set(px, 0.48, (px === 0 ? 1 : -1) * 0.04);
      post.rotation.set((px % 2) * 0.08, px * 0.22, (px === 0 ? -1 : 1) * 0.08);
      post.castShadow = true;
      root.add(post);
    }
    for (const [ry, tiltZ, tiltY] of [
      [0.34, 0.05, 0.04],
      [0.72, -0.06, -0.05],
    ]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 2.35, 6), weatheredWoodMat);
      rail.rotation.set(tiltY, 0, Math.PI / 2 + tiltZ);
      rail.position.set(0, ry, 0.04);
      rail.castShadow = true;
      root.add(rail);
    }
    return root;
  }

  // 8. Village Stone Well with Timber Roof & Hanging Bucket
  if (lowerName.includes('well') || lowerNotes.includes('well')) {
    const wellWall = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.62, 12), stoneMat);
    wellWall.position.y = 0.31;
    wellWall.castShadow = true;
    const waterDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 12),
      new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.15, metalness: 0.2 })
    );
    waterDisc.rotation.x = -Math.PI / 2;
    waterDisc.position.y = 0.56;
    root.add(wellWall, waterDisc);

    for (const sx of [-0.54, 0.54]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.35, 7), timberMat);
      post.position.set(sx, 0.95, 0);
      post.castShadow = true;
      root.add(post);
    }
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 8), weatheredWoodMat);
    spindle.rotation.z = Math.PI / 2;
    spindle.position.y = 1.25;
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.22, 8), timberMat);
    bucket.position.set(0, 0.88, 0);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.88, 0.62, 4), roofMat);
    roof.position.y = 1.82;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    root.add(spindle, bucket, roof);
    return root;
  }

  // 9. Wandering Village Chicken
  if (lowerName.includes('chicken') || lowerNotes.includes('chicken')) {
    const featherMat = new THREE.MeshStandardMaterial({ color: entity.styleTint ?? '#FFFBEB', roughness: 0.8 });
    const combMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.5 });
    const beakMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.4 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 10), featherMat);
    body.scale.set(0.95, 0.88, 1.25);
    body.position.set(0, 0.26, 0);
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 9, 9), featherMat);
    head.position.set(0, 0.43, 0.18);
    const comb = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.12), combMat);
    comb.position.set(0, 0.55, 0.18);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 5), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.42, 0.32);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 5), featherMat);
    tail.rotation.x = -0.55;
    tail.position.set(0, 0.36, -0.24);
    for (const lx of [-0.07, 0.07]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 5), beakMat);
      leg.position.set(lx, 0.08, 0.02);
      root.add(leg);
    }
    root.add(body, head, comb, beak, tail);
    root.userData.wanderingChicken = true;
    root.userData.wanderPhase = Math.random() * Math.PI * 2;
    return root;
  }

  // 10. Hollow Magic Forest Tree with Inner Arcane Glow
  if (lowerName.includes('hollow') || lowerNotes.includes('hollowmagictree')) {
    const barkMat = new THREE.MeshStandardMaterial({ color: '#3E2A1D', roughness: 0.94 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#1E4620', roughness: 0.86 });
    const trunk = new THREE.Mesh(
      createOrganicTrunkGeometry({
        rTop: 0.38,
        rBottom: 0.68,
        height: 4.95,
        yOffset: 0,
        radialSegs: 12,
        heightSegs: 7,
        rootFlare: 0.38,
        curveX: 0.12,
      }),
      barkMat
    );
    trunk.castShadow = true;
    const cavity = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.85, 8),
      new THREE.MeshBasicMaterial({ color: '#090D16' })
    );
    cavity.position.set(0, 0.68, 0.32);
    const magicCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.2, 1),
      new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        emissive: '#0284C7',
        emissiveIntensity: 1.6,
        roughness: 0.15,
      })
    );
    magicCore.position.set(0, 0.75, 0.44);
    magicCore.userData.floatSpin = true;

    const canopy1 = new THREE.Mesh(createSculptedCanopyLobeGeometry(1.45, 1.85, 1.35, 1.05, 4.1, 14, 10, 2.2, 1.6), leafMat);
    canopy1.position.set(0, 4.95, 0);
    canopy1.castShadow = true;
    const canopy2 = new THREE.Mesh(createSculptedCanopyLobeGeometry(1.15, 1.45, 1.15, 0.95, 7.3, 12, 9, 2.1, 1.5), leafMat);
    canopy2.position.set(0.55, 4.55, -0.35);
    canopy2.castShadow = true;
    root.add(trunk, cavity, magicCore, canopy1, canopy2);
    return root;
  }

  // 11. Tropical Jungle Vine Tree (Banyan / Palm with hanging liana vines)
  if (lowerName.includes('tropical') || lowerNotes.includes('tropicaltree')) {
    const barkMat = new THREE.MeshStandardMaterial({ color: '#5C432C', roughness: 0.9 });
    const jungleLeafMat = new THREE.MeshStandardMaterial({ color: '#2D7A32', roughness: 0.78 });
    const vineMat = new THREE.MeshStandardMaterial({ color: '#4D7C0F', roughness: 0.88 });

    const trunk = new THREE.Mesh(
      createOrganicTrunkGeometry({
        rTop: 0.22,
        rBottom: 0.56,
        height: 5.25,
        yOffset: 0,
        radialSegs: 12,
        heightSegs: 8,
        rootFlare: 0.46,
        curveX: 0.18,
        curveZ: -0.12,
      }),
      barkMat
    );
    trunk.castShadow = true;
    root.add(trunk);

    const domes = [
      { x: 0, y: 5.25, z: 0, r: 1.55 },
      { x: 0.85, y: 4.95, z: 0.42, r: 1.15 },
      { x: -0.78, y: 4.88, z: -0.38, r: 1.18 },
    ];
    for (const d of domes) {
      const lobe = new THREE.Mesh(
        createSculptedCanopyLobeGeometry(d.r, d.r * 1.32, d.r * 0.72, 1.1, d.x * 5 + 2.1, 14, 10, 2.3, 1.6),
        jungleLeafMat
      );
      lobe.position.set(d.x, d.y, d.z);
      lobe.castShadow = true;
      root.add(lobe);
    }

    for (const [vx, vz, vh] of [
      [0.68, 0.35, 1.45],
      [-0.62, -0.28, 1.35],
      [0.25, -0.64, 1.55],
      [-0.38, 0.58, 1.25],
    ]) {
      const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, vh, 6), vineMat);
      vine.position.set(vx, 4.85 - vh * 0.5, vz);
      vine.rotation.z = vx * 0.08;
      root.add(vine);
    }
    return root;
  }

  // 12. Exotic Giant Jungle Plant / Monstera & Fern Cluster
  if (lowerName.includes('exotic') || lowerName.includes('fern') || lowerName.includes('monstera') || lowerNotes.includes('exoticplant')) {
    const frondMat = new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.72 });
    const bloomMat = new THREE.MeshStandardMaterial({
      color: '#F43F5E',
      emissive: '#E11D48',
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const frondCount = 9;
    for (let i = 0; i < frondCount; i++) {
      const ang = (i / frondCount) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.98, 5), frondMat);
      frond.scale.set(1.2, 1, 0.25);
      frond.position.set(Math.cos(ang) * 0.38, 0.38, Math.sin(ang) * 0.38);
      frond.rotation.y = -ang + Math.PI / 2;
      frond.rotation.z = -0.68;
      frond.castShadow = true;
      root.add(frond);
    }
    const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), bloomMat);
    bloom.position.y = 0.48;
    root.add(bloom);
    return root;
  }

  // 13. Vine-Wrapped Stone Ruin Pillar
  if (lowerName.includes('pillar') || lowerNotes.includes('stonepillar')) {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.26, 7), darkStoneMat);
    plinth.position.y = 0.13;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.75, 8), stoneMat);
    shaft.position.y = 1.08;
    shaft.rotation.z = 0.04;
    shaft.castShadow = true;
    const vineWrap = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 6, 14), mossMat);
    vineWrap.position.y = 0.95;
    vineWrap.rotation.x = Math.PI / 2 + 0.35;
    const vineWrap2 = vineWrap.clone();
    vineWrap2.position.y = 1.45;
    vineWrap2.rotation.x = Math.PI / 2 - 0.3;
    root.add(plinth, shaft, vineWrap, vineWrap2);
    return root;
  }

  // 14. Chamfered Ashlar Stone Arch Bridge (15m Z-span flush with riverbanks)
  if (isStoneArchBridgeEntity(entity)) {
    const atlas = getTerrainTextureAtlas();
    const ashlarMat = new THREE.MeshStandardMaterial({
      color: '#9AA0A8',
      map: atlas.chamferedAshlarStone,
      roughness: 0.86,
      metalness: 0.05,
    });
    const halfSpan = 7.5;
    const halfWidth = 2.08;
    const segs = 16;

    // Arched stone voussoir deck segments sitting flush with terrain at both ends
    for (let i = 0; i < segs; i++) {
      const z0 = -halfSpan + (i / segs) * (halfSpan * 2);
      const z1 = -halfSpan + ((i + 1) / segs) * (halfSpan * 2);
      const zm = (z0 + z1) * 0.5;
      const u = Math.min(1, Math.abs(zm) / halfSpan);
      const camber = (1 - u * u) * 0.96;
      const deckY = 0.02 + camber;
      const segLen = (halfSpan * 2) / segs + 0.08;
      const tiltX = ((u * 1.92) / halfSpan) * (zm >= 0 ? 1 : -1);

      const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2, 0.34, segLen), ashlarMat);
      deckSlab.position.set(0, deckY - 0.17, zm);
      deckSlab.rotation.x = tiltX;
      deckSlab.castShadow = true;
      deckSlab.receiveShadow = true;
      root.add(deckSlab);

      // Chamfered stone parapets along left and right edges matching terrain colliders
      for (const sideX of [-halfWidth + 0.16, halfWidth - 0.16]) {
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, segLen), ashlarMat);
        parapet.position.set(sideX, deckY + 0.34, zm);
        parapet.rotation.x = tiltX;
        parapet.castShadow = true;
        const coping = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, segLen + 0.02), darkStoneMat);
        coping.position.set(sideX, deckY + 0.72, zm);
        coping.rotation.x = tiltX;
        root.add(parapet, coping);
      }
    }

    // Gently sloped stone approach thresholds blending flush into dirt road approaches
    for (const endDir of [-1, 1]) {
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2 + 0.16, 0.28, 1.45), ashlarMat);
      ramp.position.set(0, -0.22, endDir * (halfSpan + 0.55));
      ramp.rotation.x = endDir * 0.22;
      ramp.castShadow = true;
      ramp.receiveShadow = true;
      root.add(ramp);
    }

    // Heavy Stone Riverbank Abutment Piers tucked completely below the approach deck into banks
    for (const endZ of [-halfSpan + 0.95, halfSpan - 0.95]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2 + 0.36, 3.0, 2.0), darkStoneMat);
      pier.position.set(0, -1.54, endZ);
      pier.castShadow = true;
      pier.receiveShadow = true;
      root.add(pier);
    }

    // 4 Carved Stone Entry Bollards with Warm Iron Lanterns flanking the open walkways
    const ironMat = new THREE.MeshStandardMaterial({ color: '#27272A', roughness: 0.38, metalness: 0.78 });
    for (const endZ of [-halfSpan + 0.4, halfSpan - 0.4]) {
      for (const sideX of [-halfWidth + 0.04, halfWidth - 0.04]) {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.32, 6), ashlarMat);
        bollard.position.set(sideX, 0.62, endZ);
        bollard.castShadow = true;
        const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.26, 6), warmGlowMat);
        lantern.position.set(sideX, 1.38, endZ);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.14, 6), ironMat);
        cap.position.set(sideX, 1.56, endZ);
        root.add(bollard, lantern, cap);
      }
    }
    return root;
  }

  // 15. River Watermill & Timber Sawmill with Rotating Overshot Waterwheel
  if (lowerName.includes('watermill') || lowerName.includes('sawmill') || lowerNotes.includes('watermill')) {
    const millPlinth = new THREE.Mesh(new THREE.BoxGeometry(6.0, 1.8, 5.2), darkStoneMat);
    millPlinth.position.set(0, 0.45, 0);
    millPlinth.castShadow = true;
    millPlinth.receiveShadow = true;
    const millBody = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.2, 4.6), plasterMat);
    millBody.position.set(0, 2.75, 0);
    millBody.castShadow = true;
    const millRoof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2.4, 4), roofMat);
    millRoof.rotation.y = Math.PI / 4;
    millRoof.scale.set(1.06, 1, 0.94);
    millRoof.position.set(0, 5.45, 0);
    millRoof.castShadow = true;
    root.add(millPlinth, millBody, millRoof);

    // Timber framing posts & open log-sawing shed awning
    for (const sx of [-2.65, 2.65]) {
      for (const sz of [-2.25, 2.25]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.26, 3.3, 0.26), timberMat);
        beam.position.set(sx, 2.75, sz);
        root.add(beam);
      }
    }
    const logStackGroup = new THREE.Group();
    logStackGroup.position.set(3.4, 0.28, 0.8);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3 - row; col++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.4, 8), weatheredWoodMat);
        log.rotation.x = Math.PI / 2;
        log.position.set(col * 0.5 + row * 0.25, row * 0.42, 0);
        log.castShadow = true;
        logStackGroup.add(log);
      }
    }
    root.add(logStackGroup);

    // Spinning Wooden Waterwheel mounted on the river-facing (-X) wall
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(-3.1, 1.35, 0);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.25, 8), timberMat);
    axle.rotation.z = Math.PI / 2;
    wheelGroup.add(axle);
    const rimOuter = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.12, 7, 16), weatheredWoodMat);
    rimOuter.rotation.y = Math.PI / 2;
    rimOuter.position.x = -0.3;
    const rimInner = rimOuter.clone();
    rimInner.position.x = 0.25;
    wheelGroup.add(rimOuter, rimInner);
    for (let p = 0; p < 10; p++) {
      const ang = (p / 10) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.1, 0.12), timberMat);
      spoke.rotation.x = ang;
      wheelGroup.add(spoke);
      const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.42), weatheredWoodMat);
      paddle.position.set(-0.02, Math.cos(ang) * 1.55, Math.sin(ang) * 1.55);
      paddle.rotation.x = ang;
      paddle.castShadow = true;
      wheelGroup.add(paddle);
    }
    root.add(wheelGroup);
    root.userData.spinningWaterwheel = wheelGroup;
    return root;
  }

  // 16. Hilltop Timber Windmill Tower with Rotating Lattice Sails
  if (lowerName.includes('windmill') || lowerNotes.includes('windmill')) {
    const stoneBase = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.55, 2.1, 8), darkStoneMat);
    stoneBase.position.y = 1.05;
    stoneBase.castShadow = true;
    stoneBase.receiveShadow = true;
    const towerBody = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 2.22, 4.4, 8), plasterMat);
    towerBody.position.y = 4.25;
    towerBody.castShadow = true;
    const capCone = new THREE.Mesh(new THREE.ConeGeometry(1.95, 1.9, 8), roofMat);
    capCone.position.y = 7.35;
    capCone.castShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.65, 0.22), timberMat);
    door.position.set(0, 0.85, 2.32);
    const balcony = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.16, 8), weatheredWoodMat);
    balcony.position.y = 2.18;
    root.add(stoneBase, towerBody, capCone, door, balcony);

    const rotor = new THREE.Group();
    rotor.position.set(0, 5.75, 1.95);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 8), timberMat);
    hub.rotation.x = Math.PI / 2;
    rotor.add(hub);
    const sailMat = new THREE.MeshStandardMaterial({ color: '#F5EFE6', roughness: 0.85 });
    for (let b = 0; b < 4; b++) {
      const armPivot = new THREE.Group();
      armPivot.rotation.z = (b * Math.PI) / 2;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.1, 0.14), timberMat);
      spar.position.y = 2.05;
      const sail = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.05, 0.05), sailMat);
      sail.position.set(0.48, 2.25, 0.04);
      sail.castShadow = true;
      armPivot.add(spar, sail);
      rotor.add(armPivot);
    }
    root.add(rotor);
    root.userData.spinningWindmillRotor = rotor;
    return root;
  }

  // 17. Medieval Market Stall with Striped Canopy & Goods Crates
  if (lowerName.includes('market stall') || lowerNotes.includes('marketstall')) {
    const canopyMat1 = new THREE.MeshStandardMaterial({ color: entity.styleTint ?? '#B91C1C', roughness: 0.78 });
    const canopyMat2 = new THREE.MeshStandardMaterial({ color: '#F5F0E1', roughness: 0.8 });
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.92, 1.05), weatheredWoodMat);
    counter.position.set(0, 0.46, 0);
    counter.castShadow = true;
    root.add(counter);
    for (const sx of [-1.12, 1.12]) {
      for (const sz of [-0.46, 0.46]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.25, 6), timberMat);
        post.position.set(sx, 1.12, sz);
        root.add(post);
      }
    }
    for (let stripe = 0; stripe < 5; stripe++) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, 0.08, 1.68),
        stripe % 2 === 0 ? canopyMat1 : canopyMat2
      );
      strip.position.set(-1.04 + stripe * 0.52, 2.22, 0.14);
      strip.rotation.x = 0.22;
      strip.castShadow = true;
      root.add(strip);
    }
    const appleMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.5 });
    for (const [cx, cz] of [[-0.65, 0.12], [0.55, -0.05]]) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, 0.52), timberMat);
      crate.position.set(cx, 1.05, cz);
      const goods = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), appleMat);
      goods.position.set(cx, 1.24, cz);
      root.add(crate, goods);
    }
    return root;
  }

  // 18. Forest Crossroads Carved Wooden Signpost
  if (lowerName.includes('crossroads signpost') || lowerNotes.includes('crossroadssignpost')) {
    const cairn = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), stoneMat);
    cairn.scale.set(1.25, 0.55, 1.15);
    cairn.position.y = 0.18;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 2.35, 7), timberMat);
    post.position.y = 1.18;
    post.castShadow = true;
    root.add(cairn, post);
    const armSpecs = [
      { y: 2.02, rotY: 0.08, tiltZ: 0.04 }, // North: Village & Stone Bridge
      { y: 1.68, rotY: -1.35, tiltZ: -0.05 }, // West: Cursed Caves
      { y: 1.36, rotY: 1.22, tiltZ: 0.03 }, // East: Windmill Hill
    ];
    for (const arm of armSpecs) {
      const boardGroup = new THREE.Group();
      boardGroup.position.set(0, arm.y, 0);
      boardGroup.rotation.set(0, arm.rotY, arm.tiltZ);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.26, 0.08), weatheredWoodMat);
      plank.position.x = 0.48;
      plank.castShadow = true;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.24, 4), weatheredWoodMat);
      tip.rotation.z = -Math.PI / 2;
      tip.position.x = 1.12;
      boardGroup.add(plank, tip);
      root.add(boardGroup);
    }
    return root;
  }

  // 19. Pasture Dairy Cow (with grazing head & tail animation)
  if (lowerName.includes('cow') || lowerNotes.includes('pasturecow')) {
    const hideMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.78 });
    const spotMat = new THREE.MeshStandardMaterial({ color: '#1F2937', roughness: 0.8 });
    const hornMat = new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.5 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 1.32), hideMat);
    torso.position.set(0, 0.78, 0);
    torso.castShadow = true;
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.58), spotMat);
    patch.position.set(0, 0.84, 0.12);
    root.add(torso, patch);
    for (const [lx, lz] of [[-0.24, -0.48], [0.24, -0.48], [-0.24, 0.48], [0.24, 0.48]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.52, 6), hideMat);
      leg.position.set(lx, 0.26, lz);
      leg.castShadow = true;
      root.add(leg);
    }
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.92, 0.66);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.46), spotMat);
    skull.position.set(0, -0.02, 0.22);
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.18), new THREE.MeshStandardMaterial({ color: '#FDA4AF', roughness: 0.7 }));
    muzzle.position.set(0, -0.1, 0.44);
    for (const hx of [-0.22, 0.22]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 5), hornMat);
      horn.position.set(hx, 0.2, 0.14);
      horn.rotation.z = hx > 0 ? -0.5 : 0.5;
      headPivot.add(horn);
    }
    headPivot.add(skull, muzzle);
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.96, -0.68);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.52, 5), spotMat);
    tail.position.y = -0.24;
    tailPivot.add(tail);
    root.add(headPivot, tailPivot);
    root.userData.grazingCow = { headPivot, tailPivot, phase: Math.random() * Math.PI * 2 };
    return root;
  }

  // 20. Pasture Farm Pig (with snout-rooting animation)
  if (lowerName.includes('pig') || lowerNotes.includes('pasturepig')) {
    const pinkMat = new THREE.MeshStandardMaterial({ color: '#F9A8D4', roughness: 0.72 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: '#F472B6', roughness: 0.65 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), pinkMat);
    body.scale.set(0.95, 0.86, 1.38);
    body.position.set(0, 0.42, 0);
    body.castShadow = true;
    root.add(body);
    for (const [lx, lz] of [[-0.16, -0.26], [0.16, -0.26], [-0.16, 0.26], [0.16, 0.26]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.26, 6), pinkMat);
      leg.position.set(lx, 0.13, lz);
      root.add(leg);
    }
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.44, 0.4);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), pinkMat);
    head.position.set(0, 0, 0.12);
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.14, 8), snoutMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.04, 0.3);
    headPivot.add(head, snout);
    root.add(headPivot);
    root.userData.rootingPig = { headPivot, phase: Math.random() * Math.PI * 2 };
    return root;
  }

  return null;
}


