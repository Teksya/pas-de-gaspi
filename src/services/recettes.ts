// Menus de la semaine : on donne le stock à Claude Haiku, qui cherche de vraies recettes sur des sites de confiance.
import Anthropic from '@anthropic-ai/sdk';
import { db } from '../database.ts';
import { formater, joursRestants, sortir } from './stock.ts';

export const MODELE = 'claude-haiku-5-5';
/**
 * Seuls ces sites sont consultés, et seuls leurs liens sont affichés. Marmiton et CuisineAZ bloquent le robot d'Anthropic
 * (l'API refuse leur domaine) : on prend des sites de cuisine francophones qu'il peut lire.
 */
export const SITES_DE_CONFIANCE = ['750g.com', 'cuisine.journaldesfemmes.fr', 'jow.fr', 'chefsimon.com', 'lacuisinedegeraldine.fr', 'papillesetpupilles.fr', 'ricardocuisine.com'];

export type Demande = { jours: number; personnes: number; repas: 'midi' | 'soir' | 'midi et soir'; contraintes: string };
export type Ingredient = { nom: string; quantite: number; unite: string };
export type Repas = {
    moment: string; titre: string; url: string | null; source: string | null; duree_min: number | null;
    ingredients_du_stock: Ingredient[]; a_acheter: string[]; pourquoi: string; fait?: boolean;
};
export type Menu = { titre: string; jours: { jour: string; repas: Repas[] }[]; courses: string[]; conseils: string[] };

/** Des conseils courts, un par idée : une liste telle quelle, ou un paragraphe découpé en phrases. */
export function decouperConseils(brut: unknown): string[] {
    const morceaux = Array.isArray(brut) ? brut.map(String) : String(brut ?? '').split(/(?<=[.!?])\s+/);
    return morceaux.map((c) => c.replace(/\s+/g, ' ').trim().slice(0, 220)).filter((c) => c.length > 3).slice(0, 6);
}

/** Le stock tel que Claude le voit : un produit par ligne, avec ce qui périme en premier. */
export async function resumeDuStock(): Promise<{ texte: string; produits: number }> {
    const lignes = await db('stock_items').join('products', 'products.id', 'stock_items.product_id')
        .where('stock_items.quantity', '>', 0).groupBy('products.id')
        .select('products.name', 'products.brand', 'products.unit', 'products.allergens')
        .sum({ total: 'stock_items.quantity' }).min({ limite: 'stock_items.expires_on' })
        .orderByRaw('limite IS NULL, limite ASC');
    const texte = lignes.map((l: any) => {
        const jours = joursRestants(l.limite);
        const delai = jours === null ? '' : jours < 0 ? ` (périmé depuis ${-jours} j)` : jours === 0 ? " (périme aujourd'hui)" : ` (à consommer sous ${jours} j)`;
        return `- ${l.name}${l.brand ? ` (${l.brand})` : ''} : ${formater(Number(l.total), l.unit)}${delai}${l.allergens ? ` [allergènes : ${l.allergens}]` : ''}`;
    }).join('\n');
    return { texte, produits: lignes.length };
}

/** Les goûts de l'utilisateur : aliments et plats favoris ou à éviter (listes courtes, nettoyées, pour guider Claude). */
export async function preferences(): Promise<string> {
    const noms = async (table: string, colonne: string, valeur: string) =>
        [...new Set((await db(table).where('preference', valeur).orderBy('id', 'desc').limit(60).pluck(colonne)).map((n: unknown) => String(n).replace(/\s+/g, ' ').trim().slice(0, 80)).filter(Boolean))].slice(0, 30);
    const [aliments, plats, alimentsEvites, platsEvites] = await Promise.all([
        noms('products', 'name', 'favori'), noms('meal_items', 'titre', 'favori'), noms('products', 'name', 'evite'), noms('meal_items', 'titre', 'evite'),
    ]);
    return [
        aliments.length ? `Aliments qu'il aime : ${aliments.join(', ')}.` : '',
        plats.length ? `Plats ou recettes qu'il a aimés (inspire-toi du style, sans forcément les répéter) : ${plats.join(', ')}.` : '',
        alimentsEvites.length ? `Aliments qu'il veut éviter : ${alimentsEvites.join(', ')}.` : '',
        platsEvites.length ? `Plats qu'il n'a pas aimés (ne les repropose pas) : ${platsEvites.join(', ')}.` : '',
    ].filter(Boolean).join('\n');
}

