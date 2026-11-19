import type { Knex } from '@navette-js/database';

// Les menus déjà créés portent souvent le même titre générique : on leur donne un nom unique (date, heure, premiers plats).
export async function up(db: Knex): Promise<void> {
    const deux = (n: number) => String(n).padStart(2, '0');
    const pris: string[] = [];
    for (const plan of await db('meal_plans').orderBy('id')) {
        const plats: string[] = (await db('meal_items').where('meal_plan_id', plan.id).orderBy('position').limit(2).pluck('titre'))
            .map((t: string) => t.replace(/\s*\(.*?\)\s*/g, ' ').trim());
        const date = new Date(String(plan.created_at).replace(' ', 'T') + 'Z');
        const debut = `${deux(date.getDate())}/${deux(date.getMonth() + 1)} à ${deux(date.getHours())}h${deux(date.getMinutes())}`;
        const base = `${debut} · ${plats.join(' + ') || plan.title}`.slice(0, 100);
        let nom = base;
        for (let n = 2; pris.includes(nom); n++) nom = `${base} (${n})`;
        pris.push(nom);
        await db('meal_plans').where('id', plan.id).update({ title: nom });
    }
}
