# Architecture

Tankkeeper version 1 is a browser app. The window is React. The records live in IndexedDB behind one storage interface, so a shared backend can be added later without rewriting the pages.

## Principles

1. Livestock and stocking proposals are different collections. A proposal is never listed as an animal in a tank.
2. A missing measurement stays null. Import does not coerce it to zero, and the pages say “Not recorded”.
3. A water test stays an event. The overview calls the newest one a latest recorded test. Removed livestock stays history.
4. Care logs are observations and must say so. Species guidance is reference material and must say so. The two are not shown as the same kind of note.
5. The database belongs to this browser on this device. Refreshing does not clear it, and this version does not sync it.
6. A timezone save, export, or restore is reported as done only after the storage call resolves.

## Storage seam

`TankkeeperStore` is the seam the interface calls. `src/storage/indexeddb.ts` is the only module that opens IndexedDB. Tests use an in-memory store with the same methods.

Schema version 1 is created by the first migration. A later version appends a step and raises `SCHEMA_VERSION`. The opener runs only the steps between the stored version and the current one.

On a first open, settings are inserted only when they are missing. A later save does not invent a timezone by overwriting a record it could not read, unless you explicitly save one.

If a stored row cannot be validated, it is hidden and named. It is not shown as zero, and export is blocked so a partial file cannot later wipe the unreadable row.

## Backup files

A backup is JSON:

- `format`: `tankkeeper-backup`
- `formatVersion`: `1`
- `schemaVersion`: `1`

Import validates the file and shows counts, warnings, and errors. Choosing a file does not write anything. Restore runs only after the confirmation control is checked and the replace button is pressed. The acknowledgement is checked again inside the store. One transaction clears the collections and writes the file. A missing collection is refused, because absence is not the same as an empty list. An empty list is explicit and, after confirmation, removes those records.

## Time and units

Timestamps are stored as UTC ISO strings with an offset. A date without a time is rejected rather than stored as midnight. Calendar dates such as an acquisition day stay `YYYY-MM-DD`. The default display zone is Africa/Johannesburg. Volume, length, and temperature are litres, centimetres, and Celsius. This version does not convert other units.

## Layout

| Path | Role |
| --- | --- |
| `src/ui` | Shell, navigation, section pages, settings |
| `src/domain` | Record types, display copy, counts that refuse to invent totals |
| `src/storage` | Interface, IndexedDB adapter, migrations, backup validation |
| `src/styles` | Plain CSS |
