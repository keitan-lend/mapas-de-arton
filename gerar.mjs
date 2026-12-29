// Gera imagens, documentos Adventure e o compêndio a partir do repositório artonMap.
// Uso: node gerar.mjs [pasta-do-artonMap] [--sem-contorno]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import * as acorn from 'acorn';
import { compilePack } from '@foundryvtt/foundryvtt-cli';

const args = process.argv.slice(2);
const SRC = args.find(a => !a.startsWith('--')) ?? 'artonMap';
const CONTORNO = !args.includes('--sem-contorno');
const MOD = 'mapas-de-arton';
const LEVEL = 'defaultLevel0000';
// sem isto o Foundry trata a cena como formato antigo e importa sem o fundo
const STATS = { coreVersion: '14.359' };
sharp.cache(false);

// ---------- leitura dos map.js (sem eval) ----------
function literal(n) {
  switch (n.type) {
    case 'ArrayExpression': return n.elements.map(literal);
    case 'ObjectExpression': return Object.fromEntries(n.properties.map(p => [p.key.name ?? p.key.value, literal(p.value)]));
    case 'Literal': return n.value;
    case 'TemplateLiteral': return n.quasis.map(q => q.value.cooked).join('');
    case 'UnaryExpression': return -literal(n.argument);
    case 'BinaryExpression': return literal(n.left) + literal(n.right);
    default: return null; // referências como defaultMarkerOptions
  }
}
function ler(arquivo, nome) {
  const ast = acorn.parse(fs.readFileSync(path.join(SRC, arquivo), 'utf8'), { ecmaVersion: 'latest' });
  for (const s of ast.body) for (const d of s.declarations ?? []) if (d.id.name === nome) return literal(d.init);
  throw new Error(`${nome} não encontrado em ${arquivo}`);
}

// ---------- utilidades ----------
const ALFA = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const id = chave => [...crypto.createHash('sha256').update(chave).digest().subarray(0, 16)].map(b => ALFA[b % 62]).join('');
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const dentro = ([x, y], pol) => {
  let r = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const [xi, yi] = pol[i], [xj, yj] = pol[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) r = !r;
  }
  return r;
};

// ---------- remonta a imagem completa a partir dos tiles (o gerador do artonMap numera as linhas de cima para baixo) ----------
async function montar(mapa) {
  const dir = path.join(SRC, 'map_tiles', mapa);
  const xml = fs.readFileSync(path.join(dir, 'tilemapresource.xml'), 'utf8');
  const W = Math.round(+xml.match(/maxx="([-\d.]+)"/)[1]);
  const H = Math.round(-xml.match(/miny="([-\d.]+)"/)[1]);
  const z = Math.max(...fs.readdirSync(dir).filter(f => /^\d+$/.test(f)).map(Number));
  const linhas = Math.ceil(H / 256), colunas = Math.ceil(W / 256);
  const partes = [];
  for (let x = 0; x < colunas; x++) for (let y = 0; y < linhas; y++) {
    const f = path.join(dir, String(z), String(x), `${y}.png`);
    if (fs.existsSync(f)) partes.push({ input: f, left: x * 256, top: y * 256 });
  }
  const CW = colunas * 256, CH = linhas * 256;
  // o composite devolve RGBA: usar o número real de canais ao reler o buffer
  const { data, info } = await sharp({ create: { width: CW, height: CH, channels: 3, background: '#000' } })
    .composite(partes).raw().toBuffer({ resolveWithObject: true });
  const buf = await sharp(data, { raw: info })
    .extract({ left: 0, top: 0, width: W, height: H }).removeAlpha().png().toBuffer();
  return { buf, W, H, px: 2 ** z };
}

// ---------- dados ----------
const CORRIGE = { 'Namalkha': 'Namalkah', 'Bielefelt': 'Bielefeld', 'Salistk': 'Salistick', 'Svallas': 'Svalas' };
const reinos = ler('map.js', 'kingdomsDef');
const MAPAS = [
  { nome: 'Arton', tiles: 'arton', js: 'map.js', km: 43 },
  { nome: 'Doherimm', tiles: 'doherimm', js: 'doherimm/doherimmMap.js', km: 20 },
  { nome: 'Tamu-ra', tiles: 'tamura', js: 'tamura/tamuraMap.js', km: 25 },
  { nome: 'Lamnor', tiles: 'lamnor', js: 'lamnor/lamnorMap.js', km: 55.55 },
  { nome: 'Moreania', tiles: 'moreania', js: 'moreania/moreaniaMap.js', km: 43.47 },
];

for (const d of ['assets/mapas', 'assets/thumbs', 'packs-src', 'packs']) {
  fs.rmSync(d, { recursive: true, force: true });
  fs.mkdirSync(d, { recursive: true });
}

const pasta = tipo => ({ _id: id(`pasta:${tipo}`), name: 'Mapas de Arton', type: tipo, folder: null, sorting: 'a', sort: 0, color: null });

