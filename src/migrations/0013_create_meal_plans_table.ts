import type { Knex } from '@navette-js/database';

// Les menus proposés par l'IA, gardés pour les retrouver.
export async function up(db: Knex): Promise<void> {
    await db.schema.createTable('meal_plans', (table) => {
        table.increments('id');
        table.string('title').notNullable();
        table.text('request').notNullable();
        table.text('result').notNullable(); // JSON
        table.timestamps();
    });
}
