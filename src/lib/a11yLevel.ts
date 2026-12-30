/**
 * Props for a level-2 heading (change log: «Section headings» – Prosjekter and Oppslagstavla card titles, Søk
 * sections). RN has no typed `aria-level`; react-native-web turns it into aria-level on the DOM node and the native
 * screen readers read the header role. The screen title stays the only level-1 header.
 *
 *     <Text {...HEADING_2}>Dugnad på Stampesletta</Text>
 */
export const HEADING_2 = { accessibilityRole: 'header', 'aria-level': 2 } as { accessibilityRole: 'header' };
