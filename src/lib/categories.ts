import type { Category, Char, CustomDeck, CustomDeckInput } from "../types";

// Re-export the domain types so consumers can import them from the module.
export type { Category, Char, CustomDeck, CustomDeckInput } from "../types";

// A reliable avatar so every card shows something clean. The styled-initials
// fallback still kicks in for custom decks whose image URLs are missing/broken.
function avatar(name: string): string {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(
    name
  )}&background=4f46e5&color=fff&size=256&bold=true&length=2`;
}

function c(name: string, tags: string[], image?: string): Char {
  return { name, tags, image: image ?? avatar(name) };
}

// De-duplicate by name so a grid can never contain two identical cards.
function uniq(chars: Char[]): Char[] {
  const seen = new Set<string>();
  return chars.filter((x) => {
    const k = x.name.trim().toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// Each category has exactly 24 unique characters = one full 6x4 board.
const RAW: Category[] = [
  {
    id: "anime",
    label: "Anime All-Stars",
    emoji: "🌸",
    chars: [
      c("Sailor Moon", ["magic girl", "90s", "japanese"]),
      c("Monkey D. Luffy", ["pirate", "rubber", "shonen"]),
      c("Goku", ["fighter", "dragon ball", "kamehameha"]),
      c("Vegeta", ["saiyan", "prince", "pride"]),
      c("Naruto Uzumaki", ["ninja", "leaf village", "orange"]),
      c("Sasuke Uchiha", ["ninja", "vengeance", "copy cat"]),
      c("Gojo Satoru", ["jujutsu", "sorcerer", "blindfold"]),
      c("Yoruichi Shihoin", ["shinigami", "lightning", "cat"]),
      c("Killua Zoldyck", ["ninja", "electric", "white hair"]),
      c("Tanjiro Kamado", ["demon", "smell", "kind"]),
      c("Zenitsu Agatsuma", ["thunder", "scaredy cat", "yellow"]),
      c("Inosuke Hashibira", ["boar", "mask", "blunt"]),
      c("Roronoa Zoro", ["sword", "pirate", "three blades"]),
      c("Mitsuki", ["snake", "gentle", "ninja"]),
      c("Rei Ayanami", ["eva", "pilot", "quiet"]),
      c("Amuro Ray", ["gundam", "pilot", "cool"]),
      c("Kallen Kozuki", ["gundam", "pilot", "noble"]),
      c("Spike Spiegel", ["space", "gun", "edgy"]),
      c("Faye Valentine", ["space", "singer", "pilot"]),
      c("Ed Eureka", ["space", "robot", "inventor"]),
      c("Ranma Saotome", ["martial", "water", "swap"]),
      c("Akira Fudo", ["magic", "devil", "hero"]),
      c("Kenshin Himura", ["samurai", "reverse blade", "red scarf"]),
      c("Edward Elric", ["alchemist", "metal arm", "short"]),
    ],
  },
  {
    id: "naruto",
    label: "Naruto",
    emoji: "🍥",
    chars: [
      c("Naruto Uzumaki", ["ninja", "leaf", "orange", "hokage"]),
      c("Sasuke Uchiha", ["ninja", "vengeance", "sharingan"]),
      c("Kakashi Hatake", ["ninja", "mask", "copy ninja"]),
      c("Hinata Hyuga", ["ninja", "gentle", "byakugan"]),
      c("Sakura Haruno", ["ninja", "medic", "pink hair"]),
      c("Itachi Uchiha", ["ninja", "brother", "sharingan"]),
      c("Madara Uchiha", ["legend", "sharingan", "ancient"]),
      c("Orochimaru", ["ninja", "snake", "villain"]),
      c("Jiraiya", ["ninja", "toad", "master"]),
      c("Shisui Uchiha", ["ninja", "loyal", "sharingan"]),
      c("Minato Namikaze", ["hokage", "fourth", "yellow flash"]),
      c("Kurama", ["fox", "demon", "tail"]),
      c("Killer Bee", ["rapper", "jinchuriki", "eight tails"]),
      c("Gaara", ["sand", "ninja", "kazekage"]),
      c("Temari", ["wind", "ninja", "fan"]),
      c("Kurotsuchi", ["ninja", "stone", "together"]),
      c("Nagato", ["mechanical", "pain", "grey"]),
      c("Konan", ["paper", "ninja", "angel"]),
      c("Obito Uchiha", ["mask", "villain", "red eyes"]),
      c("Neji Hyuga", ["ninja", "byakugan", "hyuga"]),
      c("Rock Lee", ["ninja", "acrobatic", "no jutsu"]),
      c("Might Guy", ["ninja", "martial", "youth"]),
      c("Iruka Umino", ["teacher", "ninja", "leaf"]),
      c("Tsunade", ["hokage", "medic", "slug"]),
    ],
  },
  {
    id: "onepiece",
    label: "One Piece",
    emoji: "🏴‍☠️",
    chars: [
      c("Monkey D. Luffy", ["straw hat", "captain", "rubber"]),
      c("Roronoa Zoro", ["swordsman", "three", "green"]),
      c("Nami", ["navigator", "weather", "orange"]),
      c("Usopp", ["sniper", "slingshot", "lies"]),
      c("Sanji", ["cook", "legs", "smoker"]),
      c("Tony Tony Chopper", ["reindeer", "doctor", "cute"]),
      c("Nico Robin", ["archaeologist", "hands", "dark"]),
      c("Franky", ["shipwright", "cyborg", "glass"]),
      c("Brook", ["musician", "skeleton", "pirate"]),
      c("Shanks", ["red hair", "emperor", "legend"]),
      c("Blackbeard", ["pirate", "captain", "fear"]),
      c("Portgas D. Ace", ["fire", "commander", "brother"]),
      c("Sabo", ["blue", "commander", "brother"]),
      c("Doflamingo", ["spider", "warlord", "smile"]),
      c("Charlotte Katakuri", ["sweet", "mochi", "commander"]),
      c("Big Mom", ["emperor", "cake", "soul"]),
      c("Whitebeard", ["emperor", "beard", "quake"]),
      c("Garp", ["admiral", "navy", "punch"]),
      c("Trafalgar Law", ["surgery", "captain", "red"]),
      c("Yamato", ["shogun", "pirate", "ogre"]),
      c("Koby", ["navy", "hero", "determined"]),
      c("Uta", ["singer", "pirate", "daughter"]),
      c("Buggy", ["clown", "emperor", "nose"]),
      c("Jinbe", ["fishman", "helmsman", "honor"]),
    ],
  },
  {
    id: "bleach",
    label: "Bleach",
    emoji: "⚔️",
    chars: [
      c("Ichigo Kurosaki", ["shinigami", "orange", "protagonist"]),
      c("Rukia Kuchiki", ["shinigami", "kuchiki", "ice"]),
      c("Byakuya Kuchiki", ["shinigami", "kuchiki", "lord"]),
      c("Kenpachi Zaraki", ["shinigami", "captain", "battle"]),
      c("Sosuke Aizen", ["shinigami", "villain", "ambitious"]),
      c("Yachiru Kusajishi", ["shinigami", "lieutenant", "child"]),
      c("Renji Abarai", ["shinigami", "fire", "hot tempered"]),
      c("Toshiro Hitsugaya", ["shinigami", "ice", "young"]),
      c("Shunsui Kyoraku", ["shinigami", "captain", "relaxed"]),
      c("Jushiro Ukitake", ["shinigami", "captain", "illness"]),
      c("Mayuri Kurotsuchi", ["shinigami", "captain", "crazy"]),
      c("Rangiku Matsumoto", ["shinigami", "lieutenant", "sweet"]),
      c("Uryu Ishida", ["quincy", "black", "relaxed"]),
      c("Orihime Inoue", ["human", "healer", "shield"]),
      c("Yasutora Sado", ["human", "strong", "gentle"]),
      c("Kisuke Urahara", ["shinigami", "shopkeeper", "smart"]),
      c("Yoruichi Shihoin", ["shinigami", "assassin", "cat"]),
      c("Gin Ichimaru", ["shinigami", "villain", "fox"]),
      c("Kaname Tosen", ["shinigami", "blind", "justice"]),
      c("Soifon", ["shinigami", "captain", "speed"]),
      c("Sajin Komamura", ["shinigami", "captain", "wolf"]),
      c("Retsu Unohana", ["shinigami", "captain", "healer"]),
      c("Shigekuni Yamamoto", ["shinigami", "captain", "fire"]),
      c("Coyote Starrk", ["espada", "lazy", "wolves"]),
    ],
  },
  {
    id: "marvel",
    label: "Marvel Movies",
    emoji: "🕷️",
    chars: [
      c("Iron Man", ["tech", "avenger", "tony stark"]),
      c("Captain America", ["shield", "avenger", "super soldier"]),
      c("Thor", ["asgard", "lightning", "hammer"]),
      c("Hulk", ["green", "angry", "gamma"]),
      c("Black Widow", ["assassin", "avenger", "red hair"]),
      c("Hawkeye", ["archer", "avenger", "purple"]),
      c("Vision", ["synthezoid", "avenger", "red"]),
      c("Doctor Strange", ["magic", "scarlet", "sorcerer"]),
      c("Spider-Man", ["web", "hero", "teen"]),
      c("Wolverine", ["claws", "mutant", "x-men"]),
      c("Storm", ["weather", "mutant", "x-men"]),
      c("Magneto", ["magnetism", "mutant", "villain"]),
      c("Professor X", ["telepath", "mutant", "school"]),
      c("Cyclops", ["blaster", "mutant", "x-men"]),
      c("Jean Grey", ["telepath", "mutant", "x-men"]),
      c("Ant-Man", ["shrink", "avenger", "tech"]),
      c("Gamora", ["guardian", "green", "avenger"]),
      c("Nebula", ["guardian", "blue", "alien"]),
      c("Star-Lord", ["guardian", "rock", "alien"]),
      c("Drax", ["guardian", "alien", "muscle"]),
      c("Groot", ["guardian", "tree", "i am"]),
      c("Rocket", ["guardian", "rodent", "tech"]),
      c("Mantis", ["guardian", "telepath", "calm"]),
      c("Black Panther", ["king", "vibranium", "avenger"]),
    ],
  },
  {
    id: "spiderman",
    label: "Spider-Man Movies",
    emoji: "🕸️",
    chars: [
      c("Peter Parker", ["web", "teen", "avenger"]),
      c("Miles Morales", ["web", "teen", "brooklyn"]),
      c("Doctor Octopus", ["villain", "metal", "claws"]),
      c("Green Goblin", ["villain", "glider", "pumpkin"]),
      c("Venom", ["symbiote", "black", "villain"]),
      c("Sandman", ["villain", "sand", "martial"]),
      c("Lizard", ["villain", "reptile", "green"]),
      c("Electro", ["villain", "electric", "blue"]),
      c("Rhino", ["villain", "armor", "horn"]),
      c("Vulture", ["villain", "wings", "tech"]),
      c("Chameleon", ["villain", "disguise", "black"]),
      c("Mysterio", ["villain", "hologram", "magic"]),
      c("Spider-Man (MCU)", ["web", "hero", "teen"]),
      c("Gwen Stacy", ["web", "heroine", "blonde"]),
      c("Mary Jane Watson", ["love", "redhead", "spidey"]),
      c("May Parker", ["aunt", "kind", "home"]),
      c("Harry Osborn", ["best friend", "green", "legacy"]),
      c("J. Jonah Jameson", ["boss", "daily bugle", "new york"]),
      c("Otto Octavius", ["sci", "metal", "claws"]),
      c("Norman Osborn", ["ceo", "green", "goblin"]),
      c("Aunt May", ["kind", "home", "aunt"]),
      c("Flash Thompson", ["bully", "soldier", "agent"]),
      c("Scorpion", ["villain", "tail", "vintage"]),
      c("Prowler", ["villain", "sneaker", "vintage"]),
    ],
  },
  {
    id: "dc",
    label: "DC Universe",
    emoji: "🦇",
    chars: [
      c("Batman", ["detective", "gotham", "no power"]),
      c("Superman", ["krypton", "flight", "hero"]),
      c("Wonder Woman", ["amazon", "lasso", "shield"]),
      c("Flash", ["speed", "red", "central city"]),
      c("Aquaman", ["ocean", "trident", "king"]),
      c("Green Lantern", ["ring", "will", "hal"]),
      c("Cyborg", ["tech", "half", "justice"]),
      c("Shazam", ["power", "kid", "magic"]),
      c("Supergirl", ["krypton", "flight", "hero"]),
      c("Two-Face", ["dual", "face", "gotham"]),
      c("Joker", ["villain", "clown", "chaos"]),
      c("Harley Quinn", ["villain", "clown", "joker"]),
      c("Catwoman", ["thief", "gotham", "black"]),
      c("Ra's al Ghul", ["villain", "shadow", "scimitar"]),
      c("Lex Luthor", ["villain", "sci", "bald"]),
      c("Doomsday", ["villain", "monstrous", "punch"]),
      c("General Zod", ["villain", "krypton", "red"]),
      c("Darkseid", ["villain", "apokolips", "omega"]),
      c("Deathstroke", ["villain", "masked", "blond"]),
      c("Robin", ["sidekick", "gotham", "boy"]),
      c("Nightwing", ["sidekick", "gotham", "black"]),
      c("Alfred Pennyworth", ["butler", "gotham", "kind"]),
      c("Black Adam", ["power", "egypt", "villain"]),
      c("Green Arrow", ["bow", "green", "hero"]),
    ],
  },
  {
    id: "youtubers",
    label: "Famous YouTubers",
    emoji: "📹",
    chars: [
      c("MrBeast", ["prank", "money", "philip"]),
      c("MKBHD", ["tech", "reviews", "marques"]),
      c("Linus Tech Tips", ["tech", "linus", "pc"]),
      c("PewDiePie", ["gaming", "sweden", "felix"]),
      c("Mrwhosetheboss", ["tech", "reviews", "uk"]),
      c("Markiplier", ["gaming", "horror", "canada"]),
      c("DanTDM", ["gaming", "minecraft", "dan"]),
      c("Dude Perfect", ["sports", "viral", "team"]),
      c("Zach King", ["magic", "editing", "viral"]),
      c("Smosh", ["comedy", "skits", "team"]),
      c("Casey Neistat", ["vlog", "philosophy", "philip"]),
      c("Ibai Llanos", ["gaming", "spanish", "esports"]),
      c("Jacksepticeye", ["gaming", "ireland", "energy"]),
      c("Dream", ["gaming", "minecraft", "mask"]),
      c("Technoblade", ["gaming", "minecraft", "pig"]),
      c("Valkyrae", ["gaming", "streamer", "100t"]),
      c("Pokimane", ["gaming", "streamer", "offlinetv"]),
      c("Disguised Toast", ["gaming", "streamer", "toast"]),
      c("Sykkuno", ["gaming", "streamer", "wholesome"]),
      c("Ludwig", ["streamer", "events", "mogul"]),
      c("HasanAbi", ["politics", "streamer", "debate"]),
      c("xQc", ["gaming", "streamer", "juicer"]),
      c("MoistCr1TiKaL", ["commentary", "gaming", "white shirt"]),
      c("Kurzgesagt", ["science", "animation", "birds"]),
    ],
  },
];

export const CATEGORIES: Category[] = RAW.map((cat) => ({
  ...cat,
  chars: uniq(cat.chars),
}));

export function getCategory(id: string): Category | undefined {
  return CATEGORIES.find((x) => x.id === id);
}

// A custom deck is treated as a transient "category".
export function customCategory(deck: CustomDeck): Category {
  return {
    id: "custom",
    label: deck.label || "Custom Deck",
    emoji: "🎯",
    chars: uniq(deck.chars.map((x) => c(x.name, x.tags ?? [], x.image))),
  };
}