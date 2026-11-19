import type { Knex } from '@navette-js/database';

// Le matériel de cuisine disponible : Claude Haiku n'invente pas de recette qui demande ce qu'on n'a pas.
export async function up(db: Knex): Promise<void> {
    await db.schema.createTable('equipments', (table) => {
        table.increments('id');
        table.string('name').notNullable().unique();
        table.string('category').notNullable().defaultTo('cuisson');
        table.string('notes').nullable();
        table.timestamps();
    });
}
