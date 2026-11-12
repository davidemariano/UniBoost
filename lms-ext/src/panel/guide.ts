// ─── Guida al primo utilizzo: contenuti ──────────────────────────────────────
// Un passo di avvertenze, poi un passo per ogni scheda del menu, nello stesso
// ordine della barra di navigazione, e una chiusura. Qui ci sono solo i testi:
// stato in `hooks/useGuide.ts`, interfaccia in `components/GuideWizard.tsx`.

import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  Award,
  Ban,
  BookOpen,
  BookOpenCheck,
  Bot,
  CalendarCheck,
  CalendarPlus,
  CalendarSync,
  Captions,
  ChartNoAxesColumn,
  CircleCheck,
  CircleHelp,
  Cloud,
  Cpu,
  Database,
  Download,
  ExternalLink,
  FolderDown,
  GraduationCap,
  Handshake,
  Landmark,
  Lightbulb,
  MessageCircleQuestion,
  Palette,
  Play,
  Presentation,
  RefreshCw,
  Rocket,
  Scale,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  UserRound,
  Video,
} from 'lucide-react';
import type { ViewId } from './navigation';
import { NAV } from './navigation';

/**
 * Versione del testo delle avvertenze. Va aumentata quando il testo cambia nella
 * sostanza: la guida si riapre da sola e chiede di accettarle di nuovo.
 */
export const DISCLAIMER_VERSION = 1;

export interface GuidePoint {
  icon: LucideIcon;
  /** Inizio della frase, in grassetto. */
  title: string;
  text: string;
}

export interface GuideNotice {
  tone: 'warn' | 'tip';
  icon: LucideIcon;
  title: string;
  text: string;
  /** Riferimento normativo, mostrato in piccolo sotto il testo. */
  source?: string;
  link?: { label: string; href: string };
}

export interface GuideStep {
  id: 'welcome' | ViewId | 'done';
  /** Scheda del menu illustrata (assente nelle avvertenze e nella chiusura). */
  view?: ViewId;
  icon: LucideIcon;
  kicker: string;
  title: string;
  lead: string;
  points: GuidePoint[];
  notice?: GuideNotice;
}

/** Avvertenze: aprono la guida e si ritrovano in Opzioni → Avvertenze. */
export const DISCLAIMER: GuidePoint[] = [
  {
    icon: Handshake,
    title: 'Uno strumento di supporto agli studenti.',
    text: "Ti aiuta a organizzarti, ma non sostituisce l'impegno personale e la partecipazione attiva richiesti dal corso.",
  },
  {
    icon: UserCheck,
    title: "Sei tu il responsabile dell'uso della piattaforma.",
    text: "Decidi tu come usare l'LMS e UniBoost, nel rispetto del contratto con lo studente e dei regolamenti d'Ateneo.",
  },
  {
    icon: Scale,
    title: 'Ogni download e interazione è sotto la tua responsabilità.',
    text: "Lo sviluppatore declina ogni responsabilità per eventuali sanzioni o sospensioni dell'account.",
  },
  {
    icon: Landmark,
    title: 'Strumento indipendente.',
    text: 'UniBoost non è affiliato al Gruppo Multiversity né ai suoi atenei.',
  },
];

/**
 * Esempio di norma d'Ateneo sulla diffusione del materiale. Ogni ateneo del
 * Gruppo Multiversity ha i propri regolamenti: si cita quello di Universitas
 * Mercatorum, l'unico verificato, senza attribuirlo al gruppo. Il suo Contratto
 * con lo studente non ha una clausola propria: all'art. 3.2 rimanda ai
 * regolamenti d'Ateneo.
 */
export const MATERIAL_RULE = {
  university: 'Universitas Mercatorum',
  name: 'Regolamento in materia di disciplina degli studenti',
  article: 'art. 4',
  decree: 'D.R. n. 356 del 9 luglio 2025',
  url: 'https://www.unimercatorum.it/ateneo/documenti-ufficiali',
} as const;

/** Scheda del menu illustrata dal passo: stessa icona e stessa etichetta della barra. */
const page = (view: ViewId): Pick<GuideStep, 'view' | 'icon' | 'kicker'> => {
  const item = NAV.find((entry) => entry.id === view);
  return { view, icon: item?.icon ?? CircleHelp, kicker: `Scheda «${item?.label ?? view}»` };
};

