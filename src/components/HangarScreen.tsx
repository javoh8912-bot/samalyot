import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Coins,
  Gem,
  Lock,
  RotateCw,
  Shield,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  AIRCRAFT_ROSTER,
  computeEffectiveStats,
  DEFAULT_UPGRADES,
  getAircraftById,
  getUpgradeCost,
} from '../data/aircraft';
import { t } from '../data/i18n';
import { getClearedCount } from '../data/saveSystem';
import { SaveState, UpgradeKey } from '../data/types';

interface HangarScreenProps {
  save: SaveState;
  previewId: string;
  previewSkinId: string;
  onPreview: (aircraftId: string, skinId: string) => void;
  onEquip: (aircraftId: string) => void;
  onUnlockAircraft: (aircraftId: string, method: 'coins' | 'gems') => void;
  onSelectOrBuySkin: (aircraftId: string, skinId: string) => void;
  onUpgrade: (aircraftId: string, key: UpgradeKey) => void;
  onBack: () => void;
}

const UPGRADE_KEYS: UpgradeKey[] = ['engine', 'armor', 'guns', 'missiles', 'special'];

export const HangarScreen: React.FC<HangarScreenProps> = ({
  save,
  previewId,
  previewSkinId,
  onPreview,
  onEquip,
  onUnlockAircraft,
  onSelectOrBuySkin,
  onUpgrade,
  onBack,
}) => {
  const [tab, setTab] = useState<'stats' | 'upgrade' | 'skins'>('stats');
  const lang = save.settings.language;
  const ac = getAircraftById(previewId);
  const equippedAc = getAircraftById(save.selectedAircraftId);
  const isUnlocked = save.unlockedAircraft.includes(ac.id);
  const isEquipped = save.selectedAircraftId === ac.id;
  const upgrades = save.upgrades[ac.id] ?? DEFAULT_UPGRADES;
  const eqUpgrades = save.upgrades[equippedAc.id] ?? DEFAULT_UPGRADES;
  const stats = computeEffectiveStats(ac, upgrades);
  const eqStats = computeEffectiveStats(equippedAc, eqUpgrades);
  const cleared = getClearedCount(save);
  const unlockedSkins = save.unlockedSkins[ac.id] ?? [ac.skins[0].id];

  return (
    <div className="absolute inset-0 pointer-events-none flex flex-col justify-between safe-top safe-bottom safe-x py-3">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 pointer-events-auto">
        <button onClick={onBack} className="tac-btn-secondary clip-chamfer-sm px-3.5 py-2 flex items-center gap-2 text-sm font-bold tracking-wider">
          <ArrowLeft className="w-4 h-4" /> {t(lang, 'back')}
        </button>
        <div className="tac-panel-soft px-3 py-1 rounded font-mono-hud text-[11px] text-slate-300 flex items-center gap-1.5">
          <RotateCw className="w-3.5 h-3.5 text-orange-400" />
          DRAG 360° TO INSPECT • SCROLL ZOOM
        </div>
        <div className="flex items-center gap-2">
          <div className="tac-panel-soft px-3 py-1.5 rounded flex items-center gap-1.5 font-mono-hud text-sm font-bold text-amber-300">
            <Coins className="w-4 h-4" /> {save.coins.toLocaleString()}
          </div>
          <div className="tac-panel-soft px-3 py-1.5 rounded flex items-center gap-1.5 font-mono-hud text-sm font-bold text-cyan-300">
            <Gem className="w-4 h-4" /> {save.gems.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Middle: Left identity + Right inspector (center stays wide open for 3D aircraft!) */}
      <div className="flex-1 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 my-2 min-h-0">
        {/* Left Aircraft Header */}
        <div className="tac-panel clip-chamfer p-3.5 w-full md:w-72 pointer-events-auto self-start md:self-center">
          <div className="flex items-center justify-between">
            <span className="font-mono-hud text-[10px] tracking-widest text-orange-400 uppercase">
              TIER {ac.tier} • {ac.callsign}
            </span>
            {isEquipped && (
              <span className="px-2 py-0.5 rounded bg-emerald-500/25 border border-emerald-400 text-[10px] font-mono-hud text-emerald-300">
                {t(lang, 'equipped')}
              </span>
            )}
          </div>
          <h2 className="text-2xl font-bold tracking-wide text-white mt-0.5">{ac.name}</h2>
          <div className="text-xs text-cyan-300 font-semibold tracking-wider uppercase">{ac.role}</div>
          <p className="text-xs text-slate-300 mt-2 leading-relaxed">{ac.description}</p>

          <div className="grid grid-cols-3 gap-1.5 mt-3 font-mono-hud text-[10px]">
            <div className="bg-slate-950/60 rounded p-1.5 text-center">
              <div className="text-slate-400">LEN</div>
              <div className="text-white font-bold">{ac.dimensions.lengthM}m</div>
            </div>
            <div className="bg-slate-950/60 rounded p-1.5 text-center">
              <div className="text-slate-400">SPAN</div>
              <div className="text-white font-bold">{ac.dimensions.wingspanM}m</div>
            </div>
            <div className="bg-slate-950/60 rounded p-1.5 text-center">
              <div className="text-slate-400">MAX</div>
              <div className="text-white font-bold">{Math.round(ac.afterburnerSpeedMs * 3.6)}</div>
            </div>
          </div>

          <div className="mt-3 p-2 rounded bg-orange-500/10 border border-orange-500/35">
            <div className="flex items-center gap-1.5 text-xs font-bold text-orange-300">
              <Zap className="w-3.5 h-3.5" /> {ac.specialName}
            </div>
            <div className="text-[11px] text-slate-300 mt-0.5 leading-snug">{ac.specialDesc}</div>
          </div>

          {/* Unlock / Deploy CTA */}
          <div className="mt-3 flex gap-2">
            {isUnlocked ? (
              <button
                disabled={isEquipped}
                onClick={() => onEquip(ac.id)}
                className="tac-btn-primary clip-chamfer-sm w-full py-2 text-sm font-bold tracking-widest flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" /> {isEquipped ? t(lang, 'equipped') : t(lang, 'equip')}
              </button>
            ) : (
              <>
                <button
                  disabled={save.coins < ac.unlock.coins || cleared < ac.unlock.minMissionsCleared}
                  onClick={() => onUnlockAircraft(ac.id, 'coins')}
                  className="tac-btn-primary clip-chamfer-sm flex-1 py-2 text-xs font-bold flex items-center justify-center gap-1"
                  title={`Requires ${ac.unlock.minMissionsCleared} cleared missions`}
                >
                  <Coins className="w-3.5 h-3.5" /> {ac.unlock.coins.toLocaleString()}
                </button>
                <button
                  disabled={save.gems < ac.unlock.gems}
                  onClick={() => onUnlockAircraft(ac.id, 'gems')}
                  className="tac-btn-secondary clip-chamfer-sm px-3 py-2 text-xs font-bold text-cyan-300 flex items-center gap-1"
                >
                  <Gem className="w-3.5 h-3.5" /> {ac.unlock.gems}
                </button>
              </>
            )}
          </div>
          {!isUnlocked && cleared < ac.unlock.minMissionsCleared && (
            <div className="text-[10px] font-mono-hud text-amber-300/90 mt-1.5 text-center">
              Coin unlock requires {ac.unlock.minMissionsCleared} missions ({cleared}/{ac.unlock.minMissionsCleared})
            </div>
          )}
        </div>

        {/* Right Tabs: Stats / Upgrade / Skins */}
        <div className="tac-panel clip-chamfer p-3.5 w-full md:w-80 pointer-events-auto self-end md:self-center max-h-[55vh] flex flex-col">
          <div className="grid grid-cols-3 gap-1 mb-3">
            {([
              ['stats', t(lang, 'stats'), Shield],
              ['upgrade', t(lang, 'upgrade'), Wrench],
              ['skins', t(lang, 'skins'), Sparkles],
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`py-1.5 rounded text-[11px] font-bold tracking-wider flex items-center justify-center gap-1 transition ${
                  tab === id ? 'bg-orange-500 text-white' : 'bg-slate-900/70 text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="w-3 h-3" /> {label}
              </button>
            ))}
          </div>

          <div className="overflow-y-auto tac-scroll pr-1 flex-1 space-y-2.5">
            {tab === 'stats' && (
              <>
                {(['speed', 'agility', 'armor', 'firepower', 'special'] as const).map((k) => {
                  const val = stats[k];
                  const base = eqStats[k];
                  const diff = val - base;
                  return (
                    <div key={k}>
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="uppercase tracking-wider text-slate-200">{t(lang, k)}</span>
                        <span className="font-mono-hud">
                          {val}
                          {!isEquipped && diff !== 0 && (
                            <span className={diff > 0 ? 'text-emerald-400 ml-1' : 'text-red-400 ml-1'}>
                              ({diff > 0 ? `+${diff}` : diff})
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="relative h-2 bg-slate-950 rounded overflow-hidden mt-1">
                        {!isEquipped && (
                          <div className="absolute inset-y-0 left-0 bg-slate-500/45" style={{ width: `${base}%` }} />
                        )}
                        <div
                          className="absolute inset-y-0 left-0 bg-gradient-to-r from-orange-500 to-amber-300"
                          style={{ width: `${val}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-700/50 font-mono-hud text-[10px] text-center">
                  <div className="bg-slate-950/60 rounded p-1.5">
                    <div className="text-slate-400">MSL</div>
                    <div className="text-white font-bold">{ac.missileCount}</div>
                  </div>
                  <div className="bg-slate-950/60 rounded p-1.5">
                    <div className="text-slate-400">BMB</div>
                    <div className="text-white font-bold">{ac.bombCount}</div>
                  </div>
                  <div className="bg-slate-950/60 rounded p-1.5">
                    <div className="text-slate-400">FLR</div>
                    <div className="text-white font-bold">{ac.flareCount}</div>
                  </div>
                </div>
              </>
            )}

            {tab === 'upgrade' && (
              <>
                {UPGRADE_KEYS.map((key) => {
                  const lv = upgrades[key] ?? 1;
                  const cost = getUpgradeCost(ac, key, lv);
                  const maxed = lv >= 10;
                  return (
                    <div key={key} className="bg-slate-950/55 rounded p-2 border border-slate-700/40">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold uppercase tracking-wider text-white">{t(lang, key)}</div>
                          <div className="flex gap-0.5 mt-1">
                            {Array.from({ length: 10 }).map((_, i) => (
                              <div
                                key={i}
                                className={`w-3.5 h-1.5 rounded-sm ${i < lv ? 'bg-orange-400' : 'bg-slate-800'}`}
                              />
                            ))}
                          </div>
                        </div>
                        <button
                          disabled={!isUnlocked || maxed || save.coins < cost}
                          onClick={() => onUpgrade(ac.id, key)}
                          className="tac-btn-primary px-2.5 py-1.5 rounded text-[11px] font-mono-hud font-bold min-w-[78px]"
                        >
                          {maxed ? t(lang, 'maxed') : `${cost.toLocaleString()}`}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {!isUnlocked && (
                  <div className="text-[11px] text-amber-300 text-center">Unlock aircraft to upgrade systems.</div>
                )}
              </>
            )}

            {tab === 'skins' && (
              <div className="space-y-2">
                {ac.skins.map((sk) => {
                  const owned = unlockedSkins.includes(sk.id);
                  const active = previewSkinId === sk.id;
                  return (
                    <button
                      key={sk.id}
                      onClick={() => {
                        onPreview(ac.id, sk.id);
                        if (isUnlocked) onSelectOrBuySkin(ac.id, sk.id);
                      }}
                      className={`w-full p-2 rounded border flex items-center justify-between transition ${
                        active ? 'border-orange-400 bg-orange-500/15' : 'border-slate-700/50 bg-slate-950/50 hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="flex -space-x-1">
                          <span className="w-5 h-5 rounded-full border border-white/40" style={{ background: sk.primary }} />
                          <span className="w-5 h-5 rounded-full border border-white/40" style={{ background: sk.secondary }} />
                          <span className="w-5 h-5 rounded-full border border-white/40" style={{ background: sk.accent }} />
                        </div>
                        <div className="text-left">
                          <div className="text-xs font-bold text-white">{sk.name}</div>
                          <div className="text-[10px] uppercase text-slate-400">{sk.pattern}</div>
                        </div>
                      </div>
                      <div className="font-mono-hud text-[11px] font-bold">
                        {owned ? (
                          <span className="text-emerald-400">OWNED</span>
                        ) : sk.unlockCostGems ? (
                          <span className="text-cyan-300 flex items-center gap-1"><Gem className="w-3 h-3" />{sk.unlockCostGems}</span>
                        ) : (
                          <span className="text-amber-300 flex items-center gap-1"><Coins className="w-3 h-3" />{sk.unlockCostCoins}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Aircraft Roster Carousel */}
      <div className="pointer-events-auto flex gap-2 overflow-x-auto tac-scroll pb-1">
        {AIRCRAFT_ROSTER.map((item) => {
          const owned = save.unlockedAircraft.includes(item.id);
          const selected = item.id === previewId;
          const eq = item.id === save.selectedAircraftId;
          return (
            <button
              key={item.id}
              onClick={() => onPreview(item.id, save.selectedSkins[item.id] ?? item.skins[0].id)}
              className={`shrink-0 w-36 p-2 rounded border text-left transition ${
                selected
                  ? 'bg-orange-500/25 border-orange-400 shadow-lg shadow-orange-500/20'
                  : 'bg-slate-950/75 border-slate-700/60 hover:border-slate-400'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-mono-hud">
                <span className="text-orange-300">T{item.tier} • {item.callsign}</span>
                {!owned ? <Lock className="w-3 h-3 text-slate-400" /> : eq ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : null}
              </div>
              <div className="text-sm font-bold text-white truncate">{item.name}</div>
              <div className="text-[10px] text-slate-400 truncate">{item.role}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
