import * as THREE from 'three';
import type {
  CreatureBodyId,
  PropPresetId,
} from '../../types/maker';
import { buildGrapplingHookHandProp } from '../grapplingHookSystem';

export interface CreatureAnimRefs {
  creatureType: CreatureBodyId;
  tail?: THREE.Group;
  wingL?: THREE.Group;
  wingR?: THREE.Group;
  head?: THREE.Group;
}

export interface HeroRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  spinePivot?: THREE.Group;
  shadowDisc: THREE.Mesh;
  head: THREE.Group;
  torso: THREE.Mesh;
  armL: THREE.Group;
  armR: THREE.Group;
  forearmL?: THREE.Group;
  forearmR?: THREE.Group;
  handGripL?: THREE.Object3D;
  handGripR?: THREE.Object3D;
  legL: THREE.Group;
  legR: THREE.Group;
  sword?: THREE.Group;
  axe?: THREE.Group;
  bow?: THREE.Group;
  shovel?: THREE.Group;
  rake?: THREE.Group;
  hoe?: THREE.Group;
  broom?: THREE.Group;
  wateringCan?: THREE.Group;
  fishingPole?: THREE.Group;
  fishingRodTip?: THREE.Object3D;
  torch?: THREE.Group;
  grapplingHook?: THREE.Group;
  heldGeneric?: THREE.Mesh;
  shield?: THREE.Group | THREE.Mesh;
  wearHeadHat?: THREE.Group;
  wearHeadCrown?: THREE.Group;
  wearBodyCloak?: THREE.Mesh;
  wearAccessoryAmulet?: THREE.Group;
}

export interface BaddieRig {
  isFlyer: boolean;
  bodyPivot: THREE.Group;
  torso?: THREE.Object3D;
  armR?: THREE.Group;
  armL?: THREE.Group;
  head?: THREE.Group;
  wingL?: THREE.Group;
  wingR?: THREE.Group;
  slashArc: THREE.Mesh;
  slashMat: THREE.MeshBasicMaterial;
  flashMaterials: THREE.MeshStandardMaterial[];
}

export function resolveCreatureType(name?: string, explicit?: CreatureBodyId): CreatureBodyId | undefined {
  if (explicit) return explicit;
  const lower = (name ?? '').toLowerCase();
  if (lower.includes('duckling') || lower.includes('duck')) return 'Duckling';
  if (lower.includes('skunk')) return 'Skunk';
  if (lower.includes('porcupine')) return 'Porcupine';
  if (lower.includes('mole')) return 'Mole Rat';
  if (lower.includes('vulture')) return 'Vulture';
  if (lower.includes('squirrel') || lower.includes('nutkin')) return 'Squirrel';
  if (lower.includes('badger') || lower.includes('barnaby')) return 'Badger';
  if (lower.includes('owl') || lower.includes('hoot')) return 'Owl';
  return undefined;
}

export function resolvePropPreset(name?: string, explicit?: PropPresetId): PropPresetId | undefined {
  if (explicit) return explicit;
  const lower = (name ?? '').toLowerCase();
  if (lower.includes('crafting') || lower.includes('workbench') || lower.includes('anvil') || lower.includes('bench')) {
    return 'craftingBench';
  }
  if (lower.includes('tavern') || lower.includes('inn')) return 'tavern';
  if (lower.includes('cottage') || lower.includes('burrow') || lower.includes('home')) return 'cottage';
  if (lower.includes('dock') || lower.includes('pier') || lower.includes('jetty')) return 'dock';
  if (lower.includes('campfire') || lower.includes('bonfire')) return 'campfire';
  if (lower.includes('plinth') || lower.includes('waystone') || lower.includes('save point')) {
    return 'savePlinth';
  }
  if (lower.includes('ramp') || lower.includes('jump')) return 'ramp';
  if (lower.includes('flight') || lower.includes('fly cube') || lower.includes('wing cube')) {
    return 'flightCube';
  }
  if (lower.includes('boost') || lower.includes('turbo pad')) return 'boostPad';
  if (lower.includes('barrier') || lower.includes('barricade')) return 'roadBarrier';
  if (lower.includes('arch') || lower.includes('gate')) return 'checkpointArch';
  if (lower.includes('chopping log') || lower.includes('chop log') || lower.includes('split log') || lower.includes('firewood log')) return 'choppingLog';
  if (lower.includes('lever') || lower.includes('switch')) return 'pullLever';
  if (lower.includes('pull rope') || lower.includes('bell rope') || lower.includes('rope pull')) return 'pullRope';
  if (/\b(bed|cot|bunk)\b/.test(lower)) return 'bed';
  if (lower.includes('mound') || lower.includes('dig spot') || lower.includes('buried') || lower.includes('earth pile')) return 'earthMound';
  if (lower.includes('garden') || lower.includes('flowerbed') || lower.includes('crop patch') || lower.includes('planter')) return 'gardenPatch';
  if (lower.includes('leaf pile') || lower.includes('autumn leaves') || lower.includes('leaves pile')) return 'leafPile';
  if (lower.includes('signpost')) return 'signpost';
  return undefined;
}

