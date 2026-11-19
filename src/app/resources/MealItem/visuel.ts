// L'affichage visuel d'une recette : des tuiles avec photo ou dessin, pour comprendre d'un coup d'œil sans lire.
import { e } from '@navette-js/support';
import type { Recette } from '../../../services/recettes.ts';
import { iconeIngredient, iconeUstensile, normaliser, svg } from '../../icones.ts';

export type Image = { nom: string; url: string };
/** Donne la vraie photo (Wikipédia) d'un ingrédient ou d'un ustensile, ou null. */
export type Photo = (nom: string, genre: 'ingredient' | 'ustensile') => string | null;
const AUCUNE: Photo = () => null;

const vignette = (url: string, taille: number, rayon = '0.5rem') =>
    `<img src="${e(url)}" alt="" loading="lazy" referrerpolicy="no-referrer" style="height:${taille}px;width:${taille}px;object-fit:cover;border-radius:${rayon};background:#fff">`;

const COULEUR = { stock: '#16a34a', a_acheter: '#f59e0b', placard: '#9ca3af' } as const;
const LIBELLE = { stock: 'Dans ton stock', a_acheter: 'À acheter', placard: 'Placard' } as const;
const CADRE = 'border:1px solid color-mix(in srgb, currentColor 16%, transparent);background:color-mix(in srgb, currentColor 5%, transparent);border-radius:0.75rem;';

/** La photo d'un produit du catalogue qui correspond à cet ingrédient (le nom le plus long qui colle). */
export function imageDe(ingredient: string, images: Image[]): string | null {
    const n = normaliser(ingredient);
    const trouve = images.filter((i) => i.nom && (n.includes(i.nom) || i.nom.includes(n))).sort((a, b) => b.nom.length - a.nom.length)[0];
    return trouve?.url ?? null;
}

const grille = (taille: number, contenu: string) =>
    `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(${taille}px,1fr));gap:0.75rem">${contenu}</div>`;

/** Ce qu'on a toujours sous la main : on ne le signale jamais comme manquant. */
const ESSENTIELS = /couteau|planche|cuillere|fourchette|assiette|bol|saladier|couvert|spatule|verre|torchon|ciseaux/;

/** Vrai si l'outil est dans ton matériel (ou si c'est un essentiel), faux s'il te manque, null si tu n'as rien enregistré. */
export function possede(ustensile: string, materiel: string[]): boolean | null {
    if (materiel.length === 0) return null;
    const n = normaliser(ustensile);
    if (ESSENTIELS.test(n)) return true;
    const mots = motsCles(ustensile);
    return materiel.some((m) => { const nm = normaliser(m); return nm.includes(n) || n.includes(nm) || mots.some((mot) => nm.includes(mot.replace(/s$/, ''))); });
}

/** Ustensiles et matériel : un dessin par outil, et une pastille si tu l'as ou s'il te manque. */
export function tuilesUstensiles(ustensiles: string[], materiel: string[] = [], photo: Photo = AUCUNE): string {
    return grille(120, ustensiles.map((u) => {
        const a = possede(u, materiel);
        const etat = a === null ? '' : a
            ? `<span style="display:inline-flex;align-items:center;gap:0.25rem;font-size:0.65rem;color:#16a34a">${svg('check', 14)}Tu l'as</span>`
            : `<span style="display:inline-flex;align-items:center;gap:0.25rem;font-size:0.65rem;color:#f59e0b">${svg('triangle-alert', 14)}Il te manque</span>`;
        return `<div style="${CADRE}${a === false ? 'border-color:#f59e0b;' : ''}padding:0.75rem 0.5rem;display:flex;flex-direction:column;align-items:center;gap:0.4rem;text-align:center">`
            + (photo(u, 'ustensile') ? vignette(photo(u, 'ustensile')!, 72) : `<span style="opacity:.85">${svg(iconeUstensile(u), 34)}</span>`) + `<span style="font-size:0.8rem;line-height:1.2">${e(u.replace(/\s*\(.*?\)\s*/g, ' ').trim())}</span>${etat}</div>`;
    }).join(''));
}