/** Le matériel de cuisine que l'utilisateur possède (vide : on ne contraint pas Claude). */
export async function materiel(): Promise<string[]> {
    return ((await db('equipments').orderBy('category').orderBy('name').pluck('name')) as string[]).map((n) => n.replace(/\s+/g, ' ').trim().slice(0, 80)).filter(Boolean).slice(0, 80);
}

const REGLE_MATERIEL = "Ne propose que des recettes réalisables avec ce matériel (plus l'indispensable : couteau, planche, cuillères, assiettes). Si un outil manque, choisis une autre recette ou une alternative.";

export function consigne(demande: Demande, stock: string, gouts = '', ustensiles: string[] = []): { systeme: string; question: string } {
    const systeme = [
        'Tu es un assistant de cuisine anti-gaspi qui parle français.',
        `Cherche sur le web de VRAIES recettes, uniquement sur ces sites : ${SITES_DE_CONFIANCE.join(', ')}.`,
        "Donne pour chaque repas l'URL exacte de la page de la recette que tu as trouvée. N'invente jamais une URL : sans page trouvée, mets null.",
        ...(ustensiles.length ? [REGLE_MATERIEL] : []),
        'Utilise en priorité les produits qui périment le plus tôt, et répartis les quantités du stock sans dépasser ce qui est disponible.',
        'Dans "ingredients_du_stock", reprends EXACTEMENT le nom et l\'unité écrits dans la liste du stock.',
        'Réponds uniquement avec un objet JSON, sans texte autour, de cette forme :',
        '{"titre": string, "jours": [{"jour": string, "repas": [{"moment": "midi"|"soir", "titre": string, "url": string|null, "source": string|null, "duree_min": number|null,',
        '"ingredients_du_stock": [{"nom": string, "quantite": number, "unite": "g"|"ml"|"unité"}], "a_acheter": [string], "pourquoi": string}]}], "courses": [string], "conseils": [string]}',
        "Dans \"conseils\", donne 3 à 5 conseils très courts (une idée et une seule phrase de 140 caractères maximum chacun) : ce qu'il faut consommer vite, ce qu'on peut congeler, les astuces de cuisine.",
    ].join('\n');
    const question = [
        `Propose un menu pour ${demande.jours} jour${demande.jours > 1 ? 's' : ''}, ${demande.personnes} personne${demande.personnes > 1 ? 's' : ''}, ${demande.repas}.`,
        demande.contraintes ? `Contraintes : ${demande.contraintes}` : '',
        gouts ? `Mes goûts :\n${gouts}` : '',
        ustensiles.length ? `Mon matériel de cuisine : ${ustensiles.join(', ')}.` : '',
        'Mon stock :', stock,
    ].filter(Boolean).join('\n');
    return { systeme, question };
}

/** Un lien n'est affiché que s'il est en https et sur un site de confiance. */
export function lienSur(url: unknown): string | null {
    if (typeof url !== 'string') return null;
    try {
        const u = new URL(url);
        const ok = u.protocol === 'https:' && SITES_DE_CONFIANCE.some((site) => u.hostname === site || u.hostname.endsWith(`.${site}`));
        return ok ? u.href : null;
    } catch {
        return null;
    }
}

/** Extrait et nettoie le JSON de la réponse : on ne garde que ce qu'on sait afficher. */
export function lireMenu(texte: string): Menu {
    const debut = texte.indexOf('{');
    const fin = texte.lastIndexOf('}');
    if (debut < 0 || fin <= debut) throw new Error("La réponse ne contient pas de menu.");
    const brut = JSON.parse(texte.slice(debut, fin + 1));
    const chaine = (v: unknown, max = 300) => String(v ?? '').slice(0, max);
    const nombre = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
    if (!Array.isArray(brut.jours) || brut.jours.length === 0) throw new Error('Le menu est vide.');
    return {
        titre: chaine(brut.titre, 120) || 'Menu de la semaine',
        jours: brut.jours.slice(0, 14).map((j: any) => ({
            jour: chaine(j.jour, 40),
            repas: (Array.isArray(j.repas) ? j.repas : []).slice(0, 4).map((r: any): Repas => ({
                moment: chaine(r.moment, 20), titre: chaine(r.titre, 150), url: lienSur(r.url), source: r.source ? chaine(r.source, 40) : null,
                duree_min: nombre(r.duree_min) || null,
                ingredients_du_stock: (Array.isArray(r.ingredients_du_stock) ? r.ingredients_du_stock : []).slice(0, 20)
                    .map((i: any) => ({ nom: chaine(i.nom, 120), quantite: nombre(i.quantite), unite: chaine(i.unite, 10) })).filter((i: Ingredient) => i.nom && i.quantite > 0),
                a_acheter: (Array.isArray(r.a_acheter) ? r.a_acheter : []).slice(0, 20).map((a: unknown) => chaine(a, 100)),
                pourquoi: chaine(r.pourquoi, 300),
            })),
        })),
        courses: (Array.isArray(brut.courses) ? brut.courses : []).slice(0, 60).map((c: unknown) => chaine(c, 100)),
        conseils: decouperConseils(brut.conseils),
    };
}

