export type ColorName = 'red' | 'green' | 'blue';
export type Addon = 'ribbon' | 'bell' | 'power pack';

/**
 * Every option's hotkey is its first letter, so names within a step (toys, colors, add-ons)
 * must start with different letters.
 */
export interface Toy {
  name: string;
  icon: string;
  /** Kids younger than this get `junior` instead (when age ratings are in force). */
  minAge?: number;
  junior?: string;
  /** Add-ons that make sense for this toy. */
  addons: Addon[];
}

/** In the order they are introduced, so earlier toys keep their button positions. */
export const TOYS: Toy[] = [
  { name: 'bear', icon: '🧸', addons: ['ribbon', 'bell'] },
  { name: 'train', icon: '🚂', addons: ['bell', 'power pack'] },
  { name: 'robot', icon: '🤖', addons: ['power pack'] },
  { name: 'sled', icon: '🛷', addons: ['bell', 'ribbon'] },
  { name: 'unicorn', icon: '🦄', addons: ['ribbon', 'bell'] },
  { name: 'drone', icon: '🚁', minAge: 10, junior: 'robot', addons: ['power pack'] },
  { name: 'hoverboard', icon: '🛹', minAge: 8, junior: 'sled', addons: ['bell', 'ribbon'] },
  { name: 'game console', icon: '🎮', minAge: 8, junior: 'robot', addons: ['power pack'] },
  { name: 'penguin', icon: '🐧', addons: ['ribbon'] },
];
export const toyByName = (name: string) => TOYS.find((t) => t.name === name)!;

export const COLORS: ColorName[] = ['red', 'green', 'blue'];
export const PAINT: Record<ColorName, string> = { red: '#d62828', green: '#2a9d3a', blue: '#1d6fd6' };
export const ADDONS: Addon[] = ['ribbon', 'bell', 'power pack'];
export const ADDON_ICONS: Record<Addon, string> = { ribbon: '🎀', bell: '🔔', 'power pack': '🔋' };

export interface Entry { text: string; good: boolean; animal?: boolean }

export const GOOD_ENTRIES: Entry[] = [
  { text: 'Helped Grandma carry the groceries', good: true },
  { text: 'Said thank you to the bus driver', good: true },
  { text: 'Gave half a sandwich to a classmate', good: true },
  { text: 'Fed the cat every day', good: true, animal: true },
  { text: "Shoveled the neighbor's driveway", good: true },
  { text: 'Made a get-well card for a friend', good: true },
  { text: 'Let little brother win at checkers', good: true },
  { text: 'Rescued a baby bird from a puddle', good: true, animal: true },
  { text: 'Helped set the table without being asked', good: true },
  { text: 'Sat with the new kid at lunch', good: true },
  { text: 'Returned a lost wallet to its owner', good: true },
  { text: 'Read bedtime stories to little sister', good: true },
  { text: 'Brushed the neighbor’s old dog', good: true, animal: true },
  { text: 'Picked up litter at the playground', good: true },
  { text: 'Said sorry first after a fight', good: true },
  { text: 'Watered the class plants all winter', good: true },
  { text: 'Cleaned the hamster cage every week', good: true, animal: true },
  { text: 'Donated old toys to the shelter', good: true },
];

export const BAD_ENTRIES: Entry[] = [
  { text: "Put a frog in the teacher's desk", good: false, animal: true },
  { text: "Pulled the cat's tail", good: false, animal: true },
  { text: "Hid sister's shoes before school", good: false },
  { text: 'Threw snowballs at the mail carrier', good: false },
  { text: "Ate all of Santa's cookies", good: false },
  { text: 'Chased the ducks at the park', good: false, animal: true },
  { text: 'Drew on the living room wall', good: false },
  { text: 'Fed the dog a cookie under the table', good: false, animal: true },
  { text: 'Cut a hole in the curtains', good: false },
  { text: 'Peeked at presents in the closet', good: false },
  { text: 'Put glitter in Dad’s shampoo', good: false },
  { text: 'Let the goldfish “swim” in the bathtub', good: false, animal: true },
  { text: 'Cheated at the spelling bee', good: false },
  { text: 'Licked every cupcake at the bake sale', good: false },
  { text: 'Taught the parrot a rude word', good: false, animal: true },
  { text: 'Locked brother out on the porch', good: false },
  { text: 'Unplugged the fridge to charge a game', good: false },
  { text: 'Hid the TV remote for a week', good: false },
];

