#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/6f977c514f57018311db3aff06ee2bf7a866bbf3ddb1a6e4eb8f7d3cc925ca4f/contract';
import endContract from '../../snapshots/6f977c514f57018311db3aff06ee2bf7a866bbf3ddb1a6e4eb8f7d3cc925ca4f/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e15fbbb56e65e3e7f867b0cb06f954aafebeae5ec5252ef3af6fba99c8e7157b/contract';
import startContract from '../../snapshots/e15fbbb56e65e3e7f867b0cb06f954aafebeae5ec5252ef3af6fba99c8e7157b/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Favorite',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('fileId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Favorite',
        constraint: 'Favorite_userId_fileId_key',
        columns: ['userId', 'fileId'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
