import {
  ADDON_ICONS, ADDONS, BAD_ENTRIES, CLAIMS, COLORS, configFor, DAYS, GOOD_ENTRIES, NAMES, SHIFT_SECONDS, toyByName, TOYS,
  type Addon, type Claim, type ColorName, type DayConfig, type Entry, type Rules,
} from './content';

export const SPIRIT_MAX = 100;
export const SPIRIT_START = 80;
const SPIRIT_GIFT = 1;
const SPIRIT_COAL_FOR_NICE = -20;
/** The order does not match the letter, whether the kid is nice or naughty. An age-rated toy for a kid who is too young costs Stress instead. */
const SPIRIT_WRONG_TOY = -10;

/** Real seconds stand for game minutes. */
export const STRESS_MAX = 50;
const STRESS_PER_OVERTIME_SECOND = 2;
/** While Spirit is full, Santa calms down, but only before 11 AM. */
const STRESS_SPIRIT_BONUS_PER_SECOND = 1;
const STRESS_TOY_FOR_NAUGHTY = 5;
const STRESS_TOO_YOUNG = 5;
const RELAX_ON_TIME = 5;
const RELAX_PER_SPARE_SECOND = 1;

export type Step = 'toy' | 'color' | 'addon';
export const STEP_LABELS: Record<Step, string> = { toy: 'Toy', color: 'Color', addon: 'Add-on' };

export type Highlight = 'toy' | 'color' | 'addon';
export interface Segment { text: string; mark?: Highlight }

export interface Report { name: string; age: number; entries: Entry[] }

export interface Wish {
  report: Report;
  signedAge: number;
  /** As asked for in the letter. */
  toy: string;
  color: ColorName | null;
  addon: Addon | null;
  claim: Claim | null;
  letter: Segment[];
  /** Wording used (template id), so the next letter can avoid it. */
  template: string;
  closing: string;
  nice: boolean;
  /** Why the kid is naughty, for the review screen. */
  why: Why | null;
  /** What a nice kid should get: age ratings and add-on fit already applied. */
  wantToy: string;
  wantAddon: Addon | null;
  /** One value per completed step, e.g. ['train', 'red', 'bell']. */
  picks: string[];
  /** New Game+: toy, color and add-on words are in plain ink. */
  plain?: boolean;
}

export type Outcome =
  | { kind: 'gift' }
  | { kind: 'coal' }
  | { kind: 'wrong'; reason: string; spirit: number; stress: number };
export interface DayEvent { wish: Wish; outcome: Outcome; spirit: number; stress: number }

export interface Day {
  index: number;
  cfg: DayConfig;
  /** Real seconds since 10 AM; one second is one game minute. */
  time: number;
  spirit: number;
  stress: number;
  /** The day's letters, answered in order; the first one is on screen. */
  queue: Wish[];
  gifts: number;
  coal: number;
  wrong: number;
  /** Wrong calls, in order, for the review screen. */
  mistakes: { wish: Wish; reason: string }[];
  /** Seconds spent on each answered letter. */
  letterTimes: number[];
  result: 'done' | 'lost' | null;
  lostBy: 'spirit' | 'stress' | null;
  /** Drained by the UI each frame. */
  events: DayEvent[];
}

export function newDay(index: number, spirit: number, stress: number, plus = false): Day {
  const day: Day = {
    index, cfg: configFor(index, plus), time: 0, spirit, stress, queue: [],
    gifts: 0, coal: 0, wrong: 0, mistakes: [], letterTimes: [], result: null, lostBy: null, events: [],
  };
  const names = shuffle([...NAMES]);
  const wishes = new Map<Plan, Wish>();
  for (const plan of planDay(day.cfg, index ? configFor(index - 1, plus) : undefined)) {
    const prev = day.queue.at(-1);
    const w = plan.repeatOf ? secondLetter(day.cfg, plan, wishes.get(plan.repeatOf)!, prev) : makeWish(day.cfg, plan, names.pop()!, prev);
    wishes.set(plan, w);
    day.queue.push(w);
  }
  return day;
}

/** Seconds for the tutorial clock to cover about 63% of what is left to 11 AM. */
const SLOW_CLOCK_SECONDS = 30;

/** Game minutes since 10 AM. The tutorial clock slows down near 11 AM and never gets there. */
export const clockOf = (day: Day) => (day.cfg.slowClock ? SHIFT_SECONDS * (1 - Math.exp(-day.time / SLOW_CLOCK_SECONDS)) : day.time);

