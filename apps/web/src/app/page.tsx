import Link from "next/link";
import { ArrowRight, ArrowUpRight, BookOpen, Code2, Github, GitPullRequest, Terminal } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { demos, publicRepository, sourceUrl } from "@/lib/demos";
import { skills } from "@/lib/skills";

export default function Home() {
  return (
    <div className="catalog">
      <header className="catalog-header">
        <Link className="catalog-brand" href="/" aria-label="Microsoft Decision Models home">
          <span className="catalog-monogram">M1</span>
          <span>Microsoft <strong>Decision Models</strong></span>
        </Link>
        <nav aria-label="Community navigation">
          <a className="catalog-text-link" href="#skills">Skills</a>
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
            <span className="catalog-hero-commit catalog-hero-commit-left"><i /> community / resources</span>
            <span className="catalog-hero-commit catalog-hero-commit-right"><i /> pull request merged</span>
          </div>
          <div className="catalog-hero-content">
          <p className="catalog-eyebrow"><span aria-hidden="true" /> Microsoft Open Source</p>
          <h1 id="catalog-title">Community<br /><span className="catalog-title-accent">Resources.</span></h1>
          <p className="catalog-intro">Open-source playgrounds and agent skills for Microsoft Decision Models.
            Explore examples, improve decision workflows, and contribute your own.</p>
          <div className="catalog-hero-actions">
            <a className="catalog-primary" href="#setup"><Terminal size={15} aria-hidden="true" /> Get started locally <ArrowRight size={15} aria-hidden="true" /></a>
            <a className="catalog-text-link" href={`${publicRepository}/blob/main/CONTRIBUTING.md`}>Contribute a resource <ArrowUpRight size={15} aria-hidden="true" /></a>
          </div>
          </div>
        </section>

        <section className="catalog-collection" id="playgrounds" aria-labelledby="collection-title">
          <div className="catalog-collection-heading">
            <div><h2 id="collection-title">Playgrounds</h2><span className="catalog-count">{demos.length} playgrounds</span></div>
            <span className="catalog-collection-note"><Code2 size={14} aria-hidden="true" /> Source code included</span>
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

        <section className="catalog-skills" id="skills" aria-labelledby="skills-title">
          <div className="catalog-collection-heading">
            <div><h2 id="skills-title">Agent skills</h2><span className="catalog-count">{skills.length} skills</span></div>
            <a className="catalog-text-link" href={`${publicRepository}/blob/main/docs/adding-a-skill.md`}>Contribute a skill <ArrowUpRight size={14} aria-hidden="true" /></a>
          </div>
          <p className="catalog-section-intro">Reusable instructions for coding agents. Read a skill, then copy its complete folder into your agent&apos;s supported skills directory.</p>
          <div className="catalog-skills-grid">
            {skills.map(skill => (
              <article className="catalog-card" key={skill.id} aria-labelledby={`skill-${skill.id}`}>
                <div className="catalog-card-body">
                  <div className="catalog-skill-heading" aria-hidden="true"><BookOpen size={24} strokeWidth={1.5} /><span>AGENT WORKFLOW</span></div>
                  <div className="catalog-card-heading"><h3 id={`skill-${skill.id}`}>{skill.title}</h3></div>
                  <p>{skill.description}</p>
                </div>
                <div className="catalog-card-actions">
                  <a className="catalog-open" href={`${publicRepository}/blob/main/.github/skills/${skill.id}/SKILL.md`} aria-label={`Read ${skill.title} skill`}>Read skill <ArrowUpRight size={15} aria-hidden="true" /></a>
                  <a className="catalog-source" href={`${publicRepository}/blob/main/docs/adding-a-skill.md#use-a-skill`} aria-label={`Use ${skill.title} with an agent`}>Use with an agent <ArrowUpRight size={14} aria-hidden="true" /></a>
                </div>
              </article>
            ))}
          </div>
        </section>

        <div className="catalog-guides">
          <section className="catalog-setup" id="setup" aria-labelledby="setup-title">
            <span className="catalog-guide-icon"><Terminal size={20} aria-hidden="true" /></span>
            <h2 id="setup-title">Local setup</h2>
            <p>Run <code>make setup</code>, then add your Foundry endpoint and deployment name
              to <code>.env.local</code>. Sign in to Azure and start your workspace:</p>
            <pre><code>{"az login\nmake doctor\nmake dev"}</code></pre>
            <p className="catalog-setup-note">Editors work before setup. Live calls use your configured Foundry
              resource and may incur charges. Your Azure identity needs Cognitive Services User on that resource.</p>
            <a className="catalog-text-link" href={`${publicRepository}#local-playgrounds`}>Setup and troubleshooting <ArrowUpRight size={14} aria-hidden="true" /></a>
          </section>
          <section className="catalog-contribute" aria-labelledby="contribute-title">
            <span className="catalog-guide-icon"><GitPullRequest size={20} aria-hidden="true" /></span>
            <span className="catalog-eyebrow">CONTRIBUTIONS</span>
            <h2 id="contribute-title">Share what you build</h2>
            <p>Contribute an interactive playground or a reusable agent skill.
              Follow the shared layout and contribution guides to make your work easy to use and maintain.</p>
            <a className="catalog-text-link" href={`${publicRepository}/blob/main/docs/adding-a-playground.md`}>Add a playground <ArrowUpRight size={15} aria-hidden="true" /></a>
            <a className="catalog-skill-link" href={`${publicRepository}/blob/main/docs/adding-a-skill.md`}>Add an agent skill <ArrowUpRight size={14} aria-hidden="true" /></a>
          </section>
        </div>
      </main>

      <footer className="catalog-footer">
        <span>Microsoft Decision Models</span>
        <a href={publicRepository}>microsoft / decision-models <ArrowUpRight size={13} aria-hidden="true" /></a>
      </footer>
    </div>
  );
}
