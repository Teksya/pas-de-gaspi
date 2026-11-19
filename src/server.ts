// Entry point: runs the migrations, then serves every panel of src/panels.
import express from 'express';
import { mkdirSync } from 'node:fs';
import { discoverPanels, panelNotFound, panelRouter } from '@navette-js/panels';
import { views } from '@navette-js/support';
import { UploadStore, WireRuntime } from '@navette-js/wire';
import { migrate } from './database.ts';

const key = process.env.APP_KEY;
if (!key) throw new Error('APP_KEY is missing: start the server with `npm run dev` (it reads .env), or copy .env.example to .env and set APP_KEY.');
mkdirSync('storage/public', { recursive: true });

for (const name of await migrate()) console.log(`Migrated ${name}`);
// View components: <x-name> in any view renders src/components/name.ejs (`npx navette make:component name`).
views.components(new URL('./components/', import.meta.url));

const app = express();
// Uploaded files that are public (FileUpload with the public disk).
app.use('/storage', express.static('storage/public', { dotfiles: 'deny', index: false }));
// Each panel has its own runtime (its own Livewire endpoint and components).
const panels = await discoverPanels(new URL('./panels/', import.meta.url));
for (const panel of panels) {
    app.use(panelRouter(panel, new WireRuntime({ key, uploads: new UploadStore('storage/tmp', key) })));
}
app.get('/', (_req, res) => res.redirect('/app'));
// Any other URL: the 404 page of the first panel.
if (panels[0]) app.use(panelNotFound(panels[0]));

const port = Number(process.env.PORT ?? 3000);
app.listen(port, '127.0.0.1', () => {
    console.log(`\n  ${process.env.APP_NAME ?? 'Navette'} is running:`);
    console.log(`  Application  http://127.0.0.1:${port}/app`);
});
