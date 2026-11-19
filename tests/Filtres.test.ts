// Tests des filtres et des colonnes masquables des tableaux.
import './setup.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { actingAs, livewire, setCurrentPanel } from '@navette-js/panels/testing';
import { db, migrate } from '../src/database.ts';
import app from '../src/panels/app.ts';
import { ProductResource } from '../src/app/resources/ProductResource.ts';
import { StockItemResource } from '../src/app/resources/StockItemResource.ts';
import { StockMovementResource } from '../src/app/resources/StockMovementResource.ts';
import { entrer } from '../src/services/stock.ts';

const jour = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
const ids: Record<string, number> = {};

before(async () => {
    await migrate();
    const [id] = await db('users').insert({ name: 'Ada', email: 'ada@example.test', password: '-', role: 'admin' });
    setCurrentPanel(app);
    actingAs({ id, name: 'Ada', email: 'ada@example.test' });
    for (const [nom, extra] of [['Lait', { allergens: 'lait', nutriscore: 'A', unit: 'ml' }], ['Riz', { nutriscore: 'B', unit: 'g' }], ['Yaourt', { preference: 'favori', unit: 'unité' }]] as const) {
        [ids[nom]] = await db('products').insert({ name: nom, package_size: 1, source: nom === 'Riz' ? 'Open Food Facts' : 'manuel', ...extra });
    }
    await entrer(ids.Lait, 1, jour(-2));     // périmé
    await entrer(ids.Riz, 500, jour(2), 'placard'); // bientôt
    await entrer(ids.Yaourt, 4, null);       // sans date
});
after(() => db.destroy());

const lots = async (nom: string) => (await db('stock_items').where('product_id', ids[nom]).first()).id;

test('le stock se filtre par date limite, endroit et produit', async () => {
    const [lait, riz, yaourt] = [await lots('Lait'), await lots('Riz'), await lots('Yaourt')];
    await livewire(StockItemResource.getPages().index)
        .filterTable('echeance', 'perime').assertCanSeeTableRecords([lait]).assertCanNotSeeTableRecords([riz, yaourt])
        .filterTable('echeance', 'bientot').assertCanSeeTableRecords([riz]).assertCanNotSeeTableRecords([lait, yaourt])
        .filterTable('echeance', 'sans').assertCanSeeTableRecords([yaourt]).assertCanNotSeeTableRecords([lait, riz]);
    await livewire(StockItemResource.getPages().index).filterTable('location', 'placard').assertCanSeeTableRecords([riz]).assertCanNotSeeTableRecords([lait, yaourt]);
    await livewire(StockItemResource.getPages().index).filterTable('product_id', ids.Lait).assertCanSeeTableRecords([lait]).assertCanNotSeeTableRecords([riz, yaourt]);
});

test('le catalogue se filtre par allergènes, source et avis', async () => {
    await livewire(ProductResource.getPages().index)
        .filterTable('allergens', true).assertCanSeeTableRecords([ids.Lait]).assertCanNotSeeTableRecords([ids.Riz, ids.Yaourt])
        .filterTable('allergens', false).assertCanSeeTableRecords([ids.Riz, ids.Yaourt]).assertCanNotSeeTableRecords([ids.Lait]);
    await livewire(ProductResource.getPages().index).filterTable('source', 'Open Food Facts').assertCanSeeTableRecords([ids.Riz]).assertCanNotSeeTableRecords([ids.Lait]);
    await livewire(ProductResource.getPages().index).filterTable('preference', 'favori').assertCanSeeTableRecords([ids.Yaourt]).assertCanNotSeeTableRecords([ids.Lait, ids.Riz]);
});

test('l\'historique se filtre par produit et par période', async () => {
    const mouvements = await db('stock_movements').orderBy('id');
    const duLait = mouvements.find((m: any) => m.product_id === ids.Lait).id;
    const duRiz = mouvements.find((m: any) => m.product_id === ids.Riz).id;
    await livewire(StockMovementResource.getPages().index).filterTable('product_id', ids.Lait).assertCanSeeTableRecords([duLait]).assertCanNotSeeTableRecords([duRiz]);
    await livewire(StockMovementResource.getPages().index)
        .filterTable('periode_stock_movements_created_at', { du: jour(1), au: jour(5) }).assertCanNotSeeTableRecords([duLait, duRiz]);
    await livewire(StockMovementResource.getPages().index)
        .filterTable('periode_stock_movements_created_at', { du: jour(-1), au: jour(1) }).assertCanSeeTableRecords([duLait, duRiz]);
});
