import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type {
  SceneryTextureSlot,
  StylizedCanopyConfig,
  SurfaceTextureSettings,
  VisualStyleId,
} from '../types/maker';
import { applyBotwStyleToObject } from './botwStyleUtils';
import { buildSingleCanopyTreeGroup } from './canopyClusterBuilder';
import { getTerrainTextureAtlas } from './proceduralTextures';
import { createSculptedCanopyLobeGeometry } from './treeGeometry';

export interface VistaTreePlacement {
  x: number;
  y: number;
  z: number;
  s: number;
  rot: number;
}

interface SampledTreeAesthetics {
  treeHeight: number;
  canopyMinY: number;
  canopyMaxY: number;
  canopyRadius: number;
  trunkRadius: number;
  canopyBottomColor: THREE.Color;
  canopyTopColor: THREE.Color;
  barkColor: THREE.Color;
}

const STATIC_ZERO_TIME = { value: 0 };
const WHITE_COLOR = new THREE.Color('#FFFFFF');

function disposeArchetypeOnly(root: THREE.Object3D): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();

  root.traverse((obj) => {
    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      (obj as THREE.InstancedMesh).dispose?.();
    }
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry && !seenGeos.has(mesh.geometry)) {
      seenGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (m && !seenMats.has(m)) {
        seenMats.add(m);
        m.dispose();
      }
    }
  });
}

function isNearWhite(c: THREE.Color): boolean {
  return c.r > 0.93 && c.g > 0.93 && c.b > 0.91;
}

