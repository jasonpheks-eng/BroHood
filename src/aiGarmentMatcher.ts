import { Product } from './types';
import { getMedia } from './mediaStore';

export interface AiGarmentMatchResult {
  matchedProductIds: string[];
  detectedItems: string[];
  summary: string;
}

export async function matchFitGarmentsWithAi(
  rawImageUrl: string,
  products: Product[]
): Promise<AiGarmentMatchResult> {
  const trimmed = (rawImageUrl || '').trim();
  if (!trimmed) {
    throw new Error('Add or upload an image first so AI can inspect the outfit colors.');
  }

  let effectiveUrl = trimmed;
  if (effectiveUrl.startsWith('idb://')) {
    const resolved = await getMedia(effectiveUrl);
    if (!resolved || resolved.startsWith('idb://')) {
      throw new Error('Could not resolve local image data for AI matching.');
    }
    effectiveUrl = resolved;
  }

  const res = await fetch('/api/ai/match-garments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageUrl: effectiveUrl,
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
      })),
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as Partial<AiGarmentMatchResult> & {
    error?: string;
  };

  if (!res.ok) {
    throw new Error(payload.error || `AI garment match failed (${res.status}).`);
  }

  return {
    matchedProductIds: Array.isArray(payload.matchedProductIds) ? payload.matchedProductIds : [],
    detectedItems: Array.isArray(payload.detectedItems) ? payload.detectedItems : [],
    summary: typeof payload.summary === 'string' ? payload.summary : '',
  };
}
