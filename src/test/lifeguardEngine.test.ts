import { describe, expect, it } from 'vitest';
import { classifySituation, evaluateTriageTree } from '../services/lifeguardEngine';

describe('LifeGuard AI Offline Multilingual Engine', () => {
  it('classifies English, Hindi, and Marathi emergency descriptions accurately', () => {
    const enMatch = classifySituation('Person has severe bleeding from deep cut');
    expect(enMatch[0].protocol.id).toBe('severe_bleeding');

    const hiMatch = classifySituation('मलबे में फंसा हुआ है और गैस की गंध है');
    expect(hiMatch[0].protocol.id).toBe('trapped_debris');

    const mrMatch = classifySituation('पाणी वेगाने वाढत आहे आणि पूर आला आहे');
    expect(mrMatch[0].protocol.id).toBe('flood_water');
  });

  it('evaluates Yes/No decision tree, escalates severity, and includes conditional guidance', () => {
    const match = classifySituation('arterial bleeding')[0];
    const withoutSpurt = evaluateTriageTree(
      match.protocol,
      { spurting_blood: false, dizziness_shock: false, embedded_object: false },
      'en'
    );
    expect(withoutSpurt.payload.severityScore).toBe(6);
    expect(withoutSpurt.guidance.some((g) => g.instruction.includes('tourniquet') || g.instruction.includes('5 cm above'))).toBe(false);

    const withSpurt = evaluateTriageTree(
      match.protocol,
      { spurting_blood: true, dizziness_shock: true, embedded_object: false },
      'hi'
    );
    expect(withSpurt.payload.severityScore).toBe(10); // 6 + 3 + 2 clamped to 10
    expect(withSpurt.payload.severityLevel).toBe('critical');
    expect(withSpurt.payload.indicators).toContain('arterial_bleeding');
    expect(withSpurt.payload.indicators).toContain('hemorrhagic_shock');
    expect(withSpurt.payload.recommendedEquipment).toContain('tourniquet_and_hemostatic_gauze');
    expect(withSpurt.guidance.some((g) => g.instruction.includes('टूर्निकेट'))).toBe(true);
  });
});