function sampleArchetypeAesthetics(
  archetype: THREE.Object3D,
  config: StylizedCanopyConfig,
  isPineLike: boolean,
  isBirchLike: boolean,
  fallbackBaseColor?: string
): SampledTreeAesthetics {
  const foliageBox = new THREE.Box3();
  const barkBox = new THREE.Box3();
  const tmpPos = new THREE.Vector3();
  const instLocalMat = new THREE.Matrix4();
  const combinedMat = new THREE.Matrix4();
  const instColTmp = new THREE.Color();
  const tmpCol = new THREE.Color();

  // First pass: measure bounding boxes of foliage vs bark in archetype root space
  archetype.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || !mesh.material) return;
    const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!srcMat) return;
    const stdMat = srcMat as THREE.MeshStandardMaterial;
    const isInst = Boolean((mesh as THREE.InstancedMesh).isInstancedMesh);
    const alphaTest = typeof stdMat.alphaTest === 'number' ? stdMat.alphaTest : 0;
    const isFoliage =
      isInst ||
      mesh.userData?.paintPart === 'leaves' ||
      Boolean(srcMat.userData?._vpBakedVertexColors) ||
      Boolean(srcMat.userData?.uHsvShift) ||
      alphaTest > 0;

    if (!mesh.geometry.boundingBox) {
      mesh.geometry.computeBoundingBox();
    }
    const gBox = mesh.geometry.boundingBox;
    if (!gBox) return;

    const targetBox = isFoliage ? foliageBox : barkBox;
    if (isInst) {
      const instMesh = mesh as THREE.InstancedMesh;
      const stride = Math.max(1, Math.floor(instMesh.count / 40));
      for (let i = 0; i < instMesh.count; i += stride) {
        instMesh.getMatrixAt(i, instLocalMat);
        combinedMat.multiplyMatrices(mesh.matrixWorld, instLocalMat);
        const instBox = gBox.clone().applyMatrix4(combinedMat);
        targetBox.union(instBox);
      }
    } else {
      const worldBox = gBox.clone().applyMatrix4(mesh.matrixWorld);
      targetBox.union(worldBox);
    }
  });

  const fullBox = new THREE.Box3();
  if (!foliageBox.isEmpty()) fullBox.union(foliageBox);
  if (!barkBox.isEmpty()) fullBox.union(barkBox);

  const rawHeight = !fullBox.isEmpty() ? fullBox.max.y : isPineLike ? 6.4 : isBirchLike ? 6.0 : 5.4;
  const treeHeight = THREE.MathUtils.clamp(rawHeight, 3.6, 12.5);

  const rawCanopyMaxY = !foliageBox.isEmpty() ? foliageBox.max.y : treeHeight;
  const rawCanopyMinY = !foliageBox.isEmpty()
    ? foliageBox.min.y
    : treeHeight * (isPineLike ? 0.22 : isBirchLike ? 0.44 : 0.36);

  const canopyMaxY = THREE.MathUtils.clamp(rawCanopyMaxY, treeHeight * 0.72, treeHeight * 1.04);
  const canopyMinY = THREE.MathUtils.clamp(
    rawCanopyMinY,
    treeHeight * (isPineLike ? 0.14 : 0.26),
    canopyMaxY - Math.max(1.4, treeHeight * 0.32)
  );
  const canopyMidY = (canopyMinY + canopyMaxY) * 0.5;

  const rawCanopyRadius = !foliageBox.isEmpty()
    ? Math.max(foliageBox.max.x - foliageBox.min.x, foliageBox.max.z - foliageBox.min.z) * 0.5
    : isPineLike
    ? treeHeight * 0.31
    : isBirchLike
    ? treeHeight * 0.26
    : treeHeight * 0.42;
  const canopyRadius = THREE.MathUtils.clamp(rawCanopyRadius, 1.15, Math.max(2.6, treeHeight * 0.62));

  const rawTrunkRadius = !barkBox.isEmpty()
    ? Math.min(barkBox.max.x - barkBox.min.x, barkBox.max.z - barkBox.min.z) * 0.28
    : isBirchLike
    ? 0.19
    : isPineLike
    ? 0.28
    : 0.34;
  const trunkRadius = THREE.MathUtils.clamp(rawTrunkRadius, 0.14, Math.min(0.55, canopyRadius * 0.26));

  // Second pass: sample upper/lower foliage colors and bark color from rendered vertices
  let topR = 0;
  let topG = 0;
  let topB = 0;
  let topCount = 0;
  let botR = 0;
  let botG = 0;
  let botB = 0;
  let botCount = 0;
  let barkR = 0;
  let barkG = 0;
  let barkB = 0;
  let barkCount = 0;

  archetype.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || !mesh.material) return;
    const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!posAttr || posAttr.count === 0) return;

    const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!srcMat) return;
    const stdMat = srcMat as THREE.MeshStandardMaterial;
    const isInst = Boolean((mesh as THREE.InstancedMesh).isInstancedMesh);
    const alphaTest = typeof stdMat.alphaTest === 'number' ? stdMat.alphaTest : 0;
    const isFoliage =
      isInst ||
      mesh.userData?.paintPart === 'leaves' ||
      Boolean(srcMat.userData?._vpBakedVertexColors) ||
      Boolean(srcMat.userData?.uHsvShift) ||
      alphaTest > 0;

    const useGeoVertexColors =
      Boolean(mesh.geometry.attributes.color) &&
      (Boolean(stdMat.vertexColors) || Boolean(srcMat.userData?._vpBakedVertexColors));
    const colAttr = useGeoVertexColors
      ? (mesh.geometry.attributes.color as THREE.BufferAttribute | undefined)
      : undefined;
    const matColor = stdMat.color ? stdMat.color : WHITE_COLOR;
    const hsvShift =
      srcMat.userData?.uHsvShift instanceof THREE.Vector3 ? srcMat.userData.uHsvShift : null;
    const hasHsv = Boolean(
      hsvShift &&
        (Math.abs(hsvShift.x) > 1e-4 || Math.abs(hsvShift.y) > 1e-4 || Math.abs(hsvShift.z) > 1e-4)
    );

    if (isInst) {
      const instMesh = mesh as THREE.InstancedMesh;
      const hasInstCol = Boolean(instMesh.instanceColor);
      const stride = Math.max(1, Math.floor(instMesh.count / 36));
      for (let i = 0; i < instMesh.count; i += stride) {
        instMesh.getMatrixAt(i, instLocalMat);
        combinedMat.multiplyMatrices(mesh.matrixWorld, instLocalMat);
        tmpPos.set(0, 0, 0).applyMatrix4(combinedMat);
        tmpCol.copy(matColor);
        if (hasInstCol) {
          instMesh.getColorAt(i, instColTmp);
          tmpCol.multiply(instColTmp);
        }
        if (hasHsv && hsvShift) {
          tmpCol.offsetHSL(hsvShift.x, hsvShift.y, hsvShift.z);
        }
        if (tmpPos.y >= canopyMidY) {
          topR += tmpCol.r;
          topG += tmpCol.g;
          topB += tmpCol.b;
          topCount++;
        } else {
          botR += tmpCol.r;
          botG += tmpCol.g;
          botB += tmpCol.b;
          botCount++;
        }
      }
      return;
    }

    const step = Math.max(1, Math.floor(posAttr.count / 32));
    for (let v = 0; v < posAttr.count; v += step) {
      tmpPos.fromBufferAttribute(posAttr, v).applyMatrix4(mesh.matrixWorld);
      tmpCol.copy(matColor);
      if (colAttr && v < colAttr.count) {
        tmpCol.r *= colAttr.getX(v);
        tmpCol.g *= colAttr.getY(v);
        tmpCol.b *= colAttr.getZ(v);
      }
      if (hasHsv && hsvShift) {
        tmpCol.offsetHSL(hsvShift.x, hsvShift.y, hsvShift.z);
      }

      if (isFoliage) {
        if (tmpPos.y >= canopyMidY) {
          topR += tmpCol.r;
          topG += tmpCol.g;
          topB += tmpCol.b;
          topCount++;
        } else {
          botR += tmpCol.r;
          botG += tmpCol.g;
          botB += tmpCol.b;
          botCount++;
        }
      } else {
        barkR += tmpCol.r;
        barkG += tmpCol.g;
        barkB += tmpCol.b;
        barkCount++;
      }
    }
  });

  const cfgLeafFallback = new THREE.Color(
    (isPineLike ? config.coniferTopColor : config.canopyBaseTopColor) ||
      config.foliageBaseColor ||
      config.ezTree?.leafTint ||
      fallbackBaseColor ||
      (isPineLike ? '#3D843B' : isBirchLike ? '#7AC94B' : '#4E9A3F')
  );
  const cfgLeafBottomFallback = new THREE.Color(
    (isPineLike ? config.coniferBottomColor : config.canopyBaseBottomColor) ||
      cfgLeafFallback.clone().multiplyScalar(0.76)
  );

  const canopyTopColor =
    topCount > 0
      ? new THREE.Color(topR / topCount, topG / topCount, topB / topCount)
      : botCount > 0
      ? new THREE.Color(botR / botCount, botG / botCount, botB / botCount).multiplyScalar(1.08)
      : cfgLeafFallback.clone();

  const canopyBottomColor =
    botCount > 0
      ? new THREE.Color(botR / botCount, botG / botCount, botB / botCount)
      : topCount > 0
      ? canopyTopColor.clone().multiplyScalar(0.78)
      : cfgLeafBottomFallback.clone();

  // Guard against white un-tinted texture materials washing out foliage color
  if (isNearWhite(canopyTopColor) && !isNearWhite(cfgLeafFallback)) {
    canopyTopColor.copy(cfgLeafFallback);
  }
  if (isNearWhite(canopyBottomColor) && !isNearWhite(cfgLeafBottomFallback)) {
    canopyBottomColor.copy(cfgLeafBottomFallback);
  }

  // Ensure pleasant subtle sunlit contrast between crown top and shaded underside
  const topLum = canopyTopColor.r * 0.299 + canopyTopColor.g * 0.587 + canopyTopColor.b * 0.114;
  const botLum = canopyBottomColor.r * 0.299 + canopyBottomColor.g * 0.587 + canopyBottomColor.b * 0.114;
  if (Math.abs(topLum - botLum) < 0.045) {
    canopyBottomColor.multiplyScalar(0.8);
    canopyTopColor.multiplyScalar(1.06);
  }

  const cfgBarkFallback = new THREE.Color(
    config.barkColor || (isBirchLike ? '#DDD7CA' : isPineLike ? '#5D4029' : '#6A4A30')
  );
  const barkColor =
    barkCount > 0
      ? new THREE.Color(barkR / barkCount, barkG / barkCount, barkB / barkCount)
      : cfgBarkFallback.clone();
  if (isNearWhite(barkColor) && !isBirchLike && !isNearWhite(cfgBarkFallback)) {
    barkColor.copy(cfgBarkFallback);
  }

  return {
    treeHeight,
    canopyMinY,
    canopyMaxY,
    canopyRadius,
    trunkRadius,
    canopyBottomColor,
    canopyTopColor,
    barkColor,
  };
}

