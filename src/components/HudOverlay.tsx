import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Crosshair,
  Flame,
  Pause,
  Radio,
  Shield,
  Sparkles,
  Target,
  Zap,
  Bomb,
} from 'lucide-react';
import { t } from '../data/i18n';
import { HudSnapshot, SettingsState } from '../data/types';
import { TouchInputState } from '../game/engine';

interface HudOverlayProps {
  hud: HudSnapshot;
  settings: SettingsState;
  touchRef: TouchInputState;
  onPause: () => void;
  onToggleCamera: () => void;
  onFireMissile: () => void;
  onDropBomb: () => void;
  onFlare: () => void;
  onSpecial: () => void;
  onCycleTarget: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  settings,
  touchRef,
  onPause,
  onToggleCamera,
  onFireMissile,
  onDropBomb,
  onFlare,
  onSpecial,
  onCycleTarget,
}) => {
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const joyOrigin = useRef<{ id: number; cx: number; cy: number } | null>(null);

  useEffect(() => {
    const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    setIsTouchDevice(touch);
  }, []);

  const showTouch =
    settings.showTouchControls === 'always' ||
    (settings.showTouchControls === 'auto' && isTouchDevice);

  const lang = settings.language;
  const cb = settings.colorblind;
  const enemyCol = cb ? '#ff9d2e' : '#ff3b4e';
  const allyCol = cb ? '#38d9ff' : '#42f59b';
  const lockCol = cb ? '#ffd43b' : '#ff6a1a';

  const speedVal = settings.units === 'aviation' ? Math.round(hud.speedMs * 1.94384) : Math.round(hud.speedMs * 3.6);
  const speedUnit = settings.units === 'aviation' ? 'KTS' : 'KM/H';
  const altVal = settings.units === 'aviation' ? Math.round(hud.altitudeM * 3.28084) : Math.round(hud.altitudeM);
  const altUnit = settings.units === 'aviation' ? 'FT' : 'M';

  const lockedTarget = hud.targets.find((tg) => tg.isLockedTarget);
  const isLocked = Boolean(lockedTarget && lockedTarget.lockProgress >= 0.95);

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyOrigin.current = { id: e.pointerId, cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY, rect.width * 0.42);
  };
  const updateJoy = (clientX: number, clientY: number, maxR: number) => {
    if (!joyOrigin.current) return;
    let dx = clientX - joyOrigin.current.cx;
    let dy = clientY - joyOrigin.current.cy;
    const len = Math.hypot(dx, dy);
    if (len > maxR) {
      dx = (dx / len) * maxR;
      dy = (dy / len) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    touchRef.joyX = dx / maxR;
    touchRef.joyY = -dy / maxR;
  };
  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOrigin.current || joyOrigin.current.id !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    updateJoy(e.clientX, e.clientY, rect.width * 0.42);
  };
  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyOrigin.current?.id === e.pointerId) {
      joyOrigin.current = null;
      setJoyKnob({ x: 0, y: 0 });
      touchRef.joyX = 0;
      touchRef.joyY = 0;
    }
  };

  const scale = settings.controlScale;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden select-none">
      {/* Cloud fly-through canopy mist */}
      {hud.inCloud > 0.02 && (
        <div
          className="absolute inset-0 bg-slate-100/80 transition-opacity duration-100"
          style={{ opacity: hud.inCloud * 0.55 }}
        />
      )}

      {/* Damage red vignette flash */}
      {hud.damageFlash > 0.02 && (
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(ellipse at center, transparent 45%, rgba(255,40,56,${hud.damageFlash * 0.55}) 100%)`,
          }}
        />
      )}

      {/* Subtle cinematic edge vignette */}
      <div className="absolute inset-0 hud-vignette" />

      {/* Projected 3D Target Reticles & Off-screen Arrows */}
      {hud.targets.map((tg) => {
        const col = tg.isAlly ? allyCol : tg.isLockedTarget && tg.lockProgress >= 0.95 ? lockCol : enemyCol;
        if (tg.onScreen) {
          const size = tg.isBoss ? 52 : tg.isLockedTarget ? 38 : 26;
          return (
            <div
              key={tg.id}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${tg.screenX * 100}%`, top: `${tg.screenY * 100}%` }}
            >
              <div
                className="relative flex items-center justify-center"
                style={{
                  width: size,
                  height: size,
                  border: `1.5px solid ${col}`,
                  transform: tg.domain === 'ground' || tg.domain === 'sea' ? 'rotate(45deg)' : undefined,
                  borderRadius: tg.isAlly ? '999px' : '2px',
                  boxShadow: tg.isLockedTarget ? `0 0 12px ${col}` : undefined,
                }}
              >
                {tg.isLockedTarget && (
                  <svg
                    className="absolute -inset-2"
                    viewBox="0 0 48 48"
                    style={{ transform: tg.domain !== 'air' ? 'rotate(-45deg)' : undefined }}
                  >
                    <circle
                      cx="24"
                      cy="24"
                      r="20"
                      fill="none"
                      stroke={col}
                      strokeWidth="2.5"
                      strokeDasharray={125.6}
                      strokeDashoffset={125.6 * (1 - tg.lockProgress)}
                      strokeLinecap="round"
                      transform="rotate(-90 24 24)"
                    />
                  </svg>
                )}
              </div>
              <div
                className="absolute left-1/2 -translate-x-1/2 top-full mt-1 whitespace-nowrap font-mono-hud text-[10px] leading-tight text-center drop-shadow"
                style={{ color: col }}
              >
                <div className="font-bold tracking-wider">
                  {tg.isLockedTarget && tg.lockProgress >= 0.95 ? 'LOCK ' : ''}
                  {tg.distanceM >= 1000 ? `${(tg.distanceM / 1000).toFixed(1)}km` : `${tg.distanceM}m`}
                </div>
                {(tg.isLockedTarget || tg.isBoss || tg.isAlly) && (
                  <div className="w-12 h-1 bg-black/60 mx-auto mt-0.5 rounded overflow-hidden">
                    <div className="h-full" style={{ width: `${tg.hpPct * 100}%`, background: col }} />
                  </div>
                )}
                {tg.aiState && <div className="text-[9px] text-cyan-300">{tg.aiState}</div>}
              </div>
            </div>
          );
        }

        // Off-screen directional indicator for nearest/boss/ally
        if (!tg.isBoss && !tg.isAlly && tg.distanceM > 3200) return null;
        let ax = tg.screenX - 0.5;
        let ay = tg.screenY - 0.5;
        if (!tg.inFront) {
          ax = -ax;
          ay = -ay;
        }
        const ang = Math.atan2(ay, ax);
        const ex = 50 + Math.cos(ang) * 43;
        const ey = 50 + Math.sin(ang) * 40;
        return (
          <div
            key={tg.id}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${ex}%`, top: `${ey}%`, transform: `translate(-50%,-50%) rotate(${(ang * 180) / Math.PI + 90}deg)` }}
          >
            <div
              style={{
                width: 0,
                height: 0,
                borderLeft: '6px solid transparent',
                borderRight: '6px solid transparent',
                borderBottom: `11px solid ${col}`,
                opacity: tg.isBoss ? 0.95 : 0.65,
              }}
            />
          </div>
        );
      })}

      {/* CCIP Bomb impact marker */}
      {hud.ccip?.visible && (
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full border border-dashed border-amber-300/85 flex items-center justify-center"
          style={{ left: `${hud.ccip.x * 100}%`, top: `${hud.ccip.y * 100}%` }}
        >
          <div className="w-1.5 h-1.5 rounded-full bg-amber-300" />
        </div>
      )}

      {/* Center Boresight + Attitude Horizon + Hit Marker */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div
          className="relative w-44 h-24 flex items-center justify-center"
          style={{ transform: `rotate(${-hud.rollDeg}deg)` }}
        >
          <div
            className="w-40 h-px bg-emerald-300/55 relative"
            style={{ transform: `translateY(${Math.max(-36, Math.min(36, hud.pitchDeg * 1.1))}px)` }}
          >
            <div className="absolute left-0 -top-1 w-3 h-2 border-l border-t border-emerald-300/70" />
            <div className="absolute right-0 -top-1 w-3 h-2 border-r border-t border-emerald-300/70" />
          </div>
        </div>
        {/* Static gun pipper */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="w-5 h-5 rounded-full border border-emerald-300/85 flex items-center justify-center">
            <div className="w-1 h-1 rounded-full bg-emerald-300" />
          </div>
          {hud.hitMarker > 0.05 && (
            <div
              className="absolute -inset-2"
              style={{ opacity: hud.hitMarker }}
            >
              <div className="absolute top-0 left-0 w-2.5 h-0.5 bg-amber-300 rotate-45 origin-left" />
              <div className="absolute top-0 right-0 w-2.5 h-0.5 bg-amber-300 -rotate-45 origin-right" />
              <div className="absolute bottom-0 left-0 w-2.5 h-0.5 bg-amber-300 -rotate-45 origin-left" />
              <div className="absolute bottom-0 right-0 w-2.5 h-0.5 bg-amber-300 rotate-45 origin-right" />
            </div>
          )}
          {hud.killFlash > 0.05 && (
            <div
              className="absolute left-1/2 -translate-x-1/2 -top-8 font-mono-hud text-xs font-bold tracking-widest text-amber-300"
              style={{ opacity: hud.killFlash }}
            >
              SPLASH!
            </div>
          )}
        </div>
      </div>

      {/* Top Bar: Objective, Heading Tape, Score, Pause */}
      <div className="absolute top-0 left-0 right-0 safe-top safe-x flex items-start justify-between gap-2 pt-2">
        {/* Objective */}
        <div className="tac-panel-soft clip-chamfer-sm px-3 py-1.5 max-w-[44%]">
          <div className="flex items-center gap-2 text-[10px] font-mono-hud tracking-widest text-orange-400 uppercase">
            <Target className="w-3 h-3" />
            <span>{hud.waveText ?? t(lang, 'objective')}</span>
            <span className="text-slate-400">• {formatTime(hud.timeSec)}</span>
          </div>
          <div className="text-xs sm:text-sm font-semibold text-white truncate">{hud.objectiveText}</div>
          <div className="font-mono-hud text-xs text-cyan-300 font-bold">{hud.objectiveProgress}</div>
        </div>

        {/* Heading Compass */}
        <div className="tac-panel-soft px-3 py-1 rounded text-center hidden sm:block">
          <div className="font-mono-hud text-[10px] text-slate-400 tracking-widest">HDG</div>
          <div className="font-mono-hud text-base font-bold text-emerald-300 leading-none">
            {String(Math.round(hud.headingDeg)).padStart(3, '0')}°
          </div>
        </div>

        {/* Score & Controls */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <div className="tac-panel-soft clip-chamfer-sm px-2.5 py-1 text-right">
            <div className="font-mono-hud text-[9px] text-slate-400">{t(lang, 'score')}</div>
            <div className="font-mono-hud text-sm font-bold text-amber-300 leading-none">
              {hud.score.toLocaleString()}
            </div>
          </div>
          <button
            onClick={onToggleCamera}
            className="tac-btn-secondary w-9 h-9 rounded flex items-center justify-center"
            title="Camera (C)"
          >
            <Camera className="w-4 h-4" />
          </button>
          <button
            onClick={onPause}
            className="tac-btn-secondary w-9 h-9 rounded flex items-center justify-center"
            title="Pause (P/Esc)"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Boss Multi-Phase HP Bar */}
      {hud.boss && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 w-[min(90vw,460px)] tac-panel px-3 py-2 clip-chamfer-sm">
          <div className="flex items-center justify-between text-xs font-bold tracking-wider">
            <span className="text-red-400 truncate">{hud.boss.name}</span>
            <span className="font-mono-hud text-amber-300">
              P{hud.boss.phase}/{hud.boss.maxPhases}
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-950 rounded overflow-hidden mt-1 border border-red-500/40">
            <div
              className="h-full bg-gradient-to-r from-red-600 via-orange-500 to-amber-400 transition-all duration-100"
              style={{ width: `${hud.boss.hpPct * 100}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono-hud mt-0.5">
            <span className="text-cyan-300">WEAK PT: {hud.boss.weakPoint}</span>
            {hud.boss.telegraph && (
              <span className="text-amber-300 font-bold animate-warn">⚠ {hud.boss.telegraph}</span>
            )}
          </div>
        </div>
      )}

      {/* Escort Ally Bar */}
      {hud.escortHpPct !== undefined && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 w-60 tac-panel-soft px-3 py-1 rounded">
          <div className="flex justify-between text-[10px] font-mono-hud text-cyan-300">
            <span>ALBATROSS-4</span>
            <span>{hud.escortHpPct}%</span>
          </div>
          <div className="w-full h-1.5 bg-slate-900 rounded overflow-hidden mt-0.5">
            <div className="h-full bg-cyan-400" style={{ width: `${hud.escortHpPct}%` }} />
          </div>
        </div>
      )}

      {/* Critical Warnings */}
      <div className="absolute top-32 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1">
        {hud.incomingMissiles > 0 && (
          <div className="animate-warn px-3 py-1 rounded bg-red-600/85 border border-red-300 font-mono-hud text-xs font-bold tracking-widest text-white shadow-lg">
            ⚠ {t(lang, 'missileInbound')} ({hud.incomingMissiles}) — FLARE [X]
          </div>
        )}
        {hud.stallWarning && (
          <div className="animate-warn px-3 py-0.5 rounded bg-amber-600/85 font-mono-hud text-xs font-bold text-white">
            {t(lang, 'stall')}
          </div>
        )}
        {hud.boundaryWarning && (
          <div className="animate-warn px-3 py-0.5 rounded bg-orange-600/85 font-mono-hud text-xs font-bold text-white">
            {t(lang, 'returnAo')}
          </div>
        )}
        {hud.gunOverheated && (
          <div className="px-2.5 py-0.5 rounded bg-red-900/80 border border-red-400/60 font-mono-hud text-[11px] text-red-200">
            {t(lang, 'overheat')}
          </div>
        )}
      </div>

      {/* Left Flank: Airspeed, Hull/Armor, Subsystems, Radar */}
      <div className="absolute left-3 top-1/2 -translate-y-1/2 flex flex-col gap-2">
        <div className="tac-panel-soft px-2.5 py-1.5 rounded border-l-2 border-emerald-400">
          <div className="font-mono-hud text-[9px] text-slate-400">SPD ({speedUnit})</div>
          <div className="font-mono-hud text-xl font-bold text-emerald-300 leading-none">{speedVal}</div>
          <div className="font-mono-hud text-[10px] text-cyan-300 mt-0.5">
            {hud.gLoad.toFixed(1)}G • {Math.round(hud.throttle * 100)}%
          </div>
        </div>

        {/* Hull / Armor / Boost */}
        <div className="tac-panel-soft px-2.5 py-1.5 rounded w-32 space-y-1">
          <div>
            <div className="flex justify-between font-mono-hud text-[9px]">
              <span className="text-emerald-300">{t(lang, 'hull')}</span>
              <span>{hud.hp}/{hud.maxHp}</span>
            </div>
            <div className="h-1.5 bg-slate-900 rounded overflow-hidden">
              <div
                className="h-full transition-all"
                style={{
                  width: `${(hud.hp / hud.maxHp) * 100}%`,
                  background: hud.hp / hud.maxHp < 0.3 ? '#ff3b4e' : '#42f59b',
                }}
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between font-mono-hud text-[9px]">
              <span className="text-cyan-300">ARM</span>
              <span>{hud.armor}</span>
            </div>
            <div className="h-1.5 bg-slate-900 rounded overflow-hidden">
              <div className="h-full bg-cyan-400" style={{ width: `${(hud.armor / Math.max(1, hud.maxArmor)) * 100}%` }} />
            </div>
          </div>
          <div>
            <div className="flex justify-between font-mono-hud text-[9px]">
              <span className="text-orange-300">AB</span>
              <span>{Math.round(hud.boostFuel * 100)}%</span>
            </div>
            <div className="h-1.5 bg-slate-900 rounded overflow-hidden">
              <div
                className={`h-full ${hud.afterburner ? 'bg-amber-300' : 'bg-orange-500'}`}
                style={{ width: `${hud.boostFuel * 100}%` }}
              />
            </div>
          </div>
          {/* Subsystem damage mini-bars */}
          <div className="grid grid-cols-4 gap-1 pt-0.5 font-mono-hud text-[8px] text-center">
            {(['engine', 'wings', 'tail', 'avionics'] as const).map((k) => {
              const v = hud.damageZones[k];
              return (
                <div
                  key={k}
                  className="rounded py-0.5 uppercase"
                  style={{
                    background: v > 0.75 ? 'rgba(66,245,155,0.18)' : v > 0.45 ? 'rgba(255,157,46,0.3)' : 'rgba(255,59,78,0.4)',
                    color: v > 0.75 ? '#86efac' : v > 0.45 ? '#fcd34d' : '#fca5a5',
                  }}
                >
                  {k.slice(0, 3)}
                </div>
              );
            })}
          </div>
        </div>

        {/* Active Buffs */}
        <div className="flex flex-wrap gap-1 max-w-32">
          {hud.shieldTimer > 0 && <span className="px-1.5 py-0.5 rounded bg-cyan-500/30 border border-cyan-400 text-[9px] font-mono-hud">SHD {hud.shieldTimer.toFixed(0)}s</span>}
          {hud.doubleDmgTimer > 0 && <span className="px-1.5 py-0.5 rounded bg-orange-500/30 border border-orange-400 text-[9px] font-mono-hud">2×DMG {hud.doubleDmgTimer.toFixed(0)}s</span>}
          {hud.magnetTimer > 0 && <span className="px-1.5 py-0.5 rounded bg-purple-500/30 border border-purple-400 text-[9px] font-mono-hud">MAG {hud.magnetTimer.toFixed(0)}s</span>}
          {hud.cloakTimer > 0 && <span className="px-1.5 py-0.5 rounded bg-emerald-500/30 border border-emerald-400 text-[9px] font-mono-hud">CLK {hud.cloakTimer.toFixed(1)}s</span>}
          {hud.hoverTimer > 0 && <span className="px-1.5 py-0.5 rounded bg-sky-500/30 border border-sky-400 text-[9px] font-mono-hud">HVR {hud.hoverTimer.toFixed(1)}s</span>}
        </div>
      </div>

      {/* Right Flank: Altimeter & Ordnance & Radar */}
      <div className="absolute right-3 top-1/2 -translate-y-1/2 flex flex-col items-end gap-2">
        <div className="tac-panel-soft px-2.5 py-1.5 rounded border-r-2 border-emerald-400 text-right">
          <div className="font-mono-hud text-[9px] text-slate-400">ALT ({altUnit})</div>
          <div className="font-mono-hud text-xl font-bold text-emerald-300 leading-none">{altVal}</div>
          <div className="font-mono-hud text-[10px] text-slate-300 mt-0.5">
            AGL {Math.round(hud.aglM)}m {hud.gearDown ? '• GEAR' : ''}
          </div>
        </div>

        {/* Radar / Minimap */}
        <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-slate-950/75 border border-emerald-400/45 overflow-hidden shadow-lg">
          <div className="absolute inset-3 rounded-full border border-emerald-400/20" />
          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-emerald-400/20" />
          <div className="absolute top-1/2 left-0 right-0 h-px bg-emerald-400/20" />
          {/* Forward cone */}
          <div
            className="absolute left-1/2 top-1/2 w-16 h-16 -translate-x-1/2 -translate-y-full origin-bottom opacity-20"
            style={{ background: 'conic-gradient(from -32deg at 50% 100%, #42f59b 0deg 64deg, transparent 64deg)' }}
          />
          {hud.radar.map((b, i) => {
            const c =
              b.kind === 'ally' ? allyCol :
              b.kind === 'pickup' ? '#c77dff' :
              b.kind === 'missile' ? '#ffd43b' :
              b.kind === 'boss' ? '#ff6a1a' : enemyCol;
            const sz = b.kind === 'boss' ? 7 : b.kind === 'missile' ? 4 : 5;
            return (
              <div
                key={i}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${(0.5 + b.dx * 0.46) * 100}%`,
                  top: `${(0.5 + b.dy * 0.46) * 100}%`,
                  width: sz,
                  height: sz,
                  background: c,
                  borderRadius: b.kind === 'ground' || b.kind === 'sea' ? '1px' : '999px',
                  transform: b.kind === 'ground' ? 'translate(-50%,-50%) rotate(45deg)' : 'translate(-50%,-50%)',
                }}
              />
            );
          })}
          {/* Player chevron */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 bg-white rotate-45" />
        </div>

        {/* Desktop Ordnance Strip (hidden when touch cluster active to avoid overlap) */}
        {!showTouch && (
          <div className="tac-panel-soft px-2.5 py-2 rounded font-mono-hud text-[11px] space-y-1 w-36 pointer-events-auto">
            <div className="flex justify-between">
              <span className="text-slate-300">GUN [SPC]</span>
              <span className={hud.gunOverheated ? 'text-red-400' : 'text-emerald-300'}>
                {Math.round(hud.gunHeat * 100)}%
              </span>
            </div>
            <button onClick={onFireMissile} className="w-full flex justify-between hover:text-orange-300">
              <span className={isLocked ? 'text-orange-400 font-bold' : 'text-slate-300'}>MSL [F]</span>
              <span>{hud.missiles}/{hud.maxMissiles}</span>
            </button>
            <button onClick={onDropBomb} className="w-full flex justify-between hover:text-amber-300">
              <span className="text-slate-300">BMB [B]</span>
              <span>{hud.bombs}/{hud.maxBombs}</span>
            </button>
            <button onClick={onFlare} className="w-full flex justify-between hover:text-yellow-300">
              <span className="text-slate-300">FLR [X]</span>
              <span>{hud.flares}</span>
            </button>
            <button onClick={onSpecial} className="w-full flex justify-between hover:text-cyan-300">
              <span className="text-cyan-300 truncate">SPL [R]</span>
              <span>{hud.specialCooldown > 0 ? `${hud.specialCooldown.toFixed(0)}s` : 'RDY'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Radio Chatter Banner */}
      {hud.radio && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 tac-panel-soft px-3 py-1.5 rounded max-w-[min(90vw,440px)] flex items-center gap-2 border-l-2 border-orange-400">
          <Radio className={`w-3.5 h-3.5 shrink-0 ${hud.radio.tone === 'warn' ? 'text-red-400' : hud.radio.tone === 'good' ? 'text-emerald-400' : 'text-cyan-300'}`} />
          <div className="text-xs leading-tight">
            <span className="font-mono-hud font-bold text-orange-300 mr-1.5">{hud.radio.speaker}:</span>
            <span className="text-slate-100">{hud.radio.text}</span>
          </div>
        </div>
      )}

      {/* Compact Desktop Keybind Hint */}
      {!showTouch && !hud.radio && (
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 font-mono-hud text-[10px] text-slate-300/70 bg-slate-950/45 px-3 py-1 rounded">
          WASD Steer • SHIFT Boost • SPACE Gun • F Missile • B Bomb • X Flare • R Special • TAB Target
        </div>
      )}

      {/* Mobile Touch Controls */}
      {showTouch && (
        <div className="absolute inset-x-0 bottom-0 safe-bottom safe-x flex items-end justify-between pb-3 pointer-events-none">
          {/* Virtual Joystick (hidden if tilt mode) */}
          {settings.controlMode === 'joystick' ? (
            <div
              className="pointer-events-auto touch-none-all relative rounded-full bg-slate-950/45 border-2 border-sky-300/40 flex items-center justify-center"
              style={{ width: 124 * scale, height: 124 * scale }}
              onPointerDown={handleJoyDown}
              onPointerMove={handleJoyMove}
              onPointerUp={handleJoyUp}
              onPointerCancel={handleJoyUp}
            >
              <div className="w-2/3 h-2/3 rounded-full border border-sky-300/20" />
              <div
                className="absolute rounded-full bg-gradient-to-br from-orange-400 to-orange-600 border border-white/60 shadow-lg"
                style={{
                  width: 46 * scale,
                  height: 46 * scale,
                  transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
                }}
              />
            </div>
          ) : (
            <div className="tac-panel-soft px-3 py-2 rounded font-mono-hud text-[10px] text-cyan-300">
              TILT STEERING ACTIVE
            </div>
          )}

          {/* Right Action Cluster */}
          <div
            className="pointer-events-auto touch-none-all grid grid-cols-3 gap-2 items-center"
            style={{ transform: `scale(${scale})`, transformOrigin: 'bottom right' }}
          >
            <button
              onPointerDown={(e) => { e.preventDefault(); onSpecial(); }}
              className={`w-13 h-13 rounded-full border flex flex-col items-center justify-center text-[9px] font-mono-hud font-bold ${hud.specialCooldown <= 0 ? 'bg-cyan-500/40 border-cyan-300 text-white' : 'bg-slate-900/60 border-slate-600 text-slate-400'}`}
            >
              <Zap className="w-4 h-4" />
              {hud.specialCooldown > 0 ? `${Math.ceil(hud.specialCooldown)}s` : 'SPL'}
            </button>
            <button
              onPointerDown={(e) => { e.preventDefault(); onFlare(); }}
              className="w-13 h-13 rounded-full bg-amber-500/35 border border-amber-300 text-white flex flex-col items-center justify-center text-[9px] font-mono-hud font-bold"
            >
              <Sparkles className="w-4 h-4" />
              FLR {hud.flares}
            </button>
            <button
              onPointerDown={(e) => { e.preventDefault(); onCycleTarget(); }}
              className="w-13 h-13 rounded-full bg-slate-900/65 border border-slate-400/50 text-slate-200 flex flex-col items-center justify-center text-[9px] font-mono-hud"
            >
              <Target className="w-4 h-4" />
              TGT
            </button>

            <button
              onPointerDown={(e) => { e.preventDefault(); onDropBomb(); }}
              className="w-13 h-13 rounded-full bg-lime-600/35 border border-lime-300 text-white flex flex-col items-center justify-center text-[9px] font-mono-hud font-bold"
            >
              <Bomb className="w-4 h-4" />
              {hud.bombs}
            </button>
            <button
              onPointerDown={(e) => { e.preventDefault(); onFireMissile(); }}
              className={`w-15 h-15 rounded-full border-2 flex flex-col items-center justify-center text-[10px] font-mono-hud font-bold ${isLocked ? 'bg-orange-500/80 border-yellow-200 text-white shadow-lg shadow-orange-500/50' : 'bg-orange-900/45 border-orange-400/60 text-orange-200'}`}
            >
              <Shield className="w-4 h-4 rotate-180" />
              MSL {hud.missiles}
            </button>
            <button
              onPointerDown={(e) => { e.preventDefault(); touchRef.gun = true; }}
              onPointerUp={() => { touchRef.gun = false; }}
              onPointerCancel={() => { touchRef.gun = false; }}
              onPointerLeave={() => { touchRef.gun = false; }}
              className="w-16 h-16 rounded-full bg-red-600/65 border-2 border-red-300 text-white flex flex-col items-center justify-center text-[10px] font-mono-hud font-bold active:scale-95"
            >
              <Crosshair className="w-5 h-5" />
              GUN
            </button>

            <div />
            <button
              onPointerDown={(e) => { e.preventDefault(); touchRef.brake = true; }}
              onPointerUp={() => { touchRef.brake = false; }}
              onPointerCancel={() => { touchRef.brake = false; }}
              className="h-10 rounded-lg bg-slate-900/65 border border-slate-400/50 text-[10px] font-mono-hud text-slate-200"
            >
              BRK
            </button>
            <button
              onPointerDown={(e) => { e.preventDefault(); touchRef.afterburner = true; }}
              onPointerUp={() => { touchRef.afterburner = false; }}
              onPointerCancel={() => { touchRef.afterburner = false; }}
              className="h-10 rounded-lg bg-orange-500/55 border border-amber-300 text-[10px] font-mono-hud font-bold text-white flex items-center justify-center gap-1"
            >
              <Flame className="w-3.5 h-3.5" /> AB
            </button>
          </div>
        </div>
      )}

      {/* Debug & Reality Overlay */}
      {hud.debug && (
        <div className="absolute left-3 bottom-3 tac-panel-soft p-2 rounded font-mono-hud text-[10px] leading-snug text-cyan-200">
          <div className="text-orange-400 font-bold">REALITY TELEMETRY (1u = 1m)</div>
          <div>FPS: {hud.debug.fps} | DC: {hud.debug.drawCalls} | TRI: {hud.debug.triangles.toLocaleString()}</div>
          <div>XYZ: {hud.debug.x}, {hud.debug.y}, {hud.debug.z} m</div>
          <div>GEO: {hud.debug.lat.toFixed(4)}°N, {hud.debug.lon.toFixed(4)}°E</div>
          <div>ρ={hud.debug.airDensity.toFixed(3)} kg/m³ | AoA={hud.aoaDeg.toFixed(1)}°</div>
          <div>L={Math.round(hud.debug.liftN / 1000)}kN | D={Math.round(hud.debug.dragN / 1000)}kN</div>
          <div>POOL: B={hud.debug.activeBullets} M={hud.debug.activeMissiles} P={hud.debug.activeParticles} E={hud.debug.activeEnemies}</div>
        </div>
      )}
    </div>
  );
};
