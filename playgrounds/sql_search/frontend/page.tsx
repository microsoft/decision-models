import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import { SQLSearchLab } from "@playgrounds/sql_search/frontend/sql-search-lab";

export const metadata: Metadata = { title: "SQL Search" };

export default async function SQLSearchPage() {
  const installScript = await readFile(path.join(process.cwd(), "public/sql-search/md1_duckdb.py"), "utf8");
  return <SQLSearchLab installScript={installScript} />;
}
