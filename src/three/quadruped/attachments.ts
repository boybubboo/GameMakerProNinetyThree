import * as THREE from 'three';
import type {
  MonsterEarsConfig,
  MonsterWingStyle,
} from '../../types/maker';
import {
  SdfFieldEvaluator,
} from '../sdfMarchingCubes';
import type { MonsterEarRig, QuadrupedWingRig, ResolvedMonsterBlueprint } from './types';
import { createMonsterClayMaterial, hashInt01 } from './surfaceCoat';

export function createConformingDiscGeo(
  rx: number,
  ry: number,
  shellRadius: number,
  segTheta = 24,
  segRings = 8,
  offX = 0,
  offY = 0
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const verts: number[] = [];
  const norms: number[] = [];
  const indices: number[] = [];

  const cSq = offX * offX + offY * offY;
  const cz = Math.sqrt(Math.max(0.01, shellRadius * shellRadius - cSq));
  const cLen = Math.sqrt(cSq + cz * cz) || 1;
  verts.push(offX, offY, cz);
  norms.push(offX / cLen, offY / cLen, cz / cLen);

  for (let r = 1; r <= segRings; r++) {
    const f = r / segRings;
    for (let s = 0; s < segTheta; s++) {
      const a = (s / segTheta) * Math.PI * 2;
      const x = offX + Math.cos(a) * rx * f;
      const y = offY + Math.sin(a) * ry * f;
      const rSq = x * x + y * y;
      const z = Math.sqrt(Math.max(0.01, shellRadius * shellRadius - rSq));
      verts.push(x, y, z);
      const len = Math.sqrt(x * x + y * y + z * z) || 1;
      norms.push(x / len, y / len, z / len);
    }
  }

  for (let s = 0; s < segTheta; s++) {
    const next = (s + 1) % segTheta;
    indices.push(0, 1 + s, 1 + next);
  }
  for (let r = 1; r < segRings; r++) {
    const prevRing = 1 + (r - 1) * segTheta;
    const curRing = 1 + r * segTheta;
    for (let s = 0; s < segTheta; s++) {
      const next = (s + 1) % segTheta;
      indices.push(prevRing + s, curRing + s, curRing + next);
      indices.push(prevRing + s, curRing + next, prevRing + next);
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
  geo.setIndex(indices);
  return geo;
}

export function createConformingStarGeo(
  outerRx: number,
  outerRy: number,
  points: number,
  innerRatio: number,
  shellRadius: number,
  offX = 0,
  offY = 0
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const verts: number[] = [];
  const norms: number[] = [];
  const indices: number[] = [];

  const cSq = offX * offX + offY * offY;
  const cz = Math.sqrt(Math.max(0.01, shellRadius * shellRadius - cSq));
  const cLen = Math.sqrt(cSq + cz * cz) || 1;
  verts.push(offX, offY, cz);
  norms.push(offX / cLen, offY / cLen, cz / cLen);

  const totalSeg = points * 2;
  for (let i = 0; i < totalSeg; i++) {
    const a = (i / totalSeg) * Math.PI * 2 + Math.PI * 0.25;
    const mult = i % 2 === 0 ? 1.0 : innerRatio;
    const x = offX + Math.cos(a) * outerRx * mult;
    const y = offY + Math.sin(a) * outerRy * mult;
    const rSq = x * x + y * y;
    const z = Math.sqrt(Math.max(0.01, shellRadius * shellRadius - rSq));
    verts.push(x, y, z);
    const len = Math.sqrt(x * x + y * y + z * z) || 1;
    norms.push(x / len, y / len, z / len);
  }

  for (let i = 0; i < totalSeg; i++) {
    const next = (i + 1) % totalSeg;
    indices.push(0, 1 + i, 1 + next);
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
  geo.setIndex(indices);
  return geo;
}

/** Smoothly curved sculpted pin/fin geometry with continuous C1 rounded tip cap (no sharp apex rim) */
export function createSculptedPinGeometry(
  baseRx: number,
  baseRz: number,
  height: number,
  softness: number,
  curveBack = 0,
  radialSegs = 14,
  heightSegs = 12
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const s = THREE.MathUtils.clamp(softness, 0, 1);
  const verts: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs;
    // Continuous rounded dome curve near top so tip softens smoothly without faceted corners
    const tipSmooth = Math.sin(Math.min(1, t) * Math.PI * 0.5);
    const sharpProfile = Math.pow(Math.max(0, 1 - t), 0.92);
    const softProfile = Math.sqrt(Math.max(0, 1 - Math.pow(t, 1.85)));
    const tipRoundCap = t > 0.82 ? Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.82) / 0.18, 2))) : 1;
    const baseBlend = THREE.MathUtils.lerp(sharpProfile, softProfile, s);
    const rProfile = iy === heightSegs ? 0 : baseBlend * (s > 0.05 ? THREE.MathUtils.lerp(1, tipRoundCap, Math.min(1, s * 1.4)) : 1);
    const yPos = THREE.MathUtils.lerp(t, tipSmooth, s * 0.22) * height;
    const zCurve = -curveBack * Math.pow(t, 1.55) * height;

    for (let ix = 0; ix < radialSegs; ix++) {
      const a = (ix / radialSegs) * Math.PI * 2;
      verts.push(
        Math.cos(a) * baseRx * rProfile,
        yPos,
        Math.sin(a) * baseRz * rProfile + zCurve
      );
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    const r0 = iy * radialSegs;
    const r1 = (iy + 1) * radialSegs;
    for (let ix = 0; ix < radialSegs; ix++) {
      const next = (ix + 1) % radialSegs;
      indices.push(r0 + ix, r0 + next, r1 + next);
      indices.push(r0 + ix, r1 + next, r1 + ix);
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth organic ear geometry that puffs from thin leaf/pinna to thick, plush, pillowed lobe
 * with zero harsh angled edges or flat corners at any thickness or softness setting.
 */
export function createOrganicEarGeometry(
  baseWidth: number,
  baseThick: number,
  height: number,
  softness: number,
  thicknessFactor: number,
  curveBack = 0.12,
  hollowFront = 0.25,
  radialSegs = 22,
  heightSegs = 14
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const s = THREE.MathUtils.clamp(softness, 0, 1);
  const thick = THREE.MathUtils.clamp(thicknessFactor, 0.35, 2.5);
  // Fattening gently puffs width & rounds edges so thickened ears feel plump and soft, never boxy
  const plumpGain = Math.max(0, thick - 1.0);
  const effSoft = THREE.MathUtils.clamp(Math.max(0.22, s) + plumpGain * 0.26, 0.22, 1.0);
  const effWidth = baseWidth * (1 + plumpGain * 0.22);
  const effThick = baseThick * thick;
  const effHollow = hollowFront * THREE.MathUtils.clamp(1.25 - thick * 0.62, 0, 1);

  const verts: number[] = [];
  const indices: number[] = [];

  // Bottom rounded pole so underside never shows a sharp cut edge
  const bottomDepth = Math.min(effThick * 0.65, height * 0.14);
  verts.push(0, -bottomDepth, 0);

  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs;
    // Organic pinna longitudinal silhouette: slight belly swell near lower-mid, then C1 rounded crown dome
    const swell = Math.sin(t * Math.PI) * (0.14 + plumpGain * 0.12);
    const sharpPinna = Math.pow(Math.max(0, 1 - t), 0.78) * (1 + swell);
    const pillowLobe = Math.pow(Math.max(0, 1 - Math.pow(t, 1.85)), 0.54) * (1 + swell * 1.15);
    let rHoriz = THREE.MathUtils.lerp(sharpPinna, pillowLobe, effSoft);
    let rDepth = THREE.MathUtils.lerp(
      Math.pow(Math.max(0, 1 - t), 0.7) * (1 + swell * 0.9),
      pillowLobe,
      Math.max(effSoft, 0.45)
    );
    // Smooth dome crown cap over top 22% so tip has continuous C1 surface normals
    if (t > 0.78) {
      const u = (t - 0.78) / 0.22;
      const dome = Math.sqrt(Math.max(0, 1 - u * u));
      rHoriz *= dome;
      rDepth *= dome;
    }
    if (iy === heightSegs) {
      rHoriz = 0;
      rDepth = 0;
    }
    const yPos = t * height;
    const zCurve = -curveBack * Math.pow(t, 1.45) * height;

    for (let ix = 0; ix < radialSegs; ix++) {
      const a = (ix / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Smooth super-ellipse / organic pinna cross-section: gentle anterior bowl when thin, convex pillow when thick
      const frontPinch = sa > 0 ? -effHollow * Math.pow(ca * ca < 0.75 ? 1 - ca * ca : 0, 1.2) * (1 - t * 0.5) : 0;
      const backPillow = sa < 0 ? 0.16 * (1 + plumpGain * 0.4) * Math.sin(t * Math.PI) : 0;
      const x = ca * effWidth * rHoriz;
      const z = (sa + frontPinch - backPillow) * effThick * rDepth + zCurve;
      verts.push(x, yPos, z);
    }
  }

  // Cap bottom pole smoothly to ring 0
  const ring0Start = 1;
  for (let ix = 0; ix < radialSegs; ix++) {
    const next = (ix + 1) % radialSegs;
    indices.push(0, ring0Start + next, ring0Start + ix);
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    const r0 = ring0Start + iy * radialSegs;
    const r1 = ring0Start + (iy + 1) * radialSegs;
    for (let ix = 0; ix < radialSegs; ix++) {
      const next = (ix + 1) % radialSegs;
      indices.push(r0 + ix, r0 + next, r1 + next);
      indices.push(r0 + ix, r1 + next, r1 + ix);
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface SdfSnapResult {
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

export function snapToSdfSurface(
  evaluator: SdfFieldEvaluator,
  interiorOrigin: THREE.Vector3,
  rayDir: THREE.Vector3,
  fallbackWorldPt: THREE.Vector3,
  maxDist = 0.8
): SdfSnapResult {
  const dir = rayDir.clone();
  if (dir.lengthSq() < 1e-8) dir.set(0, 1, 0);
  else dir.normalize();
  const hit = evaluator.projectOutwardFromInterior(interiorOrigin, dir, maxDist);
  if (hit) return hit;
  return evaluator.projectPointToSurface(fallbackWorldPt, dir, 24);
}

export function buildHornAttachment(
  bp: ResolvedMonsterBlueprint,
  hornMat: THREE.MeshStandardMaterial,
  crystalMat: THREE.MeshStandardMaterial,
  evaluator: SdfFieldEvaluator,
  headBone: THREE.Bone,
  headCenter: THREE.Vector3,
  headFwd: THREE.Vector3,
  sideRight: THREE.Vector3,
  muzzleTopAnchor: THREE.Vector3,
  yawRad: number
): THREE.Group {
  const g = new THREE.Group();
  const style = bp.hornStyle;
  if (style === 'none') return g;
  const hc = bp.horns;
  const L = THREE.MathUtils.clamp(hc.length, 0.08, 0.9);
  const T = THREE.MathUtils.clamp(hc.thickness, 0.4, 2.2);
  const soft = THREE.MathUtils.clamp(hc.softness ?? 0.14, 0, 1);
  const sweepRad = THREE.MathUtils.degToRad(hc.sweepDeg);
  const spreadX = hc.spreadX;

  const placeHornOnSkull = (
    hornObj: THREE.Object3D,
    lateralOffset: number,
    upDirWeight: number,
    fwdDirWeight: number,
    originWorld: THREE.Vector3 = headCenter,
    embed = 0.014
  ) => {
    const upVec = new THREE.Vector3(0, 1, 0);
    const ray = upVec
      .clone()
      .multiplyScalar(upDirWeight)
      .addScaledVector(sideRight, lateralOffset)
      .addScaledVector(headFwd, fwdDirWeight)
      .add(new THREE.Vector3(0, hc.offsetY * 0.45, hc.offsetZ * 0.45));
    const fallback = originWorld
      .clone()
      .addScaledVector(sideRight, lateralOffset * bp.head.midRadius)
      .addScaledVector(upVec, bp.head.midRadius * 0.72 + bp.head.crownHeight + hc.offsetY)
      .addScaledVector(headFwd, fwdDirWeight * bp.head.length * 0.25 + hc.offsetZ);
    const hit = snapToSdfSurface(evaluator, originWorld, ray, fallback, 0.85);
    const worldPlaced = hit.point.clone().addScaledVector(hit.normal, -embed);
    hornObj.position.copy(headBone.worldToLocal(worldPlaced));
    hornObj.rotation.order = 'YXZ';
    hornObj.rotation.y += yawRad;
  };

  const makeCurvedHorn = (side: -1 | 1, len: number, thick: number, curlScale: number) => {
    const pts: THREE.Vector3[] = [];
    const steps = 7;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = side * (t * 0.06 + Math.sin(t * Math.PI) * 0.04 * curlScale);
      const y = t * len * Math.cos(sweepRad * 0.55) + Math.sin(t * Math.PI) * 0.03 * curlScale;
      const z = -t * len * Math.sin(sweepRad) * 0.85 + Math.cos(t * Math.PI * 1.4) * 0.03 * curlScale;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const segs = 14;
    const radSegs = 10;
    const baseRad = 0.034 * thick;
    const geo = new THREE.TubeGeometry(curve, segs, baseRad, radSegs, false);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const ringIdx = Math.floor(i / (radSegs + 1));
      const frac = THREE.MathUtils.clamp(ringIdx / segs, 0, 1);
      const cPt = curve.getPointAt(frac);
      v.fromBufferAttribute(pos, i).sub(cPt);
      const sharpTaper = 1 - frac * 0.86;
      const softTaper = Math.pow(Math.max(0.08, 1 - Math.pow(frac, 1.8)), 0.5);
      v.multiplyScalar(THREE.MathUtils.lerp(sharpTaper, softTaper, soft));
      v.add(cPt);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, hornMat);
    m.castShadow = true;
    return m;
  };

  const spreadDirScale = spreadX / Math.max(0.06, bp.head.midRadius);

  if (style === 'twinHorns' || style === 'devilSweep') {
    ([-1, 1] as const).forEach((s) => {
      const h = makeCurvedHorn(s, L, T, style === 'devilSweep' ? 1.6 : 0.7);
      h.rotation.z = -s * 0.28;
      placeHornOnSkull(h, s * spreadDirScale * 0.72, 1.0, -0.18 + hc.offsetZ * 2.2);
      g.add(h);
    });
  } else if (style === 'ramCurl') {
    ([-1, 1] as const).forEach((s) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 10; i++) {
        const f = i / 10;
        const ang = f * Math.PI * 1.55;
        pts.push(
          new THREE.Vector3(
            s * (0.04 + f * 0.11 * T),
            Math.sin(ang) * L * 0.48,
            -Math.cos(ang) * L * 0.42 + L * 0.25
          )
        );
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 16, 0.042 * T, 10, false);
      const m = new THREE.Mesh(geo, hornMat);
      m.castShadow = true;
      placeHornOnSkull(m, s * spreadDirScale * 0.85, 0.82, -0.15 + hc.offsetZ * 2.0, headCenter, 0.018);
      g.add(m);
    });
  } else if (style === 'stagAntlers') {
    const buildOrganicBranch = (
      curve: THREE.CatmullRomCurve3,
      rStart: number,
      rEnd: number,
      segs: number,
      radSegs: number
    ) => {
      const geo = new THREE.TubeGeometry(curve, segs, rStart, radSegs, false);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        const ringIdx = Math.floor(i / (radSegs + 1));
        const frac = THREE.MathUtils.clamp(ringIdx / segs, 0, 1);
        const cPt = curve.getPointAt(frac);
        v.fromBufferAttribute(pos, i).sub(cPt);
        const sharpTaper = THREE.MathUtils.lerp(1.0, rEnd / Math.max(0.001, rStart), frac);
        const softTaper =
          rEnd / Math.max(0.001, rStart) +
          (1 - rEnd / Math.max(0.001, rStart)) * Math.pow(Math.max(0, 1 - Math.pow(frac, 1.85)), 0.52);
        v.multiplyScalar(THREE.MathUtils.lerp(sharpTaper, softTaper, soft));
        v.add(cPt);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, hornMat);
      mesh.castShadow = true;
      // Smooth rounded cap at tine/beam tip so no harsh cut circles appear
      const tipCapR = THREE.MathUtils.lerp(rEnd, Math.max(rEnd, rStart * 0.14), soft);
      const tipCap = new THREE.Mesh(new THREE.SphereGeometry(tipCapR, 8, 6), hornMat);
      tipCap.position.copy(curve.getPointAt(1));
      const group = new THREE.Group();
      group.add(mesh, tipCap);
      return group;
    };

    ([-1, 1] as const).forEach((s) => {
      const antler = new THREE.Group();
      const baseR = 0.03 * T;
      const tipR = 0.004 * T;
      const beamRadiusAt = (frac: number) => THREE.MathUtils.lerp(baseR, tipR, frac);

      const beamPts = [
        new THREE.Vector3(0, -0.01, 0),
        new THREE.Vector3(s * 0.035, L * 0.34, -L * 0.06 * Math.sin(sweepRad)),
        new THREE.Vector3(s * 0.11, L * 0.72, -L * 0.14 * Math.sin(sweepRad)),
        new THREE.Vector3(s * 0.17, L * 1.12, -L * 0.08 * Math.sin(sweepRad)),
        new THREE.Vector3(s * 0.15, L * 1.38, L * 0.04),
      ];
      const beamCurve = new THREE.CatmullRomCurve3(beamPts);
      antler.add(buildOrganicBranch(beamCurve, baseR, tipR, 18, 10));

      // Sculpted organic burr/coronet ring at skull root
      const burr = new THREE.Mesh(new THREE.SphereGeometry(baseR * 1.28, 10, 8), hornMat);
      burr.scale.set(1.1, 0.65, 1.1);
      burr.position.copy(beamPts[0]).add(new THREE.Vector3(0, 0.012, 0));
      antler.add(burr);

      // Helper to grow a tine directly out of an exact point inside the main beam curve
      const addForkTine = (tFork: number, offsetMid: THREE.Vector3, offsetTip: THREE.Vector3, rScale: number) => {
        const forkRoot = beamCurve.getPointAt(tFork);
        const tangent = beamCurve.getTangentAt(tFork).normalize();
        const rFork = beamRadiusAt(tFork) * 0.88;
        const p1 = forkRoot.clone().addScaledVector(tangent, L * 0.045).addScaledVector(offsetMid, 0.35);
        const p2 = forkRoot.clone().add(offsetMid);
        const p3 = forkRoot.clone().add(offsetTip);
        const tineCurve = new THREE.CatmullRomCurve3([forkRoot, p1, p2, p3]);
        antler.add(buildOrganicBranch(tineCurve, rFork * rScale, tipR * 0.85, 12, 8));

        // Smooth knuckle swell at the fork junction so branch merges seamlessly into main beam
        const knot = new THREE.Mesh(new THREE.SphereGeometry(beamRadiusAt(tFork) * 1.06, 9, 7), hornMat);
        knot.position.copy(forkRoot);
        antler.add(knot);
      };

      // Brow tine (sweeps forward and up from lower beam)
      addForkTine(
        0.24,
        new THREE.Vector3(s * 0.03, L * 0.14, L * 0.14),
        new THREE.Vector3(s * 0.055, L * 0.32, L * 0.24),
        0.92
      );
      // Trez tine (sweeps forward-outward from mid beam)
      addForkTine(
        0.52,
        new THREE.Vector3(s * 0.05, L * 0.18, L * 0.11),
        new THREE.Vector3(s * 0.08, L * 0.42, L * 0.19),
        0.88
      );
      // Upper crown fork (splits upward-outward near top)
      addForkTine(
        0.74,
        new THREE.Vector3(s * 0.075, L * 0.16, -L * 0.04),
        new THREE.Vector3(s * 0.13, L * 0.36, -L * 0.07),
        0.82
      );

      placeHornOnSkull(antler, s * spreadDirScale * 0.7, 1.0, -0.22 + hc.offsetZ * 2.0);
      g.add(antler);
    });
  } else if (style === 'crownSpikes' || style === 'crystalCrown') {
    const mat = style === 'crystalCrown' ? crystalMat : hornMat;
    const count = 5;
    for (let i = 0; i < count; i++) {
      const frac = i / (count - 1) - 0.5;
      const len = L * (1.0 - Math.abs(frac) * 0.35);
      const sp = new THREE.Mesh(
        createSculptedPinGeometry(0.032 * T, 0.032 * T, len, style === 'crystalCrown' ? Math.min(0.35, soft) : soft, 0.12, style === 'crystalCrown' ? 6 : 10, 8),
        mat
      );
      sp.rotation.set(-sweepRad * 0.8, 0, -frac * 0.72);
      sp.castShadow = true;
      placeHornOnSkull(sp, frac * spreadDirScale * 1.4, 1.0, -0.24 - Math.abs(frac) * 0.35 + hc.offsetZ * 2.0);
      g.add(sp);
    }
  } else if (style === 'rhinoHorn' || style === 'unicorn') {
    const mat = style === 'unicorn' ? crystalMat : hornMat;
    const h = makeCurvedHorn(1, L * (style === 'unicorn' ? 1.35 : 0.95), T * (style === 'unicorn' ? 0.85 : 1.35), 0.35);
    h.rotation.x = style === 'unicorn' ? 0.35 : 0.65;
    if (style === 'unicorn') {
      (h as THREE.Mesh).material = mat;
    }
    const useAnchor = style === 'rhinoHorn' ? muzzleTopAnchor : headCenter;
    placeHornOnSkull(h, 0, style === 'rhinoHorn' ? 0.75 : 0.92, style === 'rhinoHorn' ? 0.72 : 0.45 + hc.offsetZ * 2.0, useAnchor, 0.016);
    g.add(h);
  }
  return g;
}

export function buildEarAttachment(
  side: -1 | 1,
  cfg: MonsterEarsConfig,
  outerMat: THREE.MeshStandardMaterial,
  innerMat: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();
  const s = THREE.MathUtils.clamp(cfg.size, 0.35, 2.2);
  const thick = THREE.MathUtils.clamp(cfg.thickness ?? 1.0, 0.35, 2.5);
  const plumpGain = Math.max(0, thick - 1.0);
  const soft = THREE.MathUtils.clamp(cfg.softness ?? 0.2, 0, 1);
  if (cfg.style === 'none') return g;

  if (cfg.style === 'bearRound') {
    const zScale = THREE.MathUtils.clamp(0.46 * thick, 0.22, 1.05);
    const xyScale = 1.0 + plumpGain * 0.16;
    const outer = new THREE.Mesh(new THREE.SphereGeometry(0.066 * s, 20, 16), outerMat);
    outer.scale.set(xyScale, xyScale, zScale);
    outer.castShadow = true;
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.042 * s, 16, 12), innerMat);
    inner.scale.set(1.0 + plumpGain * 0.12, 1.0 + plumpGain * 0.12, Math.max(0.24, zScale * 0.68));
    inner.position.z = 0.066 * s * zScale * 0.48;
    g.add(outer, inner);
  } else if (cfg.style === 'floppy') {
    const zScale = THREE.MathUtils.clamp(0.46 * thick, 0.22, 1.02);
    const lobeGeo = createOrganicEarGeometry(
      0.046 * s,
      0.042 * s,
      0.165 * s,
      Math.max(0.62, soft),
      thick,
      -0.06,
      0.08,
      20,
      12
    );
    const lobe = new THREE.Mesh(lobeGeo, outerMat);
    lobe.position.set(side * 0.022 * s, -0.015 * s, 0);
    lobe.rotation.set(0.18, 0, Math.PI - side * 0.28);
    lobe.castShadow = true;
    const innerGeo = createOrganicEarGeometry(
      0.028 * s,
      0.022 * s,
      0.118 * s,
      Math.max(0.68, soft),
      Math.max(0.75, thick * 0.85),
      -0.04,
      0.0,
      16,
      10
    );
    const inner = new THREE.Mesh(innerGeo, innerMat);
    inner.position.copy(lobe.position);
    inner.position.z += 0.042 * s * zScale * 0.45;
    inner.position.y -= 0.012 * s;
    inner.rotation.copy(lobe.rotation);
    g.add(lobe, inner);
  } else if (cfg.style === 'batFin' || cfg.style === 'frill') {
    const finGeo = createOrganicEarGeometry(
      0.076 * s,
      0.024 * s,
      0.175 * s,
      Math.max(soft, 0.28),
      thick,
      0.2,
      0.26,
      22,
      14
    );
    const fin = new THREE.Mesh(finGeo, outerMat);
    fin.position.set(side * 0.018 * s, -0.015 * s, -0.01);
    fin.rotation.set(-0.2, side * 0.28, -side * 0.88);
    fin.castShadow = true;
    const ribGeo = createOrganicEarGeometry(
      0.044 * s,
      0.015 * s,
      0.128 * s,
      Math.max(soft, 0.35),
      Math.max(0.75, thick * 0.85),
      0.16,
      0.05,
      16,
      10
    );
    const rib = new THREE.Mesh(ribGeo, innerMat);
    rib.position.copy(fin.position);
    rib.position.z += 0.024 * s * thick * 0.48;
    rib.rotation.copy(fin.rotation);
    g.add(fin, rib);
  } else {
    // wolfPerk / foxTall: smooth curved pinna with plump rounded lobe thickness support
    const hMult = cfg.style === 'foxTall' ? 1.36 : 1.0;
    const outerGeo = createOrganicEarGeometry(
      0.058 * s,
      0.032 * s,
      0.148 * s * hMult,
      soft,
      thick,
      0.11,
      0.32,
      22,
      14
    );
    const outer = new THREE.Mesh(outerGeo, outerMat);
    outer.position.y = -0.008 * s;
    outer.castShadow = true;
    const innerGeo = createOrganicEarGeometry(
      0.035 * s,
      0.017 * s,
      0.1 * s * hMult,
      Math.max(soft, 0.3),
      Math.max(0.8, thick * 0.86),
      0.09,
      0.04,
      16,
      10
    );
    const inner = new THREE.Mesh(innerGeo, innerMat);
    inner.position.set(0, 0.004 * s, 0.032 * s * thick * 0.48);
    g.add(outer, inner);
  }
  return g;
}

