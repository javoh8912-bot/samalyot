import { SaveState } from './types';

export interface DailyReward {
  day: number;
  coins: number;
  gems: number;
  label: string;
}

export const DAILY_LOGIN_REWARDS: DailyReward[] = [
  { day: 1, coins: 500, gems: 5, label: 'Supply Crate' },
  { day: 2, coins: 800, gems: 8, label: 'Fuel Bonus' },
  { day: 3, coins: 1200, gems: 12, label: 'Ordnance Pack' },
  { day: 4, coins: 1600, gems: 15, label: 'Armor Kit' },
  { day: 5, coins: 2200, gems: 20, label: 'Avionics Cache' },
  { day: 6, coins: 3000, gems: 30, label: 'Squadron Pay' },
  { day: 7, coins: 5000, gems: 60, label: 'Ace Commendation' },
];

export interface DailyMissionDef {
  id: string;
  title: string;
  target: number;
  metric: 'kills' | 'missions' | 'bosses' | 'score';
  rewardCoins: number;
  rewardGems: number;
}

export const DAILY_MISSIONS: DailyMissionDef[] = [
  { id: 'dm_kills', title: 'Shoot down 12 hostiles', target: 12, metric: 'kills', rewardCoins: 900, rewardGems: 10 },
  { id: 'dm_sorties', title: 'Complete 2 combat sorties', target: 2, metric: 'missions', rewardCoins: 1100, rewardGems: 12 },
  { id: 'dm_score', title: 'Earn 6,000 combat score', target: 6000, metric: 'score', rewardCoins: 1400, rewardGems: 15 },
];

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  rewardCoins: number;
  rewardGems: number;
  check: (s: SaveState) => boolean;
  progress: (s: SaveState) => [number, number];
}

function countCleared(s: SaveState): number {
  return Object.values(s.missions).filter((m) => m.cleared).length;
}
function countStars(s: SaveState): number {
  return Object.values(s.missions).reduce((acc, m) => acc + (m.stars || 0), 0);
}
function maxUpgradeLevel(s: SaveState): number {
  let best = 1;
  for (const u of Object.values(s.upgrades)) {
    best = Math.max(best, u.engine, u.armor, u.guns, u.missiles, u.special);
  }
  return best;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_blood', title: 'First Splash', desc: 'Destroy your first enemy target.', rewardCoins: 300, rewardGems: 5, check: (s) => s.totalKills >= 1, progress: (s) => [Math.min(1, s.totalKills), 1] },
  { id: 'ace_5', title: 'Certified Ace', desc: 'Destroy 25 enemy targets.', rewardCoins: 800, rewardGems: 10, check: (s) => s.totalKills >= 25, progress: (s) => [Math.min(25, s.totalKills), 25] },
  { id: 'ace_100', title: 'Sky Reaper', desc: 'Destroy 100 enemy targets.', rewardCoins: 2500, rewardGems: 25, check: (s) => s.totalKills >= 100, progress: (s) => [Math.min(100, s.totalKills), 100] },
  { id: 'clear_1', title: 'Wings Earned', desc: 'Complete your first mission.', rewardCoins: 400, rewardGems: 5, check: (s) => countCleared(s) >= 1, progress: (s) => [Math.min(1, countCleared(s)), 1] },
  { id: 'clear_5', title: 'Squadron Regular', desc: 'Complete 5 missions.', rewardCoins: 1200, rewardGems: 15, check: (s) => countCleared(s) >= 5, progress: (s) => [Math.min(5, countCleared(s)), 5] },
  { id: 'clear_15', title: 'Theater Veteran', desc: 'Complete 15 missions.', rewardCoins: 3000, rewardGems: 35, check: (s) => countCleared(s) >= 15, progress: (s) => [Math.min(15, countCleared(s)), 15] },
  { id: 'boss_1', title: 'Leviathan Slayer', desc: 'Defeat your first Zone Boss.', rewardCoins: 2000, rewardGems: 30, check: (s) => s.totalBossKills >= 1, progress: (s) => [Math.min(1, s.totalBossKills), 1] },
  { id: 'boss_5', title: 'Titan Breaker', desc: 'Defeat 5 Zone Bosses.', rewardCoins: 6000, rewardGems: 80, check: (s) => s.totalBossKills >= 5, progress: (s) => [Math.min(5, s.totalBossKills), 5] },
  { id: 'stars_10', title: 'Rising Star', desc: 'Earn 10 mission stars.', rewardCoins: 1000, rewardGems: 15, check: (s) => countStars(s) >= 10, progress: (s) => [Math.min(10, countStars(s)), 10] },
  { id: 'stars_33', title: 'Golden Wing', desc: 'Earn 33 mission stars.', rewardCoins: 3500, rewardGems: 45, check: (s) => countStars(s) >= 33, progress: (s) => [Math.min(33, countStars(s)), 33] },
  { id: 'fleet_3', title: 'Collector', desc: 'Unlock 3 unique aircraft.', rewardCoins: 1500, rewardGems: 20, check: (s) => s.unlockedAircraft.length >= 3, progress: (s) => [Math.min(3, s.unlockedAircraft.length), 3] },
  { id: 'fleet_6', title: 'Air Wing Commander', desc: 'Unlock 6 unique aircraft.', rewardCoins: 4000, rewardGems: 50, check: (s) => s.unlockedAircraft.length >= 6, progress: (s) => [Math.min(6, s.unlockedAircraft.length), 6] },
  { id: 'upg_5', title: 'Tuned Machine', desc: 'Upgrade any aircraft system to Lv.5.', rewardCoins: 1200, rewardGems: 15, check: (s) => maxUpgradeLevel(s) >= 5, progress: (s) => [Math.min(5, maxUpgradeLevel(s)), 5] },
  { id: 'upg_10', title: 'Peak Engineering', desc: 'Max out any aircraft system to Lv.10.', rewardCoins: 4500, rewardGems: 60, check: (s) => maxUpgradeLevel(s) >= 10, progress: (s) => [Math.min(10, maxUpgradeLevel(s)), 10] },
];

