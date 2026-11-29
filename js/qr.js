/**
 * qr.js - Generador QR ISO/IEC 18004 ligero sin dependencias externas (Byte mode, ECC L/M)
 * Genera SVG limpio y nítido para mostrar en pantalla o descargar.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecCount) {
  let poly = [1];
  for (let i = 0; i < ecCount; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEC(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Array(data.length + ecCount).fill(0);
  for (let i = 0; i < data.length; i++) res[i] = data[i];
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

// Tablas ECC Level M (versiones 1..6): [totalDataCodewords, ecPerBlock, blocks]
const VERSION_INFO_M = {
  1: { size: 21, dataBytes: 16, ecPerBlock: 10, blocks: 1, align: [] },
  2: { size: 25, dataBytes: 28, ecPerBlock: 16, blocks: 1, align: [6, 18] },
  3: { size: 29, dataBytes: 44, ecPerBlock: 26, blocks: 1, align: [6, 22] },
  4: { size: 33, dataBytes: 64, ecPerBlock: 18, blocks: 2, align: [6, 26] },
  5: { size: 37, dataBytes: 86, ecPerBlock: 24, blocks: 2, align: [6, 30] },
  6: { size: 41, dataBytes: 108, ecPerBlock: 16, blocks: 4, align: [6, 34] }
};

function encodeByteData(text) {
  const bytes = new TextEncoder().encode(String(text || ''));
  let version = 1;
  while (version <= 6) {
    const cap = VERSION_INFO_M[version].dataBytes;
    // 4 bits modo (0100) + 8 bits longitud + 8*N bits datos <= cap*8
    if (4 + 8 + bytes.length * 8 <= cap * 8) break;
    version++;
  }
  if (version > 6) {
    throw new Error('Texto demasiado largo para el generador QR compacto.');
  }

  const info = VERSION_INFO_M[version];
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4); // Modo Byte
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const totalBits = info.dataBytes * 8;
  const terminator = Math.min(4, totalBits - bits.length);
  for (let i = 0; i < terminator; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    data.push(byte);
  }
  const pads = [0xec, 0x11];
  let padIdx = 0;
  while (data.length < info.dataBytes) {
    data.push(pads[padIdx % 2]);
    padIdx++;
  }

  // Dividir en bloques y calcular ECC
  const blockSize = Math.floor(info.dataBytes / info.blocks);
  const dataBlocks = [];
  const ecBlocks = [];
  for (let b = 0; b < info.blocks; b++) {
    const slice = data.slice(b * blockSize, (b + 1) * blockSize);
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEC(slice, info.ecPerBlock));
  }

  const finalBytes = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < info.blocks; b++) finalBytes.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < info.ecPerBlock; i++) {
    for (let b = 0; b < info.blocks; b++) finalBytes.push(ecBlocks[b][i]);
  }

  return { version, info, codewords: finalBytes };
}

function crearMatrizQR(text) {
  const { info, codewords } = encodeByteData(text);
  const n = info.size;
  const grid = Array.from({ length: n }, () => new Int8Array(n).fill(-1));
  const reserved = Array.from({ length: n }, () => new Uint8Array(n));

  const setModule = (r, c, val, isFunc = true) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    grid[r][c] = val ? 1 : 0;
    if (isFunc) reserved[r][c] = 1;
  };

  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inBorder = dr === -1 || dr === 7 || dc === -1 || dc === 7;
        const isDark = !inBorder && (
          dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
          (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
        );
        setModule(r, c, isDark, true);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    const dark = i % 2 === 0;
    if (!reserved[6][i]) setModule(6, i, dark, true);
    if (!reserved[i][6]) setModule(i, 6, dark, true);
  }

  // Alignment patterns (para versiones >= 2)
  if (info.align.length >= 2) {
    const coords = info.align;
    for (const rCenter of coords) {
      for (const cCenter of coords) {
        if (reserved[rCenter][cCenter]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setModule(rCenter + dr, cCenter + dc, dark, true);
          }
        }
      }
    }
  }

  // Dark module y reserva de bits de formato
  setModule(n - 8, 8, 1, true);
  for (let i = 0; i < 9; i++) {
    if (!reserved[8][i]) reserved[8][i] = 1;
    if (!reserved[i][8]) reserved[i][8] = 1;
  }
  for (let i = 0; i < 8; i++) {
    if (!reserved[8][n - 1 - i]) reserved[8][n - 1 - i] = 1;
    if (!reserved[n - 1 - i][8]) reserved[n - 1 - i][8] = 1;
  }

  // Colocar bits de datos en zigzag
  const allBits = [];
  for (const byte of codewords) {
    for (let i = 7; i >= 0; i--) allBits.push((byte >> i) & 1);
  }

  let bitIdx = 0;
  let dirUp = true;
  for (let col = n - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < n; step++) {
      const r = dirUp ? n - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (reserved[r][c]) continue;
        const bit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
        grid[r][c] = bit;
      }
    }
    dirUp = !dirUp;
  }

  // Evaluar máscaras (0..7) y aplicar la mejor
  const maskFns = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  ];

  // Usamos máscara 0..7 evaluando penalización simple por balance y corridas
  let bestMask = 0;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    const fn = maskFns[m];
    let darkCount = 0;
    let penalty = 0;
    for (let r = 0; r < n; r++) {
      let runLen = 1;
      let prev = -1;
      for (let c = 0; c < n; c++) {
        const val = reserved[r][c] ? grid[r][c] : (grid[r][c] ^ (fn(r, c) ? 1 : 0));
        if (val) darkCount++;
        if (val === prev) {
          runLen++;
          if (runLen === 5) penalty += 3;
          else if (runLen > 5) penalty += 1;
        } else {
          prev = val;
          runLen = 1;
        }
      }
    }
    const ratio = Math.abs((darkCount * 100) / (n * n) - 50);
    penalty += Math.floor(ratio / 5) * 10;
    if (penalty < bestScore) {
      bestScore = penalty;
      bestMask = m;
    }
  }

  const maskFn = maskFns[bestMask];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!reserved[r][c] && maskFn(r, c)) {
        grid[r][c] ^= 1;
      }
    }
  }

  // Escribir bits de formato (ECC M = 00, máscara 3 bits, BCH(15,5) + 0x5412)
  const formatData = (0b00 << 3) | bestMask;
  let rem = formatData << 10;
  const bchGen = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= bchGen << (i - 10);
  }
  const formatBits = ((formatData << 10) | rem) ^ 0x5412;

  for (let i = 0; i < 15; i++) {
    const bit = (formatBits >> i) & 1;
    // Copia 1
    if (i < 6) setModule(8, i, bit, true);
    else if (i === 6) setModule(8, 7, bit, true);
    else if (i === 7) setModule(8, 8, bit, true);
    else if (i === 8) setModule(7, 8, bit, true);
    else setModule(14 - i, 8, bit, true);

    // Copia 2
    if (i < 8) setModule(n - 1 - i, 8, bit, true);
    else setModule(8, n - 15 + i, bit, true);
  }

  return grid;
}

export function generarQRSvg(texto, { size = 240, margin = 4, fg = '#0f1217', bg = '#ffffff' } = {}) {
  const grid = crearMatrizQR(texto);
  const n = grid.length;
  const total = n + margin * 2;
  let paths = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r][c] === 1) {
        paths += `M${c + margin},${r + margin}h1v1h-1z`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="Código QR de reservas">` +
    `<rect width="100%" height="100%" fill="${bg}"/>` +
    `<path d="${paths}" fill="${fg}"/>` +
    `</svg>`;
}
