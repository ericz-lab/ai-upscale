import { HttpError, type Kind } from "./jobs.ts";

export const CONTENT = ["photo", "art", "text"] as const;

const ADVICE: Record<string, string> = {
  photo: "It is a photograph. Bring out natural detail such as skin, hair, fabric, leaves and stone, with real film-like texture. Keep every face exactly as it is: the same person, expression, age and features. No plastic smoothing.",
  art: "It is an illustration, anime or other drawn art. Keep the artist's style: crisp, clean lines and even color areas, with no photographic texture.",
  text: "It is a screenshot, document or graphic. Make the edges and letters sharp. Keep every letter, number and symbol exactly as it is; where one cannot be read, keep its shape and never guess another.",
};

export const kind: Kind = {
  tag: "upscale",
  maxParts: 24,
  inputs: ["image"],
  extras: [],
  params: (raw) => {
    if (raw.scale !== 2 && raw.scale !== 4) throw new HttpError(400, "bad_request", "scale is 2 or 4");
    if (raw.quality !== "fast" && raw.quality !== "fine") throw new HttpError(400, "bad_request", "quality is fast or fine");
    if (!CONTENT.includes(raw.content as never)) throw new HttpError(400, "bad_request", "content is photo, art or text");
    return { scale: raw.scale, quality: raw.quality, content: raw.content };
  },
  prompt: (job) => `img1 is a square part of a larger picture, enlarged and therefore soft. Draw the same part again as a sharp, clean, high-resolution picture. It is put back beside its neighbors, so everything must stay in place.

${ADVICE[String(job.params.content)]}

Remove blur, noise, blocky compression and jagged edges. Keep the same framing, and every object and edge at the same position and scale, with the same colors, brightness and contrast. Areas that are out of focus or plain stay so. Do not add, remove, move or complete anything, also at the borders, where things are cut off. Do not crop, zoom, shift, rotate or add a border. Return one square picture at the highest resolution you can.`,
};
