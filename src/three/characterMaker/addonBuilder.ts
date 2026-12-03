import * as THREE from 'three';
import type { CharacterMakerDoc } from '../../types/maker';
import type { ResolvedCharacterExtras } from './types';

/** Builds optional bone-mounted eyewear, headwear & back/shoulder game gear */
export function buildLayeredAddons(
  doc: CharacterMakerDoc,
  ext: ResolvedCharacterExtras,
  headB: THREE.Bone,
  chestB: THREE.Bone,
  neckB: THREE.Bone,
  crownLocalY: number,
  headCenterY: number,
  baseHeadDepthZ: number,
  attachFromSkullInterior: (
    skullInteriorOrigin: THREE.Vector3,
    outwardDir: THREE.Vector3,
    fallbackExteriorOrigin: THREE.Vector3,
    object: THREE.Object3D,
    surfaceBias?: number,
    normalBlendForward?: number
  ) => void
): void {
  const addons = ext.addons;

  // 1. Eyewear
  if (addons.eyewear !== 'none') {
    const ew = new THREE.Group();
    ew.name = 'CharAddon_Eyewear';
    ew.scale.setScalar(addons.eyewearScale);
    const frameMat = new THREE.MeshStandardMaterial({
      color: addons.eyewearColor,
      roughness: 0.35,
      metalness: 0.45,
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: addons.eyewearLensColor,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: addons.eyewear === 'cyberVisor' ? 0.86 : 0.58,
      emissive: addons.eyewear === 'cyberVisor' ? new THREE.Color(addons.eyewearLensColor) : new THREE.Color('#000000'),
      emissiveIntensity: addons.eyewear === 'cyberVisor' ? 0.45 : 0,
    });

    const sp = Math.max(0.036, doc.eyeSpacing);
    const rad = Math.max(0.026, doc.eyeSize * 1.15);

    if (addons.eyewear === 'roundGlasses' || addons.eyewear === 'goggles') {
      const tubeR = addons.eyewear === 'goggles' ? rad * 0.28 : 0.0055;
      ([-1, 1] as const).forEach((s) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, tubeR, 10, 22), frameMat);
        ring.position.x = s * sp;
        const lens = new THREE.Mesh(new THREE.CircleGeometry(rad * 0.94, 18), lensMat);
        lens.position.set(s * sp, 0, 0.002);
        ew.add(ring, lens);
      });
      const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, Math.max(0.01, (sp - rad) * 2.1), 8), frameMat);
      bridge.rotation.z = Math.PI * 0.5;
      ew.add(bridge);
    } else if (addons.eyewear === 'cyberVisor') {
      const visorGeo = new THREE.CylinderGeometry(sp * 1.65, sp * 1.65, rad * 1.45, 24, 1, true, -0.78, 1.56);
      const visor = new THREE.Mesh(visorGeo, lensMat);
      visor.position.z = -sp * 1.52;
      const topTrim = new THREE.Mesh(
        new THREE.CylinderGeometry(sp * 1.68, sp * 1.68, 0.012, 24, 1, true, -0.82, 1.64),
        frameMat
      );
      topTrim.position.set(0, rad * 0.72, -sp * 1.52);
      ew.add(visor, topTrim);
    } else if (addons.eyewear === 'monocle') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad * 1.05, 0.0055, 10, 22), frameMat);
      ring.position.x = sp;
      const lens = new THREE.Mesh(new THREE.CircleGeometry(rad * 0.98, 18), lensMat);
      lens.position.set(sp, 0, 0.002);
      ew.add(ring, lens);
    }

    const eyeY = headCenterY + doc.eyeHeight + addons.eyewearOffsetY;
    const origin = new THREE.Vector3(0, eyeY, doc.headForwardTilt);
    const fallback = new THREE.Vector3(0, eyeY, baseHeadDepthZ + 0.035);
    attachFromSkullInterior(origin, new THREE.Vector3(0, 0, 1), fallback, ew, 0.018 + addons.eyewearOffsetZ, 0.85);
  }

  // 2. HeadGear
  if (addons.headGear !== 'none') {
    const hg = new THREE.Group();
    hg.name = 'CharAddon_HeadGear';
    hg.position.set(0, crownLocalY + addons.headGearOffsetY, 0);
    hg.rotation.x = THREE.MathUtils.degToRad(addons.headGearRotX);
    hg.scale.setScalar(addons.headGearScale);
    const primMat = new THREE.MeshStandardMaterial({ color: addons.headGearColor, roughness: 0.55 });
    const accMat = new THREE.MeshStandardMaterial({
      color: addons.headGearAccentColor,
      roughness: 0.3,
      metalness: addons.headGear === 'crown' || addons.headGear === 'halo' ? 0.65 : 0.1,
      emissive: addons.headGear === 'halo' ? new THREE.Color(addons.headGearAccentColor) : new THREE.Color('#000000'),
      emissiveIntensity: addons.headGear === 'halo' ? 0.7 : 0,
    });
    const r = Math.max(0.11, doc.head.midRadius);

    if (addons.headGear === 'adventurerCap') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), primMat);
      dome.position.y = -r * 0.32;
      dome.castShadow = true;
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.98, r * 1.06, 0.018, 18, 1, false, -0.95, 1.9), accMat);
      brim.position.set(0, -r * 0.24, r * 0.52);
      brim.rotation.x = 0.14;
      hg.add(dome, brim);
    } else if (addons.headGear === 'wizardHat') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.75, r * 1.85, 0.022, 22), primMat);
      brim.position.y = -r * 0.18;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.04, r * 1.08, 0.045, 18), accMat);
      band.position.y = -r * 0.14;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 1.06, 0.34, 18), primMat);
      cone.position.set(0, r * 0.55, -0.02);
      cone.rotation.x = -0.15;
      cone.castShadow = true;
      hg.add(brim, band, cone);
    } else if (addons.headGear === 'crown') {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.78, r * 0.72, 0.06, 16, 1, true), accMat);
      band.material.side = THREE.DoubleSide;
      band.position.y = -r * 0.04;
      hg.add(band);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const prong = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.075, 5), accMat);
        prong.position.set(Math.sin(a) * r * 0.75, r * 0.18, Math.cos(a) * r * 0.75);
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.014, 0), primMat);
        gem.position.set(Math.sin(a) * r * 0.78, -r * 0.02, Math.cos(a) * r * 0.78);
        hg.add(prong, gem);
      }
    } else if (addons.headGear === 'halo') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.92, 0.016, 10, 28), accMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = r * 0.55;
      hg.add(ring);
    } else if (addons.headGear === 'flowerCrown') {
      const vine = new THREE.Mesh(new THREE.TorusGeometry(r * 1.02, 0.014, 8, 26), new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.75 }));
      vine.rotation.x = Math.PI * 0.5;
      vine.position.y = -r * 0.12;
      hg.add(vine);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const blossom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.028, 0), i % 2 === 0 ? primMat : accMat);
        blossom.position.set(Math.sin(a) * r * 1.04, -r * 0.11, Math.cos(a) * r * 1.04);
        hg.add(blossom);
      }
    }
    headB.add(hg);
  }

  // 3. BodyGear
  if (addons.bodyGear !== 'none') {
    const bg = new THREE.Group();
    bg.name = 'CharAddon_BodyGear';
    bg.scale.setScalar(addons.bodyGearScale);
    const primMat = new THREE.MeshStandardMaterial({ color: addons.bodyGearColor, roughness: 0.65 });
    const accMat = new THREE.MeshStandardMaterial({ color: addons.bodyGearAccentColor, roughness: 0.45 });
    const torsoZ = -doc.torso.midRadius * (doc.torso.squashZ ?? 0.88) - 0.04;
    const torsoTopY = doc.torso.length * 0.72;

    if (addons.bodyGear === 'backpack') {
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.13, 2, 2, 2), primMat);
      pack.position.set(0, doc.torso.length * 0.42, torsoZ - 0.04);
      pack.castShadow = true;
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.08, 0.145), accMat);
      flap.position.set(0, doc.torso.length * 0.54, torsoZ - 0.04);
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.26, 12), accMat);
      roll.rotation.z = Math.PI * 0.5;
      roll.position.set(0, doc.torso.length * 0.62, torsoZ - 0.04);
      bg.add(pack, flap, roll);
      chestB.add(bg);
    } else if (addons.bodyGear === 'quiver') {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.34, 12), primMat);
      tube.position.set(0.04, doc.torso.length * 0.48, torsoZ - 0.03);
      tube.rotation.z = -0.35;
      tube.castShadow = true;
      bg.add(tube);
      for (let i = -1; i <= 1; i++) {
        const fletch = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.07, 5), accMat);
        fletch.position.set(0.04 + i * 0.025 + 0.06, doc.torso.length * 0.68, torsoZ - 0.03);
        fletch.rotation.z = -0.35;
        bg.add(fletch);
      }
      chestB.add(bg);
    } else if (addons.bodyGear === 'cape') {
      const capeGeo = new THREE.CylinderGeometry(0.16, 0.28, doc.torso.length + doc.belly.length + 0.18, 12, 1, true, Math.PI * 0.62, Math.PI * 0.76);
      const capeMat = new THREE.MeshStandardMaterial({ color: addons.bodyGearColor, roughness: 0.75, side: THREE.DoubleSide });
      const cape = new THREE.Mesh(capeGeo, capeMat);
      cape.position.set(0, torsoTopY * 0.36, -0.02);
      cape.castShadow = true;
      const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), accMat);
      clasp.position.set(0, torsoTopY * 0.94, doc.torso.midRadius * 0.78);
      bg.add(cape, clasp);
      chestB.add(bg);
    } else if (addons.bodyGear === 'scarf') {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(doc.neck.startRadius * 1.45, 0.038, 10, 20), primMat);
      collar.rotation.x = Math.PI * 0.5;
      collar.position.set(0, 0.02, 0);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.24, 0.024), accMat);
      tail.position.set(doc.neck.startRadius * 0.9, -0.1, doc.neck.startRadius * 0.95);
      tail.rotation.set(-0.18, 0, -0.12);
      bg.add(collar, tail);
      neckB.add(bg);
    } else if (addons.bodyGear === 'pauldrons') {
      ([-1, 1] as const).forEach((s) => {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), primMat);
        dome.position.set(s * doc.shoulderWidth, doc.torso.length * 0.68 + ext.shoulderHeightOffset, 0);
        dome.rotation.z = -s * 0.35;
        dome.castShadow = true;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.012, 8, 18), accMat);
        rim.rotation.x = Math.PI * 0.5;
        rim.position.copy(dome.position);
        rim.rotation.z = dome.rotation.z;
        bg.add(dome, rim);
      });
      chestB.add(bg);
    }
  }
}

