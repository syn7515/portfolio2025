"use client"


interface BlogPostHeaderProps {
  title: string
  subtitle?: string
}

export default function BlogPostHeader({ title, subtitle }: BlogPostHeaderProps) {
  // The gap under the header stays short of the paper's top margin over the title (its top padding
  // in blog-post-layout.tsx), so the title sits nearer the text it heads than the paper's edge: by
  // eye, ink to ink, about three quarters of it. On the sheet that is 72px under the 100px margin
  // until 1200px, then this rises on that margin's ramp, to 100px under its 140px by 1500px (28px
  // over 300px = 9.333vw; intercept 72px - 112px = -2.5rem). Below the sheet it was already well
  // short of it. The space over the title is all the paper's padding; the header adds none.
  // The 640px step is written min-[640px] rather than sm: Tailwind emits the rem-based sm rules
  // after the px-based sheet and paper ones, so sm would override them.
  return (
    <header className="max-w-[var(--content-w)] mx-auto mb-14 min-[640px]:mb-20 sheet:mb-[72px] paper:mb-[clamp(4.5rem,calc(9.333vw_-_2.5rem),6.25rem)] text-center sm:text-left">
      {/* Title. 40px on the sheet (1024px up) — the display size, since that is where the case
          study becomes a sheet with a margin around it and the title is the only thing on it above
          the fold. Below the sheet it slides from 40px at 1024px down to 32px at 640px, then
          steps to the 26px phone size. From 640px the column and body copy are already the
          sheet's (560px, 15px), so a title well under 40 there read as undersized against them; the
          step lands at 640px because the rest of this header changes there too (spacing, the
          subtitle), and it keeps the ramp continuous into the sheet. Slope is 8px over 384px =
          2.0833vw; the intercept is 32px - 640px * 0.020833 = 18.667px. On the sheet the cap is 40
          on its type scale, ~42.7px (--text-px in globals.css), so the ramp carries on past 40px
          from 1024px and reaches it at ~1152px.

          On a phone it is 26px, a step under the home name's 32px (the h1 in app/page.tsx): the
          name heads the site as a book's title page does, and each case study opens under it as a
          chapter. Centred there, as the name is, with the text under it left-aligned, as a book
          sets its text under a centred chapter heading. From 640px it aligns left with the column
          and runs as large as the name or larger, since the name never has the page to itself.

          Tracking is -0.03em at every size: -1.2px at 40px, -0.78px at 26px, which is where the
          home name's flat -0.75px sits. A flat px value would read noticeably loose at the top of
          the ramp. It lives on the utility rather than the inline style only to keep the type
          settings in one place. The words open by 0.03em against it (1.2px at 40px), so the tight
          letters don't run them together.

          Weight 380 in light mode and 360 in dark (Crimson Pro is variable, 200–900). Dark stone on
          white reads thinner than the same stroke light on dark, so in light mode it is a step
          heavier; dark keeps the 360 it had. On the utility rather than the inline style so the
          dark variant can reach it.

          Leading 125% on a phone and 115% from 640px (2026-12-18 "약간 넓은 사이즈에서 블로그 포스트
          제목 행간이 약간 넓어 보이네"): at 32-42.7px a quarter of the size between the lines
          (40-53px) opened the two lines into two lines rather than one title. At 115% the first
          line's descenders still clear the second's ascenders. */}
      <h1
        className="!mt-0 !text-[26px] sm:!text-[clamp(32px,calc(2.0833vw_+_18.667px),calc(40*var(--text-px)))] !leading-[125%] sm:!leading-[115%] !tracking-[-0.03em] !font-[380] dark:!font-[360] !text-stone-700 dark:!text-zinc-200 !mb-0 whitespace-pre-line"
        style={{
          fontFamily: 'var(--font-crimson-pro), serif',
          wordSpacing: '0.03em',
          textWrap: 'balance',
        }}
      >
        {title}
      </h1>
      {/* Client and dates, under the title rather than over it: the title is what the reader came
          for, so it opens the page and this follows as the caption to it.

          Shown at every width. Phones used to go without it, as the home page's project list
          carried the same dates; that list shows titles alone on a phone now, so this is where a
          phone reader learns whose work it was and when. There it is centred under the title with
          it, at the body's phone weight, 400; 460 from 640px as before. */}
      {subtitle && (
        <p className="block !text-[calc(0.875*var(--text-rem))] !font-[400] sm:!font-[460] !leading-[165%] !tracking-normal !mt-3 !mb-0 !text-stone-500 dark:!text-zinc-400">
          {subtitle}
        </p>
      )}
    </header>
  )
}
