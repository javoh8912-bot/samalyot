import React from 'react';
import {
  ArrowLeft,
  Cloud,
  Coins,
  Gem,
  Lock,
  MapPin,
  Play,
  Skull,
  Star,
  Target,
  Wind,
} from 'lucide-react';
import { getAircraftById } from '../data/aircraft';
import { ENEMY_DEFS } from '../data/enemies';
import { t } from '../data/i18n';
import { getTotalStars, isMissionUnlocked } from '../data/saveSystem';
import { Difficulty, MissionDef, SaveState, ZoneDef } from '../data/types';
import { ZONES } from '../data/zones';

interface ZoneSelectProps {
  save: SaveState;
  activeZoneId: string;
  onSelectZone: (id: string) => void;
  onSelectMission: (mission: MissionDef) => void;
  onBack: () => void;
}

export const ZoneSelectScreen: React.FC<ZoneSelectProps> = ({
  save,
  activeZoneId,
  onSelectZone,
  onSelectMission,
  onBack,
}) => {
  const lang = save.settings.language;
  const totalStars = getTotalStars(save);
  const zone = ZONES.find((z) => z.id === activeZoneId) ?? ZONES[0];
  const zoneLocked = totalStars < zone.unlockStars;

  return (
    <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-sm flex flex-col safe-top safe-bottom safe-x py-3 animate-fade-up">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <button onClick={onBack} className="tac-btn-secondary clip-chamfer-sm px-3.5 py-2 flex items-center gap-2 text-sm font-bold tracking-wider">
          <ArrowLeft className="w-4 h-4" /> {t(lang, 'back')}
        </button>
        <div className="text-center">
          <div className="font-mono-hud text-[10px] tracking-[0.25em] text-orange-400">GLOBAL CAMPAIGN</div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-wider text-white">{t(lang, 'selectZone')}</h2>
        </div>
        <div className="tac-panel-soft px-3 py-1.5 rounded flex items-center gap-1.5 font-mono-hud text-sm font-bold text-amber-300">
          <Star className="w-4 h-4 fill-amber-300" /> {totalStars} / {ZONES.length * 33}
        </div>
      </div>

      {/* Zone Tabs */}
      <div className="flex gap-2 overflow-x-auto tac-scroll pb-2">
        {ZONES.map((z) => {
          const locked = totalStars < z.unlockStars;
          const active = z.id === zone.id;
          const zStars = z.missions.reduce((s, m) => s + (save.missions[m.id]?.stars ?? 0), 0);
          return (
            <button
              key={z.id}
              onClick={() => onSelectZone(z.id)}
              className={`shrink-0 w-48 p-2.5 rounded border text-left transition ${
                active ? 'bg-slate-900/95 border-orange-400 shadow-lg shadow-orange-500/20' : 'bg-slate-950/75 border-slate-700/60 hover:border-slate-500'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-mono-hud">
                <span style={{ color: z.accentColor }}>ZONE 0{z.index}</span>
                {locked ? (
                  <span className="text-slate-400 flex items-center gap-0.5"><Lock className="w-3 h-3" /> {z.unlockStars}★</span>
                ) : (
                  <span className="text-amber-300">{zStars}/33★</span>
                )}
              </div>
              <div className="text-base font-bold text-white truncate">{z.name}</div>
              <div className="text-[10px] text-slate-400 truncate">{z.subtitle}</div>
            </button>
          );
        })}
      </div>

      {/* Active Zone Details + 11 Mission Grid */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-3 mt-1">
        {/* Zone Intel Card */}
        <div className="tac-panel clip-chamfer p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 font-mono-hud text-xs" style={{ color: zone.accentColor }}>
              <MapPin className="w-4 h-4" /> {zone.regionRef}
            </div>
            <h3 className="text-2xl font-bold text-white mt-1">{zone.name}</h3>
            <p className="text-sm text-slate-300 mt-1">{zone.subtitle}</p>

            <div className="grid grid-cols-2 gap-2 mt-4 font-mono-hud text-xs">
              <div className="bg-slate-950/60 rounded p-2">
                <div className="text-slate-400 text-[10px] flex items-center gap-1"><Cloud className="w-3 h-3" /> WEATHER</div>
                <div className="text-white uppercase font-bold mt-0.5">{zone.weather.replace('_', ' ')}</div>
              </div>
              <div className="bg-slate-950/60 rounded p-2">
                <div className="text-slate-400 text-[10px] flex items-center gap-1"><Wind className="w-3 h-3" /> WIND</div>
                <div className="text-white font-bold mt-0.5">{Math.round(Math.hypot(zone.windMs[0], zone.windMs[1]))} m/s</div>
              </div>
            </div>

            <div className="mt-3 p-2.5 rounded bg-slate-950/60 border border-slate-700/50 text-xs">
              <div className="text-[10px] font-mono-hud text-orange-400 uppercase">Hazards</div>
              <div className="text-slate-200 mt-0.5">{zone.hazard}</div>
            </div>
          </div>

          <div className="mt-3 p-2.5 rounded bg-red-950/40 border border-red-500/40 flex items-center gap-2.5">
            <Skull className="w-6 h-6 text-red-400 shrink-0" />
            <div>
              <div className="text-[10px] font-mono-hud text-red-300">ZONE BOSS</div>
              <div className="text-sm font-bold text-white">{zone.bossName}</div>
            </div>
          </div>
        </div>

        {/* Missions Grid */}
        <div className="lg:col-span-2 tac-panel clip-chamfer p-4 overflow-y-auto tac-scroll">
          {zoneLocked ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-10">
              <Lock className="w-12 h-12 text-slate-500 mb-3" />
              <div className="text-xl font-bold text-white">{t(lang, 'locked')}</div>
              <div className="text-sm text-slate-300 mt-1">
                {zone.unlockStars} {t(lang, 'starsRequired')} ({totalStars}/{zone.unlockStars})
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {zone.missions.map((m) => {
                const unlocked = isMissionUnlocked(save, zone.id, m.index, zone.unlockStars);
                const prog = save.missions[m.id];
                const stars = prog?.stars ?? 0;
                return (
                  <button
                    key={m.id}
                    disabled={!unlocked}
                    onClick={() => onSelectMission(m)}
                    className={`p-3 rounded border text-left transition flex flex-col justify-between min-h-[104px] ${
                      m.isBoss
                        ? unlocked
                          ? 'col-span-2 bg-gradient-to-br from-red-950/80 to-orange-950/70 border-red-500/70 hover:border-amber-400'
                          : 'col-span-2 bg-slate-950/60 border-slate-800 opacity-55'
                        : unlocked
                        ? 'bg-slate-950/70 border-slate-700/70 hover:border-orange-400 hover:-translate-y-0.5'
                        : 'bg-slate-950/45 border-slate-800/80 opacity-50 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono-hud">
                      <span className={m.isBoss ? 'text-red-400 font-bold' : 'text-orange-400'}>{m.code}</span>
                      {!unlocked ? (
                        <Lock className="w-3 h-3 text-slate-500" />
                      ) : (
                        <div className="flex gap-0.5">
                          {[1, 2, 3].map((s) => (
                            <Star
                              key={s}
                              className={`w-3 h-3 ${s <= stars ? 'text-amber-300 fill-amber-300' : 'text-slate-700'}`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white leading-tight line-clamp-2">{m.name}</div>
                      <div className="text-[10px] uppercase tracking-wider text-cyan-300 mt-1">
                        {t(lang, m.type)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface BriefingProps {
  zone: ZoneDef;
  mission: MissionDef;
  save: SaveState;
  onDifficulty: (d: Difficulty) => void;
  onLaunch: () => void;
  onOpenHangar: () => void;
  onBack: () => void;
}

export const BriefingScreen: React.FC<BriefingProps> = ({
  zone,
  mission,
  save,
  onDifficulty,
  onLaunch,
  onOpenHangar,
  onBack,
}) => {
  const lang = save.settings.language;
  const ac = getAircraftById(save.selectedAircraftId);
  const threatCounts = new Map<string, number>();
  for (const sp of mission.spawns) {
    const name = ENEMY_DEFS[sp.type].name;
    threatCounts.set(name, (threatCounts.get(name) ?? 0) + sp.count);
  }

  return (
    <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-4 animate-fade-up">
      <div className="tac-panel clip-chamfer w-full max-w-2xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto tac-scroll">
        <div className="flex items-center justify-between border-b border-slate-700/60 pb-3">
          <div>
            <div className="font-mono-hud text-[11px] tracking-widest text-orange-400">
              {zone.name.toUpperCase()} • {mission.code} • {t(lang, mission.type).toUpperCase()}
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">{mission.name}</h2>
          </div>
          <button onClick={onBack} className="tac-btn-secondary px-3 py-1.5 rounded text-xs font-bold">
            {t(lang, 'back')}
          </button>
        </div>

        <p className="text-sm text-slate-200 leading-relaxed mt-4">{mission.briefing}</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
          <div className="bg-slate-950/60 rounded p-3 border border-slate-700/50">
            <div className="text-[10px] font-mono-hud text-cyan-300 flex items-center gap-1 uppercase">
              <Target className="w-3.5 h-3.5" /> {t(lang, 'objective')}
            </div>
            <div className="text-sm font-bold text-white mt-1">{mission.objectiveLabel}</div>
            <div className="text-[11px] text-slate-400 mt-2 space-y-0.5 font-mono-hud">
              <div>★ Clear mission</div>
              <div>★★ Finish under {mission.parTimeSec}s</div>
              <div>★★★ Hull ≥ 50%</div>
            </div>
          </div>

          <div className="bg-slate-950/60 rounded p-3 border border-slate-700/50">
            <div className="text-[10px] font-mono-hud text-red-400 uppercase">Hostile Intel</div>
            <div className="mt-1.5 space-y-1 text-xs">
              {Array.from(threatCounts.entries()).map(([name, count]) => (
                <div key={name} className="flex justify-between">
                  <span className="text-slate-200 truncate">{name}</span>
                  <span className="font-mono-hud text-orange-300 font-bold">×{count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Difficulty + Aircraft + Rewards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
          <div className="bg-slate-950/60 rounded p-3">
            <div className="text-[10px] font-mono-hud text-slate-400 uppercase mb-1.5">{t(lang, 'difficulty')}</div>
            <div className="flex gap-1">
              {(['rookie', 'veteran', 'ace'] as Difficulty[]).map((d) => (
                <button
                  key={d}
                  onClick={() => onDifficulty(d)}
                  className={`flex-1 py-1.5 rounded text-[11px] font-bold uppercase ${
                    save.difficulty === d ? 'bg-orange-500 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {t(lang, d)}
                </button>
              ))}
            </div>
          </div>

          <button onClick={onOpenHangar} className="bg-slate-950/60 hover:border-orange-400 border border-slate-700/50 rounded p-3 text-left transition">
            <div className="text-[10px] font-mono-hud text-slate-400 uppercase">Aircraft (Tap to change)</div>
            <div className="text-sm font-bold text-white mt-0.5">{ac.name}</div>
            <div className="text-[10px] text-cyan-300">{ac.specialName}</div>
          </button>

          <div className="bg-slate-950/60 rounded p-3">
            <div className="text-[10px] font-mono-hud text-slate-400 uppercase">{t(lang, 'rewards')}</div>
            <div className="flex items-center gap-3 mt-1 font-mono-hud font-bold">
              <span className="text-amber-300 flex items-center gap-1"><Coins className="w-4 h-4" />{mission.rewardCoins}</span>
              <span className="text-cyan-300 flex items-center gap-1"><Gem className="w-4 h-4" />{mission.rewardGems}</span>
            </div>
          </div>
        </div>

        <button
          onClick={onLaunch}
          className="tac-btn-primary clip-chamfer w-full mt-5 py-3.5 text-lg font-bold tracking-[0.2em] flex items-center justify-center gap-2"
        >
          <Play className="w-5 h-5 fill-white" /> {t(lang, 'launch')}
        </button>
      </div>
    </div>
  );
};
