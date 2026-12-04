import type { WorldMapRenderContext } from './types';
import * as THREE from 'three';
import {
  MeshStandardNodeMaterial,
} from 'three/webgpu';
import {
  Fn,
  If,
  Loop,
  abs,
  attribute,
  cameraPosition,
  clamp,
  cos,
  dFdx,
  dFdy,
  dot,
  exp,
  float,
  floor,
  fract,
  length,
  materialRoughness,
  max,
  min,
  mix,
  normalWorld,
  normalize,
  positionLocal,
  positionWorld,
  pow,
  reflect,
  select,
  sin,
  smoothstep,
  step,
  texture,
  transformNormalToView,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import {
  applyDegradeLayersTsl,
  applyDegradeRoughnessTsl,
} from '../nodeMaterialUtils';
import {
  attachBotwPainterlyShader,
  createDriftingCloudShadowNode,
  getSharedBotwUniforms,
} from '../botwStyleUtils';
import { getSharedSnowUniforms } from '../snowWeatherSystem';
import type {
  DirtAndRoadConfig,
  MountainProfileConfig,
  ProceduralTerrainConfig,
  SceneryTextureSlot,
  SurfaceTextureSettings,
  TerrainData,
  TerrainQualityTier,
  VisualStyleId,
} from '../../types/maker';
import {
  resolveTerrainQualityThresholds,
} from '../chunkedTerrainSystem';
import {
  createDefaultProceduralConfig,
} from '../../utils/proceduralTerrain';
import {
  getProcessedSurfaceTextures,
} from '../customTextureManager';
import {
  createDefaultDirtAndRoadConfig,
  createDefaultMountainConfig,
  getTerrainRadius,
  sampleTerrainHeight,
} from '../../utils/terrain';
import {
  getTerrainTextureAtlas,
} from '../proceduralTextures';

export const tHash21Tsl = Fn(([pIn]: [any]) => {
  const p = vec2(fract(vec2(pIn).mul(vec2(127.1, 311.7)))).toVar();
  p.addAssign(dot(p, p.add(34.345)));
  return fract(p.x.mul(p.y));
});

export const tNoise2DTsl = Fn(([p]: [any]) => {
  const i = floor(p);
  const fRaw = fract(p);
  const f = fRaw.mul(fRaw).mul(vec2(3.0).sub(fRaw.mul(2.0)));
  const a = tHash21Tsl(i);
  const b = tHash21Tsl(i.add(vec2(1.0, 0.0)));
  const c = tHash21Tsl(i.add(vec2(0.0, 1.0)));
  const d = tHash21Tsl(i.add(vec2(1.0, 1.0)));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
});

export const tFbm2DTsl = Fn(([pIn]: [any]) => {
  const v = float(0.0).toVar();
  const a = float(0.5).toVar();
  const p = vec2(pIn).toVar();
  Loop(3, () => {
    v.addAssign(a.mul(tNoise2DTsl(p)));
    const nextP = vec2(p.x.mul(0.8).sub(p.y.mul(0.6)), p.x.mul(0.6).add(p.y.mul(0.8)))
      .mul(2.08)
      .add(vec2(3.1, 7.4));
    p.assign(nextP);
    a.mulAssign(0.48);
  });
  return v;
});

export interface WaterSurfaceNodesParams {
  waterDepthTex: THREE.DataTexture;
  waterDepthTexSize: number;
  terrainWorldRadius: number;
  surfaceYNode: any;
  timeNode: any;
  baseColorNode: any;
  deepColorNode: any;
  maxDepthNode: any;
  opacityNode: any;
  clarityNode?: any;
  murkinessNode?: any;
  foamAmountNode: any;
  waveSpeedNode: any;
  windRippleNode: any;
  flowVecNode: any;
  selectedGlowNode?: any;
  boundsFade?: boolean;
}

/**
 * Unified WebGPU/WebGL2 TSL water shader shared across the ocean/river plane and custom water bodies:
 * - Multi-directional Gerstner-inspired swell vertex motion & analytic view-space wave normals
 * - Beer-Lambert exponential optical depth absorption + user-tunable Clarity & Murkiness
 * - Counter-scrolling shallow-bed sunlight caustics (quality-gated)
 * - Planar atmospheric sky-gradient Fresnel reflections & solar specular sparkle
 * - Stylized BotW lacy shoreline edge foam, lapping wavelets & crystal shallow riverbed transparency
 */
export function createWaterSurfaceNodes(params: WaterSurfaceNodesParams) {
  const sharedU = getSharedBotwUniforms();
  const snowU = getSharedSnowUniforms();
  const {
    waterDepthTex,
    waterDepthTexSize,
    terrainWorldRadius,
    surfaceYNode,
    timeNode,
    baseColorNode,
    deepColorNode,
    maxDepthNode,
    opacityNode,
    clarityNode = float(0.76),
    murkinessNode = float(0.22),
    foamAmountNode,
    waveSpeedNode,
    windRippleNode,
    flowVecNode,
    selectedGlowNode,
    boundsFade = false,
  } = params;

  // Smooth freezing factor [0..1] as snow accumulates on the world
  const iceFreeze = smoothstep(0.03, 0.26, snowU.uSnowCoverage);
  const liquidWaveFactor = float(1.0).sub(iceFreeze.mul(0.97));

  const rippleAmp = float(0.032)
    .mul(float(0.35).add(windRippleNode.mul(0.82)))
    .mul(liquidWaveFactor);
  const swellSpeed = waveSpeedNode.mul(1.25).add(0.35);
  const wv1 = sin(
    positionLocal.x.mul(0.24).add(positionLocal.z.mul(0.14)).add(timeNode.mul(swellSpeed))
  ).mul(rippleAmp.mul(1.15));
  const wv2 = cos(
    positionLocal.x.mul(-0.18).add(positionLocal.z.mul(0.28)).sub(timeNode.mul(swellSpeed.mul(0.84)))
  ).mul(rippleAmp.mul(0.95));

  const positionNode = vec3(positionLocal.x, positionLocal.y.add(wv1).add(wv2), positionLocal.z);

  const computeWaveNormalWorld = (wpXZ: any, tVal: any, withCapillary: boolean) => {
    const flowP = wpXZ.sub(flowVecNode.mul(tVal.mul(0.85)));
    const detailGain = mix(0.52, 1.12, sharedU.uWaterDetailLevel);
    const slopeScale = float(0.42).add(windRippleNode.mul(0.88)).mul(detailGain).mul(liquidWaveFactor);

    const ph1 = flowP.x.mul(0.34).add(flowP.y.mul(0.21)).add(tVal.mul(waveSpeedNode.mul(1.45).add(0.45)));
    const c1 = cos(ph1);
    const dx1 = c1.mul(0.025);
    const dz1 = c1.mul(0.016);

    const ph2 = flowP.x.mul(-0.27).add(flowP.y.mul(0.39)).sub(tVal.mul(waveSpeedNode.mul(1.18).add(0.35)));
    const c2 = cos(ph2);
    const dx2 = c2.mul(-0.019);
    const dz2 = c2.mul(0.027);

    const ph3 = flowP.x.mul(0.92).sub(flowP.y.mul(0.68)).add(tVal.mul(waveSpeedNode.mul(2.2).add(0.75)));
    const c3 = cos(ph3);
    const dx3 = c3.mul(0.024).mul(sharedU.uWaterDetailLevel);
    const dz3 = c3.mul(-0.018).mul(sharedU.uWaterDetailLevel);

    // Subtle static crystalline ice micro-facets when frozen
    const iceFacetX = sin(wpXZ.x.mul(3.4).add(cos(wpXZ.y.mul(2.7)).mul(1.2))).mul(0.014).mul(iceFreeze);
    const iceFacetZ = cos(wpXZ.y.mul(3.1).sub(sin(wpXZ.x.mul(2.9)).mul(1.2))).mul(0.014).mul(iceFreeze);

    const dHx = dx1.add(dx2).add(dx3).mul(slopeScale).add(iceFacetX);
    const dHz = dz1.add(dz2).add(dz3).mul(slopeScale).add(iceFacetZ);
    if (!withCapillary) {
      return normalize(vec3(dHx.negate(), float(1.0), dHz.negate()));
    }
    // Close-up capillary wind micro-ripples (fade cleanly beyond 38m)
    const camDistXZ = length(vec2(cameraPosition.x, cameraPosition.z).sub(wpXZ));
    const closeCapillaryFade = float(1.0)
      .sub(smoothstep(10.0, 38.0, camDistXZ))
      .mul(smoothstep(0.25, 0.8, sharedU.uWaterDetailLevel))
      .mul(liquidWaveFactor);
    const capUv = wpXZ.mul(2.35).sub(flowVecNode.mul(timeNode.mul(1.85)));
    const capX = cos(capUv.x.mul(1.7).add(sin(capUv.y.mul(1.4)).mul(0.8)).add(timeNode.mul(2.8)))
      .mul(0.022)
      .mul(closeCapillaryFade);
    const capZ = sin(capUv.y.mul(1.9).sub(cos(capUv.x.mul(1.3)).mul(0.8)).sub(timeNode.mul(2.3)))
      .mul(0.022)
      .mul(closeCapillaryFade);
    return normalize(vec3(dHx.add(capX).negate(), float(1.0), dHz.add(capZ).negate()));
  };

  const sharedWaveNormalWorld = computeWaveNormalWorld(
    vec2(positionWorld.x, positionWorld.z),
    timeNode,
    false
  );

  const normalNode = transformNormalToView(sharedWaveNormalWorld);

  const colorNode = Fn(() => {
    const wp = positionWorld;
    const wpXZ = vec2(wp.x, wp.z);
    const meshRadiusNode = float(terrainWorldRadius);
    const meshDiameterNode = float(terrainWorldRadius * 2.0);
    const terrainUv = wpXZ.add(meshRadiusNode).div(meshDiameterNode);

    // Single-tap hardware bilinear lookup on HalfFloat waterDepthTex (4x fewer fetches than manual 4-tap)
    const texRes = float(waterDepthTexSize);
    const depthUv = clamp(terrainUv, vec2(0.0), vec2(1.0))
      .mul(texRes.sub(1.0))
      .add(0.5)
      .div(texRes);
    const sampledTerrainY = texture(waterDepthTex, depthUv).r;

    let terrainY = sampledTerrainY;
    if (boundsFade) {
      const inBounds = smoothstep(0.0, 0.015, terrainUv.x)
        .mul(smoothstep(0.0, 0.015, terrainUv.y))
        .mul(float(1.0).sub(smoothstep(0.985, 1.0, terrainUv.x)))
        .mul(float(1.0).sub(smoothstep(0.985, 1.0, terrainUv.y)));
      terrainY = mix(float(-14.0), sampledTerrainY, inBounds);
    }

    const waterDepth = max(0.0, surfaceYNode.sub(terrainY));
    const depthNorm = clamp(waterDepth.div(max(0.35, maxDepthNode)), 0.0, 1.0);

    // 1. Beer-Lambert optical absorption modulated by Clarity & Murkiness
    const clarityClamped = clamp(clarityNode, 0.0, 1.0);
    const murkClamped = clamp(murkinessNode, 0.0, 1.0);
    const murkRate = float(0.55).add(murkClamped.mul(1.35)).mul(float(1.25).sub(clarityClamped.mul(0.55)));
    const absorption = exp(waterDepth.negate().mul(vec3(0.42, 0.16, 0.075)).mul(murkRate));
    const shallowCol = mix(baseColorNode, vec3(0.28, 0.88, 0.9), 0.56);
    const beerTint = mix(
      deepColorNode,
      mix(baseColorNode, shallowCol, absorption.g),
      clamp(absorption.r.mul(0.5).add(absorption.b.mul(0.5)), 0.0, 1.0)
    );
    const siltTint = mix(beerTint, deepColorNode, clamp(murkClamped.mul(0.58), 0.0, 0.72));
    const opticalCol = mix(
      shallowCol,
      mix(siltTint, deepColorNode, smoothstep(0.32, 1.0, depthNorm)),
      smoothstep(0.05, 0.48, depthNorm)
    );

    // 2. Flowing current streaks (zero-hash analytic wave) & branch-gated BotW shallow-bed solar caustics
    const flowShift = flowVecNode.mul(timeNode.mul(1.12));
    const rippleUv = wpXZ.mul(0.34).sub(flowShift);
    const flowStrength = length(flowVecNode);
    const flowWave = sin(rippleUv.x.mul(2.1).add(cos(rippleUv.y.mul(1.65)).mul(0.85)))
      .mul(cos(rippleUv.y.mul(1.85).sub(rippleUv.x.mul(0.65))))
      .mul(0.5)
      .add(0.5);
    const flowStreak = smoothstep(0.52, 0.88, flowWave)
      .mul(float(0.08).add(min(float(0.24), flowStrength.mul(0.16))))
      .mul(float(0.55).add(windRippleNode.mul(0.45)))
      .mul(liquidWaveFactor);

    const causticLight = vec3(0.0).toVar();
    If(
      waterDepth
        .lessThan(4.8)
        .and(sharedU.uWaterDetailLevel.greaterThan(0.32))
        .and(iceFreeze.lessThan(0.85)),
      () => {
        const cUv1 = wpXZ.mul(0.66).sub(flowShift.mul(0.95)).add(vec2(timeNode.mul(0.2), timeNode.mul(-0.15)));
        const cUv2 = wpXZ.mul(0.84).sub(flowShift.mul(1.2)).add(vec2(timeNode.mul(-0.17), timeNode.mul(0.22)));
        const ca1 = abs(
          sin(cUv1.x.add(sin(cUv1.y.mul(1.3)).mul(0.65))).mul(
            sin(cUv1.y.add(cos(cUv1.x.mul(1.15)).mul(0.65)))
          )
        );
        const ca2 = abs(
          sin(cUv2.x.mul(1.27).sub(cos(cUv2.y.mul(1.35)).mul(0.55))).mul(
            sin(cUv2.y.mul(1.19).add(sin(cUv2.x.mul(1.22)).mul(0.55)))
          )
        );
        const causticRidge = pow(float(1.0).sub(clamp(min(ca1, ca2), 0.0, 1.0)), 4.2);
        const causticMask = exp(waterDepth.negate().mul(0.38))
          .mul(smoothstep(0.03, 0.22, waterDepth))
          .mul(float(1.0).sub(sharedU.uNightFactor.mul(0.78)))
          .mul(float(1.0).sub(murkClamped.mul(0.62)))
          .mul(float(0.55).add(clarityClamped.mul(0.65)))
          .mul(smoothstep(0.32, 0.78, sharedU.uWaterDetailLevel))
          .mul(liquidWaveFactor);
        causticLight.assign(sharedU.uSunColor.mul(causticRidge).mul(causticMask).mul(0.46));
      }
    );

    // 3. Reuse shared animated wave normal -> Planar atmospheric sky reflection, IOR refraction & solar sparkle
    const waveN = sharedWaveNormalWorld;
    const viewDir = normalize(cameraPosition.sub(wp));
    const reflDir = normalize(reflect(viewDir.negate(), waveN));
    const reflElev = clamp(reflDir.y, 0.0, 1.0);
    const reflMid = mix(sharedU.uSkyHorizon, sharedU.uSkyMid, smoothstep(0.0, 0.36, reflElev));
    const skyReflBase = mix(reflMid, sharedU.uSkyZenith, smoothstep(0.28, 0.92, reflElev));

    const sunDirN = normalize(sharedU.uSunDir);
    const reflSunDot = max(0.0, dot(reflDir, sunDirN));
    const sunGlint = pow(reflSunDot, 96.0).mul(0.78);
    // Crisp high-frequency diamond sun sparkle on wave crests
    const diamondGlint = pow(reflSunDot, 280.0).mul(1.2);
    const sunSheen = pow(reflSunDot, 16.0).mul(0.18);
    const skyReflCol = skyReflBase.add(sharedU.uSunColor.mul(sunGlint.add(diamondGlint).add(sunSheen)));

    // Physical Schlick Fresnel (IOR 1.333 -> F0 = 0.02) + shallow backlit turquoise subsurface scatter
    const ndv = clamp(dot(waveN, viewDir), 0.0, 1.0);
    const fresnel = float(0.02).add(float(0.98).mul(pow(float(1.0).sub(ndv), 4.6)));
    const backLight = pow(clamp(dot(viewDir.negate(), sunDirN), 0.0, 1.0), 3.0);
    const sssWaveMask = smoothstep(0.05, 0.65, float(1.0).sub(depthNorm))
      .mul(float(0.35).add(backLight.mul(0.65)))
      .mul(float(1.0).sub(sharedU.uNightFactor.mul(0.85)));
    const sssTurquoise = vec3(0.09, 0.46, 0.5).mul(sssWaveMask).mul(0.42);
    // Snell-refracted warm sunlit riverbed transmission in clear shallows (< 1.4m)
    const refractedBedMask = float(1.0)
      .sub(smoothstep(0.04, 1.45, waterDepth))
      .mul(ndv)
      .mul(clarityClamped);
    const refractedBedTint = vec3(0.76, 0.68, 0.52).mul(refractedBedMask).mul(0.18);

    const waterWithCaustics = opticalCol
      .add(causticLight)
      .add(sssTurquoise)
      .add(refractedBedTint)
      .add(vec3(0.14, 0.25, 0.32).mul(flowStreak));
    // Clear steep look-down angles keep Fresnel restrained so riverbed pebbles & fish pop clearly
    const reflMixAmt = clamp(
      fresnel.mul(mix(0.84, 0.62, clarityClamped.mul(float(1.0).sub(depthNorm)))),
      0.0,
      0.86
    );
    const reflectedWater = mix(waterWithCaustics, skyReflCol, reflMixAmt);

    // 4. Stylized Breath-of-the-Wild lacy shoreline edge foam & lapping wavelets (< 2.25m)
    const shoreFoam = float(0.0).toVar();
    If(waterDepth.lessThan(2.25), () => {
      const n1 = sin(wpXZ.x.mul(1.05).add(wpXZ.y.mul(0.82)).add(timeNode.mul(1.3).mul(liquidWaveFactor))).mul(0.5).add(0.5);
      const n2 = cos(wpXZ.x.mul(1.85).sub(wpXZ.y.mul(1.45)).sub(timeNode.mul(1.05).mul(liquidWaveFactor))).mul(0.5).add(0.5);
      const foamLace = sin(wpXZ.x.mul(3.1).add(cos(wpXZ.y.mul(2.8)).mul(1.3)).sub(timeNode.mul(1.5).mul(liquidWaveFactor))).mul(0.5).add(0.5);
      const organicNoise = mix(n1, n2, 0.5);

      // Crisp BotW bubbly foam collar right where water meets riverbanks & emerging rocks
      const edgeBand = float(1.0)
        .sub(smoothstep(0.02, 0.52, waterDepth))
        .mul(smoothstep(0.0, 0.035, waterDepth));
      const lacyEdge = edgeBand.mul(smoothstep(0.18, 0.62, organicNoise.mul(0.55).add(foamLace.mul(0.45)).add(edgeBand.mul(0.45))));

      // Stylized painterly lapping shoreline foam ribbons
      const waveBand = smoothstep(0.07, 0.34, waterDepth).mul(
        float(1.0).sub(smoothstep(1.05, 2.1, waterDepth))
      );
      const rippleWave = smoothstep(
        0.48,
        0.84,
        sin(waterDepth.mul(7.8).sub(timeNode.mul(2.35).mul(liquidWaveFactor)).add(organicNoise.mul(2.6)))
          .mul(0.5)
          .add(0.5)
      );
      // Crisp cel-like step blend for BotW frothy highlight
      const stylizedWaveFoam = waveBand.mul(rippleWave).mul(float(0.52).add(foamLace.mul(0.48)));

      shoreFoam.assign(
        clamp(
          lacyEdge.mul(0.95).add(stylizedWaveFoam.mul(0.68)).mul(foamAmountNode),
          0.0,
          1.0
        )
      );
    });

    let shadedWater = reflectedWater;
    if (selectedGlowNode) {
      shadedWater = shadedWater.add(vec3(0.48, 0.76, 1.0).mul(selectedGlowNode.mul(0.28)));
    }

    const foamTint = mix(vec3(0.95, 0.99, 1.0), sharedU.uSunColor, 0.1);
    const outRgb = min(mix(shadedWater, foamTint, shoreFoam.mul(0.86)), vec3(1.55)).toVar();

    // Clarity-driven underwater visibility alpha: crystal window when looking down into shallow/mid rivers,
    // thickening naturally with depth, murkiness, and grazing Fresnel angles!
    const shoreFeather = smoothstep(0.0, 0.24, waterDepth);
    const deepOpacityCurve = smoothstep(0.12, 2.35, waterDepth.mul(float(0.65).add(murkClamped.mul(1.1))));
    const clearWindowFloor = mix(0.76, 0.3, clarityClamped).add(murkClamped.mul(0.32));
    const depthAlphaMult = mix(clamp(clearWindowFloor, 0.24, 0.96), 1.0, deepOpacityCurve);
    const viewAngleBoost = fresnel.mul(0.42);
    const outAlpha = clamp(
      opacityNode
        .mul(shoreFeather)
        .mul(depthAlphaMult)
        .add(viewAngleBoost.mul(shoreFeather))
        .add(shoreFoam.mul(0.44)),
      0.0,
      1.0
    ).toVar();

    // 5. Winter Frozen River & Stream Ice Sheet (glacial translucent ice, crystalline stress fractures & snow drift banks)
    If(iceFreeze.greaterThan(0.002), () => {
      const bankProximity = float(1.0).sub(smoothstep(0.04, 1.95, waterDepth));
      const deepGlacialIce = vec3(0.58, 0.78, 0.91);
      const paleFrostIce = vec3(0.81, 0.91, 0.98);
      const baseIceCol = mix(deepGlacialIce, paleFrostIce, bankProximity.mul(0.75).add(0.18));

      // Multi-scale stress fracture veins & crystalline rime patterns locked in world space
      const nIce1 = sin(wpXZ.x.mul(0.42).add(cos(wpXZ.y.mul(0.37)).mul(1.6)))
        .mul(cos(wpXZ.y.mul(0.46).sub(wpXZ.x.mul(0.29))))
        .mul(0.5)
        .add(0.5);
      const nIce2 = sin(wpXZ.x.mul(1.38).sub(wpXZ.y.mul(1.14)).add(nIce1.mul(3.4)))
        .mul(cos(wpXZ.x.mul(0.94).add(wpXZ.y.mul(1.52)).sub(nIce1.mul(2.6))))
        .mul(0.5)
        .add(0.5);
      const crackLine1 = float(1.0).sub(smoothstep(0.0, 0.048, abs(nIce1.sub(0.5))));
      const crackLine2 = float(1.0).sub(smoothstep(0.0, 0.055, abs(nIce2.sub(0.48)))).mul(0.65);
      const frostVeins = clamp(crackLine1.add(crackLine2), 0.0, 1.0);

      // Powdery snow drift patches across the ice + thick frosted rime along river/stream banks
      const driftField = sin(wpXZ.x.mul(0.17).add(cos(wpXZ.y.mul(0.15)).mul(1.4)))
        .mul(cos(wpXZ.y.mul(0.19).sub(wpXZ.x.mul(0.12))))
        .mul(0.5)
        .add(0.5);
      const snowDriftOnIce = smoothstep(0.54, 0.84, driftField.mul(0.72).add(nIce1.mul(0.28))).mul(
        smoothstep(0.15, 0.72, snowU.uSnowCoverage)
      );
      const bankSnowRim = float(1.0)
        .sub(smoothstep(0.02, 0.68, waterDepth))
        .mul(float(0.68).add(nIce2.mul(0.32)));
      const snowCoatMask = clamp(max(snowDriftOnIce.mul(0.76), bankSnowRim.mul(0.92)), 0.0, 0.94);

      const snowTintRgb = vec3(snowU.uSnowTint.r, snowU.uSnowTint.g, snowU.uSnowTint.b);
      const iceWithVeins = mix(baseIceCol, vec3(0.94, 0.98, 1.0), frostVeins.mul(0.62));
      const glossyIceRefl = mix(
        iceWithVeins,
        skyReflCol,
        clamp(fresnel.mul(0.56).add(0.14), 0.0, 0.72)
      );
      const frozenSurfaceCol = mix(glossyIceRefl, snowTintRgb, snowCoatMask);

      outRgb.assign(mix(outRgb, min(frozenSurfaceCol, vec3(1.45)), iceFreeze));
      const frozenAlpha = clamp(smoothstep(0.0, 0.16, waterDepth).mul(0.96), 0.0, 0.97);
      outAlpha.assign(mix(outAlpha, max(outAlpha, frozenAlpha), iceFreeze));
    });

    return vec4(outRgb, outAlpha);
  })();

  return { positionNode, normalNode, colorNode };
}

export function xformTerrainUvTsl(uvNode: any, params: THREE.Vector4, rotRad: number) {
  const c = cos(float(rotRad));
  const s = sin(float(rotRad));
  const rx = uvNode.x.mul(c).sub(uvNode.y.mul(s));
  const ry = uvNode.x.mul(s).add(uvNode.y.mul(c));
  return vec2(rx, ry).mul(vec2(params.x, params.y)).add(vec2(params.z, params.w));
}

const _sampleIslandFloatUniform = uniform(0);

export function asIslandFloatUniformNode(
  u?: { value: number },
  fallback = 0
): typeof _sampleIslandFloatUniform {
  if (u && (u as unknown as { isNode?: boolean }).isNode) {
    return u as typeof _sampleIslandFloatUniform;
  }
  return uniform(u?.value ?? fallback);
}

export function resolveMountainNoiseIndex(noiseType?: MountainProfileConfig['noiseType']): number {
  if (noiseType === 'ridged') return 1;
  if (noiseType === 'billow') return 2;
  if (noiseType === 'terraced') return 3;
  return 0;
}

export function resolveDirtNoiseIndex(kind?: DirtAndRoadConfig['noiseKind']): number {
  if (kind === 'crackedEarth') return 1;
  if (kind === 'rockyGritty') return 2;
  if (kind === 'patchy') return 3;
  return 0;
}

export interface TerrainMaterialBundle {
  material: THREE.Material;
  updateMountainUniforms: (cfg?: MountainProfileConfig) => void;
  updateProceduralUniforms: (cfg?: ProceduralTerrainConfig) => void;
  updateTerrainQualityUniforms: (tier: TerrainQualityTier) => void;
  updateDirtUniforms: (cfg?: DirtAndRoadConfig) => void;
  updateUnderlayerUniforms: (contrast?: number) => void;
  setCaveXRayMode: (enabled: boolean) => void;
  updateWorldMapUniforms: (ctx?: WorldMapRenderContext) => void;
  updateTallGrassColor: (hex?: string) => void;
}

export function createTerrainMaterial(
  biomeGroundHex: string,
  biomeDetailHex: string,
  style: VisualStyleId,
  sceneryTextures?: Partial<Record<SceneryTextureSlot, SurfaceTextureSettings>>,
  timeUniform?: { value: number },
  windUniform?: { value: number },
  mountainConfig?: MountainProfileConfig,
  dirtConfig?: DirtAndRoadConfig,
  worldMapContext?: WorldMapRenderContext,
  tallGrassPatchHex = '#76BD44',
  proceduralConfig?: ProceduralTerrainConfig,
  terrainQuality: TerrainQualityTier = 'balanced',
  underlayerContrast = 0.92
): TerrainMaterialBundle {
  const atlas = getTerrainTextureAtlas();
  const grassTint = new THREE.Color(biomeGroundHex);
  const mossTint = new THREE.Color(biomeDetailHex).lerp(new THREE.Color('#3C8D4B'), 0.45);
  const mtnCfg = mountainConfig ?? createDefaultMountainConfig();
  const procCfg = proceduralConfig ?? createDefaultProceduralConfig();
  const dCfg = dirtConfig ?? createDefaultDirtAndRoadConfig();
  const uTallGrassPatchCol = uniform(new THREE.Color(tallGrassPatchHex));

  const uMtnRockH = uniform(mtnCfg.rockStartHeight);
  const uMtnSnowH = uniform(mtnCfg.snowStartHeight);
  const uMtnBandSoftness = uniform(Math.max(0.18, mtnCfg.bandTransition * 3.8));
  const uMtnNoiseScale = uniform(mtnCfg.noiseScale);
  const uMtnNoiseMode = uniform(resolveMountainNoiseIndex(mtnCfg.noiseType));
  const uMtnRoughness = uniform(mtnCfg.roughness);
  const uMtnRandomness = uniform(mtnCfg.randomness);

  const uProcCliffThreshold = uniform(procCfg.cliffSlopeThreshold);
  const uProcAutoSlopeBlend = uniform(procCfg.autoSlopeBlend);
  const uProcTriplanarStrength = uniform(procCfg.triplanarStrength);
  const uProcMicroNormal = uniform(procCfg.microNormalStrength);
  const uProcCurvatureMoss = uniform(procCfg.curvatureMoss);
  const uTerrainDetailLevel = uniform(resolveTerrainQualityThresholds(terrainQuality).detailLevel);

  const uDirtHeroCol = uniform(new THREE.Color(dCfg.heroColor));
  const uDirtSecCol = uniform(new THREE.Color(dCfg.secondaryColor));
  const uDirtShoreCol = uniform(new THREE.Color(dCfg.shoreEarthColor ?? '#5C3E2B'));
  const uDirtUseCustom = uniform(1);
  const uDirtNoiseKind = uniform(resolveDirtNoiseIndex(dCfg.noiseKind));
  const uDirtNoiseContrast = uniform(dCfg.noiseContrast);
  const uDirtBumpStrength = uniform(dCfg.bumpStrength);
  const uDirtDegrade = uniform(dCfg.degradeAmount);
  const uDirtPuddleDensity = uniform(dCfg.puddleDensity ?? 0.48);
  const uDirtPuddleScale = uniform(Math.max(0.35, dCfg.puddleScale ?? 1.0));
  const uUnderlayerContrast = uniform(underlayerContrast);
  const uCaveXRayMode = uniform(0);

  const uWorldMapMode = uniform(worldMapContext?.mode === 'worldMap' ? 1 : 0);
  const uGrayOtherLand = uniform(
    worldMapContext?.mode === 'land' &&
      worldMapContext?.worldMap &&
      (worldMapContext.activeRegionCode ?? 0) > 0
      ? 1
      : 0
  );

  const customGrass = getProcessedSurfaceTextures(sceneryTextures?.grass);
  const customPath = getProcessedSurfaceTextures(sceneryTextures?.pathRoad);
  const customRock = getProcessedSurfaceTextures(sceneryTextures?.rocks);

  const grassUv = customGrass
    ? new THREE.Vector4(
        customGrass.settings.repeatX,
        customGrass.settings.repeatY,
        customGrass.settings.offsetX,
        customGrass.settings.offsetY
      )
    : new THREE.Vector4(1, 1, 0, 0);
  const grassRot = customGrass ? THREE.MathUtils.degToRad(customGrass.settings.rotationDeg ?? 0) : 0;
  const grassTintStrength = customGrass ? THREE.MathUtils.clamp(customGrass.settings.tintStrength ?? 0.22, 0, 1) : 1.0;

  const pathUv = customPath
    ? new THREE.Vector4(
        customPath.settings.repeatX,
        customPath.settings.repeatY,
        customPath.settings.offsetX,
        customPath.settings.offsetY
      )
    : new THREE.Vector4(1.25, 1.25, 0, 0);
  const cobbleUv = customPath ? pathUv.clone() : new THREE.Vector4(1.35, 1.35, 0, 0);
  const pathRot = customPath ? THREE.MathUtils.degToRad(customPath.settings.rotationDeg ?? 0) : 0;

  const rockUv = customRock
    ? new THREE.Vector4(
        customRock.settings.repeatX,
        customRock.settings.repeatY,
        customRock.settings.offsetX,
        customRock.settings.offsetY
      )
    : new THREE.Vector4(1.15, 1.15, 0, 0);
  const rockRot = customRock ? THREE.MathUtils.degToRad(customRock.settings.rotationDeg ?? 0) : 0;

  const uTime = asIslandFloatUniformNode(timeUniform, 0);
  const uWind = asIslandFloatUniformNode(windUniform, 0.45);
  const texGrass = customGrass ? customGrass.map : atlas.grass;
  const texRock = customRock ? customRock.map : atlas.rock;
  const texPath = customPath ? customPath.map : atlas.cobble;
  const texDirt = customPath ? customPath.map : atlas.dirt;
  const isToon = style === 'celToon';

  const terrainColorNode = Fn(() => {
    const vW0 = attribute('aW0', 'vec4');
    const vW1 = attribute('aW1', 'vec3');
    const vW2 = attribute('aW2', 'vec3');
    const wp = positionWorld;
    const wn = normalize(normalWorld);
    const wpXZ = vec2(wp.x, wp.z);

    // Fast 2-tap shared procedural fields (8 hashes total instead of 16, reused across all layers, banks, mountains & detail)
    const uvW = wpXZ.mul(0.16);
    const orgMacro = tNoise2DTsl(wpXZ.mul(0.22));
    const orgFine = tNoise2DTsl(wpXZ.mul(0.76).add(vec2(11.3, 4.7)));
    const tuftGrain = sin(wp.x.mul(1.9).add(cos(wp.z.mul(1.6)).mul(1.2))).mul(cos(wp.z.mul(1.8).sub(wp.x.mul(0.9)))).mul(0.5).add(0.5);
    const tuftNoise = orgFine.mul(0.65).add(tuftGrain.mul(0.35));
    const edgeJitter = orgMacro.sub(0.5).mul(0.38).add(orgFine.sub(0.5).mul(0.22));

    const dapple1 = sin(wp.x.mul(0.075).add(sin(wp.z.mul(0.055)).mul(1.4))).mul(cos(wp.z.mul(0.068).add(0.6)));
    const dapple2 = sin(wp.x.mul(0.14).sub(wp.z.mul(0.11)).add(1.8)).mul(0.5);
    const meadowVar = float(0.94).add(dapple1.add(dapple2).mul(0.055)).add(orgFine.sub(0.5).mul(0.09));

    const slopeAmt = clamp(float(1.0).sub(abs(wn.y)), 0.0, 1.0);

    // Precompute bank, mountain rock, moss crevice, and snow masks so texture fetches are strictly branch-gated
    const waterElev = wp.y.add(1.65);
    const bankMask = float(1.0)
      .sub(
        smoothstep(
          float(0.14).add(edgeJitter.mul(0.4)),
          float(1.22).add(edgeJitter.mul(0.65)),
          waterElev
        )
      )
      .mul(smoothstep(-0.85, -0.05, waterElev));

    const mNoiseBase = orgMacro;
    const mRidged = float(1.0).sub(abs(mNoiseBase.mul(2.0).sub(1.0)));
    const mBillow = abs(mNoiseBase.mul(2.0).sub(1.0));
    const mTerraced = floor(mNoiseBase.mul(5.0)).div(5.0);
    const mNoise = select(
      uMtnNoiseMode.lessThan(0.5),
      mNoiseBase,
      select(
        uMtnNoiseMode.lessThan(1.5),
        mRidged,
        select(uMtnNoiseMode.lessThan(2.5), mBillow, mTerraced)
      )
    );
    const mAlt = wp.y.add(mNoise.sub(0.5).mul(3.6).mul(uMtnRandomness));
    const mRockBand = smoothstep(uMtnRockH.sub(uMtnBandSoftness), uMtnRockH.add(uMtnBandSoftness), mAlt);
    const mSnowBand = smoothstep(uMtnSnowH.sub(uMtnBandSoftness), uMtnSnowH.add(uMtnBandSoftness), mAlt);
    const slopeTrig = clamp(uProcCliffThreshold.add(edgeJitter.mul(0.13)), 0.14, 0.85);
    const rockSlope = smoothstep(slopeTrig.sub(0.1), slopeTrig.add(0.26), slopeAmt).mul(uProcAutoSlopeBlend);
    const dirtRoadPreserve = float(1.0).sub(
      smoothstep(0.12, 0.52, clamp(vW1.z.add(vW2.y.mul(0.85)), 0.0, 1.0)).mul(0.82)
    );
    const rockCov = clamp(
      max(rockSlope, mRockBand.mul(0.82)).mul(float(1.0).sub(mSnowBand.mul(0.88))).mul(dirtRoadPreserve),
      0.0,
      1.0
    );
    const snowCov = mSnowBand
      .mul(float(1.0).sub(smoothstep(0.58, 0.9, slopeAmt).mul(0.65)))
      .mul(dirtRoadPreserve);

    // Dynamic weather snowfall coverage (branch-gated: 0 ALU when uSnowCoverage <= 0.002)
    const uSnow = getSharedSnowUniforms();
    const snowCovWeather = float(0.0).toVar();
    If(uSnow.uSnowCoverage.greaterThan(0.002), () => {
      const snowDriftField = orgMacro.mul(0.66).add(orgFine.mul(0.34));
      const elevFrost = clamp(wp.y.sub(0.8).mul(0.036), -0.05, 0.28);
      const effSnowCov = clamp(uSnow.uSnowCoverage.add(elevFrost.mul(uSnow.uSnowCoverage)), 0.0, 1.0);
      // Steep rocky cliffs shed snow more than gentle slopes/ledges, while roads keep subtle tracks until deeper snow
      const slopeResist = float(1.0).sub(smoothstep(0.36, 0.84, slopeAmt).mul(float(0.86).sub(effSnowCov.mul(0.28))));
      const roadPresence = clamp(vW1.y.add(vW1.z.mul(0.75)).add(vW2.y.mul(0.55)), 0.0, 1.0);
      const roadThresholdOffset = roadPresence.mul(0.16).mul(float(1.0).sub(effSnowCov.mul(0.55)));
      const snowThresh = float(1.0).sub(effSnowCov).add(roadThresholdOffset);
      const patch = smoothstep(snowThresh.sub(0.26), snowThresh.add(0.16), snowDriftField.mul(0.68).add(slopeResist.mul(0.46)));
      const aboveWater = smoothstep(-1.42, -0.78, wp.y);
      snowCovWeather.assign(
        clamp(patch.mul(slopeResist).mul(aboveWater).mul(smoothstep(0.0, 0.12, uSnow.uSnowCoverage)), 0.0, 0.95)
      );
    });
    const totalSnowCov = max(snowCov, snowCovWeather);

    const creviceMossMask = smoothstep(0.2, 0.52, slopeAmt)
      .mul(float(1.0).sub(smoothstep(0.54, 0.86, slopeAmt)))
      .mul(smoothstep(0.46, 0.78, orgMacro))
      .mul(clamp(uProcCurvatureMoss, 0.0, 1.2))
      .mul(float(1.0).sub(mSnowBand))
      .mul(dirtRoadPreserve);

    const grassPresence = clamp(
      vW0.x.add(vW1.x.mul(0.75)).add(vW2.z).sub(bankMask.mul(0.65)),
      0.0,
      1.0
    );
    const dirtOrBankPresence = clamp(
      vW0.y.add(vW1.z).add(vW2.y).add(bankMask.mul(0.95)),
      0.0,
      1.0
    );
    const sodEdgeActive = grassPresence.greaterThan(0.02).and(dirtOrBankPresence.greaterThan(0.02));

    // Precompute UVs and screen-space partial derivatives in uniform control flow
    // so branch-gated texture().grad(dx, dy) calls compile to textureSampleGrad in WGSL (100% legal inside non-uniform If blocks)
    const dUvWX = dFdx(uvW);
    const dUvWY = dFdy(uvW);
    const uvGrass = xformTerrainUvTsl(uvW, grassUv, grassRot);
    const dUvGrassX = dFdx(uvGrass);
    const dUvGrassY = dFdy(uvGrass);
    const uvRock = xformTerrainUvTsl(uvW, rockUv, rockRot);
    const dUvRockX = dFdx(uvRock);
    const dUvRockY = dFdy(uvRock);
    const uvRockTriX = xformTerrainUvTsl(vec2(wp.z, wp.y).mul(0.19), rockUv, rockRot);
    const dUvRockTriXX = dFdx(uvRockTriX);
    const dUvRockTriXY = dFdy(uvRockTriX);
    const uvRockTriZ = xformTerrainUvTsl(vec2(wp.x, wp.y).mul(0.19), rockUv, rockRot);
    const dUvRockTriZX = dFdx(uvRockTriZ);
    const dUvRockTriZY = dFdy(uvRockTriZ);
    const uvCobble = xformTerrainUvTsl(uvW, cobbleUv, pathRot);
    const dUvCobbleX = dFdx(uvCobble);
    const dUvCobbleY = dFdy(uvCobble);
    const uvDirt = xformTerrainUvTsl(uvW, pathUv, pathRot);
    const dUvDirtX = dFdx(uvDirt);
    const dUvDirtY = dFdy(uvDirt);

    // Branch-gated splat layer texture samples (typical pixel fetches 1-2 textures instead of 46!)
    const cGrass = vec3(0.28, 0.52, 0.22).toVar();
    const cGrassFineVar = vec3(0.28, 0.52, 0.22).toVar();
    const grassNeeded = vW0.x
      .greaterThan(0.002)
      .or(vW1.x.greaterThan(0.002))
      .or(vW2.z.greaterThan(0.002))
      .or(bankMask.greaterThan(0.01))
      .or(creviceMossMask.greaterThan(0.01))
      .or(sodEdgeActive);
    If(grassNeeded, () => {
      const gTint = mix(
        vec3(1.0),
        vec3(grassTint.r, grassTint.g, grassTint.b),
        float(grassTintStrength)
      );
      const cGrassMacro = texture(texGrass, uvGrass).grad(dUvGrassX, dUvGrassY).rgb;
      const grassUnderlay = float(0.84)
        .add(tuftNoise.mul(0.32))
        .mul(float(0.92).add(orgMacro.mul(0.16)));
      cGrassFineVar.assign(cGrassMacro);
      cGrass.assign(cGrassMacro.mul(gTint).mul(meadowVar).mul(grassUnderlay));
    });

    const cSand = vec3(0.45, 0.34, 0.24).toVar();
    const sandNeeded = vW0.y.greaterThan(0.002).or(bankMask.greaterThan(0.01));
    If(sandNeeded, () => {
      const cSandMacro = texture(atlas.sand, uvW).grad(dUvWX, dUvWY).rgb;
      const pebbleSpeck = smoothstep(0.7, 0.9, tuftNoise);
      const cSandRaw = cSandMacro.mul(float(0.9).add(orgFine.mul(0.2)));
      cSand.assign(
        mix(
          cSandRaw.mul(uDirtShoreCol.mul(1.42)),
          vec3(0.48, 0.44, 0.41),
          pebbleSpeck.mul(0.26)
        )
      );
    });

    const cRock = vec3(0.46, 0.46, 0.48).toVar();
    const rockNeeded = vW0.z.greaterThan(0.002).or(rockCov.greaterThan(0.005));
    If(rockNeeded, () => {
      const cRockFlat = texture(texRock, uvRock).grad(dUvRockX, dUvRockY).rgb;
      const cRockFinal = cRockFlat.toVar();
      If(slopeAmt.greaterThan(0.16), () => {
        const triWeightsRaw = pow(abs(wn).add(vec3(0.05)), vec3(4.2));
        const triWeights = triWeightsRaw.div(
          triWeightsRaw.x.add(triWeightsRaw.y).add(triWeightsRaw.z).add(0.0001)
        );
        const cRockTri = texture(texRock, uvRockTriX)
          .grad(dUvRockTriXX, dUvRockTriXY)
          .rgb.mul(triWeights.x)
          .add(cRockFlat.mul(triWeights.y))
          .add(texture(texRock, uvRockTriZ).grad(dUvRockTriZX, dUvRockTriZY).rgb.mul(triWeights.z));
        const rockWallMix = mix(cRockFlat, cRockTri, clamp(uProcTriplanarStrength, 0.0, 1.0));
        cRockFinal.assign(mix(cRockFlat, rockWallMix, smoothstep(0.18, 0.56, slopeAmt)));
      });
      const strata = float(0.9).add(sin(wp.y.mul(2.55).add(orgMacro.mul(4.8))).mul(0.19));
      cRock.assign(
        cRockFinal
          .mul(strata)
          .mul(float(1.0).add(mNoise.sub(0.5).mul(0.34).mul(uMtnRoughness)))
      );
    });

    const cSnow = vec3(0.93, 0.96, 1.0).toVar();
    If(vW0.w.greaterThan(0.002).or(totalSnowCov.greaterThan(0.005)), () => {
      cSnow.assign(
        texture(atlas.snow, uvW).grad(dUvWX, dUvWY).rgb.mul(float(0.96).add(orgFine.mul(0.08)))
      );
    });

    const cMoss = vec3(0.24, 0.42, 0.19).toVar();
    const mossNeeded = vW1.x
      .greaterThan(0.002)
      .or(bankMask.greaterThan(0.01))
      .or(creviceMossMask.greaterThan(0.005))
      .or(sodEdgeActive);
    If(mossNeeded, () => {
      const cMossRaw = texture(atlas.moss, uvW.mul(1.05))
        .grad(dUvWX.mul(1.05), dUvWY.mul(1.05))
        .rgb.mul(
          mix(
            vec3(1.0),
            vec3(mossTint.r, mossTint.g, mossTint.b),
            float(isToon ? 0.22 : 0.2)
          )
        );
      cMoss.assign(mix(cGrass.mul(0.89), cMossRaw, float(isToon ? 0.48 : 0.46)));
    });

    const cCobble = vec3(0.54, 0.52, 0.5).toVar();
    If(vW1.y.greaterThan(0.002), () => {
      cCobble.assign(texture(texPath, uvCobble).grad(dUvCobbleX, dUvCobbleY).rgb);
    });

    const cDirt = vec3(0.42, 0.31, 0.22).toVar();
    If(vW1.z.greaterThan(0.002), () => {
      const dFbm = orgMacro;
      const dFine = orgFine;
      const dPebbleGrain = smoothstep(0.66, 0.88, tuftNoise);
      const dCracked = smoothstep(0.12, 0.36, abs(dFine.sub(0.5)).mul(2.0));
      const dRocky = step(0.62, dFine).mul(0.6).add(dFbm.mul(0.4));
      const dPatchy = smoothstep(0.26, 0.74, dFbm);
      const dMixFactor = select(
        uDirtNoiseKind.lessThan(0.5),
        dFbm,
        select(
          uDirtNoiseKind.lessThan(1.5),
          dCracked,
          select(uDirtNoiseKind.lessThan(2.5), dRocky, dPatchy)
        )
      );
      const dContrasted = clamp(
        dMixFactor.sub(0.5).mul(float(0.6).add(uDirtNoiseContrast.mul(1.8))).add(0.5),
        0.0,
        1.0
      );
      const dCustomTint = mix(uDirtSecCol, uDirtHeroCol, dContrasted);
      const cDirtBase = texture(texDirt, uvDirt).grad(dUvDirtX, dUvDirtY).rgb;
      cDirt.assign(
        mix(
          mix(
            cDirtBase,
            cDirtBase.mul(vec3(1.18)).mul(dCustomTint),
            uDirtUseCustom
          ).mul(float(1.0).sub(uDirtDegrade.mul(0.24).mul(float(1.0).sub(dFbm)))),
          vec3(0.46, 0.42, 0.38),
          dPebbleGrain.mul(float(0.18).add(uDirtBumpStrength.mul(0.22)))
        )
      );
    });

    const cLeaves = vec3(0.38, 0.26, 0.14).toVar();
    If(vW2.x.greaterThan(0.002), () => {
      cLeaves.assign(
        texture(atlas.leavesFloor, uvW.mul(1.08))
          .grad(dUvWX.mul(1.08), dUvWY.mul(1.08))
          .rgb.mul(float(0.88).add(orgMacro.mul(0.24)))
      );
    });

    const cClumpyDirt = vec3(0.36, 0.25, 0.17).toVar();
    const clumpyNeeded = vW2.y.greaterThan(0.002).or(bankMask.greaterThan(0.01)).or(sodEdgeActive);
    If(clumpyNeeded, () => {
      const uvClump = uvDirt.mul(1.05);
      cClumpyDirt.assign(
        texture(atlas.clumpyDirt, uvClump)
          .grad(dUvDirtX.mul(1.05), dUvDirtY.mul(1.05))
          .rgb.mul(float(0.86).add(orgFine.mul(0.26)))
      );
    });

    const cTallGrassPatch = mix(
      cGrass.mul(0.9),
      cGrassFineVar.mul(uTallGrassPatchCol).mul(float(0.9).add(tuftNoise.mul(0.28))),
      0.78
    );

    const hGrass = float(0.55).add(orgFine.mul(0.35));
    const hSand = float(0.42).add(orgMacro.mul(0.28));
    const hRock = float(0.58).add(orgMacro.mul(0.32));
    const hDirt = float(0.48).add(orgFine.mul(0.3));

    const w0x = select(vW0.x.greaterThan(0.01), edgeJitter.mul(0.65).add(hGrass.sub(0.5).mul(0.18)), 0.0);
    const w0y = select(vW0.y.greaterThan(0.01), edgeJitter.mul(-0.68).add(hSand.sub(0.5).mul(0.18)), 0.0);
    const w0z = select(vW0.z.greaterThan(0.01), edgeJitter.mul(0.55).add(hRock.sub(0.5).mul(0.2)), 0.0);
    const w0w = select(vW0.w.greaterThan(0.01), edgeJitter.mul(0.5), 0.0);
    const w1x = select(vW1.x.greaterThan(0.01), edgeJitter.mul(0.58), 0.0);
    const w1y = select(vW1.y.greaterThan(0.01), edgeJitter.mul(-0.45), 0.0);
    const w1z = select(vW1.z.greaterThan(0.01), edgeJitter.mul(-0.62).add(hDirt.sub(0.5).mul(0.18)), 0.0);
    const w2x = select(vW2.x.greaterThan(0.01), edgeJitter.mul(0.54), 0.0);
    const w2y = select(vW2.y.greaterThan(0.01), edgeJitter.mul(-0.52), 0.0);
    const w2z = select(vW2.z.greaterThan(0.01), edgeJitter.mul(0.6), 0.0);

    const w0Raw = max(vec4(0.0), vW0.add(vec4(w0x, w0y, w0z, w0w)));
    const w1Raw = max(vec3(0.0), vW1.add(vec3(w1x, w1y, w1z)));
    const w2Raw = max(vec3(0.0), vW2.add(vec3(w2x, w2y, w2z)));

    // Crisp quadratic height-modulated weights (0 transcendental pow() calls, clean sharp grass/dirt transitions)
    const w0 = w0Raw.mul(w0Raw).mul(step(0.002, vW0));
    const w1 = w1Raw.mul(w1Raw).mul(step(0.002, vW1));
    const w2 = w2Raw.mul(w2Raw).mul(step(0.002, vW2));
    const sumW = w0.x
      .add(w0.y)
      .add(w0.z)
      .add(w0.w)
      .add(w1.x)
      .add(w1.y)
      .add(w1.z)
      .add(w2.x)
      .add(w2.y)
      .add(w2.z)
      .add(0.0001);

    const texCol = cGrass
      .mul(w0.x)
      .add(cSand.mul(w0.y))
      .add(cRock.mul(w0.z))
      .add(cSnow.mul(w0.w))
      .add(cMoss.mul(w1.x))
      .add(cCobble.mul(w1.y))
      .add(cDirt.mul(w1.z))
      .add(cLeaves.mul(w2.x))
      .add(cClumpyDirt.mul(w2.y))
      .add(cTallGrassPatch.mul(w2.z))
      .div(sumW)
      .toVar();

    // River & lake banks (only evaluated near shoreline band)
    If(bankMask.greaterThan(0.005), () => {
      const paintedSandRatio = smoothstep(0.08, 0.42, vW0.y);
      const chocolateLoam = mix(cClumpyDirt.mul(0.84), cSand.mul(0.95), 0.55);
      const naturalBankCol = mix(
        mix(cMoss.mul(0.84), chocolateLoam, float(0.42).add(orgFine.mul(0.32))),
        mix(cSand, chocolateLoam, float(0.38).add(orgFine.mul(0.24))),
        paintedSandRatio
      );
      texCol.assign(mix(texCol, naturalBankCol, bankMask.mul(mix(0.46, 0.68, paintedSandRatio))));
    });

    // --- ORGANIC CURVED GRASS-TO-DIRT UNDERLAYER & CREEK-BANK SOD LIP TRANSITION (branch-gated to boundaries only!) ---
    If(sodEdgeActive.and(uUnderlayerContrast.greaterThan(0.01)), () => {
      const turfMacroCurve = orgMacro.sub(0.5).mul(0.46);
      const turfFineClump = tNoise2DTsl(wpXZ.mul(1.85).add(vec2(orgMacro.mul(1.4), orgFine.mul(1.2)))).sub(0.5).mul(0.24);
      const turfMicroRoot = tuftNoise.sub(0.5).mul(0.14);
      const turfOrganicWarp = turfMacroCurve.add(turfFineClump).add(turfMicroRoot);
      const grassBoundaryField = grassPresence.sub(dirtOrBankPresence.mul(0.85)).add(turfOrganicWarp);

      const sodLipMask = smoothstep(-0.04, 0.11, grassBoundaryField)
        .mul(float(1.0).sub(smoothstep(0.14, 0.38, grassBoundaryField)))
        .mul(smoothstep(0.06, 0.26, dirtOrBankPresence))
        .mul(clamp(uUnderlayerContrast, 0.0, 1.5));
      const sodBevelHighlight = float(0.86)
        .add(smoothstep(0.02, 0.16, grassBoundaryField).mul(0.28))
        .add(turfMicroRoot.mul(0.5));
      const fibrousSodCol = mix(
        cGrass.mul(vec3(0.76, 0.88, 0.64)),
        mix(cMoss.mul(0.82), cClumpyDirt.mul(0.95), smoothstep(0.5, 0.85, turfFineClump.add(0.5))),
        tuftNoise
      ).mul(sodBevelHighlight);
      texCol.assign(mix(texCol, fibrousSodCol, clamp(sodLipMask.mul(0.86), 0.0, 0.92)));

      const undercutShadowMask = smoothstep(-0.36, -0.1, grassBoundaryField)
        .mul(float(1.0).sub(smoothstep(-0.06, 0.06, grassBoundaryField)))
        .mul(smoothstep(0.06, 0.28, grassPresence))
        .mul(clamp(uUnderlayerContrast, 0.0, 1.5));
      const darkUndercutSoil = mix(
        vec3(0.17, 0.11, 0.07),
        mix(uDirtShoreCol.mul(0.48), cClumpyDirt.mul(0.45), 0.5),
        tuftNoise
      );
      texCol.assign(
        mix(
          texCol,
          mix(texCol.mul(0.44), darkUndercutSoil, 0.68),
          clamp(undercutShadowMask.mul(float(0.76).add(slopeAmt.mul(0.48))), 0.0, 0.88)
        )
      );
    });

    // --- PROCEDURAL DIRT & TRAIL WATER PUDDLES (branch-gated to flat dirt/trail pixels only!) ---
    const dirtActiveMask = clamp(
      w1.z.add(w2.y).add(w0.y.mul(0.65)).div(sumW),
      0.0,
      1.0
    )
      .mul(float(1.0).sub(smoothstep(0.16, 0.38, slopeAmt)))
      .mul(step(-1.45, wp.y))
      .mul(float(1.0).sub(snowCovWeather));
    If(dirtActiveMask.greaterThan(0.02).and(uDirtPuddleDensity.greaterThan(0.01)), () => {
      const puddleUv = wpXZ.mul(float(0.26).div(uDirtPuddleScale));
      const puddleNoise = tNoise2DTsl(puddleUv.add(vec2(19.4, 7.8)))
        .mul(0.72)
        .add(orgFine.mul(0.28));
      const puddleThresh = clamp(float(0.76).sub(uDirtPuddleDensity.mul(0.24)), 0.38, 0.85);
      const puddleWetRim = smoothstep(puddleThresh.sub(0.11), puddleThresh.add(0.02), puddleNoise).mul(dirtActiveMask);
      const puddleWaterCore = smoothstep(puddleThresh, puddleThresh.add(0.045), puddleNoise).mul(dirtActiveMask);
      texCol.assign(mix(texCol, texCol.mul(0.54), puddleWetRim.mul(0.68)));
      const viewDir = normalize(cameraPosition.sub(wp));
      const puddleFresnel = clamp(pow(float(1.0).sub(clamp(dot(wn, viewDir), 0.0, 1.0)), 2.6), 0.18, 0.88);
      const puddleRipple = sin(wp.x.mul(6.5).add(wp.z.mul(5.2)).add(uTime.mul(2.4))).mul(0.04);
      const puddleSkyCol = vec3(0.44, 0.58, 0.72).add(vec3(puddleRipple));
      const puddleCol = mix(texCol.mul(0.38), puddleSkyCol, puddleFresnel.mul(0.76));
      texCol.assign(mix(texCol, puddleCol, puddleWaterCore.mul(0.86)));
    });

    texCol.assign(mix(texCol, cRock, rockCov.mul(isToon ? 0.86 : 0.9)));
    texCol.assign(mix(texCol, cMoss.mul(0.92), clamp(creviceMossMask.mul(0.58), 0.0, 0.65)));
    texCol.assign(mix(texCol, cSnow, totalSnowCov.mul(0.92)));

    const meadowCov = clamp(w0.x.add(w1.x.mul(0.85)).add(w2.z).div(sumW), 0.0, 1.0)
      .mul(float(1.0).sub(rockCov))
      .mul(float(1.0).sub(totalSnowCov));
    If(meadowCov.greaterThan(0.05), () => {
      const wDirT = normalize(vec2(0.84, 0.54));
      const wSpeedT = float(0.85).add(uWind.mul(0.95));
      const wUvT = wpXZ.mul(0.052).sub(wDirT.mul(uTime.mul(wSpeedT).mul(0.62)));
      const distantWave = smoothstep(0.32, 0.84, tNoise2DTsl(wUvT));
      texCol.addAssign(
        vec3(0.055, 0.075, 0.015).mul(distantWave).mul(meadowCov).mul(clamp(uWind.mul(0.7).add(0.35), 0.25, 1.2))
      );
    });

    // Zero-hash micro-cavity & tactile contrast (physical close-up normal relief handled by branch-gated mat.normalNode)
    const microCavity = float(1.0).sub(
      clamp(float(0.48).sub(orgMacro).mul(0.32).mul(rockCov).mul(uTerrainDetailLevel), 0.0, 0.22)
    );
    const microDetail = float(0.96)
      .add(orgFine.sub(0.5).mul(0.11))
      .add(tuftNoise.sub(0.5).mul(mix(float(0.06), float(0.12), rockCov)));
    texCol.mulAssign(microDetail.mul(microCavity));

    const vWeather0 = attribute('aWeather0', 'vec4');
    const vWeather1 = attribute('aWeather1', 'float');
    const weatherSum = vWeather0.x.add(vWeather0.y).add(vWeather0.z).add(vWeather0.w).add(vWeather1);
    If(weatherSum.greaterThan(0.005), () => {
      const chipFromCrack = vWeather0.y.mul(0.55);
      const mudWet = vWeather0.w.mul(0.32);
      texCol.assign(
        applyDegradeLayersTsl(
          texCol,
          vWeather0.x,
          vWeather0.y,
          chipFromCrack,
          vWeather0.z,
          vWeather0.w,
          vWeather1,
          float(0.0),
          float(0.0),
          mudWet
        )
      );
    });

    const wet = float(1.0).sub(smoothstep(-1.72, float(-1.12).add(edgeJitter.mul(0.25)), wp.y));
    texCol.assign(mix(texCol, texCol.mul(isToon ? 0.64 : 0.6), wet.mul(isToon ? 0.52 : 0.58)));
    const submerged = float(1.0).sub(smoothstep(-2.08, -1.52, wp.y));
    texCol.assign(mix(texCol, vec3(0.11, 0.28, 0.58), submerged.mul(0.78)));

    const vColorAttr = attribute('color', 'vec3');
    const otherLandMask = smoothstep(0.25, 0.75, vColorAttr.r)
      .mul(uGrayOtherLand)
      .mul(float(1.0).sub(uWorldMapMode));
    const grayLandTone = vec3(0.41, 0.44, 0.49)
      .mul(float(0.88).add(clamp(wp.y.mul(0.025), 0.0, 0.14)))
      .mul(float(0.92).add(clamp(wn.y, 0.0, 1.0).mul(0.08)));
    texCol.assign(mix(texCol, grayLandTone, otherLandMask));

    const worldMapShaded = vColorAttr.mul(float(0.93).add(clamp(wn.y, 0.0, 1.0).mul(0.08)));
    texCol.assign(mix(texCol, worldMapShaded, uWorldMapMode));

    // Gentle drifting world-space cloud shadows across open sunlit terrain
    texCol.mulAssign(createDriftingCloudShadowNode(wpXZ));

    // Live X-Ray Mountain Cave Carver topographic elevation contour rings (gated so 0 ALU outside cave mode)
    If(uCaveXRayMode.greaterThan(0.5), () => {
      const elevMask = smoothstep(1.65, 3.4, wp.y);
      const contourBand = smoothstep(0.84, 0.98, abs(sin(wp.y.mul(Math.PI * 1.35)))).mul(elevMask);
      const gridBand = max(
        smoothstep(0.955, 0.995, abs(sin(wp.x.mul(Math.PI * 0.45)))),
        smoothstep(0.955, 0.995, abs(sin(wp.z.mul(Math.PI * 0.45))))
      ).mul(elevMask);
      texCol.assign(
        mix(
          texCol,
          vec3(0.24, 0.82, 1.0),
          clamp(contourBand.mul(0.45).add(gridBand.mul(0.16)), 0.0, 0.55)
        )
      );
    });

    return vec4(texCol.mul(isToon ? 1.09 : 1.12), float(1.0));
  })();

  const mat = new MeshStandardNodeMaterial({
    vertexColors: true,
    roughness: customGrass
      ? THREE.MathUtils.clamp(customGrass.settings.roughness ?? 0.84, 0.08, 1.0)
      : isToon || style === 'softFantasy'
      ? 0.9
      : 0.84,
    metalness: 0.02,
    flatShading: false,
  });
  mat.colorNode = terrainColorNode;
  // Branch-gated close-up physical micro-normal perturbation (0..22m only; distant terrain pays 0 noise hashes)
  mat.normalNode = Fn(() => {
    const wp = positionWorld;
    const wn = normalize(normalWorld);
    const camDist = length(cameraPosition.sub(wp));
    const closeFade = float(1.0).sub(smoothstep(5.0, 22.0, camDist)).mul(uTerrainDetailLevel).mul(uProcMicroNormal);
    const perturbedWorld = wn.toVar();
    If(closeFade.greaterThan(0.01), () => {
      const wpXZ = vec2(wp.x, wp.z);
      const slopeAmt = clamp(float(1.0).sub(abs(wn.y)), 0.0, 1.0);
      const nFreq = mix(float(2.4), float(4.8), slopeAmt);
      const baseSample = tNoise2DTsl(wpXZ.mul(nFreq).add(vec2(wp.y.mul(1.6), wp.y.mul(-1.2))));
      const dxSample = tNoise2DTsl(wpXZ.add(vec2(0.09, 0.0)).mul(nFreq).add(vec2(wp.y.mul(1.6), wp.y.mul(-1.2)))).sub(baseSample);
      const dzSample = tNoise2DTsl(wpXZ.add(vec2(0.0, 0.09)).mul(nFreq).add(vec2(wp.y.mul(1.6), wp.y.mul(-1.2)))).sub(baseSample);
      const strength = mix(float(0.38), float(0.95), slopeAmt).mul(closeFade);
      perturbedWorld.assign(normalize(wn.add(vec3(dxSample.negate().mul(strength), 0.0, dzSample.negate().mul(strength)))));
    });
    return transformNormalToView(perturbedWorld);
  })();
  mat.roughnessNode = Fn(() => {
    const vW0 = attribute('aW0', 'vec4');
    const vW1 = attribute('aW1', 'vec3');
    const vW2 = attribute('aW2', 'vec3');
    const wp = positionWorld;
    const wn = normalize(normalWorld);
    const vWeather0 = attribute('aWeather0', 'vec4');
    const vWeather1 = attribute('aWeather1', 'float');
    const finalRough = materialRoughness.toVar();
    const weatherSum = vWeather0.x.add(vWeather0.y).add(vWeather0.z).add(vWeather0.w).add(vWeather1);
    If(weatherSum.greaterThan(0.005), () => {
      finalRough.assign(
        applyDegradeRoughnessTsl(
          materialRoughness,
          vWeather0.x,
          vWeather0.y,
          vWeather0.y.mul(0.55),
          vWeather0.z,
          vWeather0.w,
          vWeather1,
          float(0.0),
          float(0.0),
          vWeather0.w.mul(0.32)
        )
      );
    });

    const slopeAmt = clamp(float(1.0).sub(abs(wn.y)), 0.0, 1.0);
    const dirtActive = clamp(vW1.z.add(vW2.y).add(vW0.y.mul(0.65)), 0.0, 1.0)
      .mul(float(1.0).sub(smoothstep(0.16, 0.38, slopeAmt)))
      .mul(step(-1.45, wp.y));
    If(dirtActive.greaterThan(0.02).and(uDirtPuddleDensity.greaterThan(0.01)), () => {
      const wpXZ = vec2(wp.x, wp.z);
      const puddleUv = wpXZ.mul(float(0.26).div(uDirtPuddleScale));
      const puddleNoise = tNoise2DTsl(puddleUv.add(vec2(19.4, 7.8)))
        .mul(0.72)
        .add(tNoise2DTsl(wpXZ.mul(0.74).add(vec2(11.3, 4.7))).mul(0.28));
      const puddleThresh = clamp(float(0.76).sub(uDirtPuddleDensity.mul(0.24)), 0.38, 0.85);
      const puddleMask = smoothstep(puddleThresh, puddleThresh.add(0.045), puddleNoise).mul(dirtActive);
      finalRough.assign(mix(finalRough, float(0.07), puddleMask));
    });
    const uSnowRough = getSharedSnowUniforms();
    If(uSnowRough.uSnowCoverage.greaterThan(0.002), () => {
      const upFlat = float(1.0).sub(smoothstep(0.36, 0.84, slopeAmt));
      const aboveWaterRough = smoothstep(-1.42, -0.78, wp.y);
      finalRough.assign(mix(finalRough, float(0.84), uSnowRough.uSnowCoverage.mul(upFlat).mul(aboveWaterRough)));
    });
    return finalRough;
  })();
  attachBotwPainterlyShader(mat, { rimStrengthScale: 0.42, shadowLiftScale: 0.85, skipWorldSnow: true });
  return {
    material: mat,
    updateMountainUniforms: (cfg?: MountainProfileConfig) => {
      const m = cfg ?? createDefaultMountainConfig();
      uMtnRockH.value = m.rockStartHeight;
      uMtnSnowH.value = m.snowStartHeight;
      uMtnBandSoftness.value = Math.max(0.18, m.bandTransition * 3.8);
      uMtnNoiseScale.value = m.noiseScale;
      uMtnNoiseMode.value = resolveMountainNoiseIndex(m.noiseType);
      uMtnRoughness.value = m.roughness;
      uMtnRandomness.value = m.randomness;
    },
    updateProceduralUniforms: (cfg?: ProceduralTerrainConfig) => {
      const p = cfg ?? createDefaultProceduralConfig();
      uProcCliffThreshold.value = p.cliffSlopeThreshold;
      uProcAutoSlopeBlend.value = p.autoSlopeBlend;
      uProcTriplanarStrength.value = p.triplanarStrength;
      uProcMicroNormal.value = p.microNormalStrength;
      uProcCurvatureMoss.value = p.curvatureMoss;
    },
    updateTerrainQualityUniforms: (tier: TerrainQualityTier) => {
      uTerrainDetailLevel.value = resolveTerrainQualityThresholds(tier).detailLevel;
    },
    updateDirtUniforms: (cfg?: DirtAndRoadConfig) => {
      const dc = cfg ?? createDefaultDirtAndRoadConfig();
      uDirtHeroCol.value.set(dc.heroColor);
      uDirtSecCol.value.set(dc.secondaryColor);
      uDirtShoreCol.value.set(dc.shoreEarthColor ?? '#5C3E2B');
      uDirtUseCustom.value = 1;
      uDirtNoiseKind.value = resolveDirtNoiseIndex(dc.noiseKind);
      uDirtNoiseContrast.value = dc.noiseContrast;
      uDirtBumpStrength.value = dc.bumpStrength;
      uDirtDegrade.value = dc.degradeAmount;
      uDirtPuddleDensity.value = dc.puddleDensity ?? 0.48;
      uDirtPuddleScale.value = Math.max(0.35, dc.puddleScale ?? 1.0);
    },
    updateUnderlayerUniforms: (contrast?: number) => {
      uUnderlayerContrast.value = contrast ?? 0.92;
    },
    setCaveXRayMode: (enabled: boolean) => {
      uCaveXRayMode.value = enabled ? 1 : 0;
    },
    updateWorldMapUniforms: (ctx?: WorldMapRenderContext) => {
      uWorldMapMode.value = ctx?.mode === 'worldMap' ? 1 : 0;
      uGrayOtherLand.value =
        ctx?.mode === 'land' && ctx.worldMap && (ctx.activeRegionCode ?? 0) > 0 ? 1 : 0;
    },
    updateTallGrassColor: (hex?: string) => {
      uTallGrassPatchCol.value.set(hex || '#76BD44');
    },
  };
}

export function packFloatRgbaToHalfFloat(src: Float32Array, dst: Uint16Array): void {
  const len = src.length;
  for (let i = 0; i < len; i += 4) {
    const h = THREE.DataUtils.toHalfFloat(src[i]);
    dst[i] = h;
    dst[i + 1] = h;
    dst[i + 2] = h;
    dst[i + 3] = 15360; // 1.0 in IEEE 754 binary16
  }
}

export function populateWaterDepthTexture(
  terrain: TerrainData,
  data: Float32Array,
  size: number,
  brushArea?: { x: number; z: number; radius: number },
  halfData?: Uint16Array
): void {
  const worldRadius = getTerrainRadius(terrain);
  const worldDiameter = worldRadius * 2;
  const maxIdx = size - 1;
  let rStart = 0;
  let rEnd = maxIdx;
  let cStart = 0;
  let cEnd = maxIdx;

  if (brushArea) {
    const pad = brushArea.radius + 8.0;
    cStart = Math.max(0, Math.floor(((brushArea.x - pad + worldRadius) / worldDiameter) * maxIdx));
    cEnd = Math.min(maxIdx, Math.ceil(((brushArea.x + pad + worldRadius) / worldDiameter) * maxIdx));
    rStart = Math.max(0, Math.floor(((brushArea.z - pad + worldRadius) / worldDiameter) * maxIdx));
    rEnd = Math.min(maxIdx, Math.ceil(((brushArea.z + pad + worldRadius) / worldDiameter) * maxIdx));
  }

  for (let row = rStart; row <= rEnd; row++) {
    const wz = -worldRadius + (row / maxIdx) * worldDiameter;
    const rowOff = row * size;
    for (let col = cStart; col <= cEnd; col++) {
      const wx = -worldRadius + (col / maxIdx) * worldDiameter;
      const idx = (rowOff + col) * 4;
      const h = sampleTerrainHeight(terrain, wx, wz);
      data[idx] = h;
      data[idx + 1] = h;
      data[idx + 2] = h;
      data[idx + 3] = 1.0;
      if (halfData) {
        const hh = THREE.DataUtils.toHalfFloat(h);
        halfData[idx] = hh;
        halfData[idx + 1] = hh;
        halfData[idx + 2] = hh;
        halfData[idx + 3] = 15360;
      }
    }
  }
}

