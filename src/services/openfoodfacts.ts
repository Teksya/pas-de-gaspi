// Recherche d'un produit par code-barres dans Open Food Facts (base collaborative, très complète pour la France).
const FIELDS = [
    'code', 'product_name', 'product_name_fr', 'brands', 'quantity', 'product_quantity', 'product_quantity_unit',
    'image_front_small_url', 'nutriscore_grade', 'nova_group', 'ecoscore_grade', 'ingredients_text_fr',
    'ingredients_text', 'allergens_tags', 'traces_tags', 'categories', 'nutriments',
].join(',');

// Libellés français des allergènes (étiquettes « en:... » d'Open Food Facts).
const ALLERGENES: Record<string, string> = {
    gluten: 'gluten', milk: 'lait', eggs: 'œufs', nuts: 'fruits à coque', peanuts: 'arachides', soybeans: 'soja',
    fish: 'poisson', crustaceans: 'crustacés', molluscs: 'mollusques', celery: 'céleri', mustard: 'moutarde',
    'sesame-seeds': 'sésame', 'sulphur-dioxide-and-sulphites': 'sulfites', lupin: 'lupin',
};

export type ProduitTrouve = {
    barcode: string; name: string; brand: string | null; image_url: string | null;
    unit: string; package_size: number; package_label: string | null;
    nutriscore: string | null; nova_group: number | null; ecoscore: string | null;
    ingredients: string | null; allergens: string | null; traces: string | null;
    categories: string | null; nutriments: string | null; source: string;
};

/** Un code-barres valide : 8 à 14 chiffres (EAN-8, UPC, EAN-13, GTIN-14). */
export function codeValide(code: unknown): code is string {
    return typeof code === 'string' && /^\d{8,14}$/.test(code);
}

function etiquettes(tags: unknown): string | null {
    if (!Array.isArray(tags) || tags.length === 0) return null;
    return tags.map((tag) => String(tag).replace(/^[a-z]{2}:/, '')).map((tag) => ALLERGENES[tag] ?? tag.replace(/-/g, ' ')).join(', ');
}

/** Convertit la quantité d'un emballage dans l'unité de comptage du stock (g, ml ou unité). */
export function conditionnement(quantite: unknown, unite: unknown, libelle: unknown): { unit: string; size: number } {
    const n = Number(quantite);
    const u = String(unite ?? '').toLowerCase();
    if (n > 0 && ['g', 'kg'].includes(u)) return { unit: 'g', size: u === 'kg' ? n * 1000 : n };
    if (n > 0 && ['ml', 'cl', 'l'].includes(u)) return { unit: 'ml', size: u === 'l' ? n * 1000 : u === 'cl' ? n * 10 : n };
    // Pas d'unité exploitable (ex. « 4 pots » sans total) : on essaie le libellé, sinon on compte à l'unité.
    const m = String(libelle ?? '').match(/(\d+(?:[.,]\d+)?)\s*(kg|g|cl|ml|l)\b/i);
    if (m) return conditionnement(Number(m[1].replace(',', '.')), m[2], null);
    return { unit: 'unité', size: 1 };
}

export function convertir(code: string, p: any): ProduitTrouve {
    const { unit, size } = conditionnement(p.product_quantity, p.product_quantity_unit, p.quantity);
    const n = p.nutriments ?? {};
    const pour100 = {
        energie_kcal: n['energy-kcal_100g'], matieres_grasses: n.fat_100g, acides_gras_satures: n['saturated-fat_100g'],
        glucides: n.carbohydrates_100g, sucres: n.sugars_100g, fibres: n.fiber_100g, proteines: n.proteins_100g, sel: n.salt_100g,
    };
    return {
        barcode: code,
        name: String(p.product_name_fr || p.product_name || `Produit ${code}`).trim(),
        brand: p.brands ? String(p.brands).split(',')[0].trim() : null,
        image_url: p.image_front_small_url ?? null,
        unit, package_size: size, package_label: p.quantity ?? null,
        nutriscore: /^[a-e]$/i.test(p.nutriscore_grade ?? '') ? String(p.nutriscore_grade).toUpperCase() : null,
        nova_group: Number(p.nova_group) || null,
        ecoscore: /^[a-e]$/i.test(p.ecoscore_grade ?? '') ? String(p.ecoscore_grade).toUpperCase() : null,
        ingredients: p.ingredients_text_fr || p.ingredients_text || null,
        allergens: etiquettes(p.allergens_tags), traces: etiquettes(p.traces_tags),
        categories: p.categories ?? null,
        nutriments: JSON.stringify(pour100), source: 'Open Food Facts',
    };
}

/** Renvoie le produit, ou null s'il est inconnu (ou si Open Food Facts ne répond pas). */
export async function chercherProduit(code: string): Promise<ProduitTrouve | null> {
    if (!codeValide(code)) return null;
    try {
        const reponse = await fetch(`https://fr.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`, {
            headers: { 'User-Agent': 'PasDeGaspi/1.0 (application personnelle)' },
            signal: AbortSignal.timeout(8000),
        });
        if (!reponse.ok) return null;
        const json: any = await reponse.json();
        return json.status === 1 && json.product ? convertir(code, json.product) : null;
    } catch {
        return null;
    }
}
