# MinNabo 2027 – design system «Stille»

Calm, premium and minimal: warm light-grey canvas, white cards, ink-navy text, lime only as an accent,
thin line icons, short words, one obvious next step per screen. No gradients, no illustrations, no emoji.
Every value below comes from `screens/mn27.css` (the web source). `code/theme-2027.ts` has the same values as RN tokens.

## 1. Colours

| Token | Hex | Use |
|---|---|---|
| `ink` | `#0A1740` | All main text, primary buttons, dark highlight cards, selected chips, toggles on |
| `ink2` | `#2E3448` | Secondary body text (user content, descriptions) |
| `mute` | `#63687A` | Meta text, captions, inactive labels (≥ 4.5:1 on bg) |
| `soft` | `#9095A3` | **Decoration only** (dots, inactive tab icons). Never body text |
| `line` | `#E9E9E6` | Hairlines, input borders, white-button border |
| `line2` | `#F0F0EE` | Row dividers inside cards |
| `bg` | `#F6F6F3` | Screen background (warm light grey) |
| `card` | `#FFFFFF` | Cards, groups, sheets, inputs |
| `fill` | `#F0F0EC` | Neutral tiles (`.th`), secondary buttons, search fields in sheets |
| `fill2` | `#E8E8E3` | Disabled main button, progress tracks |
| `lime` | `#B8EE3C` | Accent: on navy surfaces, the + tab button, success checks, verified badge check, live dots |
| `limeD` / `limeT` | `#3B7300` / `#EEF6DF` | Lime text on white (e.g. «Hovedpartner» label) / lime tint |
| `blue` / `blueD` / `blueT` | `#0A74B4` / `#065C8F` / `#E6F1F8` | «Tilbyr hjelp» dot, links on hover |
| `red` | `#D92D20` | Badges (unread count), «Haster» dot, filled heart |
| `danger` / `dangerT` | `#B42318` / `#FBEDEB` | Destructive text/buttons, error text |
| `warn` / `warnT` | `#8A5300` / `#FBF1DE` | Warnings, «Venter» status |
| `ok` / `okT` | `#1F7A44` / `#E5F2E9` | «Godtatt», success status |
| Vipps | `#FF5B24` | Vipps button only |
| Scrim | `rgba(10,23,64,.36)` | Behind sheets |

Avatar tones (initials on muted backgrounds): a `#E3EAD9/#33461F`, b `#DCE6EE/#1F3C55`, c `#EEE3DA/#5A3A24`,
d `#E3E1EC/#37325A`, e `#EDE7D6/#4F4320`, f `#DBE8E4/#1E463D`, g `#EDDFE3/#5A2B39`, me = ink with lime letters.
Partner logo tiles use the same tone pairs (radius 16, Bricolage 700 initials) until real logos are uploaded.

Lime rules: lime is never a large light background except a few deliberate «stage» panels (intro page 2, login success,
Oppsett ferdig). Never lime text on white. At most one dark navy highlight card per screen.

## 2. Typography

Fonts: **Bricolage Grotesque** (display: big titles and big numbers only) and **Figtree** (everything else).
RN: `@expo-google-fonts/bricolage-grotesque` 500/600/700, `@expo-google-fonts/figtree` 400/500/600/700.

| Style | Font | Size / line height | Letter spacing | Use |
|---|---|---|---|---|
| Hero (intro, login, onboarding) | Bricolage 700 | 35 / 1.03 (33 in Oppsett) | -0.04em | Story/stage screens |
| `t-h1` / `.hdr h1` | Bricolage 700 | 32 / 1.06 | -0.035em | Screen title on root tabs and big headers |
| `t-h2` | Bricolage 700 | 24 / 1.12 | -0.03em | Sheet titles, card headlines |
| `t-num` | Bricolage 700 | per use | -0.035em, tabular | Prices, stats, big numbers |
| `t-h3` | Figtree 600 | 18 / 1.25 | -0.015em | Small headers |
| `.sec h2` | Figtree 600 | 19 / 1.2 | -0.02em | Section headers («Nye i nærheten») |
| `t-title` / list title | Figtree 600 | 16 / 1.3 | -0.01em | Row and card titles |
| `t-body` | Figtree 400 | 15.5 / 1.5 | -0.005em | Body text |
| `t-small` / meta | Figtree 400 | 14 / 1.4 (13–13.5 meta) | – | Meta lines in `mute` |
| `t-cap` | Figtree 500 | 12.5 / 1.35 | – | Captions, notes |
| Buttons | Figtree 600 | 16 (16.5 large, 14.5 small) | -0.01em | |
| Tab bar labels | Figtree 500 | 11 | – | |

