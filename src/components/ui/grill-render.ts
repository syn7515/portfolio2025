/* What AlphaGrill's two 3D cards share (grill-push-demo.tsx, grill-lift-demo.tsx): each is a render of the grill as an
   alpha video, with the live cook screen carried onto the display's glass. */

// A video, read whole into a blob once and shared by a card and its lightbox copy: Safari won't start an alpha HEVC from
// a host that doesn't serve ranges, and a blob says plainly when all of it is here.
const blobs = new Map<string, Promise<string>>();
export function videoBlob(url: string) {
  let p = blobs.get(url);
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      return r.blob().then((b) => URL.createObjectURL(b));
    });
    p.catch(() => blobs.delete(url));
    blobs.set(url, p);
  }
  return p;
}

// Alpha video: VP9 in WebM everywhere but WebKit (Safari, and every browser on iOS), which only shows HEVC's alpha.
// Chrome decodes VP9's alpha in software, so the size goes by the device pixels the stage covers, not the screen's
// density alone: the 60% render ("-1x", smallWidth px wide) unless that would be stretched more than a quarter. That
// puts phones and most cards on 60%, and the lightbox and large cards on dense screens on full size.
export function alphaVideoUrl(media: string, version: string, smallWidth: number, stagePx: number) {
  const ua = navigator.userAgent;
  const webkit = /iP(hone|ad|od)/.test(ua) || (/Safari/.test(ua) && !/Chrome|Chromium|Android/.test(ua));
  const small = stagePx <= smallWidth * 1.25;
  return `${media}${small ? "-1x" : ""}.${webkit ? "mp4" : "webm"}?v=${version}`;
}

// Whether the grill moves at all: not with reduced motion, and not for a reader asking for less data (the video is most
// of what a card weighs).
export function playsMotion() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !connection?.saveData;
}

// The cook screen's 600×1024 layout.
export const SCREEN_W = 600;
export const SCREEN_H = 1024;

// The transform that carries the 600×1024 screen onto a quad (px: top-left, top-right, bottom-right, bottom-left), the
// square-to-quad projection (Heckbert) scaled to the screen. Face-on, where it's a plain scale, as a 2D matrix.
export function screenTransform(q: number[]) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
  let g = 0, h = 0;
  if (Math.abs(sx) > 1e-3 || Math.abs(sy) > 1e-3) {
    const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2;
    const den = dx1 * dy2 - dx2 * dy1;
    g = (sx * dy2 - dx2 * sy) / den;
    h = (dx1 * sy - sx * dy1) / den;
  }
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
  const W = SCREEN_W, H = SCREEN_H;
  if (g === 0 && h === 0) return `matrix(${a / W}, ${d / W}, ${b / H}, ${e / H}, ${x0}, ${y0})`;
  return `matrix3d(${a / W}, ${d / W}, 0, ${g / W}, ${b / H}, ${e / H}, 0, ${h / H}, 0, 0, 1, 0, ${x0}, ${y0}, 0, 1)`;
}

// The sheen on the cover glass is a reflection: as the camera comes round to the right and up (degrees off the display's
// normal), it slides left and down.
export const glareShift = (az: number, el: number) => `translate(${(-az * 7).toFixed(1)}px, ${(el * 7).toFixed(1)}px)`;