/** A checkable claim in the letter. The report backs it up (`truth`) or contradicts it (`lie`). */
export interface Claim { claim: string; truth: Entry; lie: Entry }

export const CLAIMS: Claim[] = [
  {
    claim: 'I always share with my sister.',
    truth: { text: 'Shared snacks with sister', good: true },
    lie: { text: 'Refused to share crayons with sister', good: false },
  },
  {
    claim: 'I keep my room super tidy.',
    truth: { text: 'Cleaned room without being asked', good: true },
    lie: { text: 'Room declared a disaster zone', good: false },
  },
  {
    claim: 'I am always kind to our dog.',
    truth: { text: 'Walked the dog every morning', good: true, animal: true },
    lie: { text: 'Painted the dog blue', good: false, animal: true },
  },
  {
    claim: 'I go to bed on time every night.',
    truth: { text: 'In bed by 8 every night', good: true },
    lie: { text: 'Snuck downstairs at midnight 4 times', good: false },
  },
  {
    claim: 'I did all my homework!',
    truth: { text: 'Finished homework early all week', good: true },
    lie: { text: 'Told the teacher the cat ate the homework', good: false },
  },
  {
    claim: 'I eat all my vegetables.',
    truth: { text: 'Asked for seconds of spinach', good: true },
    lie: { text: 'Hid peas in the plant pot', good: false },
  },
  {
    claim: 'I never fight with my brother.',
    truth: { text: 'Built a snow fort with brother', good: true },
    lie: { text: 'Broke a lamp in a pillow fight with brother', good: false },
  },
  {
    claim: 'I always tell the truth.',
    truth: { text: 'Owned up to breaking a vase', good: true },
    lie: { text: 'Blamed the broken vase on the cat', good: false, animal: true },
  },
  {
    claim: 'I help Mom with the dishes.',
    truth: { text: 'Dried the dishes every night', good: true },
    lie: { text: 'Hid dirty dishes under the bed', good: false },
  },
  {
    claim: 'I take good care of my fish.',
    truth: { text: 'Fed the fish and cleaned the tank', good: true, animal: true },
    lie: { text: 'Forgot to feed the fish for a week', good: false, animal: true },
  },
  {
    claim: 'I am nice to everyone at school.',
    truth: { text: 'Made a card for every classmate', good: true },
    lie: { text: 'Called a classmate a smelly sock', good: false },
  },
  {
    claim: 'I practice piano every day.',
    truth: { text: 'Practiced piano without a reminder', good: true },
    lie: { text: 'Hid the piano book behind the sofa', good: false },
  },
];

