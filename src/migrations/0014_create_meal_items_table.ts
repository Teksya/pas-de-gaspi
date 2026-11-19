import type { Knex } from '@navette-js/database';

// Les repas d'un menu : une ligne par repas, pour les afficher dans un vrai tableau.
export async function up(db: Knex): Promise<void> {
    await db.schema.createTable('meal_items', (table) => {
        table.increments('id');
        table.integer('meal_plan_id').unsigned().notNullable().references('id').inTable('meal_plans').onDelete('CASCADE');
        table.integer('position').notNullable().defaultTo(0);
        table.string('jour').notNullable();
        table.string('moment').notNullable();
        table.string('titre').notNullable();
        table.string('url', 500).nullable();
        table.string('source').nullable();
        table.integer('duree_min').nullable();
        table.text('pourquoi').nullable();
        table.text('stock').nullable();      // JSON : ce qui vient du stock
        table.text('a_acheter').nullable();  // JSON : ce qu'il faut acheter
        table.boolean('fait').notNullable().defaultTo(false);
        table.timestamps();
    });
}