export function createWingMembraneTexture(
  wingColor: string,
  tipColor: string,
  style: MonsterWingStyle
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const baseCol = new THREE.Color(wingColor || '#EA580C');
  const tipCol = new THREE.Color(tipColor || '#F59E0B');
  const darkCol = baseCol.clone().multiplyScalar(0.55);
  const warmCol = baseCol.clone().lerp(new THREE.Color('#FFFBEB'), 0.28);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, `#${darkCol.getHexString()}`);
  grad.addColorStop(0.32, `#${baseCol.getHexString()}`);
  grad.addColorStop(0.75, `#${warmCol.getHexString()}`);
  grad.addColorStop(1.0, `#${tipCol.getHexString()}`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Darker edge vein shadow along left/right finger borders (u=0 and u=1)
  const edgeL = ctx.createLinearGradient(0, 0, size * 0.22, 0);
  edgeL.addColorStop(0, `rgba(${Math.round(darkCol.r * 255)},${Math.round(darkCol.g * 255)},${Math.round(darkCol.b * 255)},0.58)`);
  edgeL.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = edgeL;
  ctx.fillRect(0, 0, size * 0.22, size);

  const edgeR = ctx.createLinearGradient(size, 0, size * 0.78, 0);
  edgeR.addColorStop(0, `rgba(${Math.round(darkCol.r * 255)},${Math.round(darkCol.g * 255)},${Math.round(darkCol.b * 255)},0.58)`);
  edgeR.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = edgeR;
  ctx.fillRect(size * 0.78, 0, size * 0.22, size);

  // Branching organic skin veins & leathery creases / fairy veinlets
  const isFairy = style === 'fairyInsect' || style === 'elementalEnergy';
  ctx.strokeStyle = isFairy
    ? `rgba(255,255,255,0.42)`
    : `rgba(${Math.round(darkCol.r * 190)},${Math.round(darkCol.g * 190)},${Math.round(darkCol.b * 190)},0.34)`;
  ctx.lineCap = 'round';
  const veinCount = isFairy ? 22 : 16;
  for (let i = 0; i < veinCount; i++) {
    const startX = i % 2 === 0 ? 4 : size - 4;
    const dir = i % 2 === 0 ? 1 : -1;
    const startY = ((i + 0.5) / veinCount) * size * 0.9;
    ctx.lineWidth = isFairy ? 1.4 : 2.1;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    const midX = startX + dir * (40 + hashInt01(i * 19 + 3) * 75);
    const midY = startY + (hashInt01(i * 31 + 7) - 0.35) * 44;
    const endX = midX + dir * (25 + hashInt01(i * 47 + 11) * 55);
    const endY = midY + (hashInt01(i * 61 + 13) - 0.3) * 38;
    ctx.quadraticCurveTo(midX, midY, endX, endY);
    ctx.stroke();
  }

  // Subtle horizontal membrane tension wrinkles across leathery dragon wings
  if (!isFairy) {
    ctx.strokeStyle = `rgba(20,12,8,0.16)`;
    ctx.lineWidth = 1.6;
    for (let w = 1; w <= 7; w++) {
      const y = (w / 8) * size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(size * 0.5, y + 14, size, y);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.ownedByMaterial = true;
  tex.needsUpdate = true;
  return tex;
}

/** Builds a curved, cambered, concave-scalloped membrane panel directly between two 3D bone splines */
export function buildMembranePanelGeometry(
  curveA: THREE.Curve<THREE.Vector3>,
  curveB: THREE.Curve<THREE.Vector3>,
  scallopDepth = 0.24,
  camberHeight = 0.025,
  uSegs = 10,
  tSegs = 10
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pt = new THREE.Vector3();

  for (let it = 0; it <= tSegs; it++) {
    const t = it / tSegs;
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const tEffective = THREE.MathUtils.clamp(
        t * (1 - scallopDepth * Math.pow(t, 1.4) * Math.sin(u * Math.PI)),
        0,
        1
      );
      curveA.getPoint(tEffective, pA);
      curveB.getPoint(tEffective, pB);
      pt.lerpVectors(pA, pB, u);
      pt.y += Math.sin(u * Math.PI) * Math.sin(t * Math.PI) * camberHeight;
      verts.push(pt.x, pt.y, pt.z);
      uvs.push(u, t);
    }
  }

  const row = uSegs + 1;
  for (let it = 0; it < tSegs; it++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = it * row + iu;
      const b = a + 1;
      const c = (it + 1) * row + iu;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a realistic organic feather vane whose sides curve gracefully out in the middle and taper cleanly back in to a rounded tip */
export function createFeatherBladeGeometry(
  length: number,
  width: number,
  camber = 0.018
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const segsV = 14;
  const uNorms = [-1, -0.45, 0, 0.45, 1];
  const cols = uNorms.length;
  const verts: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV;
    // Narrow quill entry -> graceful outward mid-blade swell -> smooth inward curve to convex rounded tip
    const midArch = Math.pow(Math.sin(THREE.MathUtils.clamp(v, 0, 1) * Math.PI), 0.65);
    const widthProfile = 0.28 * Math.pow(1 - v, 1.6) + 0.92 * midArch;
    const droop = -Math.pow(v, 1.75) * length * 0.07 + Math.sin(v * Math.PI) * camber;
    for (let ic = 0; ic < cols; ic++) {
      const u = uNorms[ic];
      const x = u * width * 0.5 * widthProfile;
      const archCross = (1 - u * u) * 0.0045 * (1 - v * 0.45);
      const quillBump = Math.abs(u) < 0.08 ? 0.0038 * (1 - v * 0.5) : 0;
      const y = droop + archCross + quillBump;
      const z = -v * length;
      verts.push(x, y, z);
    }
  }

  for (let iv = 0; iv < segsV; iv++) {
    const r0 = iv * cols;
    const r1 = (iv + 1) * cols;
    for (let ic = 0; ic < cols - 1; ic++) {
      indices.push(r0 + ic, r1 + ic, r0 + ic + 1);
      indices.push(r0 + ic + 1, r1 + ic, r1 + ic + 1);
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildTaperedBoneMesh(
  pts: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  mat: THREE.Material
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts);
  const segs = 12;
  const radSegs = 8;
  const geo = new THREE.TubeGeometry(curve, segs, rStart, radSegs, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const ratio = rEnd / Math.max(0.001, rStart);
  for (let i = 0; i < pos.count; i++) {
    const ringIdx = Math.floor(i / (radSegs + 1));
    const frac = THREE.MathUtils.clamp(ringIdx / segs, 0, 1);
    const cPt = curve.getPointAt(frac);
    v.fromBufferAttribute(pos, i).sub(cPt);
    v.multiplyScalar(THREE.MathUtils.lerp(1.0, ratio, frac));
    v.add(cPt);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

export function buildMonsterWingSide(
  side: -1 | 1,
  bp: ResolvedMonsterBlueprint,
  innerPivot: THREE.Bone,
  outerPivot: THREE.Bone,
  boneMat: THREE.MeshStandardMaterial,
  membraneMat: THREE.MeshStandardMaterial,
  tipMat: THREE.MeshStandardMaterial
): THREE.Object3D[] {
  const created: THREE.Object3D[] = [];
  const style = bp.wingStyle;
  if (style === 'none') return created;

  const wc = bp.wings;
  const span = THREE.MathUtils.clamp(wc.span, 0.35, 2.4);
  const chord = THREE.MathUtils.clamp(wc.chordWidth, 0.22, 1.2);
  const innerLen = span * 0.44;
  const outerLen = span * 0.62;
  const ribCount = Math.max(3, Math.min(6, Math.round(wc.ribCount)));
  const memOpacity = THREE.MathUtils.clamp(wc.membraneOpacity ?? 0.76, 0.15, 0.98);

  const isFeather = style === 'feathered';
  const isFairy = style === 'fairyInsect' || style === 'elementalEnergy';

  const wingTex = createWingMembraneTexture(wc.wingColor, wc.tipColor, style);

  if (isFairy) {
    // Thin cambered translucent veined fairy / dragonfly / elemental membrane wings
    const fairyMat = style === 'elementalEnergy'
      ? new THREE.MeshStandardMaterial({
          color: wc.wingColor,
          map: wingTex ?? undefined,
          emissive: wc.wingColor,
          emissiveIntensity: 0.92,
          transparent: true,
          opacity: memOpacity,
          roughness: 0.25,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      : new THREE.MeshPhysicalMaterial({
          color: wc.wingColor,
          map: wingTex ?? undefined,
          emissive: wc.tipColor,
          emissiveIntensity: 0.24,
          transparent: true,
          opacity: Math.min(0.88, memOpacity * 0.9),
          roughness: 0.28,
          side: THREE.DoubleSide,
          depthWrite: false,
        });

    // Forewing: leading curve + trailing scalloped petal curve
    const foreLead = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * span * 0.45, chord * 0.26, chord * 0.16),
      new THREE.Vector3(side * span * 0.92, chord * 0.32, chord * 0.04),
      new THREE.Vector3(side * span * 1.02, chord * 0.12, -chord * 0.14),
    ]);
    const foreTrail = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, -chord * 0.08),
      new THREE.Vector3(side * span * 0.34, chord * 0.06, -chord * 0.42),
      new THREE.Vector3(side * span * 0.72, chord * 0.02, -chord * 0.46),
      new THREE.Vector3(side * span * 1.02, chord * 0.12, -chord * 0.14),
    ]);
    const foreGeo = buildMembranePanelGeometry(foreLead, foreTrail, 0.06, 0.032, 12, 10);
    const foreMesh = new THREE.Mesh(foreGeo, fairyMat);
    innerPivot.add(foreMesh);
    created.push(foreMesh);

    const leadSpar = buildTaperedBoneMesh(foreLead.getPoints(5), 0.015, 0.005, boneMat);
    innerPivot.add(leadSpar);
    created.push(leadSpar);

    // Delicate internal fairy veins
    for (let vIdx = 0; vIdx < 3; vIdx++) {
      const f = (vIdx + 1) / 4;
      const veinStart = foreLead.getPoint(f * 0.65);
      const veinEnd = foreTrail.getPoint(0.28 + f * 0.56);
      const veinMid = veinStart.clone().lerp(veinEnd, 0.5);
      veinMid.y += 0.016;
      const vein = buildTaperedBoneMesh([veinStart, veinMid, veinEnd], 0.006, 0.0025, boneMat);
      innerPivot.add(vein);
      created.push(vein);
    }

    // Hindwing petal
    const hindLead = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.015, -chord * 0.08),
      new THREE.Vector3(side * span * 0.36, -chord * 0.02, -chord * 0.22),
      new THREE.Vector3(side * span * 0.74, -chord * 0.08, -chord * 0.38),
    ]);
    const hindTrail = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.02, -chord * 0.24),
      new THREE.Vector3(side * span * 0.25, -chord * 0.12, -chord * 0.72),
      new THREE.Vector3(side * span * 0.58, -chord * 0.14, -chord * 0.68),
      new THREE.Vector3(side * span * 0.74, -chord * 0.08, -chord * 0.38),
    ]);
    const hindGeo = buildMembranePanelGeometry(hindLead, hindTrail, 0.08, 0.02, 10, 8);
    const hindMesh = new THREE.Mesh(hindGeo, fairyMat);
    innerPivot.add(hindMesh);
    created.push(hindMesh);
    const hindSpar = buildTaperedBoneMesh(hindLead.getPoints(4), 0.011, 0.004, boneMat);
    innerPivot.add(hindSpar);
    created.push(hindSpar);

    return created;
  }

  // Articulated anatomical shoulder -> elbow -> raised wrist arm skeleton
  const shoulderPt = new THREE.Vector3(0, 0, 0);
  const elbowPt = new THREE.Vector3(side * innerLen * 0.44, -innerLen * 0.14, -chord * 0.22);
  const wristPt = outerPivot.position.clone(); // matches wristOffset (side*innerLen, innerLen*0.34, chord*0.08)

  const armBoneMesh = buildTaperedBoneMesh([shoulderPt, elbowPt, wristPt], 0.032, 0.021, boneMat);
  innerPivot.add(armBoneMesh);
  created.push(armBoneMesh);

  const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), boneMat);
  elbowJoint.position.copy(elbowPt);
  innerPivot.add(elbowJoint);
  created.push(elbowJoint);

  const wristJoint = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), boneMat);
  wristJoint.position.copy(wristPt);
  innerPivot.add(wristJoint);
  created.push(wristJoint);

  if (isFeather) {
    // Cohesive dual-layer cambered flight feathers (upper coverts + top flight layer + offset lower under-layer)
    const underLayerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(wc.wingColor).lerp(new THREE.Color(wc.tipColor), 0.35),
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.2,
      side: THREE.DoubleSide,
    });

    // Sculpted fluffy arm plumage bolster bridging shoulder -> elbow -> wrist so roots don't look bare
    const armCoverGeo = buildTaperedBoneMesh([shoulderPt, elbowPt, wristPt], 0.056, 0.038, membraneMat);
    innerPivot.add(armCoverGeo);
    created.push(armCoverGeo);

    const secCount = ribCount + 5;
    for (let i = 0; i < secCount; i++) {
      const f = i / Math.max(1, secCount - 1);
      const tPos = new THREE.Vector3().lerpVectors(shoulderPt, wristPt, f * 0.94);
      tPos.y += Math.sin(f * Math.PI) * -0.055;
      const flen = chord * (0.76 + 0.34 * Math.sin(f * Math.PI));
      const fGeo = createFeatherBladeGeometry(flen, chord * 0.28, 0.022);
      const feather = new THREE.Mesh(fGeo, i % 3 === 0 ? tipMat : membraneMat);
      feather.position.copy(tPos);
      feather.rotation.set(0.05, -side * (0.04 + f * 0.16), side * 0.04);
      feather.castShadow = true;
      innerPivot.add(feather);
      created.push(feather);

      // Offset lower secondary feather layer peeking beneath spaces between upper feathers
      if (i < secCount - 1) {
        const fMid = (i + 0.5) / Math.max(1, secCount - 1);
        const uPos = new THREE.Vector3().lerpVectors(shoulderPt, wristPt, fMid * 0.94);
        uPos.y += Math.sin(fMid * Math.PI) * -0.055 - 0.015;
        uPos.z -= 0.012;
        const uLen = chord * (0.64 + 0.28 * Math.sin(fMid * Math.PI));
        const uGeo = createFeatherBladeGeometry(uLen, chord * 0.25, 0.016);
        const uFeather = new THREE.Mesh(uGeo, underLayerMat);
        uFeather.position.copy(uPos);
        uFeather.rotation.set(0.02, -side * (0.05 + fMid * 0.17), side * 0.04);
        innerPivot.add(uFeather);
        created.push(uFeather);
      }

      // Shorter overlapping upper covert plumage along the leading arm
      if (i % 2 === 0) {
        const covGeo = createFeatherBladeGeometry(flen * 0.52, chord * 0.25, 0.015);
        const cov = new THREE.Mesh(covGeo, tipMat);
        cov.position.copy(tPos).add(new THREE.Vector3(0, 0.013, 0.004));
        cov.rotation.set(0.09, -side * (0.04 + f * 0.15), side * 0.04);
        innerPivot.add(cov);
        created.push(cov);
      }
    }

    const primCount = ribCount + 6;
    for (let i = 0; i < primCount; i++) {
      const f = i / Math.max(1, primCount - 1);
      const flen = chord * (1.06 - f * 0.44);
      const fGeo = createFeatherBladeGeometry(flen, chord * 0.27, 0.024);
      const feather = new THREE.Mesh(fGeo, f > 0.62 ? tipMat : membraneMat);
      feather.position.set(side * (f * outerLen * 0.95), -f * 0.045, -f * 0.075);
      feather.rotation.set(0.04, -side * (0.14 + f * 0.62), -side * f * 0.11);
      feather.castShadow = true;
      outerPivot.add(feather);
      created.push(feather);

      // Offset lower primary feather layer beneath between upper primary gaps
      if (i < primCount - 1) {
        const fMid = (i + 0.5) / Math.max(1, primCount - 1);
        const uLen = chord * (0.9 - fMid * 0.38);
        const uGeo = createFeatherBladeGeometry(uLen, chord * 0.24, 0.018);
        const uFeather = new THREE.Mesh(uGeo, underLayerMat);
        uFeather.position.set(side * (fMid * outerLen * 0.95), -fMid * 0.045 - 0.015, -fMid * 0.075 - 0.012);
        uFeather.rotation.set(0.01, -side * (0.15 + fMid * 0.62), -side * fMid * 0.11);
        outerPivot.add(uFeather);
        created.push(uFeather);
      }
    }
    return created;
  }

  // Dragon / Bat / Wyvern: Semitransparent veined membrane + articulated bone framework
  const transMemMat = new THREE.MeshStandardMaterial({
    color: wc.wingColor,
    map: wingTex ?? undefined,
    transparent: true,
    opacity: memOpacity,
    roughness: 0.74,
    metalness: 0.02,
    envMapIntensity: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // 1. Inner wing membrane panel connecting flank/elbow to wrist & inner edge
  const innerShoulderToFlank = new THREE.CatmullRomCurve3([
    shoulderPt,
    elbowPt.clone().add(new THREE.Vector3(0, -0.03, -chord * 0.15)),
    new THREE.Vector3(side * innerLen * 0.14, -chord * 0.28, -chord * 0.65),
    new THREE.Vector3(side * innerLen * 0.02, -chord * 0.42, -chord * 0.95),
  ]);
  const innerWristToTrail = new THREE.CatmullRomCurve3([
    wristPt,
    wristPt.clone().add(new THREE.Vector3(side * 0.06, -chord * 0.22, -chord * 0.38)),
    wristPt.clone().add(new THREE.Vector3(side * 0.08, -chord * 0.56, -chord * 0.92)),
  ]);
  const innerMemGeo = buildMembranePanelGeometry(innerShoulderToFlank, innerWristToTrail, 0.26, 0.028, 10, 10);
  const innerMem = new THREE.Mesh(innerMemGeo, transMemMat);
  innerMem.renderOrder = 2;
  innerPivot.add(innerMem);
  created.push(innerMem);

  // 2. Hooked thumb spur claw at the raised wrist apex
  const thumbCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(side * 0.035, 0.068, 0.042),
    new THREE.Vector3(side * 0.048, 0.11, 0.095),
  ]);
  const thumbMesh = buildTaperedBoneMesh(thumbCurve.getPoints(4), 0.022, 0.004, tipMat);
  outerPivot.add(thumbMesh);
  created.push(thumbMesh);

  // 3. Articulated curved finger bones radiating from wrist apex
  const fingerCurves: THREE.CatmullRomCurve3[] = [];
  for (let r = 0; r < ribCount; r++) {
    const f = r / Math.max(1, ribCount - 1);
    const sweepAngle = -0.18 + f * 1.42;
    const fLen = outerLen * (1.06 - f * 0.28);
    const endX = side * Math.cos(sweepAngle) * fLen;
    const endY = -f * chord * 0.55 - Math.sin(f * Math.PI * 0.6) * chord * 0.16;
    const endZ = -Math.sin(sweepAngle) * fLen * 0.72 - f * chord * 0.42;

    const mid1 = new THREE.Vector3(
      endX * 0.42,
      endY * 0.2 + (r === 0 ? 0.09 : 0.05 * (1 - f)),
      endZ * 0.35 + (r === 0 ? 0.06 : 0)
    );
    const mid2 = new THREE.Vector3(
      endX * 0.76,
      endY * 0.66 + 0.02,
      endZ * 0.74
    );
    const endPt = new THREE.Vector3(endX, endY, endZ);

    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), mid1, mid2, endPt]);
    fingerCurves.push(curve);

    const fingerMesh = buildTaperedBoneMesh(curve.getPoints(5), 0.021 * (1 - f * 0.25), 0.0055, boneMat);
    outerPivot.add(fingerMesh);
    created.push(fingerMesh);

    // Subtle mid-knuckle + pointed tip claw spur
    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.017 * (1 - f * 0.2), 8, 6), boneMat);
    knuckle.position.copy(mid1);
    outerPivot.add(knuckle);
    created.push(knuckle);

    const tipDir = endPt.clone().sub(mid2).normalize();
    const tipClaw = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.048, 6), tipMat);
    tipClaw.position.copy(endPt).addScaledVector(tipDir, 0.02);
    tipClaw.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);
    outerPivot.add(tipClaw);
    created.push(tipClaw);
  }

  // 4. Scalloped curved membrane bays between every pair of adjacent fingers
  for (let r = 0; r < fingerCurves.length - 1; r++) {
    const bayGeo = buildMembranePanelGeometry(
      fingerCurves[r],
      fingerCurves[r + 1],
      0.22,
      0.026,
      10,
      10
    );
    const bay = new THREE.Mesh(bayGeo, transMemMat);
    bay.renderOrder = 2;
    outerPivot.add(bay);
    created.push(bay);
  }

  // 5. Trailing bridge bay closing innermost finger smoothly to the inner trailing edge
  const innermostFinger = fingerCurves[fingerCurves.length - 1];
  const innerBridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(side * 0.04, -chord * 0.22, -chord * 0.38),
    new THREE.Vector3(side * 0.06, -chord * 0.52, -chord * 0.88),
  ]);
  const bridgeGeo = buildMembranePanelGeometry(innermostFinger, innerBridgeCurve, 0.25, 0.024, 9, 9);
  const bridgeBay = new THREE.Mesh(bridgeGeo, transMemMat);
  bridgeBay.renderOrder = 2;
  outerPivot.add(bridgeBay);
  created.push(bridgeBay);

  return created;
}

