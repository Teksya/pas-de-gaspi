import type { Knex } from '@navette-js/database';

// Les photos gardées jusqu'ici venaient de Wikipédia et étaient souvent hors sujet : on repart de zéro avec les nouveaux fournisseurs.
export async function up(db: Knex): Promise<void> {
    await db('image_cache').delete();
}
