// Save game: one JSON blob in localStorage, versioned so future updates can migrate old saves.
// Every save first copies the previous good one to a backup key; a broken main save falls back to it.
// The same sanitizer guards the export/import file, which comes from outside the game and is trusted for nothing.
import {SAVE_KEY, SAVE_VERSION, CONTRACTS, LOCATIONS, TIERS, UPGRADES} from '../config/gameData.js';
import {sanitizeDex} from '../engine/collection.js';
import {sanitizeAch} from '../engine/achievements.js';
import {freshRift, sanitizeRift} from '../engine/rift.js';
import {freshPatrol, sanitizePatrol} from '../engine/patrol.js';
import {freshCity, sanitizeCity} from '../engine/city.js';
import {freshMine, sanitizeMine} from '../engine/mine.js';
import {FACTIONS, RUNE_POOL} from '../engine/rpg.js';
import {evaluate} from '../engine/forge.js';

export const BACKUP_KEY = `${SAVE_KEY}_backup`;

export const fresh = () => ({
  v: SAVE_VERSION, credits: 0, trophies: 0, streak: 0, season: 1,
  loc: 'neo', unlocked: ['neo'],
  up: {mult: 0, luck: 0, reactor: 0, auto: 0, strike: 0, attune: 0, echo: 0},
  arsenal: [], nextId: 1, contracts: [],
  bots: null, botsLeague: -1, smugglerAt: 0, muted: false,
  gyro: {spins: 0, wagered: 0, returned: 0, best: 0, hits3: 0, hits5: 0},   // Гиро-Реактор spin stats (prizes pay out at once, nothing is held)
  dex: {}, dexFilled: false,                                           // Каталог находок: "loc:slot:name" → best rank; filled once from old saves
  ach: {claimed: [], seen: []},                                        // Достижения: claimed rewards, and the ones already announced
  boxes: {standard: 0, military: 0, titanium: 0},                      // free containers won from achievements and the daily supply
  dailyClaimedDay: '',                                                 // UTC day (YYYY-MM-DD) of the last daily supply
  tut: 0, howto: false,                                                              // onboarding step (99 = done)
  faction: null, clan: null, prestige: 0, runes: [], flux: 2, boss: null,
  rift: freshRift(),
  patrol: freshPatrol(),
  city: freshCity(),
  mine: freshMine(),
  settings: {crt: true, haptics: true, theme: 'dark'},
  stats: {forges: 0, rerolls: 0, overdrives: 0, duels: 0, wins: 0, losses: 0, credits: 0,
          tiers: [0, 0, 0, 0, 0, 0], tags: {}, best: null, maxCombo: 0, tempers: 0, temperStreak: 0, temperBest: 0, maxStreak: 0},
});

const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v, d = 0) => Number.isFinite(v) ? v : d;
const count = (v, d = 0) => Math.max(0, Math.floor(num(v, d)));
const rankPart = (p, names) => obj(p) && names.includes(p.n) && Number.isInteger(p.r) && p.r >= 1 && p.r <= 5;
/** A forged artifact as the engine builds it. Names must come from its location's lists: they are rendered as HTML,
 *  so a crafted save file could otherwise inject markup. */
