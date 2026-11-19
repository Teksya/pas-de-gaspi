/** Lit une liste stockée en JSON dans une colonne texte ; une valeur absente ou illisible donne une liste vide. */
export const liste = <T = any>(json: string | null): T[] => {
    try { return JSON.parse(json ?? '[]'); } catch { return []; }
};