No ALL CAPS except the tiny date blocks (LØR / 26). Body copy is Norwegian bokmål, exactly as in the files.

## 3. Spacing, radius, size

- Side margin 20. Spacing scale 4 / 8 / 12 / 16 / 24 / 32. About 30 between sections.
- Radius: 12 (`r-s`), 16 (`r`, inputs, inner boxes), 22 (`r-l`, cards/groups), 28 (`r-xl`), 32 (sheets, stage panels),
  999 (pills, buttons, chips), 50% (avatars, icon buttons).
- Touch targets ≥ 44 × 44. Main buttons 52 (56 large), small 44, chips 40, icon buttons 44, rows ≥ 56.
- Phone frame in the files: 390 × 844 (iPhone 14/15). Status-bar area ≈ 54 at the top; bottom safe area ≈ 34.

## 4. Shadows (soft, navy-tinted)

- `sh-1` `0 1px 2px rgba(10,23,64,.05)` – cards, groups, white icon buttons
- `sh-2` `0 1px 2px rgba(10,23,64,.04), 0 8px 24px -6px rgba(10,23,64,.10)` – floating search, map labels
- `sh-3` `0 2px 6px rgba(10,23,64,.06), 0 24px 48px -12px rgba(10,23,64,.22)` – sheets, toasts
- Tab bar: `0 0 0 1px rgba(10,23,64,.04), 0 12px 32px -8px rgba(10,23,64,.20)` + blur 20
- Android: map to `elevation` 1 / 4 / 12.

## 5. Motion

- Easing `ease` = cubic-bezier(.2,.8,.2,1); `spring` = cubic-bezier(.3,1.35,.5,1) (pops, toggles, toasts).
- Screen content enters with fade-up 16 px (`fadeUp`, ~.4–.6 s, staggered .08–.45 s). Wizard steps slide left/right (`slideL`/`slideR`, .4 s).
- Sheets slide up .38 s; scrim fades .25 s; toast springs in .35 s and auto-hides after ~2.4–2.6 s (with «Angre» where relevant).
- Intro story: auto-advance 6.5 s per page, progress bars fill linearly, track slides .55 s, drag follows the finger (rubber-band at the ends).
- Respect reduced motion: no auto-advance, no entrance animation.
- RN: `react-native-reanimated` (entering/layout animations, springs).

## 6. Icons

All 121 icons are in `icons/<name>.svg` (24 × 24, stroke 1.7, round caps; `check` 2.6). Use them 1:1 with
`react-native-svg` (`currentColor` = text colour) instead of Lucide where the shape differs. Size 20–22 in rows,
18 in small buttons, 16 inline. In the HTML they are `<i class="i i-NAME">`.
Category icons share the category slug (`snomaking`, `ved`, `flytting`, `montering`, `rengjoring`, `dyrepass`, `data`,
`transport`, `hage`, `maling`, `barnevakt`, `leksehjelp`, `handling`, `annet`, …).

## 7. Components (CSS class → RN component)

