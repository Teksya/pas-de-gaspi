import type { Knex } from '@navette-js/database';

// La recette détaillée d'un repas (ustensiles, ingrédients, étapes), demandée à Claude Haiku quand on ouvre le repas.
export async function up(db: Knex): Promise<void> {
    await db.schema.alterTable('meal_items', (table) => {
        table.text('recette').nullable(); // JSON
    });
}
