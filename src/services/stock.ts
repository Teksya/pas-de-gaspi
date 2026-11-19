// Règles du stock : entrées, sorties partielles (premier périmé, premier sorti) et historique.
import { db } from '../database.ts';

export type Sortie = { retire: number; manque: number; lots: number };

const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const arrondi = (n: number) => Math.round(n * 1000) / 1000;

/** Ajoute un lot au stock. Si un lot identique (même date et même endroit) existe déjà, on l'additionne. */
export async function entrer(productId: number, quantite: number, expiresOn: string | null, location = 'frigo', note: string | null = null): Promise<void> {
    if (!(quantite > 0)) throw new Error('La quantité doit être positive.');
    await db.transaction(async (trx) => {
        const meme = await trx('stock_items').where({ product_id: productId, location })
            .where((q) => (expiresOn ? q.where('expires_on', expiresOn) : q.whereNull('expires_on'))).first();
        if (meme) {
            await trx('stock_items').where('id', meme.id).update({
                quantity: arrondi(meme.quantity + quantite), initial_quantity: arrondi(meme.initial_quantity + quantite), updated_at: now(),
            });
        } else {
            await trx('stock_items').insert({
                product_id: productId, quantity: quantite, initial_quantity: quantite, expires_on: expiresOn, location,
                created_at: now(), updated_at: now(),
            });
        }
        await trx('stock_movements').insert({ product_id: productId, type: 'entrée', quantity: quantite, note, created_at: now(), updated_at: now() });
    });
}

/**
 * Retire une quantité d'un produit, en commençant par le lot qui périme le plus tôt.
 * Renvoie ce qui a vraiment été retiré et ce qui manquait.
 */
export async function sortir(productId: number, quantite: number, type: 'sortie' | 'jeté' = 'sortie', note: string | null = null): Promise<Sortie> {
    if (!(quantite > 0)) throw new Error('La quantité doit être positive.');
    return db.transaction(async (trx) => {
        const lots = await trx('stock_items').where('product_id', productId).where('quantity', '>', 0)
            .orderByRaw('expires_on IS NULL, expires_on ASC, id ASC');
        let reste = quantite;
        let touches = 0;
        for (const lot of lots) {
            if (reste <= 0) break;
            const pris = Math.min(lot.quantity, reste);
            const restant = arrondi(lot.quantity - pris);
            if (restant <= 0) await trx('stock_items').where('id', lot.id).delete();
            else await trx('stock_items').where('id', lot.id).update({ quantity: restant, updated_at: now() });
            reste = arrondi(reste - pris);
            touches++;
        }
        const retire = arrondi(quantite - reste);
        if (retire > 0) await trx('stock_movements').insert({ product_id: productId, type, quantity: retire, note, created_at: now(), updated_at: now() });
        return { retire, manque: reste, lots: touches };
    });
}

/** Retire une quantité d'un lot précis (depuis la liste du stock). */
export async function sortirDuLot(lotId: number, quantite: number, type: 'sortie' | 'jeté' = 'sortie'): Promise<Sortie> {
    if (!(quantite > 0)) throw new Error('La quantité doit être positive.');
    return db.transaction(async (trx) => {
        const lot = await trx('stock_items').where('id', lotId).first();
        if (!lot) throw new Error('Lot introuvable.');
        const pris = Math.min(lot.quantity, quantite);
        const restant = arrondi(lot.quantity - pris);
        if (restant <= 0) await trx('stock_items').where('id', lotId).delete();
        else await trx('stock_items').where('id', lotId).update({ quantity: restant, updated_at: now() });
        await trx('stock_movements').insert({ product_id: lot.product_id, type, quantity: pris, created_at: now(), updated_at: now() });
        return { retire: pris, manque: arrondi(quantite - pris), lots: 1 };
    });
}

/** Quantité totale en stock d'un produit. */
export async function enStock(productId: number): Promise<number> {
    const ligne = await db('stock_items').where('product_id', productId).sum({ total: 'quantity' }).first();
    return Number(ligne?.total ?? 0);
}

/** Jours avant la date limite (négatif si dépassée, null si aucune date). */
export function joursRestants(date: string | null, aujourdhui = new Date()): number | null {
    if (!date) return null;
    const limite = new Date(`${String(date).slice(0, 10)}T00:00:00`);
    const debut = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), aujourdhui.getDate());
    return Math.round((limite.getTime() - debut.getTime()) / 86_400_000);
}

/** « 350 g », « 1,5 kg », « 2 unités » : une quantité lisible. */
export function formater(quantite: number, unite: string): string {
    const n = Math.round(quantite * 100) / 100;
    const virgule = (x: number) => String(x).replace('.', ',');
    if (unite === 'g' && n >= 1000) return `${virgule(n / 1000)} kg`;
    if (unite === 'ml' && n >= 1000) return `${virgule(n / 1000)} L`;
    if (unite === 'unité') return `${virgule(n)} ${n > 1 ? 'unités' : 'unité'}`;
    return `${virgule(n)} ${unite}`;
}
