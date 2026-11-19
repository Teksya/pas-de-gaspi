import { ObjectionAdapter } from '@navette-js/database';
import { Select, TextInput } from '@navette-js/forms';
import { Resource } from '@navette-js/panels';
import type { Schema } from '@navette-js/schemas';
import { TextColumn, SelectFilter, type Table } from '@navette-js/tables';
import { User } from '../../models/User.ts';

const ROLES: [string, string][] = [['user', 'User'], ['admin', 'Admin']];

// Users sign up or are created with `npx navette make:user`; here you edit their name and role.
export class UserResource extends Resource {
    static slug = 'users';
    static modelLabel = 'user';
    static navigationIcon = 'o-users';
    static navigationSort = 10;
    static recordTitleAttribute = 'name';
    static globallySearchableAttributes = ['name', 'email'];
    static adapter = new ObjectionAdapter(User);
    static policy = { create: () => false };

    static form(schema: Schema): Schema {
        return schema.components([
            TextInput.make('name').required().maxLength(255),
            TextInput.make('email').email().required().maxLength(255).unique({ ignoreRecord: true }),
            Select.make('role').options(ROLES).required(),
        ]);
    }

    static table(table: Table<User>): Table<User> {
        return table
            .columns([
                TextColumn.make<User>('name').searchable().sortable(),
                TextColumn.make<User>('email').searchable(),
                TextColumn.make<User>('role').badge().color((user) => (user.role === 'admin' ? 'warning' : 'gray')),
                TextColumn.make<User>('created_at').dateTime().sortable(),
            ])
            .filters([SelectFilter.make('role').options(ROLES)]);
    }
}
