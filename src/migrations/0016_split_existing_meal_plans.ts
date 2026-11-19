import type { Knex } from '@navette-js/database';

// Les menus déjà créés gardaient tout dans une colonne JSON : on en tire les repas et la liste de courses.
export async function up(db: Knex): Promise<void> {
    const maintenant = new Date().toISOString().slice(0, 19).replace('T', ' ');
    for (const plan of await db('meal_plans')) {
        let menu: any;
        try { menu = JSON.parse(plan.result); } catch { continue; }
        if (!Array.isArray(menu?.jours)) continue; // déjà au nouveau format
        let position = 0;
        const courses = new Set<string>((menu.courses ?? []).map((c: unknown) => String(c).trim()).filter(Boolean));
        for (const jour of menu.jours) {
            for (const r of jour.repas ?? []) {
                for (const a of r.a_acheter ?? []) if (String(a).trim()) courses.add(String(a).trim());
                await db('meal_items').insert({
                    meal_plan_id: plan.id, position: position++, jour: String(jour.jour ?? ''), moment: r.moment === 'soir' ? 'soir' : 'midi',
                    titre: String(r.titre ?? ''), url: r.url ?? null, source: r.source ?? null, duree_min: r.duree_min ?? null, pourquoi: r.pourquoi ?? null,
                    stock: JSON.stringify(r.ingredients_du_stock ?? []), a_acheter: JSON.stringify(r.a_acheter ?? []), fait: r.fait ? 1 : 0,
                    created_at: maintenant, updated_at: maintenant,
                });
            }
        }
        for (const libelle of courses) await db('shopping_items').insert({ meal_plan_id: plan.id, libelle, achete: 0, created_at: maintenant, updated_at: maintenant });
        await db('meal_plans').where('id', plan.id).update({ result: JSON.stringify({ conseils: menu.conseils ?? '' }) });
    }
}
