import type { CharacterMakerDoc } from '../../../../types/maker';
import React from 'react';
import {
  Eye,
  X,
} from 'lucide-react';
import {
  BEAK_PRESET_OPTIONS,
  getBeakPresetDefaults,
  resolveCharacterExtras,
} from '../../../../three/characterMakerBuilder';
import type {
  CharacterBeakStyle,
  CharacterEyebrowSculptConfig,
  CharacterEyebrowSideConfig,
  CharacterEyeSculptConfig,
  CharacterEyeSideConfig,
  CharacterMouthSculptConfig,
  CharacterMouthSideConfig,
} from '../../../../types/maker';
import type { ResolvedCharacterExtras } from '../../../../three/characterMakerBuilder';
import { PUPIL_OPTIONS, BROW_EXPR_OPTIONS, MOUTH_OPTIONS, NOSE_OPTIONS, NOSTRIL_STYLE_OPTIONS, TEETH_OPTIONS } from '../constants';
import { isOpenMouthStyle } from '../helpers';
import {
  renderSideSelector,
  type ColorRowRenderer,
  type DocUpdater,
  type SliderRowRenderer,
} from '../uiControls';

export interface EyesFaceTabProps {
  doc: CharacterMakerDoc;
  ext: ResolvedCharacterExtras;
  updateDoc: DocUpdater;
  renderSliderRow: SliderRowRenderer;
  renderColorRow: ColorRowRenderer;
  renderBrowRidgeToolSection: () => React.ReactNode;
  eyeEditSide: 'both' | 'left' | 'right';
  setEyeEditSide: React.Dispatch<React.SetStateAction<'both' | 'left' | 'right'>>;
  eyebrowEditSide: 'both' | 'left' | 'right';
  setEyebrowEditSide: React.Dispatch<React.SetStateAction<'both' | 'left' | 'right'>>;
  mouthEditSide: 'both' | 'left' | 'right';
  setMouthEditSide: React.Dispatch<React.SetStateAction<'both' | 'left' | 'right'>>;
  triggerManualBlink: () => void;
}

