import * as THREE from 'three';
import { addWallTorch } from './indoorScenes';
import type { IslandSceneHandles, TorchLightHandle } from './types';

function hash3(x: number, y: number, z: number, seed: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 53.17) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Breath of the Wild-inspired stylized chiseled planar boulder geometry.
 * Uses detail=3 subdivided sphere sculpted by deterministic cleavage half-space planes
 * with flatShading-ready planar faces, subtle beveled ridges, and baked crevice-to-crest AO vertex colors.
 */
export function createChiseledCavernRockGeometry(
  radius = 1.0,
  sx = 1.0,
  sy = 1.0,
  sz = 1.0,
  seed = 17,
  detail = 3
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  // Deterministic cleavage planes around rock to carve stylized flat chiseled stone faces
  const planeCount = 11;
  const planes: Array<{ nx: number; ny: number; nz: number; dist: number }> = [];
  for (let i = 0; i < planeCount; i++) {
    const u = hash3(i * 1.7, 0.3, 0.9, seed);
    const v = hash3(0.4, i * 2.3, 1.1, seed);
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const nx = Math.sin(phi) * Math.cos(theta);
    const ny = Math.cos(phi);
    const nz = Math.sin(phi) * Math.sin(theta);
    const dist = radius * (0.64 + hash3(i, seed, 3.7, seed) * 0.24);
    planes.push({ nx, ny, nz, dist });
  }

  const colors = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const dirLen = p.length() || 1;
    const dx = p.x / dirLen;
    const dy = p.y / dirLen;
    const dz = p.z / dirLen;

    // Gentle low-frequency geological warp before planar cleavage
    const macroWarp =
      1.0 +
      Math.sin(dx * 2.6 + seed * 0.7) * 0.09 +
      Math.cos(dz * 2.4 - seed * 0.5) * 0.08 +
      Math.sin(dy * 2.2 + dx * 1.5) * 0.06;
    p.multiplyScalar(macroWarp);

    // Push vertices protruding past cleavage planes gently onto flat chiseled facets
    let creaseSum = 0;
    for (let k = 0; k < planeCount; k++) {
      const pl = planes[k];
      const dot = p.x * pl.nx + p.y * pl.ny + p.z * pl.nz;
      if (dot > pl.dist) {
        const excess = dot - pl.dist;
        // Soft-bevel cleavage flattening (0.76 flattens strongly while retaining crisp ridge edges)
        const pull = excess * 0.78;
        p.x -= pl.nx * pull;
        p.y -= pl.ny * pull;
        p.z -= pl.nz * pull;
        creaseSum += excess;
      }
    }

    // Apply requested non-uniform rock proportions & ground bottom slightly
    p.x *= sx;
    p.y *= sy;
    p.z *= sz;
    if (p.y < -radius * sy * 0.68) {
      p.y = -radius * sy * 0.68 + (p.y + radius * sy * 0.68) * 0.22;
    }

    pos.setXYZ(i, p.x, p.y, p.z);

    // Stylized slate-lavender BotW stone shading: sun-bleached ridge crests -> mid slate -> deep crevices
    const heightT = THREE.MathUtils.clamp(dy * 0.5 + 0.5, 0, 1);
    const bevelHighlight = creaseSum > 0.02 && creaseSum < 0.14 ? 0.09 : 0;
    const ao = THREE.MathUtils.clamp(0.46 + heightT * 0.44 + bevelHighlight, 0.34, 1.04);
    colors[i * 3 + 0] = THREE.MathUtils.clamp(ao * 0.94, 0, 1);
    colors[i * 3 + 1] = THREE.MathUtils.clamp(ao * 0.92, 0, 1);
    colors[i * 3 + 2] = THREE.MathUtils.clamp(ao * 1.03, 0, 1);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export interface CavernRoomBounds {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
  floorStartY: number;
  floorEndY: number;
  ceilingStartY: number;
  ceilingEndY: number;
  rampAxis?: 'x' | 'z';
  openNorth?: boolean;
  openSouth?: boolean;
  openWest?: boolean;
  openEast?: boolean;
  sideOpenZMin?: number;
  sideOpenZMax?: number;
  sampleElev?: (lx: number, lz: number) => { floorY: number; ceilingY: number };
}

/**
 * Generates a continuous, high-detail sculpted rock vault + floor ribbon for an underground
 * cavern zone, leaving doorway arches cleanly open where adjacent chambers connect.
 */
export function buildSculptedCavernChamberGeometry(
  spec: CavernRoomBounds,
  options?: {
    zSteps?: number;
    archSegs?: number;
    seed?: number;
    archOverhang?: number;
    sculptAmp?: number;
    floorYOffset?: number;
  }
): { shellGeo: THREE.BufferGeometry; floorGeo: THREE.BufferGeometry } {
  const zSteps = options?.zSteps ?? Math.max(8, Math.round((spec.zMax - spec.zMin) / 2.2));
  const archSegs = options?.archSegs ?? 14;
  const seed = options?.seed ?? 19;
  const sculptAmp = options?.sculptAmp ?? 0.42;
  const floorYOffset = options?.floorYOffset ?? -0.02;

  const spanX = spec.xMax - spec.xMin;
  const spanZ = spec.zMax - spec.zMin;
  const halfW = spanX * 0.5;
  const cx = (spec.xMin + spec.xMax) * 0.5;
  const openZMin = spec.sideOpenZMin ?? spec.zMin + 1.8;
  const openZMax = spec.sideOpenZMax ?? spec.zMax - 1.8;

  const evalElev = (lx: number, lz: number) => {
    if (spec.sampleElev) {
      return spec.sampleElev(lx, lz);
    }
    let t = 0;
    if (spec.rampAxis === 'x') {
      t = THREE.MathUtils.clamp((lx - spec.xMin) / Math.max(0.01, spanX), 0, 1);
    } else if (spec.rampAxis === 'z') {
      // ramp goes from zMax (t=0, closer to entrance) toward zMin (t=1, deeper inside)
      t = THREE.MathUtils.clamp((spec.zMax - lz) / Math.max(0.01, spanZ), 0, 1);
    }
    return {
      floorY: THREE.MathUtils.lerp(spec.floorStartY, spec.floorEndY, t),
      ceilingY: THREE.MathUtils.lerp(spec.ceilingStartY, spec.ceilingEndY, t),
    };
  };

  const wPos: number[] = [];
  const wUv: number[] = [];
  const wCol: number[] = [];
  const wIdx: number[] = [];

  // Two extra skirt verts per ring anchor the wall deep below floor so floor-wall joints never gap
  const stride = archSegs + 3;
  for (let zi = 0; zi <= zSteps; zi++) {
    const vz = zi / zSteps;
    const lz = THREE.MathUtils.lerp(spec.zMax, spec.zMin, vz);
    const { floorY: rowFloor } = evalElev(cx, lz);

    // Skirt right (+halfW)
    wPos.push(cx + halfW + 1.2, rowFloor - 2.6, lz);
    wUv.push(vz * spanZ * 0.14, -0.2);
    wCol.push(0.32, 0.31, 0.37);

    for (let ai = 0; ai <= archSegs; ai++) {
      const u = ai / archSegs;
      const theta = u * Math.PI;
      const lat = Math.cos(theta); // +1 right -> 0 crown -> -1 left
      const vert = Math.sin(theta);

      // Slightly wide cavern shoulders curving smoothly to an organic vaulted dome
      const latShape = Math.sign(lat) * Math.pow(Math.abs(lat), 0.78);
      const vxBase = cx + latShape * (halfW + 0.55);
      const { floorY: edgeFloor, ceilingY: edgeCeil } = evalElev(vxBase, lz);
      const localH = Math.max(3.6, edgeCeil - edgeFloor);
      const vyBase = edgeFloor - 0.35 + Math.pow(vert, 0.78) * (localH + 0.45);

      // Chiseled cavern wall striations + planar crag relief (kept outside doorway clearances)
      const inSidePortal =
        (lat > 0.45 && spec.openEast && lz > openZMin && lz < openZMax) ||
        (lat < -0.45 && spec.openWest && lz > openZMin && lz < openZMax);
      const dispScale = inSidePortal ? 0.25 : 1.0;

      const strata =
        Math.sin(vxBase * 0.44 + lz * 0.31 + seed) * 0.48 +
        Math.cos(vyBase * 0.62 - lz * 0.38) * 0.36 +
        Math.sin((vxBase + lz) * 1.12 + vyBase * 0.85) * 0.22;
      // Only push outward or minimally inward so collision interior remains generous
      const relief = (strata * 0.5 + 0.35) * sculptAmp * dispScale;

      const vx = vxBase + lat * relief * 0.85;
      const vy = vyBase + vert * Math.sin(vxBase * 0.55 + lz * 0.42) * sculptAmp * 0.65;
      const vz = lz;

      wPos.push(vx, vy, vz);
      wUv.push(vz * 0.16, u * 3.0);

      // Rich cavern vertex shading: deeper walls darker slate-violet, upper vault slightly lighter mineral stone
      const ao = THREE.MathUtils.clamp(0.42 + 0.44 * Math.pow(vert, 0.55) + strata * 0.07, 0.28, 0.92);
      wCol.push(ao * 0.88, ao * 0.9, ao * 1.02);
    }

    // Skirt left (-halfW)
    wPos.push(cx - halfW - 1.2, rowFloor - 2.6, lz);
    wUv.push(vz * spanZ * 0.14, 3.2);
    wCol.push(0.32, 0.31, 0.37);
  }

  for (let zi = 0; zi < zSteps; zi++) {
    for (let ai = 0; ai < stride - 1; ai++) {
      const p00 = zi * stride + ai;
      const p01 = p00 + 1;
      const p10 = (zi + 1) * stride + ai;
      const p11 = p10 + 1;
      // Notice: if wall sits on an open side portal, we drop ONLY the lower wall quads (vert < ~0.68)
      // while leaving the vaulted ceiling intact!
      const isRightSideQuad = ai <= 3;
      const isLeftSideQuad = ai >= stride - 5;
      const lzMid = THREE.MathUtils.lerp(spec.zMax, spec.zMin, (zi + 0.5) / zSteps);
      const insideOpenSpanZ = lzMid <= openZMax && lzMid >= openZMin;
      if (insideOpenSpanZ && ((isRightSideQuad && spec.openEast) || (isLeftSideQuad && spec.openWest))) {
        continue;
      }
      wIdx.push(p00, p10, p01, p01, p10, p11);
    }
  }

  // Sculpted rock end walls (closed ends only; open ends stay wide open into next chamber!)
  const appendEndWall = (isNorthEnd: boolean) => {
    const lzEnd = isNorthEnd ? spec.zMin : spec.zMax;
    const dirSign = isNorthEnd ? -1 : 1;
    const ringCount = 5;
    const baseV = wPos.length / 3;
    const segs = archSegs;
    for (let ri = 0; ri <= ringCount; ri++) {
      const rt = ri / ringCount;
      const shrink = 1 - rt * 0.92;
      const pushOut = Math.sin(rt * Math.PI * 0.5) * 1.65 * dirSign;
      for (let ai = 0; ai <= segs; ai++) {
        const theta = (ai / segs) * Math.PI;
        const lat = Math.cos(theta) * shrink;
        const vert = Math.sin(theta) * shrink;
        const vx = cx + Math.sign(lat) * Math.pow(Math.abs(lat), 0.78) * (halfW + 0.55);
        const { floorY, ceilingY } = evalElev(vx, lzEnd);
        const localH = Math.max(3.6, ceilingY - floorY);
        const vy = floorY - 0.55 + Math.pow(Math.max(0, vert), 0.78) * (localH + 0.65);
        const strata = Math.sin(vx * 0.55 + vy * 0.7 + seed) * 0.34;
        wPos.push(vx, vy, lzEnd + pushOut + dirSign * Math.max(0, strata) * 0.45);
        wUv.push(rt * 1.4, (ai / segs) * 2.8);
        const ao = 0.4 + 0.4 * Math.max(0, vert);
        wCol.push(ao * 0.86, ao * 0.88, ao * 1.0);
      }
    }
    const endStride = segs + 1;
    for (let ri = 0; ri < ringCount; ri++) {
      for (let ai = 0; ai < segs; ai++) {
        const p00 = baseV + ri * endStride + ai;
        const p01 = p00 + 1;
        const p10 = baseV + (ri + 1) * endStride + ai;
        const p11 = p10 + 1;
        if (isNorthEnd) {
          wIdx.push(p00, p01, p10, p01, p11, p10);
        } else {
          wIdx.push(p00, p10, p01, p01, p10, p11);
        }
      }
    }
  };
  if (!spec.openNorth) appendEndWall(true);
  if (!spec.openSouth) appendEndWall(false);

  const shellGeo = new THREE.BufferGeometry();
  shellGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
  shellGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUv, 2));
  shellGeo.setAttribute('color', new THREE.Float32BufferAttribute(wCol, 3));
  shellGeo.setIndex(wIdx);
  shellGeo.computeVertexNormals();

  // Floor Grid (contoured rockbed floor, higher center smoothness & subtle edge rise)
  const xSteps = Math.max(4, Math.round(spanX / 2.2));
  const fPos: number[] = [];
  const fUv: number[] = [];
  const fCol: number[] = [];
  const fIdx: number[] = [];
  for (let zi = 0; zi <= zSteps; zi++) {
    const vz = zi / zSteps;
    const lz = THREE.MathUtils.lerp(spec.zMax + 0.6, spec.zMin - 0.6, vz);
    for (let xi = 0; xi <= xSteps; xi++) {
      const vxNorm = xi / xSteps;
      const lx = THREE.MathUtils.lerp(spec.xMin - 0.7, spec.xMax + 0.7, vxNorm);
      const { floorY } = evalElev(lx, lz);
      const edgeProx = Math.max(Math.abs(vxNorm * 2 - 1), 0);
      const micro =
        (Math.sin(lx * 0.9 + lz * 0.7) * 0.03 + Math.cos(lx * 0.45 - lz * 0.55) * 0.03) *
        (0.35 + edgeProx * 0.65);
      fPos.push(lx, floorY + floorYOffset + micro + Math.max(0, edgeProx - 0.78) * 0.32, lz);
      fUv.push(lx * 0.2, lz * 0.2);
      const floorAo = THREE.MathUtils.clamp(0.74 - edgeProx * 0.24 + micro * 1.4, 0.38, 0.86);
      fCol.push(floorAo * 0.9, floorAo * 0.92, floorAo * 1.0);
    }
  }
  const fStride = xSteps + 1;
  for (let zi = 0; zi < zSteps; zi++) {
    for (let xi = 0; xi < xSteps; xi++) {
      const a = zi * fStride + xi;
      const b = a + 1;
      const c = (zi + 1) * fStride + xi;
      const d = c + 1;
      fIdx.push(a, c, b, b, c, d);
    }
  }

  const floorGeo = new THREE.BufferGeometry();
  floorGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
  floorGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
  floorGeo.setAttribute('color', new THREE.Float32BufferAttribute(fCol, 3));
  floorGeo.setIndex(fIdx);
  floorGeo.computeVertexNormals();

  return { shellGeo, floorGeo };
}