/** Le client Anthropic. Une clé « sans espace de travail » a besoin de ANTHROPIC_WORKSPACE_ID (Console, Settings, Workspaces). */
export function clientAnthropic(): Anthropic {
    const espace = process.env.ANTHROPIC_WORKSPACE_ID?.trim();
    return new Anthropic(espace ? { defaultHeaders: { 'anthropic-workspace-id': espace } } : {});
}

/** Le message d'une erreur de l'API (« This API key is not scoped... »), sans le reste du JSON. */
export function messageApi(erreur: InstanceType<typeof Anthropic.APIError>): string {
    const corps: any = erreur.error;
    return String(corps?.error?.message ?? corps?.message ?? erreur.message).slice(0, 300);
}

/** Demande un menu à Claude Haiku. `client` est injectable pour les tests. */
export async function proposerMenu(demande: Demande, client: Pick<Anthropic, 'messages'> = clientAnthropic()): Promise<Menu> {
    const { texte, produits } = await resumeDuStock();
    if (produits === 0) throw new Error("Le stock est vide : ajoute des produits avant de demander un menu.");
    const { systeme, question } = consigne(demande, texte, await preferences(), await materiel());
    const messages: Anthropic.MessageParam[] = [{ role: 'user', content: question }];
    for (let tour = 0; tour < 4; tour++) {
        const reponse = await client.messages.create({
            model: MODELE, max_tokens: 16000, system: systeme, messages,
            tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 6, allowed_domains: SITES_DE_CONFIANCE }],
        });
        if (reponse.stop_reason === 'pause_turn') { // la recherche web continue : on renvoie ce qu'on a reçu
            messages.push({ role: 'assistant', content: reponse.content });
            continue;
        }
        if (reponse.stop_reason === 'refusal') throw new Error('Claude a refusé de répondre à cette demande.');
        if (reponse.stop_reason === 'max_tokens') throw new Error('La réponse a été coupée : demande moins de jours à la fois.');
        const texteFinal = reponse.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n');
        return lireMenu(texteFinal);
    }
    throw new Error("La recherche de recettes n'a pas abouti : réessaie dans un instant.");
}

// --- La recette détaillée d'un repas : de quoi cuisiner sans rien chercher ailleurs -----------------------------------

export type Recette = {
    personnes: number; preparation_min: number; cuisson_min: number;
    ustensiles: string[];
    ingredients: { nom: string; nom_en?: string; quantite: string; origine: 'stock' | 'a_acheter' | 'placard' }[];
    etapes: { phase?: string; titre: string; texte: string; duree_min: number | null }[];
    astuces: string;
};

/** Nettoie la recette renvoyée par Claude : on ne garde que ce qu'on sait afficher et lire à voix haute. */
export function lireRecette(texte: string): Recette {
    const debut = texte.indexOf('{');
    const fin = texte.lastIndexOf('}');
    if (debut < 0 || fin <= debut) throw new Error('La réponse ne contient pas de recette.');
    const brut = JSON.parse(texte.slice(debut, fin + 1));
    const chaine = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
    const minutes = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.min(Math.round(Number(v)), 1440) : 0);
    const etapes = (Array.isArray(brut.etapes) ? brut.etapes : []).slice(0, 25)
        .map((e: any) => ({ phase: chaine(e.phase, 30) || undefined, titre: chaine(e.titre, 80), texte: chaine(e.texte, 700), duree_min: minutes(e.duree_min) || null })).filter((e: any) => e.texte);
    if (etapes.length === 0) throw new Error('La recette est vide.');
    const origines = ['stock', 'a_acheter', 'placard'];
    return {
        personnes: minutes(brut.personnes) || 2, preparation_min: minutes(brut.preparation_min), cuisson_min: minutes(brut.cuisson_min),
        ustensiles: (Array.isArray(brut.ustensiles) ? brut.ustensiles : []).slice(0, 30).map((u: unknown) => chaine(u, 80)).filter(Boolean),
        ingredients: (Array.isArray(brut.ingredients) ? brut.ingredients : []).slice(0, 40)
            .map((i: any) => ({ nom: chaine(i.nom, 100), nom_en: chaine(i.nom_en, 60) || undefined, quantite: chaine(i.quantite, 90), origine: origines.includes(i.origine) ? i.origine : 'a_acheter' })).filter((i: any) => i.nom),
        etapes, astuces: chaine(brut.astuces, 600),
    };
}