function attachCreatureParts(
  creature: CreatureBodyId,
  bodyRoot: THREE.Group,
  head: THREE.Group,
  armL: THREE.Group,
  armR: THREE.Group,
  animTarget: THREE.Object3D
) {
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#14161D', roughness: 0.2 });
  const eyeHighlightMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });

  const addEyes = (ex: number, ey: number, ez: number, radius = 0.042) => {
    const eL = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 8), eyeMat);
    eL.position.set(-ex, ey, ez);
    const eR = eL.clone();
    eR.position.x = ex;
    const hL = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.36, 6, 6), eyeHighlightMat);
    hL.position.set(-ex + radius * 0.25, ey + radius * 0.28, ez + radius * 0.8);
    const hR = hL.clone();
    hR.position.x = ex + radius * 0.25;
    head.add(eL, eR, hL, hR);
  };

  if (creature === 'Skunk') {
    const blackMat = new THREE.MeshStandardMaterial({ color: '#1A1B22', roughness: 0.72 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.65 });
    const pinkMat = new THREE.MeshStandardMaterial({ color: '#F48FB1', roughness: 0.45 });

    // Dorsal V-stripes on back & head blaze
    const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.46, 0.14), whiteMat);
    stripeL.position.set(-0.08, 0.86, -0.2);
    stripeL.rotation.z = -0.16;
    const stripeR = stripeL.clone();
    stripeR.position.x = 0.08;
    stripeR.rotation.z = 0.16;
    const headBlaze = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.36), whiteMat);
    headBlaze.position.set(0, 0.16, 0.04);

    // Pointed muzzle & pink button nose
    const muzzle = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 10), blackMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, -0.04, 0.28);
    muzzle.castShadow = true;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), pinkMat);
    nose.position.set(0, -0.04, 0.4);
    const maskWhite = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.14), whiteMat);
    maskWhite.position.set(0, 0.08, 0.23);

    // Rounded skunk ears
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), blackMat);
    earL.scale.set(1.0, 1.15, 0.55);
    earL.position.set(-0.18, 0.21, -0.02);
    const earR = earL.clone();
    earR.position.x = 0.18;

    // Big signature S-curved fluffy striped tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.62, -0.22);
    const tBase = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), blackMat);
    tBase.scale.set(0.88, 1.15, 1.1);
    tBase.position.set(0, 0.1, -0.14);
    tBase.castShadow = true;
    const tMid = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), blackMat);
    tMid.scale.set(0.95, 1.38, 1.0);
    tMid.position.set(0, 0.38, -0.32);
    tMid.rotation.x = -0.35;
    tMid.castShadow = true;
    const tStripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.22), whiteMat);
    tStripe.position.set(0, 0.44, -0.4);
    tStripe.rotation.x = -0.32;
    const tPlume = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 10), whiteMat);
    tPlume.scale.set(0.9, 1.15, 0.9);
    tPlume.position.set(0, 0.72, -0.24);
    tPlume.castShadow = true;
    tail.add(tBase, tMid, tStripe, tPlume);

    head.add(headBlaze, muzzle, nose, maskWhite, earL, earR);
    addEyes(0.095, 0.03, 0.24, 0.042);
    bodyRoot.add(stripeL, stripeR, tail);
    animTarget.userData.creatureAnim = { creatureType: 'Skunk', tail, head } satisfies CreatureAnimRefs;
  } else if (creature === 'Porcupine') {
    const furMat = new THREE.MeshStandardMaterial({ color: '#784F32', roughness: 0.8 });
    const quillDark = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.65 });
    const quillTip = new THREE.MeshStandardMaterial({ color: '#F5E6C8', roughness: 0.55 });
    const pinkNose = new THREE.MeshStandardMaterial({ color: '#E88D8D', roughness: 0.55 });

    // Rounded cute snout & rounded ears
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), furMat);
    snout.scale.set(1.05, 0.82, 1.25);
    snout.position.set(0, -0.05, 0.24);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), pinkNose);
    nose.position.set(0, -0.04, 0.37);
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), furMat);
    earL.position.set(-0.2, 0.16, 0.02);
    const earR = earL.clone();
    earR.position.x = 0.2;
    head.add(snout, nose, earL, earR);
    addEyes(0.1, 0.04, 0.23, 0.044);

    // Dense fan of 3D banded quills radiating across back & crown
    const quillFan = new THREE.Group();
    quillFan.position.set(0, 0.92, -0.14);
    const quillOffsets: [number, number, number, number, number, number][] = [
      [0, 0.38, -0.08, -0.8, 0, 0],
      [-0.18, 0.34, -0.1, -0.7, 0.35, 0.3],
      [0.18, 0.34, -0.1, -0.7, -0.35, -0.3],
      [-0.32, 0.22, -0.12, -0.65, 0.65, 0.55],
      [0.32, 0.22, -0.12, -0.65, -0.65, -0.55],
      [0, 0.14, -0.18, -1.15, 0, 0],
      [-0.22, 0.08, -0.18, -1.1, 0.45, 0.32],
      [0.22, 0.08, -0.18, -1.1, -0.45, -0.32],
      [-0.34, -0.06, -0.14, -1.25, 0.72, 0.52],
      [0.34, -0.06, -0.14, -1.25, -0.72, -0.52],
      [0, -0.16, -0.18, -1.38, 0, 0],
      [-0.18, -0.22, -0.16, -1.42, 0.35, 0.24],
      [0.18, -0.22, -0.16, -1.42, -0.35, -0.24],
    ];
    for (const [qx, qy, qz, rx, ry, rz] of quillOffsets) {
      const qHolder = new THREE.Group();
      qHolder.position.set(qx, qy, qz);
      qHolder.rotation.set(rx, ry, rz);
      const qBase = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 6), quillDark);
      qBase.position.y = 0.16;
      qBase.castShadow = true;
      const qEnd = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.2, 6), quillTip);
      qEnd.position.y = 0.34;
      qHolder.add(qBase, qEnd);
      quillFan.add(qHolder);
    }

    // Crown quills on head
    for (const [hx, rz] of [
      [-0.09, 0.28],
      [0, 0],
      [0.09, -0.28],
    ]) {
      const cq = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 6), quillTip);
      cq.position.set(hx, 0.26, -0.12);
      cq.rotation.set(-0.55, 0, rz);
      head.add(cq);
    }

    const tail = new THREE.Group();
    tail.position.set(0, 0.56, -0.24);
    const tCone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 7), furMat);
    tCone.rotation.x = -1.25;
    tCone.position.z = -0.1;
    tail.add(tCone);

    bodyRoot.add(quillFan, tail);
    animTarget.userData.creatureAnim = { creatureType: 'Porcupine', tail, head } satisfies CreatureAnimRefs;
  } else if (creature === 'Mole Rat') {
    const moleSkin = new THREE.MeshStandardMaterial({ color: '#E8B3A4', roughness: 0.68 });
    const toothMat = new THREE.MeshStandardMaterial({ color: '#FFFDF7', roughness: 0.25 });
    const clawMat = new THREE.MeshStandardMaterial({ color: '#E2D4C0', roughness: 0.45 });
    const pinkNose = new THREE.MeshStandardMaterial({ color: '#F06292', roughness: 0.4 });
    const goggleRim = new THREE.MeshStandardMaterial({ color: '#5D4037', roughness: 0.5, metalness: 0.35 });
    const lensMat = new THREE.MeshStandardMaterial({
      color: '#67E8F9',
      emissive: '#0891B2',
      emissiveIntensity: 0.45,
      roughness: 0.15,
    });

    // Wide wrinkled snout & famous big buck teeth
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.22, 10), moleSkin);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.05, 0.25);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), pinkNose);
    nose.position.set(0, -0.04, 0.37);
    const toothL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.03), toothMat);
    toothL.position.set(-0.035, -0.14, 0.31);
    const toothR = toothL.clone();
    toothR.position.x = 0.035;

    // Digger brass goggles pushed onto forehead + tiny squinty eyes
    const gogL = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.018, 6, 12), goggleRim);
    gogL.position.set(-0.09, 0.15, 0.21);
    const gogR = gogL.clone();
    gogR.position.x = 0.09;
    const lenL = new THREE.Mesh(new THREE.CircleGeometry(0.058, 10), lensMat);
    lenL.position.set(-0.09, 0.15, 0.215);
    const lenR = lenL.clone();
    lenR.position.x = 0.09;

    // Oversized digging foreclaws on hands
    for (const arm of [armL, armR]) {
      const targetGroup = (arm.userData.forearm as THREE.Group | undefined) ?? arm;
      const clawY = arm.userData.forearm ? -0.21 : -0.4;
      for (const cx of [-0.045, 0, 0.045]) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.14, 5), clawMat);
        claw.rotation.x = Math.PI * 0.65;
        claw.position.set(cx, clawY, 0.1);
        targetGroup.add(claw);
      }
    }

    // Curly hairless tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.56, -0.22);
    const tailSeg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.028, 0.42, 8), moleSkin);
    tailSeg.rotation.x = -1.15;
    tailSeg.position.set(0, 0.04, -0.18);
    tail.add(tailSeg);

    head.add(snout, nose, toothL, toothR, gogL, gogR, lenL, lenR);
    addEyes(0.095, 0.03, 0.23, 0.034);
    bodyRoot.add(tail);
    animTarget.userData.creatureAnim = { creatureType: 'Mole Rat', tail, head } satisfies CreatureAnimRefs;
  } else if (creature === 'Duckling') {
    const fluffYellow = new THREE.MeshStandardMaterial({ color: '#FDE047', roughness: 0.72 });
    const bellyCream = new THREE.MeshStandardMaterial({ color: '#FEF9C3', roughness: 0.78 });
    const billOrange = new THREE.MeshStandardMaterial({ color: '#FB923C', roughness: 0.42 });

    // Fuzzy yellow crest tuft on head
    const tuftA = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.19, 7), fluffYellow);
    tuftA.position.set(0, 0.27, 0.02);
    tuftA.rotation.x = -0.25;
    const tuftB = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 7), fluffYellow);
    tuftB.position.set(-0.04, 0.24, -0.05);
    tuftB.rotation.set(-0.45, 0, 0.25);

    // Wide flat orange duckling bill
    const upperBill = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.22), billOrange);
    upperBill.position.set(0, -0.045, 0.27);
    const lowerBill = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.038, 0.18), billOrange);
    lowerBill.position.set(0, -0.085, 0.25);
    const bellyPatch = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), bellyCream);
    bellyPatch.scale.set(0.95, 1.05, 0.65);
    bellyPatch.position.set(0, 0.78, 0.16);

    head.add(tuftA, tuftB, upperBill, lowerBill);
    addEyes(0.1, 0.04, 0.22, 0.046);

    // Stubby flapping puffling wings
    const makeDuckWing = (side: -1 | 1) => {
      const wPivot = new THREE.Group();
      wPivot.position.set(side * 0.27, 0.88, -0.03);
      const wingPad = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), fluffYellow);
      wingPad.scale.set(0.65, 1.15, 1.35);
      wingPad.position.set(side * 0.09, -0.1, -0.02);
      wingPad.rotation.z = side * -0.32;
      wingPad.castShadow = true;
      wPivot.add(wingPad);
      return wPivot;
    };
    const wingL = makeDuckWing(-1);
    const wingR = makeDuckWing(1);

    // Cute upturned duckling tail puff
    const tail = new THREE.Group();
    tail.position.set(0, 0.6, -0.22);
    const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 8), fluffYellow);
    tailCone.rotation.x = -0.85;
    tailCone.position.set(0, 0.06, -0.1);
    tail.add(tailCone);

    bodyRoot.add(bellyPatch, wingL, wingR, tail);
    animTarget.userData.creatureAnim = {
      creatureType: 'Duckling',
      tail,
      wingL,
      wingR,
      head,
    } satisfies CreatureAnimRefs;
  } else if (creature === 'Squirrel') {
    const russetMat = new THREE.MeshStandardMaterial({ color: '#C25E28', roughness: 0.72 });
    const creamMat = new THREE.MeshStandardMaterial({ color: '#F6E5C9', roughness: 0.78 });
    const noseMat = new THREE.MeshStandardMaterial({ color: '#4A2511', roughness: 0.45 });
    const toothMat = new THREE.MeshStandardMaterial({ color: '#FFFDF7', roughness: 0.25 });

    // Pointed squirrel ears with tiny ear tufts
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.21, 7), russetMat);
      ear.position.set(side * 0.16, 0.26, -0.02);
      ear.rotation.z = side * -0.18;
      ear.castShadow = true;
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.09, 5), creamMat);
      tuft.position.set(side * 0.18, 0.36, -0.02);
      tuft.rotation.z = side * -0.2;
      head.add(ear, tuft);
    }

    // Cheeky muzzle, nose & buck teeth
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), creamMat);
    muzzle.scale.set(1.15, 0.85, 1.1);
    muzzle.position.set(0, -0.05, 0.22);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), noseMat);
    nose.position.set(0, -0.02, 0.33);
    const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.025), toothMat);
    teeth.position.set(0, -0.11, 0.3);
    head.add(muzzle, nose, teeth);
    addEyes(0.1, 0.04, 0.22, 0.044);

    // Creamy belly patch
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 10), creamMat);
    belly.scale.set(0.92, 1.15, 0.65);
    belly.position.set(0, 0.77, 0.14);

    // Big upright S-curved bushy squirrel tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.56, -0.2);
    const tLow = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), russetMat);
    tLow.position.set(0, 0.14, -0.16);
    tLow.castShadow = true;
    const tMid = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 12), russetMat);
    tMid.scale.set(0.9, 1.32, 0.95);
    tMid.position.set(0, 0.44, -0.28);
    tMid.rotation.x = -0.26;
    tMid.castShadow = true;
    const tCurl = new THREE.Mesh(new THREE.SphereGeometry(0.21, 11, 11), creamMat);
    tCurl.scale.set(0.86, 1.05, 0.9);
    tCurl.position.set(0, 0.74, -0.14);
    tCurl.castShadow = true;
    tail.add(tLow, tMid, tCurl);

    bodyRoot.add(belly, tail);
    animTarget.userData.creatureAnim = { creatureType: 'Squirrel', tail, head } satisfies CreatureAnimRefs;
  } else if (creature === 'Badger') {
    const charcoalMat = new THREE.MeshStandardMaterial({ color: '#272C36', roughness: 0.76 });
    const slateFurMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.82 });
    const whiteStripeMat = new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.68 });
    const noseMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.42 });

    // Iconic badger muzzle + white forehead blaze & cheek stripes
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.135, 0.24, 10), whiteStripeMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.04, 0.26);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), noseMat);
    nose.position.set(0, -0.03, 0.39);
    const centerBlaze = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.2, 0.38), whiteStripeMat);
    centerBlaze.position.set(0, 0.13, 0.05);
    for (const side of [-1, 1]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.34), charcoalMat);
      band.position.set(side * 0.11, 0.04, 0.09);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), charcoalMat);
      ear.scale.set(1.0, 1.0, 0.52);
      ear.position.set(side * 0.18, 0.2, -0.02);
      const earRim = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), whiteStripeMat);
      earRim.position.set(side * 0.19, 0.23, 0.01);
      head.add(band, ear, earRim);
    }
    head.add(snout, nose, centerBlaze);
    addEyes(0.1, 0.04, 0.23, 0.04);

    // Grizzled back mantle & short sturdy tail
    const mantle = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), slateFurMat);
    mantle.scale.set(1.05, 1.1, 0.72);
    mantle.position.set(0, 0.84, -0.14);
    const tail = new THREE.Group();
    tail.position.set(0, 0.56, -0.22);
    const tailStub = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 7), whiteStripeMat);
    tailStub.rotation.x = -1.2;
    tailStub.position.set(0, 0.04, -0.12);
    tail.add(tailStub);

    bodyRoot.add(mantle, tail);
    animTarget.userData.creatureAnim = { creatureType: 'Badger', tail, head } satisfies CreatureAnimRefs;
  } else if (creature === 'Owl') {
    const brownFeather = new THREE.MeshStandardMaterial({ color: '#7C5A40', roughness: 0.78 });
    const darkFeather = new THREE.MeshStandardMaterial({ color: '#4E3626', roughness: 0.8 });
    const creamDisc = new THREE.MeshStandardMaterial({ color: '#F5EAD8', roughness: 0.72 });
    const beakGold = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.38 });

    // Heart-like owl facial disc + golden beak + ear-tuft horns
    for (const side of [-1, 1]) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.115, 12), creamDisc);
      disc.position.set(side * 0.095, 0.03, 0.232);
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.2, 6), darkFeather);
      tuft.position.set(side * 0.16, 0.27, 0.02);
      tuft.rotation.z = side * -0.35;
      tuft.castShadow = true;
      head.add(disc, tuft);
    }
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.18, 6), beakGold);
    beak.rotation.x = Math.PI * 0.65;
    beak.position.set(0, -0.02, 0.28);
    head.add(beak);
    addEyes(0.095, 0.04, 0.245, 0.052);

    // Cream breast feathers & wide owl wings
    const breast = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), creamDisc);
    breast.scale.set(0.95, 1.15, 0.62);
    breast.position.set(0, 0.78, 0.15);

    const makeOwlWing = (side: -1 | 1) => {
      const wPivot = new THREE.Group();
      wPivot.position.set(side * 0.28, 0.96, -0.05);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.34), brownFeather);
      upper.position.set(side * 0.18, -0.08, -0.04);
      upper.rotation.z = side * -0.42;
      upper.castShadow = true;
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.24), darkFeather);
      tip.position.set(side * 0.34, -0.18, -0.08);
      tip.rotation.z = side * -0.5;
      wPivot.add(upper, tip);
      return wPivot;
    };
    const wingL = makeOwlWing(-1);
    const wingR = makeOwlWing(1);

    const tail = new THREE.Group();
    tail.position.set(0, 0.54, -0.22);
    const tailFan = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.34), darkFeather);
    tailFan.rotation.x = -0.38;
    tailFan.position.z = -0.14;
    tail.add(tailFan);

    bodyRoot.add(breast, wingL, wingR, tail);
    animTarget.userData.creatureAnim = {
      creatureType: 'Owl',
      tail,
      wingL,
      wingR,
      head,
    } satisfies CreatureAnimRefs;
  } else {
    // Vulture: feathered collar ruff, curved yellow-ivory beak, bald coral head, spreadable wings
    const featherDark = new THREE.MeshStandardMaterial({ color: '#2E2832', roughness: 0.78 });
    const featherTip = new THREE.MeshStandardMaterial({ color: '#524957', roughness: 0.75 });
    const ruffMat = new THREE.MeshStandardMaterial({ color: '#EDE7DE', roughness: 0.88 });
    const beakMat = new THREE.MeshStandardMaterial({ color: '#EAB308', roughness: 0.42 });
    const beakTipMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4 });

    // Neck feather ruff collar
    const ruff = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.095, 8, 14), ruffMat);
    ruff.rotation.x = Math.PI / 2;
    ruff.position.set(0, 1.13, 0.02);
    ruff.castShadow = true;

    // Curved hooked vulture beak
    const beakBase = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.34, 7), beakMat);
    beakBase.rotation.x = Math.PI / 2 + 0.15;
    beakBase.position.set(0, -0.04, 0.32);
    const beakHook = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), beakTipMat);
    beakHook.rotation.x = Math.PI * 0.85;
    beakHook.position.set(0, -0.1, 0.47);
    head.add(beakBase, beakHook);
    addEyes(0.115, 0.05, 0.21, 0.045);

    // Feathered wings mounted on shoulders
    const makeWing = (side: -1 | 1) => {
      const wPivot = new THREE.Group();
      wPivot.position.set(side * 0.28, 1.02, -0.08);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.42), featherDark);
      inner.position.set(side * 0.26, -0.06, -0.06);
      inner.rotation.z = side * -0.45;
      inner.castShadow = true;
      wPivot.add(inner);
      for (let f = 0; f < 4; f++) {
        const pinion = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.12), featherTip);
        pinion.position.set(side * (0.48 + f * 0.04), -0.16 - f * 0.03, -0.16 + f * 0.07);
        pinion.rotation.z = side * -0.52;
        wPivot.add(pinion);
      }
      return wPivot;
    };
    const wingL = makeWing(-1);
    const wingR = makeWing(1);

    // Tail feathers
    const tail = new THREE.Group();
    tail.position.set(0, 0.56, -0.22);
    const fan = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.46), featherDark);
    fan.rotation.x = -0.35;
    fan.position.z = -0.18;
    tail.add(fan);

    bodyRoot.add(ruff, wingL, wingR, tail);
    animTarget.userData.creatureAnim = {
      creatureType: 'Vulture',
      tail,
      wingL,
      wingR,
      head,
    } satisfies CreatureAnimRefs;
  }
}

