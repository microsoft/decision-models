import Link from "next/link";
import { ArrowRight, ArrowUpRight, Code2, Github, GitPullRequest, Terminal } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { demos, publicRepository, sourceUrl } from "@/lib/demos";

export default function Home() {
  return (
    <div className="catalog">
      <header className="catalog-header">
        <Link className="catalog-brand" href="/" aria-label="Microsoft Decision Models home">
          <span className="catalog-monogram">M1</span>
          <span>Microsoft <strong>Decision Models</strong></span>
        </Link>
        <nav aria-label="Community navigation">
          <a className="catalog-github" href={publicRepository}><Github size={16} aria-hidden="true" /> GitHub</a>
          <span className="catalog-nav-divider" aria-hidden="true" />
          <ThemeToggle />
        </nav>
      </header>

      <main id="main">
        <section className="catalog-hero" aria-labelledby="catalog-title">
          <div className="catalog-hero-art" aria-hidden="true">
            <svg className="catalog-hero-branches" viewBox="0 0 1200 560" fill="none" preserveAspectRatio="xMidYMid slice">
              <path d="M-40 140H100Q140 140 140 180V260Q140 300 180 300H330M-40 420H190Q230 420 230 380V330Q230 300 270 300H330M870 300H1000Q1040 300 1040 260V130Q1040 90 1080 90H1240M870 300H930Q970 300 970 340V410Q970 450 1010 450H1240" />
              <path d="M60 560V490Q60 460 90 460H140M1140 560V380Q1140 350 1110 350H1080M300 0V70Q300 100 330 100H370M860 0V60Q860 90 830 90H790" />
              <g><circle cx="140" cy="210" r="5" /><circle cx="230" cy="365" r="5" /><circle cx="1040" cy="185" r="5" /><circle cx="970" cy="385" r="5" /><circle cx="300" cy="55" r="5" /><circle cx="1140" cy="425" r="5" /></g>
            </svg>
            <span className="catalog-hero-node catalog-hero-code"><Code2 size={26} strokeWidth={1.5} /></span>
            <span className="catalog-hero-node catalog-hero-merge"><GitPullRequest size={24} strokeWidth={1.5} /></span>
            <span className="catalog-hero-node catalog-hero-terminal"><Terminal size={24} strokeWidth={1.5} /></span>
            <span className="catalog-hero-node catalog-hero-github"><Github size={27} strokeWidth={1.5} /></span>
            <span className="catalog-hero-commit catalog-hero-commit-left"><i /> idea / build / share</span>
            <span className="catalog-hero-commit catalog-hero-commit-right"><i /> pull request merged</span>
          </div>
          <div className="catalog-hero-content">
          <p className="catalog-eyebrow"><span aria-hidden="true" /> OPEN SOURCE. OPEN POSSIBILITIES.</p>
          <h1 id="catalog-title">Community<br /><span className="catalog-title-accent">Playgrounds.</span></h1>
          <p className="catalog-intro">Small decisions. Real possibilities. Explore what you can build with
            Microsoft-Decision-1, then make it your own.</p>
          <div className="catalog-hero-actions">
            <a className="catalog-primary" href="#setup"><Terminal size={15} aria-hidden="true" /> Get started locally <ArrowRight size={15} aria-hidden="true" /></a>
            <a className="catalog-text-link" href={`${publicRepository}/blob/main/CONTRIBUTING.md`}>Contribute a playground <ArrowUpRight size={15} aria-hidden="true" /></a>
          </div>
          <p className="catalog-local-note">Your computer. Your Foundry deployment. No site sign-in.</p>
          </div>
        </section>

        <section className="catalog-collection" aria-labelledby="collection-title">
          <div className="catalog-collection-heading">
            <div><h2 id="collection-title">Explore the collection</h2><span className="catalog-count">{demos.length} playgrounds</span></div>
            <span className="catalog-collection-note"><Code2 size={14} aria-hidden="true" /> Every experiment comes with the source.</span>
          </div>
          <div className="catalog-grid">
            {demos.map((demo, index) => {
              const Icon = demo.icon;
              const editorOnly = demo.capabilities.includes("editor-only");
              return (
                <article className="catalog-card" data-playground={demo.id} key={demo.id} aria-labelledby={`card-${demo.id}`}>
                  <div className="catalog-card-art" aria-hidden="true">
                    <div className="catalog-art-label"><span>{demo.category}</span><span>{String(index + 1).padStart(2, "0")}</span></div>
                    <div className="catalog-art-flow">
                      <div className="catalog-art-input"><i /><i /><i /></div>
                      <span className="catalog-art-connector" />
                      <div className="catalog-art-icon"><Icon size={34} strokeWidth={1.5} /></div>
                      <span className="catalog-art-connector" />
                      <div className="catalog-art-output"><i /><i /><i /></div>
                    </div>
                    <span className="catalog-art-caption">STATE <span>/</span> SIGNALS <span>/</span> DECISIONS</span>
                  </div>
                  <div className="catalog-card-body">
                    <div className="catalog-card-heading">
                      <h3 id={`card-${demo.id}`}>{demo.title}</h3>
                      {demo.releaseStage === "Preview" && <span className="catalog-preview">{editorOnly ? "Editor only" : "Preview"}</span>}
                    </div>
                    <p>{demo.description}</p>
                  </div>
                  <div className="catalog-card-actions">
                    <Link className="catalog-open" href={demo.href} aria-label={`Open ${demo.title}`}>Open playground <ArrowRight size={15} aria-hidden="true" /></Link>
                    <a className="catalog-source" href={sourceUrl(demo.id)} aria-label={`View ${demo.title} source`}><Code2 size={15} aria-hidden="true" /> Source</a>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <div className="catalog-guides">
          <section className="catalog-setup" id="setup" aria-labelledby="setup-title">
            <span className="catalog-guide-icon"><Terminal size={20} aria-hidden="true" /></span>
            <h2 id="setup-title">From exploring to building.</h2>
            <p>Run <code>make setup</code>, then add your Foundry endpoint and deployment name
              to <code>.env.local</code>. Sign in to Azure and start your workspace:</p>
            <pre><code>{"az login\nmake doctor\nmake dev"}</code></pre>
            <p className="catalog-setup-note">Editors work before setup. Live calls use your configured Foundry
              resource and may incur charges. Your Azure identity needs Cognitive Services User on that resource.</p>
            <a className="catalog-text-link" href={`${publicRepository}#local-playgrounds`}>Setup and troubleshooting <ArrowUpRight size={14} aria-hidden="true" /></a>
          </section>
          <section className="catalog-contribute" aria-labelledby="contribute-title">
            <span className="catalog-guide-icon"><GitPullRequest size={20} aria-hidden="true" /></span>
            <span className="catalog-eyebrow">BUILT TO BE REMIXED</span>
            <h2 id="contribute-title">Your idea belongs here.</h2>
            <p>Start with a playground. Make it yours. Share what you learn.
              Our shared components and agent guides handle the groundwork.</p>
            <a className="catalog-text-link" href={`${publicRepository}/blob/main/CONTRIBUTING.md`}>Build with an agent <ArrowUpRight size={15} aria-hidden="true" /></a>
            <a className="catalog-skill-link" href={`${publicRepository}/tree/main/.github/skills/hillclimb-md1`}>Refine your decisions with Hillclimb MD1 <ArrowUpRight size={14} aria-hidden="true" /></a>
          </section>
        </div>
      </main>

      <footer className="catalog-footer">
        <span>Built in the open. Run on your terms.</span>
        <a href={publicRepository}>microsoft / decision-models <ArrowUpRight size={13} aria-hidden="true" /></a>
      </footer>
    </div>
  );
}
