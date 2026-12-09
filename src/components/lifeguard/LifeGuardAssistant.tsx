import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, HeartPulse, ShieldAlert, Sparkles } from 'lucide-react';
import { useAegis } from '../../context/AegisContext';
import { LIFEGUARD_PROTOCOLS, type EmergencyProtocol } from '../../data/lifeguardKnowledgeBase';
import { captureBestLocation, generateId, getOrCreateDeviceId } from '../../services/deviceContext';
import { classifySituation, evaluateTriageTree } from '../../services/lifeguardEngine';
import { getMember2Service } from '../../services/member2Bridge';
import type { Incident } from '../../shared/contracts';
import { VoiceInputButton } from '../common/VoiceInputButton';

export const LifeGuardAssistant: React.FC = () => {
  const { language, t, lowPowerMode, activeIncident, refreshData } = useAegis();

  const [inputText, setInputText] = useState('');
  const [selectedProtocolId, setSelectedProtocolId] = useState<string>(
    () => classifySituation('', activeIncident?.category)[0]?.protocol.id ?? LIFEGUARD_PROTOCOLS[0].id
  );
  const [yesNoAnswers, setYesNoAnswers] = useState<Record<string, boolean>>({});
  const [attachedIncidentId, setAttachedIncidentId] = useState<string | null>(null);
  const [attaching, setAttaching] = useState(false);

  const selectedProtocol: EmergencyProtocol = useMemo(
    () =>
      LIFEGUARD_PROTOCOLS.find((p) => p.id === selectedProtocolId) ?? LIFEGUARD_PROTOCOLS[0],
    [selectedProtocolId]
  );

  const evaluation = useMemo(
    () => evaluateTriageTree(selectedProtocol, yesNoAnswers, language),
    [selectedProtocol, yesNoAnswers, language]
  );

  const handleAnalyze = () => {
    const matches = classifySituation(inputText, activeIncident?.category);
    if (matches[0]) {
      setSelectedProtocolId(matches[0].protocol.id);
      setYesNoAnswers({});
      setAttachedIncidentId(null);
    }
  };

  const handleSelectProtocol = (protocolId: string) => {
    setSelectedProtocolId(protocolId);
    setYesNoAnswers({});
    setAttachedIncidentId(null);
  };

  const handleAnswer = (questionId: string, answer: boolean) => {
    setYesNoAnswers((prev) => ({ ...prev, [questionId]: answer }));
    setAttachedIncidentId(null);
  };

  const handleAttachToIncident = async () => {
    if (attaching) return;
    setAttaching(true);
    try {
      const svc = getMember2Service();
      let targetIncidentId = activeIncident?.id;

      if (!targetIncidentId) {
        const [deviceId, location] = await Promise.all([
          getOrCreateDeviceId(),
          captureBestLocation({ lowPowerMode })
        ]);
        const now = new Date().toISOString();
        const created: Incident = {
          id: generateId('INC'),
          createdAt: now,
          updatedAt: now,
          category: selectedProtocol.mappedCategory,
          severity: evaluation.payload.severityLevel,
          severityScore: evaluation.payload.severityScore,
          isSilent: false,
          location,
          description: inputText.trim() || selectedProtocol.title[language],
          deliveryState: 'queued_offline',
          rescueStatus: 'pending_dispatch',
          sourceChannel: 'citizen_portal',
          originDeviceId: deviceId,
          syncAttempts: 0
        };
        const saved = await svc.submitIncident(created);
        targetIncidentId = saved.id;
      }

      await svc.attachLifeGuardTriage(targetIncidentId, evaluation.payload);
      setAttachedIncidentId(targetIncidentId);
      await refreshData();
    } finally {
      setAttaching(false);
    }
  };

  const severityColor =
    evaluation.payload.severityLevel === 'critical'
      ? 'border-red-500/60 bg-red-500/15 text-red-200'
      : evaluation.payload.severityLevel === 'high'
        ? 'border-orange-500/50 bg-orange-500/15 text-orange-200'
        : 'border-amber-500/40 bg-amber-500/10 text-amber-200';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <HeartPulse className="h-5 w-5 text-red-400" />
            <span>{t.lifeguardTitle}</span>
          </h2>
          <p className="text-xs text-slate-400">{t.lifeguardSubtitle}</p>
        </div>
        <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
          100% OFFLINE KB
        </span>
      </div>

      {/* Situation Input + Classifier */}
      <section
        className={`space-y-3 rounded-2xl border p-4 ${
          lowPowerMode ? 'border-neutral-800 bg-black' : 'border-aegis-border bg-aegis-card'
        }`}
      >
        <div className="flex gap-2">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={t.lifeguardPlaceholder}
            data-testid="lifeguard-situation-input"
            className="flex-1 rounded-xl border border-aegis-border bg-slate-950 px-3 py-2.5 text-xs text-white placeholder:text-slate-500"
          />
          <button
            type="button"
            onClick={handleAnalyze}
            data-testid="lifeguard-analyze-btn"
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-red-500"
          >
            <Sparkles className="h-4 w-4" />
            <span>{t.lifeguardAnalyzeBtn}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <VoiceInputButton
            onTranscript={(transcript) => {
              setInputText(transcript);
              const matches = classifySituation(transcript, activeIncident?.category);
              if (matches[0]) {
                setSelectedProtocolId(matches[0].protocol.id);
                setYesNoAnswers({});
              }
            }}
          />
        </div>

        {/* Protocol Selector Chips */}
        <div className="flex flex-wrap gap-1.5">
          {LIFEGUARD_PROTOCOLS.map((proto) => (
            <button
              key={proto.id}
              type="button"
              onClick={() => handleSelectProtocol(proto.id)}
              data-testid={`protocol-chip-${proto.id}`}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                selectedProtocol.id === proto.id
                  ? 'border-red-400 bg-red-600/25 text-white'
                  : 'border-aegis-border bg-slate-900/60 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {proto.title[language]}
            </button>
          ))}
        </div>
      </section>

      {/* Yes/No Decision Tree */}
      <section
        className={`space-y-3 rounded-2xl border p-4 ${
          lowPowerMode ? 'border-neutral-800 bg-black' : 'border-aegis-border bg-aegis-card'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">{selectedProtocol.title[language]}</h3>
          <span
            data-testid="lifeguard-severity-badge"
            className={`rounded-full border px-3 py-1 text-xs font-bold ${severityColor}`}
          >
            Severity {evaluation.payload.severityScore}/10 •{' '}
            {evaluation.payload.severityLevel.toUpperCase()}
          </span>
        </div>

        <div className="space-y-2.5">
          {selectedProtocol.questions.map((q) => {
            const val = yesNoAnswers[q.id];
            return (
              <div
                key={q.id}
                className="rounded-xl border border-aegis-border bg-slate-950/70 p-3"
              >
                <p className="text-xs font-medium text-slate-100">{q.prompt[language]}</p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleAnswer(q.id, true)}
                    data-testid={`triage-yes-${q.id}`}
                    aria-pressed={val === true}
                    className={`flex-1 rounded-lg border py-2 text-xs font-bold transition-colors ${
                      val === true
                        ? 'border-red-400 bg-red-600 text-white'
                        : 'border-aegis-border bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {t.yes}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAnswer(q.id, false)}
                    data-testid={`triage-no-${q.id}`}
                    aria-pressed={val === false}
                    className={`flex-1 rounded-lg border py-2 text-xs font-bold transition-colors ${
                      val === false
                        ? 'border-emerald-500 bg-emerald-600/30 text-emerald-100'
                        : 'border-aegis-border bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {t.no}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Indicators & Attach to SOS */}
        <div className="rounded-xl border border-aegis-border bg-slate-900/60 p-3">
          <div className="flex flex-wrap gap-1.5">
            {evaluation.payload.indicators.map((ind) => (
              <span
                key={ind}
                className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-amber-200"
              >
                {ind}
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleAttachToIncident()}
            disabled={attaching}
            data-testid="attach-lifeguard-btn"
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-60"
          >
            <ShieldAlert className="h-4 w-4" />
            <span>
              {activeIncident
                ? `${t.attachToIncidentBtn} (${activeIncident.id})`
                : t.attachToIncidentBtn}
            </span>
          </button>

          {attachedIncidentId && (
            <p
              data-testid="lifeguard-attached-confirmation"
              className="mt-2 flex items-center justify-center gap-1 text-xs font-semibold text-emerald-300"
            >
              <Check className="h-4 w-4" />
              <span>
                Severity {evaluation.payload.severityScore}/10 queued on {attachedIncidentId}
              </span>
            </p>
          )}
        </div>
      </section>

      {/* Step-by-Step Verified First-Aid Guidance */}
      <section
        className={`space-y-2.5 rounded-2xl border p-4 ${
          lowPowerMode ? 'border-neutral-800 bg-black' : 'border-aegis-border bg-aegis-card'
        }`}
      >
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
          Verified Step-by-Step Guidance
        </h3>
        <ol className="space-y-2.5">
          {evaluation.guidance.map((step, index) => (
            <li
              key={index}
              className="rounded-xl border border-aegis-border bg-slate-950/70 p-3 text-xs"
            >
              <div className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-600/25 font-bold text-red-300">
                  {index + 1}
                </span>
                <p className="leading-relaxed text-slate-100">{step.instruction}</p>
              </div>
              {step.warning && (
                <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{step.warning}</span>
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
};