/**
 * Lightweight sculpted 3D pine bough tier (watertight star-lobed evergreen skirt, ~70 tris/tier).
 * Built specifically for 360° vista forests so distant conifers have full 3D depth with zero flat billboards.
 */
function createVistaPineTierGeometry(
  radius: number,
  height: number,
  points = 7,
  seed = 1
): THREE.BufferGeometry {
  const segs = points * 2;
  const heightSegs = 2;
  const geo = new THREE.CylinderGeometry(radius * 0.06, radius, height, segs, heightSegs, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const halfH = height * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const radial = Math.hypot(x, z);
    if (radial < 0.035) continue;

    const downT = THREE.MathUtils.clamp((halfH - y) / Math.max(0.01, height), 0, 1);
    const angle = Math.atan2(z, x);
    const lobeWave = Math.cos(angle * points + seed * 1.3);
    const asymmetry = 1 + 0.08 * Math.sin(angle * 3 + seed * 2.1) + 0.05 * Math.cos(angle * 2 - seed);
    const skirtBell = 1 + Math.pow(downT, 1.5) * 0.16;
    const lobeAmp = 0.06 + 0.22 * Math.pow(downT, 1.12);
    const rScale = skirtBell * asymmetry * (1 + lobeAmp * lobeWave);
    const droop =
      Math.pow(downT, 1.45) * height * (0.14 * Math.max(0, lobeWave) - 0.04 * Math.max(0, -lobeWave));

    pos.setXYZ(i, x * rScale, y - droop, z * rScale);
  }

  geo.computeVertexNormals();
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (uvAttr) {
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(i, uvAttr.getX(i) * 2.6, uvAttr.getY(i) * 1.5);
    }
  }
  return geo;
}