/**
 * Helper to create a tapered twisted bark root / vine stem tube using CatmullRomCurve3.
 */
function createTaperedCurveMesh(
  points: THREE.Vector3[],
  radiusStart: number,
  radiusEnd: number,
  tubularSegments: number,
  radialSegments: number,
  mat: THREE.Material
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1.0, radialSegments, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const ringVerts = radialSegments + 1;
  for (let tIdx = 0; tIdx <= tubularSegments; tIdx++) {
    const u = tIdx / tubularSegments;
    const center = curve.getPointAt(u);
    const rad = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(u, 0.72));
    for (let rIdx = 0; rIdx < ringVerts; rIdx++) {
      const vIdx = tIdx * ringVerts + rIdx;
      if (vIdx >= pos.count) continue;
      const vx = pos.getX(vIdx) - center.x;
      const vy = pos.getY(vIdx) - center.y;
      const vz = pos.getZ(vIdx) - center.z;
      pos.setXYZ(vIdx, center.x + vx * rad, center.y + vy * rad, center.z + vz * rad);
    }
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Breath of the Wild Cave Mouth matching the visual language of stacked chiseled slate boulders,
 * cantilevered brow, upper-left windswept tree, snaking bark roots, hanging vine curtains, moss blankets,
 * base ferns, and a winding stepping-stone trail.
 */
export function buildBotwCaveMouth(
  g: THREE.Group,
  stoneMat: THREE.Material,
  mossMat: THREE.Material,
  mossBrightMat: THREE.Material,
  flameMeshes: IslandSceneHandles['flameMeshes'],
  torchLights: TorchLightHandle[]
): void {
  const boulderA = createChiseledCavernRockGeometry(1.0, 1.0, 1.0, 1.0, 101, 3);
  const boulderB = createChiseledCavernRockGeometry(1.0, 1.08, 0.92, 0.96, 211, 3);
  const boulderC = createChiseledCavernRockGeometry(1.0, 0.95, 1.12, 0.92, 307, 3);

  const botwStoneMat = (stoneMat as THREE.MeshStandardMaterial).clone();
  botwStoneMat.color = new THREE.Color('#8E8B9E');
  botwStoneMat.roughness = 0.86;
  botwStoneMat.flatShading = true;
  botwStoneMat.vertexColors = true;

  const browMossMat = (mossBrightMat as THREE.MeshStandardMaterial).clone();
  browMossMat.color = new THREE.Color('#8AB740');
  browMossMat.roughness = 0.9;

  const barkMat = new THREE.MeshStandardMaterial({
    color: '#73533C',
    roughness: 0.92,
  });
  const vineLeafSunMat = new THREE.MeshStandardMaterial({
    color: '#A5CE4F',
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const vineLeafMidMat = new THREE.MeshStandardMaterial({
    color: '#7BA936',
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const trailDirtMat = new THREE.MeshStandardMaterial({
    color: '#A8845E',
    roughness: 0.94,
  });

  // 1. Stacked Chiseled Planar Boulders forming the asymmetrical BotW stone archway & mountain collar
  const archBoulders: Array<[number, number, number, number, number, number, number, number, number, number]> = [
    // [x, y, z, sx, sy, sz, rx, ry, rz, geoIdx]
    // Left tiered cheek & colossal foundation rocks
    [-4.35, 1.35, 0.75, 2.35, 2.25, 2.45, 0.12, 0.34, -0.1, 0],
    [-3.75, 3.35, 0.15, 2.15, 2.35, 2.55, 0.08, 0.28, -0.24, 1],
    [-5.95, 2.35, -0.85, 3.15, 3.65, 3.3, 0.14, 0.55, -0.08, 2],
    [-6.65, 1.45, 2.15, 2.1, 1.65, 2.15, -0.05, 0.82, 0.05, 0],
    [-3.25, 0.35, 2.75, 1.35, 0.82, 1.25, 0.06, -0.4, 0.08, 1],
    // Right tiered cheek & jutting upper-right mass
    [4.25, 1.25, 0.95, 2.25, 2.1, 2.35, -0.1, -0.38, 0.12, 1],
    [3.85, 3.15, 0.25, 2.05, 2.45, 2.45, 0.12, -0.32, 0.26, 2],
    [6.15, 2.45, -0.75, 3.25, 3.75, 3.35, -0.08, -0.52, 0.1, 0],
    [6.35, 1.25, 2.25, 1.95, 1.45, 2.05, 0.04, -0.75, -0.06, 1],
    [3.45, 0.28, 2.95, 1.28, 0.76, 1.2, -0.08, 0.45, -0.05, 0],
    // Asymmetrical cantilevered keystone brow slab leaning right-upward + left crown ledge
    [1.45, 5.55, 0.25, 4.45, 1.68, 3.15, 0.18, -0.22, 0.24, 0],
    [-2.45, 4.95, 0.05, 3.35, 1.62, 2.95, 0.14, 0.26, -0.22, 1],
    [0.05, 6.25, -1.65, 5.4, 2.15, 3.4, 0.08, 0.12, 0.06, 2],
    // Deep recessed portal throat ribs sealing cleanly into Mount Shadowrock terrain aperture
    [-4.85, 1.65, -2.95, 2.45, 4.2, 3.15, 0.1, 0.22, -0.15, 2],
    [4.85, 1.65, -2.95, 2.45, 4.2, 3.15, -0.08, -0.22, 0.15, 0],
    [0.0, 6.35, -4.45, 5.8, 2.35, 3.3, 0.06, -0.1, 0.02, 1],
    [0.0, 6.75, -6.2, 6.2, 2.5, 3.2, 0.05, 0.08, -0.02, 2],
    [-5.85, 2.45, -5.85, 3.2, 4.6, 3.6, 0.12, 0.35, 0.05, 0],
    [5.85, 2.45, -5.85, 3.2, 4.6, 3.6, -0.1, -0.35, -0.05, 1],
    // Lower hillside anchor skirts burying bottom edges deeply below terrain surface
    [-8.6, 0.85, -2.4, 3.6, 3.4, 3.8, 0.1, 0.7, 0.08, 1],
    [8.6, 0.85, -2.4, 3.6, 3.4, 3.8, -0.1, -0.7, -0.08, 2],
  ];

  const rockGeos = [boulderA, boulderB, boulderC];
  for (const [x, y, z, sx, sy, sz, rx, ry, rz, gi] of archBoulders) {
    const m = new THREE.Mesh(rockGeos[gi % 3], botwStoneMat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }

  // 2. Sculpted Lush Moss Blankets hugging rock shelves & brow crest
  const mossCushions: Array<[number, number, number, number, number, number, number, boolean]> = [
    [1.8, 6.62, 0.35, 2.85, 0.42, 1.55, 0.22, true],
    [-1.4, 5.65, 0.65, 2.15, 0.38, 1.35, -0.18, true],
    [4.05, 4.35, 0.55, 1.55, 0.36, 1.25, 0.24, false],
    [-4.1, 4.45, 0.45, 1.65, 0.36, 1.3, -0.2, false],
    [4.45, 2.25, 1.45, 1.45, 0.28, 1.15, 0.14, true],
    [-4.55, 2.3, 1.35, 1.5, 0.28, 1.2, -0.15, true],
    [-2.55, 0.05, 1.4, 1.15, 0.14, 1.15, 0.3, false],
    [2.55, 0.05, 1.5, 1.1, 0.14, 1.1, -0.3, true],
  ];
  for (let i = 0; i < mossCushions.length; i++) {
    const [x, y, z, sx, sy, sz, rz, bright] = mossCushions[i];
    const pad = new THREE.Mesh(boulderB, bright ? browMossMat : mossMat);
    pad.position.set(x, y, z);
    pad.scale.set(sx, sy, sz);
    pad.rotation.set(0.06, i * 0.7, rz);
    pad.receiveShadow = true;
    g.add(pad);
  }

  // 3. Upper-Left Windswept Tree perched atop the cliff brow & Gnarled Roots snaking down the arch
  const treeOrigin = new THREE.Vector3(-4.2, 4.85, 0.45);
  const trunkCurve = [
    treeOrigin.clone(),
    new THREE.Vector3(-4.55, 6.05, 0.55),
    new THREE.Vector3(-4.3, 7.25, 0.65),
    new THREE.Vector3(-3.65, 8.2, 0.75),
  ];
  g.add(createTaperedCurveMesh(trunkCurve, 0.48, 0.18, 14, 8, barkMat));

  const limbPaths: Array<[THREE.Vector3[], number, number]> = [
    [
      [
        new THREE.Vector3(-4.35, 6.75, 0.6),
        new THREE.Vector3(-5.35, 7.55, 0.8),
        new THREE.Vector3(-6.2, 8.05, 0.75),
      ],
      0.22,
      0.06,
    ],
    [
      [
        new THREE.Vector3(-4.1, 7.45, 0.65),
        new THREE.Vector3(-3.1, 8.15, 0.9),
        new THREE.Vector3(-2.15, 8.4, 0.85),
      ],
      0.2,
      0.05,
    ],
    [
      [
        new THREE.Vector3(-4.45, 7.1, 0.55),
        new THREE.Vector3(-4.85, 8.35, 0.25),
        new THREE.Vector3(-4.4, 9.0, 0.15),
      ],
      0.18,
      0.05,
    ],
  ];
  for (const [pts, r0, r1] of limbPaths) {
    g.add(createTaperedCurveMesh(pts, r0, r1, 10, 6, barkMat));
  }

  // Layered windswept leaf canopy clusters (matching BotW crisp sunlit/shaded foliage tiers)
  const leafGeo = createChiseledCavernRockGeometry(1.0, 1.35, 0.58, 1.25, 409, 2);
  const canopyBlobs: Array<[number, number, number, number, boolean]> = [
    [-6.1, 8.2, 0.8, 1.25, true],
    [-5.0, 8.75, 0.5, 1.38, true],
    [-3.7, 8.95, 0.6, 1.45, true],
    [-2.4, 8.5, 0.9, 1.22, true],
    [-4.35, 9.45, 0.45, 1.15, true],
    [-5.35, 7.75, 1.1, 1.05, false],
    [-3.15, 7.95, 1.05, 1.1, false],
  ];
  for (let i = 0; i < canopyBlobs.length; i++) {
    const [lx, ly, lz, sc, isSun] = canopyBlobs[i];
    const puff = new THREE.Mesh(leafGeo, isSun ? vineLeafSunMat : vineLeafMidMat);
    puff.position.set(lx, ly, lz);
    puff.scale.setScalar(sc);
    puff.rotation.set(0.1, i * 0.95, -0.08);
    puff.castShadow = true;
    puff.receiveShadow = true;
    g.add(puff);
  }

  // Gnarled Twisted Tree Roots wrapping across the brow keystone and down both rocky shoulders
  const gnarledRoots: Array<[THREE.Vector3[], number, number]> = [
    // Hero sweeping root draping right across the overhanging arch brow!
    [
      [
        new THREE.Vector3(-4.1, 5.1, 0.65),
        new THREE.Vector3(-2.6, 5.55, 1.28),
        new THREE.Vector3(-0.9, 5.85, 1.42),
        new THREE.Vector3(0.95, 6.25, 1.32),
        new THREE.Vector3(2.45, 6.65, 0.85),
      ],
      0.34,
      0.06,
    ],
    // Arch-lip curling offshoot hanging just above cave threshold
    [
      [
        new THREE.Vector3(-1.3, 5.6, 1.36),
        new THREE.Vector3(-0.35, 5.05, 1.56),
        new THREE.Vector3(0.45, 4.35, 1.48),
      ],
      0.16,
      0.035,
    ],
    // Thick left-shoulder grasping root descending toward base boulder
    [
      [
        new THREE.Vector3(-4.3, 4.95, 0.72),
        new THREE.Vector3(-4.85, 3.85, 1.52),
        new THREE.Vector3(-5.05, 2.65, 1.85),
        new THREE.Vector3(-4.55, 1.35, 2.05),
        new THREE.Vector3(-3.85, 0.35, 2.25),
      ],
      0.32,
      0.055,
    ],
    // Forking mid-left crevice root
    [
      [
        new THREE.Vector3(-4.75, 3.9, 1.45),
        new THREE.Vector3(-3.7, 3.35, 1.72),
        new THREE.Vector3(-3.35, 2.35, 1.65),
        new THREE.Vector3(-3.15, 1.35, 1.52),
      ],
      0.19,
      0.04,
    ],
    // Outer-left cascading cliff root
    [
      [
        new THREE.Vector3(-4.55, 4.9, 0.55),
        new THREE.Vector3(-5.75, 4.05, 1.15),
        new THREE.Vector3(-6.35, 2.85, 1.55),
        new THREE.Vector3(-6.45, 1.45, 1.85),
      ],
      0.26,
      0.05,
    ],
    // Right-brow root tendril descending down the right stone shoulder
    [
      [
        new THREE.Vector3(4.15, 4.65, 0.95),
        new THREE.Vector3(4.75, 3.55, 1.52),
        new THREE.Vector3(5.05, 2.25, 1.75),
        new THREE.Vector3(4.75, 0.95, 1.95),
      ],
      0.17,
      0.04,
    ],
  ];
  for (const [pts, r0, r1] of gnarledRoots) {
    g.add(createTaperedCurveMesh(pts, r0, r1, 16, 7, barkMat));
  }

  // 4. Cascading Hanging Leafy Vines draping from upper-right & upper-left arch overhangs
  const leafDiamondGeo = new THREE.ConeGeometry(0.16, 0.36, 4);
  leafDiamondGeo.scale(1.15, 1.0, 0.32);

  const addHangingVine = (anchorX: number, anchorY: number, anchorZ: number, dropLen: number, swayX: number, seedVal: number) => {
    const pts = [
      new THREE.Vector3(anchorX, anchorY, anchorZ),
      new THREE.Vector3(anchorX + swayX * 0.4, anchorY - dropLen * 0.35, anchorZ + 0.14),
      new THREE.Vector3(anchorX + swayX * 0.85, anchorY - dropLen * 0.7, anchorZ + 0.1),
      new THREE.Vector3(anchorX + swayX, anchorY - dropLen, anchorZ + 0.04),
    ];
    g.add(createTaperedCurveMesh(pts, 0.045, 0.018, 8, 5, vineLeafMidMat));
    const leafPairs = Math.max(4, Math.round(dropLen * 3.5));
    const curve = new THREE.CatmullRomCurve3(pts);
    for (let li = 1; li <= leafPairs; li++) {
      const u = li / (leafPairs + 0.5);
      const pt = curve.getPointAt(u);
      for (const side of [-1, 1]) {
        const lf = new THREE.Mesh(leafDiamondGeo, (li + seedVal) % 3 === 0 ? vineLeafSunMat : vineLeafMidMat);
        lf.position.set(pt.x + side * 0.11, pt.y, pt.z + 0.04);
        lf.rotation.set(0.35, side * 0.55 + seedVal * 0.2, side * 0.78);
        const s = 0.72 + (1 - u) * 0.42;
        lf.scale.setScalar(s);
        g.add(lf);
      }
    }
  };

  addHangingVine(2.25, 5.25, 1.48, 2.35, -0.18, 1);
  addHangingVine(2.75, 5.15, 1.42, 2.85, 0.12, 2);
  addHangingVine(3.35, 4.45, 1.46, 1.95, 0.2, 3);
  addHangingVine(4.15, 3.65, 1.58, 1.75, 0.15, 4);
  addHangingVine(-2.15, 4.55, 1.44, 1.75, -0.14, 5);
  addHangingVine(-2.75, 4.35, 1.38, 1.45, -0.08, 6);

  // 5. Lush Base Shrubs, Ferns & Grass Clusters framing left & right entrance boulders
  const fernBladeGeo = new THREE.ConeGeometry(0.12, 0.58, 4);
  fernBladeGeo.scale(1.2, 1.0, 0.25);
  const shrubClusters: Array<[number, number, number, number]> = [
    [-4.1, 0.25, 2.65, 1.15],
    [-5.1, 0.55, 2.1, 1.0],
    [-3.15, 2.15, 1.72, 0.85],
    [3.85, 0.25, 2.75, 1.1],
    [5.05, 0.45, 2.25, 0.95],
    [-3.8, 5.15, 0.95, 0.92],
    [3.85, 4.45, 0.85, 0.88],
  ];
  for (let si = 0; si < shrubClusters.length; si++) {
    const [sx, sy, sz, sc] = shrubClusters[si];
    const grp = new THREE.Group();
    grp.position.set(sx, sy, sz);
    for (let bi = 0; bi < 7; bi++) {
      const ang = (bi / 7) * Math.PI * 2 + si * 0.6;
      const frond = new THREE.Mesh(fernBladeGeo, bi % 2 === 0 ? vineLeafSunMat : vineLeafMidMat);
      frond.position.set(Math.cos(ang) * 0.24 * sc, 0.24 * sc, Math.sin(ang) * 0.24 * sc);
      frond.rotation.set(Math.sin(ang) * 0.65, ang, -Math.cos(ang) * 0.65);
      frond.scale.setScalar(sc * (0.82 + (bi % 3) * 0.16));
      grp.add(frond);
    }
    g.add(grp);
  }

  // 6. Winding Earthy Entrance Trail & Mossy Stepping-Stones receding into the shadowed cavern arch
  const trailPts = [
    new THREE.Vector3(0.05, 0.02, 5.8),
    new THREE.Vector3(-0.22, 0.02, 3.6),
    new THREE.Vector3(0.08, 0.02, 1.5),
    new THREE.Vector3(-0.04, 0.02, -0.8),
  ];
  const trailRibbon = createTaperedCurveMesh(trailPts, 1.95, 2.25, 12, 8, trailDirtMat);
  trailRibbon.scale.y = 0.04;
  trailRibbon.position.y = -0.02;
  g.add(trailRibbon);

  const steppingStones: Array<[number, number, number, number, number, number]> = [
    [-0.45, 0.02, 5.1, 0.72, 0.14, 0.56],
    [0.52, 0.02, 4.35, 0.66, 0.13, 0.5],
    [-0.18, 0.01, 3.2, 0.74, 0.14, 0.58],
    [0.44, 0.01, 2.15, 0.62, 0.13, 0.48],
    [-0.55, 0.0, 1.1, 0.68, 0.13, 0.52],
    [0.12, -0.01, 0.15, 0.7, 0.12, 0.54],
  ];
  for (let i = 0; i < steppingStones.length; i++) {
    const [sx, sy, sz, rx, ry, rz] = steppingStones[i];
    const st = new THREE.Mesh(boulderB, botwStoneMat);
    st.position.set(sx, sy, sz);
    st.scale.set(rx, ry, rz);
    st.rotation.y = i * 1.1;
    st.receiveShadow = true;
    g.add(st);
  }

  // 7. Inviting Exterior Entrance Torches flanking the shadowed stone archway
  addWallTorch(g, -2.95, 2.25, 1.15, 0.75, 0.65, flameMeshes, torchLights, true, 0.2);
  addWallTorch(g, 2.95, 2.25, 1.15, -0.75, 0.65, flameMeshes, torchLights, true, 1.4);
}
