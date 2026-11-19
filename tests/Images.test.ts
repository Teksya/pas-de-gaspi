// Tests des vraies photos : fournisseurs (simulés), cache, pauses, sécurité des adresses et rendu des tuiles.
import './setup.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { db, migrate } from '../src/database.ts';
import { chercher, cle, oublierLaLimite, oublierLaListe, photos, reglerPause, terme, urlSure, utiliserFetch } from '../src/services/images.ts';
import { ingredientConnu, ingredientEnAnglais, ustensileEnAnglais } from '../src/services/traduction.ts';
import { pastillesEtape, tuilesIngredients, tuilesUstensiles } from '../src/app/resources/MealItem/visuel.ts';

const LISTE = ['Carrots', 'Chicken Breast', 'Chicken', 'Double Cream', 'Cream Cheese', 'Olive Oil', 'Salt', 'Black Pepper', 'Tomatoes', 'Basil'];
const MEALDB = (nom: string) => `https://www.themealdb.com/images/ingredients/${encodeURIComponent(nom)}-small.png`;
const PEXELS = 'https://images.pexels.com/photos/1/pexels-photo-1.jpeg?auto=compress&h=350';
const appels: string[] = [];
let pexelsRepond: 'photo' | '429' | 'rien' = 'photo';
let mealdbLimite = false;

/** De faux fournisseurs : TheMealDB (liste d'ingrédients) et Pexels (recherche) ; tout autre appel est une erreur. */
function faux() {
    utiliserFetch(async (adresse, init) => {
        const u = new URL(adresse);
        appels.push(`${u.hostname}${u.pathname}${u.hostname === 'api.pexels.com' ? '?' + u.searchParams.get('query') : ''}`);
        if (u.hostname === 'www.themealdb.com') {
            if (mealdbLimite) return new Response('Too many', { status: 429, headers: { 'retry-after': '90' } });
            return new Response(JSON.stringify({ meals: LISTE.map((strIngredient) => ({ strIngredient })) }), { status: 200 });
        }
        if (u.hostname === 'api.pexels.com') {
            assert.equal((init?.headers as Record<string, string>).Authorization, 'cle-de-test'); // la clé part dans l'en-tête, pas dans l'adresse
            if (pexelsRepond === '429') return new Response('Too many', { status: 429, headers: { 'retry-after': '120' } });
            return new Response(JSON.stringify({ photos: pexelsRepond === 'photo' ? [{ src: { medium: 'https://evil.example/x.jpg' } }, { src: { medium: PEXELS } }] : [] }), { status: 200 });
        }
        throw new Error(`appel inattendu : ${adresse}`);
    });
}

before(async () => { await migrate(); reglerPause(0); process.env.PEXELS_API_KEY = 'cle-de-test'; });
after(async () => { utiliserFetch(null); delete process.env.PEXELS_API_KEY; await db.destroy(); });

const repartir = () => { appels.length = 0; oublierLaLimite(); oublierLaListe(); pexelsRepond = 'photo'; mealdbLimite = false; faux(); };

test('les ingrédients et ustensiles courants sont traduits pour les sites de photos', () => {
    assert.equal(ingredientEnAnglais('Filets de poulet fermier'), 'chicken breast');
    assert.equal(ingredientEnAnglais('Crème fraîche épaisse'), 'double cream');
    assert.equal(ingredientEnAnglais("Huile d'olive"), 'olive oil');
    assert.equal(ingredientEnAnglais('Pommes de terre'), 'potatoes');
    assert.equal(ingredientEnAnglais('Concentré de tomates'), 'tomato puree'); // avant « tomates »
    assert.equal(ingredientEnAnglais('Machin inconnu'), null);
    assert.equal(ustensileEnAnglais('Poêle antiadhésive'), 'frying pan');
    assert.equal(ustensileEnAnglais('Planche à découper et couteau'), 'cutting board');
    assert.equal(ustensileEnAnglais('Plat allant au four (type plat à gratin)'), 'baking dish');
    assert.equal(ustensileEnAnglais('Four préchauffé à 180 °C'), 'oven');
});

test("le nom de TheMealDB le plus proche est choisi (le même mot d'abord, sinon le plus court qui le contient)", () => {
    assert.equal(ingredientConnu('carrots', LISTE), 'Carrots');
    assert.equal(ingredientConnu('chicken breast', LISTE), 'Chicken Breast');
    assert.equal(ingredientConnu('carrot', LISTE), 'Carrots'); // singulier
    assert.equal(ingredientConnu('cream', LISTE), 'Double Cream'); // le plus court qui contient « cream »
    assert.equal(ingredientConnu('unicorn', LISTE), null);
});

test('le mot cherché et la clé du cache sont nettoyés', () => {
    assert.equal(terme('120 g de Jambon blanc (Fleury Michon)', 'ingredient'), 'jambon blanc');
    assert.equal(terme('Plat allant au four (type plat à gratin)', 'ustensile'), 'plat à gratin');
    assert.equal(cle({ nom: 'Crème fraîche épaisse', genre: 'ingredient' }), 'ingredient:creme fraiche epaisse');
});

