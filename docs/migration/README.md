# Migration reference

The contract for moving Wealth from the Node app to `wealth-ui` + `wealth-bff` + `wealth-bss`. The plan (order, scope, screens) is
[plans/2026-11-26-module-migration-plan.md](../plans/2026-11-26-module-migration-plan.md); the architecture and data rules are
[plans/2026-11-25-wealth-migration-design.md](../plans/2026-11-25-wealth-migration-design.md). This folder holds the detail each module is built from.

| Document | What it answers | How it is made |
|---|---|---|
| [data-model.md](data-model.md) | The tree with the user at the core: user → bank → account → balance, investments by type, liabilities, interest; the gaps against that shape | by hand from the live schema |
| [kafka-redis.md](kafka-redis.md) | Which writes are saved in the background through Kafka and which at once; topics and messages; the Redis read models that GET APIs read; summary counters instead of counting rows on every request; failure handling; build order | by hand, from the owner's request |
| [api-list.md](api-list.md) | Every API (110 over HTTP, 5 scheduled jobs): path, access, request and response DTO, old route, tables read and written, state | by hand from the old routes |
| [screens.md](screens.md) | Which APIs each of the 21 screens calls, on open and per action; which APIs are shared; which have no screen | by hand from every `/api/` call in `app.js`, `offers.js`, `interest.js` |
| [dtos.md](dtos.md) | Fields and rules of every request and response | from the fields the old handlers read |
| [entities.md](entities.md) | One BSS entity per table, with Java types | **generated** |
| [tables.md](tables.md) | All 68 tables and 3 views: columns, types, null, defaults, keys, indexes, owning module | **generated** |
| [db-review.md](db-review.md) | Duplicate risk and index gaps, the same fact stored twice, rules for every new query | **generated**, with a written part |

## Regenerating the schema documents

`tables.md`, `entities.md` and `db-review.md` are written by `scripts/db/SchemaDoc.java` from the live schema. It only reads (`information_schema`,
`pg_constraint`, `pg_indexes`) and prints counts, never values. Run it after any migration, from the repo root, with the database settings in the
environment and the Postgres JDBC driver on the class path:

```
java -cp <postgresql-42.x.jar> scripts/db/SchemaDoc.java docs/migration
```

It needs `WEALTH_JDBC_URL`, `WEALTH_DB_USERNAME`, `WEALTH_DB_PASSWORD`. Do not edit the generated files by hand.

## No duplicates, index friendly

Two checks, one for the schema and one for the data:
- **Schema:** [db-review.md](db-review.md) lists tables with nothing stopping a repeated row, `user_id` and foreign keys without an index, and the facts
  stored in both the v1 and v2 models.
- **Data:** `scripts/db/audit-duplicates.sql` (read only) finds rows that look duplicated today: identical transactions, more than one active
  position for the same holding, child rows whose `user_id` disagrees with the parent, more than one open-ended interest rate. Every query should
  return 0 rows; run it before the data move and after each module's parity check.

The rules every new query follows are in [db-review.md](db-review.md) §6.

## State on 2026-11-26

- Built: customers (5 of 6 APIs) and the health checks. Everything else is to build, module by module, in the plan's order.
- Schema frozen until the cut-over (design D-1, D7): index and key fixes found here go in as migrations after it, unless the owner decides otherwise.

## Built so far (data layer)

| Module | Entities | DAO interface and DaoImple | DTOs |
|---|---|---|---|
| customers | `WealthUserEntity`, `WealthUserCredentialEntity` | `IfWealthUserDao` | `…dto.customer` |
| admin | `WealthRoleMenuEntity`, `WealthSnapshotEntity` | `IfWealthRoleDao`, `IfWealthSnapshotDao`; **service, controller, BFF and UI built** (3 APIs, Settings and Records screens) | `…dto.admin` (7) |
| accounts | `WealthAccountEntity`, `WealthAccountSubtypeEntity`, `WealthAccountBalanceEntity`, `WealthAccountSplitEntity`, `WealthAccountSplitBalanceEntity`, `WealthAccountSplitMoveEntity` | `IfWealthAccountDao`, `IfWealthAccountBalanceDao`, `IfWealthAccountSplitDao` (reads only) | `…dto.account` (16) and `IdRequestDto`, `AccountIdRequestDto` |

Every write DaoImple extends `WealthBaseDaoImple` and sets `wealth.actor` first, in the same transaction (the audit log and the external-balance guard
of migration 0012 read it). The 21 queries were parsed against the live schema without executing them, and every returned column maps to an entity
field. Services, controllers and the BFF side come next.

**Audit columns:** every entity extends `GenericEntity` with `crtdDt`, `crtdBy`, `updtDt`, `updtBy` (GrowX names). Migration 0054, its check script and
its test are written but not applied; see [data-model.md](data-model.md) §6.
