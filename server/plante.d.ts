export type Tache = 'eau' | 'soin' | 'engrais' | 'rempotage' | 'photo';
type Lire = (id: string) => any;
export function plusJours(day: string, n: number): string;
export function joursEntre(a: string, b: string): number;
export function rythme(day: string, f?: number): number;
export function echeances(lire: Lire): { k: Tache; le: string }[];
export function report(day: string, f?: number): string;
export function rappel(lire: Lire, today: string, envoyes: string[]): { cles: string[]; texte: string } | null;
