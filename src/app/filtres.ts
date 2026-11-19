// Filtres partagés par les tableaux.
import { DatePicker } from '@navette-js/forms';
import { Filter } from '@navette-js/tables';

const estUneDate = (valeur: unknown): valeur is string => typeof valeur === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valeur);

/** Un filtre « du ... au ... » sur une colonne de date ou d'heure (colonne qualifiée : « stock_items.expires_on »). */
export function periode(colonne: string, libelle = 'Période') {
    return Filter.make(`periode_${colonne.replace(/\W/g, '_')}`).label(libelle)
        .schema([DatePicker.make('du').label(`${libelle} : du`), DatePicker.make('au').label('au')])
        .query((query, data) => {
            if (estUneDate(data.du)) query.where(colonne, '>=', `${data.du} 00:00:00`);
            if (estUneDate(data.au)) query.where(colonne, '<=', `${data.au} 23:59:59`);
        });
}