export const overtime = (day: Day) => Math.max(0, clockOf(day) - SHIFT_SECONDS);

export const isLastDay = (day: Day) => day.index === DAYS.length - 1;

const rand = (n: number) => Math.floor(Math.random() * n);
const pick = <T>(xs: readonly T[]) => xs[rand(xs.length)];
function shuffle<T>(xs: T[]): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}

// ---------- judging ----------

export function isForged(w: Pick<Wish, 'signedAge' | 'report'>) {
  return w.signedAge !== w.report.age;
}

/** ✓ minus ✗; nice at 0 or more. `doubled` counts animal ✗ twice. */
function score(entries: Entry[], doubled: boolean): number {
  let s = 0;
  for (const e of entries) s += e.good ? 1 : e.animal && doubled ? -2 : -1;
  return s;
}

type Why = 'count' | 'animal' | 'trick' | 'repeat';

/**
 * Why a kid is naughty, or null if nice. 'animal' looks nice by plain count but is naughty once animal ✗
 * count double. A 'trick' (forgery or lie) has a nice-looking count.
 */
function naughtyBy(w: Pick<Wish, 'signedAge' | 'report' | 'claim'>, cfg: DayConfig): Why | null {
  if (score(w.report.entries, cfg.animalsDouble) < 0) return score(w.report.entries, false) < 0 ? 'count' : 'animal';
  if (cfg.forgeries && isForged(w)) return 'trick';
  if (cfg.claims && w.claim && w.report.entries.includes(w.claim.lie)) return 'trick';
  return null;
}

// ---------- letters ----------

function buildEntries(cfg: DayConfig, claim: Claim | null, lie: boolean): Entry[] {
  const entries: Entry[] = claim ? [lie ? claim.lie : claim.truth] : [];
  const n = 2 + rand(cfg.claims ? 3 : 2);
  while (entries.length < n) {
    const e = Math.random() < 0.5 ? pick(GOOD_ENTRIES) : pick(BAD_ENTRIES);
    if (!entries.includes(e)) entries.push(e);
  }
  return shuffle(entries);
}

type Template = (thing: Segment[], addon: Segment[]) => Segment[];

const WITH_ADDON: Template[] = [
  (t, a) => [{ text: 'Dear Santa, I want a ' }, ...t, { text: ' with ' }, ...a, { text: '.' }],
  (t, a) => [{ text: 'Santa!! Please bring me a ' }, ...t, { text: '. It MUST have ' }, ...a, { text: '!' }],
  (t, a) => [{ text: 'Hello Santa. A ' }, ...t, { text: ' please, and do not forget ' }, ...a, { text: '.' }],
  (t, a) => [{ text: 'Dear Mr. Claus, my wish is a ' }, ...t, { text: '. With ' }, ...a, { text: ', if you can.' }],
  (t, a) => [{ text: 'SANTA. ' }, ...t, { text: '. ' }, ...a, { text: '. That is all.' }],
];

const PLAIN: Template[] = [
  (t) => [{ text: 'Dear Santa, all I want this year is a ' }, ...t, { text: '.' }],
  (t) => [{ text: 'Hi Santa! Can I please have a ' }, ...t, { text: '?' }],
  (t) => [{ text: 'Santa, my friend has a ' }, ...t, { text: ' and I want one too.' }],
  (t) => [{ text: 'Dear Santa, I wrote this in my best handwriting. I would like a ' }, ...t, { text: '.' }],
  (t) => [{ text: 'Hello from me! For Christmas I wish for a ' }, ...t, { text: '.' }],
  (t) => [{ text: 'Santa, I have only one wish: a ' }, ...t, { text: '. Just one!' }],
  (t) => [{ text: 'Dear Santa and the elves, please make me a ' }, ...t, { text: '.' }],
  (t) => [{ text: 'I saw a ' }, ...t, { text: ' in a shop window and I think about it every day.' }],
];

const CLOSINGS = [
  ' Thank you!', ' Say hi to the reindeer.', ' I have been SO good!', '',
  ' I will leave you cookies.', ' Love you, Santa!', ' P.S. Rudolph is my favorite.',
  ' Is it cold at the North Pole?', ' Merry Christmas!', ' My dog says hi too.',
];

/** Any item but `not`, so consecutive letters never share wording. */
const pickOther = <T>(xs: readonly T[], not: T | undefined) => pick(xs.filter((x) => x !== not));

