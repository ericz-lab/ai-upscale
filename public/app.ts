import { breathe, canvas, crop, encode, fit, loadImage, place } from "./canvas.ts";
import { featherEdges, matchColors, upscaleTiles } from "./pixels.ts";
import { busy, button, h, type Job, render, start, submit, t } from "./shell.ts";

const MAX_PARTS = 24;
/** Larger canvases fail in common browsers. */
const MAX_OUTPUT = 64_000_000;
const MAX_SIDE = 16_384;
/** Above this a PNG gets too large to be handy. */
const MAX_PNG = 16_000_000;
/** Coarse enough for color and light, too coarse to bring the blur back. */
const COLOR_GRID = 24;

const strings = {
  en: {
    title: "AI Upscale", heading: "Larger, with real detail",
    intro: "Enlarge a picture 2x or 4x. The Space's picture model redraws it part by part, and the parts are matched to the original's position and colors, then joined.",
    tip: "The added detail is the model's own drawing, not recovered from the original. Do not rely on it for evidence, faces or text.",
    editTitle: "Choose how to enlarge", scale: "Size", quality: "Detail", content: "Picture type",
    fine: "Fine", fast: "Fast", fineHint: "Small parts: the most detail, more calls.", fastHint: "Large parts: the fewest calls, less new detail.",
    photo: "Photo", art: "Illustration", text: "Text or screenshot",
    size: "{w} × {h} → {W} × {H}", tooBig: "The result would be too large for a browser (64 megapixels, 16384 pixels a side at most).",
    capped: "The picture needs large parts to stay within {n} calls, so there will be less new detail.", go: "Enlarge",
  },
  zh: {
    title: "AI 高清放大", heading: "放大图片，补足细节",
    intro: "把图片放大到 2 倍或 4 倍。Space 的图像模型会逐块重绘，再按原图对齐位置、校正颜色，拼成一张图。",
    tip: "新增的细节是模型画出来的，不是从原图里恢复的。涉及证据、人脸或文字时，不要以它为准。",
    editTitle: "选择放大方式", scale: "倍数", quality: "细节", content: "图片类型",
    fine: "精细", fast: "快速", fineHint: "分块小，细节最多，调用次数也更多。", fastHint: "分块大，调用次数最少，新增细节也较少。",
    photo: "照片", art: "插画", text: "文字或截图",
    size: "{w} × {h} → {W} × {H}", tooBig: "放大后的图片太大，浏览器处理不了（最多 6400 万像素，每边最多 16384 像素）。",
    capped: "为了不超过 {n} 次调用，这张图的分块会比较大，新增细节会少一些。", go: "开始放大",
  },
};

type Quality = "fine" | "fast";

function edit(picture: HTMLCanvasElement, name: string) {
  const { width, height } = picture;
  const fits = (scale: number) => width * height * scale * scale <= MAX_OUTPUT && Math.max(width, height) * scale <= MAX_SIDE;
  let scale = fits(4) && Math.max(width, height) <= 1000 ? 4 : 2;
  let quality: Quality = "fine";
  let content = "photo";
  const plan = () => upscaleTiles(width, height, scale, quality, MAX_PARTS);

  const go = () => submit(async () => {
    const tiles = plan();
    const files: Record<string, Blob> = { original: await encode(picture, "image/png"), thumb: await encode(fit(picture, 360), "image/jpeg", 0.85) };
    for (const [i, tile] of tiles.entries()) {
      files[`image-${i}`] = await encode(crop(picture, tile).c, "image/jpeg", 0.95);
      await breathe();
    }
    return { file: name, width, height, params: { scale, quality, content }, tiles, files };
  });

  picture.className = "preview";
  return {
    stage: picture as HTMLElement,
    panel: () => {
      const group = <T extends string | number>(label: string, values: [T, string, boolean?][], now: T, set: (v: T) => void) => {
        const row = h("div", { className: "actions" }, ...values.map(([value, text, off]) => {
          const b = button(text, () => { set(value); render(); }, "", busy() || off);
          b.setAttribute("aria-pressed", String(now === value));
          return b;
        }));
        row.setAttribute("role", "group");
        row.setAttribute("aria-label", label);
        return h("div", {}, h("p", { className: "muted", textContent: label }), row);
      };
      const ok = fits(scale);
      const tiles = plan();
      const wanted = upscaleTiles(width, height, scale, quality, Infinity)[0]!.size;
      return [
        h("h2", { textContent: t("editTitle") }),
        group<number>(t("scale"), [[2, "2×", !fits(2)], [4, "4×", !fits(4)]], scale, (v) => { scale = v; }),
        group<Quality>(t("quality"), [["fine", t("fine")], ["fast", t("fast")]], quality, (v) => { quality = v; }),
        h("p", { className: "muted", textContent: t(`${quality}Hint`) }),
        group(t("content"), ["photo", "art", "text"].map((c): [string, string] => [c, t(c)]), content, (v) => { content = v; }),
        h("p", { textContent: t("size", { w: width, h: height, W: width * scale, H: height * scale }) }),
        ok ? h("p", { className: "muted", textContent: t("calls", { n: tiles.length }) }) : h("p", { className: "warn", textContent: t("tooBig") }),
        ok && tiles[0]!.size > wanted && h("p", { className: "muted", textContent: t("capped", { n: MAX_PARTS }) }),
        h("div", { className: "actions" }, button(t("go"), () => void go(), "primary", busy() || !ok)),
      ];
    },
  };
}

