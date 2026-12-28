/** Labels and patterns for the goods that were made for the game, drawn as SVG. `front` fills the left 70% of the square, `side` the rest. */
const lines = (texts, x, colour) => texts.map(([text, y, size, more = '']) => `<text x="${x}" y="${y}" font-size="${size}" fill="${colour}" text-anchor="middle" ${more}>${text}</text>`).join('');
const packet = (ground, ink, texts, more = '') => `
  <rect width="256" height="256" fill="${ground}"/>${more}
  <g font-family="Georgia, serif" font-weight="700">${lines(texts, 90, ink)}</g>
  <rect x="180" width="76" height="256" fill="${ground}"/><rect x="180" width="76" height="256" fill="#000" opacity=".12"/>
  <g font-family="Georgia, serif" font-weight="700" transform="translate(218 128) rotate(-90)">${lines([[texts[0][0], 6, 22]], 0, ink)}</g>`;
const frame = (ink) => `<rect x="10" y="10" width="160" height="236" fill="none" stroke="${ink}" stroke-width="4"/>`;

export const packets = {
  teaTin: packet('#7d1f22', '#f2d58a', [['SEAL OF', 70, 28], ['QUALITY', 102, 30], ['TEA', 168, 52], ['Hudson’s Bay Co.', 220, 16]], frame('#f2d58a')),
  coffeeTin: packet('#23402f', '#f2d58a', [['SEAL OF', 70, 28], ['QUALITY', 102, 30], ['COFFEE', 164, 36], ['Hudson’s Bay Co.', 220, 16]], frame('#f2d58a')),
  soapBox: packet('#dfe9e4', '#2c5a52', [['COLD', 78, 34], ['CREAM', 116, 34], ['SOAP', 154, 34], ['for the skin', 200, 18, 'font-style="italic"']], '<circle cx="90" cy="112" r="82" fill="#f6e3e3"/>'),
  perfumedSoap: packet('#ead5e6', '#6a2f62', [['Savon', 90, 38, 'font-style="italic"'], ['PARFUMÉ', 136, 26], ['Paris', 190, 24, 'font-style="italic"']], frame('#6a2f62')),
  bathSalts: packet('#8fc4c9', '#123f4c', [['BATH', 90, 44], ['SALTS', 134, 44], ['lavender', 184, 22, 'font-style="italic"']], '<circle cx="40" cy="215" r="14" fill="#fff" opacity=".6"/><circle cx="70" cy="228" r="9" fill="#fff" opacity=".6"/><circle cx="140" cy="40" r="18" fill="#fff" opacity=".5"/>'),
  hosieryBox: packet('#e9d9bd', '#7c4b2c', [['SILK', 88, 46], ['HOSE', 134, 46], ['one pair', 190, 20, 'font-style="italic"']], frame('#7c4b2c')),
  gloveBox: packet('#3a2f45', '#e8d9b0', [['CAPE KID', 92, 30], ['GLOVES', 132, 34], ['made in France', 190, 17, 'font-style="italic"']], frame('#e8d9b0')),
  shoeBox: packet('#c9b38b', '#3b2a1b', [['THE BAY', 104, 34], ['fine footwear', 142, 20, 'font-style="italic"'], ['SIZE 8', 214, 22]], '<rect y="48" width="180" height="3" fill="#3b2a1b" opacity=".5"/>'),
  pantyhose: packet('#f0a13a', '#5a1f3d', [['PANTY', 96, 42], ['HOSE', 138, 42], ['one size', 184, 22]], '<path d="M0 230 Q90 170 180 235 V256 H0Z" fill="#d9485f"/>'),
  filmBox: packet('#f4c21f', '#b3201d', [['COLOUR', 88, 34], ['FILM', 134, 48], ['36 exposures', 190, 20]], '<rect y="205" width="180" height="51" fill="#b3201d"/>'),
  slideTray: packet('#2b2d31', '#e8e4da', [['SLIDE', 88, 40], ['TRAY', 130, 40], ['holds 80', 184, 22]], '<rect y="200" width="180" height="12" fill="#e0642d"/>'),
  golfBalls: packet('#1f6a3d', '#ffffff', [['GOLF', 86, 46], ['BALLS', 130, 40], ['one dozen', 220, 20]], '<circle cx="50" cy="178" r="20" fill="#fff"/><circle cx="92" cy="178" r="20" fill="#eee"/><circle cx="134" cy="178" r="20" fill="#fff"/>'),
  lightBulbs: packet('#24508f', '#ffffff', [['60 WATT', 76, 34], ['LIGHT', 188, 34], ['BULBS', 222, 34]], '<circle cx="90" cy="122" r="32" fill="#ffd84a"/>'),
  flour: packet('#efe7d4', '#24407a', [['BREAD', 88, 42], ['FLOUR', 130, 42], ['24 lbs', 206, 28]], '<circle cx="90" cy="112" r="84" fill="none" stroke="#c0392b" stroke-width="6"/>'),
  sugar: packet('#dbe6ef', '#a3252b', [['PURE', 88, 34], ['CANE', 124, 34], ['SUGAR', 162, 38], ['20 lbs', 216, 24]], '<rect y="28" width="180" height="16" fill="#a3252b"/>'),
  buttons: packet('#f3ecdd', '#3d3a35', [['PEARL BUTTONS', 40, 19], ['one dozen', 238, 17]], [70, 110, 150, 190].flatMap((y) => [45, 90, 135].map((x) => `<circle cx="${x}" cy="${y}" r="13" fill="#fffdf6" stroke="#a89a80" stroke-width="2"/><circle cx="${x - 4}" cy="${y}" r="2" fill="#7a6c55"/><circle cx="${x + 4}" cy="${y}" r="2" fill="#7a6c55"/>`)).join('')),
  chocolates: packet('#5b2333', '#f3d9a0', [['MINTS', 104, 42], ['&amp; JUJUBES', 144, 26], ['1 lb', 206, 24]], frame('#f3d9a0')),
  paints: packet('#f1efe8', '#22303c', [['OIL', 66, 40], ['PAINTS', 104, 38], ['12 tubes', 232, 20]], ['#c0392b', '#e0a030', '#2f6690', '#3d7a57', '#7a4d8b'].map((c, i) => `<rect x="${14 + i * 31}" y="124" width="26" height="78" rx="4" fill="${c}"/>`).join('')),
};