/** Demande à Claude Haiku la recette pas à pas d'un repas du menu (en lisant la page de la recette quand il y en a une). */
export async function detaillerRecette(
    repas: { titre: string; url: string | null; pourquoi: string | null; stock: string | null; a_acheter: string | null },
    personnes: number,
    client: Pick<Anthropic, 'messages'> = clientAnthropic(),
): Promise<Recette> {
    const liste = (json: string | null) => { try { return JSON.parse(json ?? "[]"); } catch { return []; } };
    const materielDispo = await materiel();
    const systeme = [
        'Tu es un cuisinier qui explique une recette en français, pour quelqu\'un qui cuisine en suivant son téléphone.',
        'Si une page de recette est indiquée, lis-la et reprends ses ingrédients et ses étapes, adaptés au nombre de personnes. Sinon, compose une recette classique et cohérente.',
        'Ustensiles : tout le matériel nécessaire (casserole, poêle, four avec sa température, mixeur, planche, passoire...).',
        ...(materielDispo.length ? [`Matériel que j'ai : ${materielDispo.join(', ')}. ${REGLE_MATERIEL}`] : []),
        'Étapes : 6 à 12, courtes, une action principale chacune, avec les temps de cuisson et de repos. Range chaque étape dans une "phase" parmi "Préparation", "Cuisson", "Finition" (au plus 4 phases, dans l\'ordre).',
        'Pour chaque ingrédient, "nom_en" est son nom anglais courant et simple (carrots, chicken breast, double cream, olive oil...), et "origine" vaut "stock" (dans le stock indiqué), "a_acheter" ou "placard" (sel, huile, épices de base).',
        'Réponds uniquement avec un objet JSON, sans texte autour : {"personnes": number, "preparation_min": number, "cuisson_min": number, "ustensiles": [string],',
        '"ingredients": [{"nom": string, "nom_en": string, "quantite": string, "origine": "stock"|"a_acheter"|"placard"}], "etapes": [{"phase": string, "titre": string, "texte": string, "duree_min": number|null}], "astuces": string}',
    ].join('\n');
    const question = [
        `Recette : ${repas.titre}. Pour ${personnes} personne${personnes > 1 ? 's' : ''}.`,
        repas.url ? `Page de la recette : ${repas.url}` : '',
        repas.pourquoi ? `Contexte : ${repas.pourquoi}` : '',
        liste(repas.stock).length ? `Pris dans le stock : ${liste(repas.stock).map((i: any) => `${i.nom} ${i.quantite} ${i.unite}`).join(', ')}.` : '',
        liste(repas.a_acheter).length ? `À acheter : ${liste(repas.a_acheter).join(', ')}.` : '',
    ].filter(Boolean).join('\n');
    const lien = lienSur(repas.url);
    try {
        return lireRecette(await demander(client, systeme, question, lien ? [{ type: 'web_fetch_20250910', name: 'web_fetch', max_uses: 1, allowed_domains: [new URL(lien).hostname] }] : []));
    } catch (erreur) {
        if (!lien || !(erreur instanceof Anthropic.APIError)) throw erreur; // la page n'est pas lisible : on compose la recette sans elle
        return lireRecette(await demander(client, systeme, question, []));
    }
}

/** Un échange avec Claude Haiku (outils web compris) : renvoie le texte final, en suivant les pauses de la recherche. */
async function demander(client: Pick<Anthropic, 'messages'>, systeme: string, question: string, outils: Anthropic.Messages.ToolUnion[]): Promise<string> {
    const messages: Anthropic.MessageParam[] = [{ role: 'user', content: question }];
    for (let tour = 0; tour < 4; tour++) {
        const reponse = await client.messages.create({ model: MODELE, max_tokens: 16000, system: systeme, messages, ...(outils.length ? { tools: outils } : {}) });
        if (reponse.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: reponse.content }); continue; }
        if (reponse.stop_reason === 'refusal') throw new Error('Claude a refusé de répondre à cette demande.');
        if (reponse.stop_reason === 'max_tokens') throw new Error('La réponse a été coupée : réessaie.');
        return reponse.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n');
    }
    throw new Error("La recherche n'a pas abouti : réessaie dans un instant.");
}

