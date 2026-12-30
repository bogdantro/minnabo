# Official brand assets (use unchanged – never redraw)

The design marks every third-party logo/button as a dashed **official-asset slot** («Offisiell Vipps-knapp», «Offisielt merke»).
The real app must use the brand owner's own files there, unchanged (no new colours, radius, padding, font, effects or proportions).
**First choice: the real logos already in the repo.**
- Vipps: `src/components/VippsLogo.tsx` (`VippsIcon`, `VippsSmile`, `VippsWordmark`), `assets/Vipps_rgb_orange_pos.svg.webp`, `assets/vipps-rgb-oransje-neg.webp`, `assets/vipps…svg`, colour `colors.vipps`.
- MinNabo: `src/components/BrandMark.tsx`, `assets/logo-icon.png`, `assets/logo.png`.
Use them wherever a logo is needed. If Vipps MobilePay's official button file is put in this folder, it takes priority for the login button. Download from the sources below only for a logo that isn't in the repo or here.

| Slot in the design | Official asset to use | Where to get it |
|---|---|---|
| «Fortsett med Vipps» (Start, Logg inn, Logg inn – feil «Prøv igjen», Komponenter) | Vipps MobilePay's official login button, Norwegian, verb **Fortsett med Vipps** (or **Logg inn med Vipps**), orange Vipps version for Norway. Height 44 pt, full width, at least 24 pt padding each side of the text. | Vipps MobilePay brand book → Buttons (zip): https://brand.vippsmobilepay.com/document/61#/branding/online/buttons · Button generator: https://developer.vippsmobilepay.com/docs/buttons-and-widgets/buttons/ · Rules: https://developer.vippsmobilepay.com/docs/design-guidelines/buttons/ |
| Any Vipps logo or mark (if used next to «Bekreftet med Vipps») | Official orange Vipps logo/mark for Norway | Brand book; rules: https://developer.vippsmobilepay.com/docs/design-guidelines/logo-and-mark/ |
| MinNabo logo | The repo's own logo files (`logo-icon.png` etc.) | Already in the repo |

Rules from Vipps MobilePay: use only the buttons and logos they provide; don't alter font, colour, radius or padding; no hover effects, stroke or transparency;
only use the button to start a Vipps flow; don't make it smaller than other buttons. «Åpne Vipps igjen» is therefore a normal app button, not a Vipps button.
