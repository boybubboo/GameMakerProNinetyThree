import type { CharacterMakerDoc } from '../../../../types/maker';
import React from 'react';
import {
  Hand,
} from 'lucide-react';
import type { ResolvedCharacterExtras } from '../../../../three/characterMakerBuilder';
import { HAND_OPTIONS, FOOT_OPTIONS } from '../constants';
import type { ColorRowRenderer, DocUpdater, SliderRowRenderer } from '../uiControls';

export interface LimbsTabProps {
  doc: CharacterMakerDoc;
  ext: ResolvedCharacterExtras;
  updateDoc: DocUpdater;
  renderSliderRow: SliderRowRenderer;
  renderColorRow: ColorRowRenderer;
}

export const LimbsTab: React.FC<LimbsTabProps> = ({
  doc,
  ext,
  updateDoc,
  renderSliderRow,
  renderColorRow,
}) => (
                <>
                  {/* Hands (2..5 Fingers with Thumb, Paw, Claw, Hoof) */}
                  <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-[#1B1F2E] space-y-3">
                    <div className="text-xs font-extrabold">Hands &amp; Fingers (With Thumb)</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {HAND_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateDoc((d) => ({ ...d, handStyle: opt.id }), true)}
                          className={`py-1.5 px-2 rounded-xl text-[11px] font-bold border text-left ${
                            doc.handStyle === opt.id
                              ? 'bg-[#7C5CFF] text-white border-[#7C5CFF]'
                              : 'bg-white dark:bg-[#141722] border-slate-200/70 dark:border-white/[0.07]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {renderSliderRow(
                      'Hand Size',
                      doc.handScale,
                      0.65,
                      1.65,
                      0.05,
                      (val) => updateDoc((d) => ({ ...d, handScale: val })),
                      '×'
                    )}
                    {doc.handStyle.startsWith('fingers') &&
                      renderSliderRow(
                        'Finger Spread',
                        doc.fingerSpread,
                        0.1,
                        1.0,
                        0.05,
                        (val) => updateDoc((d) => ({ ...d, fingerSpread: val }))
                      )}
                    {doc.handStyle === 'birdWing' && (
                      <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                        {renderColorRow('Wing Tip Color', ext.wingTipColor, (hex) =>
                          updateDoc((d) => ({ ...d, wingTipColor: hex }))
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            updateDoc((d) => ({ ...d, wingTipColor: d.lowerArm.color }), true)
                          }
                          className="w-full py-1 px-2.5 rounded-xl bg-white dark:bg-[#141722] border border-slate-200/70 dark:border-white/[0.08] text-[10px] font-extrabold text-[#7C5CFF] hover:bg-[#7C5CFF] hover:text-white transition-colors"
                        >
                          Match Wing Arm Color
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Feet */}
                  <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-[#1B1F2E] space-y-3">
                    <div className="text-xs font-extrabold">Feet / Hoofs / Paws</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {FOOT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateDoc((d) => ({ ...d, footStyle: opt.id }), true)}
                          className={`py-1.5 px-2 rounded-xl text-[11px] font-bold border ${
                            doc.footStyle === opt.id
                              ? 'bg-[#7C5CFF] text-white border-[#7C5CFF]'
                              : 'bg-white dark:bg-[#141722] border-slate-200/70 dark:border-white/[0.07]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {renderSliderRow(
                      'Foot Size',
                      doc.footScale,
                      0.7,
                      1.6,
                      0.05,
                      (val) => updateDoc((d) => ({ ...d, footScale: val })),
                      '×'
                    )}
                    {renderColorRow('Claw / Hoof Tip Color', doc.extremityTipColor, (hex) =>
                      updateDoc((d) => ({ ...d, extremityTipColor: hex }))
                    )}
                  </div>

                  {/* Extra Arms Pair */}
                  <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-[#1B1F2E] space-y-3">
                    <label className="flex items-center justify-between text-xs font-extrabold">
                      <span>Extra Arm Pair (4-Armed)</span>
                      <input
                        type="checkbox"
                        checked={doc.extraArmsEnabled}
                        onChange={(e) =>
                          updateDoc((d) => ({ ...d, extraArmsEnabled: e.target.checked }), true)
                        }
                        className="accent-[#7C5CFF]"
                      />
                    </label>
                    {doc.extraArmsEnabled && (
                      <>
                        {renderSliderRow(
                          'Vertical Offset',
                          doc.extraArmHeightOffset,
                          -0.28,
                          -0.05,
                          0.01,
                          (val) => updateDoc((d) => ({ ...d, extraArmHeightOffset: val })),
                          'm'
                        )}
                        {renderSliderRow(
                          'Extra Arm Length',
                          doc.extraArmProfile.length,
                          0.2,
                          0.75,
                          0.02,
                          (val) =>
                            updateDoc((d) => ({
                              ...d,
                              extraArmProfile: { ...d.extraArmProfile, length: val },
                            })),
                          'm'
                        )}
                        {renderColorRow('Extra Arm Color', doc.extraArmProfile.color, (hex) =>
                          updateDoc((d) => ({
                            ...d,
                            extraArmProfile: { ...d.extraArmProfile, color: hex },
                          }))
                        )}
                      </>
                    )}
                  </div>

                  {/* Extra Legs Pair */}
                  <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-[#1B1F2E] space-y-3">
                    <label className="flex items-center justify-between text-xs font-extrabold">
                      <span>Extra Hind Leg Pair (4-Legged)</span>
                      <input
                        type="checkbox"
                        checked={doc.extraLegsEnabled}
                        onChange={(e) =>
                          updateDoc((d) => ({ ...d, extraLegsEnabled: e.target.checked }), true)
                        }
                        className="accent-[#7C5CFF]"
                      />
                    </label>
                    {doc.extraLegsEnabled && (
                      <>
                        {renderSliderRow(
                          'Hind Stance Offset',
                          doc.extraLegRearOffset,
                          0.16,
                          0.48,
                          0.01,
                          (val) => updateDoc((d) => ({ ...d, extraLegRearOffset: val })),
                          'm'
                        )}
                        {renderColorRow('Extra Leg Color', doc.extraLegProfile.color, (hex) =>
                          updateDoc((d) => ({
                            ...d,
                            extraLegProfile: { ...d.extraLegProfile, color: hex },
                          }))
                        )}
                      </>
                    )}
                  </div>
                </>
);