export const NAMES = [
  'Maya', 'Mia', 'Leo', 'Theo', 'Ava', 'Eva', 'Finn', 'Flynn', 'Lily', 'Lila', 'Zoe', 'Chloe', 'Eli', 'Ali', 'Noor',
  'Nora', 'Sam', 'Pam', 'Omar', 'Amar', 'Rosa', 'Rosie', 'Kenji', 'Kenzo', 'Aiden', 'Aidan', 'Amara', 'Anya', 'Arlo',
  'Asha', 'Ayla', 'Bea', 'Ben', 'Bo', 'Caleb', 'Cara', 'Cleo', 'Cora', 'Dara', 'Dev', 'Diego', 'Dina', 'Eden',
  'Elsa', 'Ella', 'Emil', 'Emma', 'Esme', 'Ezra', 'Felix', 'Fern', 'Freya', 'Gus', 'Hana', 'Hannah', 'Hugo', 'Ida',
  'Iris', 'Isla', 'Ivan', 'Ivy', 'Jada', 'Jade', 'Jai', 'Jamal', 'Jan', 'June', 'Juno', 'Kai', 'Kaia', 'Kara',
  'Kofi', 'Lars', 'Lena', 'Levi', 'Liam', 'Luca', 'Lucy', 'Lulu', 'Luna', 'Mae', 'Malik', 'Mara', 'Marco', 'Mateo',
  'Max', 'Mila', 'Milo', 'Mina', 'Nia', 'Nico', 'Nina', 'Noah', 'Nola', 'Olga', 'Olive', 'Ollie', 'Omari', 'Oscar',
  'Otto', 'Pablo', 'Paz', 'Pia', 'Priya', 'Quinn', 'Rafa', 'Ravi', 'Reza', 'Rhea', 'Rio', 'Ronan', 'Ruby', 'Rumi',
  'Ruth', 'Sana', 'Sara', 'Sasha', 'Seth', 'Sina', 'Sol', 'Tara', 'Tess', 'Teo', 'Tom', 'Uma', 'Una', 'Vera', 'Vik',
  'Wren', 'Xan', 'Yara', 'Yuki', 'Yusuf', 'Zara', 'Zayn', 'Zeke', 'Ziva', 'Abe', 'Ada', 'Alma', 'Ari', 'Ayo', 'Bram',
  'Cai', 'Dani', 'Dex', 'Edie', 'Eliza', 'Enzo', 'Femi', 'Gia', 'Gwen', 'Hiro', 'Idris', 'Ines', 'Jonah', 'Jude',
  'Kian', 'Kit', 'Lev', 'Lola', 'Mabel', 'Mei', 'Moss', 'Nell', 'Neve', 'Obi', 'Odin', 'Orla', 'Pip', 'Reed', 'Remy',
  'Rory', 'Sage', 'Sami', 'Suki', 'Taj', 'Tomas', 'Vida', 'Wes', 'Willa', 'Yan', 'Zac', 'Zuri', 'Amir', 'Bodhi',
  'Dax',
];

/** Real seconds from 10 to 11 AM; one second is one game minute. Shifts run past it if the pile is not done. */
export const SHIFT_SECONDS = 60;

/** Santa's lines while he works past 11 AM. */
export const GRUMBLES = [
  'This is cutting into my spikeball time.',
  'My piña colada is getting warm.',
  'The sandcastle contest starts at noon!',
  'Mrs. Claus said this would take one hour.',
  'I can hear the volleyball game without me.',
  'My sunscreen is wearing off.',
  'That crab just stole my flip-flop.',
  'The tide is coming in. My towel!',
  'Do the elves ever take a vacation? No. And look at them.',
  'I came here to NOT read lists.',
  'Rudolph is surfing right now. Surfing!',
  'My tan line will be the shape of a desk.',
];

/** Rules that, once in force, stay in force for the rest of the game. */
export interface Rules {
  colors: boolean;
  addons: boolean;
  ageRatings: boolean;
  claims: boolean;
  forgeries: boolean;
  animalsDouble: boolean;
  /** Some kids write a second letter for a second gift: it gets coal. */
  repeats: boolean;
}

export interface DayConfig extends Rules {
  date: string;
  /** Toys available all shift. New toys only arrive between shifts. */
  toys: string[];
  /** Letters in the day's pile. */
  letters: number;
  /** The tutorial clock: it slows down as it nears 11 AM and never gets there. */
  slowClock: boolean;
  /** Toy, color and add-on words are in their own ink. New Game+ turns this off. */
  highlights: boolean;
  /** New Game+: every rule from the start, and nothing counts as new. */
  plus: boolean;
  /** Morning memo lines from the Head Elf; `NEW:` lines introduce a mechanic. New toys are added by `memoFor`. */
  memo: string[];
  /** Player instructions, shown apart from the memo. `{pick}` becomes how to pick with the current input. */
  howTo?: string[];
}

