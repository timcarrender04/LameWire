#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/463f9b1ba4567ffc7e03daa943761e37547e47e510f1e6f5ab0cb0b8f74f1570/contract';
import endContract from '../../snapshots/463f9b1ba4567ffc7e03daa943761e37547e47e510f1e6f5ab0cb0b8f74f1570/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/b518dc4c6822b7c72a3fcb6c05735ee3307374d6e99d4793a89c5985608918a3/contract';
import startContract from '../../snapshots/b518dc4c6822b7c72a3fcb6c05735ee3307374d6e99d4793a89c5985608918a3/contract.json' with { type: 'json' };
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
