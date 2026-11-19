// Tests du matériel de cuisine et de l'affichage visuel des recettes.
import './setup.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { TestAction, actingAs, livewire, setCurrentPanel } from '@navette-js/panels/testing';
import { db, migrate } from '../src/database.ts';
import app from '../src/panels/app.ts';
import { EquipmentResource } from '../src/app/resources/EquipmentResource.ts';
import { MealItemResource } from '../src/app/resources/MealItemResource.ts';
import { iconeIngredient, iconeUstensile, NOMS_ICONES, normaliser, svg } from '../src/app/icones.ts';
import { imageDe, pastillesEtape, possede, tuilesIngredients, tuilesUstensiles } from '../src/app/resources/MealItem/visuel.ts';
import { consigne, materiel } from '../src/services/recettes.ts';
import { MATERIEL_COURANT } from '../src/app/materiel-courant.ts';

const RECETTE = {
    personnes: 2, preparation_min: 10, cuisson_min: 20,
    ustensiles: ['Poêle antiadhésive', 'Planche à découper et couteau', 'Mixeur plongeant', 'Four préchauffé à 180 °C', 'Cocotte en fonte'],
    ingredients: [
        { nom: 'Jambon blanc (Fleury Michon)', quantite: '120 g', origine: 'stock' as const },
        { nom: 'Carottes', quantite: '2', origine: 'a_acheter' as const },
        { nom: 'Sel', quantite: '1 pincée', origine: 'placard' as const },
    ],
    etapes: [], astuces: '',
};

before(async () => {
    await migrate();
    const [id] = await db('users').insert({ name: 'Ada', email: 'ada@example.test', password: '-', role: 'admin' });
    setCurrentPanel(app);
    actingAs({ id, name: 'Ada', email: 'ada@example.test' });
});
after(() => db.destroy());

test('toutes les icônes de cuisine existent', () => {
    for (const nom of [...NOMS_ICONES, 'check', 'triangle-alert']) assert.match(svg(nom), /^<svg/, `icône manquante : ${nom}`);
});

test('chaque ustensile et ingrédient reçoit un dessin parlant', () => {
    assert.equal(iconeUstensile('Poêle antiadhésive'), 'cooking-pot');
    assert.equal(iconeUstensile('Mixeur plongeant'), 'blender');
    assert.equal(iconeUstensile('Four préchauffé à 180 °C'), 'flame');
    assert.equal(iconeUstensile('Planche à découper'), 'scissors');
    assert.equal(iconeUstensile('Truc inconnu'), 'chef-hat');
    assert.equal(iconeIngredient('Filets de poulet'), 'drumstick');
    assert.equal(iconeIngredient('Crème fraîche épaisse'), 'milk');
    assert.equal(iconeIngredient('Carottes'), 'carrot');
    assert.equal(iconeIngredient('Pommes de terre'), 'sprout');
    assert.equal(iconeIngredient('Pomme'), 'apple');
    assert.equal(iconeIngredient('Spaghetti'), 'wheat');
    assert.equal(normaliser('Crème fraîche'), 'creme fraiche');
});

test("la photo du produit sert à illustrer l'ingrédient du stock", () => {
    const images = [{ nom: 'jambon blanc', url: 'https://images.example/jambon.jpg' }, { nom: 'jambon', url: 'https://images.example/autre.jpg' }];
    assert.equal(imageDe('Jambon blanc (Fleury Michon)', images), 'https://images.example/jambon.jpg'); // le nom le plus précis gagne
    assert.equal(imageDe('Carottes', images), null);
    const html = tuilesIngredients(RECETTE.ingredients, images);
    assert.match(html, /<img src="https:\/\/images\.example\/jambon\.jpg"/);
    assert.match(html, /À acheter/);
    assert.match(html, /<svg/); // carottes : pas de photo, un dessin
    assert.doesNotMatch(html, /autre\.jpg/);
});