export function validItem(a) {
  const loc = obj(a) && LOCATIONS.find(l => l.id === a.loc);
  return !!loc && rankPart(a.el, loc.elements) && rankPart(a.wp, loc.weapons) && rankPart(a.pk, [...loc.perks, ...loc.mythic])
    && typeof a.idx === 'string' && /^\d{3}$/.test(a.idx) && Number.isInteger(a.tier) && a.tier >= 0 && a.tier < TIERS.length
    && Number.isFinite(a.power) && a.power >= 0;
}
const uid = v => typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : null;
/** A rune chip rebuilt from the pool by id: name, colour and bonus never come from the file. */
const cleanRune = r => { const p = obj(r) && RUNE_POOL.find(x => x.id === r.id), id = obj(r) && uid(r.uid); return p && id ? {...p, uid: id} : null; };
const text = (v, max) => typeof v === 'string' ? v.replace(/[<>&"'`]/g, '').trim().slice(0, max) : '';
/** Labels and numbers recomputed or clamped; only engine-made fields survive. */
function cleanItem(a) {
  const out = {id: a.id, loc: a.loc, el: {n: a.el.n, r: a.el.r}, wp: {n: a.wp.n, r: a.wp.r}, pk: {n: a.pk.n, r: a.pk.r}, idx: a.idx, ...evaluate(a)};
  out.power = a.power; out.tier = a.tier;                             // overclock and runes move power past evaluate()
  if (a.tempered === true) out.tempered = true;
  if (Number.isFinite(a.t)) out.t = a.t;                             // forge time
  if (Number.isInteger(a.oc) && a.oc > 0) out.oc = Math.min(a.oc, 99);
  for (const k of ['basePower', 'runeBonus']) if (Number.isFinite(a[k]) && a[k] >= 0) out[k] = a[k];
  const rune = a.rune && cleanRune(a.rune);
  if (rune) out.rune = rune;
  return out;
}

// MIGRATIONS[n] turns a version-n save into version n+1. Add one here whenever SAVE_VERSION goes up.
const MIGRATIONS = {1: s => ({...s, rift: freshRift()})};

/** A clean save from untrusted JSON, or null when it isn't one of ours. */
export function sanitizeSave(raw) {
  if (!obj(raw) || !('v' in raw || 'credits' in raw || 'arsenal' in raw || 'stats' in raw)) return null;
  let s = raw;
  const v0 = Number.isInteger(s.v) ? s.v : 0;
  if (v0 < 0 || v0 > SAVE_VERSION) return null;                      // from a newer game version: don't guess
  for (let v = v0; v < SAVE_VERSION; v++) s = {...(MIGRATIONS[v]?.(s) ?? s), v: v + 1};
  const f = fresh();

  const unlocked = Array.isArray(s.unlocked) ? [...new Set(s.unlocked.filter(id => LOCATIONS.some(l => l.id === id)))] : ['neo'];
  if (!unlocked.includes('neo')) unlocked.unshift('neo');
  const up = {...f.up};
  if (obj(s.up)) for (const [k, u] of Object.entries(UPGRADES)) up[k] = Math.min(u.max, count(s.up[k]));
  const seen = new Set();
  const arsenal = (Array.isArray(s.arsenal) ? s.arsenal : [])
    .filter(a => validItem(a) && Number.isInteger(a.id) && a.id > 0 && !seen.has(a.id) && seen.add(a.id)).slice(-80).map(cleanItem);
  const stats = {...f.stats, ...(obj(s.stats) ? s.stats : {})};
  for (const k of ['forges', 'rerolls', 'overdrives', 'duels', 'wins', 'losses', 'credits', 'maxCombo', 'tempers', 'temperStreak', 'temperBest', 'maxStreak']) stats[k] = count(stats[k]);
  stats.tiers = Array.from({length: TIERS.length}, (_, i) => count(s.stats?.tiers?.[i]));
  stats.tags = obj(s.stats?.tags) ? s.stats.tags : {};
  stats.best = validItem(stats.best) ? cleanItem(stats.best) : null;
  const gyro = {...f.gyro, ...(obj(s.gyro) ? s.gyro : {})};
  for (const k of ['spins', 'wagered', 'returned', 'best', 'hits3', 'hits5']) gyro[k] = Math.max(0, num(gyro[k]));
  delete gyro.charge;                                                // prizes used to wait for the next forge; they are paid on the spot now
  const contracts = (Array.isArray(s.contracts) ? s.contracts : [])
    .filter(c => obj(c) && CONTRACTS.some(x => x.k === c.k) && Number.isFinite(c.n) && c.n > 0)
    .map(c => ({k: c.k, n: count(c.n), p: Math.min(count(c.n), count(c.p)), reward: count(c.reward)})).slice(0, 3);
  const bots = Array.isArray(s.bots) && s.bots.length && s.bots.every(b => obj(b) && typeof b.name === 'string' && Number.isFinite(b.t)) ? s.bots : null;
  const b = obj(s.boxes) ? s.boxes : {};

  return {
    ...f, ...s, v: SAVE_VERSION,
    savedAt: count(s.savedAt),
    credits: Math.max(0, num(s.credits)), trophies: count(s.trophies), streak: count(s.streak), season: Math.max(1, count(s.season, 1)),
    loc: unlocked.includes(s.loc) ? s.loc : unlocked[0], unlocked, up, arsenal,
    nextId: Math.max(count(s.nextId, 1), ...arsenal.map(a => a.id + 1), 1),
    contracts, stats, bots, botsLeague: Number.isInteger(s.botsLeague) ? s.botsLeague : -1, gyro,
    dex: sanitizeDex(s.dex), dexFilled: s.dexFilled === true, ach: sanitizeAch(s.ach),
    boxes: {standard: count(b.standard), military: count(b.military), titanium: count(b.titanium)},
    dailyClaimedDay: typeof s.dailyClaimedDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.dailyClaimedDay) ? s.dailyClaimedDay : '',
    tut: Number.isInteger(s.tut) ? s.tut : (stats.forges > 0 ? 99 : 0),
    howto: typeof s.howto === 'boolean' ? s.howto : stats.forges > 0,   // «Как играть» opens by itself only for new players   // players from before onboarding skip it
    runes: Array.isArray(s.runes) ? s.runes.map(cleanRune).filter(Boolean).slice(0, 200) : [],
    faction: FACTIONS.some(x => x.id === s.faction) ? s.faction : null,
    clan: obj(s.clan) && text(s.clan.name, 18) ? {name: text(s.clan.name, 18), tag: text(s.clan.tag, 3).toUpperCase() || 'CLN', lv: Math.max(1, Math.min(99, count(s.clan.lv, 1)))} : null,
    boss: obj(s.boss) && Number.isInteger(s.boss.lv) && s.boss.lv >= 1 && Number.isFinite(s.boss.hp) ? {lv: s.boss.lv, hp: Math.max(0, s.boss.hp), damage: count(s.boss.damage)} : null,
    warPts: count(s.warPts),
    flux: Math.max(0, num(s.flux, 2)), prestige: count(s.prestige),
    rift: sanitizeRift(s.rift),
    patrol: sanitizePatrol(s.patrol),
    city: sanitizeCity(s.city),
    mine: sanitizeMine(s.mine),
    settings: {crt: true, haptics: true, ...(obj(s.settings) ? s.settings : {}), theme: s.settings?.theme === 'light' ? 'light' : 'dark'},
  };
}

export function load(storage = globalThis.localStorage) {
  for (const key of [SAVE_KEY, BACKUP_KEY]) {
    try {
      const s = sanitizeSave(JSON.parse(storage.getItem(key)));
      if (s) { if (key === BACKUP_KEY) storage.setItem(SAVE_KEY, JSON.stringify(s)); return s; }
    } catch { /* private mode or a broken save: try the backup, then start over rather than crash */ }
  }
  return fresh();
}

export function save(state, storage = globalThis.localStorage) {
  state.savedAt = Date.now();                                          // cloud sync: the newer copy wins across devices
  try {
    const prev = storage.getItem(SAVE_KEY);
    if (prev && sanitizeSave(JSON.parse(prev))) storage.setItem(BACKUP_KEY, prev);   // only a good save becomes the backup
    storage.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  } catch { return false; /* storage full or blocked: keep playing */ }
}

/** The backup file: tagged with the game so a foreign JSON is refused on import. */
export const exportSave = state => JSON.stringify({game: 'cyber-forge-arena', exportedAt: new Date().toISOString(), save: state}, null, 2);

/** Save from an exported file's text. Throws with a message for the player. */
export function importSave(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Файл не является корректным JSON'); }
  if (obj(data) && data.game && data.game !== 'cyber-forge-arena') throw new Error('Файл сохранения от другой игры');
  const s = sanitizeSave(obj(data) && 'save' in data ? data.save : data);
  if (!s) throw new Error('В файле нет совместимого сохранения игры');
  return s;
}

export function newContract(exclude, rng = Math.random) {
  const pool = CONTRACTS.filter(c => !exclude.includes(c.k));
  const c = pool[Math.floor(rng() * pool.length)], n = c.n[Math.floor(rng() * c.n.length)];
  return {k: c.k, n, p: 0, reward: c.r(n)};
}

/** Daily supply: one standard container per UTC day. */
export const utcDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
export const msToNextUtcDay = (now = Date.now()) => 864e5 - now % 864e5;
export const dailyReady = (S, now = Date.now()) => S.dailyClaimedDay !== utcDay(now);
export function claimDaily(S, now = Date.now()) {
  if (!dailyReady(S, now)) return false;
  S.dailyClaimedDay = utcDay(now); S.boxes.standard = (S.boxes.standard || 0) + 1;
  return true;
}