function defaultPaletteForCreature(creature: CreatureBodyId): {
  tunic: string;
  cloak: string;
  hair: string;
  skin: string;
} {
  switch (creature) {
    case 'Skunk':
      return { tunic: '#1E2028', cloak: '#F8FAFC', hair: '#1A1B22', skin: '#1E2028' };
    case 'Porcupine':
      return { tunic: '#6D442B', cloak: '#D6C3A5', hair: '#3B281E', skin: '#8D5B3C' };
    case 'Mole Rat':
      return { tunic: '#D99B8C', cloak: '#785542', hair: '#A17C6B', skin: '#E8B3A4' };
    case 'Vulture':
      return { tunic: '#38303E', cloak: '#EDE7DE', hair: '#524957', skin: '#E57373' };
    case 'Duckling':
      return { tunic: '#FACC15', cloak: '#FEF08A', hair: '#F59E0B', skin: '#FDE047' };
    case 'Squirrel':
      return { tunic: '#C25E28', cloak: '#F6E5C9', hair: '#9A4319', skin: '#D47338' };
    case 'Badger':
      return { tunic: '#343A46', cloak: '#F1F5F9', hair: '#1E293B', skin: '#272C36' };
    case 'Owl':
      return { tunic: '#7C5A40', cloak: '#F5EAD8', hair: '#4E3626', skin: '#8D6748' };
  }
}