/** Ingrédients : la photo du produit si on l'a, sinon un dessin ; la quantité en gros ; une couleur pour l'origine. */
export function tuilesIngredients(ingredients: Recette['ingredients'], images: Image[], photo: Photo = AUCUNE): string {
    return grille(150, ingredients.map((i) => {
        const vraie = (i.origine === 'stock' ? imageDe(i.nom, images) : null) ?? photo(i.nom, 'ingredient');
        const visuel = vraie
            ? vignette(vraie, 72)
            : `<span style="height:72px;width:72px;display:flex;align-items:center;justify-content:center;border-radius:0.5rem;color:${COULEUR[i.origine]};background:color-mix(in srgb, ${COULEUR[i.origine]} 14%, transparent)">${svg(iconeIngredient(i.nom), 34)}</span>`;
        return `<div style="${CADRE}border-top:3px solid ${COULEUR[i.origine]};padding:0.6rem;display:flex;flex-direction:column;align-items:center;gap:0.35rem;text-align:center">`
            + visuel
            + `<strong title="${e(i.quantite)}" style="font-size:1rem;line-height:1.15">${e(i.quantite.split(/[,(]/)[0].trim().slice(0, 24) || '—')}</strong>`
            + `<span style="font-size:0.8rem;line-height:1.2">${e(i.nom.replace(/\s*\(.*?\)\s*/g, ' ').trim())}</span>`
            + `<span style="font-size:0.65rem;text-transform:uppercase;letter-spacing:.04em;color:${COULEUR[i.origine]}">${LIBELLE[i.origine]}</span></div>`;
    }).join(''));
}

/** Les mots qui identifient un nom (au moins 4 lettres, sans les mots creux). */
function motsCles(nom: string): string[] {
    return normaliser(nom).replace(/\(.*?\)/g, ' ').split(/[^a-z]+/).filter((m) => m.length >= 4 && !['pour', 'dans', 'type', 'avec', 'sans', 'tres', 'fine', 'petit', 'petite', 'grand', 'grande', 'blanc', 'blanche'].includes(m));
}

const cite = (texte: string, nom: string) => motsCles(nom).some((m) => texte.includes(m.replace(/s$/, '')));

/** Ce dont parle une étape : les outils, les ingrédients (photo ou dessin) et la température, en petites pastilles. */
export function pastillesEtape(texte: string, recette: Recette, images: Image[], photo: Photo = AUCUNE): string {
    const n = normaliser(texte);
    const pastille = (contenu: string, fond = 'color-mix(in srgb, currentColor 8%, transparent)') =>
        `<span style="display:inline-flex;align-items:center;gap:0.4rem;padding:0.2rem 0.65rem 0.2rem 0.35rem;border-radius:999px;background:${fond};font-size:0.85rem">${contenu}</span>`;
    const outils = recette.ustensiles.filter((u) => cite(n, u)).slice(0, 4)
        .map((u) => pastille(`${photo(u, 'ustensile') ? vignette(photo(u, 'ustensile')!, 26, '0.35rem') : svg(iconeUstensile(u), 22)}${e(u.replace(/\s*\(.*?\)\s*/g, ' ').trim())}`));
    const aliments = recette.ingredients.filter((i) => cite(n, i.nom)).slice(0, 5).map((i) => {
        const vraie = (i.origine === 'stock' ? imageDe(i.nom, images) : null) ?? photo(i.nom, 'ingredient');
        const visuel = vraie ? vignette(vraie, 26, '0.35rem') : `<span style="color:${COULEUR[i.origine]}">${svg(iconeIngredient(i.nom), 22)}</span>`;
        return pastille(`${visuel}${e(i.nom.replace(/\s*\(.*?\)\s*/g, ' ').trim())}`);
    });
    const temperature = n.match(/(\d{2,3})\s*(?:°|degres)\s*c?/);
    const chaleur = temperature ? [pastille(`${svg('thermometer', 22)}<strong>${e(temperature[1])} °C</strong>`, 'color-mix(in srgb, #f59e0b 22%, transparent)')] : [];
    const toutes = [...chaleur, ...outils, ...aliments];
    return toutes.length ? `<div style="display:flex;flex-wrap:wrap;gap:0.5rem">${toutes.join('')}</div>` : '';
}
