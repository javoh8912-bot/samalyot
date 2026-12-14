import { AIRCRAFT_ROSTER, DEFAULT_UPGRADES } from './aircraft';
import { QualityTier, SaveState, SettingsState } from './types';

const SAVE_KEY = 'skystrike_aerial_warfare_save_v1';

export function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function detectDefaultQuality(): QualityTier {
  if (typeof navigator === 'undefined') return 'high';
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory || 4;
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobile) {
    if (cores <= 4 || mem <= 2) return 'low';
    if (cores >= 8 && mem >= 6) return 'high';
    return 'medium';
  }
  if (cores >= 8 && mem >= 8) return 'ultra';
  if (cores >= 4) return 'high';
  return 'medium';
}

export function createDefaultSettings(): SettingsState {
  return {
    language: 'en',
    controlMode: 'joystick',
    invertY: false,
    aimAssist: 0.55,
    controlScale: 1.0,
    showTouchControls: 'auto',
    vibration: true,
    colorblind: false,
    quality: detectDefaultQuality(),
    batterySaver: false,
    units: 'aviation',
    masterVolume: 0.75,
    sfxVolume: 0.85,
    musicVolume: 0.45,
    showDebug: false,
  };
}

export function createDefaultSave(): SaveState {
  const upgrades: SaveState['upgrades'] = {};
  const selectedSkins: Record<string, string> = {};
  const unlockedSkins: Record<string, string[]> = {};
  const unlockedAircraft: string[] = [];

  for (const ac of AIRCRAFT_ROSTER) {
    upgrades[ac.id] = { ...DEFAULT_UPGRADES };
    selectedSkins[ac.id] = ac.skins[0].id;
    unlockedSkins[ac.id] = [ac.skins[0].id];
    if (ac.unlock.unlockedByDefault) unlockedAircraft.push(ac.id);
  }

  return {
    version: 1,
    coins: 1500,
    gems: 40,
    selectedAircraftId: 'falcon-x1',
    selectedSkins,
    unlockedAircraft,
    unlockedSkins,
    upgrades,
    missions: {},
    difficulty: 'veteran',
    totalKills: 0,
    totalBossKills: 0,
    totalFlightSec: 0,
    totalScore: 0,
    totalCoinsEarned: 1500,
    achievementsClaimed: [],
    dailyLoginDay: 0,
    dailyLoginLastDate: '',
    dailyMissionsDate: todayKey(),
    dailyMissionProgress: {},
    dailyMissionClaimed: [],
    settings: createDefaultSettings(),
  };
}

export function loadSave(): SaveState {
  const fallback = createDefaultSave();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const merged: SaveState = {
      ...fallback,
      ...parsed,
      settings: { ...fallback.settings, ...(parsed.settings ?? {}) },
      upgrades: { ...fallback.upgrades, ...(parsed.upgrades ?? {}) },
      selectedSkins: { ...fallback.selectedSkins, ...(parsed.selectedSkins ?? {}) },
      unlockedSkins: { ...fallback.unlockedSkins, ...(parsed.unlockedSkins ?? {}) },
      missions: { ...(parsed.missions ?? {}) },
      unlockedAircraft: Array.from(new Set([...fallback.unlockedAircraft, ...(parsed.unlockedAircraft ?? [])])),
    };
    if (merged.dailyMissionsDate !== todayKey()) {
      merged.dailyMissionsDate = todayKey();
      merged.dailyMissionProgress = {};
      merged.dailyMissionClaimed = [];
    }
    return merged;
  } catch {
    return fallback;
  }
}

export function persistSave(state: SaveState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getTotalStars(state: SaveState): number {
  return Object.values(state.missions).reduce((sum, m) => sum + (m.stars || 0), 0);
}

export function getClearedCount(state: SaveState): number {
  return Object.values(state.missions).filter((m) => m.cleared).length;
}

export function isMissionUnlocked(state: SaveState, zoneId: string, missionIndex: number, zoneUnlockStars: number): boolean {
  if (getTotalStars(state) < zoneUnlockStars) return false;
  // Vertical slice: Zone 1 missions 1-3 and Boss are immediately playable for evaluation
  if (zoneId === 'azure-coast' && (missionIndex <= 3 || missionIndex === 11)) return true;
  if (missionIndex === 1) return true;
  const prevId = missionIndex === 11 ? `${zoneId}-m10` : `${zoneId}-m${missionIndex - 1}`;
  return Boolean(state.missions[prevId]?.cleared);
}