test('seules les photos de TheMealDB et de Pexels sont acceptées (plus Wikipédia, ni aucun autre site)', () => {
    assert.equal(urlSure(MEALDB('Carrots')), MEALDB('Carrots'));
    assert.equal(urlSure(PEXELS), PEXELS);
    assert.equal(urlSure('https://upload.wikimedia.org/x.jpg'), null);
    assert.equal(urlSure('https://evil.example/x.jpg'), null);
    assert.equal(urlSure('http://www.themealdb.com/images/ingredients/Carrots.png'), null);
    assert.equal(urlSure('https://images.pexels.com/x.svg'), null);
    assert.equal(urlSure('javascript:alert(1)'), null);
    assert.equal(urlSure(null), null);
});

test('un ingrédient prend la photo de TheMealDB, sans toucher à Pexels', async () => {
    repartir();
    assert.equal(await chercher({ nom: 'Carottes', genre: 'ingredient' }), MEALDB('Carrots'));
    assert.equal(await chercher({ nom: 'Filets de poulet fermier', genre: 'ingredient' }), MEALDB('Chicken Breast'));
    assert.equal(await chercher({ nom: 'Basilic', genre: 'ingredient', en: 'basil' }), MEALDB('Basil'));
    assert.ok(!appels.some((a) => a.startsWith('api.pexels.com')));
    assert.equal(appels.filter((a) => a.includes('list.php')).length, 1); // la liste n'est chargée qu'une fois
});

test("un ingrédient inconnu de TheMealDB passe à Pexels, qui donne une photo d'un site autorisé", async () => {
    repartir();
    assert.equal(await chercher({ nom: 'Poivrons rouges', genre: 'ingredient', en: 'dragon fruit' }), PEXELS); // la première photo venait d'un autre site : ignorée
    assert.ok(appels.includes('api.pexels.com/v1/search?dragon fruit ingredient'));
});

test("les ustensiles viennent de Pexels, et restent sans photo quand il n'y a pas de clé", async () => {
    repartir();
    assert.equal(await chercher({ nom: 'Poêle antiadhésive', genre: 'ustensile' }), PEXELS);
    assert.ok(appels.includes('api.pexels.com/v1/search?frying pan kitchen'));
    delete process.env.PEXELS_API_KEY;
    appels.length = 0;
    assert.equal(await chercher({ nom: 'Saladier', genre: 'ustensile' }), null);
    assert.deepEqual(appels, []); // aucun appel : mieux vaut un dessin qu'une mauvaise photo
    process.env.PEXELS_API_KEY = 'cle-de-test';
});

test("les photos sont gardées en base : on ne cherche qu'une fois", async () => {
    repartir();
    const demandes = [{ nom: 'Carottes', genre: 'ingredient' as const }, { nom: 'Poêle antiadhésive', genre: 'ustensile' as const }];
    const photo = await photos(demandes);
    assert.equal(photo('Carottes', 'ingredient'), MEALDB('Carrots'));
    assert.equal(photo('Poêle antiadhésive', 'ustensile'), PEXELS);
    const avant = appels.length;
    const encore = await photos(demandes);
    assert.equal(encore('Carottes', 'ingredient'), MEALDB('Carrots'));
    assert.equal(appels.length, avant); // rien de plus sur Internet
});

test("quand un fournisseur répond 429, on passe au suivant, on le laisse tranquille, et rien de faux n'est gardé", async () => {
    repartir();
    mealdbLimite = true;
    assert.equal(await chercher({ nom: 'Carottes', genre: 'ingredient' }), PEXELS); // TheMealDB refuse : Pexels prend le relais
    const appelsMealDb = appels.filter((a) => a.startsWith('www.themealdb.com')).length;
    assert.equal(appelsMealDb, 1);
    await chercher({ nom: 'Tomates', genre: 'ingredient' });
    assert.equal(appels.filter((a) => a.startsWith('www.themealdb.com')).length, appelsMealDb); // pas d'insistance pendant la pause
    repartir(); // tout le monde refuse : une erreur, donc rien n'est mis en cache
    mealdbLimite = true;
    pexelsRepond = '429';
    const photo = await photos([{ nom: 'Brocoli', genre: 'ingredient' }], 500);
    assert.equal(photo('Brocoli', 'ingredient'), null);
    assert.equal(await db('image_cache').where('cle', 'ingredient:brocoli').first(), undefined);
});

test("les tuiles montrent la vraie photo, et un dessin quand il n'y en a pas", () => {
    const photo = (nom: string) => (nom === 'Carottes' ? MEALDB('Carrots') : nom === 'Poêle' ? PEXELS : null);
    const ingredients = [
        { nom: 'Carottes', quantite: '2', origine: 'a_acheter' as const },
        { nom: 'Brocoli', quantite: '1', origine: 'a_acheter' as const },
    ];
    const html = tuilesIngredients(ingredients, [], photo);
    assert.ok(html.includes(`<img src="${MEALDB('Carrots')}"`));
    assert.match(html, /<svg/); // le brocoli n'a pas de photo : dessin
    const ustensiles = tuilesUstensiles(['Poêle', 'Saladier'], [], photo);
    assert.ok(ustensiles.includes('pexels-photo-1.jpeg'));
    assert.match(ustensiles, /<svg/);
    const recette = { personnes: 2, preparation_min: 0, cuisson_min: 0, ustensiles: ['Poêle'], ingredients, etapes: [], astuces: '' };
    assert.match(pastillesEtape('Faire revenir les carottes dans la poêle.', recette, [], photo), /<img /);
});