export function buildCreatureMesh(
  creature: CreatureBodyId,
  paletteOverride?: Partial<{ tunic: string; cloak: string; hair: string; skin: string }>
): THREE.Group {
  const base = defaultPaletteForCreature(creature);
  const rig = buildHeroModel(creature, {
    tunic: paletteOverride?.tunic ?? base.tunic,
    cloak: paletteOverride?.cloak ?? base.cloak,
    hair: paletteOverride?.hair ?? base.hair,
    skin: paletteOverride?.skin ?? base.skin,
  });
  // Hide humanoid hero weapons & tools on creature NPCs
  if (rig.sword) rig.sword.visible = false;
  if (rig.shield) rig.shield.visible = false;
  if (rig.axe) rig.axe.visible = false;
  if (rig.fishingPole) rig.fishingPole.visible = false;
  if (rig.torch) rig.torch.visible = false;
  if (rig.heldGeneric) rig.heldGeneric.visible = false;
  rig.group.userData.heroRig = rig;
  return rig.group;
}

export function buildDucklingCompanionMesh(): THREE.Group {
  const mesh = buildCreatureMesh('Duckling');
  mesh.scale.setScalar(0.58);
  return mesh;
}


export function buildHeroModel(
  heroBody: string,
  colors: { tunic: string; cloak: string; hair: string; skin: string }
): HeroRig {
  const group = new THREE.Group();
  const creatureType = resolveCreatureType(heroBody);

  const skinMat = new THREE.MeshStandardMaterial({ color: colors.skin, roughness: 0.65 });
  const tunicMat = new THREE.MeshStandardMaterial({
    color: colors.tunic,
    roughness: 0.55,
    metalness: heroBody === 'Knight' || heroBody === 'Robot' ? 0.55 : 0.08,
  });
  const cloakMat = new THREE.MeshStandardMaterial({ color: colors.cloak, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: colors.hair, roughness: 0.75 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#3B2B23', roughness: 0.8 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#F2C230', roughness: 0.28, metalness: 0.85 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#D0D7E2', roughness: 0.25, metalness: 0.88 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1F1F24', roughness: 0.4 });

  // Contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 20),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.28, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  group.add(shadowDisc);

  // Body pivot around chest/hip center (0, 0.85, 0) so swimming leans cleanly without tilting ground shadow
  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'Hips';
  bodyPivot.position.set(0, 0.85, 0);
  const bodyRoot = new THREE.Group();
  bodyRoot.position.set(0, -0.85, 0);
  bodyPivot.add(bodyRoot);
  group.add(bodyPivot);

  // Articulated waist spine pivot at y=0.56 so torso/arms/head bend together naturally
  const spinePivot = new THREE.Group();
  spinePivot.name = 'Spine';
  spinePivot.position.set(0, 0.56, 0);
  const upperBodyRoot = new THREE.Group();
  upperBodyRoot.position.set(0, -0.56, 0);
  spinePivot.add(upperBodyRoot);
  bodyRoot.add(spinePivot);

  // Legs
  const makeLeg = (x: number, name: string) => {
    const legPivot = new THREE.Group();
    legPivot.name = name;
    legPivot.position.set(x, 0.52, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 6, 10), darkMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.3), bootMat);
    boot.position.set(0, -0.44, 0.04);
    boot.castShadow = true;
    legPivot.add(thigh, boot);
    bodyRoot.add(legPivot);
    return legPivot;
  };
  const legL = makeLeg(0.15, 'LeftUpperLeg');
  const legR = makeLeg(-0.15, 'RightUpperLeg');

  // Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.58, 12), tunicMat);
  torso.position.y = 0.82;
  torso.castShadow = true;
  upperBodyRoot.add(torso);

  // Belt
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.09, 12), bootMat);
  belt.position.y = 0.62;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.06), goldMat);
  buckle.position.set(0, 0.62, 0.23);
  upperBodyRoot.add(belt, buckle);

  // Cloak / backpack
  if (heroBody === 'Adventurer' || heroBody === 'Wizard' || heroBody === 'Knight') {
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.07), cloakMat);
    cape.position.set(0, 0.8, -0.23);
    cape.rotation.x = 0.14;
    cape.castShadow = true;
    upperBodyRoot.add(cape);
  } else if (heroBody === 'Explorer') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.22), bootMat);
    pack.position.set(0, 0.86, -0.26);
    pack.castShadow = true;
    upperBodyRoot.add(pack);
  }

  // Arms with articulated elbow joints (+X is anatomical Left, -X is anatomical Right when facing +Z)
  const makeArm = (x: number, upperName: string, lowerName: string) => {
    const pivot = new THREE.Group();
    pivot.name = upperName;
    pivot.position.set(x, 1.04, 0);
    const upperSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.11, 6, 10), tunicMat);
    upperSleeve.position.y = -0.095;
    upperSleeve.castShadow = true;

    const forearm = new THREE.Group();
    forearm.name = lowerName;
    forearm.position.set(0, -0.19, 0);
    const lowerSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.1, 6, 10), tunicMat);
    lowerSleeve.position.y = -0.09;
    lowerSleeve.castShadow = true;
    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 10, 10),
      heroBody === 'Robot' ? steelMat : skinMat
    );
    hand.position.y = -0.18;
    const handGrip = new THREE.Object3D();
    handGrip.position.set(0, -0.18, 0.02);
    forearm.add(lowerSleeve, hand, handGrip);
    pivot.add(upperSleeve, forearm);
    pivot.userData.forearm = forearm;
    upperBodyRoot.add(pivot);
    return { pivot, forearm, handGrip };
  };
  const { pivot: armL, forearm: forearmL, handGrip: handGripL } = makeArm(0.34, 'LeftUpperArm', 'LeftLowerArm');
  const { pivot: armR, forearm: forearmR, handGrip: handGripR } = makeArm(-0.34, 'RightUpperArm', 'RightLowerArm');

  // Sword on right forearm
  const sword = new THREE.Group();
  sword.position.set(0, -0.19, 0.06);
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 8), bootMat);
  hilt.rotation.x = Math.PI / 2;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.05), goldMat);
  guard.position.z = 0.08;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.54), steelMat);
  blade.position.z = 0.36;
  blade.castShadow = true;
  sword.add(hilt, guard, blade);
  forearmR.add(sword);

  // Woodcutter's Axe on right forearm (hidden unless holding an axe)
  const axe = new THREE.Group();
  axe.position.set(0, -0.19, 0.08);
  axe.visible = false;
  const axeWoodMat = new THREE.MeshStandardMaterial({ color: '#8F5A32', roughness: 0.82, flatShading: true });
  const axeSteelMat = new THREE.MeshStandardMaterial({ color: '#BCC7D6', roughness: 0.3, metalness: 0.82, flatShading: true });
  const axeEdgeMat = new THREE.MeshStandardMaterial({ color: '#EEF4FA', roughness: 0.18, metalness: 0.92, flatShading: true });
  const axeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.84, 6), axeWoodMat);
  axeHandle.rotation.x = Math.PI / 2;
  axeHandle.position.z = 0.3;
  axeHandle.castShadow = true;
  const axeCollar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.14), axeSteelMat);
  axeCollar.position.set(0, 0.02, 0.62);
  const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.22), axeSteelMat);
  axeHead.position.set(0, -0.09, 0.65);
  axeHead.castShadow = true;
  const axeBevel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.29, 4), axeEdgeMat);
  axeBevel.position.set(0, -0.21, 0.66);
  axeBevel.rotation.x = Math.PI / 2;
  axe.add(axeHandle, axeCollar, axeHead, axeBevel);
  forearmR.add(axe);

  // Bamboo Fishing Pole on right forearm (with exact tip anchor for the 3D fishing line)
  const fishingPole = new THREE.Group();
  fishingPole.position.set(0, -0.19, 0.08);
  fishingPole.visible = false;
  const bambooMat = new THREE.MeshStandardMaterial({ color: '#C99B4E', roughness: 0.68, flatShading: true });
  const rodCorkMat = new THREE.MeshStandardMaterial({ color: '#7D4E2A', roughness: 0.85 });
  const rodGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.28, 6), rodCorkMat);
  rodGrip.rotation.x = Math.PI / 2;
  rodGrip.position.z = 0.08;
  const rodShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.028, 1.84, 8), bambooMat);
  rodShaft.rotation.x = Math.PI / 2;
  rodShaft.position.set(0, 0, 1.08);
  rodShaft.castShadow = true;
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.045, 10), goldMat);
  reel.rotation.z = Math.PI / 2;
  reel.position.set(0.04, -0.05, 0.26);
  const fishingRodTip = new THREE.Object3D();
  fishingRodTip.position.set(0, 0, 2.0);
  fishingPole.add(rodGrip, rodShaft, reel, fishingRodTip);
  forearmR.add(fishingPole);

  // Pine Torch on right forearm (casts warm light inside caves!)
  const torch = new THREE.Group();
  torch.position.set(0, -0.19, 0.08);
  torch.visible = false;
  const torchStick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.62, 6), axeWoodMat);
  torchStick.rotation.x = Math.PI / 2 - 0.35;
  torchStick.position.set(0, 0.08, 0.22);
  const torchFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.095, 0.24, 6),
    new THREE.MeshStandardMaterial({ color: '#FFBA49', emissive: '#FF6B00', emissiveIntensity: 2.0, roughness: 0.2, flatShading: true })
  );
  torchFlame.position.set(0, 0.22, 0.44);
  // Keep torchLight mounted on forearmR with initial intensity 0 so WebGPU LightsNode
  // never invalidates & recompiles scene shaders when equipping a torch.
  const torchLight = new THREE.PointLight('#FF9E44', 0, 14, 1.6);
  torchLight.position.set(0, 0.07, 0.56);
  torch.userData.torchLight = torchLight;
  torch.add(torchStick, torchFlame);
  forearmR.add(torch, torchLight);

  // Generic held parcel/orb for misc held items
  const heldGeneric = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.11, 0),
    new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.45, flatShading: true })
  );
  heldGeneric.position.set(0, -0.21, 0.14);
  heldGeneric.visible = false;
  forearmR.add(heldGeneric);

  // Shovel on right forearm
  const shovel = new THREE.Group();
  shovel.position.set(0, -0.19, 0.08);
  shovel.visible = false;
  const shShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.96, 6), axeWoodMat);
  shShaft.rotation.x = Math.PI / 2;
  shShaft.position.z = 0.36;
  shShaft.castShadow = true;
  const shBlade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.032, 0.28), axeSteelMat);
  shBlade.position.z = 0.9;
  shBlade.castShadow = true;
  shovel.add(shShaft, shBlade);
  forearmR.add(shovel);

  // Garden Rake on right forearm
  const rake = new THREE.Group();
  rake.position.set(0, -0.19, 0.08);
  rake.visible = false;
  const rkShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.12, 6), axeWoodMat);
  rkShaft.rotation.x = Math.PI / 2;
  rkShaft.position.z = 0.44;
  rkShaft.castShadow = true;
  const rkBar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.04), axeSteelMat);
  rkBar.position.z = 1.0;
  rake.add(rkShaft, rkBar);
  for (let ti = -2; ti <= 2; ti++) {
    const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.007, 0.12, 4), axeSteelMat);
    tine.position.set(ti * 0.08, -0.055, 1.0);
    rake.add(tine);
  }
  forearmR.add(rake);

  // Garden Hoe on right forearm
  const hoe = new THREE.Group();
  hoe.position.set(0, -0.19, 0.08);
  hoe.visible = false;
  const hoeShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.05, 6), axeWoodMat);
  hoeShaft.rotation.x = Math.PI / 2;
  hoeShaft.position.z = 0.42;
  hoeShaft.castShadow = true;
  const hoeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.032), axeSteelMat);
  hoeBlade.position.set(0, -0.1, 0.94);
  hoeBlade.rotation.x = 0.22;
  hoeBlade.castShadow = true;
  hoe.add(hoeShaft, hoeBlade);
  forearmR.add(hoe);

  // Birch Broom on right forearm
  const broom = new THREE.Group();
  broom.position.set(0, -0.19, 0.08);
  broom.visible = false;
  const brStick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.08, 6), axeWoodMat);
  brStick.rotation.x = Math.PI / 2;
  brStick.position.z = 0.42;
  brStick.castShadow = true;
  const strawMat = new THREE.MeshStandardMaterial({ color: '#EAB308', roughness: 0.9, flatShading: true });
  const brBrush = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 7), strawMat);
  brBrush.rotation.x = -Math.PI / 2;
  brBrush.scale.set(1.2, 1, 0.65);
  brBrush.position.z = 1.02;
  brBrush.castShadow = true;
  broom.add(brStick, brBrush);
  forearmR.add(broom);

  // Copper Watering Can on right forearm
  const wateringCan = new THREE.Group();
  wateringCan.position.set(0, -0.22, 0.14);
  wateringCan.visible = false;
  const copperMat = new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.35, metalness: 0.65, flatShading: true });
  const wcBody = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.25, 10), copperMat);
  wcBody.position.set(0, -0.12, 0.04);
  wcBody.castShadow = true;
  const wcSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.044, 0.28, 6), copperMat);
  wcSpout.position.set(0, -0.04, 0.24);
  wcSpout.rotation.x = Math.PI / 3;
  const wcRose = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.024, 0.05, 8), goldMat);
  wcRose.position.set(0, 0.04, 0.36);
  wcRose.rotation.x = Math.PI / 3;
  const wcHandle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 10, Math.PI), copperMat);
  wcHandle.rotation.y = Math.PI / 2;
  wcHandle.position.set(0, 0.0, 0.04);
  wateringCan.add(wcBody, wcSpout, wcRose, wcHandle);
  forearmR.add(wateringCan);

  // Grappling Hook Launcher on right forearm
  const grapplingHook = buildGrapplingHookHandProp(1.0);
  grapplingHook.position.set(0, -0.19, 0.08);
  forearmR.add(grapplingHook);

  // Hunting Bow on LEFT forearm (right hand draws string in bowPull pose!)
  const bow = new THREE.Group();
  bow.position.set(0.04, -0.19, 0.12);
  bow.visible = false;
  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.46, -0.04),
    new THREE.Vector3(0, -0.22, 0.12),
    new THREE.Vector3(0, 0, 0.18),
    new THREE.Vector3(0, 0.22, 0.12),
    new THREE.Vector3(0, 0.46, -0.04),
  ]);
  const bowStave = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 12, 0.026, 6, false), axeWoodMat);
  bowStave.castShadow = true;
  const bowStringGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.46, -0.04),
    new THREE.Vector3(0, 0, -0.04),
    new THREE.Vector3(0, -0.46, -0.04),
  ]);
  const bowStringLine = new THREE.Line(
    bowStringGeo,
    new THREE.LineBasicMaterial({ color: '#F8FAFC' })
  );
  const bowArrowGroup = new THREE.Group();
  bowArrowGroup.visible = false;
  const nockShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.68, 5), axeWoodMat);
  nockShaft.rotation.x = Math.PI / 2;
  nockShaft.position.set(0.025, 0, 0.24);
  const nockTip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.09, 4), axeSteelMat);
  nockTip.rotation.x = Math.PI / 2;
  nockTip.position.set(0.025, 0, 0.6);
  bowArrowGroup.add(nockShaft, nockTip);
  bow.userData.bowStringLine = bowStringLine;
  bow.userData.bowArrowGroup = bowArrowGroup;
  bow.userData.bowScale = 1;
  bow.add(bowStave, bowStringLine, bowArrowGroup);
  forearmL.add(bow);

  // Sculpted Off-Hand Shield on left forearm (tinted by equipped offhand shield item)
  const shield = new THREE.Group();
  shield.position.set(0.11, -0.06, 0.06);
  shield.rotation.set(0.04, -0.22, 0);
  const shieldFaceMat = new THREE.MeshStandardMaterial({ color: '#B47634', roughness: 0.62, flatShading: true });
  const shieldRimMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.35, metalness: 0.52 });
  const shieldBoard = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.05, 8), shieldFaceMat);
  shieldBoard.rotation.z = Math.PI / 2;
  shieldBoard.scale.set(1.16, 1, 0.92);
  shieldBoard.castShadow = true;
  const shieldRim = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.025, 6, 12), shieldRimMat);
  shieldRim.rotation.y = Math.PI / 2;
  shieldRim.scale.set(0.92, 1.12, 1);
  const shieldBoss = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), shieldRimMat);
  shieldBoss.position.set(0.032, 0, 0);
  shieldBoss.scale.set(0.55, 1, 1);
  shield.userData.tintMeshes = [shieldBoard];
  shield.add(shieldBoard, shieldRim, shieldBoss);
  forearmL.add(shield);

  // Wearable Body Cloak (visible when equipping a wearable body cloak item)
  const wearBodyCloak = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.66, 0.08),
    new THREE.MeshStandardMaterial({ color: '#256F3E', roughness: 0.78, flatShading: true })
  );
  wearBodyCloak.position.set(0, 0.76, -0.25);
  wearBodyCloak.rotation.x = 0.16;
  wearBodyCloak.castShadow = true;
  wearBodyCloak.visible = false;
  bodyRoot.add(wearBodyCloak);

  // Wearable Chest Amulet (visible when equipping an accessory item)
  const wearAccessoryAmulet = new THREE.Group();
  wearAccessoryAmulet.position.set(0, 0.94, 0.25);
  wearAccessoryAmulet.visible = false;
  const amuletRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.08, 0.022, 6, 10),
    new THREE.MeshStandardMaterial({ color: '#E7E5E4', roughness: 0.7, flatShading: true })
  );
  const amuletGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.055, 0),
    new THREE.MeshStandardMaterial({ color: '#2DD4BF', emissive: '#14B8A6', emissiveIntensity: 1.2, roughness: 0.2 })
  );
  amuletGem.position.z = 0.015;
  wearAccessoryAmulet.userData.tintMeshes = [amuletGem];
  wearAccessoryAmulet.add(amuletRing, amuletGem);
  upperBodyRoot.add(wearAccessoryAmulet);

  // Head
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 1.36, 0);
  const cranium = new THREE.Mesh(
    heroBody === 'Robot' ? new THREE.BoxGeometry(0.42, 0.38, 0.4) : new THREE.SphereGeometry(0.25, 14, 14),
    heroBody === 'Robot' ? steelMat : skinMat
  );
  cranium.castShadow = true;
  head.add(cranium);

  // Eyes
  if (heroBody === 'Robot') {
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.11, 0.06),
      new THREE.MeshStandardMaterial({ color: '#3AA0FF', emissive: '#3AA0FF', emissiveIntensity: 0.9, roughness: 0.2 })
    );
    visor.position.set(0, 0.03, 0.2);
    head.add(visor);
  } else {
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#1C1C1E', roughness: 0.3 });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
    eyeL.position.set(-0.08, 0.03, 0.22);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.08;
    head.add(eyeL, eyeR);
  }

  // Archetype headgear
  if (heroBody === 'Wizard') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.05, 16), tunicMat);
    brim.position.y = 0.18;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.56, 14), tunicMat);
    cone.position.y = 0.44;
    cone.rotation.x = -0.14;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.06, 14), goldMat);
    band.position.y = 0.22;
    head.add(brim, cone, band);
  } else if (heroBody === 'Knight') {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.65), steelMat);
    helm.position.y = 0.04;
    const plume = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.32), cloakMat);
    plume.position.set(0, 0.3, -0.04);
    head.add(helm, plume);
  } else if (heroBody === 'Ninja') {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.265, 14, 14), darkMat);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.08, 14), cloakMat);
    band.position.y = 0.12;
    head.add(hood, band);
  } else if (heroBody === 'Explorer') {
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 0.12, 14), new THREE.MeshStandardMaterial({ color: '#D4A86A', roughness: 0.7 }));
    hat.position.y = 0.2;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.255, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    head.add(hair, hat);
  } else if (heroBody === 'Adventurer') {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
    hair.position.y = 0.03;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.38, 12), tunicMat);
    cap.position.set(0, 0.28, -0.06);
    cap.rotation.x = -0.35;
    head.add(hair, cap);
  }

  // Wearable Headgear overlays (toggled when equipping wearables from Inventory)
  const wearHeadHat = new THREE.Group();
  wearHeadHat.position.set(0, 0.24, 0);
  wearHeadHat.visible = false;
  const fHatMat = new THREE.MeshStandardMaterial({ color: '#9A5B2F', roughness: 0.76, flatShading: true });
  const fBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.05, 8), fHatMat);
  const fCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.24, 8), fHatMat);
  fCrown.position.y = 0.13;
  const fBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.245, 0.255, 0.055, 8),
    new THREE.MeshStandardMaterial({ color: '#2F855A', roughness: 0.65 })
  );
  fBand.position.y = 0.05;
  const fFeather = new THREE.Mesh(
    new THREE.ConeGeometry(0.045, 0.22, 4),
    new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.55 })
  );
  fFeather.position.set(0.22, 0.18, 0.02);
  fFeather.rotation.z = -0.35;
  wearHeadHat.userData.tintMeshes = [fBrim, fCrown];
  wearHeadHat.add(fBrim, fCrown, fBand, fFeather);
  head.add(wearHeadHat);

  const wearHeadCrown = new THREE.Group();
  wearHeadCrown.position.set(0, 0.27, 0);
  wearHeadCrown.visible = false;
  const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.2, 0.14, 7), goldMat);
  wearHeadCrown.add(crownBase);
  const crownTintMeshes: THREE.Mesh[] = [crownBase];
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const pt = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 4), goldMat);
    pt.position.set(Math.cos(ang) * 0.19, 0.11, Math.sin(ang) * 0.19);
    wearHeadCrown.add(pt);
    crownTintMeshes.push(pt);
  }
  wearHeadCrown.userData.tintMeshes = crownTintMeshes;
  head.add(wearHeadCrown);

  if (creatureType) {
    attachCreatureParts(creatureType, upperBodyRoot, head, armL, armR, group);
    const cAnim = group.userData.creatureAnim as CreatureAnimRefs | undefined;
    if (cAnim?.tail) cAnim.tail.name = 'Tail';
    if (cAnim?.wingL) cAnim.wingL.name = 'LeftWing';
    if (cAnim?.wingR) cAnim.wingR.name = 'RightWing';
  }

  upperBodyRoot.add(head);
  const heroRigOut: HeroRig = {
    group,
    bodyPivot,
    spinePivot,
    shadowDisc,
    head,
    torso,
    armL,
    armR,
    forearmL,
    forearmR,
    handGripL,
    handGripR,
    legL,
    legR,
    sword,
    axe,
    bow,
    shovel,
    rake,
    hoe,
    broom,
    wateringCan,
    fishingPole,
    fishingRodTip,
    torch,
    grapplingHook,
    heldGeneric,
    shield,
    wearHeadHat,
    wearHeadCrown,
    wearBodyCloak,
    wearAccessoryAmulet,
  };
  group.userData.heroRig = heroRigOut;
  return heroRigOut;
}

