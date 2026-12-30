# Final 2027 design: CSS class → component

Source: `design/final-2027/source/mnx.css`, `Ny-Komponenter.html`, `Ny-Tilstander.html`, `DESIGN_SYSTEM.md`.
Everything is exported from `@/components/ui` (except `BottomNav`, `ToastHost`, `OfflineBanner`, mounted once).
Values live in `src/theme/theme.ts`; never hard-code them in a screen.

| Design class | Component | Key props / notes |
|---|---|---|
| `.xbtn` (ink) | `Button` (`variant="ink"`, default) | `size` `sm` 40 / `md` 50 / `lg` 56, `icon`, `iconRight`, `loading`, `disabled`, `inactive` (dim, still tappable), `block`. One line, never wraps; `sm` gets a 44 pt hitSlop |
| `.xbtn.ghost` | `Button variant="outline"` (alias `white`) | white + 1 px ink ring |
| `.xbtn.lime` / `.soft` / `.danger` / `.dline` / `.text` | `Button variant="lime" \| "fill" \| "danger" \| "dline" \| "text"` | `ghost` = transparent (no ring) |
| `.xib` | `IconButton` | `icon`, `accessibilityLabel` (required), `variant` `default` (ring) / `flat` / `ink` …, `dot` (red 9 px), `iconSize` 20; 40 box, 44 hitSlop |
| `.xchip` | `Chip` | `label`, `selected`, `count` (`.n`), `icon`, `small` (32); hitSlop 3 |
| `.xpill` | `Pill` | `tone` `lime green warn red sand ink blue white` (old names alias), `icon`, `onPhoto` (caps text scale 1.2) |
| `.xin` / `.xin.err` | `Input` / `Field` | `error` (1.5 red ring + `ErrorText`), focus = 2 px ink; minHeight 52, multiline min 96 |
| `.xsrch` | `SearchField` | `value`, `onChangeText`, `onClear?`, `onFilter?`, `onFocus/onBlur`, `testID` (✕ = `${testID}-clear`, «Tøm søket», 32/14). `returnKeyType="search"`, `clearButtonMode="never"` built in |
| `.xtabs` | `Tabs` | `tabs` (`{value,label,count?}`), `value`, `onChange`, `scrollable` (content width + horizontal scroll), `small`, `badges`. Equal widths by default |
| `.xseg` | `Segmented` | `options`, `value`, `onChange`, `tone` `ring` (default, full radius) / `fill`; text capped at 1.2 |
| `.xtab` | `BottomNav` (`src/components/BottomNav.tsx`) | Hjem · Fellesskap · «+» 56 ink · Meldinger (badge) · Meg (avatar). `NavFrame notch={false}` = plain youth bar. `NAV_OCCUPIED` = 61 |
| `.xsheet` | `Sheet` | `visible`, `onClose`, `title`, `kind` `info` (default, has ✕) / `menu` (no ✕: menus, pickers, confirms), `hideClose`, `footer`, `scroll`, `heightRatio` (max 0.88) |
| `.xopt` | `OptionRow` | `title`, `sub`, `icon`, `onPress`, `selected?` (shows a radio), `right`, `danger`, `last` |
| `.lu-opt` | `OptionCard` | selected = warm + 2 px ink ring |
| `.xconfirm` | `ConfirmSheet` (= `Dialog`) | `visible`, `onClose`, `title`, `body`, `confirmLabel`, `onConfirm`, `cancelLabel`, `loading`, `confirmVariant` (default `danger`), `actions`. `icon`/`tone` ignored |
| `.xtoast` | `toast.*` + `ToastHost` | `toast.success(text, { action: { label: 'Angre', onPress }, icon, bottom })`. Above the tab bar by default; `useToastOffset(px)` on screens with a fixed action bar; at the top while a sheet is open |
| `.xnote` | `Note`, `NoteBox`, `PaymentNote` | `PaymentNote short` → «Pris og betaling avtales direkte mellom dere.»; `divider` = top line + 24 margin |
| `.xempty` | `EmptyState` / `StateView` | `icon`, `title`, `body`, `actionLabel`/`onAction`, `secondaryLabel`/`onSecondary`. Title is NOT a header (the top bar is) |
| `.ts-err` | `ErrorState` | defaults «Noe gikk galt» / «Vi fikk ikke hentet innholdet. Det er ikke din feil.» + «Prøv igjen» |
| `.ts-ok` | `ConfirmationCard` | `title`, `body`, `primaryLabel`, `onPrimary`, `secondaryLabel`, `onSecondary` |
| `.ts-up` | `UpdatedLine` | `time`, `offline` |
| `.ts-off` | `OfflineBanner` (root) | ink strip under the top bar, lime «Prøv igjen» |
| `.sk` | `Skeleton`, `JobRowSkeleton`, `JobListSkeleton`, `RowGroupSkeleton` | lists announce «Laster» |
| `.xtop` | `SubHeader` | `title`, `onBack`, `close`, `right` / `actions` (ReactNode), `titleIsHeader` (default true: the title is the screen's only header), `line` |
| `.xsec` | `SectionHeader` | `title`, `subtitle`, `actionLabel` + `onAction` (underlined 600 14 link). Not a header role |
| `.lnk` | `TextLink` | ink, underlined |
| `.xav` | `Avatar` | `name`, `uri`, `size` (default 44); initials on sand |
| `.xcard` | `Card` | `tone` `white` (1 px ring) / `warm` / `fill` / `dark`, `lift` (shadow instead of ring), `size="hero"` (radius 24) |
| `.xjob` | `JobRow` | `title`, `meta`, `price`, `icon`, `photoUri`, `tags`, `saved`, `onToggleSave`, `saveLabel`, `onPress` (heart is a sibling, not nested) |
| `.xset` | `ListGroup` + `ListRow` | `ListGroup tone` `white` / `flat` / `page`; `ListRow icon title sub value chevron danger right` |
| Vipps button | `VippsButton` | `onPress`, `verb` `continue` / `login`, `loading`, `disabled`. 44 pt, radius 12, official wordmark; never for payment |
| `.i-*` | `Icon name` | 126 glyphs from `mnx-icons.css` (`icons2027.ts`, regenerate with `python scripts/gen-icons-2027.py`); `filled` picks `*-f`. One icon per meaning: `theme.meaningIcons` |

Touch targets: `hitSlopFor(width, height)` from the theme pads any control to 44 pt; chips use `CHIP_HIT_SLOP` (3).
