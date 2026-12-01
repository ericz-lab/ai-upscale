# AI Upscale (AI 高清放大)

Enlarge a picture 2x or 4x with your Space's picture model.

- **Part by part**: the picture is cut into overlapping squares, and the model redraws each. The parts are then aligned with the original, their colors are matched, and they are joined.
- **Fine or fast**: smaller parts for more detail, or the fewest calls. The number of calls is shown before you start, 24 at most.
- **For photos, illustrations, and text or screenshots.** Results have at most 64 megapixels and 16384 pixels a side.
- **The added detail is drawn by the model**, not recovered. Do not rely on it for evidence, faces or text.

Results open in a before and after slider that zooms up to 8x. Work goes on after the page is closed, and a retry runs only the unfinished parts. The page is in Chinese and English, with light and dark themes.

## Privacy

Enlarging sends the whole picture, in parts, to the picture model your Space uses. With the default codex runtime, that is OpenAI. Originals and results are saved in your Space.

## Models

The app's calls have these tags: `upscale` (`codex/intermediate`). Change their models in **Settings → Models**.

## Install

Install it from the app store in your Space, or run `space app install ai-upscale`. It needs a picture model (a codex runtime by default).

## Development

`bun test` runs the tests. See [AGENTS.md](AGENTS.md) for how it works.

MIT licensed.
