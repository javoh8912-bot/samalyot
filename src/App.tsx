import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Coins,
  FileCode2,
  Gem,
  Map,
  Plane,
  Play,
  Settings,
  ShoppingBag,
  Star,
  Zap,
} from 'lucide-react';
import { HangarScreen } from './components/HangarScreen';
import { HudOverlay } from './components/HudOverlay';
import {
  DocsScreen,
  PauseOverlay,
  RecordsScreen,
  ResultsOverlay,
  SettingsScreen,
  ShopScreen,
} from './components/MetaScreens';
import { BriefingScreen, ZoneSelectScreen } from './components/ZoneScreens';
import { DEFAULT_UPGRADES, getAircraftById, getUpgradeCost } from './data/aircraft';
import { t } from './data/i18n';
import { ACHIEVEMENTS, DAILY_LOGIN_REWARDS, DAILY_MISSIONS, ShopItem } from './data/progression';
import {
  createDefaultSave,
  getTotalStars,
  loadSave,
  persistSave,
  todayKey,
} from './data/saveSystem';
import {
  HudSnapshot,
  MissionDef,
  MissionResult,
  SaveState,
  ScreenId,
  SettingsState,
  UpgradeKey,
} from './data/types';
import { getMissionById, getZoneById, ZONES } from './data/zones';
import { soundEngine } from './game/audio';
import { SkystrikeEngine } from './game/engine';

