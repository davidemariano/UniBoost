// ─── Opzioni → Modello cloud ─────────────────────────────────────────────────
// Fornitore, chiave API e modello. «Verifica e collega» chiede a Chrome il
// permesso per l'host del fornitore, controlla la chiave elencando i modelli
// disponibili e solo allora salva: una chiave sbagliata non arriva mai ad Ambra.

import type { ReactNode } from 'react';
import { useId, useState } from 'react';
import { CircleCheck, Cpu, ExternalLink, Eye, EyeOff, KeyRound, ShieldCheck, Trash2 } from 'lucide-react';
import type { AiModelInfo, AiProviderId } from '../../shared/ai-providers';
import { AI_PROVIDERS, AI_PROVIDER_IDS, maskApiKey } from '../../shared/ai-providers';
import type { Settings, TutorEngine } from '../../shared/types';
import { listCloudModels, requestProviderAccess } from '../bridge';
import type { CloudAi } from '../hooks/useCloudAi';
import { Spinner } from './ui';

type Notify = (level: 'info' | 'success' | 'warn' | 'error', text: string) => void;

const Field = ({
  label,
  icon,
  htmlFor,
  action,
  children,
}: {
  label: string;
  icon?: ReactNode;
  htmlFor?: string;
  action?: ReactNode;
  children: ReactNode;
}) => (
  <div className="flex flex-col gap-1">
    <div className="flex items-center justify-between gap-2">
      <label
        htmlFor={htmlFor}
        className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.06em] text-ink-faint uppercase"
      >
        {icon}
        {label}
      </label>
      {action}
    </div>
    {children}
  </div>
);

interface Props {
  cloud: CloudAi;
  engine: TutorEngine;
  onSettings: (patch: Partial<Settings>) => void;
  notify: Notify;
}

