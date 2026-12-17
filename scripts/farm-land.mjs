export function makeLandscape(block, exportModel) {
  let seed = 8101;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const pick = colors => colors[Math.floor(random() * colors.length)];

  for (const id of ["bed", "closed", "iceBed", "rift"]) {
    const rift = id === "rift";
    const frozen = id === "iceBed";
    const closed = id === "closed";
    const wood = rift ? "322058" : frozen ? "91bece" : closed ? "869059" : "bc7c48";
    const brace = rift ? "a376e7" : frozen ? "c5e4e9" : closed ? "a5ad69" : "edbd78";
    const soil = rift ? "1f1439" : frozen ? "6d9fba" : closed ? "849e50" : "925c3a";
    const flecks = rift ? ["382051","543380","9160b6"] : frozen ? ["8bb8d3", "a3cddd", "d5ecea"] : closed
      ? ["99b15c", "90a753", "758942"] : ["7c4932", "a97045", "b87d4c"];
    block("678b44", 1, -5.4, 1, 68, .45, 51, "shadow");
    block(soil, 0, -2.35, 0, 60, 4.5, 43, "base");
    for (const side of [-1, 1]) {
      block(wood, 0, -2, side * 21.25, 64, 6, 2.5);
      block(wood, side * 30.75, -2, 0, 2.5, 6, 40);
      block(brace, 0, 1.15, side * 21.25, 63, .35, 2.6);
      block(brace, side * 30.75, 1.15, 0, 2.6, .35, 40);
      for (const x of [-28, -9, 12, 27]) {
        block(brace, x, -3.5, side * 22.55, 5 + random() * 4, .35, .12);
        block(frozen ? "effbff" : "8f644b", x+.4, -.3, side * 22.59, 1.1, .85, .2);
      }
      for (const x of [-30, 30]) {
        block(brace, x, -1.4, side * 20.4, 3.9, 8, 4);
        block(frozen ? "edfcff" : "b18650", x, -.7, side * 22.5, 1.1, 1.1, .22);
      }
    }
    for (const z of [-12.5, -.4, 11.6]) {
      block(flecks[0], 0, -.055, z, 52, .14, 1.9);
      block(flecks[1], -.8, -.02, z - 1.45, 52, .16, 1.3);
    }
    for (let i = 0; i < 44; i++) {
      const x = (random() - .5) * 54, z = (random() - .5) * 36;
      block(pick(flecks), x, .14, z, 1 + random() * 3.4, .24, 1 + random() * 2.5);
      if (closed && i % 3 === 0) {
        block("81934b", x, .9, z, 2.7, 1.8, 2.7);
        block("aec265", x + .5, 2.15, z, 1.1, 1.9, 1.2);
      }
    }
    if (rift) {
      for (let j=0;j<6;j++) {
        for (let k=0;k<13;k++) {
          const angle = j*Math.PI/3 + k*.107;
          const r = 4+k*1.9;
          const x = Math.cos(angle)*r, z = Math.sin(angle)*r*.68;
          block(k < 4 ? "ffc477" : k < 8 ? "df61b7" : "7845bf",x,.47,z,2.25,.31,2.25,"veins");
        }
      }
    }
    if (frozen) {
      for (const [x,z,h] of [[-21,-13,5],[23,-16,7],[-22,14,3],[23,15,4],[10,9,2.5],[-14,1,2.5]]) {
        block("add5dd", x, .29, z, 10, .45, 7, "ice");
        block("81cadf", x, h*.35, z, 2.7, h*.7, 2.2, "ice");
        block("c7fffa", x-.2, h*.79, z, 1.5, h*.24, 1.4, "ice");
        block("f0ffff", x-.2, h*.98, z, .8, h*.14, .8, "ice");
        block("9ff0fb", x+2, h*.29, z+1.3, 1.3, h*.58, 1.3, "ice");
      }
    }
    exportModel(id);
  }

  block("98bf5c", 0, -.5, 0, 80, 1, 136, "base");
  for (let i = 0; i < 54; i++) {
    const x = (random() - .5) * 72, z = (random() - .5) * 124;
    block(pick(["9dc65e","a6c968","91b855","a0c262"]), x, .02, z, 1.6+random()*6, .04, 1+random()*5);
  }
  for (let i = 0; i < 19; i++) {
    const x = (i%2 ? -1 : 1) * (24 + random()*14), z = (random() - .5) * 122;
    block("6b9d4d", x, .6, z, 1, 1.2, 1.5);
    block("80ab51", x+.8, 1.2, z-.8, .65, 2.4, 1);
    if (i % 4 === 0) {
      block(pick(["fff6c7", "f4d2a3", "f2a68d"]), x+.8, 2.75, z-.8, 2.2, 1.1, 1.9);
    } else if (i % 5 === 0) block("c4b894", x-1.8, .7, z+1.7, 3.6, 1.4, 3);
  }
  exportModel("grass");

  // The hills slope down to the grass line. A shallow depth keeps their silhouettes visible.
  for (let i = 0; i < 68; i++) {
    const x = -167.5 + i*5;
    const ridge = 7 + 3.4 * Math.sin(i*.27) + 2.1*Math.cos(i*.15);
    block("a0cad3", x, -6+ridge*.5, -42, 5, 12+ridge, 14, "hills");
    const rise = 5+4*Math.cos(i*.36)+Math.sin(i*.12)*2;
    block("7dadb0", x, -5+rise*.5, -31, 5, 10+rise, 8, "hills");
  }
  for (const [x,y,z] of [[-112,17,-44],[-44,13,-38],[112,16,-40]]) {
    block("dbf2ef", x, y, z, 27, 1.8, 3.5, "clouds");
    block("edf9f2", x-3, y+1.5, z-.3, 17, 1.8, 3.2, "clouds");
    block("f5fcf1", x-7, y+2.8, z-.3, 8, 1.2, 3.2, "clouds");
  }
  block("88ad5a", 0, -.6, -14, 340, 1.2, 35, "ground");
  for (const x of [-148,-132,-105,-79,-55,-25,21,47,66,100,125,146]) {
    const z = -6-random()*9;
    block("598453", x, 1, z, 20, 2.4, 8, "hedge");
    block("709956", x+2, 2.5, z-.3, 12.5, 2.8, 8, "hedge");
    block("8ab362", x+1, 4, z-.8, 7, 1.6, 5, "hedge");
    for (let j = 0; j < 4; j++) block("dad291", x + (random()-.5)*17, 2.1+random()*1.2, z+4, 1, .8, 1, "hedge");
  }

  block("9e704e", 0, 1, -18, 31, 2.4, 16, "cottage");
  block("eed2a2", 0, 6.1, -18, 28, 10, 14, "cottage");
  block("b98462", 0, 8.9, -10.9, 28, 1.1, .3, "cottage");
  block("ad7044", 0, 3.5, -10.75, 4.8, 7, .65, "cottage");
  block("e9b96a", 1.3, 2.8, -10.26, .75, .75, .3, "cottage");
  for (const x of [-9, 9]) {
    block("bb885a", x, 5.5, -10.66, 6.4, 5, .65, "cottage");
    block("76aaa9", x, 5.65, -10.29, 4.4, 3.3, .2, "cottage");
    block("fbe5b3", x, 5.65, -10.11, .6, 3.5, .2, "cottage");
    block("fbe5b3", x, 5.65, -10.09, 4.5, .5, .2, "cottage");
  }
  block("a37d74", 9, 14, -22, 3.6, 10, 3, "cottage");
  block("92645a", 9, 19, -22, 4.6, 1, 3.8, "cottage");
  for (let row = 0; row < 5; row++) {
    const z = 8.7-row*1.65;
    block("bd674d", 0, 11+row*1.13, -18, 32, 1.2, z*2+.1, "cottage");
    for (const side of [-1,1]) {
      for (let i = 0; i < 8; i++) {
        const x = -14 + i*4 + (row%2 ? .3 : -.25);
        const color = pick(["ac543f", "c36d53", "dd8260", "cb7755"]);
        block(color, x, 11.63+row*1.13, -18+side*z, 3.87, .5, 2.16, "cottage");
      }
    }
  }

  for (const y of [2.8, 6]) block("c39660", 0, y, -.8, 340, 1.5, 1.9, "fence");
  for (let x = -168; x <= 168; x += 12) {
    block("b38353", x, 4.1, .45, 2.5, 8.2, 2.4, "fence");
    block("f0c884", x, 8.4, .45, 2.8, .65, 2.7, "fence");
    block("aa7650", x, 7.1, 1.69, .6, .55, .12, "fence");
  }
  for (const x of [-55,55]) {
    block("6f6650", x, 6.7, 1.8, 1.5, 13.4, 1.6, "lamps");
    block("537068", x, 12, 2.4, 4, 5.8, 3.9, "lamps");
    block("f7d98f", x, 12.25, 2.6, 3, 3.9, 3.8, "lamps");
    block("fff0b8", x, 12.25, 4.56, .75, 3, .14, "lamps");
    block("567365", x, 14.6, 2.4, 5, 1, 4.7, "lamps");
  }
  for (const x of [-150, 151]) {
    block("a1724a", x, 7.8, 3, 4.6, 15.6, 5.4, "trees");
    block("b08153", x-2.2, 4, 5.7, 1.4, 8, .9, "trees");
    for (const [dx,y,z,r] of [[0,13,4,14],[-6,16,2,13],[8,18,2,13],[0,23,1,14],[3,16,9,14],[-7,22,4,10]]) {
      block("4d844e", x+dx, y, z, r, 6, r*.75, "trees");
      block("70a852", x+dx-1, y+3.6, z-.8, r*.74, 2, r*.6, "trees");
      block("93bc5e", x+dx-1, y+4.95, z-1.2, r*.5, 1, r*.44, "trees");
      if (r > 10) {
        block("d9694c", x+dx+1, y+.8, z+r*.375+.1, 1.9, 1.8, 1.65, "trees");
        block("ffd38a", x+dx+.55, y+1.2, z+r*.375+1, .5, .5, .25, "trees");
      }
    }
  }
  exportModel("vista");
}