/**
 * Builds an articulated Townsperson NPC rig (classic scarf, brimmed cap, robe/tunic silhouette)
 * with full shoulder, elbow, waist, head, and foot joints so NPCs can wave, talk, emote, and animate cleanly.
 */
export function buildProceduralNpcRig(styleTint?: string): HeroRig {
  const group = new THREE.Group();
  group.name = 'ProceduralNpcRoot';

  const robeColor = styleTint || '#3AA0FF';
  const robeMat = new THREE.MeshStandardMaterial({ color: robeColor, roughness: 0.65 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#F3C7A4', roughness: 0.65 });
  const hatMat = new THREE.MeshStandardMaterial({ color: '#FF9F1C', roughness: 0.6 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#3E2B22', roughness: 0.8 });

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.45, 20),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.25, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  group.add(shadowDisc);

  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'Hips';
  bodyPivot.position.set(0, 0.72, 0);
  const bodyRoot = new THREE.Group();
  bodyRoot.position.set(0, -0.72, 0);
  bodyPivot.add(bodyRoot);
  group.add(bodyPivot);

  const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.66, 12), robeMat);
  skirt.position.y = 0.36;
  skirt.castShadow = true;
  bodyRoot.add(skirt);

  const makeFoot = (x: number, name: string) => {
    const legPivot = new THREE.Group();
    legPivot.name = name;
    legPivot.position.set(x, 0.32, 0);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.24), bootMat);
    shoe.position.set(0, -0.26, 0.05);
    shoe.castShadow = true;
    legPivot.add(shoe);
    bodyRoot.add(legPivot);
    return legPivot;
  };
  const legL = makeFoot(0.12, 'LeftUpperLeg');
  const legR = makeFoot(-0.12, 'RightUpperLeg');

  const spinePivot = new THREE.Group();
  spinePivot.name = 'Spine';
  spinePivot.position.set(0, 0.62, 0);
  const upperBody = new THREE.Group();
  upperBody.position.set(0, -0.62, 0);
  spinePivot.add(upperBody);
  bodyRoot.add(spinePivot);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.45, 12), robeMat);
  torso.position.y = 0.84;
  torso.castShadow = true;
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 16), hatMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.07;
  upperBody.add(torso, scarf);

  const makeArm = (x: number, upperName: string, lowerName: string) => {
    const pivot = new THREE.Group();
    pivot.name = upperName;
    pivot.position.set(x, 0.99, 0);
    const upperSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.1, 6, 8), robeMat);
    upperSleeve.position.y = -0.09;
    upperSleeve.castShadow = true;

    const forearm = new THREE.Group();
    forearm.name = lowerName;
    forearm.position.set(0, -0.17, 0);
    const lowerSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.09, 6, 8), robeMat);
    lowerSleeve.position.y = -0.08;
    lowerSleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), skinMat);
    hand.position.y = -0.16;
    const handGrip = new THREE.Object3D();
    handGrip.position.set(0, -0.16, 0.02);
    forearm.add(lowerSleeve, hand, handGrip);
    pivot.add(upperSleeve, forearm);
    upperBody.add(pivot);
    return { pivot, forearm, handGrip };
  };
  const { pivot: armL, forearm: forearmL, handGrip: handGripL } = makeArm(0.29, 'LeftUpperArm', 'LeftLowerArm');
  const { pivot: armR, forearm: forearmR, handGrip: handGripR } = makeArm(-0.29, 'RightUpperArm', 'RightLowerArm');

  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 1.28, 0);
  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 14), skinMat);
  headSphere.castShadow = true;
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1C1C1E', roughness: 0.3 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
  eyeL.position.set(-0.075, 0.02, 0.2);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.075;
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 0.18, 12), hatMat);
  hat.position.y = 0.2;
  hat.castShadow = true;
  head.add(headSphere, eyeL, eyeR, hat);
  upperBody.add(head);

  const npcRig: HeroRig = {
    group,
    bodyPivot,
    spinePivot,
    shadowDisc,
    head,
    torso,
    armL,
    armR,
    forearmL,
    forearmR,
    handGripL,
    handGripR,
    legL,
    legR,
  };
  group.userData.heroRig = npcRig;
  group.userData.npcRig = npcRig;
  return npcRig;
}

