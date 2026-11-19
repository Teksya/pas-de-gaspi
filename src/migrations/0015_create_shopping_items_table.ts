import type { Knex } from '@navette-js/database';

// La liste de courses d'un menu.
export async function up(db: Knex): Promise<void> {
    await db.schema.createTable('shopping_items', (table) => {
        table.increments('id');
        table.integer('meal_plan_id').unsigned().notNullable().references('id').inTable('meal_plans').onDelete('CASCADE');
        table.string('libelle').notNullable();
        table.boolean('achete').notNullable().defaultTo(false);
        table.timestamps();
    });
}
