// ─── Chi c'è dietro UniBoost: interfaccia ────────────────────────────────────
// Testi in `about.ts`. L'invito agli altri atenei sta nel riquadro «non
// collegato» della shell: è l'unica cosa che vede chi non è su Mercatorum,
// perché copre tutte le schede, Opzioni compresa. La card «Informazioni» chiude
// la scheda Opzioni.

import type { ReactNode } from 'react';
import { ExternalLink, Globe, Mail, School, UserRound } from 'lucide-react';
import { AUTHOR, AUTHOR_HABITS, AUTHOR_STORY, GROUP_INVITE } from '../about';
import { Card } from './ui';

const link = 'font-semibold text-brand underline underline-offset-2';

const Outbound = ({ href, className, children }: { href: string; className?: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
    {children}
  </a>
);

const initials = AUTHOR.name
  .split(/\s+/)
  .map((word) => word[0])
  .join('')
  .toUpperCase();

/** Verso il sito dell'autore: in evidenza quando la piattaforma non è supportata, piccolo altrove. */
export const ContactButton = ({ primary = false }: { primary?: boolean }) => (
  <Outbound href={AUTHOR.site.href} className={`btn ${primary ? 'btn-primary' : 'btn-sm'}`}>
    <Mail size={primary ? 14 : 12} aria-hidden /> {GROUP_INVITE.action}
  </Outbound>
);

/** Invito agli altri atenei del gruppo, sotto «Vai al portale». */
export const GroupInvite = () => (
  <div className="rounded-xl border border-line bg-surface-soft px-3 py-2.5 text-[11.5px] leading-snug text-ink-soft">
    <p className="flex gap-2">
      <School size={14} className="mt-[1px] flex-shrink-0 text-brand" aria-hidden />
      <span>
        <strong className="block text-ink">{GROUP_INVITE.title}</strong>
        {GROUP_INVITE.text}
      </span>
    </p>
    <div className="mt-2 flex justify-center">
      <ContactButton />
    </div>
  </div>
);

/** Firma del riquadro «non collegato»: da lì Opzioni non si raggiunge. */
export const Signature = () => (
  <p className="mt-2.5 border-t border-line pt-2 text-center text-[10.5px] text-ink-faint">
    UniBoost · di {AUTHOR.name} ·{' '}
    <Outbound href={AUTHOR.site.href} className="font-semibold text-ink-soft underline underline-offset-2">
      {AUTHOR.site.label}
    </Outbound>
  </p>
);

/** Ultima card di Opzioni: autore, perché è nato, metodo, contatti e versione. */
export const AboutCard = ({ version }: { version: string }) => (
  <Card title="Informazioni" icon={<UserRound size={12} />}>
    <div className="flex items-center gap-2.5">
      <span
        className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-brand-soft text-[12px] font-bold text-brand"
        aria-hidden
      >
        {initials}
      </span>
      <span className="min-w-0">
        <span className="block text-[12.5px] font-bold text-ink">{AUTHOR.name}</span>
        <span className="block text-[10.5px] leading-snug text-ink-soft">{AUTHOR.role}</span>
        <span className="block text-[10.5px] leading-snug text-ink-faint">{AUTHOR.degree}</span>
      </span>
    </div>

    <p className="mt-2 text-[11.5px] leading-relaxed text-ink-soft">{AUTHOR_STORY}</p>

    <details className="mt-2 rounded-xl border border-line bg-surface-soft px-3 py-2">
      <summary className="cursor-pointer text-[11.5px] font-semibold text-ink">Come lo usavo io</summary>
      <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-4 text-[11px] leading-snug text-ink-soft">
        {AUTHOR_HABITS.map(({ title, text, link: habitLink }) => (
          <li key={title}>
            <strong className="font-semibold text-ink">{title}</strong> {text}
            {habitLink && (
              <>
                {' '}
                <Outbound href={habitLink.href} className={link}>
                  {habitLink.label}
                </Outbound>
                .
              </>
            )}
          </li>
        ))}
      </ul>
    </details>

    <p className="mt-2 text-[11px] leading-snug text-ink-soft">
      <strong className="text-ink">{GROUP_INVITE.title}</strong> {GROUP_INVITE.text}
    </p>

    <Outbound href={AUTHOR.site.href} className="btn mt-2 w-full">
      <Globe size={13} aria-hidden /> {AUTHOR.site.label}
      <ExternalLink size={11} className="text-ink-faint" aria-hidden />
    </Outbound>

    <p className="mt-2 text-[10.5px] text-ink-faint">
      UniBoost v{version} — © 2026 {AUTHOR.name}
    </p>
  </Card>
);
