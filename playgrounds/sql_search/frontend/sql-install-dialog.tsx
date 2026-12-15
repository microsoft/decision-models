"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Check, Copy, Download, X } from "lucide-react";
import { useState } from "react";

export function SQLInstallDialog({ script }: { script: string }) {
  const [copyState, setCopyState] = useState<"idle" | "copying" | "copied" | "failed">("idle");

  async function copy() {
    setCopyState("copying");
    try {
      await navigator.clipboard.writeText(script);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  return <Dialog.Root onOpenChange={() => setCopyState("idle")}>
    <Dialog.Trigger asChild>
      <button className="playground-secondary sql-search-install-trigger" aria-label="Install SQL functions">
        <Download size={13} aria-hidden="true" /> Install
      </button>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="dialog-overlay" />
      <Dialog.Content className="dialog-content sql-search-install-dialog">
        <div className="sql-search-install-heading">
          <Dialog.Title>Use MD1 in your DuckDB</Dialog.Title>
          <Dialog.Close asChild><button className="icon-button" aria-label="Close SQL installation guide"><X size={18} aria-hidden="true" /></button></Dialog.Close>
        </div>
        <Dialog.Description>
          One self-contained Python script for md1_prob() and md1(). No Pi demos library, repository checkout, or SDK required.
        </Dialog.Description>
        <div className="sql-search-install-body">
          <div className="sql-search-install-note">
            Python UDFs, not a published DuckDB extension. No SQL INSTALL command, PostgreSQL, or separate MD1 endpoint is required.
            Functions are connection-local and must be registered for each query.
          </div>
          <section aria-labelledby="sql-install-setup">
            <h3 id="sql-install-setup">1. Install three dependencies</h3>
            <p>Use Python 3.12+ in your own environment. The script includes the dependency command and all function definitions.</p>
            <pre><code>python -m pip install &quot;duckdb&gt;=1.4,&lt;2&quot; &quot;pyarrow&gt;=21,&lt;24&quot; &quot;httpx&gt;=0.28,&lt;1&quot;</code></pre>
          </section>
          <section aria-labelledby="sql-install-config">
            <h3 id="sql-install-config">2. Configure Foundry and sign in</h3>
            <p>Run <code>az login</code> with an account that has Cognitive Services User on your Foundry resource; the script fetches an Entra token from the Azure CLI, or uses <code>AZURE_ENTRA_TOKEN</code> if you set one. Export <code>FOUNDRY_ENDPOINT</code> and <code>FOUNDRY_DEPLOYMENT</code> for your own resource. There are no default endpoints or models, and the script does not load .env files automatically. Never put credentials in SQL or browser code.</p>
          </section>
          <section aria-labelledby="sql-install-example">
            <div className="sql-search-install-example-heading">
              <h3 id="sql-install-example">3. Copy the complete script</h3>
              <button className="playground-secondary" onClick={() => void copy()} disabled={copyState === "copying"}>
                {copyState === "copied" ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                {copyState === "copying" ? "Copying..." : copyState === "copied" ? "Copied" : "Copy Python"}
              </button>
            </div>
            <p>Save anywhere as <code>md1_duckdb.py</code> and run <code>python md1_duckdb.py</code>. Replace the sample table with your own tables, or use <code>duckdb.connect(&quot;your.db&quot;)</code> for an existing database.</p>
            <pre tabIndex={0} aria-label="Complete DuckDB Python script"><code>{script}</code></pre>
            {copyState === "copied" && <p role="status">Complete Python script copied.</p>}
            {copyState === "failed" && <p role="alert">Could not copy. Select the complete script and copy it manually.</p>}
          </section>
          <p>Use a fresh <code>md1_query</code> block for each query and fetch all results inside it. It removes the functions on exit and never creates the demo corpus in your database. This synchronous Python script is not a native extension for the DuckDB CLI or Node.js.</p>
          <p className="sql-search-install-note">Text is sent to your configured Pi backend and may incur model usage. SQL LIMIT does not cap inference. This helper keeps the 500-pair budget and input validation, but does not apply the playground&apos;s SQL sandbox, worker isolation, quotas, or whole-query deadline. Run trusted SQL only.</p>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
