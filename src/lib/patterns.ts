import type { PlantKind, PlantStage } from "@/types";

/** Цвета мулине. Символ схемы → цвет нити. */
export const FLOSS: Record<string, string> = {
  G: "#2F6B34", // тёмный лист
  g: "#6FA84E", // светлый лист
  L: "#4C8B3E", // крона
  W: "#FFFFFF", // лепесток ромашки
  Y: "#E9B23A", // серединка
  R: "#C8384F", // тюльпан
  r: "#E8768A",
  B: "#3667B8", // василёк
  b: "#7FA6E3",
  P: "#4B3A8C",
  S: "#F0B429", // подсолнух
  N: "#5A3A22", // серединка подсолнуха
  n: "#C99A5B", // семечко
  D: "#6B4A35", // земля
  d: "#8E6A4E",
  T: "#6E4A2F", // ствол
  t: "#94683F",
  A: "#C7313F", // яблоко
  a: "#EE7480",
  w: "#3D7FC4", // вода
  v: "#A9CDF0",
  K: "#3B4552", // ремень
  s: "#C9D2DA", // металл пряжки
};

const SOIL = ["..DdDDDdD..", ".DDDdDDDdD."];
const SOIL_STEM = ["..DdDGDdD..", ".DDDdDDDdD."];
const blank = (n: number) => Array(n).fill("...........");

const SEED = [...blank(12), ".....n.....", "....nnn....", ...SOIL];

const SPROUT = [
  ...blank(6),
  ".gg.....gg.",
  "gGGg...gGGg",
  ".gGGg.gGGg.",
  "..gGGgGGg..",
  "....gGg....",
  ".....G.....",
  ".....G.....",
  ".....G.....",
  ...SOIL_STEM,
];

const BLOOM: Record<PlantKind, string[]> = {
  chamomile: [
    "....WWW....",
    "..W.WWW.W..",
    ".WWWYYYWWW.",
    ".WWYYYYYWW.",
    ".WWWYYYWWW.",
    "..W.WWW.W..",
    "....WWW....",
    ".....G.....",
    ".gg..G.....",
    "gGGg.G.gg..",
    ".gGGgGgGGg.",
    "...gGGGg...",
    ".....G.....",
    ".....G.....",
    ...SOIL_STEM,
  ],
  tulip: [
    "...........",
    "...R.R.R...",
    "...RrRrR...",
    "...RRrRR...",
    "...RRRRR...",
    "....RRR....",
    ".....G.....",
    ".....G.....",
    ".g...G...g.",
    ".gG..G..Gg.",
    ".gGG.G.GGg.",
    "..gGGGGGg..",
    "...gGGGg...",
    ".....G.....",
    ...SOIL_STEM,
  ],
  cornflower: [
    "..B..B..B..",
    "...BbBbB...",
    ".BbBPPPBbB.",
    "..BBPPPBB..",
    ".BbBPPPBbB.",
    "...BbBbB...",
    "..B..G..B..",
    ".....G.....",
    "...g.G.....",
    "..gG.G.g...",
    "...gGG.Gg..",
    ".....GGg...",
    ".....G.....",
    ".....G.....",
    ...SOIL_STEM,
  ],
  sunflower: [
    "...S.S.S...",
    "..SSSSSSS..",
    ".SSNNNNNSS.",
    "SSNNnNnNNSS",
    ".SNNNnNNNS.",
    "SSNNnNnNNSS",
    ".SSNNNNNSS.",
    "..SSSGSSS..",
    "...S.G.S...",
    ".gg..G..gg.",
    "gGGg.G.gGGg",
    ".gGGgGgGGg.",
    "...gGGGg...",
    ".....G.....",
    ...SOIL_STEM,
  ],
};

export const PLOT_W = 11;
export const PLOT_H = 16;
export const EMPTY_PLOT = [...blank(14), ...SOIL];

export function plantPattern(kind: PlantKind, stage: PlantStage): string[] {
  return stage === 0 ? SEED : stage === 1 ? SPROUT : BLOOM[kind];
}

/** Яблоня процедурно: крона из четырёх кругов, ствол, яблоки 2×2. */
export const TREE_W = 29;
export const TREE_H = 36;
export const APPLES: [number, number][] = [
  [7, 10],
  [17, 5],
  [20, 13],
];

export function treePattern(apples: number = APPLES.length): string[] {
  const rows: string[][] = Array.from({ length: TREE_H }, () => Array(TREE_W).fill("."));
  const lobes = [
    [8, 12, 7.2],
    [14.5, 8, 8.2],
    [21, 12, 7.2],
    [14.5, 15, 7],
  ];
  for (let y = 0; y < 23; y++)
    for (let x = 0; x < TREE_W; x++) {
      const lobe = lobes.find(([cx, cy, r]) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r);
      if (!lobe) continue;
      const shade = y > lobe[1] + lobe[2] * 0.35 || (x * 7 + y * 13) % 11 === 0;
      rows[y][x] = shade ? "G" : (x * 3 + y * 5) % 9 === 0 ? "g" : "L";
    }
  for (let y = 18; y < TREE_H; y++) {
    const spread = y >= TREE_H - 3 ? TREE_H - y === 1 ? 4 : 3 : 1;
    for (let x = 14 - spread; x <= 14 + spread; x++) rows[y][x] = (x + y) % 4 === 0 ? "t" : "T";
  }
  [[11, 19], [12, 20], [17, 19], [16, 20]].forEach(([x, y]) => (rows[y][x] = "T"));
  APPLES.slice(0, apples).forEach(([x, y]) => {
    rows[y][x] = "a";
    rows[y][x + 1] = "A";
    rows[y + 1][x] = "A";
    rows[y + 1][x + 1] = "A";
  });
  return rows.map((r) => r.join(""));
}

export const DROP = ["..w..", ".www.", "wwvww", "wwwww", ".www."];
export const APPLE = [".G.", "aAA", "AAA"];

export const SUN = [
  "....S....",
  ".S.....S.",
  "...SSS...",
  "..SSYSS..",
  "S.SYYYS.S",
  "..SSYSS..",
  "...SSS...",
  ".S.....S.",
  "....S....",
];
export const CLOUD = ["...WWW......", ".WWWWWWWW...", "WWWWWWWWWWW.", ".vvvvvvvvv.."];
export const CAN = [
  "..BBB.....",
  ".B...B...b",
  "BBBBBBB.bb",
  "BbBBBBBBb.",
  "BbBBBBBB..",
  "BBBBBBB...",
  ".BBBBB....",
];
export const GRASS = ["g.G.g", ".gGg."];
export const LEAF = ["...SSS", "..SSNS", ".SSNSS", "SSNSS.", "SNSS..", "N....."];
export const BELT = ["KK.......", "KKK......", ".KKK.....", "..KKK.ss.", "...KKsAs.", "....Kss.."];

/** Стакан; left — сколько из четырёх рядов ещё с водой; wall — нить стенок (белая видна на видео, на светлом фоне — голубая). */
export function cupPattern(left: number, wall = "W") {
  const rows = ["W.....W"];
  for (let i = 0; i < 4; i++) rows.push(i >= 4 - left ? (i === 4 - left ? "WvvvvvW" : "WwwwwwW") : "W.....W");
  rows.push(left > 0 ? ".WwwwW." : ".W...W.", ".WWWWW.");
  return rows.map((r) => r.replaceAll("W", wall));
}
export const BUTTERFLY = ["r.G.r", "rrGrr", ".rGr."];
