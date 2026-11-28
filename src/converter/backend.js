export const BACKEND_TYPES = Object.freeze({
  AUTO: 'auto',
  SUBCONVERTER_EXTENDED: 'subconverter-extended',
  LEGACY: 'legacy',
  UNKNOWN: 'unknown',
});

export function normalizeBackendType(value) {
  if (value === BACKEND_TYPES.SUBCONVERTER_EXTENDED || value === 'sce' || value === 'omnisub') {
    return BACKEND_TYPES.SUBCONVERTER_EXTENDED;
  }
  return value === BACKEND_TYPES.LEGACY ? value : BACKEND_TYPES.AUTO;
}

export function parseBackendIdentity(value) {
  const raw = String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 240);
  const extendedMatch = raw.match(/^(OmniSub|SubConverter-Extended)\s+(v?\d+\.\d+\.\d+(?:-[^\s]+)?|dev(?:-[0-9a-f]{7,40})?)\s+backend$/i);
  if (extendedMatch) {
    const [, product, token] = extendedMatch;
    const stable = token.match(/^v?(\d+\.\d+\.\d+)(?:-([0-9a-f]{7,40}))?$/i);
    const development = token.match(/^dev(?:-([0-9a-f]{7,40}))?$/i);
    return {
      family: BACKEND_TYPES.SUBCONVERTER_EXTENDED,
      product: /^omnisub$/i.test(product) ? 'OmniSub' : 'SubConverter-Extended',
      version: stable ? `v${stable[1]}` : development ? 'dev' : token,
      channel: stable ? 'stable' : development ? 'dev' : 'unknown',
      revision: stable?.[2] || development?.[1] || '',
      raw,
    };
  }
  const legacyMatch = raw.match(/^subconverter\s+([^\s]+).*\sbackend$/i);
  return {
    family: legacyMatch ? BACKEND_TYPES.LEGACY : BACKEND_TYPES.UNKNOWN,
    product: legacyMatch ? 'subconverter' : '',
    version: legacyMatch?.[1] || '',
    channel: 'unknown',
    revision: '',
    raw,
  };
}

// OmniSub v1.12.1 also identifies itself with the historical upstream name.
// An unknown/dev identity cannot establish that Surge 6 VLESS is supported.
export function supportsModernSurge(identity = {}) {
  if (identity.family !== BACKEND_TYPES.SUBCONVERTER_EXTENDED || identity.channel !== 'stable') return false;
  const version = identity.version?.match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  if (!version) return false;
  const [major, minor, patch] = version.slice(1).map(Number);
  return major > 1 || (major === 1 && (minor > 12 || (minor === 12 && patch >= 1)));
}

export function resolveBackendType(configuredType, detectedFamily, reachable) {
  const configured = normalizeBackendType(configuredType);
  if (!reachable) {
    return configured === BACKEND_TYPES.AUTO ? BACKEND_TYPES.UNKNOWN : configured;
  }
  if (configured !== BACKEND_TYPES.AUTO && configured !== detectedFamily) {
    return BACKEND_TYPES.UNKNOWN;
  }
  return detectedFamily;
}
