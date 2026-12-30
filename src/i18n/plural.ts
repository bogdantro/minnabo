/**
 * The one plural helper for counts shown in the app (change log «Plurals»): every count reads «1 kommentar» /
 * «3 kommentarer», never «kommentar(er)» or «1 kommentarer». Copy files import from here instead of keeping a copy.
 */

/** (1, 'kommentar', 'kommentarer') -> '1 kommentar'; (3, …) -> '3 kommentarer'. */
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The word alone, for copy that puts the number elsewhere: (1, 'ny', 'nye') -> 'ny'. */
export const pluralWord = (n: number, one: string, many: string) => (n === 1 ? one : many);