const cover = (ground, ink, title, author, art) => `
  <rect width="256" height="256" fill="${ground}"/>${art}
  <g font-family="Helvetica, Arial, sans-serif" font-weight="800">${lines([...title.map((t, i) => [t, 48 + i * 32, 28]), [author, 236, 17]], 90, ink)}</g>
  <rect x="180" width="38" height="256" fill="${ground}"/><rect x="180" width="38" height="256" fill="#000" opacity=".2"/><rect x="218" width="38" height="256" fill="#efe6cf"/>
  <g font-family="Helvetica, Arial, sans-serif" font-weight="800" transform="translate(199 128) rotate(-90)">${lines([[title.join(' '), 6, 18]], 0, ink)}</g>`;
export const covers = {
  novelRed: cover('#a92c2c', '#fff2cf', ['The Last', 'Ferry'], 'A. HARBOUR', '<path d="M0 190 Q45 170 90 190 T180 190 V256 H0Z" fill="#16324a"/><path d="M50 180 h80 l-14 22 h-52z" fill="#f4efe2"/><rect x="78" y="150" width="20" height="30" fill="#e0a030"/>'),
  novelBlue: cover('#1d3f63', '#ffd98a', ['Night on', 'Fisgard'], 'J. DOUGLAS', '<circle cx="130" cy="130" r="26" fill="#f6eecb"/><path d="M0 215 V150 h30 v-22 h34 v30 h30 v-40 h38 v44 h48 v53z" fill="#0c1b2b"/>'),
  novelGreen: cover('#3d6b45', '#fff', ['Garden', 'Roses'], 'M. HERALD', '<circle cx="60" cy="155" r="28" fill="#e6748a"/><circle cx="118" cy="142" r="34" fill="#f0a7b5"/><circle cx="96" cy="185" r="24" fill="#d2485f"/>'),
  novelYellow: cover('#e2ac37', '#2b2118', ['The Quiet', 'Mannequin'], 'O. PANDORA', '<circle cx="90" cy="122" r="22" fill="#f6ead4"/><path d="M62 215 q0-66 28-66 t28 66z" fill="#f6ead4"/>'),
};

/** A rug with a border and a medallion. */
export function rug(ground, border, light, dark) {
  const star = (x, y, r, colour) => `<path d="M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y} L${x + r * 0.3} ${y + r * 0.3} L${x} ${y + r} L${x - r * 0.3} ${y + r * 0.3} L${x - r} ${y} L${x - r * 0.3} ${y - r * 0.3}Z" fill="${colour}"/>`;
  let marks = '';
  for (let i = 0; i < 22; i++) for (const [x, y] of [[12 + i * 23.2, 30], [12 + i * 23.2, 482], [30, 12 + i * 23.2], [482, 12 + i * 23.2]]) marks += star(x, y, 9, i % 2 ? light : ground);
  for (let y = 85; y < 440; y += 38) for (let x = 85; x < 440; x += 38) marks += star(x, y, 8, (x + y) % 76 ? light : dark);
  const ring = (r, colour) => `<path d="M256 ${256 - r} Q${256 + r * 0.8} ${256 - r * 0.8} ${256 + r} 256 Q${256 + r * 0.8} ${256 + r * 0.8} 256 ${256 + r} Q${256 - r * 0.8} ${256 + r * 0.8} ${256 - r} 256 Q${256 - r * 0.8} ${256 - r * 0.8} 256 ${256 - r}Z" fill="${colour}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${light}"/><rect x="8" y="8" width="496" height="496" fill="${border}"/><rect x="56" y="56" width="400" height="400" fill="${light}"/><rect x="62" y="62" width="388" height="388" fill="${ground}"/>${marks}${ring(120, light)}${ring(110, border)}${ring(72, light)}${ring(64, dark)}${star(256, 256, 48, light)}${star(256, 256, 26, ground)}</svg>`;
}