/**
 * Normalizes a geometry to non-indexed (position, normal, uv, color) with vertical shading
 * and optional outward radial canopy normal blending so multi-lobe 3D crowns light seamlessly.
 */
function finalizeVistaPartGeometry(
  rawGeo: THREE.BufferGeometry,
  opts: {
    bottomColor: THREE.Color;
    topColor: THREE.Color;
    minY: number;
    maxY: number;
    shadeMul?: number;
    radialNormalCenter?: THREE.Vector3;
    radialBlend?: number;
  }
): THREE.BufferGeometry {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nrm = geo.attributes.normal as THREE.BufferAttribute;
  const vCount = pos.count;

  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
  }

  const spanY = Math.max(0.25, opts.maxY - opts.minY);
  const shadeMul = opts.shadeMul ?? 1.0;
  const radialBlend = opts.radialBlend ?? 0;
  const center = opts.radialNormalCenter;
  const cols = new Float32Array(vCount * 3);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < vCount; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    if (center && radialBlend > 0) {
      const dx = vx - center.x;
      const dy = (vy - center.y) * 1.1 + spanY * 0.16;
      const dz = vz - center.z;
      const dLen = Math.max(0.001, Math.hypot(dx, dy, dz));
      const rx = dx / dLen;
      const ry = dy / dLen;
      const rz = dz / dLen;

      const nx = THREE.MathUtils.lerp(nrm.getX(i), rx, radialBlend);
      const ny = THREE.MathUtils.lerp(nrm.getY(i), ry, radialBlend);
      const nz = THREE.MathUtils.lerp(nrm.getZ(i), rz, radialBlend);
      const nLen = Math.max(0.001, Math.hypot(nx, ny, nz));
      nrm.setXYZ(i, nx / nLen, ny / nLen, nz / nLen);
    }

    const t = THREE.MathUtils.clamp((vy - opts.minY) / spanY, 0, 1);
    tmpCol.copy(opts.bottomColor).lerp(opts.topColor, Math.pow(t, 0.85));
    cols[i * 3] = THREE.MathUtils.clamp(tmpCol.r * shadeMul, 0, 1.25);
    cols[i * 3 + 1] = THREE.MathUtils.clamp(tmpCol.g * shadeMul, 0, 1.25);
    cols[i * 3 + 2] = THREE.MathUtils.clamp(tmpCol.b * shadeMul, 0, 1.25);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return geo;
}