| CSS | Component | Spec |
|---|---|---|
| `.b.b-ink` / `.b-white` / `.b-fill` / `.b-vipps` / `.b-danger` / `.b-ghost` | `Button variant` | Pill, 52 high (56 `b-lg`, 44 `b-sm`), 24 side padding, gap 8 icon/text. White has 1 px `line` inset border. Disabled main button: `fill2` bg + `mute` text (still tappable to show the validation message) |
| `.ib` (+ `.card` white with `sh-1`, `.fill`) | `IconButton` | 44 circle, icon centred (no padding!) |
| `.card` / `.card.dark` | `Card` | White, radius 22, padding 18, `sh-1`; dark = ink bg, white text |
| `.group` + `.r` | `ListGroup` + `Row` | White radius 22 card; rows min 56, padding 12/18, gap 14, divider `line2` between rows; leading `.th` tile 40 or icon, trailing chevron/value/toggle |
| `.li` + `.li-link` | `ListingRow` | Whole-row link (stretched), inner buttons above it |
| `.th` | `Tile` | 48 (40 in rows) square, radius 14, `fill` bg, ink icon. Never coloured |
| `.av` + `.vb` | `Avatar` + `VerifiedBadge` | 40 default (28–76 variants), tone bg, 2 px white ring in stacks (-6 overlap); badge 18 ink with lime check |
| `.tag` (`.need` `.offer` `.urgent` `.ok` `.warn`) | `StatusTag` | 7 px dot + 13/500 `mute` text. Need = `#66A80F` dot, offer = blue, urgent = red, ok = ok green, warn = `#D08700` |
| `.pill` (+ variants) | `Pill` | 26 high, radius 13, 12.5/600; max one per card |
| `.chip` / `.chip.on` | `Chip` | 40 high, white with `line` border; selected = ink bg, white text |
| `.seg` | `Segmented` | `fill` track, 4 padding, selected white thumb with `sh-1` |
| `.tabs` | `Tabs` | Underline tabs, gap 26 |
| `.search` | `SearchField` | 52 high, radius 26, white, `sh-2`, leading search icon, trailing filter icon |
| `.tabbar` | `TabBar` | Floating capsule: left/right 14, bottom 24, height 70, radius 35, white 97 % + blur. Tabs **Hjem · Fellesskap · [+] · Meldinger · Meg**; + = 48 ink circle with lime plus; badge on Meldinger. Youth: **Oppdrag · Fellesskap · [+ Tilby hjelp] · Meldinger · Meg** |
| `.navbar` | `NavBar` | Back icon button, centred 16/600 title, optional right icon button |
| `.hdr` | `LargeHeader` | Root-tab title 32 Bricolage, left aligned |
| `.actionbar` | `ActionBar` | Sticky bottom bar, white 96 % + blur, top hairline, padding 12/20/30, ONE main ink button (+ price/info on the left) |
| `.sheet` + `.scrim` + `.grab` + `.sheet-h` | `Sheet` (@gorhom/bottom-sheet) | Floating: 8 from the edges, radius 32, padding 8/20/26, grab 36 × 5, title row with close icon button |
| `.toast` | `Toast` | Ink, radius 18, white 14.5 text, icon left, optional «Angre» action, above the tab bar (bottom 108) |
| `.tgl` | `Switch` | 52 × 32, off `#D9D9D4`, on ink, white knob 26 (spring) |
| `.rad` / `.chk` | `Radio` / `Checkbox` | 24; radio on = 7 px ink ring; checkbox on = ink with white check |
| `.inp` | `TextField` | 56 high, radius 16, white, `line` inset border; error = danger border + message with alert icon |
| `.paynote` | `PaymentNote` | Shield icon + 13 `mute` text: «Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.» Once per screen near prices/offers/agreements |
| `.sec` | `SectionHeader` | 19/600 title + right link «Se alle ›» (14/500 mute) |
| `.empty` | `EmptyState` | Centred tile, title, one line, one action |
| Story frame (Main) | `StoryPager` | 3 progress bars (3 high, 6 gap), stage panel radius 32 height 400, hero title + one line, fixed CTA area |
| Stage panel (LoggInn, Oppsett, Suspendert) | `Stage` | Rounded 32 panel at the top (navy / lime / paper `#ECEDE7`) showing a live visual made of real UI parts |
| Partner cards (Fellesskap, Partnere) | `PartnerCard` (main) / `HeroCard` / `SupporterRow` | Logo tile 52 radius 16, name 16.5/600, «✓ Hovedpartner» in `limeD`, navy offer box with lime gift circle, footer thanks + «Se bedriften» |

## 8. Photos

Listing cards and detail pages support photos. In the HTML a grey box with `data-picture-slot` and the text «Bilde»
marks where a photo goes (radius as drawn, `object-fit: cover`). Rules:
- Listing with photos: thumbnail 72 × 72 (radius 16) in rows, 132 high in cards, gallery grid on detail pages with a «1/3» counter.
- Listing without photos: the neutral category tile (`.th`) – never an empty grey box.
- Profile portfolio: 150 × 150 tiles with a caption. Chat: image bubbles with time overlay.

## 9. Writing rules (less text)

- Screen title ≤ 4 words, at most one helper line (≤ 70 chars). No UI paragraph longer than 2 lines.
- Explanations go behind an ⓘ button or «Les mer» row that opens a sheet. Max one note box per screen.
- Lists show 3–4 items then «Se alle». Button labels ≤ 3 words.
- Friendly, plain bokmål, exactly as written in the files.

## 10. States (see `Tilstander.dc.html`)

Every data screen has: loading (skeleton rows in the same layout), empty (tile + one line + one action),
error («Noe gikk galt» + «Prøv igjen»), offline banner («Uten nett» → «Tilkoblet igjen»), and success toasts.
Many files expose a `tilstand` tweak to preview these.