function writeLetter(
  toy: string, color: ColorName | null, addon: Addon | null, claim: Claim | null, prev: Wish | undefined, plain: boolean,
): Pick<Wish, 'letter' | 'template' | 'closing'> {
  // Highlighted letters write the key words in capitals; plain ones (New Game+) do not.
  const key = (s: string) => (plain ? s : s.toUpperCase());
  const thing: Segment[] = color ? [{ text: key(color), mark: 'color' }, { text: ' ' }] : [];
  thing.push({ text: key(toy), mark: 'toy' });
  // Only the add-on itself is marked, not its article.
  const a: Segment[] = !addon ? [] : [{ text: `${addonArticle(addon)} ` }, { text: key(addon), mark: 'addon' }];
  const list = addon ? WITH_ADDON : PLAIN;
  const ids = list.map((_, i) => `${addon ? 'a' : 'p'}${i}`);
  const template = pickOther(ids, prev?.template);
  const closing = pickOther(CLOSINGS, prev?.closing);
  const letter = [...list[ids.indexOf(template)](thing, a), ...(claim ? [{ text: ` ${claim.claim}` }] : []), { text: closing }];
  return { letter, template, closing };
}

export function stepsFor(cfg: DayConfig): Step[] {
  const steps: Step[] = ['toy'];
  if (cfg.colors) steps.push('color');
  if (cfg.addons) steps.push('addon');
  return steps;
}

/** One letter of a day's pile. */
interface Plan {
  why: Why | null;
  lie?: boolean;
  forged?: boolean;
  /** For an age-rated toy: whether the kid is under its age. Unset means a coin toss, so about half are. */
  tooYoung?: boolean;
  /** A second letter from the kid of this (earlier) plan. */
  repeatOf?: Plan;
  toy: string;
  color: ColorName | null;
  addon: Addon | null;
}

type Case = Omit<Plan, 'color' | 'addon' | 'toy'> & { toy?: string; addon?: Addon | null };

/** The average share of naughty kids. */
const NAUGHTY = 1 / 3;

/**
 * The day's deck of letters, in a shuffled order. The rule that is new today is tested by at least two letters, and
 * each new toy is asked for at least once. The other letters are random, so older rules come up often but not
 * always. On average a third of the kids are naughty; a given pile can have more or fewer.
 */
