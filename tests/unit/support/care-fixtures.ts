import type {CareProfileNode} from '../../../app/lib/care/care';

/** An approved, non-fallback care profile as the Storefront API returns it. */
export function careProfileNode(overrides: Partial<CareProfileNode> = {}): CareProfileNode {
  return {
    type: 'jeweliette_care_profile',
    handle: 'plated-steel',
    materials: {value: '["Stainless steel","Gold-plated finish"]'},
    usagePrecautions: {value: 'Remove before swimming.'},
    cleaning: {value: 'Wipe with a soft, dry cloth.\nDo not soak.'},
    drying: {value: 'Pat dry.'},
    storage: {value: 'Store in a dry pouch.'},
    longTermMaintenance: {value: 'Check the clasp.'},
    waterGuidance: null,
    approved: {value: 'true'},
    generalFallback: {value: 'false'},
    ...overrides,
  };
}
