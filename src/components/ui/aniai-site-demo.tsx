import LivePrototype from "./live-prototype";

/* The Aniai website, live on the card, always in English, from its copy in public/prototypes/aniai-home
   (scripts/sync-aniai-site.sh). Each page lays itself out again for the card's shape (16:9, 4:3 or square, as
   mobileAspect="1/1" makes it) and scales that whole into the card, with no frame drawn around it.

   hero        aniai-site.html: the home page's ASCII kitchen at a viewport of the card's shape, the glyphs brightening
               under the pointer
   contact     aniai-site.html: the product page at a laptop viewport of the card's shape (1312×738 at 16:9), the grill
               turning into place, then Contact sales filled in and sent, and the kitchen ticket printed for it
   responsive  aniai-responsive.html: the product page in a desktop window and on a phone, scrolled together; side by
               side at 16:9, the phone in front of the window's corner when narrower
   press       aniai-site.html: the press admin (1120×690) with the company page's Press in front of its corner; an
               article added in one lands at the top of the other, and the view eases in on both

   The cards' pages load with the cards in reach and, once the reader scrolls, one card at a time (loadAhead), not all
   with the post: that came to 11 frames and some 4.6MB at once (three product pages, the admin and the company page),
   with the product page's film at times fetched twice over, before any but the first card was in sight. */

export type AniaiSiteScene = "hero" | "contact" | "responsive" | "press";

const PAGES: Record<AniaiSiteScene, { src: string; title: string }> = {
  hero: { src: "/prototypes/aniai-site.html?embed&scene=hero", title: "Aniai home page" },
  contact: { src: "/prototypes/aniai-site.html?embed&scene=contact", title: "Aniai product page and its contact sales form" },
  responsive: { src: "/prototypes/aniai-responsive.html?embed", title: "Aniai product page on a desktop and on a phone" },
  press: { src: "/prototypes/aniai-site.html?embed&scene=press", title: "Aniai press admin" },
};

export default function AniaiSiteDemo({ scene }: { scene: AniaiSiteScene }) {
  const { src, title } = PAGES[scene];
  return (
    <LivePrototype
      src={src}
      scene={scene}
      title={title}
      frame={{ top: 0, left: 0, width: "100%", height: "100%" }}
      bare
      loadAhead="100% 0px"
    />
  );
}
