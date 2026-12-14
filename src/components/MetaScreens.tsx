import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Calendar,
  CheckCircle2,
  Coins,
  Download,
  FileCode2,
  Gem,
  Play,
  RotateCcw,
  ShieldCheck,
  Star,
  Trash2,
  Trophy,
  Upload,
  XCircle,
} from 'lucide-react';
import { AIRCRAFT_ROSTER, getAircraftById, getUpgradeCost } from '../data/aircraft';
import { LANGUAGE_LABELS, t } from '../data/i18n';
import {
  ACHIEVEMENTS,
  buildLeaderboard,
  DAILY_LOGIN_REWARDS,
  DAILY_MISSIONS,
  SHOP_ITEMS,
  ShopItem,
} from '../data/progression';
import { todayKey } from '../data/saveSystem';
import { Language, MissionResult, QualityTier, SaveState, SettingsState } from '../data/types';
import { QUALITY_PROFILES, REALITY_CHECKLIST, runStaticValidation } from '../data/validators';
import { runSelfTests } from '../game/selfTest';

/* ---------- PAUSE ---------- */
export const PauseOverlay: React.FC<{
  lang: Language;
  onResume: () => void;
  onRestart: () => void;
  onSettings: () => void;
  onAbort: () => void;
}> = ({ lang, onResume, onRestart, onSettings, onAbort }) => (
  <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 animate-fade-up">
    <div className="tac-panel clip-chamfer w-full max-w-xs p-6 text-center space-y-3">
      <div className="font-mono-hud text-xs tracking-[0.25em] text-orange-400">SORTIE SUSPENDED</div>
      <h2 className="text-3xl font-bold tracking-widest text-white">{t(lang, 'paused')}</h2>
      <button onClick={onResume} className="tac-btn-primary clip-chamfer-sm w-full py-2.5 font-bold tracking-widest flex items-center justify-center gap-2">
        <Play className="w-4 h-4 fill-white" /> {t(lang, 'resume')}
      </button>
      <button onClick={onRestart} className="tac-btn-secondary clip-chamfer-sm w-full py-2.5 font-bold tracking-wider flex items-center justify-center gap-2">
        <RotateCcw className="w-4 h-4" /> {t(lang, 'restart')}
      </button>
      <button onClick={onSettings} className="tac-btn-secondary clip-chamfer-sm w-full py-2.5 font-bold tracking-wider">
        {t(lang, 'settings')}
      </button>
      <button onClick={onAbort} className="w-full py-2 text-xs font-bold tracking-widest text-red-400 hover:text-red-300">
        {t(lang, 'abort')}
      </button>
    </div>
  </div>
);

