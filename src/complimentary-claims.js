import {hashToken} from './analytics.js';

export const isClaimToken = token => typeof token === 'string' && token.length === 64 && /^[a-f0-9]+$/.test(token);
export const hashClaimToken = token => hashToken(`complimentary-card:${token}`);
