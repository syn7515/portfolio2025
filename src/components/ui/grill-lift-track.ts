/* The AlphaGrill cleaning card's render (grill-lift-demo.tsx): one still camera on the grill while the cook screen's area
   take plays (17s, confirmed at 3.58s and 10.18s), the lower griddle rising 280 mm to the Bottom
   position after the first and back down after the second, each over 3s from .25s after the press, eased
   cubic-bezier(0.45, 0, 0.35, 1). Written from the offline render's meta.json (the render itself, from the grill's CAD,
   stays out of the repository); render it again and this file is written again with it.

   frames: the video's, 30 fps, the whole take. rise, fall: the frames each move starts and ends on.
   quad: the display's lit area, corners top-left, top-right, bottom-right, bottom-left, each x then y as a fraction of
   the frame's width and height. view: the camera off the display's normal, in degrees, sideways (+ to the right) then up. */
export const GRILL_LIFT = {
  fps: 30,
  frames: 510,
  takeMs: 17000,
  rise: [115, 205],
  fall: [313, 403],
  // prettier-ignore
  quad: [.5831, .2491, .7027, .2528, .6991, .4178, .5817, .4123],
  view: [13.1, 10.03],
} as const;
