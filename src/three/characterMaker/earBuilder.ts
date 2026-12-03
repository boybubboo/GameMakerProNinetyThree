import * as THREE from 'three';
import type {
  CharacterEarStyle,
  CharacterMakerDoc,
  CharacterSurfaceCoatConfig,
} from '../../types/maker';
import type {
  EarSidePlacement,
  ResolvedCharacterExtras,
  SculptedBladeEarStyle,
} from './types';

/**
 * Builds high-resolution sculpted round bear/squirrel ear geometry with a crisp smooth concave
 * inner ear dish and plush rounded outer rim — zero Marching Cubes asymmetry or voxel dents.
 */
export function buildSculptedRoundEarGeometry(
  eScale: number,
  earColorHex: string,
  innerEarColorHex: string,
  hasInnerEar: boolean,
  innerDepth: number,
  innerScale: number,
  coat: CharacterSurfaceCoatConfig
): { geometry: THREE.BufferGeometry; seamZones: Int16Array } {
  const radialSegs = 40;
  const ringSegs = 20;
  const rx = 0.056 * eScale;
  const ry = 0.060 * eScale;
  const backThick = 0.024 * eScale;
  const rimPeakZ = 0.011 * eScale;
  const dishDepth = hasInnerEar ? (0.004 + innerDepth * 0.017) * eScale : 0;
  const iScale = THREE.MathUtils.clamp(innerScale, 0.25, 1.15);
  const tInnerEdge = THREE.MathUtils.clamp(0.41 * iScale, 0.08, 0.46);

  const earCol = new THREE.Color(earColorHex);
  const inCol = new THREE.Color(innerEarColorHex);
  const tmpC = new THREE.Color();

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const furCovers: number[] = [];
  const seamZonesArr: number[] = [];
  const indices: number[] = [];

  const isFurCoat = coat.mode.startsWith('fur') || coat.mode.startsWith('feathers');

  for (let ri = 0; ri <= ringSegs; ri++) {
    const t = ri / ringSegs; // 0 = front center, 0.48 = outer rim crest, 1.0 = back center
    let rFrac = 0;
    let zVal = 0;
    if (t <= 0.48) {
      const u = t / 0.48;
      rFrac = Math.sin(u * Math.PI * 0.5);
      if (hasInnerEar && innerDepth > 0.02) {
        if (t < tInnerEdge) {
          const uIn = t / tInnerEdge;
          const cup = Math.pow(Math.cos(uIn * Math.PI * 0.5), 1.35);
          zVal = rimPeakZ - dishDepth * cup;
        } else {
          const rimT = THREE.MathUtils.smoothstep(t, tInnerEdge, 0.48);
          zVal = rimPeakZ - 0.005 * eScale * rimT;
        }
      } else {
        zVal = (rimPeakZ + 0.006 * eScale) * Math.cos(u * Math.PI * 0.5);
      }
    } else {
      const u = (t - 0.48) / 0.52;
      rFrac = Math.cos(u * Math.PI * 0.5);
      const startZ = hasInnerEar && innerDepth > 0.02 ? rimPeakZ - 0.005 * eScale : 0;
      zVal = startZ * Math.cos(u * Math.PI * 0.5) - backThick * Math.sin(u * Math.PI * 0.5);
    }

    const isInner = hasInnerEar && t < tInnerEdge;
    const colorBlend = hasInnerEar
      ? THREE.MathUtils.smoothstep(t, tInnerEdge * 0.78, tInnerEdge * 1.02)
      : 1.0;
    tmpC.copy(inCol).lerp(earCol, colorBlend);

    const coverVal = !isFurCoat
      ? 0.0
      : isInner && !coat.innerEarFurEnabled
        ? 0.0
        : isInner
          ? 0.45
          : 1.0;
    const sz = isInner ? 89 : 88;

    for (let ai = 0; ai <= radialSegs; ai++) {
      const theta = (ai / radialSegs) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      // Organic slightly pear-rounded bear/squirrel ear silhouette (broader upper lobe, snugger base)
      const widthMod = 1.0 + 0.07 * sinT - 0.04 * (1 - Math.abs(cosT)) * (sinT < 0 ? 1 : 0);
      const heightMod = 1.0 + 0.05 * sinT;
      const vx = cosT * rx * rFrac * widthMod;
      const vy = sinT * ry * rFrac * heightMod;

      positions.push(vx, vy, zVal);
      uvs.push(ai / radialSegs, t);
      colors.push(tmpC.r, tmpC.g, tmpC.b);
      furCovers.push(coverVal);
      seamZonesArr.push(sz);
    }
  }

  const stride = radialSegs + 1;
  for (let ri = 0; ri < ringSegs; ri++) {
    for (let ai = 0; ai < radialSegs; ai++) {
      const a = ri * stride + ai;
      const b = a + 1;
      const c = (ri + 1) * stride + ai;
      const d = c + 1;
      indices.push(a, d, b, a, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aFurCover', new THREE.Float32BufferAttribute(furCovers, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  // Fix pole & 360-degree UV seam normals so center dish and back are silky smooth
  const normAttr = geometry.attributes.normal as THREE.BufferAttribute;
  for (let ai = 0; ai <= radialSegs; ai++) {
    normAttr.setXYZ(ai, 0, 0, 1);
    normAttr.setXYZ(ringSegs * stride + ai, 0, 0, -1);
  }
  for (let ri = 1; ri < ringSegs; ri++) {
    const i0 = ri * stride;
    const i1 = ri * stride + radialSegs;
    const nx = (normAttr.getX(i0) + normAttr.getX(i1)) * 0.5;
    const ny = (normAttr.getY(i0) + normAttr.getY(i1)) * 0.5;
    const nz = (normAttr.getZ(i0) + normAttr.getZ(i1)) * 0.5;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    normAttr.setXYZ(i0, nx / nLen, ny / nLen, nz / nLen);
    normAttr.setXYZ(i1, nx / nLen, ny / nLen, nz / nLen);
  }
  normAttr.needsUpdate = true;

  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return { geometry, seamZones: new Int16Array(seamZonesArr) };
}


export function isSculptedBladeEarStyle(style: CharacterEarStyle): style is SculptedBladeEarStyle {
  return (
    style === 'rabbitLong' ||
    style === 'rabbitFloppy' ||
    style === 'catFoxTriangle' ||
    style === 'animalPerk' ||
    style === 'horsePerked' ||
    style === 'dogFloppy' ||
    style === 'floppy' ||
    style === 'elfPointed' ||
    style === 'bat' ||
    style === 'fin'
  );
}


export function computeEarSidePlacement(
  style: CharacterEarStyle,
  side: -1 | 1,
  doc: CharacterMakerDoc,
  ext: ResolvedCharacterExtras,
  headCenterY: number,
  headTopY: number
): EarSidePlacement {
  const eScale = doc.earSize;
  const headSideX = doc.head.midRadius * (doc.head.squashX ?? 1) * 0.88;
  const earBaseY = headCenterY + 0.015;
  const earBaseZ = doc.headForwardTilt - 0.01;
  const crownY = ext.headCrown.offsetY;
  const crownZ = ext.headCrown.offsetZ;
  const offX = ext.earOffsetX;
  const offY = ext.earOffsetY;
  const offZ = ext.earOffsetZ;

  if (style === 'rabbitLong') {
    const rootPt = new THREE.Vector3(
      side * (headSideX * 0.52 + offX),
      headTopY + doc.head.endRadius * 0.65 + crownY + offY,
      earBaseZ + crownZ + offZ
    );
    return {
      rootPt,
      socketPt: new THREE.Vector3(
        rootPt.x - side * 0.008 * eScale,
        rootPt.y - 0.012 * eScale,
        rootPt.z - 0.003
      ),
      socketRadii: [0.028 * eScale, 0.022 * eScale, 0.018 * eScale],
      earCenterOffset: new THREE.Vector3(side * 0.032 * eScale, 0.135 * eScale, 0.010 * eScale),
      protectRadius: 0.072 * eScale,
    };
  }
  if (style === 'rabbitFloppy') {
    const rootPt = new THREE.Vector3(
      side * (headSideX * 0.85 + offX),
      earBaseY + 0.055 + offY,
      earBaseZ + offZ
    );
    return {
      rootPt,
      socketPt: new THREE.Vector3(
        rootPt.x - side * 0.014 * eScale,
        rootPt.y - 0.004 * eScale,
        rootPt.z
      ),
      socketRadii: [0.024 * eScale, 0.024 * eScale, 0.022 * eScale],
      earCenterOffset: new THREE.Vector3(side * 0.045 * eScale, -0.075 * eScale, 0.020 * eScale),
      protectRadius: 0.068 * eScale,
    };
  }
  if (style === 'squirrelRound') {
    const rootPt = new THREE.Vector3(
      side * (headSideX * 0.64 + offX),
      headTopY + doc.head.endRadius * 0.72 + crownY + offY,
      earBaseZ - 0.005 + crownZ + offZ
    );
    return {
      rootPt,
      socketPt: new THREE.Vector3(
        side * (headSideX * 0.64 * 0.78 + offX * 0.85),
        rootPt.y - 0.018 * eScale,
        rootPt.z - 0.004
      ),
      socketRadii: [0.022 * eScale, 0.024 * eScale, 0.016 * eScale],
      earCenterOffset: new THREE.Vector3(0, 0, 0),
      protectRadius: 0.064 * eScale,
    };
  }
  if (style === 'catFoxTriangle' || style === 'animalPerk') {
    const rootPt = new THREE.Vector3(
      side * (headSideX * 0.6 + offX),
      headTopY + doc.head.endRadius * 0.56 + crownY + offY,
      earBaseZ - 0.01 + crownZ + offZ
    );
    return {
      rootPt,
      socketPt: new THREE.Vector3(
        rootPt.x - side * 0.010 * eScale,
        rootPt.y - 0.010 * eScale,
        rootPt.z - 0.003
      ),
      socketRadii: [0.032 * eScale, 0.022 * eScale, 0.018 * eScale],
      earCenterOffset: new THREE.Vector3(side * 0.024 * eScale, 0.068 * eScale, 0.012 * eScale),
      protectRadius: 0.068 * eScale,
    };
  }
  if (style === 'horsePerked') {
    const rootPt = new THREE.Vector3(
      side * (headSideX * 0.54 + offX),
      headTopY + doc.head.endRadius * 0.68 + crownY + offY,
      earBaseZ - 0.015 + crownZ + offZ
    );
    return {
      rootPt,
      socketPt: new THREE.Vector3(
        rootPt.x - side * 0.008 * eScale,
        rootPt.y - 0.012 * eScale,
        rootPt.z - 0.003
      ),
      socketRadii: [0.024 * eScale, 0.022 * eScale, 0.018 * eScale],
      earCenterOffset: new THREE.Vector3(side * 0.022 * eScale, 0.072 * eScale, 0.018 * eScale),
      protectRadius: 0.062 * eScale,
    };
  }
  if (style === 'antennae') {
    const rootPt = new THREE.Vector3(
      side * (headSideX * 0.42 + offX),
      headTopY + 0.03 + crownY + offY,
      earBaseZ + 0.03 + crownZ + offZ
    );
    return {
      rootPt,
      socketPt: new THREE.Vector3(rootPt.x, rootPt.y - 0.012 * eScale, rootPt.z),
      socketRadii: [0.016 * eScale, 0.016 * eScale, 0.016 * eScale],
      earCenterOffset: new THREE.Vector3(0, 0.08 * eScale, 0.02),
      protectRadius: 0.04 * eScale,
    };
  }
  // Side-mounted styles: human, elfPointed, floppy, dogFloppy, bat, fin
  const rootPt = new THREE.Vector3(
    side * (headSideX + offX),
    earBaseY + offY,
    earBaseZ + offZ
  );
  const centerOffset =
    style === 'floppy' || style === 'dogFloppy'
      ? new THREE.Vector3(side * 0.045 * eScale, -0.048 * eScale, 0.020 * eScale)
      : style === 'elfPointed'
        ? new THREE.Vector3(side * 0.072 * eScale, 0.030 * eScale, -0.020 * eScale)
        : style === 'bat' || style === 'fin'
          ? new THREE.Vector3(side * 0.078 * eScale, 0.046 * eScale, -0.012 * eScale)
          : new THREE.Vector3(side * 0.018 * eScale, 0, 0);
  return {
    rootPt,
    socketPt: new THREE.Vector3(rootPt.x - side * 0.012 * eScale, rootPt.y, rootPt.z),
    socketRadii: [0.024 * eScale, 0.026 * eScale, 0.020 * eScale],
    earCenterOffset: centerOffset,
    protectRadius: 0.068 * eScale,
  };
}

/**
 * Builds watertight, high-resolution sculpted animal/fantasy blade ear geometry (rabbit, fox/cat/owl,
 * horse, floppy dog/rabbit, elf, bat/fin) directly on headB.bone so ears stay crisp and perfectly
 * synced with neck lowering, crown adjustments, and fur coats at all mesh resolutions.
 */
export function buildSculptedBladeEarGeometry(
  style: SculptedBladeEarStyle,
  side: -1 | 1,
  eScale: number,
  earTilt: number,
  earColorHex: string,
  innerEarColorHex: string,
  tipColorHex: string,
  hasInnerEar: boolean,
  innerDepth: number,
  innerScale: number,
  coat: CharacterSurfaceCoatConfig
): { geometry: THREE.BufferGeometry; seamZones: Int16Array } {
  const uSegs = 28;
  const vSegs = 28;
  const iScale = THREE.MathUtils.clamp(innerScale, 0.25, 1.15);
  const iDepth = THREE.MathUtils.clamp(innerDepth, 0, 1);

  let spinePts: THREE.Vector3[];
  let refFront: THREE.Vector3;
  let hasTipGradient = false;
  let profileWidth: (u: number) => number;
  let profileFrontThick: (u: number) => number;
  let profileBackThick: (u: number) => number;
  let dishSpan: [number, number] = [0.14, 0.86];
  let dishWidthFrac = 0.72;

  switch (style) {
    case 'rabbitLong': {
      spinePts = [
        new THREE.Vector3(0, -0.012 * eScale, 0),
        new THREE.Vector3(side * 0.035 * eScale, 0.14 * eScale, -0.01),
        new THREE.Vector3(side * (0.060 + earTilt * 0.06) * eScale, 0.29 * eScale, -0.035),
      ];
      refFront = new THREE.Vector3(-side * 0.14, 0.06, 0.98).normalize();
      hasTipGradient = true;
      profileWidth = (u) =>
        (0.038 + 0.015 * Math.sin(Math.min(1, u * 1.18) * Math.PI) - 0.016 * Math.pow(u, 2.2)) * eScale;
      profileFrontThick = (u) => THREE.MathUtils.lerp(0.019, 0.011, u) * eScale;
      profileBackThick = (u) => THREE.MathUtils.lerp(0.023, 0.013, u) * eScale;
      dishSpan = [0.10, 0.86];
      dishWidthFrac = 0.68;
      break;
    }
    case 'rabbitFloppy': {
      spinePts = [
        new THREE.Vector3(-side * 0.010 * eScale, 0.005 * eScale, 0),
        new THREE.Vector3(side * (0.062 + Math.max(0, earTilt) * 0.03) * eScale, -0.075 * eScale, 0.016),
        new THREE.Vector3(side * (0.078 + earTilt * 0.04) * eScale, -0.245 * eScale, 0.040),
      ];
      refFront = new THREE.Vector3(-side * 0.78, 0.0, 0.62).normalize();
      hasTipGradient = true;
      profileWidth = (u) =>
        (0.034 + 0.024 * Math.sin(Math.pow(u, 0.75) * Math.PI) * (1 - 0.15 * u)) * eScale;
      profileFrontThick = (u) => THREE.MathUtils.lerp(0.018, 0.013, u) * eScale;
      profileBackThick = (u) => THREE.MathUtils.lerp(0.022, 0.015, u) * eScale;
      dishSpan = [0.12, 0.84];
      dishWidthFrac = 0.66;
      break;
    }
    case 'catFoxTriangle':
    case 'animalPerk': {
      spinePts = [
        new THREE.Vector3(0, -0.012 * eScale, 0),
        new THREE.Vector3(side * (0.026 + earTilt * 0.02) * eScale, 0.072 * eScale, 0.004),
        new THREE.Vector3(side * (0.052 + earTilt * 0.045) * eScale, 0.148 * eScale, 0.008),
      ];
      refFront = new THREE.Vector3(-side * 0.18, 0.05, 0.98).normalize();
      profileWidth = (u) =>
        Math.max(0.006, 0.055 * Math.pow(1 - u * 0.86, 0.85)) * eScale;
      profileFrontThick = (u) => THREE.MathUtils.lerp(0.022, 0.009, u) * eScale;
      profileBackThick = (u) => THREE.MathUtils.lerp(0.027, 0.012, u) * eScale;
      dishSpan = [0.12, 0.84];
      dishWidthFrac = 0.70;
      break;
    }
    case 'horsePerked': {
      spinePts = [
        new THREE.Vector3(0, -0.012 * eScale, 0),
        new THREE.Vector3(side * 0.028 * eScale, 0.075 * eScale, 0.012 * eScale),
        new THREE.Vector3(side * (0.036 + earTilt * 0.03) * eScale, 0.145 * eScale, 0.025 * eScale),
      ];
      refFront = new THREE.Vector3(-side * 0.28, 0.05, 0.96).normalize();
      profileWidth = (u) =>
        (0.029 + 0.012 * Math.sin(u * Math.PI) - 0.016 * Math.pow(u, 2.0)) * eScale;
      profileFrontThick = (u) => THREE.MathUtils.lerp(0.020, 0.010, u) * eScale;
      profileBackThick = (u) => THREE.MathUtils.lerp(0.024, 0.012, u) * eScale;
      dishSpan = [0.12, 0.85];
      dishWidthFrac = 0.66;
      break;
    }
    case 'dogFloppy':
    case 'floppy': {
      spinePts = [
        new THREE.Vector3(-side * 0.010 * eScale, 0.005 * eScale, 0),
        new THREE.Vector3(side * (0.058 + Math.max(0, earTilt) * 0.025) * eScale, -0.040 * eScale, 0.010),
        new THREE.Vector3(side * (0.082 + earTilt * 0.035) * eScale, -0.168 * eScale, 0.030),
      ];
      refFront = new THREE.Vector3(-side * 0.78, 0.0, 0.62).normalize();
      profileWidth = (u) =>
        (0.034 + 0.018 * Math.sin(Math.pow(u, 0.8) * Math.PI)) * eScale;
      profileFrontThick = (u) => THREE.MathUtils.lerp(0.018, 0.012, u) * eScale;
      profileBackThick = (u) => THREE.MathUtils.lerp(0.022, 0.014, u) * eScale;
      dishSpan = [0.12, 0.82];
      dishWidthFrac = 0.65;
      break;
    }
    case 'elfPointed': {
      spinePts = [
        new THREE.Vector3(-side * 0.012 * eScale, 0, 0),
        new THREE.Vector3(side * 0.082 * eScale, (0.032 + earTilt * 0.04) * eScale, -0.036 * eScale),
        new THREE.Vector3(side * 0.162 * eScale, (0.068 + earTilt * 0.08) * eScale, -0.075 * eScale),
      ];
      refFront = new THREE.Vector3(-side * 0.34, 0.12, 0.93).normalize();
      profileWidth = (u) =>
        Math.max(0.005, 0.037 * Math.pow(1 - u * 0.88, 0.82)) * eScale;
      profileFrontThick = (u) => THREE.MathUtils.lerp(0.018, 0.007, u) * eScale;
      profileBackThick = (u) => THREE.MathUtils.lerp(0.022, 0.009, u) * eScale;
      dishSpan = [0.14, 0.82];
      dishWidthFrac = 0.66;
      break;
    }
    case 'bat':
    case 'fin':
    default: {
      spinePts = [
        new THREE.Vector3(-side * 0.012 * eScale, 0, 0),
        new THREE.Vector3(side * 0.088 * eScale, (0.052 + earTilt * 0.03) * eScale, -0.022 * eScale),
        new THREE.Vector3(side * 0.170 * eScale, (0.095 + earTilt * 0.06) * eScale, -0.040 * eScale),
      ];
      refFront = new THREE.Vector3(-side * 0.25, 0.10, 0.96).normalize();
      profileWidth = (u) =>
        Math.max(0.008, (0.042 + 0.028 * Math.sin(u * Math.PI * 0.92)) * (1 - 0.72 * Math.pow(u, 1.8))) *
        eScale;
      profileFrontThick = (u) => THREE.MathUtils.lerp(0.018, 0.008, u) * eScale;
      profileBackThick = (u) => THREE.MathUtils.lerp(0.022, 0.010, u) * eScale;
      dishSpan = [0.12, 0.84];
      dishWidthFrac = 0.68;
      break;
    }
  }

  const curve = new THREE.CatmullRomCurve3(spinePts);
  const earCol = new THREE.Color(earColorHex);
  const inCol = new THREE.Color(innerEarColorHex);
  const tipCol = new THREE.Color(tipColorHex || earColorHex);
  const baseOuterCol = new THREE.Color();
  const tmpC = new THREE.Color();
  const isFurCoat = coat.mode.startsWith('fur') || coat.mode.startsWith('feathers');

  const uDishStart = THREE.MathUtils.clamp(dishSpan[0] + (1 - iScale) * 0.14, 0.08, 0.38);
  const uDishEnd = THREE.MathUtils.clamp(
    uDishStart + (dishSpan[1] - dishSpan[0]) * iScale,
    uDishStart + 0.18,
    0.92
  );
  const dishWFracScaled = THREE.MathUtils.clamp(dishWidthFrac * Math.min(1.12, iScale), 0.22, 0.80);

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const furCovers: number[] = [];
  const seamZonesArr: number[] = [];
  const indices: number[] = [];

  const frameT: THREE.Vector3[] = [];
  const frameN: THREE.Vector3[] = [];
  const frameW: THREE.Vector3[] = [];

  for (let ui = 0; ui <= uSegs; ui++) {
    const u = ui / uSegs;
    const center = curve.getPoint(u);
    const tangent = curve.getTangent(u).normalize();
    const nVec = refFront.clone().addScaledVector(tangent, -refFront.dot(tangent));
    if (nVec.lengthSq() < 1e-5) {
      nVec.set(0, 0, 1).addScaledVector(tangent, -tangent.z);
    }
    nVec.normalize();
    const wVec = new THREE.Vector3().crossVectors(nVec, tangent).normalize();
    frameT.push(tangent);
    frameN.push(nVec);
    frameW.push(wVec);

    // Watertight cosine end caps at u = 0 and u = 1 so silhouette tips are smooth & rounded
    const baseCap = ui === 0 ? 0 : u < 0.06 ? Math.sin((u / 0.06) * Math.PI * 0.5) : 1.0;
    const tipCap =
      ui === uSegs
        ? 0
        : u > 0.88
          ? Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.88) / 0.12, 2)))
          : 1.0;
    const capScale = baseCap * tipCap;

    const halfW = profileWidth(u) * capScale;
    const fThick = profileFrontThick(u) * capScale;
    const bThick = profileBackThick(u) * capScale;

    let uDishEnv = 0;
    if (hasInnerEar && u > uDishStart && u < uDishEnd) {
      const uNorm = (u - uDishStart) / (uDishEnd - uDishStart);
      uDishEnv = Math.pow(Math.sin(uNorm * Math.PI), 0.72);
    }

    const tipBlend = hasTipGradient ? THREE.MathUtils.smoothstep(u, 0.58, 0.92) : 0;
    baseOuterCol.copy(earCol).lerp(tipCol, tipBlend);

    for (let vi = 0; vi <= vSegs; vi++) {
      const theta = (vi / vSegs) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const xLocal = cosT * halfW;
      let zLocal = sinT >= 0 ? sinT * fThick : sinT * bThick;

      let innerBlend = 0;
      if (hasInnerEar && uDishEnv > 0.005 && sinT > 0.04) {
        const wFrac = Math.abs(cosT) / Math.max(0.15, dishWFracScaled);
        if (wFrac < 1.0) {
          const lateralCup = Math.pow(Math.cos(wFrac * Math.PI * 0.5), 1.35);
          const frontCup = THREE.MathUtils.smoothstep(sinT, 0.05, 0.45);
          const dishMask = uDishEnv * lateralCup * frontCup;
          innerBlend = THREE.MathUtils.smoothstep(dishMask, 0.10, 0.42);
          if (iDepth > 0.02) {
            // Safely recess front dish without ever puncturing back wall
            const maxSafeRecess = fThick + bThick * 0.52;
            const targetRecess = Math.min(maxSafeRecess, (0.005 + iDepth * 0.017) * eScale);
            zLocal -= targetRecess * dishMask;
          }
        }
      }

      const vx = center.x + xLocal * wVec.x + zLocal * nVec.x;
      const vy = center.y + xLocal * wVec.y + zLocal * nVec.y;
      const vz = center.z + xLocal * wVec.z + zLocal * nVec.z;
      positions.push(vx, vy, vz);
      uvs.push(vi / vSegs, u);

      tmpC.copy(baseOuterCol).lerp(inCol, innerBlend);
      colors.push(tmpC.r, tmpC.g, tmpC.b);

      const isInner = innerBlend > 0.45;
      const coverVal = !isFurCoat
        ? 0.0
        : isInner && !coat.innerEarFurEnabled
          ? 0.0
          : isInner
            ? 0.45
            : 1.0;
      furCovers.push(coverVal);
      seamZonesArr.push(isInner ? 89 : 88);
    }
  }

  const stride = vSegs + 1;
  for (let ui = 0; ui < uSegs; ui++) {
    for (let vi = 0; vi < vSegs; vi++) {
      const a = ui * stride + vi;
      const b = a + 1;
      const c = (ui + 1) * stride + vi;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aFurCover', new THREE.Float32BufferAttribute(furCovers, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  // Fix pole normals and v=0/v=vSegs seam normals for silky-smooth shading
  const normAttr = geometry.attributes.normal as THREE.BufferAttribute;
  const basePoleN = frameT[0].clone().negate();
  const tipPoleN = frameT[uSegs].clone();
  for (let vi = 0; vi <= vSegs; vi++) {
    normAttr.setXYZ(vi, basePoleN.x, basePoleN.y, basePoleN.z);
    normAttr.setXYZ(uSegs * stride + vi, tipPoleN.x, tipPoleN.y, tipPoleN.z);
  }
  for (let ui = 1; ui < uSegs; ui++) {
    const i0 = ui * stride;
    const i1 = ui * stride + vSegs;
    const nx = (normAttr.getX(i0) + normAttr.getX(i1)) * 0.5;
    const ny = (normAttr.getY(i0) + normAttr.getY(i1)) * 0.5;
    const nz = (normAttr.getZ(i0) + normAttr.getZ(i1)) * 0.5;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    normAttr.setXYZ(i0, nx / nLen, ny / nLen, nz / nLen);
    normAttr.setXYZ(i1, nx / nLen, ny / nLen, nz / nLen);
  }
  normAttr.needsUpdate = true;

  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return { geometry, seamZones: new Int16Array(seamZonesArr) };
}

/**
 * Builds crisp watertight curved insect/alien antenna geometry (tapering stalk + rounded bulb tip).
 */
export function buildSculptedAntennaGeometry(
  side: -1 | 1,
  eScale: number,
  earTilt: number,
  headColorHex: string,
  earColorHex: string
): THREE.BufferGeometry {
  const uSegs = 24;
  const vSegs = 16;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.012 * eScale, 0),
    new THREE.Vector3(side * 0.050 * eScale, 0.11 * eScale, 0.020),
    new THREE.Vector3(side * (0.105 + earTilt * 0.04) * eScale, 0.175 * eScale, 0.060),
  ]);
  const hCol = new THREE.Color(headColorHex);
  const eCol = new THREE.Color(earColorHex);
  const tmpC = new THREE.Color();

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const furCovers: number[] = [];
  const indices: number[] = [];
  const refFront = new THREE.Vector3(0, 0, 1);

  for (let ui = 0; ui <= uSegs; ui++) {
    const u = ui / uSegs;
    const center = curve.getPoint(u);
    const tangent = curve.getTangent(u).normalize();
    const nVec = refFront.clone().addScaledVector(tangent, -refFront.dot(tangent));
    if (nVec.lengthSq() < 1e-5) nVec.set(1, 0, 0).addScaledVector(tangent, -tangent.x);
    nVec.normalize();
    const wVec = new THREE.Vector3().crossVectors(nVec, tangent).normalize();

    const baseCap = ui === 0 ? 0 : u < 0.04 ? Math.sin((u / 0.04) * Math.PI * 0.5) : 1.0;
    let r = THREE.MathUtils.lerp(0.015, 0.010, Math.min(1, u / 0.78)) * eScale;
    if (u > 0.78) {
      const bU = (u - 0.78) / 0.22; // Rounded bulb lobe at tip
      const sphereBell = Math.sin(bU * Math.PI);
      r = (0.010 + 0.020 * sphereBell) * eScale;
      if (ui === uSegs) r = 0;
    } else {
      r *= baseCap;
    }

    const colT = THREE.MathUtils.smoothstep(u, 0.48, 0.80);
    tmpC.copy(hCol).lerp(eCol, colT);

    for (let vi = 0; vi <= vSegs; vi++) {
      const theta = (vi / vSegs) * Math.PI * 2;
      const cosT = Math.cos(theta) * r;
      const sinT = Math.sin(theta) * r;
      positions.push(
        center.x + cosT * wVec.x + sinT * nVec.x,
        center.y + cosT * wVec.y + sinT * nVec.y,
        center.z + cosT * wVec.z + sinT * nVec.z
      );
      uvs.push(vi / vSegs, u);
      colors.push(tmpC.r, tmpC.g, tmpC.b);
      furCovers.push(0.0);
    }
  }

  const stride = vSegs + 1;
  for (let ui = 0; ui < uSegs; ui++) {
    for (let vi = 0; vi < vSegs; vi++) {
      const a = ui * stride + vi;
      const b = a + 1;
      const c = (ui + 1) * stride + vi;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aFurCover', new THREE.Float32BufferAttribute(furCovers, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