export function buildDorsalSpikes(
  bp: ResolvedMonsterBlueprint,
  chestPos: THREE.Vector3,
  torsoPos: THREE.Vector3,
  hipsPos: THREE.Vector3,
  bodyPivotBone: THREE.Bone,
  evaluator: SdfFieldEvaluator,
  spikeMat: THREE.MeshStandardMaterial,
  tipMat: THREE.MeshStandardMaterial
): THREE.Object3D[] {
  const created: THREE.Object3D[] = [];
  if (!bp.spikes.enabled) return created;

  const sc = bp.spikes;
  const count = THREE.MathUtils.clamp(Math.round(sc.count), 2, 14);
  const soft = THREE.MathUtils.clamp(sc.softness ?? 0.2, 0, 1);
  const sinkDepth = THREE.MathUtils.clamp(sc.sinkDepth ?? 0.016, 0, 0.14);
  const sweepRad = THREE.MathUtils.degToRad(sc.sweepDeg);
  const zFront = chestPos.z + bp.chest.length * 0.35;
  const zBack = hipsPos.z - bp.hips.length * 0.3;
  const totalSpineSpan = Math.abs(zFront - zBack) * Math.max(0.1, sc.endFrac - sc.startFrac);
  const stepZ = totalSpineSpan / Math.max(1, count - 1);
  const upAxis = new THREE.Vector3(0, 1, 0);
  const xAxis = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i < count; i++) {
    const f = count === 1 ? 0.5 : i / (count - 1);
    const t = THREE.MathUtils.lerp(sc.startFrac, sc.endFrac, f);
    const zPos = THREE.MathUtils.lerp(zFront, zBack, t);
    const bodyR = THREE.MathUtils.lerp(bp.chest.midRadius, bp.hips.midRadius, t);
    const arch = Math.sin(t * Math.PI) * bp.torso.archY;
    const spineY =
      t < 0.5
        ? THREE.MathUtils.lerp(chestPos.y, torsoPos.y, t * 2)
        : THREE.MathUtils.lerp(torsoPos.y, hipsPos.y, (t - 0.5) * 2);
    const spineOrigin = new THREE.Vector3(0, spineY, zPos);

    const hMult = 0.72 + Math.sin(f * Math.PI) * 0.45;
    const sLen = sc.length * hMult;
    const thickMult = THREE.MathUtils.clamp(sc.thickness, 0.4, 2.8);
    const sRadX = 0.034 * thickMult * hMult;
    // Cap longitudinal Z footprint smoothly below half-step spacing so thick spikes never slice/Z-fight through neighbors
    const sRadZ = Math.min(0.034 * thickMult * hMult, stepZ * 0.43);

    // Extend a subtle tapered root skirt below y=0 (-rootSkirt .. 0) so tilting never lifts edges off curved backs
    const rootSkirt = 0.028;
    const addRootSkirt = (g: THREE.BufferGeometry) => {
      g.translate(0, 0, 0);
      return g;
    };

    let geo: THREE.BufferGeometry;
    if (sc.style === 'dorsalFins') {
      geo = createSculptedPinGeometry(sRadX * 0.52, Math.min(sRadZ * 1.95, stepZ * 0.46), sLen * 1.12 + rootSkirt, soft, 0.28, 12, 10);
    } else if (sc.style === 'crystalSpines') {
      if (soft > 0.35) {
        geo = createSculptedPinGeometry(sRadX * 0.92, sRadZ * 0.95, sLen + rootSkirt, soft, 0.1, 8, 8);
      } else {
        geo = new THREE.OctahedronGeometry(1, 0);
        geo.scale(sRadX * 0.92, (sLen + rootSkirt) * 0.58, sRadZ * 0.92);
        geo.translate(0, (sLen + rootSkirt) * 0.32, 0);
      }
    } else if (sc.style === 'armoredPlates') {
      const roundScale = THREE.MathUtils.lerp(0.58, 1.0, soft);
      const plateH = sLen * 0.38 + rootSkirt;
      geo = new THREE.CylinderGeometry(1 * roundScale, 1.16, plateH, soft > 0.3 ? 14 : 6);
      geo.scale(sRadX * 2.25, 1.0, Math.min(sRadZ * 1.95, stepZ * 0.45));
      geo.translate(0, plateH * 0.42, 0);
    } else if (sc.style === 'maneTufts') {
      geo = createSculptedPinGeometry(sRadX * 1.38, Math.min(sRadZ * 1.12, stepZ * 0.45), sLen * 1.15 + rootSkirt, Math.max(0.45, soft), 0.35, 14, 10);
    } else {
      geo = createSculptedPinGeometry(sRadX, sRadZ * 1.04, sLen + rootSkirt, soft, 0.18, 12, 10);
    }
    addRootSkirt(geo);

    const fallbackTop = new THREE.Vector3(0, spineY + bodyR * 0.8 + arch, zPos);
    const upHit = snapToSdfSurface(evaluator, spineOrigin, upAxis, fallbackTop, 0.75);
    const staggerLift = (sc.style === 'armoredPlates' || sc.style === 'dorsalFins') ? (i % 2) * 0.0018 : 0;
    const sinkOffset = -(rootSkirt * 0.65 + sinkDepth) + staggerLift;

    const mesh = new THREE.Mesh(geo, i % 2 === 0 ? spikeMat : tipMat);
    mesh.position.copy(
      bodyPivotBone.worldToLocal(upHit.point.clone().addScaledVector(upHit.normal, sinkOffset))
    );
    // Align spike base flush to the exact surface normal of the back, then apply user sweep pitch
    const qFlush = new THREE.Quaternion().setFromUnitVectors(upAxis, upHit.normal);
    const qSweep = new THREE.Quaternion().setFromAxisAngle(xAxis, -sweepRad);
    mesh.quaternion.copy(qFlush).multiply(qSweep);
    mesh.castShadow = true;
    bodyPivotBone.add(mesh);
    created.push(mesh);

    // Side mane tuft flanking tufts projected onto actual shoulder/back flanks
    if (sc.style === 'maneTufts') {
      ([-1, 1] as const).forEach((side) => {
        const sideGeo = createSculptedPinGeometry(sRadX * 1.05, sRadZ * 0.9, sLen * 0.78 + rootSkirt, Math.max(0.5, soft), 0.32, 12, 8);
        const sideMesh = new THREE.Mesh(sideGeo, side < 0 ? spikeMat : tipMat);
        const sideRay = new THREE.Vector3(side * 0.46, 0.88, 0);
        const sideFallback = new THREE.Vector3(side * bodyR * 0.36, spineY + bodyR * 0.68, zPos);
        const sHit = snapToSdfSurface(evaluator, spineOrigin, sideRay, sideFallback, 0.75);
        sideMesh.position.copy(
          bodyPivotBone.worldToLocal(sHit.point.clone().addScaledVector(sHit.normal, -(rootSkirt * 0.65 + sinkDepth)))
        );
        const qSideFlush = new THREE.Quaternion().setFromUnitVectors(upAxis, sHit.normal);
        const qSideTilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(-sweepRad * 0.9, 0, -side * 0.22));
        sideMesh.quaternion.copy(qSideFlush).multiply(qSideTilt);
        sideMesh.castShadow = true;
        bodyPivotBone.add(sideMesh);
        created.push(sideMesh);
      });
    }
  }
  return created;
}

