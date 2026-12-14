import { distance, type Point } from "./land";
export function calibrate(a: Point, b: Point, feet: number) {
  const pixels = distance(a, b);
  if (pixels < 2 || feet <= 0 || !Number.isFinite(feet))
    throw Error("Select two separate points and enter the known distance");
  return feet / pixels;
}
// Flood fill enclosed light regions. Retain only high-confidence axis-aligned rectangles.
export function detect(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  threshold = 175,
) {
  const blocked = new Uint8Array(w * h),
    stack = new Int32Array(w * h);
  for (let i = 0; i < blocked.length; i++)
    blocked[i] =
      rgba[4 * i] * 0.3 + rgba[4 * i + 1] * 0.59 + rgba[4 * i + 2] * 0.11 <
      threshold
        ? 1
        : 0;
  const rects = [];
  for (let i = 0; i < blocked.length; i++) {
    if (blocked[i]) continue;
    let x = w,
      y = h,
      r = 0,
      b = 0,
      n = 0,
      top = 0;
    stack[top++] = i;
    blocked[i] = 1;
    while (top) {
      const index = stack[--top],
        u = index % w,
        v = Math.floor(index / w);
      n++;
      x = Math.min(x, u);
      y = Math.min(y, v);
      r = Math.max(r, u);
      b = Math.max(b, v);
      for (const k of [index - 1, index + 1, index - w, index + w])
        if (
          k >= 0 &&
          k < w * h &&
          !blocked[k] &&
          (Math.abs(k - index) !== 1 || Math.floor(k / w) === v)
        ) {
          stack[top++] = k;
          blocked[k] = 1;
        }
    }
    const width = r - x + 1,
      height = b - y + 1;
    if (
      x &&
      y &&
      r < w - 1 &&
      b < h - 1 &&
      width >= 10 &&
      height >= 10 &&
      n > width * height * 0.88 &&
      n < w * h * 0.65
    )
      rects.push({ x, y, w: width, h: height });
    if (rects.length === 500) break;
  }
  return rects;
}