test("rien n'est injecté dans le HTML des tuiles", () => {
    const html = tuilesIngredients([{ nom: '<script>alert(1)</script>', quantite: '"><img src=x>', origine: 'stock' }], [{ nom: 'script', url: 'x" onerror="alert(1)' }]);
    assert.doesNotMatch(html, /<script>/);
    assert.doesNotMatch(html, /<img src=x>/);
    assert.doesNotMatch(html, /onerror="alert/);
    assert.match(html, /&lt;script&gt;/);
});

test("les ustensiles montrent ceux qu'on a et ceux qui manquent", () => {
    assert.equal(possede('Mixeur plongeant', []), null); // rien d'enregistré : on ne dit rien
    assert.equal(possede('Mixeur plongeant', ['Mixeur plongeant']), true);
    assert.equal(possede('Poêle antiadhésive', ['Poêle antiadhésive 28 cm']), true);
    assert.equal(possede('Cocotte en fonte', ['Poêle antiadhésive']), false);
    assert.equal(possede('Couteau de cuisine', ['Four']), true); // un essentiel est toujours là
    const html = tuilesUstensiles(RECETTE.ustensiles, ['Poêle antiadhésive']);
    assert.match(html, /Tu l'as/);
    assert.match(html, /Il te manque/);
    assert.doesNotMatch(tuilesUstensiles(RECETTE.ustensiles, []), /Il te manque/);
});

test('une étape montre en pastilles les outils, les ingrédients et la température', () => {
    const html = pastillesEtape('Faire dorer le jambon dans la poêle, puis enfourner à 180 °C.', RECETTE, []);
    assert.match(html, /180 °C/);
    assert.match(html, /Poêle antiadhésive/);
    assert.match(html, /Jambon blanc/);
    assert.doesNotMatch(html, /Mixeur/);
    assert.equal(pastillesEtape('Laisser reposer.', RECETTE, []), '');
});

test("le matériel enregistré est transmis à Claude, avec la règle pour ne rien demander d'autre", async () => {
    assert.deepEqual(await materiel(), []);
    assert.equal(consigne({ jours: 1, personnes: 1, repas: 'midi', contraintes: '' }, 'stock').question.includes('matériel'), false);
    const maintenant = '2026-11-18 12:00:00';
    await db('equipments').insert([
        { name: 'Four', category: 'four', created_at: maintenant, updated_at: maintenant },
        { name: 'Poêle antiadhésive', category: 'cuisson', created_at: maintenant, updated_at: maintenant },
    ]);
    const { systeme, question } = consigne({ jours: 1, personnes: 1, repas: 'midi', contraintes: '' }, 'stock', '', await materiel());
    assert.match(question, /Mon matériel de cuisine : Poêle antiadhésive, Four\./);
    assert.match(systeme, /Ne propose que des recettes réalisables avec ce matériel/);
});

test('la page Matériel liste, ajoute le matériel courant sans doublon et le filtre', async () => {
    const page = EquipmentResource.getPages().index;
    await livewire(page).assertOk().assertSee('Four').assertSee('Poêle antiadhésive').assertSee('Ajouter le matériel courant');
    await livewire(page).callAction(TestAction.make('courant'), { noms: ['Four', 'Mixeur plongeant', 'Wok'] }).assertNotified();
    assert.deepEqual((await db('equipments').whereIn('name', ['Four', 'Mixeur plongeant', 'Wok']).pluck('name')).sort(), ['Four', 'Mixeur plongeant', 'Wok']);
    assert.equal((await db('equipments').where('name', 'Four')).length, 1); // pas de doublon
    const four = (await db('equipments').where('name', 'Four').first()).id;
    const wok = (await db('equipments').where('name', 'Wok').first()).id;
    await livewire(page).filterTable('category', 'four').assertCanSeeTableRecords([four]).assertCanNotSeeTableRecords([wok]);
    assert.ok(MATERIEL_COURANT.length >= 30);
});

test('la page recette affiche les tuiles du matériel et des ingrédients', async () => {
    const [plan] = await db('meal_plans').insert({ title: 'Test', request: '{}', result: '{}', created_at: '2026-11-18 12:00:00', updated_at: '2026-11-18 12:00:00' });
    await db('products').insert({ name: 'Jambon blanc', unit: 'g', package_size: 200, source: 'manuel', image_url: 'https://images.example/jambon.jpg' });
    const [repas] = await db('meal_items').insert({
        meal_plan_id: plan, position: 0, jour: 'Jour 1', moment: 'midi', titre: 'Jambon poêlé', fait: 0, created_at: '2026-11-18 12:00:00', updated_at: '2026-11-18 12:00:00',
        recette: JSON.stringify({ ...RECETTE, etapes: [{ phase: 'Cuisson', titre: 'Dorer', texte: 'Dorer le jambon dans la poêle à 180 °C.', duree_min: 5 }] }),
    });
    await livewire(MealItemResource.getPages().recette, { record: repas }).assertOk()
        .assertSee('Mixeur plongeant').assertSee("Tu l'as").assertSee('Il te manque').assertSee('jambon.jpg').assertSee('Dans ton stock');
});
