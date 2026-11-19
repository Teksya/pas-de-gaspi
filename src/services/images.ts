// De vraies photos pour les ingrédients et les ustensiles, gardées en base. Fournisseurs, dans l'ordre :
//  - TheMealDB (ingrédients, sans clé, près de 1 000 photos) ;
//  - Pexels (tout : ingrédients et ustensiles ; clé gratuite PEXELS_API_KEY) ;
// Wikipédia a été abandonné : ses photos étaient souvent hors sujet. Mieux vaut un dessin qu'une mauvaise photo.
// Seul le mot cherché (« carrots », « frying pan ») part sur Internet : rien de personnel.
import { db } from '../database.ts';
import { ingredientConnu, ingredientEnAnglais, ustensileEnAnglais } from './traduction.ts';

export type Genre = 'ingredient' | 'ustensile';
export type Demande = { nom: string; genre: Genre; /** nom anglais, quand Claude l'a donné */ en?: string };
type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const HOTES = ['www.themealdb.com', 'images.pexels.com'];
const LETTRE = 'a-zàâäçéèêëîïôöùûüœ';
const ADJECTIFS = new RegExp(`(?<![${LETTRE}])(antiadh[ée]sive?s?|pr[ée]chauff[ée]e?s?|[ée]lectrique|grande?s?|petite?s?|moyenne?s?|en fonte|en bois|en inox|en verre|de cuisine|type)(?![${LETTRE}])`, 'gi');

let appeler: Fetch = (url, init) => fetch(url, init);
/** Pour les tests : remplace l'accès à Internet. */
export function utiliserFetch(f: Fetch | null): void { appeler = f ?? ((url, init) => fetch(url, init)); }

const sans = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Les outils qu'on reconnaît : le mot cherché sur Wikipédia est alors précis (« planche » devient « planche à découper »). */
const OUTILS: [RegExp, string][] = [
    [/gratin/, 'plat à gratin'], [/planche/, 'planche à découper'], [/couteau/, 'couteau de cuisine'], [/poele/, 'poêle'], [/sauteuse/, 'sauteuse'],
    [/cocotte/, 'cocotte'], [/casserole/, 'casserole'], [/wok/, 'wok'], [/saladier/, 'saladier'], [/cuillere/, 'cuillère'], [/fouet/, 'fouet'],
    [/passoire/, 'passoire'], [/mixeur|blender/, 'mixeur'], [/robot/, 'robot de cuisine'], [/rape/, 'râpe'], [/econome|eplucheur/, 'économe'],
    [/balance/, 'balance de cuisine'], [/louche/, 'louche'], [/spatule/, 'spatule'], [/moule/, 'moule à gâteau'], [/plaque/, 'plaque de cuisson'],
    [/micro-?ondes/, 'four à micro-ondes'], [/four/, 'four'], [/verre doseur/, 'verre doseur'], [/bol/, 'bol'], [/assiette/, 'assiette'],
];

