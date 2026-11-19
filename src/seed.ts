// Des produits frais pour essayer Pas de gaspi : `npm run seed` (on peut le relancer, il repart de zéro).
import { db, migrate } from './database.ts';
import { entrer } from './services/stock.ts';

const jour = (decalage: number) => new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);

type Produit = {
    nom: string; marque?: string; unite: 'g' | 'ml' | 'unité'; contenu: number; nutriscore?: string; nova?: number; allergenes?: string; barcode?: string;
    lots: [quantite: number, expire: number | null, lieu: string][];
};

const PRODUITS: Produit[] = [
    { nom: 'Lait demi-écrémé', marque: 'Lactel', unite: 'ml', contenu: 1000, nutriscore: 'A', nova: 1, allergenes: 'lait', lots: [[650, 2, 'frigo'], [1000, 12, 'placard']] },
    { nom: 'Yaourt nature', marque: 'Danone', unite: 'unité', contenu: 4, nutriscore: 'A', nova: 3, allergenes: 'lait', lots: [[3, 1, 'frigo']] },
    { nom: 'Oeufs frais', marque: 'Matines', unite: 'unité', contenu: 6, nutriscore: 'A', nova: 1, allergenes: 'œufs', lots: [[4, 9, 'frigo']] },
    { nom: 'Jambon blanc', marque: 'Fleury Michon', unite: 'g', contenu: 200, nutriscore: 'B', nova: 4, lots: [[120, 0, 'frigo']] },
    { nom: 'Comté AOP', marque: 'Entremont', unite: 'g', contenu: 250, nutriscore: 'D', nova: 3, allergenes: 'lait', lots: [[180, 21, 'frigo']] },
    { nom: 'Beurre doux', marque: 'Président', unite: 'g', contenu: 250, nutriscore: 'D', nova: 3, allergenes: 'lait', lots: [[250, 30, 'frigo']] },
    { nom: 'Tomates', unite: 'g', contenu: 500, nutriscore: 'A', nova: 1, lots: [[500, 3, 'frigo']] },
    { nom: 'Salade verte', unite: 'unité', contenu: 1, nutriscore: 'A', nova: 1, lots: [[1, -1, 'frigo']] },
    { nom: 'Carottes', unite: 'g', contenu: 1000, nutriscore: 'A', nova: 1, lots: [[800, 8, 'frigo']] },
    { nom: 'Poulet fermier (filets)', marque: 'Loué', unite: 'g', contenu: 400, nutriscore: 'A', nova: 1, lots: [[400, 1, 'frigo'], [400, 90, 'congélateur']] },
    { nom: 'Steak haché 5 % MG', marque: 'Charal', unite: 'unité', contenu: 4, nutriscore: 'B', nova: 3, lots: [[4, 120, 'congélateur']] },
    { nom: 'Spaghetti', marque: 'Panzani', unite: 'g', contenu: 500, nutriscore: 'A', nova: 3, allergenes: 'gluten', lots: [[350, 400, 'placard'], [500, 400, 'placard']] },
    { nom: 'Riz basmati', marque: 'Taureau Ailé', unite: 'g', contenu: 1000, nutriscore: 'A', nova: 1, lots: [[700, 500, 'placard']] },
    { nom: 'Pommes', unite: 'unité', contenu: 6, nutriscore: 'A', nova: 1, lots: [[5, 6, 'frigo']] },
    { nom: 'Pâte à tartiner', marque: 'Nutella', unite: 'g', contenu: 400, nutriscore: 'E', nova: 4, allergenes: 'lait, fruits à coque, soja', barcode: '3017620422003', lots: [[310, 240, 'placard']] },
];

await migrate();
await db('stock_movements').delete();
await db('stock_items').delete();
await db('meal_plans').delete();
await db('products').whereNull('barcode').orWhere('source', 'manuel').delete();

for (const p of PRODUITS) {
    const existant = p.barcode ? await db('products').where('barcode', p.barcode).first() : undefined;
    const maintenant = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const id = existant?.id ?? (await db('products').insert({
        barcode: p.barcode ?? null, name: p.nom, brand: p.marque ?? null, unit: p.unite, package_size: p.contenu, nutriscore: p.nutriscore ?? null,
        nova_group: p.nova ?? null, allergens: p.allergenes ?? null, source: 'manuel', created_at: maintenant, updated_at: maintenant,
    }))[0];
    for (const [quantite, expire, lieu] of p.lots) await entrer(id, quantite, expire === null ? null : jour(expire), lieu);
}
console.log(`${PRODUITS.length} produits et ${PRODUITS.reduce((n, p) => n + p.lots.length, 0)} lots ajoutés.`);
await db.destroy();