/**
 * Builds an articulated procedural Baddie model (Ground Fighter, Winged Flyer, or Boss Warlord)
 * with canonical bone/pivot names so it can be posed & keyframe-animated in Motion Studio and Play Mode.
 */
export function buildProceduralBaddieModel(
  variant: 'ground' | 'flyer' | 'boss' = 'ground',
  styleTint?: string
): { group: THREE.Group; rig: BaddieRig } {
  const group = new THREE.Group();
  group.name = `ProceduralBaddie_${variant}`;
  const isBoss = variant === 'boss';
  const isFlyer = variant === 'flyer';

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(isBoss ? 0.9 : 0.55, 18),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.25, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  const bodyColor = styleTint || (isBoss ? '#9B2242' : isFlyer ? '#524175' : '#D9434E');
  const armorColor = isBoss ? '#F2C230' : '#32323D';
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.55, flatShading: true });
  const darkMat = new THREE.MeshStandardMaterial({ color: armorColor, roughness: 0.42, metalness: 0.45, flatShading: true });
  const bladeMat = new THREE.MeshStandardMaterial({ color: '#D6DEE8', roughness: 0.25, metalness: 0.85, flatShading: true });

  const slashGeo = new THREE.RingGeometry(0.55, 1.32, 16, 1, -0.95, 1.9);
  slashGeo.rotateX(-Math.PI / 2);
  const slashMat = new THREE.MeshBasicMaterial({
    color: '#FF5E3A',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const slashArc = new THREE.Mesh(slashGeo, slashMat);
  slashArc.visible = false;

  if (isFlyer) {
    const bodyPivot = new THREE.Group();
    bodyPivot.name = 'Hips';
    bodyPivot.position.y = 1.25;

    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 1), bodyMat);
    core.castShadow = true;

    const wingGeo = new THREE.BoxGeometry(0.75, 0.06, 0.36);
    const wingL = new THREE.Group();
    wingL.name = 'LeftWing';
    wingL.position.set(-0.26, 0.07, 0);
    const wingLMesh = new THREE.Mesh(wingGeo, darkMat);
    wingLMesh.position.x = -0.34;
    wingLMesh.castShadow = true;
    wingL.add(wingLMesh);

    const wingR = new THREE.Group();
    wingR.name = 'RightWing';
    wingR.position.set(0.26, 0.07, 0);
    const wingRMesh = new THREE.Mesh(wingGeo, darkMat);
    wingRMesh.position.x = 0.34;
    wingRMesh.castShadow = true;
    wingR.add(wingRMesh);

    const eyeMat = new THREE.MeshStandardMaterial({ color: '#FFE066', emissive: '#FF9F1C', emissiveIntensity: 0.8 });
    const eyeL = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), eyeMat);
    eyeL.position.set(-0.13, 0.05, 0.31);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.13;

    slashArc.position.set(0, -0.08, 0.45);
    bodyPivot.add(core, wingL, wingR, eyeL, eyeR, slashArc);
    group.add(bodyPivot);

    const rig: BaddieRig = {
      isFlyer: true,
      bodyPivot,
      wingL,
      wingR,
      slashArc,
      slashMat,
      flashMaterials: [bodyMat, darkMat],
    };
    group.userData.baddieRig = rig;
    return { group, rig };
  }

  const scale = isBoss ? 1.45 : 1.0;
  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'Hips';
  bodyPivot.scale.setScalar(scale);

  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.42, 7), darkMat);
  legs.position.y = 0.21;
  legs.castShadow = true;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.44), bodyMat);
  torso.name = 'Spine';
  torso.position.y = 0.7;
  torso.castShadow = true;

  const headGroup = new THREE.Group();
  headGroup.name = 'Head';
  headGroup.position.set(0, 1.18, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.4), bodyMat);
  head.castShadow = true;
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.44), darkMat);
  brow.position.y = 0.16;
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#FFF', emissive: '#FF4D4D', emissiveIntensity: 0.7 });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.04), eyeMat);
  eyeL.position.set(-0.1, 0, 0.2);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;
  headGroup.add(head, brow, eyeL, eyeR);

  if (isBoss) {
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.18, 0.18, 6),
      new THREE.MeshStandardMaterial({ color: '#F2C230', metalness: 0.85, roughness: 0.25, flatShading: true })
    );
    crown.position.y = 0.3;
    headGroup.add(crown);
  }

  const armL = new THREE.Group();
  armL.name = 'LeftUpperArm';
  armL.position.set(-0.35, 0.88, 0);
  const armLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.15), bodyMat);
  armLMesh.position.y = -0.16;
  armLMesh.castShadow = true;
  const bracer = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.22), darkMat);
  bracer.position.set(-0.02, -0.28, 0.04);
  armL.add(armLMesh, bracer);

  const armR = new THREE.Group();
  armR.name = 'RightUpperArm';
  armR.position.set(0.35, 0.9, 0);
  const armRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.15), bodyMat);
  armRMesh.position.y = -0.16;
  armRMesh.castShadow = true;

  const weapon = new THREE.Group();
  weapon.position.set(0.04, -0.32, 0.06);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.38, 6), darkMat);
  shaft.position.set(0, 0.26, 0.12);
  shaft.rotation.x = 0.32;
  shaft.castShadow = true;
  const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.36, 5), bladeMat);
  spearTip.position.set(0, 0.96, 0.35);
  spearTip.rotation.x = 0.32;
  spearTip.castShadow = true;
  weapon.add(shaft, spearTip);
  armR.add(armRMesh, weapon);

  slashArc.position.set(0, 0.88, 0.32);
  bodyPivot.add(legs, torso, headGroup, armL, armR, slashArc);
  group.add(bodyPivot);

  const rig: BaddieRig = {
    isFlyer: false,
    bodyPivot,
    torso,
    armR,
    armL,
    head: headGroup,
    slashArc,
    slashMat,
    flashMaterials: [bodyMat, darkMat],
  };
  group.userData.baddieRig = rig;
  return { group, rig };
}