export function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<SkystrikeEngine | null>(null);

  const [save, setSave] = useState<SaveState>(() => loadSave());
  const [screen, setScreen] = useState<ScreenId>('splash');
  const [returnFromSettings, setReturnFromSettings] = useState<ScreenId>('menu');
  const [activeZoneId, setActiveZoneId] = useState<string>('azure-coast');
  const [activeMission, setActiveMission] = useState<MissionDef>(ZONES[0].missions[0]);
  const [hangarPreviewId, setHangarPreviewId] = useState<string>(save.selectedAircraftId);
  const [hangarPreviewSkin, setHangarPreviewSkin] = useState<string>(
    save.selectedSkins[save.selectedAircraftId] ?? 'std'
  );
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [result, setResult] = useState<MissionResult | null>(null);
  const [rewardDoubled, setRewardDoubled] = useState(false);
  const [revivedOnce, setRevivedOnce] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  }, []);

  const updateSave = useCallback((fn: (prev: SaveState) => SaveState) => {
    setSave((prev) => {
      const next = fn(prev);
      persistSave(next);
      return next;
    });
  }, []);

  const handleMissionResult = useCallback(
    (res: MissionResult) => {
      setResult(res);
      setRewardDoubled(false);
      setScreen('results');
      updateSave((prev) => {
        const old = prev.missions[res.missionId];
        const nextMissions = { ...prev.missions };
        if (res.victory) {
          nextMissions[res.missionId] = {
            cleared: true,
            stars: Math.max(old?.stars ?? 0, res.stars),
            bestScore: Math.max(old?.bestScore ?? 0, res.score),
            bestTimeSec: old?.bestTimeSec ? Math.min(old.bestTimeSec, res.timeSec) : res.timeSec,
          };
        }
        const { mission } = getMissionById(res.missionId);
        const dmProg = { ...prev.dailyMissionProgress };
        dmProg['dm_kills'] = (dmProg['dm_kills'] ?? 0) + res.kills;
        if (res.victory) dmProg['dm_sorties'] = (dmProg['dm_sorties'] ?? 0) + 1;
        dmProg['dm_score'] = (dmProg['dm_score'] ?? 0) + res.score;

        return {
          ...prev,
          coins: prev.coins + res.coinsEarned,
          gems: prev.gems + res.gemsEarned,
          totalCoinsEarned: prev.totalCoinsEarned + res.coinsEarned,
          totalKills: prev.totalKills + res.kills,
          totalBossKills: prev.totalBossKills + (res.victory && mission.isBoss ? 1 : 0),
          totalFlightSec: prev.totalFlightSec + res.timeSec,
          totalScore: prev.totalScore + res.score,
          missions: nextMissions,
          dailyMissionProgress: dmProg,
        };
      });
    },
    [updateSave]
  );

  // Initialize persistent 3D engine once
  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new SkystrikeEngine(
      mountRef.current,
      save.settings,
      (snap) => setHud(snap),
      handleMissionResult
    );
    engineRef.current = engine;
    soundEngine.setVolumes(save.settings.masterVolume, save.settings.sfxVolume, save.settings.musicVolume);
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync settings changes to engine
  useEffect(() => {
    engineRef.current?.applySettings(save.settings);
  }, [save.settings]);

  // Global hotkeys (Pause, Debug toggle)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (screen === 'playing') {
          engineRef.current?.setPaused(true);
          setScreen('paused');
        } else if (screen === 'paused') {
          engineRef.current?.setPaused(false);
          setScreen('playing');
        }
      } else if (e.code === 'KeyG' && screen === 'playing') {
        updateSave((p) => ({ ...p, settings: { ...p.settings, showDebug: !p.settings.showDebug } }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, updateSave]);

  const goMenu = () => {
    soundEngine.playUiClick();
    setScreen('menu');
    setHud(null);
    engineRef.current?.enterMenuFlyby(
      save.selectedAircraftId,
      save.selectedSkins[save.selectedAircraftId] ?? 'std'
    );
  };

  const openHangar = () => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    const id = save.selectedAircraftId;
    const sk = save.selectedSkins[id] ?? 'std';
    setHangarPreviewId(id);
    setHangarPreviewSkin(sk);
    setScreen('hangar');
    engineRef.current?.enterHangar(id, sk);
  };

  const launchMission = (mission: MissionDef) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    const zone = getZoneById(mission.zoneId);
    setActiveZoneId(zone.id);
    setActiveMission(mission);
    setResult(null);
    setRevivedOnce(false);
    setScreen('playing');
    const acId = save.selectedAircraftId;
    const skinId = save.selectedSkins[acId] ?? 'std';
    const upg = save.upgrades[acId] ?? DEFAULT_UPGRADES;
    engineRef.current?.startMission(zone, mission, acId, skinId, upg, save.difficulty);
  };

  const handlePreview = (acId: string, skinId: string) => {
    soundEngine.playUiClick();
    setHangarPreviewId(acId);
    setHangarPreviewSkin(skinId);
    engineRef.current?.setHangarAircraft(acId, skinId);
  };

  const handleUnlockAircraft = (acId: string, method: 'coins' | 'gems') => {
    const ac = getAircraftById(acId);
    updateSave((prev) => {
      if (prev.unlockedAircraft.includes(acId)) return prev;
      if (method === 'coins' && prev.coins < ac.unlock.coins) return prev;
      if (method === 'gems' && prev.gems < ac.unlock.gems) return prev;
      soundEngine.playPickup();
      showToast(`${ac.name} unlocked!`);
      return {
        ...prev,
        coins: method === 'coins' ? prev.coins - ac.unlock.coins : prev.coins,
        gems: method === 'gems' ? prev.gems - ac.unlock.gems : prev.gems,
        unlockedAircraft: [...prev.unlockedAircraft, acId],
        selectedAircraftId: acId,
      };
    });
  };

  const handleSelectOrBuySkin = (acId: string, skinId: string) => {
    const ac = getAircraftById(acId);
    const sk = ac.skins.find((s) => s.id === skinId);
    if (!sk) return;
    updateSave((prev) => {
      const owned = (prev.unlockedSkins[acId] ?? [ac.skins[0].id]).includes(skinId);
      if (owned) {
        return { ...prev, selectedSkins: { ...prev.selectedSkins, [acId]: skinId } };
      }
      if (sk.unlockCostGems) {
        if (prev.gems < sk.unlockCostGems) {
          showToast('Not enough gems');
          return prev;
        }
        soundEngine.playPickup();
        showToast(`${sk.name} livery equipped!`);
        return {
          ...prev,
          gems: prev.gems - sk.unlockCostGems,
          unlockedSkins: { ...prev.unlockedSkins, [acId]: [...(prev.unlockedSkins[acId] ?? []), skinId] },
          selectedSkins: { ...prev.selectedSkins, [acId]: skinId },
        };
      }
      if (prev.coins < sk.unlockCostCoins) {
        showToast('Not enough coins');
        return prev;
      }
      soundEngine.playPickup();
      showToast(`${sk.name} livery equipped!`);
      return {
        ...prev,
        coins: prev.coins - sk.unlockCostCoins,
        unlockedSkins: { ...prev.unlockedSkins, [acId]: [...(prev.unlockedSkins[acId] ?? []), skinId] },
        selectedSkins: { ...prev.selectedSkins, [acId]: skinId },
      };
    });
  };

  const handleUpgrade = (acId: string, key: UpgradeKey) => {
    const ac = getAircraftById(acId);
    updateSave((prev) => {
      const cur = prev.upgrades[acId] ?? { ...DEFAULT_UPGRADES };
      const lv = cur[key];
      const cost = getUpgradeCost(ac, key, lv);
      if (lv >= 10 || prev.coins < cost) return prev;
      soundEngine.playPickup();
      return {
        ...prev,
        coins: prev.coins - cost,
        upgrades: { ...prev.upgrades, [acId]: { ...cur, [key]: lv + 1 } },
      };
    });
  };

  const handleBuyShop = (item: ShopItem) => {
    updateSave((prev) => {
      if (item.costGems && prev.gems < item.costGems) return prev;
      soundEngine.playPickup();
      showToast(`Received ${item.name}!`);
      return {
        ...prev,
        coins: prev.coins + item.coins,
        gems: prev.gems - (item.costGems ?? 0) + item.gems,
      };
    });
  };

  const handleClaimDailyLogin = () => {
    updateSave((prev) => {
      if (prev.dailyLoginLastDate === todayKey()) return prev;
      const r = DAILY_LOGIN_REWARDS[prev.dailyLoginDay % 7];
      soundEngine.playPickup();
      showToast(`Day ${r.day} reward claimed! +${r.coins}c +${r.gems}g`);
      return {
        ...prev,
        coins: prev.coins + r.coins,
        gems: prev.gems + r.gems,
        dailyLoginDay: (prev.dailyLoginDay + 1) % 7,
        dailyLoginLastDate: todayKey(),
      };
    });
  };

  const handleClaimDailyMission = (id: string) => {
    const dm = DAILY_MISSIONS.find((d) => d.id === id);
    if (!dm) return;
    updateSave((prev) => {
      if (prev.dailyMissionClaimed.includes(id)) return prev;
      soundEngine.playPickup();
      showToast(`+${dm.rewardCoins}c +${dm.rewardGems}g`);
      return {
        ...prev,
        coins: prev.coins + dm.rewardCoins,
        gems: prev.gems + dm.rewardGems,
        dailyMissionClaimed: [...prev.dailyMissionClaimed, id],
      };
    });
  };

  const handleClaimAchievement = (id: string) => {
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (!a) return;
    updateSave((prev) => {
      if (prev.achievementsClaimed.includes(id)) return prev;
      soundEngine.playPickup();
      showToast(`Achievement claimed: ${a.title}`);
      return {
        ...prev,
        coins: prev.coins + a.rewardCoins,
        gems: prev.gems + a.rewardGems,
        achievementsClaimed: [...prev.achievementsClaimed, id],
      };
    });
  };

  const handleSettingsChange = (patch: Partial<SettingsState>) => {
    updateSave((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  };

  const handleExportSave = () => {
    const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'skystrike-save.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Save exported.');
  };

  const handleImportSave = (raw: string) => {
    try {
      const parsed = JSON.parse(raw) as SaveState;
      if (!parsed || typeof parsed.coins !== 'number') throw new Error('bad');
      persistSave(parsed);
      setSave(loadSave());
      showToast('Save imported!');
    } catch {
      showToast('Invalid save JSON.');
    }
  };

  const handleResetSave = () => {
    const fresh = createDefaultSave();
    persistSave(fresh);
    setSave(fresh);
    showToast('Progress reset.');
  };

  const lang = save.settings.language;
  const activeAc = getAircraftById(save.selectedAircraftId);
  const dailyReady = save.dailyLoginLastDate !== todayKey();
  const totalStars = getTotalStars(save);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#050c16]">
      {/* Persistent Full-Viewport 3D WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* SPLASH — frameless over live 3D Azure Coast flyby */}
      {screen === 'splash' && (
        <div
          onClick={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            setScreen('menu');
          }}
          className="absolute inset-0 cursor-pointer flex flex-col items-center justify-between py-14 px-6 bg-gradient-to-b from-slate-950/35 via-transparent to-slate-950/70"
        >
          <div className="font-mono-hud text-[11px] tracking-[0.4em] text-cyan-200/85 uppercase">
            VANGUARD AIR WING • 1:1 METRIC 3D
          </div>
          <div className="text-center">
            <h1 className="text-6xl sm:text-8xl font-bold tracking-[0.14em] text-white drop-shadow-[0_8px_28px_rgba(0,0,0,0.75)]">
              {t(lang, 'title')}
            </h1>
            <div className="flex items-center justify-center gap-3 mt-1">
              <span className="h-px w-12 bg-orange-400" />
              <span className="text-lg sm:text-2xl font-semibold tracking-[0.38em] text-orange-400 drop-shadow">
                {t(lang, 'subtitle')}
              </span>
              <span className="h-px w-12 bg-orange-400" />
            </div>
          </div>
          <div className="px-7 py-2.5 rounded-full border border-orange-300/60 bg-slate-950/55 backdrop-blur-sm font-mono-hud text-sm tracking-[0.28em] text-white animate-pulse">
            {t(lang, 'tapStart')}
          </div>
        </div>
      )}

      {/* MAIN MENU — floating over live 3D flyby */}
      {screen === 'menu' && (
        <div className="absolute inset-0 pointer-events-none flex flex-col justify-between safe-top safe-bottom safe-x py-4 bg-gradient-to-r from-slate-950/65 via-transparent to-slate-950/30 animate-fade-up">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-2 pointer-events-auto">
            <div>
              <div className="text-2xl sm:text-3xl font-bold tracking-[0.16em] text-white leading-none">
                {t(lang, 'title')}
              </div>
              <div className="text-[11px] font-mono-hud tracking-[0.32em] text-orange-400">
                {t(lang, 'subtitle')}
              </div>
            </div>
            <div className="flex items-center gap-2 font-mono-hud text-xs sm:text-sm font-bold">
              <div className="tac-panel-soft px-2.5 py-1.5 rounded flex items-center gap-1 text-amber-300">
                <Star className="w-3.5 h-3.5 fill-amber-300" /> {totalStars}
              </div>
              <div className="tac-panel-soft px-2.5 py-1.5 rounded flex items-center gap-1 text-amber-300">
                <Coins className="w-3.5 h-3.5" /> {save.coins.toLocaleString()}
              </div>
              <div className="tac-panel-soft px-2.5 py-1.5 rounded flex items-center gap-1 text-cyan-300">
                <Gem className="w-3.5 h-3.5" /> {save.gems}
              </div>
            </div>
          </div>

          {/* Left Navigation Stack */}
          <div className="pointer-events-auto flex flex-col gap-2.5 w-full max-w-xs my-auto">
            <button
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                setScreen('zones');
              }}
              className="tac-btn-primary clip-chamfer px-6 py-4 text-left flex items-center justify-between"
            >
              <div>
                <div className="text-xl font-bold tracking-[0.18em]">{t(lang, 'campaign')}</div>
                <div className="text-[11px] font-mono-hud text-orange-100/90">5 ZONES • 55 MISSIONS</div>
              </div>
              <Map className="w-6 h-6" />
            </button>

            <button
              onClick={() => launchMission(ZONES[0].missions[0])}
              className="tac-btn-secondary clip-chamfer-sm px-5 py-3 text-left flex items-center justify-between"
            >
              <span className="font-bold tracking-widest flex items-center gap-2">
                <Play className="w-4 h-4 text-orange-400 fill-orange-400" /> {t(lang, 'quickFly')}
              </span>
              <span className="font-mono-hud text-[10px] text-cyan-300">Z1-01</span>
            </button>

            <button
              onClick={openHangar}
              className="tac-btn-secondary clip-chamfer-sm px-5 py-3 text-left flex items-center justify-between"
            >
              <span className="font-bold tracking-widest flex items-center gap-2">
                <Plane className="w-4 h-4 text-cyan-300" /> {t(lang, 'hangar')}
              </span>
              <span className="font-mono-hud text-[10px] text-slate-300">{activeAc.name}</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => { soundEngine.playUiClick(); setScreen('shop'); }}
                className="tac-btn-secondary clip-chamfer-sm px-3 py-2.5 text-xs font-bold tracking-wider flex items-center justify-center gap-1.5"
              >
                <ShoppingBag className="w-4 h-4 text-amber-300" /> {t(lang, 'shop')}
              </button>
              <button
                onClick={() => { soundEngine.playUiClick(); setScreen('achievements'); }}
                className="tac-btn-secondary clip-chamfer-sm px-3 py-2.5 text-xs font-bold tracking-wider flex items-center justify-center gap-1.5 relative"
              >
                <Award className="w-4 h-4 text-emerald-300" /> {t(lang, 'achievements')}
                {dailyReady && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-orange-500 animate-ping" />}
              </button>
              <button
                onClick={() => {
                  soundEngine.playUiClick();
                  setReturnFromSettings('menu');
                  setScreen('settings');
                }}
                className="tac-btn-secondary clip-chamfer-sm px-3 py-2.5 text-xs font-bold tracking-wider flex items-center justify-center gap-1.5"
              >
                <Settings className="w-4 h-4 text-slate-300" /> {t(lang, 'settings')}
              </button>
              <button
                onClick={() => { soundEngine.playUiClick(); setScreen('docs'); }}
                className="tac-btn-secondary clip-chamfer-sm px-3 py-2.5 text-xs font-bold tracking-wider flex items-center justify-center gap-1.5"
              >
                <FileCode2 className="w-4 h-4 text-cyan-300" /> {t(lang, 'docs')}
              </button>
            </div>
          </div>

          {/* Bottom Deployed Aircraft Chip */}
          <div className="flex items-center justify-between text-[11px] font-mono-hud text-slate-300/85">
            <div className="tac-panel-soft px-3 py-1.5 rounded flex items-center gap-2">
              <Zap className="w-3.5 h-3.5 text-orange-400" />
              <span>ACTIVE: <strong className="text-white">{activeAc.name}</strong> ({activeAc.specialName})</span>
            </div>
            <div className="hidden sm:block text-slate-400">
              AZURE COAST • 26.21°N 127.68°E
            </div>
          </div>
        </div>
      )}

      {/* ZONE SELECT */}
      {screen === 'zones' && (
        <ZoneSelectScreen
          save={save}
          activeZoneId={activeZoneId}
          onSelectZone={(id) => { soundEngine.playUiClick(); setActiveZoneId(id); }}
          onSelectMission={(m) => { soundEngine.playUiClick(); setActiveMission(m); setScreen('briefing'); }}
          onBack={goMenu}
        />
      )}

      {/* MISSION BRIEFING */}
      {screen === 'briefing' && (
        <BriefingScreen
          zone={getZoneById(activeMission.zoneId)}
          mission={activeMission}
          save={save}
          onDifficulty={(d) => updateSave((p) => ({ ...p, difficulty: d }))}
          onLaunch={() => launchMission(activeMission)}
          onOpenHangar={openHangar}
          onBack={() => { soundEngine.playUiClick(); setScreen('zones'); }}
        />
      )}

      {/* HANGAR */}
      {screen === 'hangar' && (
        <HangarScreen
          save={save}
          previewId={hangarPreviewId}
          previewSkinId={hangarPreviewSkin}
          onPreview={handlePreview}
          onEquip={(id) => {
            soundEngine.playPickup();
            updateSave((p) => ({ ...p, selectedAircraftId: id }));
            showToast(`${getAircraftById(id).name} deployed!`);
          }}
          onUnlockAircraft={handleUnlockAircraft}
          onSelectOrBuySkin={handleSelectOrBuySkin}
          onUpgrade={handleUpgrade}
          onBack={goMenu}
        />
      )}

      {/* IN-FLIGHT HUD */}
      {screen === 'playing' && hud && engineRef.current && (
        <HudOverlay
          hud={hud}
          settings={save.settings}
          touchRef={engineRef.current.touchInput}
          onPause={() => { engineRef.current?.setPaused(true); setScreen('paused'); }}
          onToggleCamera={() => engineRef.current?.toggleCamera()}
          onFireMissile={() => engineRef.current?.fireMissile()}
          onDropBomb={() => engineRef.current?.dropBomb()}
          onFlare={() => engineRef.current?.deployFlare()}
          onSpecial={() => engineRef.current?.triggerSpecial()}
          onCycleTarget={() => engineRef.current?.cycleTarget()}
        />
      )}

      {/* PAUSE */}
      {screen === 'paused' && (
        <PauseOverlay
          lang={lang}
          onResume={() => { engineRef.current?.setPaused(false); setScreen('playing'); }}
          onRestart={() => launchMission(activeMission)}
          onSettings={() => { setReturnFromSettings('paused'); setScreen('settings'); }}
          onAbort={goMenu}
        />
      )}

      {/* RESULTS */}
      {screen === 'results' && result && (
        <ResultsOverlay
          lang={lang}
          result={result}
          doubled={rewardDoubled}
          revivedOnce={revivedOnce}
          onDouble={() => {
            if (rewardDoubled) return;
            setRewardDoubled(true);
            soundEngine.playPickup();
            updateSave((p) => ({
              ...p,
              coins: p.coins + result.coinsEarned,
              gems: p.gems + result.gemsEarned,
            }));
            showToast('Rewards doubled!');
          }}
          onRevive={() => {
            setRevivedOnce(true);
            setResult(null);
            setScreen('playing');
            engineRef.current?.revivePlayer();
          }}
          onRetry={() => launchMission(activeMission)}
          onNext={() => {
            const z = getZoneById(activeMission.zoneId);
            const next = z.missions.find((m) => m.index === activeMission.index + 1);
            if (next) {
              setActiveMission(next);
              setScreen('briefing');
            } else {
              setScreen('zones');
            }
          }}
          onMenu={goMenu}
        />
      )}

      {/* SHOP */}
      {screen === 'shop' && <ShopScreen save={save} onBuy={handleBuyShop} onBack={goMenu} />}

      {/* RECORDS (DAILY / ACHIEVEMENTS / LEADERBOARD) */}
      {screen === 'achievements' && (
        <RecordsScreen
          save={save}
          onClaimDailyLogin={handleClaimDailyLogin}
          onClaimDailyMission={handleClaimDailyMission}
          onClaimAchievement={handleClaimAchievement}
          onBack={goMenu}
        />
      )}

      {/* SETTINGS */}
      {screen === 'settings' && (
        <SettingsScreen
          settings={save.settings}
          onChange={handleSettingsChange}
          onCalibrateGyro={() => engineRef.current?.calibrateGyro()}
          onExportSave={handleExportSave}
          onImportSave={handleImportSave}
          onResetSave={handleResetSave}
          onBack={() => setScreen(returnFromSettings)}
        />
      )}

      {/* DOCS & VALIDATORS */}
      {screen === 'docs' && <DocsScreen onBack={goMenu} />}

      {/* Toast Notification */}
      {toast && (
        <div className="absolute top-5 left-1/2 -translate-x-1/2 z-50 tac-panel px-4 py-2 rounded border-orange-400 text-xs font-bold tracking-wider text-white shadow-xl animate-fade-up">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