export const GUIDE_STEPS: readonly GuideStep[] = [
  {
    id: 'welcome',
    icon: GraduationCap,
    kicker: 'Prima di iniziare',
    title: 'Ti diamo il benvenuto in UniBoost',
    lead: "UniBoost mette a disposizione strumenti per migliorare la produttività e lo studio sulla piattaforma dell'Ateneo. Prima di iniziare, leggi e accetta queste avvertenze.",
    points: DISCLAIMER,
  },
  {
    id: 'overview',
    ...page('overview'),
    title: "Il tuo corso a colpo d'occhio",
    lead: 'Il punto di partenza: apri un corso sul portale e UniBoost ne legge la struttura.',
    points: [
      {
        icon: RefreshCw,
        title: 'Scansiona le pillole:',
        text: 'UniBoost apre le sezioni del corso e legge titoli, durate e completamento. Le altre schede partono da questi dati.',
      },
      {
        icon: Play,
        title: 'Avvia lo studio:',
        text: "le pillole partono una dopo l'altra, nell'ordine del corso. Scegli se riprodurle tutte, solo quelle da completare o solo i video; i test vengono saltati, perché li sostieni tu.",
      },
      {
        icon: ChartNoAxesColumn,
        title: 'Statistiche della materia:',
        text: 'durata totale, tempo che ti resta e avanzamento del corso.',
      },
      {
        icon: Activity,
        title: 'Registro attività:',
        text: 'cosa sta facendo UniBoost sulla pagina, in tempo reale.',
      },
    ],
    notice: {
      tone: 'tip',
      icon: Lightbulb,
      title: 'Tieni aperta la pagina del portale',
      text: "Il pannello lavora sulla scheda dell'LMS in primo piano: lasciala aperta finché un'operazione non è finita.",
    },
  },
  {
    id: 'lessons',
    ...page('lessons'),
    title: 'Tutte le pillole, sezione per sezione',
    lead: "L'elenco completo del corso, con i titoli per intero e lo stato di ogni pillola.",
    points: [
      {
        icon: Search,
        title: 'Cerca e filtra:',
        text: 'trova una pillola per titolo o sezione, oppure mostra solo quelle da completare, i video o i test.',
      },
      {
        icon: ExternalLink,
        title: 'Apri una pillola',
        text: 'sul portale con un clic, senza cercarla tra le sezioni.',
      },
      {
        icon: Play,
        title: 'Riparti da dove vuoi:',
        text: 'il pulsante verde avvia la riproduzione proprio da quella pillola.',
      },
      {
        icon: CircleCheck,
        title: 'Tutto in vista:',
        text: 'percentuale di completamento, durata e link del video già salvato.',
      },
    ],
  },
  {
    id: 'agenda',
    ...page('agenda'),
    title: 'Le lezioni live nel tuo calendario',
    lead: 'Raccoglie le lezioni di didattica sincrona programmate in tutti i tuoi corsi.',
    points: [
      {
        icon: CalendarSync,
        title: 'Recupera le lezioni programmate',
        text: "dall'LMS, poi filtrale per corso e per periodo.",
      },
      {
        icon: Download,
        title: 'Esporta un file .ics',
        text: 'per Google Calendar, Calendario di Apple o Outlook: scegli tu le lezioni, niente parte da solo.',
      },
      {
        icon: CalendarCheck,
        title: 'Niente doppioni:',
        text: "la scheda ricorda le lezioni esportate e segnala gli orari cambiati; riesportando, il calendario aggiorna l'evento invece di duplicarlo.",
      },
      {
        icon: CalendarPlus,
        title: 'Una lezione sola?',
        text: 'Aggiungila a Google Calendar dal pulsante sulla sua riga.',
      },
    ],
    notice: {
      tone: 'tip',
      icon: Award,
      title: 'Perché seguirle in diretta',
      text: "Nella scheda trovi cosa offrono le lezioni live, compresi i punti in più all'esame.",
    },
  },
  {
    id: 'downloads',
    ...page('downloads'),
    title: 'Studia anche offline',
    lead: 'Salva sul computer il materiale dei tuoi corsi, così puoi studiare anche senza connessione.',
    points: [
      {
        icon: Presentation,
        title: 'Dispense PDF',
        text: 'di tutto il corso, con il titolo completo della sezione nel nome del file.',
      },
      {
        icon: Video,
        title: 'Video delle lezioni,',
        text: 'ordinati in cartelle per sezione.',
      },
      {
        icon: Captions,
        title: 'Sottotitoli in testo semplice,',
        text: 'senza timestamp: comodi per ripassare.',
      },
      {
        icon: FolderDown,
        title: 'Nella cartella Download di Chrome:',
        text: 'lascia aperta la pagina del portale finché il download non è finito.',
      },
    ],
    notice: {
      tone: 'warn',
      icon: Ban,
      title: 'Divulgare il materiale è vietato',
      text: "Video, dispense e sottotitoli sono protetti dal diritto d'autore e servono solo al tuo studio personale: non condividerli, non pubblicarli e non caricarli su gruppi, social o siti. Divulgare senza autorizzazione materiale digitale, video o audio delle lezioni viola anche i regolamenti d'Ateneo e può portare a sanzioni disciplinari.",
      source: `Ogni ateneo del Gruppo Multiversity ha il proprio regolamento. Ad esempio, il ${MATERIAL_RULE.name} di ${MATERIAL_RULE.university} (${MATERIAL_RULE.article}, ${MATERIAL_RULE.decree}) prevede sanzioni dall'ammonimento alla perdita delle sessioni d'esame da un mese a due anni.`,
      link: { label: `Documenti ufficiali di ${MATERIAL_RULE.university}`, href: MATERIAL_RULE.url },
    },
  },
  {
    id: 'test',
    ...page('test'),
    title: 'Preparati al test di fine lezione',
    lead: 'Ambra legge le domande del test e ti prepara un ripasso di tutta la lezione.',
    points: [
      {
        icon: Database,
        title: 'Memorizza prima i sottotitoli',
        text: 'della materia: sono la base del ripasso. La prima volta può volerci qualche minuto, poi è immediato.',
      },
      {
        icon: BookOpenCheck,
        title: 'Scegli una lezione:',
        text: 'Ambra apre il test, ne legge le domande e ripassa con te i concetti che servono.',
      },
      {
        icon: MessageCircleQuestion,
        title: 'Approfondisci',
        text: 'con altre domande, quando qualcosa non ti è chiaro.',
      },
    ],
    notice: {
      tone: 'tip',
      icon: ShieldCheck,
      title: 'Il test lo sostieni tu',
      text: "Ambra non indica mai l'opzione corretta. Non tutte le lezioni hanno un test: se manca, la scheda te lo dice.",
    },
  },
  {
    id: 'tutor',
    ...page('tutor'),
    title: 'Ambra, la tua tutor digitale',
    lead: 'Chiedile chiarimenti, riassunti o domande di verifica sulla lezione che stai guardando.',
    points: [
      {
        icon: BookOpen,
        title: 'Conosce la lezione:',
        text: 'con «Usa il contesto della lezione» legge trascrizione e dispensa della pillola aperta.',
      },
      {
        icon: Cpu,
        title: 'Gemini Nano, di base:',
        text: 'integrato in Chrome, gratuito, risponde dal tuo computer. La prima volta si attiva con un clic.',
      },
      {
        icon: Cloud,
        title: 'Oppure un modello cloud:',
        text: 'collega in Opzioni la tua chiave di Gemini, OpenAI o Claude. Domande e materiali vanno al fornitore, che addebita i costi.',
      },
    ],
    notice: {
      tone: 'tip',
      icon: Lightbulb,
      title: 'Verifica sempre',
      text: 'Come ogni intelligenza artificiale, Ambra può sbagliare: confronta le risposte con il materiale del corso.',
    },
  },
  {
    id: 'settings',
    ...page('settings'),
    title: 'Su misura per te',
    lead: 'Preferenze, modello di Ambra e dati salvati nel browser.',
    points: [
      {
        icon: Bot,
        title: 'Tutor Ambra:',
        text: 'scegli il modello e, se vuoi, collega la tua chiave API.',
      },
      {
        icon: SlidersHorizontal,
        title: 'Comportamento:',
        text: "chiudi da solo l'avviso di riproduzione simultanea dell'LMS.",
      },
      {
        icon: Palette,
        title: 'Aspetto:',
        text: 'tema chiaro, scuro o come il sistema.',
      },
      {
        icon: CircleHelp,
        title: 'Guida:',
        text: 'scegli se mostrarla a ogni apertura del pannello e rileggi le avvertenze.',
      },
      {
        icon: Trash2,
        title: 'Dati locali:',
        text: 'link, dispense, sottotitoli e conversazioni restano nel tuo browser; puoi eliminarli quando vuoi.',
      },
      {
        icon: UserRound,
        title: 'Informazioni:',
        text: 'chi ha creato UniBoost, come lo usava e come contattarlo.',
      },
    ],
  },
  {
    id: 'done',
    icon: Rocket,
    kicker: 'Tutto pronto',
    title: 'Buono studio!',
    lead: 'Apri un corso sul portale e parti dalla scheda Home con «Scansiona le pillole».',
    points: [
      {
        icon: CircleHelp,
        title: 'Un dubbio?',
        text: 'Tocca il punto interrogativo in alto: la guida si apre sulla scheda in cui ti trovi.',
      },
      {
        icon: SettingsIcon,
        title: 'In Opzioni',
        text: "rivedi la guida dall'inizio e rileggi le avvertenze quando vuoi.",
      },
    ],
  },
];

/** Passo che illustra la scheda: il punto interrogativo apre la guida lì. */
export const stepOfView = (view: ViewId): number => {
  const index = GUIDE_STEPS.findIndex((step) => step.view === view);
  return index < 0 ? 0 : index;
};
