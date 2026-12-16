/**
 * Iranian plate OCR utilities — normalize Platrix CRNN output to the canonical plate form.
 * Canonical: `12ب34567` (2 digits + letter + 3 digits + 2 region digits).
 */
import { prepCrnnGray, rgbToGray } from './crnnPrep.js';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

const LETTER_ALIASES = {
  آ: 'ا',
  أ: 'ا',
  إ: 'ا',
  ٱ: 'ا',
  الف: 'ا',
  ی: 'ی',
  ي: 'ی',
  ك: 'ک',
  ۀ: 'ه',
  ه: 'ه',
};

export function toAsciiDigits(value = '') {
  return String(value)
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

/**
 * Greedy CTC decode — matches Platrix reference.
 * @param {Float32Array|number[]} logits flat or nested T×(C+1)
 * @param {number} timeSteps
 * @param {number} classCount including blank
 * @param {string[]} labels
 */
export function ctcGreedyDecode(logits, timeSteps, classCount, labels) {
  const blank = labels.length;
  const ids = [];
  for (let t = 0; t < timeSteps; t += 1) {
    let best = 0;
    let bestScore = -Infinity;
    const offset = t * classCount;
    for (let c = 0; c < classCount; c += 1) {
      const score = logits[offset + c];
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    ids.push(best);
  }

  const out = [];
  let prev = -1;
  let confSum = 0;
  let confCount = 0;
  for (let t = 0; t < ids.length; t += 1) {
    const i = ids[t];
    if (i !== blank && i !== prev) {
      out.push(labels[i] ?? '');
      const offset = t * classCount;
      // softmax-ish confidence from max logit vs blank
      const maxLogit = logits[offset + i];
      confSum += 1 / (1 + Math.exp(-maxLogit));
      confCount += 1;
    }
    prev = i;
  }

  return {
    raw: out.join(''),
    confidence: confCount ? confSum / confCount : 0,
  };
}

/**
 * Parse OCR raw string into canonical plate parts when possible.
 * Accepts outputs like `12ب34567`, `۱۲ ب ۳۴۵ ۶۷`, `81و63813`.
 */
export function normalizeIranPlateOcr(raw = '') {
  let text = toAsciiDigits(raw)
    .replace(/ایران/gi, '')
    .replace(/IRAN/gi, '')
    .replace(/[\s\-_|./\\,:;]+/g, '');

  // Collapse multi-char letter aliases
  Object.entries(LETTER_ALIASES).forEach(([from, to]) => {
    if (from.length === 1) text = text.split(from).join(to);
  });

  // Extract: 2 digits, letter(s), 3 digits, 2 digits
  const match = text.match(/^(\d{2})([آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی]+)(\d{3})(\d{2})$/u);
  if (!match) {
    return { plate: '', valid: false, parts: null, raw: text };
  }

  let letter = match[2];
  if (letter === 'آ' || letter === 'الف') letter = 'ا';
  if (letter.length > 1) {
    // Prefer first known single letter
    const known = [...letter].find((ch) => 'ابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی'.includes(ch));
    letter = known || letter[0];
  }

  const plate = `${match[1]}${letter}${match[3]}${match[4]}`;
  return {
    plate,
    valid: true,
    parts: { series: match[1], letter, middle: match[3], region: match[4] },
    raw: text,
  };
}

/**
 * Letterbox RGB ImageData into 640×640 float CHW tensor /255.
 * Worker-safe (OffscreenCanvas only).
 */
export function letterboxRgbToYoloTensor(imageData, size = 640) {
  const { width: srcW, height: srcH, data } = imageData;
  const gain = Math.min(size / srcW, size / srcH);
  const newW = Math.round(srcW * gain);
  const newH = Math.round(srcH * gain);
  const padX = Math.floor((size - newW) / 2);
  const padY = Math.floor((size - newH) / 2);

  if (typeof OffscreenCanvas === 'undefined') {
    return { tensor: letterboxTensorJs(imageData, size, newW, newH, padX, padY), gain, padX, padY, srcW, srcH, size };
  }

  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(114,114,114)';
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const srcCanvas = new OffscreenCanvas(srcW, srcH);
  const sctx = srcCanvas.getContext('2d');
  sctx.putImageData(new ImageData(new Uint8ClampedArray(data), srcW, srcH), 0, 0);
  ctx.drawImage(srcCanvas, 0, 0, srcW, srcH, padX, padY, newW, newH);

  const out = ctx.getImageData(0, 0, size, size).data;
  const tensor = new Float32Array(1 * 3 * size * size);
  const plane = size * size;
  for (let i = 0; i < plane; i += 1) {
    tensor[i] = out[i * 4] / 255;
    tensor[plane + i] = out[i * 4 + 1] / 255;
    tensor[plane * 2 + i] = out[i * 4 + 2] / 255;
  }

  return { tensor, gain, padX, padY, srcW, srcH, size };
}

/** Canvas-free letterbox (bilinear) for workers without OffscreenCanvas (older Safari). */
function letterboxTensorJs({ width: srcW, height: srcH, data }, size, newW, newH, padX, padY) {
  const plane = size * size;
  const tensor = new Float32Array(3 * plane).fill(114 / 255);
  const sx = srcW / newW;
  const sy = srcH / newH;
  for (let y = 0; y < newH; y += 1) {
    const fy = Math.min(srcH - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const wy = fy - y0;
    for (let x = 0; x < newW; x += 1) {
      const fx = Math.min(srcW - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const wx = fx - x0;
      const out = (y + padY) * size + (x + padX);
      for (let c = 0; c < 3; c += 1) {
        const a = data[(y0 * srcW + x0) * 4 + c];
        const b = data[(y0 * srcW + x1) * 4 + c];
        const d = data[(y1 * srcW + x0) * 4 + c];
        const e = data[(y1 * srcW + x1) * 4 + c];
        const top = a + (b - a) * wx;
        const bottom = d + (e - d) * wx;
        tensor[c * plane + out] = (top + (bottom - top) * wy) / 255;
      }
    }
  }
  return tensor;
}

/** Copy a region of RGBA ImageData-like `{ data, width, height }` (no canvas needed). */
export function cropImageData({ data, width }, box) {
  const out = new Uint8ClampedArray(box.w * box.h * 4);
  for (let row = 0; row < box.h; row += 1) {
    const start = ((box.y + row) * width + box.x) * 4;
    out.set(data.subarray(start, start + box.w * 4), row * box.w * 4);
  }
  return { data: out, width: box.w, height: box.h };
}

/** 2×2 overlapping windows covering the frame; each spans `fraction` of each side (same as the server). */
export function tileWindows(width, height, fraction = 0.62) {
  const tw = Math.round(width * fraction);
  const th = Math.round(height * fraction);
  const xs = [0, width - tw];
  const ys = [0, height - th];
  return ys.flatMap((y) => xs.map((x) => ({ x, y, w: tw, h: th })));
}

const boxIou = (a, b) => {
  const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const inter = ix * iy;
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
};

/** Confidence-ordered NMS across scales/tiles. */
export function mergeBoxes(boxes, iouThreshold = 0.45) {
  const kept = [];
  for (const box of [...boxes].sort((a, b) => b.conf - a.conf)) {
    if (!kept.some((k) => boxIou(k, box) > iouThreshold)) kept.push(box);
  }
  return kept;
}

/**
 * Parse YOLO 1×5×N output → boxes in original image coords.
 */
export function parseYoloPlates(output, meta, { confThreshold = 0.25, iouThreshold = 0.45 } = {}) {
  const [, , n] = output.dims; // 1,5,N
  const data = output.data;
  const candidates = [];
  for (let i = 0; i < n; i += 1) {
    const cx = data[0 * n + i];
    const cy = data[1 * n + i];
    const w = data[2 * n + i];
    const h = data[3 * n + i];
    const conf = data[4 * n + i];
    if (conf < confThreshold) continue;
    candidates.push({ cx, cy, w, h, conf });
  }

  candidates.sort((a, b) => b.conf - a.conf);
  const kept = [];
  const iou = (a, b) => {
    const ax1 = a.cx - a.w / 2;
    const ay1 = a.cy - a.h / 2;
    const ax2 = a.cx + a.w / 2;
    const ay2 = a.cy + a.h / 2;
    const bx1 = b.cx - b.w / 2;
    const by1 = b.cy - b.h / 2;
    const bx2 = b.cx + b.w / 2;
    const by2 = b.cy + b.h / 2;
    const ix1 = Math.max(ax1, bx1);
    const iy1 = Math.max(ay1, by1);
    const ix2 = Math.min(ax2, bx2);
    const iy2 = Math.min(ay2, by2);
    const inter = Math.max(0, ix2 - ix1) * Math.max(0, iy2 - iy1);
    const uni = a.w * a.h + b.w * b.h - inter;
    return uni > 0 ? inter / uni : 0;
  };

  for (const box of candidates) {
    if (kept.some((k) => iou(k, box) > iouThreshold)) continue;
    kept.push(box);
  }

  return kept.map((box) => {
    const x1 = (box.cx - box.w / 2 - meta.padX) / meta.gain;
    const y1 = (box.cy - box.h / 2 - meta.padY) / meta.gain;
    const x2 = (box.cx + box.w / 2 - meta.padX) / meta.gain;
    const y2 = (box.cy + box.h / 2 - meta.padY) / meta.gain;
    return {
      x: Math.max(0, Math.floor(x1)),
      y: Math.max(0, Math.floor(y1)),
      w: Math.max(1, Math.floor(Math.min(meta.srcW, x2) - Math.max(0, x1))),
      h: Math.max(1, Math.floor(Math.min(meta.srcH, y2) - Math.max(0, y1))),
      conf: box.conf,
    };
  });
}

/**
 * Crop an ImageData region and apply the CRNN training transform (grayscale 128×32, 0..1).
 */
export function cropEnhanceToCrnnTensor(imageData, box) {
  const { width: srcW, height: srcH, data } = imageData;
  const x = Math.max(0, Math.min(srcW - 1, Math.floor(box.x)));
  const y = Math.max(0, Math.min(srcH - 1, Math.floor(box.y)));
  const w = Math.max(1, Math.min(srcW - x, Math.round(box.w)));
  const h = Math.max(1, Math.min(srcH - y, Math.round(box.h)));
  const gray = new Uint8Array(w * h);
  for (let row = 0; row < h; row += 1) {
    const line = rgbToGray(data.subarray(((y + row) * srcW + x) * 4, ((y + row) * srcW + x + w) * 4), w, 1);
    gray.set(line, row * w);
  }
  const tensor = prepCrnnGray({ data: gray, width: w, height: h }, 128, 32);
  return { tensor, cropBox: { x, y, w, h } };
}

/** Guided center crop when detector finds nothing — uses middle band (plate guide). */
export function guidedPlateBox(srcW, srcH) {
  const w = Math.floor(srcW * 0.78);
  const h = Math.floor(srcH * 0.22);
  return {
    x: Math.floor((srcW - w) / 2),
    y: Math.floor(srcH * 0.42),
    w,
    h,
    conf: 0,
  };
}