function buildVolumetricVistaTreeGeometries(
  aesthetics: SampledTreeAesthetics,
  isPineLike: boolean,
  isBirchLike: boolean
): { trunkGeo: THREE.BufferGeometry; foliageGeo: THREE.BufferGeometry } {
  const {
    treeHeight,
    canopyMinY,
    canopyMaxY,
    canopyRadius,
    trunkRadius,
    canopyBottomColor,
    canopyTopColor,
    barkColor,
  } = aesthetics;

  // Blend bark tint slightly toward white so detailed bark atlas textures stay vivid & never double-darken
  const barkTopTint = barkColor.clone().lerp(WHITE_COLOR, isBirchLike ? 0.65 : 0.48);
  const barkBotTint = barkTopTint.clone().multiplyScalar(0.82);

  const trunkParts: THREE.BufferGeometry[] = [];
  const foliageParts: THREE.BufferGeometry[] = [];
  const rootAnchorY = -0.45;
  const canopySpanY = Math.max(1.6, canopyMaxY - canopyMinY);
  const crownCenter = new THREE.Vector3(0, canopyMinY + canopySpanY * 0.48, 0);

  if (isPineLike) {
    // 1. Sturdy tapered conifer trunk extending well into the bough tiers
    const trunkTopY = canopyMinY + canopySpanY * 0.68;
    const trunkH = Math.max(1.6, trunkTopY - rootAnchorY);
    const trunkCyl = new THREE.CylinderGeometry(
      trunkRadius * 0.24,
      trunkRadius * 1.18,
      trunkH,
      7,
      1,
      false
    );
    trunkCyl.translate(0, rootAnchorY + trunkH * 0.5, 0);
    trunkParts.push(
      finalizeVistaPartGeometry(trunkCyl, {
        bottomColor: barkBotTint,
        topColor: barkTopTint,
        minY: rootAnchorY,
        maxY: trunkTopY,
      })
    );
    trunkCyl.dispose();

    // 2. Four overlapping 3D star-lobed evergreen bough tiers (full 3D silhouette from every angle)
    const tiers = [
      { fracBot: 0.0, heightFrac: 0.44, radScale: 1.05, pts: 7, seed: 1.3, shade: 0.9 },
      { fracBot: 0.24, heightFrac: 0.40, radScale: 0.84, pts: 7, seed: 2.9, shade: 0.96 },
      { fracBot: 0.48, heightFrac: 0.36, radScale: 0.62, pts: 6, seed: 4.5, shade: 1.01 },
      { fracBot: 0.70, heightFrac: 0.32, radScale: 0.38, pts: 5, seed: 6.1, shade: 1.07 },
    ];

    for (let i = 0; i < tiers.length; i++) {
      const tr = tiers[i];
      const tierH = Math.max(0.95, canopySpanY * tr.heightFrac);
      const tierR = Math.max(0.42, canopyRadius * tr.radScale);
      const tierGeo = createVistaPineTierGeometry(tierR, tierH, tr.pts, tr.seed);
      tierGeo.rotateY(i * 2.399963);
      tierGeo.translate(0, canopyMinY + canopySpanY * tr.fracBot + tierH * 0.48, 0);
      foliageParts.push(
        finalizeVistaPartGeometry(tierGeo, {
          bottomColor: canopyBottomColor,
          topColor: canopyTopColor,
          minY: canopyMinY,
          maxY: canopyMaxY,
          shadeMul: tr.shade,
          radialNormalCenter: crownCenter,
          radialBlend: 0.36,
        })
      );
      tierGeo.dispose();
    }
  } else if (isBirchLike) {
    // 1. Slender, slightly curved pale birch trunk + 2 delicate upper fork limbs
    const trunkTopY = canopyMinY + canopySpanY * 0.48;
    const trunkH = Math.max(2.0, trunkTopY - rootAnchorY);
    const trunkCyl = new THREE.CylinderGeometry(
      trunkRadius * 0.42,
      trunkRadius * 1.05,
      trunkH,
      7,
      3,
      false
    );
    const tPos = trunkCyl.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tPos.count; i++) {
      const ty = tPos.getY(i);
      const normY = (ty + trunkH * 0.5) / trunkH;
      const swayX = Math.sin(normY * Math.PI * 0.95) * 0.14;
      const swayZ = Math.cos(normY * Math.PI * 0.7) * 0.06 - 0.06;
      tPos.setXYZ(i, tPos.getX(i) + swayX, ty, tPos.getZ(i) + swayZ);
    }
    trunkCyl.computeVertexNormals();
    trunkCyl.translate(0, rootAnchorY + trunkH * 0.5, 0);
    trunkParts.push(
      finalizeVistaPartGeometry(trunkCyl, {
        bottomColor: barkBotTint,
        topColor: barkTopTint,
        minY: rootAnchorY,
        maxY: trunkTopY,
      })
    );
    trunkCyl.dispose();

    const forkSpecs = [
      { ang: 0.7, tilt: 0.44, len: canopyRadius * 0.72, yFrac: 0.74 },
      { ang: 3.6, tilt: 0.38, len: canopyRadius * 0.64, yFrac: 0.82 },
    ];
    for (const fk of forkSpecs) {
      const limb = new THREE.CylinderGeometry(
        trunkRadius * 0.18,
        trunkRadius * 0.38,
        fk.len,
        5,
        1,
        false
      );
      limb.translate(0, fk.len * 0.5, 0);
      limb.rotateZ(fk.tilt);
      limb.rotateY(fk.ang);
      limb.translate(0, rootAnchorY + trunkH * fk.yFrac, 0);
      trunkParts.push(
        finalizeVistaPartGeometry(limb, {
          bottomColor: barkBotTint,
          topColor: barkTopTint,
          minY: rootAnchorY,
          maxY: trunkTopY + fk.len,
        })
      );
      limb.dispose();
    }

    // 2. Four tall, graceful overlapping 3D sculpted birch foliage billows
    const birchLobes = [
      { ox: 0.0, oy: 0.64, oz: 0.0, r: 0.74, sx: 0.92, sy: 1.24, sz: 0.92, seed: 3.1, shade: 1.05 },
      { ox: 0.42, oy: 0.42, oz: 0.24, r: 0.62, sx: 0.94, sy: 1.12, sz: 0.94, seed: 5.4, shade: 0.98 },
      { ox: -0.44, oy: 0.36, oz: 0.16, r: 0.58, sx: 0.92, sy: 1.08, sz: 0.92, seed: 8.2, shade: 0.94 },
      { ox: 0.06, oy: 0.28, oz: -0.42, r: 0.56, sx: 0.92, sy: 1.12, sz: 0.92, seed: 11.1, shade: 0.92 },
    ];

    for (const lb of birchLobes) {
      const lobeGeo = createSculptedCanopyLobeGeometry(
        canopyRadius * lb.r,
        lb.sx,
        lb.sy,
        lb.sz,
        lb.seed,
        8,
        6,
        2.3,
        1.7
      );
      lobeGeo.translate(
        canopyRadius * lb.ox,
        canopyMinY + canopySpanY * lb.oy,
        canopyRadius * lb.oz
      );
      foliageParts.push(
        finalizeVistaPartGeometry(lobeGeo, {
          bottomColor: canopyBottomColor,
          topColor: canopyTopColor,
          minY: canopyMinY,
          maxY: canopyMaxY,
          shadeMul: lb.shade,
          radialNormalCenter: crownCenter,
          radialBlend: 0.6,
        })
      );
      lobeGeo.dispose();
    }
  } else {
    // Broadleaf / Oak / Fantasy / Custom: sturdy root-flared trunk + 3 bough forks + 5 billowing 3D crown lobes
    const trunkTopY = canopyMinY + canopySpanY * 0.42;
    const trunkH = Math.max(1.8, trunkTopY - rootAnchorY);
    const trunkCyl = new THREE.CylinderGeometry(
      trunkRadius * 0.52,
      trunkRadius * 1.32,
      trunkH,
      7,
      2,
      false
    );
    // Subtle organic root flare at base
    const tPos = trunkCyl.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tPos.count; i++) {
      const ty = tPos.getY(i);
      const normY = (ty + trunkH * 0.5) / trunkH;
      const flare = normY < 0.35 ? 1 + (1 - normY / 0.35) * 0.22 : 1;
      tPos.setXYZ(i, tPos.getX(i) * flare, ty, tPos.getZ(i) * flare);
    }
    trunkCyl.computeVertexNormals();
    trunkCyl.translate(0, rootAnchorY + trunkH * 0.5, 0);
    trunkParts.push(
      finalizeVistaPartGeometry(trunkCyl, {
        bottomColor: barkBotTint,
        topColor: barkTopTint,
        minY: rootAnchorY,
        maxY: trunkTopY,
      })
    );
    trunkCyl.dispose();

    const forkSpecs = [
      { ang: 0.4, tilt: 0.58, len: canopyRadius * 0.78, yFrac: 0.72 },
      { ang: 2.55, tilt: 0.62, len: canopyRadius * 0.74, yFrac: 0.76 },
      { ang: 4.65, tilt: 0.55, len: canopyRadius * 0.72, yFrac: 0.7 },
    ];
    for (const fk of forkSpecs) {
      const limb = new THREE.CylinderGeometry(
        trunkRadius * 0.24,
        trunkRadius * 0.46,
        fk.len,
        5,
        1,
        false
      );
      limb.translate(0, fk.len * 0.5, 0);
      limb.rotateZ(fk.tilt);
      limb.rotateY(fk.ang);
      limb.translate(0, rootAnchorY + trunkH * fk.yFrac, 0);
      trunkParts.push(
        finalizeVistaPartGeometry(limb, {
          bottomColor: barkBotTint,
          topColor: barkTopTint,
          minY: rootAnchorY,
          maxY: trunkTopY + fk.len,
        })
      );
      limb.dispose();
    }

    // Five organically sculpted overlapping 3D canopy billows (rich silhouette from every direction & overhead)
    const oakLobes = [
      { ox: 0.0, oy: 0.66, oz: 0.0, r: 0.72, sx: 1.15, sy: 0.88, sz: 1.12, seed: 1.2, shade: 1.06 },
      { ox: 0.52, oy: 0.42, oz: 0.22, r: 0.56, sx: 1.08, sy: 0.86, sz: 1.04, seed: 2.7, shade: 0.99 },
      { ox: -0.48, oy: 0.46, oz: 0.28, r: 0.54, sx: 1.06, sy: 0.88, sz: 1.02, seed: 4.1, shade: 0.96 },
      { ox: -0.24, oy: 0.34, oz: -0.48, r: 0.52, sx: 1.08, sy: 0.84, sz: 1.04, seed: 5.6, shade: 0.92 },
      { ox: 0.34, oy: 0.36, oz: -0.42, r: 0.50, sx: 1.04, sy: 0.86, sz: 1.02, seed: 7.3, shade: 0.94 },
    ];

    for (const lb of oakLobes) {
      const lobeGeo = createSculptedCanopyLobeGeometry(
        canopyRadius * lb.r,
        lb.sx,
        lb.sy,
        lb.sz,
        lb.seed,
        8,
        6,
        2.4,
        1.7
      );
      lobeGeo.translate(
        canopyRadius * lb.ox,
        canopyMinY + canopySpanY * lb.oy,
        canopyRadius * lb.oz
      );
      foliageParts.push(
        finalizeVistaPartGeometry(lobeGeo, {
          bottomColor: canopyBottomColor,
          topColor: canopyTopColor,
          minY: canopyMinY,
          maxY: canopyMaxY,
          shadeMul: lb.shade,
          radialNormalCenter: crownCenter,
          radialBlend: 0.62,
        })
      );
      lobeGeo.dispose();
    }
  }

  const trunkGeo = mergeGeometries(trunkParts, false) ?? new THREE.BufferGeometry();
  const foliageGeo = mergeGeometries(foliageParts, false) ?? new THREE.BufferGeometry();
  for (const g of trunkParts) g.dispose();
  for (const g of foliageParts) g.dispose();

  trunkGeo.computeBoundingBox();
  trunkGeo.computeBoundingSphere();
  foliageGeo.computeBoundingBox();
  foliageGeo.computeBoundingSphere();

  return { trunkGeo, foliageGeo };
}

