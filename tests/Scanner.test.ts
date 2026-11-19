// Tests du scanner : entrée, sortie partielle, saisies invalides et recherche par nom, sans navigateur.
import './setup.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { actingAs, livewire, setCurrentPanel } from '@navette-js/panels/testing';
import { db, migrate } from '../src/database.ts';
import app from '../src/panels/app.ts';
import { Scanner } from '../src/app/pages/Scanner.ts';

let pates: number;
before(async () => {
    await migrate();
    const [adminId] = await db('users').insert({ name: 'Ada', email: 'ada@example.test', password: '-', role: 'admin' });
    setCurrentPanel(app);
    actingAs({ id: adminId, name: 'Ada', email: 'ada@example.test' });
    [pates] = await db('products').insert({
        barcode: '3038350015007', name: 'Spaghetti', brand: 'Panzani', unit: 'g', package_size: 500, nutriscore: 'A',
        allergens: 'gluten', ingredients: 'Semoule de blé dur', source: 'manuel',
    });
});
after(() => db.destroy());

test('un code-barres du catalogue ouvre la fiche produit', async () => {
    await livewire(Scanner)
        .assertOk()
        .call('lookup', '3038350015007')
        .assertSet('step', 'produit')
        .assertSet('productId', pates)
        .assertSee('Spaghetti')
        .assertSee('gluten')
        .assertSee('Nutri-Score A')
        .assertSchemaStateSet({ quantite: '500' });
});

test('une entrée ajoute un lot avec sa date limite', async () => {
    await livewire(Scanner)
        .call('lookup', '3038350015007')
        .fillForm({ quantite: '500', expire: '2027-03-01', lieu: 'placard' })
        .call('submit')
        .assertHasNoFormErrors()
        .assertSet('step', 'attente')
        .assertNotified();
    const lot = await db('stock_items').where('product_id', pates).first();
    assert.equal(lot.quantity, 500);
    assert.equal(String(lot.expires_on).slice(0, 10), '2027-03-01');
    assert.equal(lot.location, 'placard');
});

test('une sortie retire une partie seulement', async () => {
    await livewire(Scanner)
        .fillForm({ mode: 'sortie' })
        .call('lookup', '3038350015007')
        .assertSchemaStateSet({ quantite: '500' })
        .fillForm({ quantite: '150' })
        .call('submit')
        .assertNotified();
    assert.equal((await db('stock_items').where('product_id', pates).first()).quantity, 350);
});

test('« Tout ce qu\'il reste » vide le stock du produit', async () => {
    await livewire(Scanner).fillForm({ mode: 'sortie' }).call('lookup', '3038350015007').call('toutRetirer').assertNotified();
    assert.equal(await db('stock_items').where('product_id', pates).first(), undefined);
});

test('quantité invalide : rien n\'est enregistré', async () => {
    await livewire(Scanner)
        .call('lookup', '3038350015007')
        .fillForm({ quantite: 'abc' })
        .call('submit')
        .assertHasFormErrors(['quantite'])
        .assertSet('step', 'produit');
    assert.equal(await db('stock_items').where('product_id', pates).first(), undefined);
});

test('un code invalide est refusé', async () => {
    await livewire(Scanner).call('lookup', '12ab').assertNotified().assertSet('step', 'attente');
});

test('le catalogue se parcourt par le nom du produit', async () => {
    await livewire(Scanner).call('choose', pates).assertSet('step', 'produit').assertSee('Spaghetti');
});

test('les listes de valeurs viennent des énumérations', async () => {
    const { Lieu, NutriScore, Unite } = await import('../src/enums.ts');
    assert.deepEqual(Lieu.values(), ['frigo', 'congélateur', 'placard', 'cave']);
    assert.equal(NutriScore.from('A').color, 'success');
    assert.equal(NutriScore.from('E').color, 'danger');
    assert.equal(Unite.tryFrom('kg'), null);
});
