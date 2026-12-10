import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { demos, publicRepository, sourceUrl } from "@/lib/demos";

export default function Home() {
  return (
    <main id="main" className="catalog">
      <header><span>Microsoft Decision Models</span><ThemeToggle /></header>
      <h1>Local developer playgrounds</h1>
      <p>The same interactive workspaces, running on your computer with your own
        Microsoft Foundry deployment. No site account or sign-in required.</p>
      <section className="setup-guide" aria-labelledby="setup-title">
        <h2 id="setup-title">Connect your Foundry deployment</h2>
        <p>Run <code>make setup</code>, edit the generated <code>.env.local</code> with
          your endpoint and deployment name, then sign in to Azure:</p>
        <pre>{"az login\nmake doctor\nmake dev"}</pre>
        <p>Live calls send your inputs to your configured Foundry resource and may
          incur charges. The Azure identity needs Cognitive Services User on that
          resource. Questions and editors remain available before configuration.</p>
        <a href={`${publicRepository}#local-playgrounds`}>Setup and troubleshooting</a>
      </section>
      {demos.map(demo => <article key={demo.id}>
        <h2>{demo.title}</h2><p>{demo.description}</p>
        <p><Link className="catalog-open" href={demo.href}>Open playground</Link>{" "}
          <a href={sourceUrl(demo.id)}>View source</a></p>
      </article>)}
      <section className="setup-guide">
        <h2>Build with an agent</h2>
        <p>Use the shared components and contribution guide to add a playground.
          Hillclimb MD1 helps refine questions and decision policies against real outcomes.</p>
        <p><a href={`${publicRepository}/blob/main/CONTRIBUTING.md`}>Contribute a playground</a>{" · "}
          <a href={`${publicRepository}/tree/main/.github/skills/hillclimb-md1`}>Hillclimb MD1 skill</a></p>
      </section>
    </main>
  );
}
