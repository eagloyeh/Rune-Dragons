/* Story, creatures, words. All original. */
'use strict';

const dragon = (el, stage, body, belly, wing, horn, accent, extra) => ({ el, stage, body, belly, wing, horn, accent, ...extra });
const SPECIES = {
  cinderpip:  { name: 'Cinderpip',  el: 'fire',  dragon: dragon('fire', 0, '#6a3552', '#d98a6a', '#a8304a', '#f3e3c8', '#ff7a2a') },
  cinderwing: { name: 'Cinderwing', el: 'fire',  dragon: dragon('fire', 1, '#57294a', '#cc7458', '#93203f', '#f3e3c8', '#ff8a1f') },
  cindraleth: { name: 'Cindraleth', el: 'fire',  dragon: dragon('fire', 2, '#3f1f42', '#c0603f', '#7d1638', '#ffd98a', '#ffb01f') },
  bubblefin:  { name: 'Bubblefin',  el: 'water', dragon: dragon('water', 0, '#2bb0a6', '#d6fff4', '#7fe0d0', '#fff0d8', '#ff8fb8') },
  tidewing:   { name: 'Tidewing',   el: 'water', dragon: dragon('water', 1, '#1f928f', '#c4f7ea', '#63cfc4', '#fff0d8', '#ff7aa8') },
  marivorn:   { name: 'Marivorn',   el: 'water', dragon: dragon('water', 2, '#167478', '#b4efe0', '#48b8b4', '#ffe6b0', '#ff5f97') },
  mossnip:    { name: 'Mossnip',    el: 'leaf',  dragon: dragon('leaf', 0, '#5cae48', '#eaf2a8', '#9fd86a', '#e8c88a', '#8ed05a') },
  fernwing:   { name: 'Fernwing',   el: 'leaf',  dragon: dragon('leaf', 1, '#3f9140', '#e0ec95', '#86c955', '#d8b070', '#b4e05a') },
  oakendrake: { name: 'Oakendrake', el: 'leaf',  dragon: dragon('leaf', 2, '#2f6f3a', '#d5e082', '#6fae42', '#b4834a', '#c8ee5a') },
  lantling:    { name: 'Lantling',  el: 'fire' },
  acornel:     { name: 'Acornel',   el: 'leaf' },
  hootlet:     { name: 'Hootlet',   el: 'star' },
  pagewing:    { name: 'Pagewing',  el: 'star' },
  pebblit:     { name: 'Pebblit',   el: 'leaf' },
  duskit:      { name: 'Duskit',    el: 'star' },
  gearbug:     { name: 'Gearbug',   el: 'star' },
  inkpot:    { name: 'Inkpot',  el: 'water' },
  sparkite:     { name: 'Sparkite',   el: 'star' },
  rimeshell:    { name: 'Rimeshell',  el: 'water' },
  bramblehorn: { name: 'Bramblehorn', el: 'leaf', boss: true },
  gloomstump:    { name: 'Gloomstump',    el: 'leaf', boss: true },
  shardback:   { name: 'Shardback',   el: 'star', boss: true },
  titan:       { name: 'Tickwork Titan', el: 'water', boss: true },
  stormcrag:   { name: 'Stormcrag',   el: 'star', boss: true },
  vexnor:      { name: 'Vexnor', el: 'star', boss: true, dragon: dragon('star', 2, '#4a2a72', '#a778d8', '#8a2f6e', '#e8d9ff', '#ff4f8a', { boss: true }) },
};
const EVOLVE = { cinderpip: ['cinderwing', 9], cinderwing: ['cindraleth', 16], bubblefin: ['tidewing', 9], tidewing: ['marivorn', 16], mossnip: ['fernwing', 9], fernwing: ['oakendrake', 16] };
const EL_NAME = { fire: 'Fire', water: 'Water', leaf: 'Leaf', star: 'Star' };
const EL_COLOR = { fire: '#ff7a2e', water: '#3fa0e8', leaf: '#62b848', star: '#c58bff' };
const BEATS = { fire: 'leaf', leaf: 'water', water: 'fire' };
const MOVES = {
  fire:  [['Spark Puff', 'quick'], ['Flame Swirl', 'strong'], ['Comet Roar', 'mega']],
  water: [['Bubble Pop', 'quick'], ['Wave Crash', 'strong'], ['Deep Roar', 'mega']],
  leaf:  [['Leaf Flick', 'quick'], ['Thorn Twirl', 'strong'], ['Forest Gale', 'mega']],
  star:  [['Twinkle', 'quick'], ['Star Shower', 'strong'], ['Moon Glow', 'mega']],
};

