import { ControlState, QuoteConfig, QuoteFeature } from '../types/api';
import { QUOTE_EVENT, QUOTE_FEATURE } from './constants';

type ActionFn = (...args: unknown[]) => unknown;

interface HsQuoteGlobal {
  eventCache: Record<string, unknown>;
  controls: Partial<Record<QuoteFeature, ControlState>>;
  actions: Record<string, ActionFn>;
  config?: QuoteConfig;
}

declare global {
  interface Window {
    __hsQuote?: HsQuoteGlobal;
  }
}

const DEFAULT_CONTROL_STATE: ControlState = {
  disabled: false,
  reason: null,
};

const CONTROLLED_FEATURES: readonly QuoteFeature[] = [
  QUOTE_FEATURE.ACCEPTANCE,
  QUOTE_FEATURE.PAYMENTS,
];

const getGlobal = (): HsQuoteGlobal | null => {
  if (typeof window === 'undefined') return null;
  const g: Partial<HsQuoteGlobal> = window.__hsQuote ?? {};
  g.eventCache ??= {};
  g.actions ??= {};
  const controls = (g.controls ??= {});
  for (const feature of CONTROLLED_FEATURES) {
    controls[feature] ??= { ...DEFAULT_CONTROL_STATE };
  }
  window.__hsQuote = g as HsQuoteGlobal;
  return window.__hsQuote;
};

export const getControlEventName = (feature: QuoteFeature): string | null => {
  switch (feature) {
    case QUOTE_FEATURE.ACCEPTANCE:
      return QUOTE_EVENT.CONTROL_ACCEPTANCE;
    case QUOTE_FEATURE.PAYMENTS:
      return QUOTE_EVENT.CONTROL_PAYMENTS;
    default:
      console.warn(`[hs-quote] Unsupported quote feature: ${String(feature)}`);
      return null;
  }
};

export const getStateEventName = (feature: QuoteFeature): string | null => {
  switch (feature) {
    case QUOTE_FEATURE.ACCEPTANCE:
      return QUOTE_EVENT.ACCEPTANCE;
    case QUOTE_FEATURE.PAYMENTS:
      return QUOTE_EVENT.PAYMENTS;
    case QUOTE_FEATURE.TOTALS:
      return QUOTE_EVENT.TOTALS;
    case QUOTE_FEATURE.PDF:
      return QUOTE_EVENT.PDF;
    case QUOTE_FEATURE.BUYER_DETAILS:
      return QUOTE_EVENT.BUYER_DETAILS;
    default:
      console.warn(`[hs-quote] Unsupported quote feature: ${String(feature)}`);
      return null;
  }
};

export const readEventCache = <T>(name: string | null): T | null => {
  if (!name) return null;
  const g = getGlobal();
  if (!g) return null;
  const cached = g.eventCache[name];
  return cached === undefined ? null : (cached as T);
};

export const emitPdfSignalResolved = (name: string): void => {
  const g = getGlobal();
  if (!g) return;
  const resolvedNames =
    (g.eventCache[QUOTE_EVENT.PDF_SIGNAL_RESOLVED] as
      | Record<string, true>
      | undefined) ?? {};
  g.eventCache[QUOTE_EVENT.PDF_SIGNAL_RESOLVED] = {
    ...resolvedNames,
    [name]: true,
  };
  window.dispatchEvent(
    new CustomEvent<{ name: string }>(QUOTE_EVENT.PDF_SIGNAL_RESOLVED, {
      detail: { name },
    })
  );
};

export const readControl = (feature: QuoteFeature): ControlState => {
  const g = getGlobal();
  if (!g) return { ...DEFAULT_CONTROL_STATE };
  return g.controls[feature] ?? { ...DEFAULT_CONTROL_STATE };
};

export const writeControl = (
  feature: QuoteFeature,
  state: ControlState
): void => {
  const g = getGlobal();
  if (!g) return;
  const eventName = getControlEventName(feature);
  if (!eventName) return;
  const frozen = Object.freeze({ ...state });
  g.controls[feature] = frozen;
  window.dispatchEvent(
    new CustomEvent<ControlState>(eventName, { detail: frozen })
  );
};

export const invokeAction = <T>(name: string, ...args: unknown[]): T => {
  const g = getGlobal();
  const fn = g?.actions[name];
  if (!fn) {
    console.warn(`[hs-quote] Action "${name}" not registered`);
    return Promise.resolve(null) as T;
  }
  return fn(...args) as T;
};

export const writeAction = <Args extends unknown[]>(
  name: string,
  fn: (...args: Args) => unknown
): void => {
  const g = getGlobal();
  if (!g) return;
  g.actions[name] = fn as ActionFn;
};

export const getQuoteConfig = (): QuoteConfig | null =>
  getGlobal()?.config ?? null;