function planDay(cfg: DayConfig, prev: DayConfig | undefined): Plan[] {
  const isNew = (rule: keyof Rules) => !cfg.plus && cfg[rule] && !prev?.[rule];
  const twice = (c: Case): Case[] => [{ ...c }, { ...c }];

  // Ways to be naughty: whether in force, and whether new today.
  const kinds: { on: boolean; fresh: boolean; c: Case }[] = [
    { on: true, fresh: !prev && !cfg.plus, c: { why: 'count' } },
    { on: cfg.claims, fresh: isNew('claims'), c: { why: 'trick', lie: true } },
    { on: cfg.animalsDouble, fresh: isNew('animalsDouble'), c: { why: 'animal' } },
    { on: cfg.forgeries, fresh: isNew('forgeries'), c: { why: 'trick', forged: true } },
    { on: cfg.repeats, fresh: isNew('repeats'), c: { why: 'repeat' } },
  ];
  const active = kinds.filter((k) => k.on);
  const naughty = active.flatMap((k) => (k.fresh ? twice(k.c) : []));

  const fresh = cfg.plus ? [] : cfg.toys.filter((n) => !prev?.toys.includes(n));
  const nice: Case[] = [];
  if (cfg.ageRatings) {
    // Each age-rated toy comes with a kid on either side of its age; a new rule gets one more too-young kid.
    for (const toy of fresh.filter((n) => toyByName(n).minAge)) {
      nice.push({ why: null, toy, tooYoung: true }, { why: null, toy, tooYoung: false });
      if (isNew('ageRatings')) nice.push({ why: null, toy, tooYoung: true });
    }
  }
  if (isNew('addons')) {
    // The toy takes the add-on, and so does its junior toy, in case the kid is too young.
    const takes = (n: string, a: Addon) => toyByName(n).addons.includes(a);
    for (const addon of shuffle([...ADDONS]).slice(0, 2)) {
      const toys = cfg.toys.filter((n) => takes(n, addon) && (!toyByName(n).junior || takes(toyByName(n).junior!, addon)));
      nice.push({ why: null, addon, toy: pick(toys) });
    }
  }
  for (const toy of fresh) if (!nice.some((c) => c.toy === toy)) nice.push({ why: null, toy });
  // Each free letter is naughty by chance, so that the pile is a third naughty on average.
  const free = cfg.letters - naughty.length - nice.length;
  const odds = Math.min(1, Math.max(0, (cfg.letters * NAUGHTY - naughty.length) / free));
  for (let i = 0; i < free; i++) {
    if (Math.random() < odds) naughty.push({ ...pick(active).c });
    else nice.push({ why: null });
  }

  const plans: Plan[] = [...nice, ...naughty.filter((c) => c.why !== 'repeat')].map((c) => {
    const toy = c.toy ?? pick(cfg.toys);
    return { ...c, toy, color: cfg.colors ? pick(COLORS) : null, addon: c.addon !== undefined ? c.addon : randomAddon(cfg, toy) };
  });
  // Second letters come from nice kids, and ask for a different toy.
  const repeats = naughty.filter((c) => c.why === 'repeat').length;
  for (const first of shuffle(plans.filter((p) => !p.why)).slice(0, repeats)) {
    const toy = pick(cfg.toys.filter((n) => n !== first.toy));
    plans.push({ why: 'repeat', repeatOf: first, toy, color: cfg.colors ? pick(COLORS) : null, addon: randomAddon(cfg, toy) });
  }
  const order = shuffle(plans);
  // A second letter always comes after the first; swapping the pair keeps the order unbiased.
  for (const p of plans) {
    const [i, j] = [order.indexOf(p), p.repeatOf ? order.indexOf(p.repeatOf) : -1];
    if (j > i) [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function randomAddon(cfg: DayConfig, toy: string): Addon | null {
  return cfg.addons && Math.random() < 0.6 ? pick(toyByName(toy).addons) ?? null : null;
}

function makeWish(cfg: DayConfig, plan: Plan, name: string, prevWish: Wish | undefined): Wish {
  const minAge = toyByName(plan.toy).minAge;
  const tooYoung = plan.tooYoung ?? Math.random() < 0.5;
  const [lo, hi] = !minAge || !cfg.ageRatings ? [4, 12] : tooYoung ? [4, minAge - 1] : [minAge, 12];
  let kid!: Pick<Wish, 'report' | 'signedAge' | 'claim' | 'nice' | 'why'>;
  for (let attempt = 0; attempt < 500; attempt++) {
    const age = lo + rand(hi - lo + 1);
    const claim = plan.lie || (cfg.claims && !plan.forged && Math.random() < 0.3) ? pick(CLAIMS) : null;
    const lie = !!plan.lie || (!!claim && Math.random() < 0.5);
    const draft = {
      report: { name, age, entries: buildEntries(cfg, claim, lie) },
      signedAge: plan.forged ? age + 1 + rand(3) : age,
      claim,
    };
    const why = naughtyBy(draft, cfg);
    kid = { ...draft, nice: why === null, why };
    if (why === plan.why) break;
  }

  return finish(cfg, plan, kid, prevWish);
}

/** The same kid writes again for a second gift: same name, age and Elf Report, but another toy and wording. */
function secondLetter(cfg: DayConfig, plan: Plan, first: Wish, prevWish: Wish | undefined): Wish {
  return finish(cfg, plan, { report: first.report, signedAge: first.signedAge, claim: null, nice: false, why: 'repeat' }, prevWish);
}

function finish(cfg: DayConfig, plan: Plan, kid: Pick<Wish, 'report' | 'signedAge' | 'claim' | 'nice' | 'why'>, prevWish: Wish | undefined): Wish {
  const { toy, color, addon } = plan;
  const t = toyByName(toy);
  const wantToy = cfg.ageRatings && t.minAge && kid.report.age < t.minAge ? t.junior! : toy;
  const wantAddon = addon && toyByName(wantToy).addons.includes(addon) ? addon : null;
  return {
    ...kid, toy, color, addon, wantToy, wantAddon,
    ...writeLetter(toy, color, addon, kid.claim, prevWish, !cfg.highlights),
    picks: [],
    plain: !cfg.highlights || undefined,
  };
}

// ---------- shift loop ----------

function resolve(day: Day, wish: Wish, outcome: Outcome) {
  if (outcome.kind === 'gift') day.gifts++;
  else if (outcome.kind === 'coal') day.coal++;
  else {
    day.wrong++;
    day.mistakes.push({ wish, reason: outcome.reason });
  }
  day.letterTimes.push(day.time - day.letterTimes.reduce((a, b) => a + b, 0));
  const spirit = outcome.kind === 'wrong' ? outcome.spirit : outcome.kind === 'gift' ? SPIRIT_GIFT : 0;
  const stress = outcome.kind === 'wrong' ? outcome.stress : 0;
  const before = { spirit: day.spirit, stress: day.stress };
  day.spirit = Math.max(0, Math.min(SPIRIT_MAX, day.spirit + spirit));
  day.stress = Math.max(0, Math.min(STRESS_MAX, day.stress + stress));
  day.queue.splice(day.queue.indexOf(wish), 1);
  day.events.push({ wish, outcome, spirit: day.spirit - before.spirit, stress: day.stress - before.stress });
  if (day.spirit <= 0) lose(day, 'spirit');
  else if (day.stress >= STRESS_MAX) lose(day, 'stress');
}

function lose(day: Day, by: 'spirit' | 'stress') {
  day.result = 'lost';
  day.lostBy = by;
}

/**
 * The shift ends when the pile is done. Work past 11 AM builds Stress. Before 11 AM, full Spirit
 * calms Santa, and logging off by 11 AM relaxes him.
 */
export function update(day: Day, dt: number) {
  if (day.result) return;
  const prev = clockOf(day);
  day.time += dt;
  const now = clockOf(day);
  const regulation = Math.min(now, SHIFT_SECONDS) - Math.min(prev, SHIFT_SECONDS);
  const over = Math.max(0, now - SHIFT_SECONDS) - Math.max(0, prev - SHIFT_SECONDS);
  const calm = day.spirit >= SPIRIT_MAX ? regulation * STRESS_SPIRIT_BONUS_PER_SECOND : 0;
  day.stress = Math.max(0, Math.min(STRESS_MAX, day.stress + over * STRESS_PER_OVERTIME_SECOND - calm));
  if (day.stress >= STRESS_MAX) return lose(day, 'stress');
  if (day.queue.length > 0) return;
  day.result = 'done';
  if (now <= SHIFT_SECONDS) {
    day.stress -= Math.min(day.stress, RELAX_ON_TIME + (SHIFT_SECONDS - now) * RELAX_PER_SPARE_SECOND);
  }
}

// ---------- order form ----------

/**
 * `key` is the label's first letter, so labels within a step start with different letters.
 * `slot` is a fixed grid position, so buttons never move as the catalog grows.
 */
export interface Choice { value: string; label: string; key: string; slot: number; icon?: string; tint?: string; color?: ColorName }

/** Grid size per step, sized for the full catalog. */
export const SLOTS: Record<Step, { cols: number; rows: number }> = {
  toy: { cols: 5, rows: 2 },
  color: { cols: 3, rows: 1 },
  addon: { cols: 4, rows: 1 },
};

/** Options for step `s` of `w`, given the picks made before it. */
export function choicesAt(day: Day, w: Wish, s: number): Choice[] {
  return optionsAt(day, w, s).map((c) => ({ ...c, key: c.label[0].toUpperCase() }));
}

function optionsAt(day: Day, w: Wish, s: number): Omit<Choice, 'key'>[] {
  const step = stepsFor(day.cfg)[s];
  if (step === 'toy') {
    return [
      ...TOYS.flatMap((t, slot) => (day.cfg.toys.includes(t.name) ? [{ value: t.name, label: t.name, icon: t.icon, tint: '#6a2c91', slot }] : [])),
      { value: 'coal', label: 'coal', icon: '🪨', tint: '#343a40', slot: SLOTS.toy.cols * SLOTS.toy.rows - 1 },
    ];
  }
  if (step === 'color') return COLORS.map((c, slot) => ({ value: c, label: c, color: c, slot }));
  const toy = toyByName(w.picks[0]);
  return [
    ...ADDONS.flatMap((a, slot) => (toy.addons.includes(a) ? [{ value: a, label: a, icon: ADDON_ICONS[a], slot }] : [])),
    { value: 'none', label: 'none', slot: ADDONS.length },
  ];
}

export function currentWish(day: Day): Wish | null {
  return day.queue[0] ?? null;
}

/**
 * Pick an option on the current wish's next step. Picks are final.
 * Picking a toy means the kid is nice; picking coal sends it at once. The last step sends the gift.
 */
export function choose(day: Day, value: string) {
  const w = currentWish(day);
  if (!w || day.result) return;
  const s = w.picks.length;
  if (!choicesAt(day, w, s).some((c) => c.value === value)) return;
  w.picks.push(value);
  if (s === 0 && value === 'coal') {
    resolve(day, w, w.nice ? { kind: 'wrong', reason: `${w.report.name} was nice!`, spirit: SPIRIT_COAL_FOR_NICE, stress: 0 } : { kind: 'coal' });
  } else if (w.picks.length === stepsFor(day.cfg).length) {
    deliver(day, w);
  }
}

/**
 * A toy for a naughty kid, or an age-rated toy for a kid who is too young, stresses Santa.
 * Any other order that does not match the letter costs Spirit. Penalties add up.
 */
function deliver(day: Day, w: Wish) {
  const steps = stepsFor(day.cfg);
  const got = (s: Step) => w.picks[steps.indexOf(s)];
  let orderError: string | null = null;
  let tooYoung = false;
  if (got('toy') !== w.wantToy) {
    tooYoung = got('toy') === w.toy;
    orderError = tooYoung ? `Too young for a ${w.toy}!` : 'Wrong toy';
  } else if (steps.includes('color') && got('color') !== w.color) orderError = 'Wrong color';
  else if (steps.includes('addon')) {
    const a = got('addon') === 'none' ? null : got('addon');
    if (a !== w.wantAddon) orderError = w.wantAddon ? (a ? 'Wrong add-on' : 'Forgot the add-on') : 'No add-on wanted';
  }
  if (w.nice && !orderError) return resolve(day, w, { kind: 'gift' });
  const naughty = w.why === 'repeat' ? `${w.report.name} already wrote today!` : `${w.report.name} was naughty!`;
  const reason = [w.nice ? null : naughty, orderError].filter(Boolean).join(' ');
  resolve(day, w, {
    kind: 'wrong',
    reason,
    spirit: orderError && !tooYoung ? SPIRIT_WRONG_TOY : 0,
    stress: (w.nice ? 0 : STRESS_TOY_FOR_NAUGHTY) + (tooYoung ? STRESS_TOO_YOUNG : 0),
  });
}

// ---------- review ----------

/** The right answer for a letter, as option labels. */
export function rightAnswer(cfg: DayConfig, w: Wish): string[] {
  if (!w.nice) return ['🪨 coal'];
  const steps = stepsFor(cfg);
  const parts = [`${toyByName(w.wantToy).icon} ${w.wantToy}`];
  if (steps.includes('color')) parts.push(w.color!);
  if (steps.includes('addon')) parts.push(w.wantAddon ? `${ADDON_ICONS[w.wantAddon]} ${w.wantAddon}` : 'no add-on');
  return parts;
}

/** Why the right answer is right, in one or two sentences. */
export function explain(cfg: DayConfig, w: Wish): string {
  const r = w.report;
  if (w.why === 'count') return 'The Elf Report has more ✗ than ✓, so the kid is naughty.';
  if (w.why === 'animal') return 'Each ✗ about an animal counts as two ✗. That gives the report more ✗ than ✓, so the kid is naughty.';
  if (w.why === 'repeat') return `${r.name} already wrote today. A second letter for a second gift is greedy, so it gets 🪨 coal.`;
  if (w.why === 'trick') {
    if (cfg.forgeries && isForged(w)) {
      return `The letter says age ${w.signedAge}, but the report says ${r.name} is ${r.age}. The letter is forged, so the kid is naughty.`;
    }
    return `The letter says “${w.claim!.claim}” The report says “${w.claim!.lie.text}”. The kid lied, so the kid is naughty.`;
  }
  if (w.picks[0] === 'coal') return 'The report has at least as many ✓ as ✗, and the letter is honest, so the kid is nice.';
  const steps = stepsFor(cfg);
  const got = (s: Step) => w.picks[steps.indexOf(s)];
  const t = toyByName(w.toy);
  if (got('toy') !== w.wantToy) {
    return got('toy') === w.toy
      ? `${r.name} is ${r.age}. The ${w.toy} is for ages ${t.minAge}+, so a younger kid gets the ${t.junior} instead.`
      : `The letter asks for a ${w.toy}.`;
  }
  if (steps.includes('color') && got('color') !== w.color) return `The letter asks for ${w.color}.`;
  if (!w.addon) return 'The letter does not ask for an add-on.';
  if (!w.wantAddon) return `The letter asks for ${addonArticle(w.addon)} ${w.addon}, but a ${w.addon} does not fit a ${w.wantToy}. Send no add-on.`;
  return `The letter asks for ${addonArticle(w.addon)} ${w.addon}.`;
}

/** "a ribbon", "a bell", but "an extra power pack": toys with batteries already have one. */
function addonArticle(addon: Addon) {
  return addon === 'power pack' ? 'an extra' : 'a';
}
