import type { ReactNode } from "react";
import { Section, Container, Faq } from "@/components/Layout";

export type ContentItem = { title?: string; body?: string } | string;
export type TableRow = unknown[] | { cells?: unknown[] } | Record<string, unknown>;
export type ContentTable = {
  caption?: string;
  headers?: string[];
  columns?: string[];
  rows?: TableRow[];
  lastCheckedAt?: string;
};
export type ContentSection = {
  id: string;
  title?: string;
  body?: string;
  items?: ContentItem[];
  steps?: ContentItem[];
  table?: ContentTable | null;
};
export type FaqItem = { question: string; answer: string };
export type Cta = {
  label: string;
  href: string;
  primary?: boolean;
  action?: string;
  product?: string;
  provider?: string;
};

export function Paragraphs({ text }: { text: string }) {
  const parts = text.split(/\n{2,}/).filter(Boolean);
  return (
    <>
      {parts.map((p, i) => (
        <p key={i} className="pg-body">
          {p}
        </p>
      ))}
    </>
  );
}

export function ItemList({ items, ordered }: { items: ContentItem[]; ordered?: boolean }) {
  const rows = items.map((item) => (typeof item === "string" ? { title: "", body: item } : item));
  if (ordered) {
    return (
      <ol className="site-steps">
        {rows.map((r, i) => (
          <li key={i}>
            {r.title ? <strong>{r.title}</strong> : null}
            {r.body ? <span>{r.body}</span> : null}
          </li>
        ))}
      </ol>
    );
  }
  return (
    <ul className="site-list">
      {rows.map((r, i) => (
        <li key={i}>
          {r.title ? <strong>{r.title}</strong> : null}
          {r.body ? <span>{r.body}</span> : null}
        </li>
      ))}
    </ul>
  );
}

function cell(v: unknown): string {
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o.text === "string") return o.text;
    if (typeof o.label === "string") return o.label;
    if (typeof o.value === "string" || typeof o.value === "number") return String(o.value);
    if (Array.isArray(o.cells)) return o.cells.map(cell).join(" ");
  }
  return "";
}

function rowCells(row: TableRow): unknown[] {
  if (Array.isArray(row)) return row;
  if (row && typeof row === "object" && Array.isArray((row as { cells?: unknown[] }).cells)) {
    return (row as { cells: unknown[] }).cells;
  }
  return [];
}

export function TableBlock({ table }: { table: ContentTable }) {
  const headers = table.headers ?? table.columns ?? [];
  const rows = table.rows ?? [];
  if (!headers.length && !rows.length) return null;
  return (
    <div className="site-table-block">
      <div className="ss-scroll site-table-wrap">
        <table className="site-table">
          {table.caption ? <caption>{table.caption}</caption> : null}
          {headers.length ? (
            <thead>
              <tr>
                {headers.map((h, i) => (
                  <th key={i} scope="col">
                    {cell(h)}
                  </th>
                ))}
              </tr>
            </thead>
          ) : null}
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {rowCells(row).map((v, j) => (
                  <td key={j}>{cell(v)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.lastCheckedAt ? (
        <p className="site-table-checked">
          Limits last checked <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>.
        </p>
      ) : null}
    </div>
  );
}

export function SectionList({
  sections,
  exclude,
  render,
}: {
  sections: ContentSection[];
  exclude?: string[];
  render?: (section: ContentSection) => ReactNode | null;
}) {
  return (
    <div className="site-sections">
      {sections
        .filter((s) => !(exclude ?? []).includes(s.id))
        .map((s) => {
          const custom = render ? render(s) : null;
          return (
            <Section key={s.id} id={s.id} title={s.title ?? ""}>
              {custom ?? (
                <>
                  {s.body ? <Paragraphs text={s.body} /> : null}
                  {s.steps && s.steps.length ? <ItemList items={s.steps} ordered /> : null}
                  {s.items && s.items.length ? <ItemList items={s.items} /> : null}
                  {s.table ? <TableBlock table={s.table} /> : null}
                </>
              )}
            </Section>
          );
        })}
    </div>
  );
}

export function FaqList({ items, title = "Questions and answers" }: { items: FaqItem[]; title?: string }) {
  if (!items || !items.length) return null;
  return (
    <Section id="faq" title={title}>
      <Faq items={items} className="site-faq" />
    </Section>
  );
}

export function PageHero({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: string;
  children?: ReactNode;
}) {
  return (
    <section className="pg-hero">
      <Container>
        <h1>{title}</h1>
        {lead ? <p className="pg-lead">{lead}</p> : null}
        {children}
      </Container>
    </section>
  );
}

export function CtaRow({
  ctas,
  omitSelf,
  primaryHref,
}: {
  ctas?: Cta[];
  omitSelf?: string;
  primaryHref?: string;
}) {
  const list = (ctas ?? []).filter((c) => c.href !== omitSelf);
  if (!list.length) return null;
  return (
    <div className="ss-cta-row pg-cta-row">
      {list.map((c) => (
        <a
          key={c.label + c.href}
          className={`ss-btn${c.primary ? " ss-btn-primary" : ""}`}
          href={(c.primary && primaryHref) || c.href}
        >
          {c.label}
        </a>
      ))}
    </div>
  );
}