export const EyesFaceTab: React.FC<EyesFaceTabProps> = ({
  doc,
  ext,
  updateDoc,
  renderSliderRow,
  renderColorRow,
  renderBrowRidgeToolSection,
  eyeEditSide,
  setEyeEditSide,
  eyebrowEditSide,
  setEyebrowEditSide,
  mouthEditSide,
  setMouthEditSide,
  triggerManualBlink,
}) => {
                const eyeCfg = ext.eyeSideConfig;
                const activeEyeSide = eyeEditSide === 'right' ? eyeCfg.right : eyeCfg.left;
                const browCfg = ext.eyebrowSideConfig;
                const activeBrowSide = eyebrowEditSide === 'right' ? browCfg.right : browCfg.left;
                const mouthCfg = ext.mouthSideConfig;
                const activeMouthSide = mouthEditSide === 'right' ? mouthCfg.right : mouthCfg.left;

                const syncEyeFlatFields = (s: CharacterEyeSideConfig) => ({
                  eyeFlatness: s.flatness,
                  eyeSize: s.size,
                  eyeAspectX: s.aspectX,
                  eyeAspectY: s.aspectY,
                  eyeSpacing: s.spacing,
                  eyeHeight: s.height,
                  eyeDepthOffset: s.depthOffset,
                  pupilStyle: s.pupilStyle,
                  pupilSize: s.pupilSize,
                  irisColor: s.irisColor,
                  scleraColor: s.scleraColor,
                  eyelidEnabled: s.eyelidEnabled,
                  eyelidRestHeight: s.eyelidRestHeight,
                  eyelidLowerEnabled: s.eyelidLowerEnabled,
                  eyelidColor: s.eyelidColor,
                });

                const patchEyeConfig = (patch: Partial<CharacterEyeSculptConfig>, record = false) =>
                  updateDoc(
                    (d) => {
                      const prev = resolveCharacterExtras(d).eyeSideConfig;
                      const next: CharacterEyeSculptConfig = { ...prev, ...patch };
                      if (patch.mirrorSides === true) {
                        const source = eyeEditSide === 'right' ? prev.right : prev.left;
                        next.left = { ...source };
                        next.right = { ...source };
                        return { ...d, ...syncEyeFlatFields(source), eyeSideConfig: next };
                      }
                      return { ...d, eyeSideConfig: next };
                    },
                    record
                  );

                const patchEyeSide = (patch: Partial<CharacterEyeSideConfig>, record = false) =>
                  updateDoc(
                    (d) => {
                      const prev = resolveCharacterExtras(d).eyeSideConfig;
                      if (eyeEditSide === 'both') {
                        const nextSide = { ...prev.left, ...patch };
                        return {
                          ...d,
                          ...syncEyeFlatFields(nextSide),
                          eyeSideConfig: {
                            mirrorSides: true,
                            left: nextSide,
                            right: { ...nextSide },
                          },
                        };
                      }
                      if (eyeEditSide === 'left') {
                        return {
                          ...d,
                          eyeSideConfig: {
                            ...prev,
                            mirrorSides: false,
                            left: { ...prev.left, ...patch },
                          },
                        };
                      }
                      return {
                        ...d,
                        eyeSideConfig: {
                          ...prev,
                          mirrorSides: false,
                          right: { ...prev.right, ...patch },
                        },
                      };
                    },
                    record
                  );

                const syncBrowFlatFields = (s: CharacterEyebrowSideConfig) => ({
                  eyebrowExpression: s.expression,
                  eyebrowSpacing: s.spacing,
                  eyebrowHeight: s.height,
                  eyebrowTiltDeg: s.tiltDeg,
                  eyebrowArch: s.arch,
                  eyebrowThickness: s.thickness,
                  eyebrowWidth: s.width,
                  eyebrowColor: s.color,
                });

                const patchBrowConfig = (patch: Partial<CharacterEyebrowSculptConfig>, record = false) =>
                  updateDoc(
                    (d) => {
                      const prev = resolveCharacterExtras(d).eyebrowSideConfig;
                      const next: CharacterEyebrowSculptConfig = { ...prev, ...patch };
                      if (patch.mirrorSides === true) {
                        const source = eyebrowEditSide === 'right' ? prev.right : prev.left;
                        next.left = { ...source };
                        next.right = { ...source };
                        return { ...d, ...syncBrowFlatFields(source), eyebrowSideConfig: next };
                      }
                      return { ...d, eyebrowSideConfig: next };
                    },
                    record
                  );

                const patchBrowSide = (patch: Partial<CharacterEyebrowSideConfig>, record = false) =>
                  updateDoc(
                    (d) => {
                      const prev = resolveCharacterExtras(d).eyebrowSideConfig;
                      if (eyebrowEditSide === 'both') {
                        const nextSide = { ...prev.left, ...patch };
                        return {
                          ...d,
                          ...syncBrowFlatFields(nextSide),
                          eyebrowSideConfig: {
                            mirrorSides: true,
                            left: nextSide,
                            right: { ...nextSide },
                          },
                        };
                      }
                      if (eyebrowEditSide === 'left') {
                        return {
                          ...d,
                          eyebrowSideConfig: {
                            ...prev,
                            mirrorSides: false,
                            left: { ...prev.left, ...patch },
                          },
                        };
                      }
                      return {
                        ...d,
                        eyebrowSideConfig: {
                          ...prev,
                          mirrorSides: false,
                          right: { ...prev.right, ...patch },
                        },
                      };
                    },
                    record
                  );

                const syncMouthFlatFields = (s: CharacterMouthSideConfig) => ({
                  mouthSize: s.size,
                  mouthWidthScale: s.widthScale,
                  mouthOpenAmount: s.openAmount,
                  mouthOffsetY: s.offsetY,
                  mouthOffsetZ: s.offsetZ,
                  mouthTiltDeg: s.tiltDeg,
                  mouthColor: s.color,
                });

                const patchMouthConfig = (patch: Partial<CharacterMouthSculptConfig>, record = false) =>
                  updateDoc(
                    (d) => {
                      const prev = resolveCharacterExtras(d).mouthSideConfig;
                      const next: CharacterMouthSculptConfig = { ...prev, ...patch };
                      if (patch.mirrorSides === true) {
                        const source = mouthEditSide === 'right' ? prev.right : prev.left;
                        next.left = { ...source };
                        next.right = { ...source };
                        return { ...d, ...syncMouthFlatFields(source), mouthSideConfig: next };
                      }
                      return { ...d, mouthSideConfig: next };
                    },
                    record
                  );

                const patchMouthSide = (patch: Partial<CharacterMouthSideConfig>, record = false) =>
                  updateDoc(
                    (d) => {
                      const prev = resolveCharacterExtras(d).mouthSideConfig;
                      if (mouthEditSide === 'both') {
                        const nextSide = { ...prev.left, ...patch };
                        return {
                          ...d,
                          ...syncMouthFlatFields(nextSide),
                          mouthSideConfig: {
                            mirrorSides: true,
                            left: nextSide,
                            right: { ...nextSide },
                          },
                        };
                      }
                      if (mouthEditSide === 'left') {
                        return {
                          ...d,
                          mouthSideConfig: {
                            ...prev,
                            mirrorSides: false,
                            left: { ...prev.left, ...patch },
                          },
                        };
                      }
                      return {
                        ...d,
                        mouthSideConfig: {
                          ...prev,
                          mirrorSides: false,
                          right: { ...prev.right, ...patch },
                        },
                      };
                    },
                    record
                  );


                return (
                <>
                  {/* Eyes Shape (Disc <-> Full Sphere), Count & Pupils */}
                  <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-[#1B1F2E] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold">Eye Count</span>
                      <div className="flex gap-1">
                        {([1, 2, 3, 4, 6] as const).map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => updateDoc((d) => ({ ...d, eyeCount: cnt }), true)}
                            className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold ${
                              doc.eyeCount === cnt
                                ? 'bg-[#7C5CFF] text-white'
                                : 'bg-white dark:bg-[#141722]'
                            }`}
                          >
                            {cnt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {renderSideSelector({
                      title: 'Eye Side Controls',
                      mirrorSides: eyeCfg.mirrorSides,
                      onToggleMirror: (checked) => {
                        if (checked) setEyeEditSide('both');
                        else if (eyeEditSide === 'both') setEyeEditSide('left');
                        patchEyeConfig({ mirrorSides: checked }, true);
                      },
                      editSide: eyeEditSide,
                      onChangeSide: (side) => {
                        setEyeEditSide(side);
                        if (side === 'both' && !eyeCfg.mirrorSides) {
                          patchEyeConfig({ mirrorSides: true }, true);
                        }
                      },
                      sideEnabled: activeEyeSide.enabled,
                      onToggleEnabled: (enabled) => patchEyeSide({ enabled }, true),
                    })}

                    {renderSliderRow(
                      'Eye Shape (Flat Disc ↔ Full Sphere)',
                      activeEyeSide.flatness,
                      0.14,
                      1.0,
                      0.02,
                      (val) => patchEyeSide({ flatness: val })
                    )}
                    {renderSliderRow(
                      'Eye Size',
                      activeEyeSide.size,
                      0.024,
                      0.095,
                      0.002,
                      (val) => patchEyeSide({ size: val })
                    )}
                    {renderSliderRow(
                      'Eye Width Ratio',
                      activeEyeSide.aspectX,
                      0.65,
                      1.5,
                      0.05,
                      (val) => patchEyeSide({ aspectX: val })
                    )}
                    {renderSliderRow(
                      'Eye Height Ratio',
                      activeEyeSide.aspectY,
                      0.65,
                      1.5,
                      0.05,
                      (val) => patchEyeSide({ aspectY: val })
                    )}
                    {doc.eyeCount > 1 &&
                      renderSliderRow(
                        'Eye Spacing',
                        activeEyeSide.spacing,
                        0.04,
                        0.15,
                        0.004,
                        (val) => patchEyeSide({ spacing: val })
                      )}
                    {renderSliderRow(
                      'Vertical Eye Placement',
                      activeEyeSide.height,
                      -0.08,
                      0.24,
                      0.004,
                      (val) => patchEyeSide({ height: val })
                    )}
                    {renderSliderRow(
                      'Eye Depth (Set In ↔ Out)',
                      activeEyeSide.depthOffset,
                      -0.1,
                      0.06,
                      0.001,
                      (val) => patchEyeSide({ depthOffset: val }),
                      'm'
                    )}

                    <div className="grid grid-cols-3 gap-1">
                      {PUPIL_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => patchEyeSide({ pupilStyle: opt.id }, true)}
                          className={`py-1 px-1.5 rounded-xl text-[10px] font-bold border ${
                            activeEyeSide.pupilStyle === opt.id
                              ? 'bg-[#7C5CFF] text-white border-[#7C5CFF]'
                              : 'bg-white dark:bg-[#141722] border-slate-200/70 dark:border-white/[0.07]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {renderSliderRow(
                      'Pupil Size',
                      activeEyeSide.pupilSize,
                      0.25,
                      0.82,
                      0.02,
                      (val) => patchEyeSide({ pupilSize: val })
                    )}
                    <div className="p-2 rounded-xl bg-white/60 dark:bg-[#141722]/75 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10.5px] font-extrabold text-slate-600 dark:text-[#C8D0E4]">
                          Pupil Position
                        </span>
                        {((activeEyeSide.pupilOffsetX ?? 0) !== 0 ||
                          (activeEyeSide.pupilOffsetY ?? 0) !== 0) && (
                          <button
                            type="button"
                            onClick={() => patchEyeSide({ pupilOffsetX: 0, pupilOffsetY: 0 }, true)}
                            className="px-2 py-0.5 rounded-lg bg-slate-200/80 dark:bg-[#1B1F2E] text-[10px] font-bold hover:text-[#7C5CFF]"
                          >
                            Center
                          </button>
                        )}
                      </div>
                      {renderSliderRow(
                        eyeEditSide === 'both'
                          ? 'Horizontal (Inward ↔ Outward)'
                          : 'Horizontal Position (In ↔ Out)',
                        activeEyeSide.pupilOffsetX ?? 0,
                        -0.42,
                        0.42,
                        0.02,
                        (val) => patchEyeSide({ pupilOffsetX: val })
                      )}
                      {renderSliderRow(
                        'Vertical Position (Down ↔ Up)',
                        activeEyeSide.pupilOffsetY ?? 0,
                        -0.42,
                        0.42,
                        0.02,
                        (val) => patchEyeSide({ pupilOffsetY: val })
                      )}
                    </div>
                    {renderColorRow('Iris Color', activeEyeSide.irisColor, (hex) =>
                      patchEyeSide({ irisColor: hex })
                    )}
                    {renderColorRow('Sclera Color', activeEyeSide.scleraColor, (hex) =>
                      patchEyeSide({ scleraColor: hex })
                    )}
                  </div>

                  {/* Eyelids (Rest Height from Barely Over Eye to Sleepy to Closed + Rotation + Blink) */}
                  <div className="p-3 rounded-2xl border border-[#20B46A]/40 bg-[#20B46A]/8 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 text-xs font-extrabold text-[#20B46A]">
                        <input
                          type="checkbox"
                          checked={activeEyeSide.eyelidEnabled}
                          onChange={(e) => patchEyeSide({ eyelidEnabled: e.target.checked }, true)}
                          className="accent-[#20B46A]"
                        />
                        <span>
                          Eyelids &amp; Blink
                          {eyeEditSide !== 'both' ? ` (${eyeEditSide === 'left' ? 'Left' : 'Right'})` : ''}
                        </span>
                      </label>
                      {activeEyeSide.eyelidEnabled && (
                        <button
                          type="button"
                          onClick={triggerManualBlink}
                          className="px-2.5 py-1 rounded-lg bg-[#20B46A] text-white text-[11px] font-extrabold"
                        >
                          Test Blink
                        </button>
                      )}
                    </div>
                    {activeEyeSide.eyelidEnabled && (
                      <>
                        {renderSliderRow(
                          'Eyelid Rest Height (Wide ↔ Sleepy ↔ Shut)',
                          activeEyeSide.eyelidRestHeight,
                          0.0,
                          1.0,
                          0.02,
                          (val) => patchEyeSide({ eyelidRestHeight: val })
                        )}
                        <div className="space-y-1">
                          {renderSliderRow(
                            'Eyelid Rotate / Tilt (Angry ↔ Gentle)',
                            activeEyeSide.eyelidTiltDeg ?? 0,
                            -45,
                            45,
                            1,
                            (val) => patchEyeSide({ eyelidTiltDeg: val }),
                            '°'
                          )}
                          {(activeEyeSide.eyelidTiltDeg ?? 0) !== 0 && (
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() => patchEyeSide({ eyelidTiltDeg: 0 }, true)}
                                className="px-2 py-0.5 rounded-lg bg-white/70 dark:bg-[#141722] text-[10px] font-bold text-slate-600 dark:text-[#C8D0E4] hover:text-[#20B46A]"
                              >
                                Level Eyelids (0°)
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-xs font-bold">
                          <label className="inline-flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={activeEyeSide.eyelidLowerEnabled}
                              onChange={(e) =>
                                patchEyeSide({ eyelidLowerEnabled: e.target.checked }, true)
                              }
                              className="accent-[#20B46A]"
                            />
                            <span>Lower Rim</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={doc.autoBlink}
                              onChange={(e) =>
                                updateDoc((d) => ({ ...d, autoBlink: e.target.checked }), true)
                              }
                              className="accent-[#20B46A]"
                            />
                            <span>Auto Blink</span>
                          </label>
                        </div>
                        {renderColorRow('Eyelid Color', activeEyeSide.eyelidColor, (hex) =>
                          patchEyeSide({ eyelidColor: hex })
                        )}
                      </>
                    )}
                  </div>

                  {/* Lower-Head Organic Cheek Puffs */}
                  <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-[#1B1F2E] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-extrabold">Organic Cheek Puffs</div>
                        <div className="text-[10px] text-slate-500 dark:text-[#8D95AA]">
                          Soft paired lower-head cheek puffs (hidden at 0)
                        </div>
                      </div>
                      {(doc.cheekPuff ?? 0) > 0.005 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateDoc(
                              (d) => ({
                                ...d,
                                cheekPuff: 0,
                                cheekPosY: 0,
                                cheekPosX: 0,
                                cheekPosZ: 0,
                              }),
                              true
                            )
                          }
                          className="px-2 py-0.5 rounded-lg bg-white dark:bg-[#141722] text-[10px] font-bold hover:text-[#7C5CFF]"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    {renderSliderRow(
                      'Cheek Puff Size (Unseen ↔ Plump)',
                      doc.cheekPuff ?? 0,
                      0,
                      1.35,
                      0.03,
                      (val) => updateDoc((d) => ({ ...d, cheekPuff: val }))
                    )}
                    {(doc.cheekPuff ?? 0) > 0.005 && (
                      <>
                        {renderSliderRow(
                          'Cheek Vertical Position (Down ↔ Up)',
                          doc.cheekPosY ?? 0,
                          -0.06,
                          0.06,
                          0.002,
                          (val) => updateDoc((d) => ({ ...d, cheekPosY: val })),
                          'm'
                        )}
                        {renderSliderRow(
                          'Cheek Horizontal Position (In ↔ Out)',
                          doc.cheekPosX ?? 0,
                          -0.05,
                          0.06,
                          0.002,
                          (val) => updateDoc((d) => ({ ...d, cheekPosX: val })),
                          'm'
                        )}
                        {renderSliderRow(
                          'Cheek Forward Depth (Back ↔ Out)',
                          doc.cheekPosZ ?? 0,
                          -0.04,
                          0.06,
                          0.002,
                          (val) => updateDoc((d) => ({ ...d, cheekPosZ: val })),
                          'm'
                        )}
                      </>
                    )}
                  </div>

                  {/* Sculpted Brow Ridges */}
                  {renderBrowRidgeToolSection()}

                  {/* Eyebrows */}
                  <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-[#1B1F2E] space-y-3">
                    <label className="flex items-center justify-between text-xs font-extrabold">
                      <span>Adjustable Eyebrows</span>
                      <input
                        type="checkbox"
                        checked={doc.eyebrowEnabled}
                        onChange={(e) =>
                          updateDoc((d) => ({ ...d, eyebrowEnabled: e.target.checked }), true)
                        }
                        className="accent-[#7C5CFF]"
                      />
                    </label>
                    {doc.eyebrowEnabled && (
                      <>
                        {renderSideSelector({
                          title: 'Eyebrow Side Controls',
                          mirrorSides: browCfg.mirrorSides,
                          onToggleMirror: (checked) => {
                            if (checked) setEyebrowEditSide('both');
                            else if (eyebrowEditSide === 'both') setEyebrowEditSide('left');
                            patchBrowConfig({ mirrorSides: checked }, true);
                          },
                          editSide: eyebrowEditSide,
                          onChangeSide: (side) => {
                            setEyebrowEditSide(side);
                            if (side === 'both' && !browCfg.mirrorSides) {
                              patchBrowConfig({ mirrorSides: true }, true);
                            }
                          },
                          sideEnabled: activeBrowSide.enabled,
                          onToggleEnabled: (enabled) => patchBrowSide({ enabled }, true),
                        })}

                        <div className="flex flex-wrap gap-1">
                          {BROW_EXPR_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => patchBrowSide({ expression: opt.id }, true)}
                              className={`px-2 py-1 rounded-xl text-[10px] font-bold border ${
                                activeBrowSide.expression === opt.id
                                  ? 'bg-[#7C5CFF] text-white border-[#7C5CFF]'
                                  : 'bg-white dark:bg-[#141722] border-slate-200/70 dark:border-white/[0.07]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        {doc.eyeCount > 1 &&
                          renderSliderRow(
                            'Brow Spacing (Closer ↔ Wider)',
                            activeBrowSide.spacing,
                            0.02,
                            0.17,
                            0.004,
                            (val) => patchBrowSide({ spacing: val }),
                            'm'
                          )}
                        {renderSliderRow(
                          'Brow Height',
                          activeBrowSide.height,
                          -0.01,
                          0.065,
                          0.002,
                          (val) => patchBrowSide({ height: val })
                        )}
                        {renderSliderRow(
                          'Brow Tilt (Fierce ↔ Worried)',
                          activeBrowSide.tiltDeg,
                          -35,
                          35,
                          1,
                          (val) => patchBrowSide({ tiltDeg: val }),
                          '°'
                        )}
                        {renderSliderRow(
                          'Brow Arch Curve',
                          activeBrowSide.arch,
                          -0.2,
                          1.2,
                          0.05,
                          (val) => patchBrowSide({ arch: val })
                        )}
                        {renderSliderRow(
                          'Brow Thickness',
                          activeBrowSide.thickness,
                          0.006,
                          0.026,
                          0.001,
                          (val) => patchBrowSide({ thickness: val })
                        )}
                        {renderColorRow('Eyebrow Color', activeBrowSide.color, (hex) =>
                          patchBrowSide({ color: hex })
                        )}
                      </>
                    )}

                  </div>

                  {/* Beak Maker */}
                  <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-[#1B1F2E] space-y-3">
                    <div className="text-xs font-extrabold">Beak Maker</div>
                    <div className="grid grid-cols-2 gap-1">
                      {BEAK_PRESET_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateDoc((d) => {
                              const defs =
                                opt.id === 'none' ? {} : getBeakPresetDefaults(opt.id as CharacterBeakStyle);
                              return {
                                ...d,
                                beakStyle: opt.id,
                                ...defs,
                                mouthStyle: opt.id !== 'none' && d.mouthStyle === 'beak' ? 'none' : d.mouthStyle,
                              };
                            }, true)
                          }
                          className={`py-1 px-1.5 rounded-xl text-[10px] font-bold border truncate ${
                            ext.beakStyle === opt.id
                              ? 'bg-[#7C5CFF] text-white border-[#7C5CFF]'
                              : 'bg-white dark:bg-[#141722] border-slate-200/70 dark:border-white/[0.07]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {ext.beakStyle !== 'none' && (
                      <>
                        {renderSliderRow(
                          'Vertical Position (Down ↔ Up)',
                          ext.beakPosY,
                          -0.08,
                          0.08,
                          0.002,
                          (val) => updateDoc((d) => ({ ...d, beakPosY: val })),
                          'm'
                        )}
                        {renderSliderRow(
                          'Beak Angle (Down ↔ Up)',
                          ext.beakPitchDeg,
                          -40,
                          40,
                          1,
                          (val) => updateDoc((d) => ({ ...d, beakPitchDeg: val })),
                          '°'
                        )}
                        {renderSliderRow(
                          'Beak Length',
                          ext.beakLength,
                          0.03,
                          0.32,
                          0.005,
                          (val) => updateDoc((d) => ({ ...d, beakLength: val })),
                          'm'
                        )}
                        {renderSliderRow(
                          'Beak Width',
                          ext.beakWidth,
                          0.02,
                          0.18,
                          0.003,
                          (val) => updateDoc((d) => ({ ...d, beakWidth: val })),
                          'm'
                        )}
                        {renderSliderRow(
                          'Beak Height',
                          ext.beakHeight,
                          0.02,
                          0.16,
                          0.003,
                          (val) => updateDoc((d) => ({ ...d, beakHeight: val })),
                          'm'
                        )}
                        {renderSliderRow(
                          'Root Thickness (Top/Bottom)',
                          ext.beakRootThickness,
                          0.35,
                          2.2,
                          0.04,
                          (val) => updateDoc((d) => ({ ...d, beakRootThickness: val })),
                          '×'
                        )}
                        {renderSliderRow(
                          'Mid Thickness (Top/Bottom)',
                          ext.beakMidThickness,
                          0.35,
                          2.2,
                          0.04,
                          (val) => updateDoc((d) => ({ ...d, beakMidThickness: val })),
                          '×'
                        )}
                        {renderSliderRow(
                          'Tip Thickness (Top/Bottom)',
                          ext.beakTipThickness,
                          0.35,
                          2.2,
                          0.04,
                          (val) => updateDoc((d) => ({ ...d, beakTipThickness: val })),
                          '×'
                        )}
                        {renderSliderRow(
                          'Hook Curve (Full Root → Tip)',
                          ext.beakHook,
                          -0.35,
                          1.4,
                          0.04,
                          (val) => updateDoc((d) => ({ ...d, beakHook: val }))
                        )}
                        {renderSliderRow(
                          'Join Flatness (Curved ↔ Flat Bird Join)',
                          ext.beakJoinFlatness,
                          0.0,
                          1.0,
                          0.04,
                          (val) => updateDoc((d) => ({ ...d, beakJoinFlatness: val }))
                        )}
                        {renderSliderRow(
                          'Beak Openness',
                          ext.beakOpen,
                          0,
                          1.0,
                          0.02,
                          (val) => updateDoc((d) => ({ ...d, beakOpen: val }))
                        )}
                        <label className="flex items-center justify-between text-[11px] font-bold px-2 py-1.5 rounded-xl bg-white/60 dark:bg-[#141722]/75 cursor-pointer select-none">
                          <span>Open at Mouth Base Pivot</span>
                          <input
                            type="checkbox"
                            checked={ext.beakOpenAtBase}
                            onChange={(e) =>
                              updateDoc(
                                (d) => ({ ...d, beakOpenAtBase: e.target.checked }),
                                true
                              )
                            }
                            className="accent-[#7C5CFF]"
                          />
                        </label>
                        {renderColorRow('Upper Beak Color', ext.beakColor, (hex) =>
                          updateDoc((d) => ({ ...d, beakColor: hex }))
                        )}
                        {renderColorRow('Lower Beak / Pouch Color', ext.beakLowerColor, (hex) =>
                          updateDoc((d) => ({ ...d, beakLowerColor: hex }))
                        )}
                      </>
                    )}
                  </div>

                  {/* Shapeable Nose & Movable Muzzle Nostrils */}
                  <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-[#1B1F2E] space-y-3">
                    <div className="text-xs font-extrabold">Nose &amp; Muzzle Nostrils</div>
                    <div className="grid grid-cols-2 gap-1">
                      {NOSE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateDoc((d) => ({ ...d, noseStyle: opt.id }), true)}
                          className={`py-1 px-1.5 rounded-xl text-[10px] font-bold border truncate ${
                            ext.noseStyle === opt.id
                              ? 'bg-[#7C5CFF] text-white border-[#7C5CFF]'
                              : 'bg-white dark:bg-[#141722] border-slate-200/70 dark:border-white/[0.07]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {ext.noseStyle !== 'none' && (
                      <>
                        {renderSliderRow(
                          'Nose Size',
                          ext.noseSize,
                          0.01,
                          0.06,
                          0.002,
                          (val) => updateDoc((d) => ({ ...d, noseSize: val })),
                          'm'
                        )}
                        {renderSliderRow(
                          'Nose Width (X)',
                          ext.noseScaleX,
                          0.4,
                          2.0,
                          0.05,
                          (val) => updateDoc((d) => ({ ...d, noseScaleX: val }))
                        )}
                        {renderSliderRow(
                          'Nose Height (Y)',
                          ext.noseScaleY,
                          0.4,
                          2.0,
                          0.05,
                          (val) => updateDoc((d) => ({ ...d, noseScaleY: val }))
                        )}
                        {renderSliderRow(
                          'Nose Depth / Flatness (Z)',
                          ext.noseScaleZ,
                          0.2,
                          2.0,
                          0.05,
                          (val) => updateDoc((d) => ({ ...d, noseScaleZ: val }))
                        )}
                        {renderSliderRow(
                          'Nose Up / Down',
                          ext.noseOffsetY,
                          -0.06,
                          0.06,
                          0.002,
                          (val) => updateDoc((d) => ({ ...d, noseOffsetY: val })),
                          'm'
                        )}
                        {renderSliderRow(
                          'Nose Forward / Back',
                          ext.noseOffsetZ,
                          -0.04,
                          0.06,
                          0.002,
                          (val) => updateDoc((d) => ({ ...d, noseOffsetZ: val })),
                          'm'
                        )}
                        {renderColorRow('Nose Color', ext.noseColor, (hex) =>
                          updateDoc((d) => ({ ...d, noseColor: hex }))
                        )}
                      </>
                    )}

                    <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.06] space-y-2.5">
                      <label className="flex items-center justify-between text-xs font-extrabold">
                        <span>Movable Nostrils (Horse / Moose)</span>
                        <input
                          type="checkbox"
                          checked={ext.nostrilsEnabled}
                          onChange={(e) =>
                            updateDoc((d) => ({ ...d, nostrilsEnabled: e.target.checked }), true)
                          }
                          className="accent-[#7C5CFF]"
                        />
                      </label>
                      {ext.nostrilsEnabled && (
                        <>
                          <div className="grid grid-cols-3 gap-1">
                            {NOSTRIL_STYLE_OPTIONS.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => updateDoc((d) => ({ ...d, nostrilStyle: opt.id }), true)}
                                className={`py-1 px-1.5 rounded-xl text-[10px] font-bold border ${
                                  ext.nostrilStyle === opt.id
                                    ? 'bg-[#7C5CFF] text-white border-[#7C5CFF]'
                                    : 'bg-white dark:bg-[#141722] border-slate-200/70 dark:border-white/[0.07]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                          {renderSliderRow(
                            'Front ↔ Side Wrap Angle',
                            ext.nostrilSideAngleDeg,
                            4,
                            90,
                            1,
                            (val) => updateDoc((d) => ({ ...d, nostrilSideAngleDeg: val })),
                            '°'
                          )}
                          {renderSliderRow(
                            'Nostril Height (Up / Down)',
                            ext.nostrilHeightOffset,
                            -0.04,
                            0.05,
                            0.002,
                            (val) => updateDoc((d) => ({ ...d, nostrilHeightOffset: val })),
                            'm'
                          )}
                          {renderSliderRow(
                            'Nostril Forward / Back',
                            ext.nostrilForwardOffset,
                            -0.06,
                            0.05,
                            0.002,
                            (val) => updateDoc((d) => ({ ...d, nostrilForwardOffset: val })),
                            'm'
                          )}
                          {renderSliderRow(
                            'Nostril Size',
                            ext.nostrilSize,
                            0.4,
                            2.2,
                            0.05,
                            (val) => updateDoc((d) => ({ ...d, nostrilSize: val })),
                            '×'
                          )}
                          {renderColorRow('Nostril Pit Color', ext.nostrilColor, (hex) =>
                            updateDoc((d) => ({ ...d, nostrilColor: hex }))
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Mouth, Flat Pink Tongue & Teeth */}
                  <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-[#1B1F2E] space-y-3">
                    <div className="text-xs font-extrabold">Mouth, Tongue &amp; Teeth</div>
                    <div className="grid grid-cols-2 gap-1">
                      {MOUTH_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateDoc((d) => ({ ...d, mouthStyle: opt.id }), true)}
                          className={`py-1 px-1.5 rounded-xl text-[10px] font-bold border truncate ${
                            doc.mouthStyle === opt.id
                              ? 'bg-[#7C5CFF] text-white border-[#7C5CFF]'
                              : 'bg-white dark:bg-[#141722] border-slate-200/70 dark:border-white/[0.07]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {doc.mouthStyle !== 'none' && doc.mouthStyle !== 'beak' && (
                      <>
                        {renderSideSelector({
                          title: 'Mouth Side Controls',
                          mirrorSides: mouthCfg.mirrorSides,
                          onToggleMirror: (checked) => {
                            if (checked) setMouthEditSide('both');
                            else if (mouthEditSide === 'both') setMouthEditSide('left');
                            patchMouthConfig({ mirrorSides: checked }, true);
                          },
                          editSide: mouthEditSide,
                          onChangeSide: (side) => {
                            setMouthEditSide(side);
                            if (side === 'both' && !mouthCfg.mirrorSides) {
                              patchMouthConfig({ mirrorSides: true }, true);
                            }
                          },
                          sideEnabled: activeMouthSide.enabled,
                          onToggleEnabled: (enabled) => patchMouthSide({ enabled }, true),
                        })}

                        {renderSliderRow(
                          'Mouth Size',
                          activeMouthSide.size,
                          0.5,
                          1.75,
                          0.05,
                          (val) => patchMouthSide({ size: val }),
                          '×'
                        )}
                        {renderSliderRow(
                          'Mouth Width Scale',
                          activeMouthSide.widthScale,
                          0.5,
                          3.8,
                          0.05,
                          (val) => patchMouthSide({ widthScale: val }),
                          '×'
                        )}
                        {isOpenMouthStyle(doc.mouthStyle) &&
                          renderSliderRow(
                            'Mouth Openness',
                            activeMouthSide.openAmount,
                            0.3,
                            1.4,
                            0.04,
                            (val) => patchMouthSide({ openAmount: val })
                          )}
                        {renderSliderRow(
                          'Placement Up / Down',
                          activeMouthSide.offsetY,
                          -0.08,
                          0.08,
                          0.002,
                          (val) => patchMouthSide({ offsetY: val }),
                          'm'
                        )}
                        {renderSliderRow(
                          'Depth to Surface (Flush In ↔ Out)',
                          activeMouthSide.offsetZ,
                          -0.028,
                          0.028,
                          0.001,
                          (val) => patchMouthSide({ offsetZ: val }),
                          'm'
                        )}
                        {renderSliderRow(
                          mouthEditSide === 'both' ? 'Mouth Pitch Tilt' : 'Side Corner Tilt',
                          activeMouthSide.tiltDeg,
                          -45,
                          45,
                          1,
                          (val) => patchMouthSide({ tiltDeg: val }),
                          '°'
                        )}

                        {isOpenMouthStyle(doc.mouthStyle) ? (
                          <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.06] space-y-2.5">
                            <label className="flex items-center justify-between text-xs font-bold">
                              <span>Carve Muzzle Recess</span>
                              <input
                                type="checkbox"
                                checked={ext.mouthRecessEnabled}
                                onChange={(e) =>
                                  updateDoc((d) => ({ ...d, mouthRecessEnabled: e.target.checked }), true)
                                }
                                className="accent-[#7C5CFF]"
                              />
                            </label>
                            <label className="flex items-center justify-between text-xs font-bold">
                              <span>Mid-Pink Cartoon Tongue</span>
                              <input
                                type="checkbox"
                                checked={ext.mouthTongueEnabled}
                                onChange={(e) =>
                                  updateDoc((d) => ({ ...d, mouthTongueEnabled: e.target.checked }), true)
                                }
                                className="accent-[#EC4899]"
                              />
                            </label>
                            {ext.mouthTongueEnabled &&
                              renderColorRow('Tongue Color', ext.mouthTongueColor, (hex) =>
                                updateDoc((d) => ({ ...d, mouthTongueColor: hex }))
                              )}

                            <div className="text-xs font-extrabold pt-1">Teeth Style</div>
                            <div className="grid grid-cols-2 gap-1">
                              {TEETH_OPTIONS.map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() =>
                                    updateDoc((d) => ({ ...d, mouthTeethStyle: opt.id }), true)
                                  }
                                  className={`py-1 px-1.5 rounded-xl text-[10px] font-bold border truncate ${
                                    ext.mouthTeethStyle === opt.id
                                      ? 'bg-[#7C5CFF] text-white border-[#7C5CFF]'
                                      : 'bg-white dark:bg-[#141722] border-slate-200/70 dark:border-white/[0.07]'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>

                            {ext.mouthTeethStyle === 'buck' && (
                              <div className="p-2 rounded-xl bg-white/70 dark:bg-[#141722]/90 space-y-2">
                                {renderSliderRow(
                                  'Buck Teeth Size / Length',
                                  ext.buckTeethSize,
                                  0.5,
                                  1.8,
                                  0.05,
                                  (val) => updateDoc((d) => ({ ...d, buckTeethSize: val })),
                                  '×'
                                )}
                                {renderSliderRow(
                                  'Top Root Width',
                                  ext.buckTeethTopWidth,
                                  0.35,
                                  1.5,
                                  0.04,
                                  (val) => updateDoc((d) => ({ ...d, buckTeethTopWidth: val }))
                                )}
                                {renderSliderRow(
                                  'Bottom Tip Width',
                                  ext.buckTeethBottomWidth,
                                  0.35,
                                  1.5,
                                  0.04,
                                  (val) => updateDoc((d) => ({ ...d, buckTeethBottomWidth: val }))
                                )}
                              </div>
                            )}
                          </div>
                        ) : (
                          renderColorRow('Mouth Line Color', activeMouthSide.color, (hex) =>
                            patchMouthSide({ color: hex })
                          )
                        )}
                      </>
                    )}
                  </div>
                </>
                );
};