/** Un nom qui ne ressemble à aucun autre : la date, l'heure et les premiers plats (Claude donne souvent le même titre générique). */
export function nomDuMenu(menu: Menu, date: Date, dejaPris: string[] = []): string {
    const deux = (n: number) => String(n).padStart(2, '0');
    const plats = menu.jours.flatMap((j) => j.repas.map((r) => r.titre)).filter(Boolean).map((t) => t.replace(/\s*\(.*?\)\s*/g, ' ').trim());
    const debut = `${deux(date.getDate())}/${deux(date.getMonth() + 1)} à ${deux(date.getHours())}h${deux(date.getMinutes())}`;
    const base = `${debut} · ${plats.slice(0, 2).join(' + ') || menu.titre}`.slice(0, 100);
    let nom = base;
    for (let n = 2; dejaPris.includes(nom); n++) nom = `${base} (${n})`;
    return nom;
}

/** Garde un menu : le menu lui-même, un tableau de repas et une liste de courses. Renvoie l'identifiant du menu. */
export async function enregistrerMenu(menu: Menu, demande: Demande): Promise<number> {
    const maintenant = new Date().toISOString().slice(0, 19).replace('T', ' ');
    return db.transaction(async (trx) => {
        const [id] = await trx('meal_plans').insert({
            title: nomDuMenu(menu, new Date(), (await trx('meal_plans').pluck('title')) as string[]), request: JSON.stringify(demande), result: JSON.stringify({ conseils: menu.conseils }),
            created_at: maintenant, updated_at: maintenant,
        });
        let position = 0;
        for (const jour of menu.jours) {
            for (const r of jour.repas) {
                await trx('meal_items').insert({
                    meal_plan_id: id, position: position++, jour: jour.jour, moment: r.moment === 'soir' ? 'soir' : 'midi', titre: r.titre,
                    url: r.url, source: r.source, duree_min: r.duree_min, pourquoi: r.pourquoi,
                    stock: JSON.stringify(r.ingredients_du_stock), a_acheter: JSON.stringify(r.a_acheter), fait: 0,
                    created_at: maintenant, updated_at: maintenant,
                });
            }
        }
        const courses = [...new Set([...menu.courses, ...menu.jours.flatMap((j) => j.repas.flatMap((r) => r.a_acheter))].map((c) => c.trim()).filter(Boolean))];
        for (const libelle of courses) await trx('shopping_items').insert({ meal_plan_id: id, libelle, achete: 0, created_at: maintenant, updated_at: maintenant });
        return id;
    });
}

/** Le message à montrer quand la demande échoue : jamais la clé, toujours ce que l'API a répondu. */
export function expliquer(erreur: unknown): string {
    if (erreur instanceof Anthropic.AuthenticationError) return 'La clé API Anthropic est refusée.';
    if (erreur instanceof Anthropic.RateLimitError) return 'Trop de demandes : réessaie dans une minute.';
    if (erreur instanceof Anthropic.APIError) return `Erreur de l'API (${erreur.status}) : ${messageApi(erreur)}`;
    return erreur instanceof Error ? erreur.message : 'Erreur inconnue.';
}

/** « J'ai cuisiné ce repas » : retire du stock les ingrédients du menu qui s'y trouvent. */
export async function cuisiner(repas: Pick<Repas, 'titre' | 'ingredients_du_stock'>): Promise<{ retires: string[]; absents: string[] }> {
    const retires: string[] = [];
    const absents: string[] = [];
    for (const ing of repas.ingredients_du_stock) {
        const produit = await db('products').whereRaw('lower(name) = ?', [ing.nom.toLowerCase()]).first();
        if (!produit) { absents.push(ing.nom); continue; }
        const r = await sortir(produit.id, ing.quantite, 'sortie', `Recette : ${repas.titre}`.slice(0, 250));
        if (r.retire > 0) retires.push(`${produit.name} (${formater(r.retire, produit.unit)})`);
        else absents.push(ing.nom);
    }
    return { retires, absents };
}
