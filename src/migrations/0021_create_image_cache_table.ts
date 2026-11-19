import type { Knex } from '@navette-js/database';

// Les vraies photos des ingrédients et des ustensiles (Wikipédia), gardées pour ne les chercher qu'une fois.
export async function up(db: Knex): Promise<void> {
    await db.schema.createTable('image_cache', (table) => {
        table.increments('id');
        table.string('cle').notNullable().unique(); // « ingredient:carotte »
        table.string('url', 500).nullable();        // null : rien trouvé
        table.timestamp('fetched_at').notNullable();
    });
}
