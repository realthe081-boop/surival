import React, { useState } from 'react';
import { Flame, Shield, Swords, TrendingUp, Users, Wind, X } from 'lucide-react';
import type { CropType, ItemId } from '../../server/types';
import { CRAFTING_RECIPES, CROP_SPECS } from '../../server/validation';
import { getUpgradeCost, MAX_UPGRADE_LEVEL, type UpgradeStat } from '../game/progression';
import { t } from '../game/i18n';
import { ITEM_LABELS, type Language, type MultiplayerSnapshot } from '../game/types';

interface InventoryModalProps {
  lang: Language;
  mp: MultiplayerSnapshot;
  selectedCrop: CropType;
  lanternOn: boolean;
  onSelectCrop: (c: CropType) => void;
  onCraft: (recipeId: string) => void;
  onConsume: (itemId: ItemId) => void;
  onToggleLantern: () => void;
  onUpgradeStat: (stat: UpgradeStat) => void;
  onAdoptPet: (type: 'dog' | 'cat' | 'rabbit', name: string) => void;
  onClose: () => void;
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  lang,
  mp,
  selectedCrop,
  lanternOn,
  onSelectCrop,
  onCraft,
  onConsume,
  onToggleLantern,
  onUpgradeStat,
  onAdoptPet,
  onClose,
}) => {
  const [tab, setTab] = useState<'inv' | 'craft' | 'farm' | 'pet'>('inv');
  const [petName, setPetName] = useState('');
  const inv = mp.profile?.inventory ?? {};
  const invEntries = Object.entries(inv).filter(([, q]) => (q ?? 0) > 0);
  const coins = mp.profile?.coins ?? 0;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-auto" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="hud-surface-warm rounded-3xl p-4 w-[520px] max-w-[96vw] max-h-[84vh] flex flex-col gap-3 animate-modal-in"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 bg-black/40 p-1 rounded-xl">
            {([
              ['inv', t(lang, 'inventory')],
              ['craft', t(lang, 'craft')],
              ['farm', t(lang, 'farming')],
              ['pet', t(lang, 'team')],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  tab === id ? 'bg-amber-400 text-stone-950' : 'text-stone-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-stone-300 hover:bg-white/10 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto safe-scroll">
          {tab === 'inv' && (
            invEntries.length === 0 ? (
              <div className="rounded-2xl bg-black/25 border border-white/10 p-6 text-center text-sm text-stone-300">
                {t(lang, 'emptyBag')}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {invEntries.map(([id, q]) => {
                  const usable = ['apple', 'berry', 'cooked_meat', 'cooked_fish', 'carrot', 'tomato', 'water_bottle', 'medkit'].includes(id);
                  const isLantern = id === 'lantern';
                  return (
                    <div key={id} className="rounded-xl bg-white/8 border border-white/10 p-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-white">{ITEM_LABELS[id as ItemId]?.[lang] ?? id}</div>
                        <div className="text-[11px] font-mono-num text-amber-300">×{q}</div>
                      </div>
                      {isLantern ? (
                        <button
                          type="button"
                          onClick={onToggleLantern}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                            lanternOn ? 'bg-amber-400 text-stone-950' : 'bg-white/15 text-amber-200'
                          }`}
                        >
                          <Flame className="w-3 h-3" />
                          {lanternOn ? (lang === 'uz' ? 'Yoniq' : 'Lit') : (lang === 'uz' ? 'Yoqish' : 'Light')}
                        </button>
                      ) : usable && (
                        <button
                          type="button"
                          onClick={() => onConsume(id as ItemId)}
                          className="px-2 py-1 rounded-lg bg-emerald-500 text-stone-950 text-[10px] font-bold cursor-pointer"
                        >
                          {t(lang, 'eat')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          )}

          {tab === 'craft' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CRAFTING_RECIPES.map((r) => (
                <div key={r.id} className="rounded-xl bg-white/8 border border-white/10 p-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">
                      {lang === 'uz' ? r.nameUz : r.nameEn} ×{r.qty}
                    </div>
                    <div className="text-[10px] font-mono-num text-stone-300">
                      {Object.entries(r.cost)
                        .map(([k, v]) => `${ITEM_LABELS[k as ItemId]?.[lang] ?? k}:${v}`)
                        .join(' · ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCraft(r.id)}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer shrink-0"
                  >
                    {t(lang, 'craft')}
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'farm' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(Object.keys(CROP_SPECS) as CropType[]).map((crop) => {
                const spec = CROP_SPECS[crop];
                const seeds = inv[spec.seed] ?? 0;
                const active = selectedCrop === crop;
                return (
                  <button
                    key={crop}
                    type="button"
                    onClick={() => onSelectCrop(crop)}
                    className={`rounded-xl p-3 border text-left transition cursor-pointer ${
                      active ? 'bg-emerald-500/25 border-emerald-400' : 'bg-white/8 border-white/10'
                    }`}
                  >
                    <div className="text-xs font-bold text-white">{lang === 'uz' ? spec.nameUz : spec.nameEn}</div>
                    <div className="text-[10px] font-mono-num text-amber-300 mt-1">
                      {seeds} urug' · {spec.growSeconds}s
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'pet' && (
            <div className="flex flex-col gap-3">
              {/* Player Upgrades */}
              <div className="rounded-2xl bg-amber-500/10 border border-amber-400/25 p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                    <TrendingUp className="w-4 h-4" />
                    <span>{t(lang, 'upgrades')}</span>
                  </div>
                  <span className="text-[11px] font-mono-num text-amber-300">
                    LV {mp.profile?.level ?? 1} · {coins}💰
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  {([
                    ['strength', t(lang, 'strength'), Swords, mp.profile?.upgrades?.strength ?? 0],
                    ['armor', t(lang, 'armor'), Shield, mp.profile?.upgrades?.armor ?? 0],
                    ['speed', t(lang, 'speed'), Wind, mp.profile?.upgrades?.speed ?? 0],
                  ] as const).map(([stat, label, Icon, lvl]) => {
                    const maxed = lvl >= MAX_UPGRADE_LEVEL;
                    const cost = getUpgradeCost(lvl);
                    const canAfford = !maxed && coins >= cost;
                    return (
                      <button
                        key={stat}
                        type="button"
                        disabled={maxed}
                        onClick={() => onUpgradeStat(stat)}
                        className={`rounded-xl p-2 border flex flex-col items-center gap-1 transition cursor-pointer disabled:cursor-default ${
                          canAfford
                            ? 'bg-amber-400/20 border-amber-300/40 hover:bg-amber-400/35 text-white'
                            : 'bg-black/25 border-white/10 text-stone-300'
                        }`}
                      >
                        <div className="flex items-center gap-1 text-xs font-bold">
                          <Icon className="w-3.5 h-3.5 text-amber-300" />
                          <span>{label}</span>
                        </div>
                        <div className="text-[10px] font-mono-num text-stone-300">
                          LV {lvl}/{MAX_UPGRADE_LEVEL}
                        </div>
                        <div className={`text-[10px] font-mono-num font-bold ${canAfford ? 'text-amber-300' : 'text-stone-400'}`}>
                          {maxed ? 'MAX' : `${cost}💰`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Real Online Players Only Banner */}
              <div className="rounded-2xl bg-emerald-500/12 border border-emerald-400/25 p-3 flex items-center gap-2.5 text-xs text-emerald-100">
                <div className="w-8 h-8 rounded-xl bg-emerald-400/20 flex items-center justify-center text-emerald-300 shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div className="leading-snug">
                  <div className="font-bold text-white">{t(lang, 'onlineOnlyHint')}</div>
                  <div className="text-[11px] font-mono-num text-emerald-200 mt-0.5">
                    {t(lang, 'serverOnline')}: {mp.serverStats.onlineCount}/{mp.serverStats.maxCapacity}
                  </div>
                </div>
              </div>

              <input
                value={petName}
                onChange={(e) => setPetName(e.target.value)}
                placeholder={lang === 'uz' ? 'Uy hayvoningiz ismi...' : 'Pet name...'}
                className="bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
              />
              <div className="grid grid-cols-3 gap-2">
                {([
                  ['dog', lang === 'uz' ? 'Kuchuk' : 'Dog'],
                  ['cat', lang === 'uz' ? 'Mushuk' : 'Cat'],
                  ['rabbit', lang === 'uz' ? 'Quyon' : 'Rabbit'],
                ] as const).map(([type, label]) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => onAdoptPet(type, petName.trim() || label)}
                    className="py-3 px-2 rounded-xl bg-white/8 hover:bg-amber-400/25 border border-white/10 text-sm font-semibold text-white cursor-pointer"
                  >
                    {label}
                    <div className="text-[10px] text-emerald-300 mt-1">{t(lang, 'adopt')}</div>
                  </button>
                ))}
              </div>
              {mp.profile?.petType && (
                <div className="text-xs text-emerald-300">
                  {lang === 'uz' ? 'Hozirgi hamroh:' : 'Active companion:'} {mp.profile.petName} ({mp.profile.petType})
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