/* ---------- RESULTS ---------- */
export const ResultsOverlay: React.FC<{
  lang: Language;
  result: MissionResult;
  doubled: boolean;
  revivedOnce: boolean;
  onDouble: () => void;
  onRevive: () => void;
  onRetry: () => void;
  onNext: () => void;
  onMenu: () => void;
}> = ({ lang, result, doubled, revivedOnce, onDouble, onRevive, onRetry, onNext, onMenu }) => (
  <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4 animate-fade-up">
    <div className="tac-panel clip-chamfer w-full max-w-md p-6 text-center">
      <div className={`font-mono-hud text-xs tracking-[0.25em] ${result.victory ? 'text-emerald-400' : 'text-red-400'}`}>
        {result.victory ? 'DEBRIEFING COMPLETE' : result.reason ?? 'SORTIE FAILED'}
      </div>
      <h2 className="text-3xl font-bold tracking-wider text-white mt-1">
        {result.victory ? t(lang, 'victory') : t(lang, 'defeat')}
      </h2>

      {result.victory && (
        <div className="flex items-center justify-center gap-3 my-4">
          {[1, 2, 3].map((s) => (
            <Star
              key={s}
              className={`w-11 h-11 ${s <= result.stars ? 'text-amber-300 fill-amber-300 animate-star-pop' : 'text-slate-700'}`}
              style={{ animationDelay: `${s * 120}ms` }}
            />
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 my-4 font-mono-hud text-xs">
        <div className="bg-slate-950/65 rounded p-2.5">
          <div className="text-slate-400">{t(lang, 'score')}</div>
          <div className="text-lg font-bold text-white">{result.score.toLocaleString()}</div>
        </div>
        <div className="bg-slate-950/65 rounded p-2.5">
          <div className="text-slate-400">{t(lang, 'kills')}</div>
          <div className="text-lg font-bold text-orange-300">{result.kills}</div>
        </div>
        <div className="bg-slate-950/65 rounded p-2.5">
          <div className="text-slate-400">{t(lang, 'time')}</div>
          <div className="text-base font-bold text-cyan-300">{result.timeSec}s</div>
        </div>
        <div className="bg-slate-950/65 rounded p-2.5">
          <div className="text-slate-400">{t(lang, 'hull')} / {t(lang, 'accuracy')}</div>
          <div className="text-base font-bold text-emerald-300">{result.hpPct}% • {result.accuracyPct}%</div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-5 py-2.5 rounded bg-slate-950/65 border border-slate-700/50 font-mono-hud font-bold">
        <span className="text-amber-300 flex items-center gap-1.5"><Coins className="w-4 h-4" /> +{result.coinsEarned * (doubled ? 2 : 1)}</span>
        <span className="text-cyan-300 flex items-center gap-1.5"><Gem className="w-4 h-4" /> +{result.gemsEarned * (doubled ? 2 : 1)}</span>
      </div>

      <div className="mt-4 space-y-2">
        {result.victory && !doubled && (
          <button onClick={onDouble} className="w-full py-2 rounded bg-amber-500/20 border border-amber-400 text-amber-200 text-xs font-bold tracking-widest hover:bg-amber-500/30">
            {t(lang, 'doubleReward')}
          </button>
        )}
        {!result.victory && !revivedOnce && (
          <button onClick={onRevive} className="tac-btn-primary clip-chamfer-sm w-full py-2.5 font-bold tracking-widest">
            {t(lang, 'revive')}
          </button>
        )}
        <div className="flex gap-2">
          <button onClick={onRetry} className="tac-btn-secondary clip-chamfer-sm flex-1 py-2.5 text-sm font-bold">
            {t(lang, 'retry')}
          </button>
          {result.victory ? (
            <button onClick={onNext} className="tac-btn-primary clip-chamfer-sm flex-1 py-2.5 text-sm font-bold">
              {t(lang, 'nextMission')}
            </button>
          ) : (
            <button onClick={onMenu} className="tac-btn-secondary clip-chamfer-sm flex-1 py-2.5 text-sm font-bold">
              {t(lang, 'abort')}
            </button>
          )}
        </div>
        {result.victory && (
          <button onClick={onMenu} className="w-full py-1.5 text-xs text-slate-400 hover:text-white">
            {t(lang, 'abort')}
          </button>
        )}
      </div>
    </div>
  </div>
);

/* ---------- SHOP ---------- */
export const ShopScreen: React.FC<{
  save: SaveState;
  onBuy: (item: ShopItem) => void;
  onBack: () => void;
}> = ({ save, onBuy, onBack }) => {
  const lang = save.settings.language;
  return (
    <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-md flex flex-col safe-top safe-bottom safe-x py-3 animate-fade-up">
      <div className="flex items-center justify-between mb-3">
        <button onClick={onBack} className="tac-btn-secondary clip-chamfer-sm px-3.5 py-2 flex items-center gap-2 text-sm font-bold">
          <ArrowLeft className="w-4 h-4" /> {t(lang, 'back')}
        </button>
        <h2 className="text-2xl font-bold tracking-wider text-white">{t(lang, 'shop')}</h2>
        <div className="flex gap-2 font-mono-hud text-sm font-bold">
          <span className="tac-panel-soft px-3 py-1.5 rounded text-amber-300 flex items-center gap-1"><Coins className="w-4 h-4" />{save.coins.toLocaleString()}</span>
          <span className="tac-panel-soft px-3 py-1.5 rounded text-cyan-300 flex items-center gap-1"><Gem className="w-4 h-4" />{save.gems}</span>
        </div>
      </div>
      <div className="text-xs text-center text-slate-300 mb-3">
        Fair economy guarantee: every aircraft, upgrade, and zone is 100% obtainable through gameplay. No pay-to-win walls.
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 overflow-y-auto tac-scroll">
        {SHOP_ITEMS.map((it) => {
          const canAfford = !it.costGems || save.gems >= it.costGems;
          return (
            <div key={it.id} className="tac-panel clip-chamfer p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-white">{it.name}</h3>
                  {it.badge && <span className="px-2 py-0.5 rounded bg-orange-500 text-[10px] font-bold text-white">{it.badge}</span>}
                </div>
                <p className="text-xs text-slate-300 mt-1">{it.desc}</p>
                <div className="flex items-center gap-3 mt-3 font-mono-hud font-bold text-sm">
                  {it.coins > 0 && <span className="text-amber-300 flex items-center gap-1"><Coins className="w-4 h-4" />+{it.coins.toLocaleString()}</span>}
                  {it.gems > 0 && <span className="text-cyan-300 flex items-center gap-1"><Gem className="w-4 h-4" />+{it.gems}</span>}
                </div>
              </div>
              <button
                disabled={!canAfford}
                onClick={() => onBuy(it)}
                className="tac-btn-primary clip-chamfer-sm w-full mt-4 py-2 text-xs font-bold tracking-widest"
              >
                {it.priceLabel}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ---------- ACHIEVEMENTS / DAILY / LEADERBOARD ---------- */
export const RecordsScreen: React.FC<{
  save: SaveState;
  onClaimDailyLogin: () => void;
  onClaimDailyMission: (id: string) => void;
  onClaimAchievement: (id: string) => void;
  onBack: () => void;
}> = ({ save, onClaimDailyLogin, onClaimDailyMission, onClaimAchievement, onBack }) => {
  const [tab, setTab] = useState<'daily' | 'ach' | 'lb'>('daily');
  const lang = save.settings.language;
  const claimedToday = save.dailyLoginLastDate === todayKey();
  const lb = useMemo(() => buildLeaderboard(save.totalScore, getAircraftById(save.selectedAircraftId).name), [save.totalScore, save.selectedAircraftId]);

  return (
    <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-md flex flex-col safe-top safe-bottom safe-x py-3 animate-fade-up">
      <div className="flex items-center justify-between mb-3">
        <button onClick={onBack} className="tac-btn-secondary clip-chamfer-sm px-3.5 py-2 flex items-center gap-2 text-sm font-bold">
          <ArrowLeft className="w-4 h-4" /> {t(lang, 'back')}
        </button>
        <div className="flex gap-1.5">
          {([
            ['daily', t(lang, 'daily'), Calendar],
            ['ach', t(lang, 'achievements'), Award],
            ['lb', t(lang, 'leaderboard'), Trophy],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1.5 ${tab === id ? 'bg-orange-500 text-white' : 'tac-btn-secondary'}`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>
        <div className="w-16" />
      </div>

      <div className="flex-1 overflow-y-auto tac-scroll">
        {tab === 'daily' && (
          <div className="space-y-4 max-w-4xl mx-auto">
            <div className="tac-panel clip-chamfer p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-bold text-white">7-Day Login Rewards</h3>
                <button
                  disabled={claimedToday}
                  onClick={onClaimDailyLogin}
                  className="tac-btn-primary px-4 py-1.5 rounded text-xs font-bold"
                >
                  {claimedToday ? t(lang, 'claimed') : t(lang, 'claim')}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
                {DAILY_LOGIN_REWARDS.map((r, i) => {
                  const done = i < save.dailyLoginDay;
                  const current = i === save.dailyLoginDay % 7 && !claimedToday;
                  return (
                    <div key={r.day} className={`p-2 rounded border text-center ${current ? 'border-orange-400 bg-orange-500/20' : done ? 'border-emerald-500/40 bg-emerald-950/30 opacity-75' : 'border-slate-700/50 bg-slate-950/50'}`}>
                      <div className="font-mono-hud text-[10px] text-slate-400">DAY {r.day}</div>
                      <div className="font-mono-hud text-xs font-bold text-amber-300 mt-1">{r.coins}c</div>
                      <div className="font-mono-hud text-[11px] text-cyan-300">{r.gems}g</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="tac-panel clip-chamfer p-4 space-y-2.5">
              <h3 className="text-lg font-bold text-white">Daily Sortie Missions</h3>
              {DAILY_MISSIONS.map((dm) => {
                const prog = save.dailyMissionProgress[dm.id] ?? 0;
                const done = prog >= dm.target;
                const claimed = save.dailyMissionClaimed.includes(dm.id);
                return (
                  <div key={dm.id} className="bg-slate-950/60 rounded p-3 flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <div className="text-sm font-bold text-white">{dm.title}</div>
                      <div className="h-1.5 bg-slate-800 rounded overflow-hidden mt-1.5">
                        <div className="h-full bg-orange-400" style={{ width: `${Math.min(100, (prog / dm.target) * 100)}%` }} />
                      </div>
                      <div className="font-mono-hud text-[10px] text-slate-400 mt-0.5">{Math.min(prog, dm.target)} / {dm.target}</div>
                    </div>
                    <button
                      disabled={!done || claimed}
                      onClick={() => onClaimDailyMission(dm.id)}
                      className="tac-btn-primary px-3 py-1.5 rounded text-xs font-bold shrink-0"
                    >
                      {claimed ? t(lang, 'claimed') : `${dm.rewardCoins}c / ${dm.rewardGems}g`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'ach' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-4xl mx-auto">
            {ACHIEVEMENTS.map((a) => {
              const unlocked = a.check(save);
              const claimed = save.achievementsClaimed.includes(a.id);
              const [cur, max] = a.progress(save);
              return (
                <div key={a.id} className="tac-panel p-3 rounded flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white">{a.title}</div>
                    <div className="text-xs text-slate-400">{a.desc}</div>
                    <div className="font-mono-hud text-[10px] text-cyan-300 mt-1">{cur} / {max}</div>
                  </div>
                  <button
                    disabled={!unlocked || claimed}
                    onClick={() => onClaimAchievement(a.id)}
                    className="tac-btn-primary px-3 py-1.5 rounded text-[11px] font-bold shrink-0"
                  >
                    {claimed ? '✓' : unlocked ? t(lang, 'claim') : `${a.rewardGems}g`}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'lb' && (
          <div className="tac-panel clip-chamfer max-w-2xl mx-auto overflow-hidden">
            {lb.map((row) => (
              <div
                key={row.callsign}
                className={`flex items-center justify-between px-4 py-2.5 border-b border-slate-800/70 text-sm ${row.isPlayer ? 'bg-orange-500/20 text-white font-bold' : 'text-slate-200'}`}
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono-hud w-6 text-amber-300">#{row.rank}</span>
                  <div>
                    <div>{row.callsign} <span className="text-[10px] text-slate-400">[{row.country}]</span></div>
                    <div className="text-[10px] text-cyan-300">{row.aircraft}</div>
                  </div>
                </div>
                <div className="font-mono-hud font-bold text-amber-300">{row.score.toLocaleString()}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------- SETTINGS ---------- */
export const SettingsScreen: React.FC<{
  settings: SettingsState;
  onChange: (patch: Partial<SettingsState>) => void;
  onCalibrateGyro: () => void;
  onExportSave: () => void;
  onImportSave: (json: string) => void;
  onResetSave: () => void;
  onBack: () => void;
}> = ({ settings, onChange, onCalibrateGyro, onExportSave, onImportSave, onResetSave, onBack }) => {
  const lang = settings.language;
  const fileRef = useRef<HTMLInputElement>(null);

  const requestGyro = async () => {
    const dev = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof dev?.requestPermission === 'function') {
      try { await dev.requestPermission(); } catch { /* ignore */ }
    }
    onChange({ controlMode: 'tilt' });
    onCalibrateGyro();
  };

  return (
    <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 animate-fade-up">
      <div className="tac-panel clip-chamfer w-full max-w-2xl p-5 max-h-[90vh] overflow-y-auto tac-scroll space-y-4">
        <div className="flex items-center justify-between border-b border-slate-700/60 pb-2">
          <h2 className="text-2xl font-bold tracking-wider text-white">{t(lang, 'settings')}</h2>
          <button onClick={onBack} className="tac-btn-secondary px-3 py-1.5 rounded text-xs font-bold">{t(lang, 'back')}</button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          {/* Language */}
          <div>
            <label className="text-xs font-mono-hud text-slate-400 uppercase">{t(lang, 'language')}</label>
            <div className="grid grid-cols-2 gap-1.5 mt-1">
              {(Object.keys(LANGUAGE_LABELS) as Language[]).map((code) => (
                <button
                  key={code}
                  onClick={() => onChange({ language: code })}
                  className={`py-1.5 rounded text-xs font-bold ${settings.language === code ? 'bg-orange-500 text-white' : 'bg-slate-900 text-slate-300'}`}
                >
                  {LANGUAGE_LABELS[code]}
                </button>
              ))}
            </div>
          </div>

          {/* Quality */}
          <div>
            <label className="text-xs font-mono-hud text-slate-400 uppercase">{t(lang, 'quality')}</label>
            <div className="grid grid-cols-4 gap-1 mt-1">
              {(['low', 'medium', 'high', 'ultra'] as QualityTier[]).map((q) => (
                <button
                  key={q}
                  onClick={() => onChange({ quality: q })}
                  className={`py-1.5 rounded text-[11px] font-bold uppercase ${settings.quality === q ? 'bg-orange-500 text-white' : 'bg-slate-900 text-slate-300'}`}
                >
                  {q}
                </button>
              ))}
            </div>
            <div className="text-[10px] text-slate-400 mt-1">{QUALITY_PROFILES[settings.quality].targetFps}</div>
          </div>

          {/* Control Mode */}
          <div>
            <label className="text-xs font-mono-hud text-slate-400 uppercase">{t(lang, 'controls')}</label>
            <div className="flex gap-1.5 mt-1">
              <button onClick={() => onChange({ controlMode: 'joystick' })} className={`flex-1 py-1.5 rounded text-xs font-bold ${settings.controlMode === 'joystick' ? 'bg-orange-500 text-white' : 'bg-slate-900 text-slate-300'}`}>
                {t(lang, 'joystick')}
              </button>
              <button onClick={requestGyro} className={`flex-1 py-1.5 rounded text-xs font-bold ${settings.controlMode === 'tilt' ? 'bg-orange-500 text-white' : 'bg-slate-900 text-slate-300'}`}>
                {t(lang, 'tilt')}
              </button>
            </div>
          </div>

          {/* Touch Controls Visibility */}
          <div>
            <label className="text-xs font-mono-hud text-slate-400 uppercase">{t(lang, 'touchControls')}</label>
            <div className="grid grid-cols-3 gap-1 mt-1">
              {(['auto', 'always', 'never'] as const).map((m) => (
                <button key={m} onClick={() => onChange({ showTouchControls: m })} className={`py-1.5 rounded text-xs font-bold uppercase ${settings.showTouchControls === m ? 'bg-orange-500 text-white' : 'bg-slate-900 text-slate-300'}`}>
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Sliders */}
          <div>
            <div className="flex justify-between text-xs"><span>{t(lang, 'aimAssist')}</span><span className="font-mono-hud">{Math.round(settings.aimAssist * 100)}%</span></div>
            <input type="range" min={0} max={1} step={0.05} value={settings.aimAssist} onChange={(e) => onChange({ aimAssist: Number(e.target.value) })} className="w-full accent-orange-500" />
          </div>
          <div>
            <div className="flex justify-between text-xs"><span>{t(lang, 'controlSize')}</span><span className="font-mono-hud">{Math.round(settings.controlScale * 100)}%</span></div>
            <input type="range" min={0.75} max={1.35} step={0.05} value={settings.controlScale} onChange={(e) => onChange({ controlScale: Number(e.target.value) })} className="w-full accent-orange-500" />
          </div>
          <div>
            <div className="flex justify-between text-xs"><span>{t(lang, 'masterVol')}</span><span className="font-mono-hud">{Math.round(settings.masterVolume * 100)}%</span></div>
            <input type="range" min={0} max={1} step={0.05} value={settings.masterVolume} onChange={(e) => onChange({ masterVolume: Number(e.target.value) })} className="w-full accent-orange-500" />
          </div>
          <div>
            <div className="flex justify-between text-xs"><span>{t(lang, 'musicVol')}</span><span className="font-mono-hud">{Math.round(settings.musicVolume * 100)}%</span></div>
            <input type="range" min={0} max={1} step={0.05} value={settings.musicVolume} onChange={(e) => onChange({ musicVolume: Number(e.target.value) })} className="w-full accent-orange-500" />
          </div>
        </div>

        {/* Toggles */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
          {([
            ['invertY', t(lang, 'invertY')],
            ['vibration', t(lang, 'vibration')],
            ['colorblind', t(lang, 'colorblind')],
            ['batterySaver', t(lang, 'batterySaver')],
            ['showDebug', t(lang, 'debugOverlay')],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              onClick={() => onChange({ [k]: !settings[k] })}
              className={`p-2 rounded border text-left font-semibold ${settings[k] ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200' : 'border-slate-700 bg-slate-900/70 text-slate-400'}`}
            >
              {settings[k] ? '✓ ' : '○ '} {label}
            </button>
          ))}
          <button
            onClick={() => onChange({ units: settings.units === 'aviation' ? 'metric' : 'aviation' })}
            className="p-2 rounded border border-cyan-500/40 bg-cyan-950/30 text-cyan-200 font-semibold"
          >
            {t(lang, 'units')}: {settings.units === 'aviation' ? 'KTS / FT' : 'KM/H / M'}
          </button>
        </div>

        {/* Save / Cloud JSON */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-700/60">
          <button onClick={onExportSave} className="tac-btn-secondary px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> {t(lang, 'saveExport')}
          </button>
          <button onClick={() => fileRef.current?.click()} className="tac-btn-secondary px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" /> {t(lang, 'saveImport')}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              f.text().then(onImportSave);
            }}
          />
          <button onClick={onResetSave} className="ml-auto px-3 py-1.5 rounded border border-red-500/50 text-red-300 hover:bg-red-950/50 text-xs font-bold flex items-center gap-1.5">
            <Trash2 className="w-3.5 h-3.5" /> {t(lang, 'resetSave')}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------- ENGINEERING DOCS, VALIDATOR & DELIVERABLES ---------- */
export const DocsScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [tab, setTab] = useState<'tests' | 'balance' | 'reality' | 'pipeline' | 'build' | 'roadmap'>('tests');
  const tests = useMemo(() => runSelfTests(), []);
  const issues = useMemo(() => runStaticValidation(), []);

  return (
    <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md flex flex-col safe-top safe-bottom safe-x py-3 animate-fade-up">
      <div className="flex items-center justify-between gap-2 mb-3">
        <button onClick={onBack} className="tac-btn-secondary clip-chamfer-sm px-3.5 py-2 flex items-center gap-2 text-sm font-bold">
          <ArrowLeft className="w-4 h-4" /> BACK
        </button>
        <div className="flex items-center gap-1.5 text-orange-400 font-bold tracking-wider">
          <FileCode2 className="w-5 h-5" /> ENGINEERING SPECS & DELIVERABLES
        </div>
        <div className="w-16" />
      </div>

      <div className="flex gap-1.5 overflow-x-auto tac-scroll pb-2">
        {([
          ['tests', 'Tests & Validator'],
          ['balance', 'Balancing Sheet'],
          ['reality', 'Reality Checklist'],
          ['pipeline', 'Asset Pipeline'],
          ['build', 'iOS / Android Build'],
          ['roadmap', 'Roadmap'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`shrink-0 px-3 py-1.5 rounded text-xs font-bold ${tab === id ? 'bg-orange-500 text-white' : 'tac-btn-secondary'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 tac-panel clip-chamfer p-4 overflow-y-auto tac-scroll text-xs space-y-3">
        {tab === 'tests' && (
          <>
            <h3 className="text-base font-bold text-white flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-400" /> Automated Unit & Simulation Checks</h3>
            <div className="space-y-1.5">
              {tests.map((r) => (
                <div key={r.name} className="bg-slate-950/60 p-2.5 rounded flex items-start justify-between gap-2 border border-slate-800">
                  <div>
                    <div className="font-bold text-white flex items-center gap-1.5">
                      {r.passed ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <XCircle className="w-3.5 h-3.5 text-red-400" />}
                      {r.name}
                    </div>
                    <div className="text-slate-400 font-mono-hud text-[11px] mt-0.5">{r.detail}</div>
                  </div>
                  <span className={`font-mono-hud font-bold ${r.passed ? 'text-emerald-400' : 'text-red-400'}`}>{r.passed ? 'PASS' : 'FAIL'}</span>
                </div>
              ))}
            </div>
            <h3 className="text-base font-bold text-white pt-2">Scale & Placement Validator (1 unit = 1 meter)</h3>
            {issues.map((iss, i) => (
              <div key={i} className="bg-slate-950/60 p-2.5 rounded border border-emerald-500/30 font-mono-hud text-[11px] text-emerald-300">
                [{iss.severity.toUpperCase()}] {iss.target}: {iss.message}
              </div>
            ))}
          </>
        )}

        {tab === 'balance' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono-hud text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-slate-700 text-orange-400">
                  <th className="py-1.5 pr-3">Aircraft</th>
                  <th>Tier</th>
                  <th>Len(m)</th>
                  <th>Max m/s</th>
                  <th>HP/ARM</th>
                  <th>Gun</th>
                  <th>MSL</th>
                  <th>BMB</th>
                  <th>Unlock</th>
                  <th>Lv2 Eng</th>
                </tr>
              </thead>
              <tbody>
                {AIRCRAFT_ROSTER.map((a) => (
                  <tr key={a.id} className="border-b border-slate-800/70 text-slate-200">
                    <td className="py-1.5 pr-3 font-bold text-white">{a.name}</td>
                    <td>T{a.tier}</td>
                    <td>{a.dimensions.lengthM}</td>
                    <td>{a.afterburnerSpeedMs}</td>
                    <td>{a.maxHp}/{a.maxArmor}</td>
                    <td>{a.gunDamage}×{a.gunFireRate}/s</td>
                    <td>{a.missileCount} ({a.missileDamage})</td>
                    <td>{a.bombCount} ({a.bombDamage})</td>
                    <td>{a.unlock.unlockedByDefault ? 'FREE' : `${a.unlock.coins}c`}</td>
                    <td>{getUpgradeCost(a, 'engine', 1)}c</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'reality' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-slate-700 text-orange-400 font-mono-hud">
                  <th className="py-1.5 pr-2">Asset</th>
                  <th>Scale</th>
                  <th>PBR</th>
                  <th>Working Mechanisms</th>
                  <th>Damage</th>
                  <th>LOD</th>
                </tr>
              </thead>
              <tbody>
                {REALITY_CHECKLIST.map((r) => (
                  <tr key={r.asset} className="border-b border-slate-800/70">
                    <td className="py-1.5 pr-2 font-bold text-white">{r.asset}</td>
                    <td className="font-mono-hud text-cyan-300">{r.scale}</td>
                    <td>{r.pbr ? '✓' : '—'}</td>
                    <td className="text-slate-300">{r.movingParts}</td>
                    <td>{r.damageStates ? '✓' : '—'}</td>
                    <td className="text-slate-400">{r.lod}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-slate-400 mt-3">
              <strong>Honest Technical Boundaries (WebGL/Mobile):</strong> Full-fidelity PBR/physics/AI runs near the player; distant terrain uses fog-blended vertex-colored heightmaps, instanced vegetation, and quality-tiered shadow/water segment budgets (see Low–Ultra presets in Settings).
            </p>
          </div>
        )}

        {tab === 'pipeline' && (
          <div className="space-y-2 text-slate-200 leading-relaxed">
            <p><strong className="text-orange-300">Authoring Workflow:</strong> Blender/Maya (hard-surface modeling, 1u=1m, Y-up, -Z forward) → Substance 3D Painter (PBR Metallic/Roughness: Albedo, Normal, ORM packed AO/Roughness/Metallic) → Gaea/World Machine (eroded DEM heightmaps from SRTM/ASTER) → glTF 2.0 + KTX2/BasisU (ASTC/ETC2 on mobile).</p>
            <p><strong className="text-orange-300">Naming Convention:</strong> <code className="text-cyan-300">SM_AC_FalconX1_LOD0.glb</code>, <code className="text-cyan-300">T_AC_FalconX1_Albedo_2K.ktx2</code>, <code className="text-cyan-300">MI_AC_FalconX1_Std</code>.</p>
            <p><strong className="text-orange-300">Polycount Budgets (LOD0 / LOD1 / LOD2):</strong> Player jet 28k/12k/4k tris (2K PBR); Enemy jet 10k/4k/1.2k (1K); Warship/Boss 35k/14k/4k (2K); Ground vehicle 6k/2k/600 (1K); Skyscraper 1.5k/400/12 (atlas).</p>
            <p><strong className="text-orange-300">Placeholder Sourcing Note:</strong> This playable build synthesizes 100% original procedural 3D meshes, PBR canvas maps, GLSL shaders, and Web Audio SFX with zero third-party copyrighted assets. For AAA production, swap procedural meshes with licensed Quixel Megascans / custom Blender glTFs and FMOD/Wwise stems (verify commercial license per store).</p>
          </div>
        )}

        {tab === 'build' && (
          <div className="space-y-2 text-slate-200 leading-relaxed">
            <p><strong className="text-orange-300">WebGL Production Build:</strong> <code className="text-cyan-300">npm run build</code> outputs a self-contained bundle in <code className="text-cyan-300">dist/</code>.</p>
            <p><strong className="text-orange-300">Android (Capacitor 6 + WebGL2):</strong> Run <code className="text-cyan-300">npm i @capacitor/core @capacitor/cli @capacitor/android</code> → <code className="text-cyan-300">npx cap init Skystrike com.studio.skystrike</code> → <code className="text-cyan-300">npx cap add android</code> → <code className="text-cyan-300">npm run build && npx cap sync android</code> → open in Android Studio, enable hardware acceleration, set <code className="text-cyan-300">screenOrientation="sensorLandscape"</code>, sign AAB for Play Console (target API 35).</p>
            <p><strong className="text-orange-300">iOS (Capacitor + WKWebView Metal):</strong> <code className="text-cyan-300">npx cap add ios && npx cap sync ios</code> → open Xcode, add <code className="text-cyan-300">NSMotionUsageDescription</code> for gyro steering, enable landscape + portrait orientations, archive & upload via TestFlight.</p>
            <p><strong className="text-orange-300">Unity URP Parity:</strong> The modular <code className="text-cyan-300">src/data/*.ts</code> definitions map 1:1 to Unity <code className="text-cyan-300">ScriptableObject</code> assets (AircraftSO, EnemySO, ZoneSO, MissionSO). See <code className="text-cyan-300">docs/BUILD_GUIDE.md</code> in the repository.</p>
          </div>
        )}

        {tab === 'roadmap' && (
          <div className="space-y-2 text-slate-200">
            <div className="p-2.5 rounded bg-slate-950/60 border-l-2 border-emerald-400"><strong>v1.0 (Current Vertical Slice + Full Data):</strong> 10 aircraft, 5 zones / 55 missions, 5 multi-phase bosses, 4 languages, PBR procedural engine, 360° hangar, save/load, validators.</div>
            <div className="p-2.5 rounded bg-slate-950/60 border-l-2 border-cyan-400"><strong>v1.1 (Month 1–2):</strong> High-poly Blender glTF aircraft swap, KTX2/ASTC texture streaming, SRTM/OSM real-tile importer, FMOD orchestral stems & voiced radio packs.</div>
            <div className="p-2.5 rounded bg-slate-950/60 border-l-2 border-orange-400"><strong>v1.2 (Month 3–4):</strong> Zone 6 "Emerald Monsoon" (dynamic thunderstorm + carrier night traps), seasonal live-ops events, squadron clans, cloud save (Firebase/Play Games/Game Center).</div>
            <div className="p-2.5 rounded bg-slate-950/60 border-l-2 border-purple-400"><strong>v1.3 (Month 5–6):</strong> Real-time 4v4 PvP Dogfight Arena (rollback/lag-compensated UDP), replay photo mode, custom livery decal editor, full cockpit 3D MFD instruments.</div>
          </div>
        )}
      </div>
    </div>
  );
};
