/**
 * Original SVG art for house & yard decor (shop previews + hub sprites). Pure strings, no Phaser.
 * Flat shapes + one highlight + one shadow (docs/STYLE.md §3). No text, filters, masks or gradients.
 */

export const svgUrl = (svg: string): string => 'data:image/svg+xml;base64,' + btoa(svg);

const doc = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

const SNOW = '#f4f7fb';
const SNOW_SH = '#c9d6e8';
const INK = '#1d2333';
const RED = '#d8434e';
const RED_D = '#b8323e';
const GOLD = '#f2c14e';
const GOLD_D = '#d39a2a';
const PINE = '#2f6b4f';
const PINE_L = '#4f8f5f';
const PINE_D = '#24563f';
const WOOD = '#9b6442';
const WOOD_D = '#6f4329';
const WOOD_L = '#c08a60';
const ROOF = '#5b3a2b';
const TRIM = '#f3ebde';
const BULBS = ['#f2c14e', '#e8505b', '#56b6e0', '#79c56d'];

const r1 = (n: number) => Math.round(n * 10) / 10;

function bulb(x: number, y: number, color: string, s = 1): string {
  return `<circle cx="${r1(x)}" cy="${r1(y + 3 * s)}" r="${r1(7.5 * s)}" fill="${color}" opacity="0.28"/>`
    + `<rect x="${r1(x - 2 * s)}" y="${r1(y - 3 * s)}" width="${r1(4 * s)}" height="${r1(3 * s)}" rx="1" fill="#3c4458"/>`
    + `<ellipse cx="${r1(x)}" cy="${r1(y + 3 * s)}" rx="${r1(3.4 * s)}" ry="${r1(4.6 * s)}" fill="${color}"/>`
    + `<circle cx="${r1(x - 1.1 * s)}" cy="${r1(y + 1.6 * s)}" r="${r1(1.2 * s)}" fill="#ffffff" opacity="0.75"/>`;
}

