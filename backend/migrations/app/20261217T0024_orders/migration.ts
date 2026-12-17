#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/e15fbbb56e65e3e7f867b0cb06f954aafebeae5ec5252ef3af6fba99c8e7157b/contract';
import endContract from '../../snapshots/e15fbbb56e65e3e7f867b0cb06f954aafebeae5ec5252ef3af6fba99c8e7157b/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'Order',
        columns: [
          col('amount', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('cancelUrl', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('currency', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('fileId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('idempotencyKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('productName', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('requestKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('sessionUrl', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('pending'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('stripeSessionId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('successUrl', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Order_status_check_97317016',
            sql`"status" IN ('pending', 'paid', 'failed')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'StripeEvent',
        columns: [
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('processedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Order',
        constraint: 'Order_idempotencyKey_key',
        columns: ['idempotencyKey'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Order',
        constraint: 'Order_requestKey_key',
        columns: ['requestKey'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Order',
        constraint: 'Order_stripeSessionId_key',
        columns: ['stripeSessionId'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