async function aventura({ nome, grupo, imagem, W, H, pxPorUnidade, km, pins, ordem }) {
  const s = slug(nome), chave = `${grupo}:${s}`;
  const src = `modules/${MOD}/assets/mapas/${s}.webp`;
  await sharp(imagem).webp({ quality: 90 }).toFile(`assets/mapas/${s}.webp`);
  await sharp(imagem).resize(300, 100, { fit: 'cover' }).webp().toFile(`assets/thumbs/${s}.webp`);

  const jid = id(`diario:${chave}`);
  const pages = [], notes = [], usados = {};
  [...pins].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).forEach((p, i) => {
    const n = usados[p.name] = (usados[p.name] ?? 0) + 1;
    const pid = id(`pagina:${chave}:${p.name}:${n}`);
    const texto = (p.description?.trim() || 'Sem descrição.').split(/\n+/).map(t => `<p>${esc(t)}</p>`).join('');
    pages.push({ _id: pid, name: p.name, type: 'text', sort: (i + 1) * 100000,
      title: { show: true, level: 1 }, _stats: STATS, text: { format: 1, content: texto } });
    notes.push({ _id: id(`pin:${chave}:${p.name}:${n}`), entryId: jid, pageId: pid,
      x: Math.round(p.x), y: Math.round(p.y), text: p.name, iconSize: p.isCapital ? 48 : 32,
      texture: { src: p.isCapital ? 'icons/svg/city.svg' : 'icons/svg/village.svg' },
      fontSize: 24, textAnchor: 1, levels: [LEVEL] });
  });

  const cena = {
    _id: id(`cena:${chave}`), name: nome, folder: pasta('Scene')._id, sort: ordem * 100000,
    width: W, height: H, padding: 0, thumb: `modules/${MOD}/assets/thumbs/${s}.webp`,
    navigation: false, tokenVision: false, initialLevel: LEVEL,
    levels: [{ _id: LEVEL, name: 'Mapa', background: { src } }],
    grid: { type: 0, size: 100, distance: +(km * 100 / pxPorUnidade).toFixed(2), units: 'km' },
    environment: { globalLight: { enabled: true } },
    notes, _stats: STATS,
  };
  const aid = id(`aventura:${chave}`);
  const doc = {
    _id: aid, _key: `!adventures!${aid}`, name: nome, img: src, sort: ordem * 100000,
    caption: `${grupo}: ${nome}`,
    description: `<p>Mapa de ${esc(nome)} com ${pins.length} localidades.</p>`,
    folders: [pasta('Scene'), pasta('JournalEntry')],
    scenes: [cena], _stats: STATS,
    journal: pages.length ? [{ _id: jid, name: nome, folder: pasta('JournalEntry')._id, pages, _stats: STATS }] : [],
  };
  if (!pages.length) doc.folders = [pasta('Scene')];
  fs.writeFileSync(`packs-src/${s}.json`, JSON.stringify(doc, null, 2));
  console.log(`${nome.padEnd(36)} ${String(W).padStart(5)}x${String(H).padEnd(5)} ${pins.length} pins`);
}

let ordem = 0;
for (const m of MAPAS) {
  const { buf, W, H, px } = await montar(m.tiles);
  // CRS.Simple do Leaflet: pixel = coordenada * 2^zoom, com a latitude negativa para baixo
  const pins = ler(m.js, 'citiesDef').map(c => ({ ...c, x: c.coordinates[1] * px, y: -c.coordinates[0] * px }));
  for (const p of pins) if (p.x < 0 || p.y < 0 || p.x > W || p.y > H) console.warn('fora do mapa:', m.nome, p.name);
  await aventura({ nome: m.nome, grupo: 'Mapas', imagem: buf, W, H, pxPorUnidade: px, km: m.km, pins, ordem: ++ordem });
  if (m.nome !== 'Arton') continue;

  const semReino = new Set(pins);
  for (const r of reinos) {
    const nome = CORRIGE[r.name] ?? r.name;
    const pol = r.coordinates.map(([lat, lng]) => [lng * px, -lat * px]);
    const xs = pol.map(p => p[0]), ys = pol.map(p => p[1]);
    const M = 80;
    const left = Math.max(0, Math.floor(Math.min(...xs) - M)), top = Math.max(0, Math.floor(Math.min(...ys) - M));
    const w = Math.min(W, Math.ceil(Math.max(...xs) + M)) - left, h = Math.min(H, Math.ceil(Math.max(...ys) + M)) - top;
    // reinos pequenos são ampliados para os pins não se amontoarem
    const k = Math.min(3, Math.max(1, 2400 / Math.max(w, h)));
    const NW = Math.round(w * k), NH = Math.round(h * k);
    const local = ([x, y]) => [(x - left) * k, (y - top) * k];
    let img = await sharp(buf).extract({ left, top, width: w, height: h }).resize(NW, NH).png().toBuffer();
    if (CONTORNO) {
      const d = 'M' + pol.map(p => local(p).map(v => v.toFixed(1)).join(',')).join('L') + 'Z';
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${NW}" height="${NH}">
        <path fill="#000" fill-opacity="0.45" fill-rule="evenodd" d="M0,0H${NW}V${NH}H0Z ${d}"/>
        <path fill="none" stroke="#f2d675" stroke-width="6" stroke-linejoin="round" d="${d}"/></svg>`;
      img = await sharp(img).composite([{ input: Buffer.from(svg) }]).png().toBuffer();
    }
    const meus = pins.filter(p => dentro([p.x, p.y], pol));
    meus.forEach(p => semReino.delete(p));
    await aventura({ nome, grupo: 'Reinos', imagem: img, W: NW, H: NH, pxPorUnidade: px * k, km: m.km,
      pins: meus.map(p => { const [x, y] = local([p.x, p.y]); return { ...p, x, y }; }), ordem: ++ordem });
  }
  console.log(`(${semReino.size} locais fora de qualquer contorno ficam só no mapa de Arton)`);
}

await compilePack('packs-src', 'packs/mapas');
console.log('Compêndio gerado em packs/mapas');