// ------------------------------------------------------------------ wreath
export function wreathSvg(): string {
  const berries = [[24, 60], [30, 66], [22, 68], [74, 58], [79, 64], [71, 66], [62, 22], [68, 27], [30, 30]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.8" fill="${RED}"/><circle cx="${x - 1}" cy="${y - 1.2}" r="1.1" fill="#fff" opacity="0.7"/>`).join('');
  return doc(100, 104,
    `<circle cx="50" cy="50" r="31" fill="none" stroke="${PINE_D}" stroke-width="24"/>`
    + `<circle cx="50" cy="50" r="38" fill="none" stroke="${PINE}" stroke-width="10" stroke-dasharray="7 5" stroke-linecap="round"/>`
    + `<circle cx="50" cy="50" r="30" fill="none" stroke="${PINE}" stroke-width="16"/>`
    + `<circle cx="50" cy="50" r="23" fill="none" stroke="${PINE_D}" stroke-width="7" stroke-dasharray="5 5" stroke-linecap="round"/>`
    + `<circle cx="50" cy="50" r="33" fill="none" stroke="${PINE_L}" stroke-width="5" stroke-dasharray="4 9" stroke-linecap="round"/>`
    + `<path d="M22 32 Q34 15 50 14 Q66 15 78 32" fill="none" stroke="${SNOW}" stroke-width="6" stroke-linecap="round"/>`
    + `<ellipse cx="44" cy="76" rx="4" ry="6" fill="#8a5a3c" transform="rotate(-30 44 76)"/>`
    + `<ellipse cx="57" cy="77" rx="4" ry="6" fill="#7a4a2e" transform="rotate(25 57 77)"/>`
    + berries
    + `<path d="M50 84 L31 73 Q25 84 31 95 Z" fill="${RED}"/><path d="M50 84 L69 73 Q75 84 69 95 Z" fill="${RED}"/>`
    + `<path d="M47 86 L40 103 L46 100 L49 88Z" fill="${RED_D}"/><path d="M53 86 L60 103 L54 100 L51 88Z" fill="${RED_D}"/>`
    + `<path d="M35 78 Q33 84 35 90" stroke="#e8707a" stroke-width="2.5" fill="none" stroke-linecap="round"/>`
    + `<rect x="44.5" y="79" width="11" height="11" rx="3.5" fill="#e8606a"/>`,
  );
}

// ------------------------------------------------------------------ roof lights (preview)
export function roofLightsSvg(): string {
  let bulbs = '';
  const pts: [number, number][] = [];
  for (let i = 0; i <= 5; i++) pts.push([18 + i * 8.4, 64 - i * 6.8]);
  for (let i = 1; i <= 5; i++) pts.push([60 + i * 8.4, 30 + i * 6.8]);
  pts.forEach(([x, y], i) => { bulbs += bulb(x, y + 3, BULBS[i % 4], 1.05); });
  return doc(120, 104,
    `<ellipse cx="60" cy="98" rx="52" ry="5" fill="${SNOW_SH}"/>`
    + `<rect x="24" y="54" width="72" height="44" rx="4" fill="${WOOD}"/>`
    + `<path d="M24 65H96M24 76H96M24 87H96" stroke="${WOOD_D}" stroke-width="2"/>`
    + `<rect x="47" y="63" width="26" height="24" rx="3" fill="${TRIM}"/>`
    + `<rect x="50" y="66" width="20" height="18" rx="2" fill="#ffc76b"/>`
    + `<path d="M60 66V84M50 75H70" stroke="${TRIM}" stroke-width="2.5"/>`
    + `<path d="M8 60 L60 18 L112 60 L104 64 L60 28 L16 64Z" fill="${ROOF}"/>`
    + `<path d="M16 64 L60 28 L104 64" stroke="${TRIM}" stroke-width="3.5" fill="none" stroke-linejoin="round"/>`
    + `<path d="M5 55 Q30 36 60 11 Q90 36 115 55 Q117 60 110 59 Q88 42 60 20 Q32 42 10 59 Q3 60 5 55Z" fill="${SNOW}"/>`
    + `<path d="M16 67 Q22 66 26 60 M26 60 L60 33 L94 60 Q98 66 104 67" stroke="#3c4458" stroke-width="1.4" fill="none"/>`
    + bulbs,
  );
}

// ------------------------------------------------------------------ titmouse (синица)
function titBody(): string {
  return `<path d="M4 20 L14 17 L16 23 L5 26Z" fill="#5d7fa8"/>`
    + `<ellipse cx="22" cy="21" rx="12" ry="10" fill="#f2c84b"/>`
    + `<ellipse cx="24" cy="25" rx="8" ry="5" fill="#f7dc7a"/>`
    + `<path d="M10 17 Q20 11 27 18 Q22 28 12 25Z" fill="#5d7fa8"/>`
    + `<path d="M13 19 Q19 16 23 19" stroke="#a9c6e4" stroke-width="1.6" fill="none" stroke-linecap="round"/>`
    + `<path d="M29 16 Q31 23 27 30" stroke="#26303f" stroke-width="3" fill="none" stroke-linecap="round"/>`
    + `<circle cx="31" cy="11" r="8" fill="#26303f"/>`
    + `<ellipse cx="32.5" cy="13.5" rx="4.6" ry="3.6" fill="#ffffff"/>`
    + `<circle cx="33.5" cy="8.6" r="1.1" fill="#ffffff"/>`
    + `<path d="M38 9.5 L43 11 L38 12.8Z" fill="#3a3f4f"/>`
    + `<path d="M20 30 L19 34 M25 30 L26 34" stroke="#3a3f4f" stroke-width="1.6" stroke-linecap="round"/>`;
}
export function titSvg(): string { return doc(44, 36, titBody()); }

// ------------------------------------------------------------------ bird feeder
function feederBody(): string {
  const seeds = [[28, 60], [34, 59], [40, 60.5], [47, 59], [56, 60], [63, 59.5], [70, 60]]
    .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="2.6" ry="1.7" fill="#e9c46a"/>`).join('');
  return `<rect x="45" y="70" width="10" height="30" fill="${WOOD_D}"/>`
    + `<rect x="47" y="70" width="3" height="30" fill="${WOOD}"/>`
    + `<rect x="24" y="30" width="6" height="34" fill="#8a5a3c"/>`
    + `<rect x="70" y="30" width="6" height="34" fill="${WOOD_D}"/>`
    + seeds
    + `<rect x="16" y="61" width="68" height="12" rx="3" fill="${WOOD}"/>`
    + `<rect x="16" y="61" width="68" height="4" rx="2" fill="${WOOD_L}"/>`
    + `<rect x="16" y="70" width="68" height="3" rx="1.5" fill="${WOOD_D}"/>`
    + `<path d="M10 36 L50 11 L90 36 L85 40 L50 18 L15 40Z" fill="${ROOF}"/>`
    + `<path d="M15 40 L50 18 L85 40 L82 41 L50 22 L18 41Z" fill="#7a4a2e"/>`
    + `<path d="M7 34 Q28 18 50 6 Q72 18 93 34 Q95 39 88 38 Q70 24 50 13 Q30 24 12 38 Q5 39 7 34Z" fill="${SNOW}"/>`
    + `<path d="M14 63 Q16 58 24 60 Q22 63 14 63Z" fill="${SNOW}"/>`
    + `<ellipse cx="80" cy="61" rx="6" ry="2.6" fill="${SNOW}"/>`
    + `<path d="M58 74 Q60 82 56 90" stroke="${RED}" stroke-width="3" fill="none" stroke-linecap="round"/>`
    + `<circle cx="55" cy="92" r="4.5" fill="#f4dcb0"/><circle cx="54" cy="91" r="1.4" fill="#fff"/>`;
}
export function feederSvg(withBirds: boolean): string {
  const birds = withBirds
    ? `<g transform="translate(60 34) scale(0.78)">${titBody()}</g>`
      + `<g transform="translate(40 44) scale(-0.66 0.66)">${titBody()}</g>`
    : '';
  return doc(100, 100, feederBody() + birds);
}

// ------------------------------------------------------------------ gate lantern
export function lanternSvg(): string {
  return doc(60, 100,
    `<rect x="13" y="84" width="34" height="9" rx="3.5" fill="#3c4458"/>`
    + `<rect x="16" y="40" width="28" height="46" rx="5" fill="#3c4458"/>`
    + `<rect x="20" y="44" width="20" height="38" rx="3" fill="#ffc76b"/>`
    + `<rect x="22.5" y="47" width="15" height="32" rx="3" fill="#ffe2a6"/>`
    + `<rect x="26" y="63" width="8" height="15" rx="2" fill="#fff4d6"/>`
    + `<path d="M30 51 Q34.5 57 30 61 Q25.5 57 30 51Z" fill="#f28c28"/>`
    + `<path d="M30 54 Q32 58 30 60 Q28 58 30 54Z" fill="#ffe08a"/>`
    + `<rect x="18.5" y="62" width="23" height="2.5" fill="#3c4458"/>`
    + `<path d="M10 43 L30 25 L50 43Z" fill="#3c4458"/>`
    + `<circle cx="30" cy="22" r="4.2" fill="#3c4458"/>`
    + `<path d="M7 41 Q14 31 30 22 Q46 31 53 41 Q49 46 43 41 Q30 34 17 41 Q11 46 7 41Z" fill="${SNOW}"/>`
    + `<ellipse cx="13" cy="88" rx="9" ry="5" fill="${PINE}" transform="rotate(-20 13 88)"/>`
    + `<ellipse cx="47" cy="88" rx="9" ry="5" fill="${PINE_L}" transform="rotate(20 47 88)"/>`
    + `<path d="M30 88 L21 83 Q19 89 21 94Z" fill="${RED}"/><path d="M30 88 L39 83 Q41 89 39 94Z" fill="${RED}"/>`
    + `<circle cx="30" cy="88" r="3.3" fill="#e8606a"/>`
    + `<ellipse cx="30" cy="94" rx="20" ry="4" fill="${SNOW}"/>`,
  );
}

// ------------------------------------------------------------------ doghouse + pup
function doghouseBody(): string {
  return `<ellipse cx="66" cy="104" rx="62" ry="6" fill="${SNOW_SH}"/>`
    + `<path d="M20 52 L65 26 L110 52 V103 H20Z" fill="${WOOD}"/>`
    + `<path d="M88 40 L110 52 V103 H88Z" fill="#8a5a3c"/>`
    + `<path d="M36 50V103M52 42V103M78 42V103M94 50V103" stroke="${WOOD_D}" stroke-width="2"/>`
    + `<path d="M46 103 V74 Q65 55 84 74 V103Z" fill="${WOOD_D}"/>`
    + `<path d="M50 103 V75 Q65 60 80 75 V103Z" fill="#3a2a2a"/>`
    + `<rect x="57" y="44" width="16" height="9" rx="3" fill="${TRIM}"/>`
    + `<path d="M8 56 L65 18 L122 56 L113 62 L65 30 L17 62Z" fill="${ROOF}"/>`
    + `<path d="M5 52 Q32 32 65 12 Q98 32 125 52 Q127 58 118 57 Q96 40 65 22 Q34 40 12 57 Q3 58 5 52Z" fill="${SNOW}"/>`
    + `<circle cx="14" cy="55" r="6" fill="${SNOW}"/><circle cx="117" cy="55" r="6" fill="${SNOW}"/>`
    + `<ellipse cx="108" cy="101" rx="12" ry="5" fill="${RED}"/>`
    + `<ellipse cx="108" cy="98.5" rx="9.5" ry="3" fill="${RED_D}"/>`
    + `<ellipse cx="24" cy="103" rx="16" ry="5" fill="${SNOW}"/>`;
}
function pupBody(): string {
  return `<ellipse cx="10" cy="21" rx="7" ry="13" fill="#7a4a2e" transform="rotate(22 10 21)"/>`
    + `<ellipse cx="40" cy="21" rx="7" ry="13" fill="#7a4a2e" transform="rotate(-22 40 21)"/>`
    + `<ellipse cx="25" cy="24" rx="15" ry="14" fill="#d9a36c"/>`
    + `<ellipse cx="32" cy="18" rx="6" ry="5" fill="#b8794a"/>`
    + `<ellipse cx="25" cy="31" rx="9.5" ry="7" fill="#fff1dc"/>`
    + `<ellipse cx="25" cy="27" rx="3.8" ry="2.8" fill="${INK}"/>`
    + `<circle cx="18.5" cy="21" r="2.3" fill="${INK}"/><circle cx="31.5" cy="21" r="2.3" fill="${INK}"/>`
    + `<circle cx="19.3" cy="20.2" r="0.8" fill="#fff"/><circle cx="32.3" cy="20.2" r="0.8" fill="#fff"/>`
    + `<path d="M22.5 34 Q25 40 27.5 34Z" fill="#e07080"/>`
    + `<ellipse cx="16" cy="41" rx="6.5" ry="3.6" fill="#d9a36c"/><ellipse cx="34" cy="41" rx="6.5" ry="3.6" fill="#d9a36c"/>`;
}
export function doghouseSvg(withPup: boolean): string {
  return doc(130, 110, doghouseBody() + (withPup ? `<g transform="translate(40 60)">${pupBody()}</g>` : ''));
}
export function pupSvg(): string { return doc(50, 46, pupBody()); }

// ------------------------------------------------------------------ sled with gifts
export function sledSvg(): string {
  let slats = '';
  for (let i = 0; i < 5; i++) {
    const x = 14 + i * 19;
    slats += `<rect x="${x}" y="54" width="16" height="10" rx="3" fill="${i % 2 ? WOOD_L : '#d39c6c'}"/><rect x="${x + 2}" y="55" width="11" height="2" fill="#fff" opacity="0.3"/>`;
  }
  return doc(132, 92,
    `<ellipse cx="62" cy="86" rx="58" ry="5" fill="${SNOW_SH}"/>`
    + `<path d="M28 78V63M60 78V63M92 78V63" stroke="#7a8698" stroke-width="4"/>`
    + `<path d="M10 78 H104 Q118 78 118 64" stroke="#8a96a8" stroke-width="5" fill="none" stroke-linecap="round"/>`
    + `<rect x="12" y="62" width="96" height="4" rx="2" fill="${WOOD_D}"/>`
    + slats
    + `<path d="M108 58 Q124 68 129 86" stroke="#e9d9b8" stroke-width="3" fill="none" stroke-linecap="round"/>`
    // big red box
    + `<rect x="24" y="20" width="42" height="36" rx="5" fill="${RED}"/>`
    + `<rect x="54" y="20" width="12" height="36" rx="4" fill="${RED_D}"/>`
    + `<rect x="41" y="20" width="8" height="36" fill="${GOLD}"/>`
    + `<rect x="24" y="33" width="42" height="7" fill="${GOLD}"/>`
    + `<ellipse cx="38" cy="16" rx="8" ry="5" fill="${GOLD}" transform="rotate(-20 38 16)"/>`
    + `<ellipse cx="52" cy="16" rx="8" ry="5" fill="${GOLD_D}" transform="rotate(20 52 16)"/>`
    + `<circle cx="45" cy="19" r="3.5" fill="${GOLD}"/>`
    + `<ellipse cx="34" cy="21" rx="7" ry="2.2" fill="${SNOW}"/>`
    // small green box
    + `<rect x="70" y="34" width="28" height="22" rx="4" fill="${PINE_L}"/>`
    + `<rect x="89" y="34" width="9" height="22" rx="3" fill="${PINE}"/>`
    + `<rect x="81" y="34" width="5" height="22" fill="${TRIM}"/>`
    + `<rect x="70" y="42" width="28" height="5" fill="${TRIM}"/>`
    + `<circle cx="83.5" cy="32" r="3.5" fill="${TRIM}"/>`,
  );
}

// ------------------------------------------------------------------ fir with lights (preview)
export function firLightsSvg(): string {
  const tiers: [number, number, number][] = [[100, 84, 40], [74, 64, 36], [50, 44, 32]];
  let body = `<ellipse cx="50" cy="114" rx="38" ry="6" fill="${SNOW_SH}"/><rect x="45" y="100" width="10" height="14" rx="2" fill="${WOOD_D}"/>`;
  let lights = '';
  tiers.forEach(([y, w, h], ti) => {
    body += `<path d="M${50 - w / 2} ${y} L50 ${y - h} L${50 + w / 2} ${y}Z" fill="#2a5e48"/>`;
    body += `<path d="M${50 - w / 2 + 5} ${y - 2} L48 ${y - h + 6} L48 ${y - 2}Z" fill="#3f7a5a"/>`;
    body += `<ellipse cx="${50 - w / 9}" cy="${y - 3}" rx="${w * 0.36}" ry="4.5" fill="${SNOW}"/>`;
    const n = 4 - ti;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      lights += bulb(50 - w / 2 + 6 + t * (w - 12), y - 8 - Math.sin(t * Math.PI) * 3, BULBS[(i + ti) % 4], 0.85);
    }
  });
  const star = starPath(50, 15, 10, 4.2);
  return doc(100, 120, body + lights + `<path d="${star}" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="1.5" stroke-linejoin="round"/>`);
}

function starPath(cx: number, cy: number, R: number, r: number): string {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? r : R;
    d += `${i ? 'L' : 'M'}${r1(cx + Math.cos(a) * rad)} ${r1(cy + Math.sin(a) * rad)} `;
  }
  return d + 'Z';
}

// ------------------------------------------------------------------ paper flag garland
export const FLAG_COLORS = ['#e8505b', '#f2c14e', '#4f8f5f', '#56b6e0', '#f28c28'];
export function flagsSvg(): string {
  let flags = '';
  const sag = (x0: number, x1: number, y: number, depth: number, n: number, off: number) => {
    let s = `<path d="M${x0} ${y} Q${(x0 + x1) / 2} ${y + depth * 2} ${x1} ${y}" stroke="#7a5a44" stroke-width="1.6" fill="none"/>`;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = x0 + (x1 - x0) * t;
      const yy = y + depth * 4 * t * (1 - t);
      const c = FLAG_COLORS[(i + off) % FLAG_COLORS.length];
      s += `<path d="M${r1(x - 7)} ${r1(yy)} L${r1(x + 7)} ${r1(yy)} L${r1(x)} ${r1(yy + 17)}Z" fill="${c}"/>`;
      s += `<path d="M${r1(x - 7)} ${r1(yy)} L${r1(x - 1)} ${r1(yy)} L${r1(x - 0.5)} ${r1(yy + 13)}Z" fill="#ffffff" opacity="0.25"/>`;
    }
    return s;
  };
  flags += sag(6, 72, 14, 14, 4, 0) + sag(68, 134, 14, 14, 4, 2);
  return doc(140, 64,
    `<rect x="0" y="6" width="140" height="9" rx="4" fill="#dca468"/><rect x="0" y="13" width="140" height="2" fill="#b8794a"/>`
    + flags
    + `<circle cx="6" cy="14" r="3" fill="#7a5a44"/><circle cx="70" cy="14" r="3" fill="#7a5a44"/><circle cx="134" cy="14" r="3" fill="#7a5a44"/>`,
  );
}

// ------------------------------------------------------------------ paper star lantern (attic window)
export function atticStarSvg(): string {
  const cx = 40, cy = 42, R = 34, r = 14;
  let facets = '';
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const tip = [cx + Math.cos(a) * R, cy + Math.sin(a) * R];
    const l = [cx + Math.cos(a - Math.PI / 5) * r, cy + Math.sin(a - Math.PI / 5) * r];
    const rr = [cx + Math.cos(a + Math.PI / 5) * r, cy + Math.sin(a + Math.PI / 5) * r];
    facets += `<path d="M${cx} ${cy} L${r1(l[0])} ${r1(l[1])} L${r1(tip[0])} ${r1(tip[1])}Z" fill="#ef6a72"/>`;
    facets += `<path d="M${cx} ${cy} L${r1(tip[0])} ${r1(tip[1])} L${r1(rr[0])} ${r1(rr[1])}Z" fill="${RED_D}"/>`;
  }
  return doc(80, 84,
    `<circle cx="40" cy="42" r="38" fill="#ffc76b" opacity="0.22"/>`
    + `<path d="M40 0 V10" stroke="#7a5a44" stroke-width="1.6"/>`
    + `<path d="${starPath(cx, cy, R + 2.5, r + 1.5)}" fill="${GOLD}" stroke="${GOLD}" stroke-width="2.5" stroke-linejoin="round"/>`
    + facets
    + `<circle cx="40" cy="42" r="5" fill="${GOLD}"/><circle cx="39" cy="41" r="1.8" fill="#fff6d0"/>`
    + `<path d="M36 74 L40 84 L44 74Z" fill="${GOLD}"/>`,
  );
}

// ------------------------------------------------------------------ icicle lights (porch)
export function icicleLightsSvg(): string {
  let ice = '';
  for (let i = 0; i < 12; i++) {
    const x = 8 + i * 9.4;
    const y = 30 + (x / 120) * 10;
    const len = 12 + ((i * 7) % 4) * 6;
    ice += `<path d="M${r1(x - 3)} ${r1(y)} L${r1(x + 3)} ${r1(y)} L${r1(x)} ${r1(y + len)}Z" fill="#d6efff"/>`;
    ice += `<path d="M${r1(x - 2)} ${r1(y)} L${r1(x - 0.4)} ${r1(y)} L${r1(x - 0.6)} ${r1(y + len * 0.7)}Z" fill="#ffffff"/>`;
    ice += `<circle cx="${r1(x)}" cy="${r1(y + len * 0.45)}" r="5.5" fill="#bfe6ff" opacity="0.35"/>`;
    ice += `<circle cx="${r1(x)}" cy="${r1(y + len - 2)}" r="1.6" fill="#ffffff"/>`;
  }
  return doc(120, 76,
    `<rect x="0" y="40" width="120" height="36" fill="${WOOD}"/>`
    + `<path d="M0 52H120M0 64H120" stroke="${WOOD_D}" stroke-width="2"/>`
    + `<path d="M0 18 L120 28 L120 40 L0 30Z" fill="${ROOF}"/>`
    + `<path d="M0 28 L120 38 L120 42 L0 32Z" fill="${TRIM}"/>`
    + `<path d="M0 10 Q30 6 60 14 Q90 16 120 20 L120 30 L0 20Z" fill="${SNOW}"/>`
    + `<path d="M0 31 L120 41" stroke="#3c4458" stroke-width="1.2"/>`
    + ice,
  );
}

// ------------------------------------------------------------------ catalog definitions
export interface DecorDef {
  id: string;
  price: number;
  nameRu: string;
  nameEn: string;
  /** preview art (shop card + sheet) */
  svg: string;
}

export const DECOR: DecorDef[] = [
  { id: 'decor.flags', price: 10, nameRu: 'Гирлянда-флажки', nameEn: 'Paper flag garland', svg: flagsSvg() },
  { id: 'decor.wreath', price: 15, nameRu: 'Венок на дверь', nameEn: 'Door wreath', svg: wreathSvg() },
  { id: 'decor.lantern', price: 15, nameRu: 'Фонарик у калитки', nameEn: 'Gate lantern', svg: lanternSvg() },
  { id: 'decor.feeder', price: 20, nameRu: 'Кормушка с синичками', nameEn: 'Bird feeder with chickadees', svg: feederSvg(true) },
  { id: 'decor.atticStar', price: 20, nameRu: 'Звезда в окошке', nameEn: 'Star in the attic window', svg: atticStarSvg() },
  { id: 'decor.sled', price: 25, nameRu: 'Санки с подарками', nameEn: 'Sled with presents', svg: sledSvg() },
  { id: 'decor.icicles', price: 25, nameRu: 'Гирлянда-сосульки', nameEn: 'Icicle lights', svg: icicleLightsSvg() },
  { id: 'decor.firLights', price: 30, nameRu: 'Огоньки на ёлочках', nameEn: 'Lights on the yard firs', svg: firLightsSvg() },
  { id: 'decor.roofLights', price: 40, nameRu: 'Огоньки на крыше', nameEn: 'Roof lights', svg: roofLightsSvg() },
  { id: 'decor.doghouse', price: 45, nameRu: 'Будка со щенком', nameEn: 'Doghouse with a puppy', svg: doghouseSvg(true) },
];

/** Hub-only sprites (keyed, with their viewBox size). */
export const HUB_SPRITES: Record<string, { svg: () => string; w: number; h: number }> = {
  wreath: { svg: wreathSvg, w: 100, h: 104 },
  lantern: { svg: lanternSvg, w: 60, h: 100 },
  feeder: { svg: () => feederSvg(false), w: 100, h: 100 },
  tit: { svg: titSvg, w: 44, h: 36 },
  doghouse: { svg: () => doghouseSvg(false), w: 130, h: 110 },
  pup: { svg: pupSvg, w: 50, h: 46 },
  sled: { svg: sledSvg, w: 132, h: 92 },
  atticStar: { svg: atticStarSvg, w: 80, h: 84 },
};
