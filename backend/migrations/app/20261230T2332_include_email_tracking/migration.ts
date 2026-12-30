#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/463f9b1ba4567ffc7e03daa943761e37547e47e510f1e6f5ab0cb0b8f74f1570/contract';
import endContract from '../../snapshots/463f9b1ba4567ffc7e03daa943761e37547e47e510f1e6f5ab0cb0b8f74f1570/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/6f977c514f57018311db3aff06ee2bf7a866bbf3ddb1a6e4eb8f7d3cc925ca4f/contract';
import startContract from '../../snapshots/6f977c514f57018311db3aff06ee2bf7a866bbf3ddb1a6e4eb8f7d3cc925ca4f/contract.json' with { type: 'json' };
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
