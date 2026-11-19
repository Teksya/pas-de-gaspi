import { Action } from '@navette-js/actions';
import { ObjectionAdapter } from '@navette-js/database';
import { CheckboxList, Select, TextInput } from '@navette-js/forms';
import { Notification, Resource } from '@navette-js/panels';
import type { Schema } from '@navette-js/schemas';
import { SelectFilter, TextColumn, type Table } from '@navette-js/tables';
import { db } from '../../database.ts';
import { CategorieMateriel } from '../../enums.ts';
import { Equipment } from '../../models/Equipment.ts';
import { MATERIEL_COURANT } from '../materiel-courant.ts';

// Le matériel de cuisine : Claude Haiku s'en sert pour ne proposer que des recettes réalisables chez toi.
export class EquipmentResource extends Resource {
    static slug = 'materiel';
    static modelLabel = 'matériel';
    static pluralModelLabel = 'matériel';
    static navigationLabel = 'Matériel';
    static navigationIcon = 'o-wrench-screwdriver';
    static navigationSort = 35;
    static recordTitleAttribute = 'name';
    static adapter = new ObjectionAdapter(Equipment);

    static listHeaderActions = () => [
        Action.make('courant').label('Ajouter le matériel courant').icon('o-sparkles').color('gray')
            .modalHeading('Quel matériel as-tu ?').modalDescription('Coche ce que tu possèdes : les doublons sont ignorés. Tu pourras ajouter le reste à la main.')
            .modalSubmitActionLabel('Ajouter')
            .schema([
                CheckboxList.make('noms').label('Matériel')
                    .options(Object.fromEntries(MATERIEL_COURANT.map((m) => [m.nom, `${m.nom} · ${CategorieMateriel.from(m.categorie).label}`])))
                    .columns(2).bulkToggleable(),
            ])
            .action(async ({ data }) => {
                const choisis = new Set(Array.isArray(data.noms) ? data.noms.map(String) : []);
                const maintenant = new Date().toISOString().slice(0, 19).replace('T', ' ');
                let ajoutes = 0;
                for (const m of MATERIEL_COURANT.filter((x) => choisis.has(x.nom))) {
                    if (await db('equipments').where('name', m.nom).first()) continue;
                    await db('equipments').insert({ name: m.nom, category: m.categorie, created_at: maintenant, updated_at: maintenant });
                    ajoutes++;
                }
                Notification.make().success().title(ajoutes ? `${ajoutes} matériel ajouté` : 'Rien de nouveau').send();
            }),
    ];

    static form(schema: Schema): Schema {
        return schema.components([
            TextInput.make('name').label('Matériel').required().maxLength(80).unique({ ignoreRecord: true })
                .placeholder('Mixeur plongeant, cocotte en fonte...'),
            Select.make('category').label('Rayon').options(CategorieMateriel).required().default('cuisson'),
            TextInput.make('notes').label('Remarque (facultatif)').maxLength(200).placeholder('Taille, puissance, 24 cm...').columnSpanFull(),
        ]);
    }

    static table(table: Table): Table {
        return table
            .columns([
                TextColumn.make<Equipment>('name').label('Matériel').searchable().sortable().toggleable(false),
                TextColumn.make<Equipment>('category').label('Rayon').badge(),
                TextColumn.make<Equipment>('notes').label('Remarque').limit(60),
            ])
            .filters([SelectFilter.make('category').label('Rayon').options(CategorieMateriel)])
            .defaultSort('category');
    }
}
