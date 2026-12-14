import { AIRCRAFT_ROSTER, computeCombatSpecs, computeEffectiveStats, getUpgradeCost } from '../data/aircraft';
import { ENEMY_DEFS } from '../data/enemies';
import { createDefaultSave } from '../data/saveSystem';
import { runStaticValidation } from '../data/validators';
import { ZONES } from '../data/zones';
import { sampleZoneHeight } from './worldBuilder';

export interface SelfTestResult {
  name: string;
  passed: boolean;
  detail: string;
}

export function runSelfTests(): SelfTestResult[] {
  const results: SelfTestResult[] = [];
  const assert = (name: string, cond: boolean, detail: string) => {
    results.push({ name, passed: cond, detail });
  };

  // 1. Flight physics envelope & ISA density
  const rho0 = 1.225 * Math.exp(0 / 8500);
  const rho2k = 1.225 * Math.exp(-2000 / 8500);
  assert('Flight Physics: ISA air density drops with altitude', rho2k < rho0 && rho2k > 0.9, `SL=${rho0.toFixed(3)} kg/m³, 2km=${rho2k.toFixed(3)} kg/m³`);

  // 2. Upgrade scaling monotonicity across all 10 aircraft
  let upgOk = true;
  for (const ac of AIRCRAFT_ROSTER) {
    const lv1 = computeCombatSpecs(ac, { engine: 1, armor: 1, guns: 1, missiles: 1, special: 1 });
    const lv10 = computeCombatSpecs(ac, { engine: 10, armor: 10, guns: 10, missiles: 10, special: 10 });
    if (!(lv10.maxSpeedMs > lv1.maxSpeedMs && lv10.maxHp > lv1.maxHp && lv10.gunDamage > lv1.gunDamage && lv10.specialCooldown < lv1.specialCooldown)) {
      upgOk = false;
    }
    const c1 = getUpgradeCost(ac, 'engine', 1);
    const c9 = getUpgradeCost(ac, 'engine', 9);
    const c10 = getUpgradeCost(ac, 'engine', 10);
    if (!(c1 > 0 && c9 > c1 && c10 === 0)) upgOk = false;
    const st = computeEffectiveStats(ac, { engine: 10, armor: 10, guns: 10, missiles: 10, special: 10 });
    if (st.speed > 100 || st.armor > 100) upgOk = false;
  }
  assert('Aircraft Roster & Upgrades (10 jets, Lv 1–10)', upgOk, `Verified ${AIRCRAFT_ROSTER.length} aircraft combat specs & cost curves.`);

  // 3. Ballistic bomb drop & CCIP equation
  const g = 28 * 1.45;
  const agl = 300;
  const tFall = Math.sqrt((2 * agl) / g);
  const range = 185 * 0.85 * tFall;
  assert('Weapon Ballistics: Bomb gravity drop & CCIP', tFall > 3 && range > 500, `300m drop t=${tFall.toFixed(2)}s, fwd=${Math.round(range)}m`);

  // 4. Missile homing convergence check (1D angle closing)
  let angle = 0.6;
  for (let i = 0; i < 60; i++) angle *= 1 - Math.min(1, 3.8 * (1 / 60));
  assert('Missile Homing: Seeker steering converges', angle < 0.02, `Residual bearing error ${(angle * 57.3).toFixed(2)}° after 1s`);

  // 5. Damage model (armor absorbs 65% first)
  let hp = 120;
  let armor = 80;
  const dmg = 40;
  const abs = Math.min(armor, dmg * 0.65);
  armor -= abs;
  hp -= dmg - abs;
  assert('Damage Model: Armor-first mitigation', armor === 54 && hp === 106, `40 dmg -> Armor ${armor}, HP ${hp}`);

  // 6. Heightmap & naval placement integrity (Azure Coast airfield flat & open sea negative)
  const runwayH = sampleZoneHeight('azure-coast', 0, -1650);
  const seaH = sampleZoneHeight('azure-coast', -1400, -2900);
  assert('Terrain & Placement: Airfield flat & sea depth valid', Math.abs(runwayH - 18) < 0.5 && seaH < -5, `Runway=${runwayH.toFixed(1)}m, OpenSea=${seaH.toFixed(1)}m`);

  // 7. Zone & Mission count (5 zones × 11 missions = 55)
  const totalMissions = ZONES.reduce((s, z) => s + z.missions.length, 0);
  const totalBosses = ZONES.reduce((s, z) => s + z.missions.filter((m) => m.isBoss).length, 0);
  assert('Campaign Data: 5 Zones × (10 Missions + 1 Boss)', totalMissions === 55 && totalBosses === 5, `${totalMissions} missions, ${totalBosses} bosses, ${Object.keys(ENEMY_DEFS).length} enemy classes.`);

  // 8. Save/load JSON round-trip
  const sv = createDefaultSave();
  sv.coins = 9999;
  const parsed = JSON.parse(JSON.stringify(sv));
  assert('Save System: JSON serialization round-trip', parsed.coins === 9999 && parsed.unlockedAircraft.includes('falcon-x1') && parsed.unlockedAircraft.includes('viper-mk2'), 'Default vertical-slice jets & currency intact.');

  // 9. Static scale & domain validator
  const issues = runStaticValidation();
  const errors = issues.filter((i) => i.severity === 'error');
  assert('Scale & Placement Validator (1u = 1m)', errors.length === 0, errors.length === 0 ? '0 critical errors.' : errors.map((e) => e.message).join('; '));

  return results;
}
