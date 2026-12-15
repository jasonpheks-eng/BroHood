import { useState, useEffect, useCallback, useRef } from 'react';
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { StudioGalleryItem, StudioGalleryState } from '../types';
import {
  syncStudioGalleryToSupabase,
  fetchSupabaseStudioGallery,
  subscribeStudioGalleryRealtime,
} from '../supabaseSync';

export const STUDIO_GALLERY_COLLECTION = 'studio_gallery';
export const STUDIO_GALLERY_DOC_ID = 'config';

export const DEFAULT_STUDIO_GALLERY_STATE: StudioGalleryState = {
  layoutMode: 'minimal',
  titleLayout: 'tile-corner',
  textAnimation: 'none',
  kicker: 'Editorial Archive',
  headerTitle: 'Studio Gallery',
  headerDescription:
    'Architectural silhouettes, heavyweight textures, and limited capsule studies captured on frame.',
  items: [
    {
      id: 'tile-1',
      title: 'ALL CAPS 4 U ',
      subtitle: 'Capsule 01 · Architecture',
      image: '/assets/aistudio/studio_gallery_1_all_caps.jpg',
      mediaType: 'image',
      size: '2x2',
      textPosition: 'bottom-left',
    },
    {
      id: 'tile-2',
      title: 'Tailored4U',
      subtitle: 'Structured Knit',
      image: '/assets/aistudio/studio_gallery_2_tailored.jpg',
      mediaType: 'image',
      size: '2x1',
      textPosition: 'top-center',
    },
    {
      id: 'tile-4',
      title: 'BRO4LIFE',
      subtitle: '',
      image: '/assets/aistudio/studio_gallery_3_bro4life.jpg',
      mediaType: 'image',
      size: '1x1',
      textPosition: 'top-center',
    },
    {
      id: 'tile-1794662148901',
      title: 'BROCODE',
      subtitle: 'Capsule Look',
      image: '/assets/aistudio/studio_gallery_4_brocode.jpg',
      mediaType: 'image',
      size: '1x1',
      textPosition: 'bottom-left',
    },
    {
      id: 'tile-1794666719374',
      title: 'DELEIVERY 2 U',
      subtitle: 'Capsule Look',
      image: '/assets/aistudio/studio_gallery_5_delivery.jpg',
      mediaType: 'image',
      size: '1x1',
      textPosition: 'bottom-left',
    },
    {
      id: 'tile-1794680073483',
      title: '',
      subtitle: '',
      image: '/assets/aistudio/studio_gallery_6_archive.jpg',
      mediaType: 'image',
      size: '1x1',
      textPosition: 'bottom-left',
    },
  ],
};

export function inferMediaType(
  src?: string,
  explicitType?: 'image' | 'video'
): 'image' | 'video' {
  if (explicitType === 'video' || explicitType === 'image') return explicitType;
  if (!src) return 'image';
  if (
    src.startsWith('data:video/') ||
    src.startsWith('idb://studio_video_') ||
    src.startsWith('idb://vid_') ||
    /\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i.test(src)
  ) {
    return 'video';
  }
  return 'image';
}

export function serializeStudioGallery(raw: Partial<StudioGalleryState>): StudioGalleryState {
  return {
    layoutMode: raw.layoutMode || DEFAULT_STUDIO_GALLERY_STATE.layoutMode,
    titleLayout: raw.titleLayout || DEFAULT_STUDIO_GALLERY_STATE.titleLayout,
    textAnimation: raw.textAnimation || DEFAULT_STUDIO_GALLERY_STATE.textAnimation,
    kicker: String(raw.kicker ?? DEFAULT_STUDIO_GALLERY_STATE.kicker ?? '').slice(0, 120),
    headerTitle: String(raw.headerTitle ?? DEFAULT_STUDIO_GALLERY_STATE.headerTitle ?? '').slice(0, 120),
    headerDescription: String(
      raw.headerDescription ?? DEFAULT_STUDIO_GALLERY_STATE.headerDescription ?? ''
    ).slice(0, 500),
    items: Array.isArray(raw.items)
      ? raw.items.slice(0, 50).map(
          (item, idx): StudioGalleryItem => {
            const base: StudioGalleryItem = {
              id: String(item.id || `tile-${idx + 1}`).slice(0, 128),
              title: String(item.title ?? '').slice(0, 160),
              subtitle: String(item.subtitle ?? '').slice(0, 160),
              image: String(item.image ?? '').slice(0, 200000),
              mediaType: inferMediaType(item.image, item.mediaType),
              size: item.size || '1x1',
              textPosition: item.textPosition || 'bottom-left',
            };
            if (item.mediaMetadata) {
              const meta: StudioGalleryItem['mediaMetadata'] = {};
              if (item.mediaMetadata.mimeType) meta.mimeType = String(item.mediaMetadata.mimeType);
              if (item.mediaMetadata.fileName) meta.fileName = String(item.mediaMetadata.fileName);
              if (typeof item.mediaMetadata.sizeBytes === 'number') {
                meta.sizeBytes = item.mediaMetadata.sizeBytes;
              }
              if (item.mediaMetadata.source) meta.source = item.mediaMetadata.source;
              if (Object.keys(meta).length > 0) {
                base.mediaMetadata = meta;
              }
            }
            return base;
          }
        )
      : DEFAULT_STUDIO_GALLERY_STATE.items,
  };
}