/** What each day adds. Rules and toys carry over to all later days. */
const CALENDAR: { letters: number; memo: string[]; rules?: Partial<Rules>; toys?: string[]; howTo?: string[] }[] = [
  {
    letters: 6,
    toys: ['bear', 'train'],
    memo: [
      'Welcome back, Santa! I stopped the clocks today, so take your time.',
      'Each letter comes with an Elf Report. Good children get the toy they asked for. Naughty ones get 🪨 coal.',
      'A child is good if the report has at least as many ✓ as ✗.',
    ],
    howTo: [
      'Letters come one at a time. Pick a toy, or coal: {pick}. Picks are final.',
      'Christmas Spirit: the right toys raise it. Coal for a good child, or the wrong toy, lowers it. If it runs out, you lose.',
      'Santa’s Stress: rises when he works past 11 AM or gives a toy to a naughty child. It falls when he finishes by 11, and while Spirit is full. If it fills up, Santa quits and you lose.',
      'Need a break, or the rules again? {pause}.',
    ],
  },
  { letters: 6, memo: ['The clocks run again today. Finish by 11 AM, and Santa stays calm.'] },
  { letters: 7, toys: ['robot'], memo: ['The workshop has a new toy in stock.'] },
  { letters: 9, memo: ['A busy day: a bigger pile, but nothing new to learn.'] },
  { letters: 8, rules: { colors: true }, memo: ['NEW: Toys come in colors. Match the color in the letter.'] },
  { letters: 9, memo: ['More colors today. Check the color in each letter.'] },
  {
    letters: 9,
    rules: { claims: true },
    memo: ['NEW: Kids lie. If the letter claims something the Elf Report contradicts, the kid is naughty.'],
  },
  { letters: 10, memo: ['Watch for lies: check each claim in a letter against the Elf Report.'] },
  { letters: 11, memo: ['A busy day. The pile is the biggest yet.'] },
  {
    letters: 10,
    rules: { ageRatings: true },
    toys: ['drone'],
    memo: ['NEW: Some toys are age-rated. A kid under the age gets the junior toy instead, in the same color. Use the age on the Elf Report.'],
  },
  { letters: 10, toys: ['sled'], memo: ['The workshop has a new toy in stock.'] },
  { letters: 11, toys: ['game console'], memo: ['A new age-rated toy today. Check the age on each report.'] },
  { letters: 12, memo: ['A busy day: a bigger pile, but nothing new to learn.'] },
  { letters: 11, rules: { addons: true }, memo: ['NEW: Add-ons. Add the one in the letter. Each add-on only fits some toys:'] },
  { letters: 11, toys: ['unicorn', 'penguin'], memo: ['Two new toys in stock today.'] },
  {
    letters: 11,
    rules: { animalsDouble: true },
    memo: ['NEW: Being mean to animals counts double. On the Elf Report, each ✗ about an animal (like “Pulled the cat’s tail”) counts as two ✗.'],
  },
  { letters: 13, memo: ['A busy day. Remember: animal ✗ count double.'] },
  {
    letters: 12,
    rules: { forgeries: true },
    memo: ['NEW: Forged letters. Some kids add a year or two to their age. If the age on the letter does not match the Elf Report, the kid is naughty.'],
  },
  { letters: 12, toys: ['hoverboard'], memo: ['The last new toy of the year is in stock.'] },
  { letters: 13, memo: ['A busy day: a bigger pile, but nothing new to learn.'] },
  { letters: 14, memo: ['Four days to go. The piles only grow from here.'] },
  { letters: 14, memo: ['A busy day. Three days to go.'] },
  { letters: 15, memo: ['The day before Christmas Eve. Two shifts to go.'] },
  {
    letters: 18,
    rules: { repeats: true },
    memo: [
      'Christmas Eve. Last shift, and the biggest pile!',
      'NEW: Some kids write twice today, to get a second gift. That is greedy: the second letter gets 🪨 coal. Remember who already wrote.',
    ],
  },
];

const NO_RULES: Rules = { colors: false, addons: false, ageRatings: false, claims: false, forgeries: false, animalsDouble: false, repeats: false };

export const DAYS: DayConfig[] = [];
for (const [i, c] of CALENDAR.entries()) {
  const prev = DAYS[i - 1];
  DAYS.push({
    ...(prev ?? NO_RULES),
    ...c.rules,
    date: `Dec ${i + 1}`,
    toys: [...(prev?.toys ?? []), ...(c.toys ?? [])],
    letters: c.letters,
    slowClock: i === 0,
    highlights: true,
    plus: false,
    memo: c.memo,
    howTo: c.howTo,
  });
}

/** New Game+ piles are this much bigger. */
const PLUS_LETTERS = 1.5;