async function compose(job: Job) {
  const scale = Number(job.params.scale);
  const original = await loadImage(`api/jobs/${job.id}/files/original`);
  const { c, ctx } = canvas(job.width * scale, job.height * scale);
  ctx.drawImage(original, 0, 0, c.width, c.height);
  const before = (value: number, all: number[]) => Math.max(-1, ...all.filter((v) => v < value));
  const xs = job.parts.map((p) => p.x), ys = job.parts.map((p) => p.y);
  let drift = false;
  for (const part of job.parts) {
    const side = part.size * scale;
    const answer = await loadImage(`api/jobs/${job.id}/files/out-${part.idx}`);
    const placed = place(original, answer, part, side);
    if (placed.score < 0.8) drift = true;
    const small = canvas(COLOR_GRID, COLOR_GRID);
    // Through a middle size, so that each cell is an average and not a few picked pixels.
    const middle = canvas(COLOR_GRID * 8, COLOR_GRID * 8);
    const shrink = (src: HTMLCanvasElement) => {
      middle.ctx.drawImage(src, 0, 0, middle.c.width, middle.c.height);
      const d = middle.ctx.getImageData(0, 0, middle.c.width, middle.c.height).data;
      const out = small.ctx.createImageData(COLOR_GRID, COLOR_GRID).data;
      for (let y = 0; y < COLOR_GRID; y++) for (let x = 0; x < COLOR_GRID; x++) for (let k = 0; k < 3; k++) {
        let sum = 0;
        for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) sum += d[((y * 8 + j) * middle.c.width + x * 8 + i) * 4 + k]!;
        out[(y * COLOR_GRID + x) * 4 + k] = sum / 64;
      }
      return out;
    };
    const ref = shrink(crop(original, part, middle.c.width).c);
    const pixels = placed.ctx.getImageData(0, 0, side, side);
    matchColors(pixels.data, side, ref, shrink(placed.c), COLOR_GRID);
    // A part fades in over the width it shares with the part before it.
    const shared = (value: number, all: number[]) => { const p = before(value, all); return p < 0 ? 0 : Math.max(0, p + part.size - value) * scale; };
    featherEdges(pixels.data, side, shared(part.x, xs), shared(part.y, ys));
    placed.ctx.putImageData(pixels, 0, 0);
    ctx.drawImage(placed.c, part.x * scale, part.y * scale);
    placed.c.width = placed.c.height = 0;
    await breathe();
  }
  // The parts were drawn on white: the original's transparency goes back on top.
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(original, 0, 0, c.width, c.height);
  return { blob: c.width * c.height > MAX_PNG && !transparent(original) ? await encode(c, "image/jpeg", 0.95) : await encode(c, "image/png"), drift };
}

function transparent(img: HTMLImageElement): boolean {
  const { c, ctx } = canvas(Math.min(512, img.naturalWidth), Math.min(512, img.naturalHeight));
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return ctx.getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v < 255);
}

start({
  id: "ai-upscale", strings, edit, compose,
  facts: (job) => {
    const scale = Number(job.params.scale);
    return [t("size", { w: job.width, h: job.height, W: job.width * scale, H: job.height * scale }), `${scale}× · ${t(String(job.params.quality))} · ${t(String(job.params.content))}`];
  },
});