function reportGalleryFirestoreError(error: unknown, operationType: 'get' | 'write', path: string): never {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

interface UseStudioGalleryOptions {
  cloudState?: StudioGalleryState;
  onCloudSave?: (nextState: StudioGalleryState) => Promise<void> | void;
  onSave?: (nextState: StudioGalleryState) => Promise<void> | void;
}

function readLocalGalleryState(storageKey: string): StudioGalleryState | null {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StudioGalleryState;
    if (parsed && Array.isArray(parsed.items)) {
      return serializeStudioGallery(parsed);
    }
  } catch {
    // Ignore malformed localStorage entries
  }
  return null;
}

export function useStudioGalleryState(
  storageKey = 'brotherhood_studio_gallery_v1',
  options?: UseStudioGalleryOptions
) {
  const { cloudState, onCloudSave, onSave } = options || {};
  const cloudCallbackRef = useRef(onSave || onCloudSave);

  useEffect(() => {
    cloudCallbackRef.current = onSave || onCloudSave;
  }, [onSave, onCloudSave]);

  const [galleryState, setGalleryState] = useState<StudioGalleryState>(() => {
    if (cloudState && Array.isArray(cloudState.items)) {
      return serializeStudioGallery(cloudState);
    }
    const local = typeof window !== 'undefined' ? readLocalGalleryState(storageKey) : null;
    return local || DEFAULT_STUDIO_GALLERY_STATE;
  });

  // Real-time Firestore + Supabase synchronization from studio_gallery/config across all clients
  useEffect(() => {
    let active = true;
    const galleryDocRef = doc(db, STUDIO_GALLERY_COLLECTION, STUDIO_GALLERY_DOC_ID);
    const applyNormalized = (data: Partial<StudioGalleryState>) => {
      if (!active) return;
      const normalized = serializeStudioGallery(data);
      setGalleryState(normalized);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(normalized));
      } catch {
        // Ignore storage quota errors
      }
    };

    const unsubscribeFirestore = onSnapshot(
      galleryDocRef,
      (snap) => {
        if (snap.exists()) {
          applyNormalized(snap.data() as Partial<StudioGalleryState>);
        }
      },
      (error) => {
        console.error('Studio Gallery snapshot listener error:', error);
      }
    );

    const unsubscribeSupabase = subscribeStudioGalleryRealtime((incoming) => {
      applyNormalized(incoming);
    });

    fetchSupabaseStudioGallery().then((supaGallery) => {
      if (supaGallery && Array.isArray(supaGallery.items)) {
        applyNormalized(supaGallery);
      }
    });

    return () => {
      active = false;
      unsubscribeFirestore();
      unsubscribeSupabase();
    };
  }, [storageKey]);

  // Fallback sync if legacy settings.studioGallery updates before studio_gallery/config is created
  useEffect(() => {
    if (cloudState && Array.isArray(cloudState.items)) {
      const merged = serializeStudioGallery(cloudState);
      setGalleryState(merged);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(merged));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [cloudState, storageKey]);

  const saveGalleryState = useCallback(
    async (nextState: StudioGalleryState) => {
      const serialized = serializeStudioGallery(nextState);
      setGalleryState(serialized);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(serialized));
      } catch (err) {
        console.warn('Could not persist Studio Gallery to localStorage:', err);
      }

      const galleryDocRef = doc(db, STUDIO_GALLERY_COLLECTION, STUDIO_GALLERY_DOC_ID);
      const [firestoreRes] = await Promise.allSettled([
        setDoc(
          galleryDocRef,
          {
            ...serialized,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ),
        syncStudioGalleryToSupabase(serialized),
      ]);

      if (firestoreRes.status === 'rejected') {
        reportGalleryFirestoreError(
          firestoreRes.reason,
          'write',
          `${STUDIO_GALLERY_COLLECTION}/${STUDIO_GALLERY_DOC_ID}`
        );
      }

      if (cloudCallbackRef.current) {
        await cloudCallbackRef.current(serialized);
      }
    },
    [storageKey]
  );

  return {
    galleryState,
    saveGalleryState,
    onSave: saveGalleryState,
  };
}
