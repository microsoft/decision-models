"use client";

import Image from "next/image";
import { Images, Upload } from "lucide-react";
import { useId, type ReactNode } from "react";
import "./image-classifier-playground.css";

export function CorpusPane({ count, disabled, onUpload, selector, children }: {
  count: number; disabled: boolean; onUpload: () => void; selector?: ReactNode; children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="playground-pane playground-configuration" aria-labelledby={id}>
      <div className="playground-pane-heading">
        <div className="playground-pane-title"><Images size={15} /><h2 id={id}>Corpus</h2><span className="playground-count">{count}</span></div>
        {selector && <div className="playground-pane-actions">{selector}</div>}
      </div>
      <div className="playground-scroll">
        <div className="image-corpus-upload">
          <button type="button" className="image-upload" disabled={disabled} onClick={onUpload}><Upload size={13} /> Upload image</button>
        </div>
        {children}
      </div>
    </section>
  );
}

type CorpusImage = { id: string; name: string; src: string; caption?: string };

export function ImageCorpus<T extends CorpusImage>({
  title, sourceUrl, samples, selectedId, onSelect, disabled, children, className = "",
}: {
  title: string; sourceUrl?: string; samples: T[]; selectedId: string | null;
  onSelect: (sample: T) => void; disabled: boolean; children?: ReactNode; className?: string;
}) {
  const id = useId();
  return (
    <section className={`image-corpus ${className}`} aria-labelledby={id}>
      <div className="section-heading">
        <h3 id={id}>{title}</h3>
        {sourceUrl && <a href={sourceUrl} target="_blank" rel="noreferrer">Dataset source ↗</a>}
      </div>
      <div className="image-corpus-grid">
        {samples.map(sample => (
          <button type="button" key={sample.id} className={selectedId === sample.id ? "selected" : ""}
            onClick={() => onSelect(sample)} disabled={disabled} aria-pressed={selectedId === sample.id}
            aria-label={`Select ${sample.name}`}>
            <span><Image src={sample.src} alt="" fill sizes="160px" /></span>
            <strong>{sample.name}</strong>
            {sample.caption && <small title={sample.caption}>{sample.caption}</small>}
          </button>
        ))}
      </div>
      {children}
    </section>
  );
}
