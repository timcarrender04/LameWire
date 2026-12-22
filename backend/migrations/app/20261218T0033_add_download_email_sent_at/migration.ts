#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/b518dc4c6822b7c72a3fcb6c05735ee3307374d6e99d4793a89c5985608918a3/contract';
import endContract from '../../snapshots/b518dc4c6822b7c72a3fcb6c05735ee3307374d6e99d4793a89c5985608918a3/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e15fbbb56e65e3e7f867b0cb06f954aafebeae5ec5252ef3af6fba99c8e7157b/contract';
import startContract from '../../snapshots/e15fbbb56e65e3e7f867b0cb06f954aafebeae5ec5252ef3af6fba99c8e7157b/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Order',
        column: col('downloadEmailSentAt', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