/** Le mot qu'on cherche : « 120 g de Jambon blanc (Fleury Michon) » devient « jambon blanc ». */
export function terme(nom: string, genre: Genre): string {
    if (genre === 'ustensile') { const outil = OUTILS.find(([motif]) => motif.test(sans(nom)))?.[1]; if (outil) return outil; }
    let t = nom.replace(/\(.*?\)/g, ' ').replace(/\d+([.,]\d+)?\s*(°\s*c|g|kg|ml|cl|l|cuill[a-zè]*|tranches?|pincées?|tours?)?/gi, ' ');
    t = t.split(/ et | ou |,| à | pour /i)[0];
    if (genre === 'ustensile') t = t.replace(ADJECTIFS, ' ');
    return t.replace(/\s+/g, ' ').trim().replace(/^(de |du |des |d')/i, '').split(' ').slice(0, 3).join(' ').toLowerCase();
}

export const cle = (d: Demande) => `${d.genre}:${sans(terme(d.nom, d.genre))}`;

/** Une adresse d'image n'est acceptée que si elle vient de Wikimedia et qu'il s'agit d'une photo. */
export function urlSure(url: unknown): string | null {
    if (typeof url !== 'string') return null;
    try {
        const u = new URL(url);
        return u.protocol === 'https:' && HOTES.includes(u.hostname) && /\.(jpe?g|png|webp)(\/|$)/i.test(u.pathname) ? u.href : null;
    } catch { return null; }
}

/** Un fournisseur demande de ralentir : on le laisse tranquille le temps qu'il faut au lieu d'insister. */
class Limite extends Error {
    secondes: number;
    nom: string;
    constructor(nom: string, secondes: number) { super(`${nom} limite les appels`); this.nom = nom; this.secondes = secondes; }
}
const pauses = new Map<string, number>();
/** Pour les tests : retire les pauses imposées par les fournisseurs. */
export function oublierLaLimite(): void { pauses.clear(); }
const enPause = (nom: string) => (pauses.get(nom) ?? 0) > Date.now();
const entete = { 'User-Agent': 'PasDeGaspi/1.0 (application personnelle)' };

async function lireJson(nom: string, adresse: string, init: RequestInit = {}): Promise<any> {
    const reponse = await appeler(adresse, { ...init, headers: { ...entete, ...(init.headers as Record<string, string> | undefined) }, signal: AbortSignal.timeout(10_000) });
    if (reponse.status === 429) throw new Limite(nom, Number(reponse.headers.get('retry-after')) || 60);
    if (!reponse.ok) throw new Error(`${nom} ${reponse.status}`);
    return reponse.json().catch(() => { throw new Limite(nom, 60); });
}

// --- TheMealDB : des photos d'ingrédients, sans clé ni limite gênante -------------------------------------------------
let listeMealDb: Promise<string[]> | null = null;
async function ingredientsMealDb(): Promise<string[]> {
    listeMealDb ??= lireJson('TheMealDB', 'https://www.themealdb.com/api/json/v1/1/list.php?i=list')
        .then((j) => (j.meals as { strIngredient: string }[]).map((m) => m.strIngredient)).catch((e) => { listeMealDb = null; throw e; });
    return listeMealDb;
}
/** Pour les tests : oublie la liste des ingrédients de TheMealDB. */
export function oublierLaListe(): void { listeMealDb = null; }

async function themealdb(d: Demande): Promise<string | null> {
    if (d.genre !== 'ingredient') return null;
    const anglais = d.en?.trim() || ingredientEnAnglais(d.nom);
    if (!anglais) return null;
    const nom = ingredientConnu(anglais, await ingredientsMealDb());
    return nom ? urlSure(`https://www.themealdb.com/images/ingredients/${encodeURIComponent(nom)}-small.png`) : null;
}

// --- Pexels : de belles photos de tout, avec une clé gratuite (pexels.com/api) --------------------------------------
async function pexels(d: Demande): Promise<string | null> {
    const cleApi = process.env.PEXELS_API_KEY?.trim();
    if (!cleApi) return null;
    const anglais = d.en?.trim() || (d.genre === 'ingredient' ? ingredientEnAnglais(d.nom) : ustensileEnAnglais(d.nom)) || terme(d.nom, d.genre);
    if (!anglais) return null;
    const requete = d.genre === 'ustensile' ? `${anglais} kitchen` : `${anglais} ingredient`;
    const j = await lireJson('Pexels', `https://api.pexels.com/v1/search?query=${encodeURIComponent(requete)}&per_page=3&orientation=square&size=small`, { headers: { Authorization: cleApi } });
    for (const photo of j.photos ?? []) { const url = urlSure(photo.src?.medium ?? photo.src?.small); if (url) return url; }
    return null;
}

const FOURNISSEURS: { nom: string; chercher: (d: Demande) => Promise<string | null>; pour: Genre[] }[] = [
    { nom: 'TheMealDB', chercher: themealdb, pour: ['ingredient'] },
    { nom: 'Pexels', chercher: pexels, pour: ['ingredient', 'ustensile'] },
];

/** Essaie les fournisseurs un par un. Lance une erreur (rien n'est gardé) si l'un d'eux a refusé et qu'aucun autre n'a trouvé. */
export async function chercher(d: Demande): Promise<string | null> {
    if (!terme(d.nom, d.genre)) return null;
    let limite: Limite | null = null;
    for (const f of FOURNISSEURS.filter((x) => x.pour.includes(d.genre))) {
        if (enPause(f.nom)) { limite ??= new Limite(f.nom, 60); continue; }
        try {
            const url = await f.chercher(d);
            if (url) return url;
        } catch (erreur) {
            if (!(erreur instanceof Limite)) continue; // ce fournisseur est en panne : on passe au suivant
            pauses.set(f.nom, Date.now() + Math.min(erreur.secondes, 600) * 1000);
            limite ??= erreur;
        }
    }
    if (limite) throw limite;
    return null;
}

const MAINTENANT = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const SEMAINE_MS = 7 * 86_400_000;
let file: Promise<unknown> = Promise.resolve();
const enCours = new Set<string>();
let pause = 300; // on espace les appels : les fournisseurs refusent les rafales
export function reglerPause(ms: number): void { pause = ms; }

/** Les photos déjà connues (null : rien trouvé, undefined : pas encore cherché). */
export async function connues(demandes: Demande[]): Promise<Map<string, string | null>> {
    const cles = [...new Set(demandes.map(cle))];
    const lignes = cles.length ? await db('image_cache').whereIn('cle', cles) : [];
    return new Map(lignes.map((l: any) => [l.cle as string, (l.url as string | null) ?? null]));
}

/**
 * Renvoie les photos connues. Celles qui manquent sont cherchées une par une en arrière-plan ;
 * on attend au plus `attente` ms pour pouvoir les montrer tout de suite, sinon elles seront là au prochain affichage.
 */
export async function photos(demandes: Demande[], attente = 6000): Promise<(nom: string, genre: Genre) => string | null> {
    let connu = await connues(demandes);
    const manquantes = [...new Map(demandes.filter((d) => !connu.has(cle(d)) && sans(terme(d.nom, d.genre))).map((d) => [cle(d), d])).values()];
    if (manquantes.length) {
        const travail = Promise.all(manquantes.map((d) => remplir(d)));
        await Promise.race([travail, new Promise((fin) => setTimeout(fin, attente))]);
        connu = await connues(demandes);
    }
    return (nom, genre) => urlSure(connu.get(cle({ nom, genre })) ?? null);
}

function remplir(d: Demande): Promise<void> {
    const k = cle(d);
    if (enCours.has(k)) return file as Promise<void>;
    enCours.add(k);
    const travail = file.then(async () => {
        try {
            const url = await chercher(d);
            await db('image_cache').insert({ cle: k, url, fetched_at: MAINTENANT() }).onConflict('cle').merge();
        } catch { /* limité ou hors ligne : on réessaiera au prochain affichage */ }
        finally { enCours.delete(k); await new Promise((fin) => setTimeout(fin, pause)); }
    });
    file = travail;
    return travail as Promise<void>;
}

/** Les recherches sans résultat sont retentées au bout d'une semaine (la page Wikipédia a pu changer). */
export async function oublierLesVides(): Promise<void> {
    await db('image_cache').whereNull('url').where('fetched_at', '<', new Date(Date.now() - SEMAINE_MS).toISOString().slice(0, 19).replace('T', ' ')).delete();
}