export const CloudAiSettings = ({ cloud, engine, onSettings, notify }: Props) => {
  const saved = cloud.config;
  const [provider, setProvider] = useState<AiProviderId>(saved?.provider ?? 'google');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(saved?.model ?? AI_PROVIDERS[saved?.provider ?? 'google'].defaultModel);
  const [showKey, setShowKey] = useState(false);
  /** Modelli restituiti dal fornitore all'ultima verifica (null: non ancora verificata). */
  const [models, setModels] = useState<AiModelInfo[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const keyId = useId();
  const modelId = useId();
  const listId = useId();

  const info = AI_PROVIDERS[provider];
  /** Stesso fornitore della chiave salvata: si può verificare senza reincollarla. */
  const savedKey = saved && saved.provider === provider ? saved.apiKey : '';

  const pickProvider = (next: AiProviderId) => {
    if (next === provider) return;
    setProvider(next);
    setModel(saved?.provider === next ? saved.model : AI_PROVIDERS[next].defaultModel);
    setApiKey('');
    setModels(null);
    setError(null);
  };

  const connect = () => {
    const key = apiKey.trim() || savedKey;
    const chosen = model.trim() || info.defaultModel;
    if (!key) {
      setError(`Incolla la chiave API di ${info.name}.`);
      return;
    }
    // Prima di ogni await: Chrome mostra la richiesta di permesso solo durante il clic.
    const access = requestProviderAccess(provider);
    setBusy(true);
    setError(null);
    void (async () => {
      try {
        if (!(await access)) {
          setError(`Senza il permesso di contattare ${info.host} UniBoost non può usare ${info.name}.`);
          return;
        }
        const res = await listCloudModels(provider, key);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setModels(res.models);
        if (res.models.length > 0 && !res.models.some((entry) => entry.id === chosen)) {
          setError(`«${chosen}» non risulta tra i modelli disponibili con questa chiave: scegline uno dall'elenco.`);
          return;
        }
        await cloud.save({ provider, model: chosen, apiKey: key, savedAt: Date.now() });
        setApiKey('');
        setShowKey(false);
        setModel(chosen);
        onSettings({ tutorEngine: 'cloud' });
        notify('success', `${info.short} collegato: Ambra ora usa ${chosen}. Puoi tornare a Gemini Nano quando vuoi.`);
      } finally {
        setBusy(false);
      }
    })();
  };

  const disconnect = () => {
    void cloud.remove().then(() => {
      setConfirmRemove(false);
      setModels(null);
      setApiKey('');
      notify('info', 'Chiave rimossa: Ambra torna a usare Gemini Nano.');
    });
  };

  const options = models?.map((entry) => entry.id) ?? info.suggestions;

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-[11.5px] leading-snug text-ink-soft">
        Ambra funziona gratis con Gemini Nano, sul tuo computer. Per un modello più potente collega la tua chiave
        API: le richieste partono dal tuo account e i costi li addebita direttamente il fornitore.
      </p>

      {saved && (
        <div className="flex items-start gap-2.5 rounded-xl bg-play-soft px-3 py-2.5">
          <CircleCheck size={16} className="mt-0.5 flex-shrink-0 text-play" />
          <div className="min-w-0">
            <p className="text-[12px] font-bold text-ink">Collegato: {AI_PROVIDERS[saved.provider].name}</p>
            <p className="text-[11px] leading-snug break-all text-ink-soft">
              <span className="font-mono">{saved.model}</span> · chiave {maskApiKey(saved.apiKey)}
              {engine === 'cloud' ? ' · in uso da Ambra' : ' · ora Ambra usa Gemini Nano'}
            </p>
          </div>
        </div>
      )}

      <Field label="Fornitore">
        <div className="flex gap-1.5" role="radiogroup" aria-label="Fornitore del modello cloud">
          {AI_PROVIDER_IDS.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={provider === id}
              className={`btn btn-sm flex-1 ${provider === id ? 'btn-primary' : ''}`}
              onClick={() => pickProvider(id)}
              title={AI_PROVIDERS[id].name}
            >
              {AI_PROVIDERS[id].short}
            </button>
          ))}
        </div>
      </Field>

      <Field
        label="Chiave API"
        icon={<KeyRound size={11} />}
        htmlFor={keyId}
        action={
          <a
            className="flex items-center gap-1 text-[10.5px] font-semibold text-brand no-underline hover:underline"
            href={info.keyUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Crea una chiave <ExternalLink size={10} />
          </a>
        }
      >
        <div className="flex items-center gap-1.5">
          <input
            id={keyId}
            className="field font-mono"
            type={showKey ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            placeholder={savedKey ? `Salvata ${maskApiKey(savedKey)} · incollane una nuova` : info.keyPlaceholder}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm flex-shrink-0"
            onClick={() => setShowKey((visible) => !visible)}
            aria-label={showKey ? 'Nascondi la chiave' : 'Mostra la chiave'}
            title={showKey ? 'Nascondi la chiave' : 'Mostra la chiave'}
          >
            {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>
        </div>
      </Field>

      <Field label="Modello" icon={<Cpu size={11} />} htmlFor={modelId}>
        <input
          id={modelId}
          className="field font-mono"
          list={listId}
          autoComplete="off"
          spellCheck={false}
          placeholder={info.defaultModel}
          value={model}
          onChange={(e) => setModel(e.target.value)}
        />
        <datalist id={listId}>
          {options.map((id) => (
            <option key={id} value={id} />
          ))}
        </datalist>
        <p className="text-[10.5px] leading-snug text-ink-faint">
          {models
            ? `${models.length} modelli disponibili con questa chiave: scegli dall'elenco o scrivi il nome.`
            : 'Scrivi il nome del modello o sceglilo dall’elenco: dopo la verifica compaiono quelli della tua chiave.'}
        </p>
      </Field>

      {confirmRemove ? (
        <div className="flex gap-1.5">
          <button type="button" className="btn btn-danger flex-1" onClick={disconnect}>
            Confermi? Rimuovi la chiave
          </button>
          <button type="button" className="btn" onClick={() => setConfirmRemove(false)}>
            Annulla
          </button>
        </div>
      ) : (
        <div className="flex gap-1.5">
          <button type="button" className="btn btn-primary flex-1" disabled={busy} onClick={connect}>
            {busy ? (
              <>
                <Spinner size={13} /> Verifico la chiave…
              </>
            ) : saved ? (
              'Verifica e salva'
            ) : (
              'Verifica e collega'
            )}
          </button>
          {saved && (
            <button type="button" className="btn" disabled={busy} onClick={() => setConfirmRemove(true)}>
              <Trash2 size={13} /> Rimuovi
            </button>
          )}
        </div>
      )}
      {error && <p className="text-[11px] leading-snug font-medium text-danger">{error}</p>}

      <p className="flex gap-2 text-[10.5px] leading-relaxed text-ink-faint">
        <ShieldCheck size={12} className="mt-[1px] flex-shrink-0" />
        <span>
          La chiave resta solo in questo browser (non viene sincronizzata) e viaggia solo verso {info.host}. Con il
          modello cloud domanda, trascrizione e dispensa della lezione vengono inviate a {info.name}; con Gemini Nano
          non lasciano il computer.
        </span>
      </p>
    </div>
  );
};