const w = s => s.trim().split(/\s+/);
const l = s => s.trim().split('\n').map(x => x.trim());

/* Six typing levels. quick = short, strong = medium, mega = long. */
const LEVELS = [
  { name: 'Home row', skill: 'the keys where your fingers rest', spc: 1.5,
    quick: w('as ad ha add all ask dad gas had has lad sad fad jag sag lag'),
    strong: w('asks fall flag flask glad half hall salad glass dash flash shall lash gash'),
    mega: l(`a sad lad
      dad had a flag
      ask a lass
      all fall fast
      a glass flask
      dad asks a lad
      a salad flask
      half a glass`).filter(s => !/t/.test(s)),
    shield: w('ask add all gas dad') },
  { name: 'Little words', skill: 'all the lowercase letters', spc: 1.3,
    quick: w('cat dog owl egg fox bat sun map hat web fly red zip box ink jam cup van key pop'),
    strong: w('magic dragon spell wand moon star frog cloud tower quest cave leaf stone river flame brave quill glow'),
    mega: l(`green dragon wings
      the magic map
      a brave little fox
      jump over the log
      open the old box
      quick silver owl
      glowing purple stone
      five sleepy frogs`),
    shield: w('duck hide jump roll block run') },
  { name: 'Capital letters', skill: 'capital letters with the Shift keys', spc: 1.2,
    quick: w('Sun Moon Fox Owl Rex Max Zed Kit Ivy Jet GO ZAP POW Leo Ash Sky'),
    strong: l(`Blue Gem
      Red Wing
      Moon Gate
      Star Cave
      Big Ben
      Sir Frog
      Magic Key
      DRAGON
      Old Oak
      Ruby Ring`),
    mega: l(`The King of Caves
      Ivy and Max Fly
      Look at Zed Go
      Open the Moon Gate
      Sir Rex has a Map
      WAKE UP Dragon
      Find the Lost Ruby
      My Owl is Named Pip`),
    shield: w('Duck Hide Jump STOP Block') },
  { name: 'Numbers', skill: 'the number row', spc: 1.15,
    quick: w('12 45 70 88 39 16 204 57 63 91 30 74 250 19'),
    strong: l(`7 owls
      3 gears
      room 58
      10 keys
      door 42
      9 wands
      1 and 2
      8 frogs
      64 gems
      page 305`),
    mega: l(`4 bells ring at 6
      Gear 12 turns 90 times
      I count 1 2 3 4 5
      Clock 7 has 25 cogs
      Take 36 steps to Door 8
      There are 100 stars
      Open box 47 and 19
      Train 253 leaves at 8`),
    shield: w('911 27 54 81 36 72') },
  { name: 'Marks and symbols', skill: 'marks like . , ! ? and more', spc: 1.1,
    quick: w("Zap! Why? Go! Hi, Oh! No. Yes! Me? Up, up! 5+5 #1 A-Z $9 Who? Run!"),
    strong: l(`Go, go!
      Who's there?
      Don't stop.
      It's me!
      Fly high!
      Is it safe?
      Yes, sir.
      Rock-hard!
      #9 wins!
      2+2=4`),
    mega: l(`Hold on, Dragon!
      Is it 5 o'clock?
      Wow! That's huge.
      Red, gold, and blue.
      Can't catch me!
      Where's my map?
      "Fly," said Mira.
      I'm ready. Let's go!`),
    shield: w("Duck! Hide! No! STOP! Jump!") },
  { name: 'Spell sentences', skill: 'whole sentences', spc: 1.0,
    quick: l(`I can fly!
      Be brave.
      Wake up!
      We won!
      Light the way.
      Go, Dragon!
      I am ready.
      Magic is fun!`),
    strong: l(`I have 3 red apples!
      The owl can see us.
      We found 7 gold keys.
      Don't wake the giant.
      Is Vexnor up there?
      My dragon is #1!
      Step 2: hold on tight.
      Mira said, "Hurry!"`),
    mega: l(`{name}, take 5 steps and jump!
      The 9 lost stars will shine again.
      Can you hear me? I'm on floor 4.
      Words are magic, and I can spell!
      At 12 o'clock, the big bell rings.
      Friends help friends, no matter what.
      {name} and the dragon never give up!
      "Stop!" I said. "Give the words back."`),
    shield: l(`Not today!
      Stay back!
      I'm ok.
      Hold on!
      No way!`) },
];

