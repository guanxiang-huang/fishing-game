// Copperfin Reach — the reach's inhabitants and tackle shelf.
// Every species is invented for this game. `zone` is where it cruises
// (0 = just under the surface, 1 = mid-water, 2 = the deep bed),
// `hours` lists the phases of the day it feeds in, and `weather`
// names the sky it prefers ('any' when it does not care).

export const PHASES = [
  { id: 'dawn', label: 'Dawn', sky: ['#2e4a6b', '#e8906f', '#f7c873'], sun: 0.12 },
  { id: 'morning', label: 'Morning', sky: ['#7db8d9', '#bfe3ee', '#fdf3d8'], sun: 0.38 },
  { id: 'noon', label: 'Noon', sky: ['#5fa8cf', '#a8d8ea', '#fff7dd'], sun: 0.55 },
  { id: 'dusk', label: 'Dusk', sky: ['#3b3a6b', '#c65d7b', '#f2a65a'], sun: 0.86 },
  { id: 'night', label: 'Night', sky: ['#0b1026', '#1d2a4a', '#33506e'], sun: 1.15 },
];

export const WEATHERS = [
  { id: 'clear', label: 'Clear', icon: 'sun' },
  { id: 'breeze', label: 'Breeze', icon: 'wind' },
  { id: 'rain', label: 'Rain', icon: 'rain' },
  { id: 'mist', label: 'Mist', icon: 'mist' },
];

// rarity: 0 common … 4 legendary. weight in kg [min, max], value in
// copper coins per kg. body/belly/fin are the paint for the canvas fish.
export const SPECIES = [
  { id: 'minnow', name: 'Pewter Minnow', rarity: 0, zone: 0, hours: ['dawn', 'morning', 'noon'], weather: 'any', kg: [0.05, 0.3], coins: 14, fight: 0.25, body: '#9fb4bd', belly: '#e8f0f2', fin: '#6e8894', note: 'Travels in silver ribbons.' },
  { id: 'perch', name: 'Bramble Perch', rarity: 0, zone: 1, hours: ['morning', 'noon', 'dusk'], weather: 'any', kg: [0.3, 1.4], coins: 22, fight: 0.45, body: '#7a9a4e', belly: '#e9e4b8', fin: '#c96f3b', note: 'Striped like dock shadows.' },
  { id: 'dace', name: 'Copper Dace', rarity: 0, zone: 0, hours: ['dawn', 'dusk'], weather: 'breeze', kg: [0.2, 0.9], coins: 26, fight: 0.4, body: '#c97e4a', belly: '#f6ddba', fin: '#8a4f2a', note: 'The reach is named for it.' },
  { id: 'bream', name: 'Slate Bream', rarity: 1, zone: 2, hours: ['noon', 'dusk', 'night'], weather: 'any', kg: [0.8, 3.2], coins: 30, fight: 0.55, body: '#5d6e7e', belly: '#c3ced6', fin: '#3d4a57', note: 'Slow, broad, unbothered.' },
  { id: 'trout', name: 'Ember Trout', rarity: 1, zone: 1, hours: ['dawn', 'morning'], weather: 'rain', kg: [0.5, 2.4], coins: 44, fight: 0.75, body: '#b85c48', belly: '#f3d9b0', fin: '#7c3524', note: 'Spots like cooling coals.' },
  { id: 'pike', name: 'Reed Pike', rarity: 1, zone: 1, hours: ['morning', 'dusk'], weather: 'mist', kg: [1.2, 4.5], coins: 40, fight: 0.85, body: '#4e7a5a', belly: '#dfe6c8', fin: '#2f5240', note: 'Ambushes from the reed beds.' },
  { id: 'catfish', name: 'Mudwhisker', rarity: 2, zone: 2, hours: ['dusk', 'night'], weather: 'rain', kg: [2, 8], coins: 38, fight: 0.9, body: '#5a5148', belly: '#b8ab98', fin: '#38312a', note: 'Whiskers taste the whole river.' },
  { id: 'eel', name: 'Glass Eel', rarity: 2, zone: 2, hours: ['night'], weather: 'mist', kg: [0.4, 1.8], coins: 72, fight: 0.7, body: '#a8c8c0', belly: '#eef7f2', fin: '#6e9a90', note: 'Half river, half moonlight.' },
  { id: 'koi', name: 'Lantern Koi', rarity: 2, zone: 0, hours: ['dawn', 'dusk'], weather: 'clear', kg: [1, 3.6], coins: 85, fight: 0.65, body: '#e8e2d4', belly: '#ffffff', fin: '#d94f30', note: 'Carries its own small sunrise.' },
  { id: 'sturgeon', name: 'Old Cartographer', rarity: 3, zone: 2, hours: ['night', 'dawn'], weather: 'any', kg: [6, 18], coins: 65, fight: 1.25, body: '#6b7a6e', belly: '#d8dcc8', fin: '#46544a', note: 'Its back is a map of old channels.' },
  { id: 'salmon', name: 'Kingsreturn Salmon', rarity: 3, zone: 1, hours: ['dawn', 'morning'], weather: 'rain', kg: [2.5, 7], coins: 95, fight: 1.15, body: '#c46a7a', belly: '#f2dcd2', fin: '#7e3d4c', note: 'Swims home against every current.' },
  { id: 'moonfish', name: 'Moonmoth Fish', rarity: 3, zone: 0, hours: ['night'], weather: 'clear', kg: [0.6, 2.2], coins: 130, fight: 0.8, body: '#b9c4e8', belly: '#f4f6ff', fin: '#7d8cc9', note: 'Only rises when the moon is up.' },
  { id: 'goldfin', name: 'Gilded Copperfin', rarity: 4, zone: 1, hours: ['dusk'], weather: 'clear', kg: [1.5, 4], coins: 240, fight: 1.35, body: '#e0a83c', belly: '#fbeec2', fin: '#b06f1e', note: 'One glint at last light, if you are lucky.' },
  { id: 'leviathan', name: 'The Undertow', rarity: 4, zone: 2, hours: ['night'], weather: 'rain', kg: [12, 30], coins: 260, fight: 1.6, body: '#2e4a5e', belly: '#7d9aa8', fin: '#16262f', note: 'The reach itself, briefly hooked.' },
];

export const RARITY_NAMES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
export const RARITY_COLORS = ['#b8c4c9', '#7fc97f', '#5aa9e6', '#b07fe8', '#f2b33d'];

// The dockside shelf. Each line can be bought up to level 3; prices
// are per next level. Effects are applied in main.js.
export const SHELF = [
  { id: 'rod', name: 'Ashwood Rod', blurb: 'Reels faster, casts farther', prices: [60, 140, 300] },
  { id: 'line', name: 'Braided Line', blurb: 'Forgives a hotter tension bar', prices: [50, 120, 260] },
  { id: 'bait', name: 'Honeyed Bait', blurb: 'Bites come sooner, rarer fish sniff', prices: [45, 110, 240] },
  { id: 'lantern', name: 'Dock Lantern', blurb: 'Night fish gather to the light', prices: [70, 160, 340] },
];

// Flavor lines the heron "says" — shown as small captions on the dock.
export const HERON_LINES = [
  'The heron pretends not to watch.',
  'A ripple. The heron approves.',
  'The heron has seen bigger. Probably.',
  'Somewhere, a fish reconsiders.',
  'The tide keeps its own ledger.',
];
