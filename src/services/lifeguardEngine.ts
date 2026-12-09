import {
  LIFEGUARD_PROTOCOLS,
  type EmergencyProtocol,
  type GuidanceStep
} from '../data/lifeguardKnowledgeBase';
import type {
  EmergencyCategory,
  LanguageCode,
  LifeGuardTriagePayload,
  SeverityLevel
} from '../shared/contracts';
import { generateId } from './deviceContext';

export interface ClassificationMatch {
  protocol: EmergencyProtocol;
  score: number;
  matchedKeywords: string[];
}

export interface EvaluatedGuidance {
  instruction: string;
  warning?: string;
}

export interface TriageEvaluationResult {
  payload: LifeGuardTriagePayload;
  guidance: EvaluatedGuidance[];
}

function normalizeInput(text: string): string {
  return text.toLowerCase().trim();
}

/**
 * Classifies citizen text/voice input using the local verified multilingual keyword matrix
 * and optional active incident category context. Works 100% offline.
 */
export function classifySituation(
  inputText: string,
  activeCategory?: EmergencyCategory
): ClassificationMatch[] {
  const normalized = normalizeInput(inputText);

  const scored = LIFEGUARD_PROTOCOLS.map((protocol) => {
    const matchedKeywords: string[] = [];
    let score = 0;

    if (normalized.length > 0) {
      for (const kw of protocol.keywords) {
        const lowerKw = kw.toLowerCase();
        if (normalized.includes(lowerKw)) {
          matchedKeywords.push(kw);
          score += lowerKw.includes(' ') ? 3 : 2;
        }
      }
    }

    if (activeCategory && protocol.mappedCategory === activeCategory) {
      score += 1.5;
    }

    return {
      protocol,
      score,
      matchedKeywords
    };
  });

  const nonZero = scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (nonZero.length > 0) {
    return nonZero;
  }

  // Fallback ranking ordered by highest base severity if user gave generic/unmatched text
  return scored.sort((a, b) => b.protocol.baseSeverityScore - a.protocol.baseSeverityScore);
}

export function scoreToSeverityLevel(score: number): SeverityLevel {
  if (score >= 8) return 'critical';
  if (score >= 6) return 'high';
  if (score >= 4) return 'moderate';
  return 'low';
}

export function evaluateTriageTree(
  protocol: EmergencyProtocol,
  yesNoAnswers: Record<string, boolean>,
  language: LanguageCode
): TriageEvaluationResult {
  let severityScore = protocol.baseSeverityScore;
  const indicators: string[] = [`protocol_${protocol.id}`];
  const equipmentSet = new Set<string>();

  for (const question of protocol.questions) {
    if (yesNoAnswers[question.id] === true) {
      severityScore += question.yesWeight;
      indicators.push(question.yesIndicator);
      if (question.yesEquipment) {
        equipmentSet.add(question.yesEquipment);
      }
    }
  }

  const clampedScore = Math.max(1, Math.min(10, severityScore));
  const severityLevel = scoreToSeverityLevel(clampedScore);

  const applicableSteps: GuidanceStep[] = protocol.steps.filter((step) => {
    if (!step.onlyIfQuestionYes) return true;
    return yesNoAnswers[step.onlyIfQuestionYes] === true;
  });

  const guidance: EvaluatedGuidance[] = applicableSteps.map((step) => ({
    instruction: step.instruction[language] ?? step.instruction.en,
    warning: step.warning ? (step.warning[language] ?? step.warning.en) : undefined
  }));

  const payload: LifeGuardTriagePayload = {
    assessmentId: generateId('LG'),
    scenarioId: protocol.id,
    scenarioTitle: protocol.title[language] ?? protocol.title.en,
    language,
    severityScore: clampedScore,
    severityLevel,
    indicators,
    yesNoAnswers: { ...yesNoAnswers },
    recommendedEquipment: Array.from(equipmentSet),
    guidanceStepsCount: guidance.length,
    assessedAt: new Date().toISOString()
  };

  return { payload, guidance };
}
