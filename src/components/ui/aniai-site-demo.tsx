import LivePrototype from "./live-prototype";

/* The Aniai website, live on the card, always in English, from its copy in public/prototypes/aniai-home
   (scripts/sync-aniai-site.sh). Each page scales its composition whole into the card's 16:9 and draws no frame around it.

   hero        aniai-site.html: the home page's ASCII kitchen (1440×810), the glyphs brightening under the pointer
   contact     aniai-site.html: the product page (1024×576), the grill turning into place, then Contact sales filled in
               and sent, and the kitchen ticket printed for it
   responsive  aniai-responsive.html: the product page in a desktop window and on a phone, scrolled together
   press       aniai-site.html: the press admin (1280×720), an article added and previewed as the company page's card */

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
    />
  );
}