/**
 * Builds a 100% volumetric, multi-part sculpted 3D instanced vista forest for a species
 * (2 opaque draw calls per species: trunks + sculpted 3D foliage crowns — zero flat billboards),
 * automatically matching the height, canopy proportions, and color palette of the user's configured tree.
 */
export function buildVistaTreeSpeciesInstancedGroup(opts: {
  config: StylizedCanopyConfig;
  speciesKey: string;
  style: VisualStyleId;
  placements: VistaTreePlacement[];
  treeScaleMultiplier?: number;
  fallbackBaseColor?: string;
  sceneryTextures?: Partial<Record<SceneryTextureSlot, SurfaceTextureSettings>>;
}): THREE.Group {
  const resultGroup = new THREE.Group();
  const {
    config,
    speciesKey,
    style,
    placements,
    treeScaleMultiplier = 1,
    fallbackBaseColor,
    sceneryTextures,
  } = opts;

  if (placements.length === 0) return resultGroup;

  const spLower = speciesKey.toLowerCase();
  const isPineLike =
    spLower.includes('pine') ||
    spLower.includes('conifer') ||
    config.treeType === 'conifer' ||
    config.ezTree?.presetId === 'ezPine' ||
    config.ezTree?.growthType === 'evergreen';
  const isBirchLike =
    !isPineLike &&
    (spLower.includes('birch') ||
      config.treeType === 'birch' ||
      config.ezTree?.presetId === 'ezAspen');

  // Build 1 lightweight archetype solely to measure the user's configured proportions & palette
  const vistaCfg: StylizedCanopyConfig = {
    ...config,
    canopyLeafCount:
      typeof config.canopyLeafCount === 'number'
        ? Math.min(config.canopyLeafCount, 40)
        : 40,
    windSway: 0,
  };

  const archetype = buildSingleCanopyTreeGroup(
    vistaCfg,
    `vista_arch_${speciesKey}`,
    style,
    STATIC_ZERO_TIME,
    fallbackBaseColor,
    {
      sceneryTextures,
      detail: 'forest',
    }
  );
  const archRootSink = (archetype.userData.rootSinkLocal as number | undefined) ?? 0;
  if (archRootSink > 0) {
    archetype.position.y = -archRootSink;
  }
  archetype.updateMatrixWorld(true);

  const aesthetics = sampleArchetypeAesthetics(
    archetype,
    config,
    isPineLike,
    isBirchLike,
    fallbackBaseColor
  );
  disposeArchetypeOnly(archetype);

  const { trunkGeo, foliageGeo } = buildVolumetricVistaTreeGeometries(
    aesthetics,
    isPineLike,
    isBirchLike
  );

  const atlas = getTerrainTextureAtlas();
  const barkMap = isBirchLike ? atlas.birchBark : isPineLike ? atlas.pineBark : atlas.oakBark;
  const leafMap = isBirchLike ? atlas.birchLeaves : isPineLike ? atlas.pineLeaves : atlas.oakLeaves;

  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: barkMap,
    roughness: isBirchLike ? 0.84 : 0.9,
    metalness: 0.0,
    envMapIntensity: 0.42,
  });

  const foliageMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: leafMap,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.34,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, placements.length);
  trunkInst.castShadow = false;
  trunkInst.receiveShadow = false;
  trunkInst.frustumCulled = false;

  const foliageInst = new THREE.InstancedMesh(foliageGeo, foliageMat, placements.length);
  foliageInst.castShadow = false;
  foliageInst.receiveShadow = false;
  foliageInst.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const instTint = new THREE.Color();

  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    const baseS = p.s * treeScaleMultiplier;
    // Subtle organic aspect ratio variation so distant groves feel natural and non-repetitive
    const xzVar = 0.93 + ((i * 13) % 7) * 0.025;
    const yVar = 0.9 + ((i * 17) % 9) * 0.028;

    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.set(baseS * xzVar, baseS * yVar, baseS * xzVar);
    dummy.updateMatrix();

    trunkInst.setMatrixAt(i, dummy.matrix);
    foliageInst.setMatrixAt(i, dummy.matrix);

    const barkShade = 0.9 + (i % 5) * 0.04;
    instTint.setRGB(barkShade, barkShade, barkShade);
    trunkInst.setColorAt(i, instTint);

    const leafShade = 0.89 + ((i * 7) % 6) * 0.04;
    const warmBias = ((i % 3) - 1) * 0.03;
    instTint.setRGB(
      THREE.MathUtils.clamp(leafShade + warmBias, 0.78, 1.14),
      THREE.MathUtils.clamp(leafShade, 0.78, 1.14),
      THREE.MathUtils.clamp(leafShade - warmBias * 0.65, 0.78, 1.14)
    );
    foliageInst.setColorAt(i, instTint);
  }

  trunkInst.instanceMatrix.needsUpdate = true;
  if (trunkInst.instanceColor) trunkInst.instanceColor.needsUpdate = true;
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;

  const botwCache = new Map<THREE.Material, THREE.Material>();
  applyBotwStyleToObject(
    trunkInst,
    style,
    {
      isFoliage: false,
      rimStrengthScale: 0.72,
      shadowLiftScale: 0.85,
    },
    botwCache
  );
  applyBotwStyleToObject(
    foliageInst,
    style,
    {
      isFoliage: true,
      isEvergreen: isPineLike,
      rimStrengthScale: 0.82,
      shadowLiftScale: 0.88,
    },
    botwCache
  );

  resultGroup.add(trunkInst, foliageInst);
  return resultGroup;
}
