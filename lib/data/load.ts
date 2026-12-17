import { existsSync } from "node:fs";
import { join } from "node:path";
import { readCsv } from "./csv";
import { TABLE_FILES, type RawTables, type TableName } from "./clean";

/** Read every CSV from the data folder. Fails early, naming the missing file. */
export function readAllTables(dataDir: string): RawTables {
  const out = {} as RawTables;
  for (const [table, file] of Object.entries(TABLE_FILES) as [TableName, string][]) {
    const path = join(dataDir, file);
    if (!existsSync(path)) {
      throw new Error(
        `Missing ${path}. Copy the take-home pack's data/ folder (tables/ and bonus/) into ${dataDir}.`,
      );
    }
    out[table] = readCsv(path);
  }
  return out;
}
