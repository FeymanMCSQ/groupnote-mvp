const sources = new Set(['school_email', 'uni_email', 'google_ads', 'direct', 'other']);

export const acquisitionSource = value => value == null ? 'direct' : sources.has(value) ? value : 'other';