export interface ShopItem {
  id: string;
  name: string;
  desc: string;
  coins: number;
  gems: number;
  priceLabel: string;
  kind: 'ad' | 'convert' | 'bundle';
  costGems?: number;
  badge?: string;
}

export const SHOP_ITEMS: ShopItem[] = [
  { id: 'ad_supply', name: 'Free Supply Drop', desc: 'Watch a simulated tactical briefing for bonus coins & gems.', coins: 750, gems: 8, priceLabel: 'WATCH AD', kind: 'ad', badge: 'FREE' },
  { id: 'conv_small', name: 'Coin Pouch', desc: 'Exchange gems for hangar upgrade funds.', coins: 2500, gems: 0, costGems: 25, priceLabel: '25 GEMS', kind: 'convert' },
  { id: 'conv_med', name: 'Squadron Treasury', desc: 'Best-value coin conversion for upgrades.', coins: 9000, gems: 0, costGems: 75, priceLabel: '75 GEMS', kind: 'convert', badge: 'POPULAR' },
  { id: 'conv_large', name: 'War Chest', desc: 'Massive coin reserve for Tier 4–5 aircraft.', coins: 25000, gems: 0, costGems: 180, priceLabel: '180 GEMS', kind: 'convert' },
  { id: 'iap_starter', name: 'Cadet Starter Pack', desc: 'Fair non-P2W starter pack (demo grant in sandbox).', coins: 6000, gems: 80, priceLabel: '$2.99 (DEMO)', kind: 'bundle', badge: 'VALUE' },
  { id: 'iap_ace', name: 'Ace Wingman Crate', desc: 'Generous currency boost; all jets remain earnable via play.', coins: 20000, gems: 260, priceLabel: '$9.99 (DEMO)', kind: 'bundle' },
];

export interface LeaderboardEntry {
  rank: number;
  callsign: string;
  country: string;
  aircraft: string;
  score: number;
  isPlayer?: boolean;
}

const BASE_LEADERBOARD: Omit<LeaderboardEntry, 'rank'>[] = [
  { callsign: 'KESTREL-1', country: 'US', aircraft: 'Aurora Zero', score: 184200 },
  { callsign: 'TEMUR_ACE', country: 'UZ', aircraft: 'Storm Eagle', score: 152900 },
  { callsign: 'SOKOL-77', country: 'RU', aircraft: 'Raptor Shadow', score: 138400 },
  { callsign: 'ANATOLIA', country: 'TR', aircraft: 'Phantom Edge', score: 119750 },
  { callsign: 'HAYABUSA', country: 'JP', aircraft: 'Viper MK2', score: 96300 },
  { callsign: 'VALKYRIE', country: 'SE', aircraft: 'Cyclone VTOL', score: 74800 },
  { callsign: 'IRONCLAD', country: 'GB', aircraft: 'Titan Gunship', score: 52100 },
  { callsign: 'NOMAD-09', country: 'KR', aircraft: 'Falcon-X1', score: 28600 },
  { callsign: 'ZEPHYR', country: 'DE', aircraft: 'Nighthawk Prime', score: 12400 },
];

export function buildLeaderboard(playerScore: number, playerAircraft: string): LeaderboardEntry[] {
  const rows = [
    ...BASE_LEADERBOARD,
    { callsign: 'YOU (VANGUARD)', country: 'INT', aircraft: playerAircraft, score: playerScore, isPlayer: true },
  ].sort((a, b) => b.score - a.score);
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}
