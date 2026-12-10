import { EngineError, type Rules } from './types';

/**
 * Official rules, Version 1.0.0 (GDD section 3). These are the only rules the engine
 * implements. They are listed as data so the rules screen and tests can show them,
 * not so they can be changed: createEngine rejects any other values.
 */
export const OFFICIAL_RULES: Rules = Object.freeze({
  version: '1.0.0',
  boardSize: 12,
  menPerSide: 30,
  firstPlayer: 'ivory',
  longestCaptureRequired: false,
  menCaptureBackward: true,
  flyingKings: true,
  midChainPromotion: false,
  drawPlyLimit: 50,
  kingsOnlyDraw: true,
  repetitionDraw: false,
});

/** Accepts the official rules (or a subset of them, e.g. `{ version: '1.0.0' }`); rejects anything else. */
export function resolveRules(rules?: Partial<Rules>): Rules {
  if (rules === undefined) return OFFICIAL_RULES;
  if (rules === null || typeof rules !== 'object') {
    throw new EngineError('UNSUPPORTED_RULES', 'Rules must be an object');
  }
  for (const [key, value] of Object.entries(rules)) {
    if (!(key in OFFICIAL_RULES)) {
      throw new EngineError('UNSUPPORTED_RULES', `Unknown rule: ${key}`);
    }
    if ((OFFICIAL_RULES as unknown as Record<string, unknown>)[key] !== value) {
      throw new EngineError(
        'UNSUPPORTED_RULES',
        `Rule ${key} must be ${String((OFFICIAL_RULES as unknown as Record<string, unknown>)[key])} in Version 1.0.0`,
      );
    }
  }
  return OFFICIAL_RULES;
}
