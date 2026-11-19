import { Stat, StatsOverviewWidget } from '@navette-js/panels';
import { db } from '../../database.ts';
import { formater } from '../../services/stock.ts';

const aujourdhui = () => new Date().toISOString().slice(0, 10);
const dans = (jours: number) => new Date(Date.now() + jours * 86_400_000).toISOString().slice(0, 10);

/** Le tableau de bord : ce qu'il faut consommer vite, avant que ça ne parte à la poubelle. */
export class StockStats extends StatsOverviewWidget {
    async getStats() {
        const perimes = await db('stock_items').whereNotNull('expires_on').where('expires_on', '<', aujourdhui()).count({ n: '*' }).first();
        const bientot = await db('stock_items').whereNotNull('expires_on').whereBetween('expires_on', [aujourdhui(), dans(3)]).count({ n: '*' }).first();
        const produits = await db('stock_items').where('quantity', '>', 0).countDistinct({ n: 'product_id' }).first();
        const jetes = await db('stock_movements').where('type', 'jeté').where('created_at', '>=', `${dans(-30)} 00:00:00`).count({ n: '*' }).first();
        const n = (ligne: any) => Number(ligne?.n ?? 0);
        return [
            Stat.make('Périmés', n(perimes)).description(n(perimes) ? 'À jeter ou à cuisiner d\'urgence' : 'Rien de périmé').descriptionIcon(n(perimes) ? 'm-exclamation-triangle' : 'm-check-circle').color(n(perimes) ? 'danger' : 'success'),
            Stat.make('À consommer sous 3 jours', n(bientot)).description(n(bientot) ? 'Propose-toi un menu' : 'Tout est tranquille').descriptionIcon('m-clock').color(n(bientot) ? 'warning' : 'success'),
            Stat.make('Produits en stock', n(produits)).description('Références différentes').descriptionIcon('m-archive-box'),
            Stat.make('Lots jetés (30 jours)', n(jetes)).description('Le gaspillage du mois').descriptionIcon('m-trash').color(n(jetes) ? 'danger' : 'success'),
        ];
    }
}