const jarOf = (sweets, lid) => {
  let dots = '';
  for (let i = 0; i < 260; i++) dots += `<ellipse cx="${(i * 73) % 256}" cy="${60 + ((i * 47) % 190)}" rx="11" ry="9" fill="${sweets[(i * 7) % sweets.length]}" stroke="#000" stroke-opacity=".18"/>`;
  return `<rect width="256" height="256" fill="#d9c7a8"/>${dots}<rect width="256" height="44" fill="${lid}"/><rect x="60" y="120" width="136" height="66" rx="6" fill="#fff8e6"/>`;
};
export const wraps = {
  jujubes: `${jarOf(['#d63a3a', '#f0a02a', '#3f9a52', '#f5d84a', '#a14bb0'], '#b3a06a')}<text x="128" y="162" font-family="Georgia" font-weight="700" font-size="28" fill="#5b2333" text-anchor="middle">Jujubes</text>`,
  mints: `${jarOf(['#f7f5ee', '#e6f2ea', '#d73c3c', '#ffffff'], '#8f9aa0')}<text x="128" y="162" font-family="Georgia" font-weight="700" font-size="28" fill="#2c5a52" text-anchor="middle">Mints</text>`,
  jam: `<rect width="256" height="256" fill="#7c1324"/><rect width="256" height="46" fill="#c9b36a"/><rect x="0" y="100" width="256" height="100" fill="#fbf3df"/><text x="64" y="160" font-family="Georgia" font-weight="700" font-size="26" fill="#7c1324" text-anchor="middle">Raspberry</text><text x="192" y="160" font-family="Georgia" font-weight="700" font-size="26" fill="#7c1324" text-anchor="middle">Raspberry</text>`,
  honey: `<rect width="256" height="256" fill="#d98a14"/><rect width="256" height="46" fill="#e8e2d2"/><rect x="0" y="100" width="256" height="90" fill="#fff6d8"/><text x="64" y="156" font-family="Georgia" font-weight="700" font-size="32" fill="#8a4d08" text-anchor="middle">Honey</text><text x="192" y="156" font-family="Georgia" font-weight="700" font-size="32" fill="#8a4d08" text-anchor="middle">Honey</text>`,
  mug: '<rect width="256" height="256" fill="#f4f1e8"/><rect y="24" width="256" height="10" fill="#d9562e"/><rect y="216" width="256" height="10" fill="#d9562e"/><g font-family="Helvetica, Arial" font-weight="800" fill="#2b4a7a" text-anchor="middle"><text x="64" y="118" font-size="38">10-4</text><text x="64" y="158" font-size="24">Good Buddy</text><text x="192" y="118" font-size="38">10-4</text><text x="192" y="158" font-size="24">Good Buddy</text></g>',
  saucepan: `<rect width="256" height="256" fill="#f6f6f2"/>${[64, 192].map((x) => [0, 60, 120, 180, 240, 300].map((turn) => `<ellipse cx="${x}" cy="100" rx="10" ry="24" fill="#3f6fb5" transform="rotate(${turn} ${x} 122)"/>`).join('')).join('')}`,
  perfume: '<rect width="256" height="256" fill="#d9a05a"/><rect width="256" height="80" fill="#d8b65a"/><rect x="0" y="130" width="256" height="70" fill="#fdf4e2"/><text x="64" y="176" font-family="Georgia" font-style="italic" font-size="30" fill="#6a2f62" text-anchor="middle">Paris</text><text x="192" y="176" font-family="Georgia" font-style="italic" font-size="30" fill="#6a2f62" text-anchor="middle">Paris</text>',
  ribbon: '<rect width="256" height="256" fill="#fff"/><rect y="0" width="256" height="256" fill="#000" opacity=".06"/><rect y="24" width="256" height="8" fill="#000" opacity=".16"/><rect y="224" width="256" height="8" fill="#000" opacity=".16"/>',
  pearls: '<rect width="256" height="256" fill="#f7f0e4"/>',
  velvet: '<rect width="256" height="256" fill="#1d2a3c"/>',
};