const WARMUP = ['sad dad', 'a red fox', 'the magic egg'];
const CATCH_LINES = ['be my friend', 'come with me', 'join my team'];
const HEAL_LINES = ['feel better', 'heal up now', 'rest and glow'];
const BIND_BY_LEVEL = [['all glad', 'a lad asks'], CATCH_LINES, ['Come With Me', 'Be My Friend'], ['team of 2', 'you are number 1'], ["Let's be pals!", "Come on, friend!"], ['Will you join my team?', "I'd like to be your friend."]];
const HEAL_BY_LEVEL = [['add salad', 'a glass flask'], HEAL_LINES, ['Heal Up Now', 'Feel Better'], ['rest 10 min', 'drink 2 cups'], ['Get well!', 'Rest, friend.'], ['You are strong and brave!', 'Rest now, then fly again.']];

const CHAPTERS = [
  { name: 'Sprout Meadow', theme: 'meadow', level: 0, lv: 5, wild: ['lantling', 'acornel'], boss: 'bramblehorn', seal: 'Seal of Home',
    intro: [['Keeper Mira', 'This is Sprout Meadow, {name}. The first Rune Seal was taken by a thorny beast called Bramblehorn.'],
      ['Keeper Mira', 'Here the spells use the HOME ROW. Rest your fingers on A S D F and J K L ; before every spell. Feel the little bumps on F and J!'],
      ['Keeper Mira', 'Follow the path. Creatures hide in the tall grass, and you can make friends with them.']],
    trainers: [
      ['Apprentice Tobi', 'green', ['acornel'], 'I just learned my home keys. Want to see?'],
      ['Gardener Posy', 'pink', ['lantling'], 'My lantern sprite loves a quick spell!'],
      ['Shepherd Finn', 'blue', ['acornel', 'lantling'], 'Two creatures, one me. Ready?'],
      ['Scout Nell', 'red', ['pagewing'], 'Bramblehorn is close. Prove you can reach him.']],
    bossLine: 'GRRR... This seal is mine. Small fingers cannot spell me away!',
    reward: 'The Seal of Home glows. Your fingers remember where they live!' },
  { name: 'Whisperwood', theme: 'forest', level: 1, lv: 9, wild: ['hootlet', 'pagewing'], boss: 'gloomstump', seal: 'Seal of Words',
    intro: [['Keeper Mira', 'Whisperwood used to chatter all day. Now it only whispers. Vexnor has been eating its words.'],
      ['Keeper Mira', 'Spells here use EVERY lowercase letter. Reach up and down, then come back home.']],
    trainers: [
      ['Ranger Juno', 'green', ['hootlet'], 'Shh! My owl only listens to good spellers.'],
      ['Witch Hazel', 'pink', ['acornel', 'pagewing'], 'I brewed a challenge for you.'],
      ['Woodcutter Bram', 'red', ['lantling', 'hootlet'], 'Nobody passes without a duel!'],
      ['Twins Lio and Ari', 'blue', ['pagewing', 'acornel'], 'We finish each other\'s spells.']],
    bossLine: 'Hush now... the forest is quiet... and you will be too.',
    reward: 'The Seal of Words glows. The trees are chattering again!' },
  { name: 'Crystal Caves', theme: 'cave', level: 2, lv: 12, wild: ['pebblit', 'duskit'], boss: 'shardback', seal: 'Seal of Capitals',
    intro: [['Keeper Mira', 'The Crystal Caves answer only to CAPITAL letters.'],
      ['Keeper Mira', 'Hold SHIFT with the little finger of your OTHER hand, then tap the letter. Right-hand letter? Left Shift!']],
    trainers: [
      ['Miner Rusty', 'red', ['pebblit'], 'ECHO! Echo! echo... Fight me!'],
      ['Lantern Lou', 'gray', ['duskit', 'lantling'], 'It is dark in here. Can you still find your keys?'],
      ['Gem Hunter Sasha', 'pink', ['pebblit', 'duskit'], 'Only Big Spells make the crystals sing.'],
      ['Explorer Kip', 'blue', ['pagewing', 'pebblit'], 'Shardback is sleeping just past me.']],
    bossLine: 'WHO TAPS MY CRYSTALS? SPEAK IN CAPITALS OR NOT AT ALL!',
    reward: 'The Seal of Capitals glows. You can make any word stand tall!' },
  { name: 'Clockwork Town', theme: 'town', level: 3, lv: 15, wild: ['gearbug', 'inkpot'], boss: 'titan', seal: 'Seal of Numbers',
    intro: [['Keeper Mira', 'Every clock in Clockwork Town has stopped. Vexnor swallowed all the numbers.'],
      ['Keeper Mira', 'Reach UP to the top row for numbers, then bring your fingers straight back home.']],
    trainers: [
      ['Clockmaker Ona', 'gray', ['gearbug'], 'Tick tock. How fast can you count?'],
      ['Postman Pim', 'blue', ['inkpot', 'gearbug'], 'House 42 or house 24? Get it right!'],
      ['Baker Mo', 'red', ['lantling', 'inkpot'], 'My oven needs exactly 350 sparks!'],
      ['Inventor Zuri', 'green', ['gearbug', 'duskit'], 'My machine runs on numbers. So do I.']],
    bossLine: 'ERROR. ERROR. TITAN COUNTS 1, 2, 3... AND YOU ARE DONE!',
    reward: 'The Seal of Numbers glows. Tick, tock! The town wakes up!' },
  { name: 'Storm Peaks', theme: 'peaks', level: 4, lv: 18, wild: ['sparkite', 'rimeshell'], boss: 'stormcrag', seal: 'Seal of Marks',
    intro: [['Keeper Mira', 'Up here, a spell without its marks blows away in the wind.'],
      ['Keeper Mira', 'Watch closely for . , ! ? and \' marks. Some of them need Shift.']],
    trainers: [
      ['Climber Tess', 'red', ['rimeshell', 'sparkite'], 'Wow! You made it this high?'],
      ['Monk Arlo', 'gray', ['hootlet', 'rimeshell'], 'Breathe. Then type. Then breathe.'],
      ['Sky Rider Nova', 'blue', ['sparkite', 'pagewing'], 'Catch me if you can!'],
      ['Old Hermit', 'green', ['rimeshell', 'pebblit'], 'I\'ve waited 100 years for a good duel.']],
    bossLine: 'SCREEEE! The sky is MINE! Can you keep up?!',
    reward: 'The Seal of Marks glows. All five seals are yours!' },
  { name: 'The Silent Tower', theme: 'tower', level: 5, lv: 21, wild: ['duskit', 'inkpot'], boss: 'vexnor', seal: 'Rune Master Crown',
    intro: [['Keeper Mira', 'The five seals have opened the Silent Tower. Vexnor waits at the very end.'],
      ['Keeper Mira', 'Up there you must spell whole sentences: capitals, numbers, and marks together. I know you can, {name}.']],
    trainers: [
      ['Shadow Scribe', 'gray', ['inkpot', 'duskit'], 'Nobody finishes a sentence in MY tower.'],
      ['Ink Knight', 'blue', ['gearbug', 'inkpot'], 'Turn back, little speller!'],
      ['The Last Guard', 'red', ['duskit', 'pebblit'], 'Get past me, if you can spell it.']],
    bossLine: 'So. The little speller. I have eaten ten thousand words. I will eat yours too!',
    reward: '' },
];

const STORY_INTRO = [
  ['', 'In the land of LUMORA, magic is written. A spell only works when it is spelled just right.'],
  ['', 'Then Vexnor the Hush Dragon stole the five Rune Seals and began gobbling up words. Signs went blank. Songs stopped.'],
  ['Keeper Mira', 'There you are! I am Mira, keeper of the Rune School. Last night your name appeared by itself in the Great Spellbook, {name}.'],
  ['Keeper Mira', 'That has not happened in a hundred years. It means you can win the words back.'],
  ['Keeper Mira', 'But no speller goes alone. One of these three dragon eggs is waiting for you.'],
];
const ENDING = [
  ['Vexnor', 'My words... I can\'t hold them any more...'],
  ['Keeper Mira', 'Look, {name}. He isn\'t roaring. He is crying.'],
  ['Vexnor', 'Nobody ever taught me to write. The others could. I was left out. So I took the words away.'],
  ['Keeper Mira', 'There is one spell left, {name}. It is not a fighting spell. No timer. Take your time.'],
];
