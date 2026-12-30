#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/463f9b1ba4567ffc7e03daa943761e37547e47e510f1e6f5ab0cb0b8f74f1570/contract';
import startContract from '../../snapshots/463f9b1ba4567ffc7e03daa943761e37547e47e510f1e6f5ab0cb0b8f74f1570/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/8fbd54df0f22aa0bf082a286b5119cdac73fa13ae4dcdb574d83b4cd8fa57401/contract';
import endContract from '../../snapshots/8fbd54df0f22aa0bf082a286b5119cdac73fa13ae4dcdb574d83b4cd8fa57401/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Purchase',
        columns: [
          col('amount', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('currency', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('fileIds', 'text[]', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('guestEmail', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('orderId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('purchasedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('stripeSessionId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['orderId']),
          checkExpression(
            'Purchase_fileIds_elem_not_null_0e7847db',
            sql`array_position("fileIds", NULL) IS NULL`,
          ),
        ],
      }),
      this.addColumn({
        schema: 'public',
        table: 'Order',
        column: col('userId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addUnique({
        schema: 'public',
        table: 'Purchase',
        constraint: 'Purchase_stripeSessionId_key',
        columns: ['stripeSessionId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Purchase',
        index: 'Purchase_guestEmail_idx_623f635a',
        columns: ['guestEmail'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Purchase',
        index: 'Purchase_userId_purchasedAt_idx_a68bff61',
        columns: ['userId', 'purchasedAt'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