/** New Game+: every rule and toy from Dec 1, no tutorial clock, no colored words, and bigger piles. */
export const PLUS_DAYS: DayConfig[] = DAYS.map((d, i) => ({
  ...DAYS[DAYS.length - 1],
  date: d.date,
  letters: Math.round(d.letters * PLUS_LETTERS),
  slowClock: false,
  highlights: false,
  plus: true,
  memo: i === 0
    ? [
      'NEW GAME+: Every rule is in force from today. The letters have no colored words, and the piles are bigger.',
      'Each add-on only fits some toys:',
    ]
    : i === DAYS.length - 1 ? ['Christmas Eve. Last shift, and the biggest pile!'] : [`${Math.round(d.letters * PLUS_LETTERS)} letters today.`],
  howTo: undefined,
}));

export const configFor = (index: number, plus: boolean) => (plus ? PLUS_DAYS : DAYS)[index];

/** Mrs. Claus writes to Santa before the first shift and when the game ends. */
export const MRS_CLAUS = {
  intro: [
    'I know you are on vacation. But the wishlists keep coming, and the elves need you to read them. They packed you a Porta-Desk.',
    'Only one hour each morning, from 10 to 11 AM. The Head Elf sends you a memo every day with what to do.',
    'Then back to the beach, I promise. And do not work past 11. You get so grumpy.',
  ],
  won: [
    'Every letter is answered, and the sleigh is packed. The elves are very proud of you. So am I.',
    'Now fold up the Porta-Desk and enjoy the sun. You earned it.',
    'P.S. Wear sunscreen.',
  ],
  ruined: [
    'Too many wrong gifts went out, and the Christmas Spirit ran out. The elves are fixing what they can.',
    'Do not be sad, dear. There is always next year. Come home soon.',
  ],
  quit: [
    'The Head Elf tells me the Porta-Desk is at the bottom of the sea.',
    'I did ask you to stop at 11, dear. Christmas will be late this year. Rest now, and we will try again next year.',
  ],
};

function toyDetails(name: string, cfg: DayConfig) {
  const t = toyByName(name);
  const junior = t.junior && toyByName(t.junior);
  return `${t.icon} ${t.name}${cfg.ageRatings && junior ? ` (ages ${t.minAge}+, younger kids get ${junior.icon} ${junior.name})` : ''}`;
}

/** Which of the day's toys each add-on fits. */
export function addonFits(cfg: DayConfig): string[] {
  return ADDONS.map((a) => `${ADDON_ICONS[a]} ${a}: ${cfg.toys.filter((n) => toyByName(n).addons.includes(a)).join(', ')}`);
}

/** The morning memo: the day's notes, add-on fits when add-ons are new, then the toys introduced today. */
export function memoFor(cfg: DayConfig, prev: DayConfig | undefined): string[] {
  const lines: string[] = [];
  for (const line of cfg.memo) {
    lines.push(line);
    if (line.endsWith('only fits some toys:')) lines.push(...addonFits(cfg));
  }
  const fresh = cfg.toys.filter((n) => !prev?.toys.includes(n));
  if (fresh.length) lines.push(`${prev ? 'NEW TOYS' : 'TOYS'}: ${fresh.map((n) => toyDetails(n, cfg)).join(', ')}.`);
  return lines;
}

/** Every rule in force on a day, for the rulebook. */
export function rulesFor(cfg: DayConfig): string[] {
  const rules = [
    'Nice kids get the toy they asked for. Naughty kids get 🪨 coal instead of a toy.',
    `Nice if the Elf Report has at least as many ✓ as ✗${cfg.animalsDouble ? '. Each ✗ about an animal counts as two ✗' : ''}.`,
    'Spirit: the right toys raise it. Coal for a good child, or the wrong toy, color or add-on, lowers it.',
    `Stress: rises after 11 AM and when a naughty child gets a toy${cfg.ageRatings ? ', or a child gets a toy they are too young for' : ''}. Finishing by 11, and full Spirit before 11, calm Santa down.`,
  ];
  if (cfg.claims) rules.push('A claim in the letter that the report contradicts means naughty.');
  if (cfg.forgeries) rules.push('Age on the letter differs from the report: forged, naughty.');
  if (cfg.ageRatings) rules.push('Too young for an age-rated toy: send the junior toy, same color.');
  if (cfg.colors) rules.push('Match the color in the letter.');
  if (cfg.addons) rules.push('Add the add-on from the letter.');
  if (cfg.repeats) rules.push('A kid who already wrote today gets 🪨 coal for the second letter.');
  return rules;
}
