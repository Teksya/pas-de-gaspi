import { ObjectionAdapter } from '@navette-js/database';
import { Select, Textarea, TextInput } from '@navette-js/forms';
import { Resource } from '@navette-js/panels';
import { Section, type Schema } from '@navette-js/schemas';
import { ImageColumn, SelectColumn, SelectFilter, TernaryFilter, TextColumn, type Table } from '@navette-js/tables';
import { Nova, NutriScore, Preference, Unite } from '../../enums.ts';
import { Product } from '../../models/Product.ts';

// Le catalogue : les produits déjà scannés ou saisis, pour ne jamais les ressaisir.
export class ProductResource extends Resource {
    static slug = 'produits';
    static modelLabel = 'produit';
    static pluralModelLabel = 'produits';
    static navigationLabel = 'Catalogue';
    static navigationIcon = 'o-tag';
    static navigationSort = 30;
    static recordTitleAttribute = 'name';
    static globallySearchableAttributes = ['name', 'brand', 'barcode'];
    static adapter = new ObjectionAdapter(Product);

    static form(schema: Schema): Schema {
        return schema.components([
            Section.make('Produit').schema([
                TextInput.make('name').label('Nom').required().maxLength(255),
                TextInput.make('brand').label('Marque').maxLength(255),
                TextInput.make('barcode').label('Code-barres').regex(/^\d{8,14}$/).unique({ ignoreRecord: true })
                    .helperText('8 à 14 chiffres. Laisse vide si le produit n\'en a pas.'),
                Select.make('preference').label('Ton avis').options(Preference).placeholder('Neutre')
                    .helperText('Les aliments favoris et à éviter guident les menus proposés par Claude.'),
                Select.make('unit').label('Compté en').options(Unite).required().default('unité'),
                TextInput.make('package_size').label('Contenu d\'un emballage').numeric().minValue(0.01).required().default(1)
                    .helperText('Dans l\'unité choisie : 500 pour un paquet de 500 g, 4 pour 4 yaourts.'),
                TextInput.make('package_label').label('Libellé de l\'emballage').maxLength(100),
            ]).columns(2),
            Section.make('Informations nutritionnelles').schema([
                Select.make('nutriscore').label('Nutri-Score').options(NutriScore),
                Select.make('nova_group').label('Groupe NOVA (transformation)').options(Nova),
                Textarea.make('ingredients').label('Composition').rows(3),
                TextInput.make('allergens').label('Allergènes').maxLength(500),
                TextInput.make('traces').label('Traces éventuelles').maxLength(500),
            ]).columns(2).collapsible(),
        ]);
    }

    static table(table: Table): Table {
        return table
            .columns([
                ImageColumn.make<Product>('image_url').label('').getStateUsing(({ record }) => record.image_url),
                TextColumn.make<Product>('name').label('Produit').searchable().sortable().toggleable(false)
                    .description((p) => [p.brand, p.package_label].filter(Boolean).join(' · ')),
                // `as never` : le type de SelectColumn (Navette beta 9) n'est pas assignable à Column dans la liste des colonnes.
                SelectColumn.make('preference').label('Ton avis').options(Preference).placeholder('Neutre') as never,
                TextColumn.make<Product>('nutriscore').label('Nutri-Score').badge(),
                TextColumn.make<Product>('allergens').label('Allergènes').limit(40).toggleable(true, { isToggledHiddenByDefault: true }),
                TextColumn.make<Product>('barcode').label('Code-barres').searchable().toggleable(true, { isToggledHiddenByDefault: true }),
                TextColumn.make<Product>('source').label('Source').badge().color('gray').toggleable(true, { isToggledHiddenByDefault: true }),
            ])
            .filters([
                SelectFilter.make('preference').label('Ton avis').options(Preference),
                SelectFilter.make('nutriscore').label('Nutri-Score').options(NutriScore),
                SelectFilter.make('nova_group').label('Transformation (NOVA)').options(Nova),
                SelectFilter.make('unit').label('Compté en').options(Unite),
                SelectFilter.make('source').label('Source').options({ 'Open Food Facts': 'Open Food Facts', manuel: 'Saisi à la main' }),
                TernaryFilter.make('allergens').label('Allergènes').placeholder('Tous').trueLabel('Avec allergènes').falseLabel('Sans allergènes')
                    .queries({
                        true: (q) => q.whereNotNull('products.allergens').where('products.allergens', '!=', ''),
                        false: (q) => q.where((sous: any) => sous.whereNull('products.allergens').orWhere('products.allergens', '')),
                        blank: (q) => q,
                    }),
            ])
            .defaultSort('name');
    }
}
