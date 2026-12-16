import React, { useState, useEffect } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  serverTimestamp,
  getDocFromServer,
  deleteField,
} from 'firebase/firestore';
import { onAuthStateChanged, User } from 'firebase/auth';
import { db, auth } from './firebase';
import { Product, Settings, CartItem, CreatorPost } from './types';
import {
  DEFAULT_HERO_LOOP_PATH,
  isDefaultHeroPath,
  LEGACY_DEFAULT_HERO_PATH,
  normalizeHeroMediaList,
  normalizeMediaUrlInput,
} from './mediaUrlUtils';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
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
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
import { Lock } from 'lucide-react';
import { Navbar } from './components/common/Navbar';
import { HeaderVideoBanner } from './components/common/HeaderVideoBanner';
import { Footer } from './components/common/Footer';
import { CartDrawer } from './components/common/CartDrawer';
import { ProductDetailModal } from './components/pdp/ProductDetailModal';
import { Storefront } from './components/store/Storefront';
import { ShopLayout } from './components/shop/ShopLayout';
import { AdminPanel } from './components/admin/AdminPanel';
import { AdminLoginModal, verifyFirebaseAdminAccess } from './components/admin/AdminLoginModal';
import { StorefrontPageSkeleton } from './components/common/LoadingSkeletons';
import { QuickViewOptions } from './components/common/StoreProductCard';
import {
  SIGNATURE_TEE_COLORWAYS,
  SIGNATURE_TEE_PRICE_MWK,
  normalizeSignatureTeeProduct,
  resolveProductColorways,
} from './data/signatureTeeColorways';
import { updateSupabaseConfig } from './supabase';
import {
  syncProductToSupabase,
  deleteProductFromSupabase,
  syncSettingsToSupabase,
  syncCreatorPostToSupabase,
  deleteCreatorPostFromSupabase,
  syncStudioGalleryToSupabase,
  fetchSupabaseData,
  subscribeToSupabaseRealtime,
  emitRealtimeBroadcast,
} from './supabaseSync';
import { DEFAULT_STORE_WHATSAPP_NUMBER, normalizeStoreWhatsAppNumber } from './utils';

const DEFAULT_SETTINGS: Settings = {
  brandName: 'BROTHERHOOD',
  logoUrl: '/assets/aistudio/BRO_5917966d.png',
  heroImageUrl: '/assets/aistudio/PHOTO-2026-11-10-18-06-37_41bd4bee.jpg',
  heroVideoUrl: '/assets/aistudio/PHOTO-2026-11-10-18-06-37_41bd4bee.jpg',
  heroVideoUrls: ['/assets/aistudio/PHOTO-2026-11-10-18-06-37_41bd4bee.jpg'],
  heroExplicitDefaultReset: false,
  featuredImageUrl: '',
  editorialImageUrl: '',
  footerImageUrl: '',
  primaryColor: '#1A1815',
  backgroundColor: '#F8F7F3',
  heroHeadline: 'BrotherHood Collection',
  heroSubtitle: 'Full-Width Campaign Image / Video',
  featuredHeadline: 'Featured Collaboration',
  editorialHeadline: "Creator's Club Vol. 3",
  heroHeight: 'aspect-square md:aspect-[21/9]',
  heroContentAlign: 'items-center justify-center',
  heroOverlayOpacity: 10,
  heroMediaFit: 'cover',
  heroVideoZoom: 1,
  heroVideoPosition: '50% 50%',
  heroImageZoom: 1,
  heroImagePosition: '50% 50%',
  featuredImageZoom: 1,
  featuredImagePosition: '50% 50%',
  editorialImageZoom: 1,
  editorialImagePosition: '50% 50%',
  footerImageZoom: 1,
  footerImagePosition: '50% 50%',
  legacySectionBgColor: '',
  legacySectionTextColor: '',
  aboutUsTitle: 'What Our Merch Means',
  aboutUsText:
    'Every piece in the Brotherhood collection is built to represent unity, resilience, and everyday purpose — heavyweight fabrics engineered to move with you and tell a story beyond apparel.',
  whatsappNumber: DEFAULT_STORE_WHATSAPP_NUMBER,
  adminPassword: 'brotherhood2026',
  socialLinks: [
    {
      id: 'social-instagram',
      platform: 'Instagram',
      tag: '@brotherhoodbrandxxiii',
      url: 'https://www.instagram.com/brotherhoodbrandxxiii?fqnt=cWNtNTA4azloeWgz&utm_source=qr',
    },
    {
      id: 'social-tiktok',
      platform: 'TikTok',
      tag: '@brotherhoodbrandxxiii',
      url: 'https://www.tiktok.com/@brotherhoodbrandxxiii?_r=1&_t=ZS-9CFzafl9R2O',
    },
  ],
};

const HERO_PLAYLIST_CACHE_KEY = 'brotherhood_hero_playlist_v1';
const CUSTOM_HERO_FLAG_KEY = 'brotherhood_has_custom_hero_v1';

interface CachedHeroPlaylist {
  heroVideoUrls: string[];
  heroVideoUrl: string;
  updatedAt: number;
  explicitDefaultReset?: boolean;
}

function isCustomHeroMediaUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = normalizeMediaUrlInput(url);
  return Boolean(trimmed && !isDefaultHeroPath(trimmed));
}

function readHasAdminCustomHeroFlag(): boolean {
  try {
    return localStorage.getItem(CUSTOM_HERO_FLAG_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeHasAdminCustomHeroFlag(hasCustom: boolean): void {
  try {
    if (hasCustom) {
      localStorage.setItem(CUSTOM_HERO_FLAG_KEY, 'true');
    } else {
      localStorage.removeItem(CUSTOM_HERO_FLAG_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function readCachedHeroPlaylist(): CachedHeroPlaylist | null {
  try {
    const raw = localStorage.getItem(HERO_PLAYLIST_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedHeroPlaylist;
    if (Array.isArray(parsed?.heroVideoUrls)) {
      const customUrls = parsed.heroVideoUrls.filter((u) => isCustomHeroMediaUrl(u));
      if (customUrls.length > 0) {
        return {
          ...parsed,
          heroVideoUrls: customUrls,
          heroVideoUrl: customUrls[0],
          explicitDefaultReset: false,
        };
      }
      if (parsed.explicitDefaultReset && !readHasAdminCustomHeroFlag()) {
        return parsed;
      }
      return null;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeCachedHeroPlaylist(
  urls: string[] | undefined,
  singleUrl: string | undefined,
  explicitDefaultReset = false
) {
  try {
    const cleanUrls = (urls || []).filter((u) => Boolean(u && u.trim()));
    const customUrls = cleanUrls.filter((u) => isCustomHeroMediaUrl(u));
    const singleCustom = isCustomHeroMediaUrl(singleUrl) ? normalizeMediaUrlInput(singleUrl) : '';

    if (customUrls.length > 0 || singleCustom) {
      const finalCustom = customUrls.length > 0 ? customUrls : [singleCustom];
      writeHasAdminCustomHeroFlag(true);
      const payload: CachedHeroPlaylist = {
        heroVideoUrls: finalCustom,
        heroVideoUrl: finalCustom[0],
        updatedAt: Date.now(),
        explicitDefaultReset: false,
      };
      localStorage.setItem(HERO_PLAYLIST_CACHE_KEY, JSON.stringify(payload));
      return;
    }

    if (explicitDefaultReset) {
      writeHasAdminCustomHeroFlag(false);
      const primary = cleanUrls[0] || (singleUrl && singleUrl.trim()) || DEFAULT_HERO_LOOP_PATH;
      const finalUrls = cleanUrls.length > 0 ? cleanUrls : [primary];
      const payload: CachedHeroPlaylist = {
        heroVideoUrls: finalUrls,
        heroVideoUrl: finalUrls[0],
        updatedAt: Date.now(),
        explicitDefaultReset: true,
      };
      localStorage.setItem(HERO_PLAYLIST_CACHE_KEY, JSON.stringify(payload));
      return;
    }

    // Never persist unrequested default loop into cache
    const payload: CachedHeroPlaylist = {
      heroVideoUrls: [],
      heroVideoUrl: '',
      updatedAt: Date.now(),
      explicitDefaultReset: false,
    };
    localStorage.setItem(HERO_PLAYLIST_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

const SEED_PRODUCTS: Omit<Product, 'id'>[] = [
  {
    name: 'Signature Graphic T-Shirt',
    category: 'STREETWEAR / TOPS',
    price: SIGNATURE_TEE_PRICE_MWK,
    imageColor: '#171717',
    imageUrl: '/assets/aistudio/7e0f6930-652c-4e49-9fe6-0d4a33a3b510_72c46a0c.webp',
    galleryImages: [
      '/assets/aistudio/7e0f6930-652c-4e49-9fe6-0d4a33a3b510_72c46a0c.webp',
      '/assets/aistudio/265414e4-ca69-4da4-97d2-2faa59fb59c3_3e03dfe8.webp',
    ],
    colorways: SIGNATURE_TEE_COLORWAYS,
    description:
      'Signature Brotherhood graphic t-shirt featuring the chest box crest and full MMXXIII manifesto back print across 9 official colorways.',
    collection: 'legacy',
    variants: [
      { size: 'S', stock: 15 },
      { size: 'M', stock: 25 },
      { size: 'L', stock: 20 },
      { size: 'XL', stock: 15 },
      { size: 'XXL', stock: 10 },
    ],
    totalStock: 85,
  },
  {
    name: 'BLACK CAP',
    category: 'CAPS',
    price: 13000,
    imageColor: '#171717',
    imageUrl: '/assets/aistudio/IMG_2578_7f3c55f1.jpeg',
    galleryImages: ['/assets/aistudio/IMG_2579_6cefbed7.jpeg'],
    collection: 'legacy',
    variants: [{ size: 'OS', stock: 24 }],
    totalStock: 24,
  },
  {
    name: 'RED CAP',
    category: 'CAPS',
    price: 13000,
    imageColor: '#DC2626',
    imageUrl: '/assets/aistudio/IMG_2569_d79f03a6.jpeg',
    galleryImages: ['/assets/aistudio/IMG_2577_970bbdd8.jpeg'],
    collection: 'legacy',
    variants: [{ size: 'OS', stock: 24 }],
    totalStock: 24,
  },
  {
    name: 'PINK CAP',
    category: 'CAPS',
    price: 13000,
    imageColor: '#F472B6',
    imageUrl: '/assets/aistudio/IMG_2573_c93b12ac.jpeg',
    galleryImages: ['/assets/aistudio/IMG_2575_304199b9.jpeg'],
    collection: 'legacy',
    variants: [{ size: 'OS', stock: 24 }],
    totalStock: 24,
  },
];

const SEED_CREATOR_POSTS: Omit<CreatorPost, 'id'>[] = [
  {
    creatorName: 'BROTHERHOOD FIT',
    handle: '@brotherhoodbrandxxiii',
    mediaUrl: '/assets/aistudio/IMG_2360_a2990339.jpg',
    isVideo: false,
    socialLink: 'https://instagram.com/brotherhoodbrandxxiii',
    caption: 'Classic White T & Black Trucker Cap styled outdoors.',
    taggedProductIds: ['signature-graphic-tshirt', 'qkzbihclDklNDrlY5mv2'],
    featured: true,
  },
  {
    creatorName: 'BROTHERHOOD FIT',
    handle: '@brotherhoodbrandxxiii',
    mediaUrl: '/assets/aistudio/IMG_2350_79da805c.jpg',
    isVideo: false,
    socialLink: 'https://instagram.com/brotherhoodbrandxxiii',
    caption: 'Signature Pink T heavyweight logo tee.',
    taggedProductIds: ['signature-graphic-tshirt'],
    featured: true,
  },
  {
    creatorName: 'BROTHERHOOD FIT',
    handle: '@brotherhoodbrandxxiii',
    mediaUrl: '/assets/aistudio/IMG_2354_2_29ab9819.jpg',
    isVideo: false,
    socialLink: 'https://instagram.com/brotherhoodbrandxxiii',
    caption: 'Pink Trucker Cap with embroidered Old English crest.',
    taggedProductIds: ['HZKUfOCQzY75XnlvCEn7'],
    featured: true,
  },
  {
    creatorName: 'BROTHERHOOD FIT',
    handle: '@brotherhoodbrandxxiii',
    mediaUrl: '/assets/aistudio/IMG_2348_3_f9a1e927.jpg',
    isVideo: false,
    socialLink: 'https://instagram.com/brotherhoodbrandxxiii',
    caption: 'White T studio editorial fit under ambient blue glow.',
    taggedProductIds: ['signature-graphic-tshirt'],
    featured: true,
  },
  {
    creatorName: 'BROTHERHOOD FIT',
    handle: '@brotherhoodbrandxxiii',
    mediaUrl: '/assets/aistudio/IMG_2356_2_a61f5b99.jpg',
    isVideo: false,
    socialLink: 'https://instagram.com/brotherhoodbrandxxiii',
    caption: 'Black T with crimson vertical script graphic on street walk.',
    taggedProductIds: ['signature-graphic-tshirt'],
    featured: true,
  },
  {
    creatorName: 'BROTHERHOOD FIT',
    handle: '@brotherhoodbrandxxiii',
    mediaUrl: '/assets/aistudio/IMG_2359_2_daf8b511.jpg',
    isVideo: false,
    socialLink: 'https://instagram.com/brotherhoodbrandxxiii',
    caption: 'Pink T MMXXIII manifesto back print.',
    taggedProductIds: ['signature-graphic-tshirt'],
    featured: true,
  },
  {
    creatorName: 'BROTHERHOOD FIT',
    handle: '@brotherhoodbrandxxiii',
    mediaUrl: '/assets/aistudio/IMG_2355_2_56af494d.jpg',
    isVideo: false,
    socialLink: 'https://instagram.com/brotherhoodbrandxxiii',
    caption: 'Brown T MMXXIII manifesto back print.',
    taggedProductIds: ['signature-graphic-tshirt'],
    featured: true,
  },
  {
    creatorName: 'BROTHERHOOD FIT',
    handle: '@brotherhoodbrandxxiii',
    mediaUrl: '/assets/aistudio/IMG_2351_c239669a.jpg',
    isVideo: false,
    socialLink: 'https://instagram.com/brotherhoodbrandxxiii',
    caption: 'Pink Cap & Black Cap duo with signature BrotherHood tote.',
    taggedProductIds: ['HZKUfOCQzY75XnlvCEn7', 'qkzbihclDklNDrlY5mv2'],
    featured: true,
  },
  {
    creatorName: '@am_not_themba',
    handle: '@am_not_themba',
    mediaUrl: '/assets/aistudio/IMG_2361_aaf42a20.PNG',
    isVideo: false,
    socialLink: 'https://instagram.com/am_not_themba',
    caption: 'White T MMXXIII back graphic styled on the steps.',
    taggedProductIds: ['signature-graphic-tshirt', 'qkzbihclDklNDrlY5mv2'],
    featured: true,
  },
  {
    creatorName: 'BROTHERHOOD FIT',
    handle: '@brotherhoodbrandxxiii',
    mediaUrl: '/assets/aistudio/IMG_2352_3a59b1e1.jpg',
    isVideo: false,
    socialLink: 'https://instagram.com/brotherhoodbrandxxiii',
    caption: 'Saffron gold vertical red script fit check.',
    taggedProductIds: [],
    featured: true,
  },
];

export default function App() {
  const [settings, setSettings] = useState<Settings>(() => {
    try {
      const cachedWhatsapp = localStorage.getItem('brotherhood_whatsapp_number');
      const normalizedWhatsapp = normalizeStoreWhatsAppNumber(cachedWhatsapp);
      if (cachedWhatsapp && cachedWhatsapp !== normalizedWhatsapp) {
        localStorage.setItem('brotherhood_whatsapp_number', normalizedWhatsapp);
      }
      const cachedHero = readCachedHeroPlaylist();
      return {
        ...DEFAULT_SETTINGS,
        whatsappNumber: normalizedWhatsapp,
        ...(cachedHero
          ? {
              heroVideoUrls: cachedHero.heroVideoUrls,
              heroVideoUrl: cachedHero.heroVideoUrl,
            }
          : {}),
      };
    } catch {
      return DEFAULT_SETTINGS;
    }
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [creatorPosts, setCreatorPosts] = useState<CreatorPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [view, setView] = useState<'store' | 'admin' | 'shop'>('store');
  const [initialShopCategory, setInitialShopCategory] = useState<string>('all');
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('legacy_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [quickViewOptions, setQuickViewOptions] = useState<QuickViewOptions>({});
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(() => auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);
  const isAuthorizedAdminRef = React.useRef(false);
  const handledProductDeepLinkRef = React.useRef(false);
  const latestSettingsTsRef = React.useRef<number>(0);
  const sessionSavedTsRef = React.useRef<number>(0);
  const [isAdminUnlocked, setIsAdminUnlocked] = useState<boolean>(() => {
    try {
      return (
        sessionStorage.getItem('brotherhood_admin_unlocked') === 'true' ||
        localStorage.getItem('brotherhood_admin_unlocked') === 'true'
      );
    } catch {
      return false;
    }
  });

  // Firebase Auth Readiness & Admin Authorization Listener
  useEffect(() => {
    let active = true;
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setAuthUser(user);
      const allowed = await verifyFirebaseAdminAccess(user);
      if (!active) return;
      isAuthorizedAdminRef.current = allowed;
      setIsAuthorizedAdmin(allowed);
      setAuthReady(true);
    });
    return () => {
      active = false;
      unsubscribeAuth();
    };
  }, []);

  // Open Product Detail modal automatically if ?product=<id> link is visited (e.g. from WhatsApp order)
  useEffect(() => {
    if (handledProductDeepLinkRef.current || products.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const linkedProductId = params.get('product');
    if (!linkedProductId) return;
    const matched = products.find((p) => p.id === linkedProductId);
    if (matched) {
      handledProductDeepLinkRef.current = true;
      setQuickViewProduct(matched);
    }
  }, [products]);

  // Keep open Product Detail modal synced live if products update from another device or page
  useEffect(() => {
    if (!quickViewProduct?.id) return;
    const updated = products.find((p) => p.id === quickViewProduct.id);
    if (updated && JSON.stringify(updated) !== JSON.stringify(quickViewProduct)) {
      setQuickViewProduct(updated);
    }
  }, [products, quickViewProduct]);

  // Sync Cart to LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem('legacy_cart', JSON.stringify(cart));
    } catch (e) {
      console.error('Failed to save cart to localStorage', e);
    }
  }, [cart]);

  // Always start on the main Storefront page; clear any stale view hash on load
  useEffect(() => {
    if (window.location.hash === '#admin' || window.location.hash === '#shop') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    setView('store');

    const handleHash = () => {
      const hash = window.location.hash;
      if (hash === '#admin') setView('admin');
      else if (hash === '#shop') setView('shop');
      else setView('store');
    };

    window.addEventListener('hashchange', handleHash);

    let unsubProductsFallback: (() => void) | undefined;
    let unsubCreatorsFallback: (() => void) | undefined;
    let latestFirestoreSettingsTs = 0;
    let latestSupabaseSettingsTs = 0;
    let hasBackfilledProducts = false;
    let hasBackfilledCreators = false;
    let productsReady = false;
    let settingsReady = false;
    const defaultHero = DEFAULT_HERO_LOOP_PATH;
    const hasCustomHeroRef = {
      current: readHasAdminCustomHeroFlag() || Boolean(readCachedHeroPlaylist()?.heroVideoUrls.some(isCustomHeroMediaUrl)),
    };

    const markProductsReady = () => {
      productsReady = true;
      setIsLoadingProducts(false);
      if (settingsReady) setLoading(false);
    };

    const markSettingsReady = () => {
      settingsReady = true;
      if (productsReady) setLoading(false);
    };

    const loadingTimeoutId = setTimeout(() => {
      setLoading(false);
      setIsLoadingProducts(false);
    }, 2500);

    const applySupabaseSettings = (incoming: Settings) => {
      const incomingTs = Number(incoming.settingsUpdatedAt) || 0;
      const newestKnownTs = Math.max(latestFirestoreSettingsTs, sessionSavedTsRef.current);
      if (newestKnownTs > 0 && incomingTs > 0 && newestKnownTs > incomingTs + 1500) {
        return;
      }
      if (incomingTs > latestSupabaseSettingsTs) {
        latestSupabaseSettingsTs = incomingTs;
      }
      if (incomingTs > latestSettingsTsRef.current) {
        latestSettingsTsRef.current = incomingTs;
      }

      const explicitReset = incoming.heroExplicitDefaultReset === true;
      const cleanedRawUrls = (
        Array.isArray(incoming.heroVideoUrls) ? normalizeHeroMediaList(incoming.heroVideoUrls) : []
      ).map((u) => (u === LEGACY_DEFAULT_HERO_PATH ? DEFAULT_HERO_LOOP_PATH : u));
      const customOnlyUrls = cleanedRawUrls.filter((u) => !isDefaultHeroPath(u));
      const rawSingleRaw = incoming.heroVideoUrl
        ? normalizeMediaUrlInput(incoming.heroVideoUrl)
        : '';
      const rawSingleHero =
        rawSingleRaw === LEGACY_DEFAULT_HERO_PATH ? DEFAULT_HERO_LOOP_PATH : rawSingleRaw;
      const customSingleHero = isCustomHeroMediaUrl(rawSingleHero) ? rawSingleHero : '';

      const hasIncomingCustom = customOnlyUrls.length > 0 || Boolean(customSingleHero);
      if (hasIncomingCustom) {
        hasCustomHeroRef.current = true;
        writeHasAdminCustomHeroFlag(true);
      } else if (explicitReset) {
        hasCustomHeroRef.current = false;
        writeHasAdminCustomHeroFlag(false);
      }

      // If admin has uploaded custom hero media and no Reset to Default action was triggered,
      // ignore the default loop path entirely.
      const cleanedHeroUrls =
        customOnlyUrls.length > 0
          ? customOnlyUrls
          : explicitReset
          ? cleanedRawUrls.length > 0
            ? cleanedRawUrls
            : [defaultHero]
          : [];
      const cleanedSingleHero = customSingleHero
        ? customSingleHero
        : explicitReset
        ? rawSingleHero || defaultHero
        : '';

      const finalHeroUrls =
        cleanedHeroUrls.length > 0
          ? cleanedHeroUrls
          : cleanedSingleHero
          ? [cleanedSingleHero]
          : undefined;
      const finalHeroUrl = finalHeroUrls?.[0] || cleanedSingleHero || undefined;

      setSettings((prev) => {
        const prevCustomUrls = (prev.heroVideoUrls || []).filter(isCustomHeroMediaUrl);
        const prevHasCustom = prevCustomUrls.length > 0 || isCustomHeroMediaUrl(prev.heroVideoUrl);
        const incomingIsDefaultPath =
          cleanedRawUrls.some((u) => isDefaultHeroPath(u)) || isDefaultHeroPath(rawSingleHero);

        if ((prevHasCustom || hasCustomHeroRef.current) && !explicitReset) {
          const preservedUrls =
            customOnlyUrls.length > 0
              ? customOnlyUrls
              : customSingleHero
              ? [customSingleHero]
              : prevCustomUrls.length > 0
              ? prevCustomUrls
              : prev.heroVideoUrls || [];
          const preservedUrl = preservedUrls[0] || prev.heroVideoUrl || '';

          if (preservedUrls.some(isCustomHeroMediaUrl) || incomingIsDefaultPath) {
            writeCachedHeroPlaylist(preservedUrls, preservedUrl, false);
            return {
              ...prev,
              ...incoming,
              heroVideoUrls: preservedUrls,
              heroVideoUrl: preservedUrl,
              heroExplicitDefaultReset: false,
              whatsappNumber: normalizeStoreWhatsAppNumber(
                incoming.whatsappNumber && incoming.whatsappNumber.trim()
                  ? incoming.whatsappNumber
                  : prev.whatsappNumber
              ),
            };
          }
        }

        if (explicitReset && !hasIncomingCustom) {
          const resetUrls = [defaultHero];
          writeCachedHeroPlaylist(resetUrls, defaultHero, true);
          return {
            ...prev,
            ...incoming,
            heroVideoUrls: resetUrls,
            heroVideoUrl: defaultHero,
            heroExplicitDefaultReset: true,
            whatsappNumber: normalizeStoreWhatsAppNumber(
              incoming.whatsappNumber && incoming.whatsappNumber.trim()
                ? incoming.whatsappNumber
                : prev.whatsappNumber
            ),
          };
        }

        if (finalHeroUrls && finalHeroUrls.length > 0) {
          const isDefaultOnly =
            explicitReset && finalHeroUrls.length === 1 && isDefaultHeroPath(finalHeroUrls[0]);
          writeCachedHeroPlaylist(finalHeroUrls, finalHeroUrl, isDefaultOnly);
        }

        const safeUrls =
          finalHeroUrls && finalHeroUrls.length > 0
            ? finalHeroUrls
            : prevCustomUrls.length > 0
            ? prevCustomUrls
            : !hasCustomHeroRef.current
            ? [defaultHero]
            : [];
        const safeUrl =
          finalHeroUrl !== undefined
            ? finalHeroUrl
            : safeUrls[0] || (isCustomHeroMediaUrl(prev.heroVideoUrl) ? prev.heroVideoUrl : '');

        return {
          ...prev,
          ...incoming,
          heroVideoUrls: safeUrls,
          heroVideoUrl: safeUrl,
          heroExplicitDefaultReset:
            !safeUrls.some(isCustomHeroMediaUrl) && safeUrls.some((u) => isDefaultHeroPath(u)),
          whatsappNumber: normalizeStoreWhatsAppNumber(
            incoming.whatsappNumber && incoming.whatsappNumber.trim()
              ? incoming.whatsappNumber
              : prev.whatsappNumber
          ),
        };
      });

      if (incoming.supabaseUrl || incoming.supabaseAnonKey || incoming.supabaseBucket) {
        updateSupabaseConfig({
          url: incoming.supabaseUrl,
          anonKey: incoming.supabaseAnonKey,
          bucket: incoming.supabaseBucket,
        });
      }
      try {
        if (incoming.whatsappNumber !== undefined) {
          const normalizedIncomingWa = normalizeStoreWhatsAppNumber(incoming.whatsappNumber);
          localStorage.setItem('brotherhood_whatsapp_number', normalizedIncomingWa);
        }
      } catch {}
    };

    const applyFirestoreGlobalData = (data: any, isFromCache = false) => {
      const firestoreTs = Number(data.settingsUpdatedAt) || 0;
      const newestKnownTs = Math.max(latestSupabaseSettingsTs, sessionSavedTsRef.current);
      if (isFromCache && newestKnownTs > 0 && firestoreTs < newestKnownTs) {
        return;
      }
      if (newestKnownTs > 0 && firestoreTs > 0 && newestKnownTs > firestoreTs + 1500) {
        return;
      }
      if (firestoreTs > latestFirestoreSettingsTs) {
        latestFirestoreSettingsTs = firestoreTs;
      }
      if (firestoreTs > latestSettingsTsRef.current) {
        latestSettingsTsRef.current = firestoreTs;
      }

      const explicitReset = data.heroExplicitDefaultReset === true;
      const heroUrls = Array.isArray(data.heroVideoUrls) ? data.heroVideoUrls : [];
          const normalizedHeroUrls = normalizeHeroMediaList(
            heroUrls.filter(
              (u: unknown): u is string =>
                typeof u === 'string' &&
                u.trim().length > 0 &&
                !u.includes('Scene-1') &&
                !u.includes('Scene-7')
            )
          ).map((u) => (u === LEGACY_DEFAULT_HERO_PATH ? defaultHero : u));
          const customOnlyFirestore = normalizedHeroUrls.filter((u) => !isDefaultHeroPath(u));
          const rawSingleRaw =
            typeof data.heroVideoUrl === 'string' &&
            data.heroVideoUrl.trim().length > 0 &&
            !data.heroVideoUrl.includes('Scene-1') &&
            !data.heroVideoUrl.includes('Scene-7')
              ? normalizeMediaUrlInput(data.heroVideoUrl)
              : '';
          const rawSingleHero =
            rawSingleRaw === LEGACY_DEFAULT_HERO_PATH ? defaultHero : rawSingleRaw;
          const customSingleHero = isCustomHeroMediaUrl(rawSingleHero) ? rawSingleHero : '';

          const hasFirestoreCustom = customOnlyFirestore.length > 0 || Boolean(customSingleHero);
          if (hasFirestoreCustom) {
            hasCustomHeroRef.current = true;
            writeHasAdminCustomHeroFlag(true);
          } else if (explicitReset) {
            hasCustomHeroRef.current = false;
            writeHasAdminCustomHeroFlag(false);
          }

          // Ignore the default loop path completely unless an explicit Reset to Default action was triggered
          // or no custom hero media has ever been configured
          const cleanedHeroUrls =
            customOnlyFirestore.length > 0
              ? customOnlyFirestore
              : explicitReset
              ? normalizedHeroUrls.length > 0
                ? normalizedHeroUrls
                : [defaultHero]
              : [];
          const validSingleHeroUrl = customSingleHero
            ? customSingleHero
            : explicitReset
            ? rawSingleHero || defaultHero
            : '';

          const merged: Settings = {
            ...DEFAULT_SETTINGS,
            ...data,
            whatsappNumber: normalizeStoreWhatsAppNumber(
              typeof data.whatsappNumber === 'string' ? data.whatsappNumber : undefined
            ),
          };
          if (cleanedHeroUrls.length === 0 && !validSingleHeroUrl) {
            const cachedHero = readCachedHeroPlaylist();
            const cachedCustomUrls = (cachedHero?.heroVideoUrls || []).filter(isCustomHeroMediaUrl);
            if (cachedCustomUrls.length > 0) {
              merged.heroVideoUrls = cachedCustomUrls;
              merged.heroVideoUrl = cachedCustomUrls[0];
              merged.heroExplicitDefaultReset = false;
            } else if (!hasCustomHeroRef.current) {
              merged.heroVideoUrl = defaultHero;
              merged.heroVideoUrls = [defaultHero];
              merged.heroExplicitDefaultReset = true;
              writeCachedHeroPlaylist([defaultHero], defaultHero, true);
            } else {
              merged.heroVideoUrl = '';
              merged.heroVideoUrls = [];
              writeCachedHeroPlaylist([], '', false);
            }
          } else if (cleanedHeroUrls.length > 0) {
            const isFirestoreOnlyDefault =
              explicitReset &&
              cleanedHeroUrls.length === 1 &&
              isDefaultHeroPath(cleanedHeroUrls[0]);

            merged.heroVideoUrls = isFirestoreOnlyDefault ? [defaultHero] : cleanedHeroUrls;
            merged.heroVideoUrl = isFirestoreOnlyDefault
              ? defaultHero
              : validSingleHeroUrl || cleanedHeroUrls[0];
            merged.heroExplicitDefaultReset = isFirestoreOnlyDefault;
            writeCachedHeroPlaylist(
              merged.heroVideoUrls,
              merged.heroVideoUrl,
              isFirestoreOnlyDefault
            );
          } else if (validSingleHeroUrl) {
            const isDefaultSingle = explicitReset && isDefaultHeroPath(validSingleHeroUrl);
            const resolvedUrl = isDefaultSingle ? defaultHero : validSingleHeroUrl;
            merged.heroVideoUrls = [resolvedUrl];
            merged.heroVideoUrl = resolvedUrl;
            merged.heroExplicitDefaultReset = isDefaultSingle;
            writeCachedHeroPlaylist(
              merged.heroVideoUrls,
              merged.heroVideoUrl,
              isDefaultSingle
            );
          }
          setSettings(merged);
          if (!isFromCache) {
            markSettingsReady();
          }
          if (merged.supabaseUrl || merged.supabaseAnonKey || merged.supabaseBucket) {
            updateSupabaseConfig({
              url: merged.supabaseUrl,
              anonKey: merged.supabaseAnonKey,
              bucket: merged.supabaseBucket,
            });
          }
          if (merged.whatsappNumber) {
            try {
              localStorage.setItem('brotherhood_whatsapp_number', merged.whatsappNumber);
            } catch {}
          } else {
            try {
              localStorage.removeItem('brotherhood_whatsapp_number');
            } catch {}
          }
    };

    // Validate Firestore connectivity on initial boot
    async function testConnection() {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error('Please check your Firebase configuration.');
        }
      }
    }
    void testConnection();

    // Fetch master settings directly from Firestore server on initial boot so cached defaults never flash
    getDocFromServer(doc(db, 'settings', 'global'))
      .then((snap) => {
        if (snap.exists()) {
          applyFirestoreGlobalData(snap.data(), false);
        } else {
          markSettingsReady();
        }
      })
      .catch((e) => {
        if (e instanceof Error && e.message.includes('the client is offline')) {
          console.error('Please check your Firebase configuration.');
        }
        markSettingsReady();
      });

    // Listen to Settings (Admin master source of truth across all devices)
    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'global'),
      (snap) => {
        if (snap.exists()) {
          applyFirestoreGlobalData(snap.data(), snap.metadata.fromCache);
        } else {
          if (isAuthorizedAdminRef.current) {
            setDoc(doc(db, 'settings', 'global'), DEFAULT_SETTINGS).catch((error) =>
              handleFirestoreError(error, OperationType.WRITE, 'settings/global')
            );
          }
          if (!snap.metadata.fromCache) {
            markSettingsReady();
          }
        }
      },
      (error) => {
        markSettingsReady();
        handleFirestoreError(error, OperationType.GET, 'settings/global');
      }
    );

    // Listen to Products (bounded by limit for Firestore quota efficiency)
    const q = query(collection(db, 'products'), orderBy('createdAt', 'desc'), limit(50));
    const unsubProducts = onSnapshot(
      q,
      (snap) => {
        const loaded = snap.docs.map((d) =>
          normalizeSignatureTeeProduct({ id: d.id, ...d.data() } as Product)
        );
        const hasSeededBefore = localStorage.getItem('legacy_db_seeded');
        if (loaded.length === 0 && !hasSeededBefore && !snap.metadata.fromCache && isAuthorizedAdminRef.current) {
          localStorage.setItem('legacy_db_seeded', 'true');
          // Seed initial products once on initial empty setup (admin-authenticated only)
          SEED_PRODUCTS.forEach(async (p) => {
            try {
              const ref = await addDoc(collection(db, 'products'), {
                ...p,
                createdAt: serverTimestamp(),
              });
              await syncProductToSupabase({ ...p, id: ref.id });
            } catch (error) {
              handleFirestoreError(error, OperationType.CREATE, 'products');
            }
          });
        } else {
          setProducts(loaded);
        }
        markProductsReady();
      },
      (err) => {
        console.warn('Ordered products query failed, falling back:', err);
        unsubProductsFallback = onSnapshot(
          query(collection(db, 'products'), limit(50)),
          (snap) => {
            const loaded = snap.docs.map((d) =>
              normalizeSignatureTeeProduct({ id: d.id, ...d.data() } as Product)
            );
            setProducts(loaded);
            markProductsReady();
          },
          (fallbackErr) => {
            markProductsReady();
            handleFirestoreError(fallbackErr, OperationType.LIST, 'products');
          }
        );
      }
    );

    // Listen to Creator Posts (bounded by limit for Firestore quota efficiency)
    const qCreators = query(collection(db, 'creators_club'), orderBy('createdAt', 'desc'), limit(50));
    const unsubCreators = onSnapshot(
      qCreators,
      (snap) => {
        const loaded = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CreatorPost));
        const hasSeededCreators = localStorage.getItem('creators_db_seeded');
        if (loaded.length === 0 && !hasSeededCreators && !snap.metadata.fromCache && isAuthorizedAdminRef.current) {
          localStorage.setItem('creators_db_seeded', 'true');
          SEED_CREATOR_POSTS.forEach(async (cp) => {
            try {
              const ref = await addDoc(collection(db, 'creators_club'), {
                ...cp,
                createdAt: serverTimestamp(),
              });
              await syncCreatorPostToSupabase({ ...cp, id: ref.id });
            } catch (error) {
              handleFirestoreError(error, OperationType.CREATE, 'creators_club');
            }
          });
        } else {
          setCreatorPosts(loaded);
        }
      },
      (err) => {
        console.warn('Creators ordered query failed, falling back:', err);
        unsubCreatorsFallback = onSnapshot(
          query(collection(db, 'creators_club'), limit(50)),
          (snap) => {
            const loaded = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CreatorPost));
            setCreatorPosts(loaded);
          },
          (fallbackErr) => {
            handleFirestoreError(fallbackErr, OperationType.LIST, 'creators_club');
          }
        );
      }
    );

    // Initial Supabase hydration + one-time backfill if a Supabase table is completely empty
    const hydrateFromSupabase = async () => {
      const supa = await fetchSupabaseData();
      if (supa.products && supa.products.length > 0) {
        const normalizedSupaProducts = supa.products.map(normalizeSignatureTeeProduct);
        setProducts((prev) => (prev.length === 0 ? normalizedSupaProducts : prev));
        setLoading(false);
      } else if (supa.products && supa.products.length === 0 && !hasBackfilledProducts) {
        hasBackfilledProducts = true;
        setProducts((current) => {
          current.forEach((p) => {
            if (p.id) syncProductToSupabase(p).catch(() => {});
          });
          return current;
        });
      }

      if (supa.creatorPosts && supa.creatorPosts.length > 0) {
        setCreatorPosts((prev) => (prev.length === 0 ? supa.creatorPosts! : prev));
      } else if (supa.creatorPosts && supa.creatorPosts.length === 0 && !hasBackfilledCreators) {
        hasBackfilledCreators = true;
        setCreatorPosts((current) => {
          current.forEach((cp) => {
            if (cp.id) syncCreatorPostToSupabase(cp).catch(() => {});
          });
          return current;
        });
      }

      if (supa.settings) {
        applySupabaseSettings(supa.settings);
      }
    };
    void hydrateFromSupabase();

    const refreshMasterSettingsFromServer = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      getDocFromServer(doc(db, 'settings', 'global'))
        .then((snap) => {
          if (snap.exists()) {
            applyFirestoreGlobalData(snap.data(), false);
          }
        })
        .catch(() => {});
    };

    window.addEventListener('focus', refreshMasterSettingsFromServer);
    window.addEventListener('online', refreshMasterSettingsFromServer);
    document.addEventListener('visibilitychange', refreshMasterSettingsFromServer);

    // Real-time Supabase synchronization across all connected devices (Broadcast + postgres_changes)
    const unsubSupabaseRealtime = subscribeToSupabaseRealtime({
      onSettings: (supaSettings) => {
        applySupabaseSettings(supaSettings);
      },
      onProducts: (supaProducts) => {
        setProducts(supaProducts.map(normalizeSignatureTeeProduct));
        setLoading(false);
      },
      onCreators: (supaCreators) => {
        setCreatorPosts(supaCreators);
      },
      onReconnected: () => {
        void hydrateFromSupabase();
        refreshMasterSettingsFromServer();
      },
    });

    return () => {
      clearTimeout(loadingTimeoutId);
      window.removeEventListener('hashchange', handleHash);
      window.removeEventListener('focus', refreshMasterSettingsFromServer);
      window.removeEventListener('online', refreshMasterSettingsFromServer);
      document.removeEventListener('visibilitychange', refreshMasterSettingsFromServer);
      unsubSettings();
      unsubProducts();
      if (unsubProductsFallback) unsubProductsFallback();
      unsubCreators();
      if (unsubCreatorsFallback) unsubCreatorsFallback();
      unsubSupabaseRealtime();
    };
  }, []);

  const handleOpenQuickView = (product: Product, options?: QuickViewOptions) => {
    setQuickViewOptions(options || {});
    setQuickViewProduct(product);
  };

  // Cart Handlers
  const handleAddToCart = (
    product: Product,
    size?: string,
    quantity: number = 1,
    selectedColor?: string,
    imageUrlOverride?: string
  ) => {
    const productColorways = resolveProductColorways(product);
    const resolvedColor =
      selectedColor || (productColorways.length > 0 ? productColorways[0].name : undefined);
    const resolvedImage =
      imageUrlOverride ||
      (productColorways.length > 0
        ? (
            productColorways.find((c) => c.name === resolvedColor) || productColorways[0]
          ).frontImage
        : product.imageUrl);
    const resolvedSize =
      size ||
      (product.variants && product.variants.some((v) => v.size === 'M' && v.stock > 0)
        ? 'M'
        : product.variants && product.variants.length > 0
        ? product.variants[0].size
        : 'M');
    const normalizedColor = resolvedColor || '';

    setCart((prev) => {
      const existingIdx = prev.findIndex(
        (item) =>
          item.id === product.id &&
          item.selectedSize === resolvedSize &&
          (item.selectedColor || '') === normalizedColor
      );
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = {
          ...copy[existingIdx],
          quantity: copy[existingIdx].quantity + quantity,
        };
        return copy;
      }
      return [
        ...prev,
        {
          ...product,
          imageUrl: resolvedImage,
          quantity,
          selectedSize: resolvedSize,
          ...(resolvedColor ? { selectedColor: resolvedColor } : {}),
        },
      ];
    });
    setIsCartOpen(true);
  };

  const handleUpdateQuantity = (
    productId: string,
    delta: number,
    size?: string,
    color?: string
  ) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (
            item.id === productId &&
            (!size || item.selectedSize === size) &&
            (color === undefined || (item.selectedColor || '') === (color || ''))
          ) {
            const nextQty = item.quantity + delta;
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const handleRemoveItem = (productId: string, size?: string, color?: string) => {
    setCart((prev) =>
      prev.filter(
        (item) =>
          !(
            item.id === productId &&
            (!size || item.selectedSize === size) &&
            (color === undefined || (item.selectedColor || '') === (color || ''))
          )
      )
    );
  };

  const handleClearCart = () => setCart([]);

  const stripUndefined = <T,>(val: T): T => {
    if (Array.isArray(val)) {
      return val.map((item) => stripUndefined(item)) as unknown as T;
    }
    if (val !== null && typeof val === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        if (v !== undefined) {
          out[k] = stripUndefined(v);
        }
      }
      return out as T;
    }
    return val;
  };

  const normalizeHexColor = (val: string | undefined, fallback: string) => {
    const candidate = (val || '').trim();
    return /^#[0-9A-Fa-f]{6}$/.test(candidate) ? candidate : fallback;
  };

  // Admin Firestore & Supabase Actions
  const handleSaveProduct = async (product: Product) => {
    const cleanProduct = stripUndefined(product);
    const { id, ...rawData } = cleanProduct;
    const data = {
      ...rawData,
      name: String(rawData.name || 'Garment').trim().slice(0, 140),
      category: String(rawData.category || 'STREETWEAR / TOPS').trim().slice(0, 60),
      price: Math.max(0, Math.min(100000000, Number(rawData.price) || 0)),
      imageColor: normalizeHexColor(rawData.imageColor, '#171717'),
      collection: rawData.collection === 'featured' ? 'featured' : 'legacy',
      ...(rawData.description !== undefined
        ? { description: String(rawData.description).slice(0, 2000) }
        : {}),
      ...(rawData.imageUrl !== undefined
        ? { imageUrl: String(rawData.imageUrl).slice(0, 200000) }
        : {}),
      ...(Array.isArray(rawData.galleryImages)
        ? { galleryImages: rawData.galleryImages.slice(0, 30) }
        : {}),
      ...(Array.isArray(rawData.colorways)
        ? { colorways: rawData.colorways.slice(0, 30) }
        : {}),
      ...(Array.isArray(rawData.details)
        ? { details: rawData.details.slice(0, 30) }
        : {}),
      ...(Array.isArray(rawData.variants)
        ? { variants: rawData.variants.slice(0, 20) }
        : {}),
    };
    try {
      let savedId = id;
      if (id) {
        const [firestoreRes] = await Promise.allSettled([
          updateDoc(doc(db, 'products', id), data as any),
          syncProductToSupabase({ ...cleanProduct, ...data, id } as Product),
        ]);
        if (firestoreRes.status === 'rejected') {
          throw firestoreRes.reason;
        }
      } else {
        const docRef = await addDoc(collection(db, 'products'), {
          ...data,
          createdAt: serverTimestamp(),
        });
        savedId = docRef.id;
        await syncProductToSupabase({ ...cleanProduct, ...data, id: savedId } as Product);
      }
    } catch (error) {
      handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, id ? `products/${id}` : 'products');
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    const [firestoreRes] = await Promise.allSettled([
      deleteDoc(doc(db, 'products', productId)),
      deleteProductFromSupabase(productId),
    ]);
    if (firestoreRes.status === 'rejected') {
      handleFirestoreError(firestoreRes.reason, OperationType.DELETE, `products/${productId}`);
    }
  };

  const handleSaveSettings = async (newSettings: Settings) => {
    const { studioGallery: nextGallery, ...settingsWithoutGallery } = stripUndefined(newSettings);
    const savedAt = Date.now();
    latestSettingsTsRef.current = savedAt;
    sessionSavedTsRef.current = savedAt;
    const cleanSettings = {
      ...(settingsWithoutGallery as Settings),
      brandName: String(settingsWithoutGallery.brandName || DEFAULT_SETTINGS.brandName)
        .trim()
        .slice(0, 100),
      primaryColor: normalizeHexColor(
        settingsWithoutGallery.primaryColor,
        DEFAULT_SETTINGS.primaryColor
      ),
      backgroundColor: normalizeHexColor(
        settingsWithoutGallery.backgroundColor,
        DEFAULT_SETTINGS.backgroundColor
      ),
      settingsUpdatedAt: savedAt,
    };

    const defaultHero = DEFAULT_HERO_LOOP_PATH;
    const explicitDefaultResetRequested = cleanSettings.heroExplicitDefaultReset === true;
    const rawHeroUrls = Array.isArray(cleanSettings.heroVideoUrls)
      ? normalizeHeroMediaList(cleanSettings.heroVideoUrls).map((u) =>
          u === LEGACY_DEFAULT_HERO_PATH ? defaultHero : u
        )
      : cleanSettings.heroVideoUrl
      ? normalizeHeroMediaList([cleanSettings.heroVideoUrl]).map((u) =>
          u === LEGACY_DEFAULT_HERO_PATH ? defaultHero : u
        )
      : undefined;
    const nextHeroUrls = rawHeroUrls
      ? (() => {
          const customOnly = rawHeroUrls.filter((u) => !isDefaultHeroPath(u));
          if (customOnly.length > 0) return customOnly;
          return explicitDefaultResetRequested ? [defaultHero] : [];
        })()
      : undefined;
    if (nextHeroUrls) {
      const hasCustomSaved = nextHeroUrls.some(isCustomHeroMediaUrl);
      const isExplicitResetNow =
        explicitDefaultResetRequested && !hasCustomSaved && nextHeroUrls.includes(defaultHero);
      cleanSettings.heroVideoUrls = nextHeroUrls;
      cleanSettings.heroVideoUrl =
        nextHeroUrls[0] ||
        (isExplicitResetNow ? defaultHero : '') ||
        '';
      cleanSettings.heroExplicitDefaultReset = isExplicitResetNow;
      if (hasCustomSaved) {
        writeHasAdminCustomHeroFlag(true);
      } else if (isExplicitResetNow) {
        writeHasAdminCustomHeroFlag(false);
      }
      writeCachedHeroPlaylist(nextHeroUrls, cleanSettings.heroVideoUrl, isExplicitResetNow);
    }

    setSettings((prev) => ({
      ...prev,
      ...cleanSettings,
      ...(nextGallery ? { studioGallery: nextGallery } : {}),
    }));
    if (
      cleanSettings.supabaseUrl !== undefined ||
      cleanSettings.supabaseAnonKey !== undefined ||
      cleanSettings.supabaseBucket !== undefined
    ) {
      updateSupabaseConfig({
        url: cleanSettings.supabaseUrl,
        anonKey: cleanSettings.supabaseAnonKey,
        bucket: cleanSettings.supabaseBucket,
      });
    }
    try {
      if (cleanSettings.whatsappNumber !== undefined) {
        if (cleanSettings.whatsappNumber) {
          localStorage.setItem('brotherhood_whatsapp_number', cleanSettings.whatsappNumber);
        } else {
          localStorage.removeItem('brotherhood_whatsapp_number');
        }
      }
      if (cleanSettings.adminPassword !== undefined) {
        if (cleanSettings.adminPassword) {
          localStorage.setItem('brotherhood_admin_password', cleanSettings.adminPassword);
        } else {
          localStorage.removeItem('brotherhood_admin_password');
        }
      }
    } catch {}

    const syncTasks: Promise<unknown>[] = [
      setDoc(
        doc(db, 'settings', 'global'),
        {
          ...cleanSettings,
          studioGallery: deleteField(),
        } as any,
        { merge: true }
      ),
      syncSettingsToSupabase(cleanSettings),
      emitRealtimeBroadcast('full_sync', {
        settings: cleanSettings,
        studioGallery: nextGallery,
        products,
        creatorPosts,
      }),
    ];
    if (nextGallery) {
      syncTasks.push(syncStudioGalleryToSupabase(nextGallery));
    }
    const [firestoreRes] = await Promise.allSettled(syncTasks);
    if (firestoreRes.status === 'rejected') {
      handleFirestoreError(firestoreRes.reason, OperationType.UPDATE, 'settings/global');
    }
  };

  const handleSaveWhatsappNumber = async (rawNumber: string) => {
    const cleanNumber = rawNumber.trim();
    const updatedAt = Date.now();
    latestSettingsTsRef.current = updatedAt;
    sessionSavedTsRef.current = updatedAt;
    const updatedSettings: Settings = {
      ...settings,
      whatsappNumber: cleanNumber,
      settingsUpdatedAt: updatedAt,
    };
    setSettings((prev) => ({ ...prev, whatsappNumber: cleanNumber, settingsUpdatedAt: updatedAt }));
    try {
      if (cleanNumber) {
        localStorage.setItem('brotherhood_whatsapp_number', cleanNumber);
      } else {
        localStorage.removeItem('brotherhood_whatsapp_number');
      }
    } catch {}
    const [firestoreRes] = await Promise.allSettled([
      setDoc(
        doc(db, 'settings', 'global'),
        { whatsappNumber: cleanNumber, settingsUpdatedAt: updatedAt },
        { merge: true }
      ),
      syncSettingsToSupabase(updatedSettings),
    ]);
    if (firestoreRes.status === 'rejected') {
      handleFirestoreError(firestoreRes.reason, OperationType.UPDATE, 'settings/global');
    }
  };

  const handleSaveApiKeys = async (keys: {
    supabaseUrl: string;
    supabaseAnonKey: string;
    supabaseBucket: string;
  }) => {
    const updatedCfg = updateSupabaseConfig({
      url: keys.supabaseUrl,
      anonKey: keys.supabaseAnonKey,
      bucket: keys.supabaseBucket,
    });
    const updatedAt = Date.now();
    latestSettingsTsRef.current = updatedAt;
    sessionSavedTsRef.current = updatedAt;
    const normalizedPayload = {
      supabaseUrl: updatedCfg.url,
      supabaseAnonKey: updatedCfg.anonKey,
      supabaseBucket: updatedCfg.bucket,
      settingsUpdatedAt: updatedAt,
    };
    setSettings((prev) => ({ ...prev, ...normalizedPayload }));
    const [firestoreRes] = await Promise.allSettled([
      setDoc(doc(db, 'settings', 'global'), normalizedPayload, { merge: true }),
      syncSettingsToSupabase({ ...settings, ...normalizedPayload }),
    ]);
    if (firestoreRes.status === 'rejected') {
      handleFirestoreError(firestoreRes.reason, OperationType.UPDATE, 'settings/global');
    }
  };

  // Creator Post Actions (strictly enforces firestore.rules isValidCreatorPost keys & limits)
  const handleSaveCreatorPost = async (post: CreatorPost) => {
    const { id } = post;
    const rawHandle = (post.handle || '@brotherhood').trim();
    const normalizedHandle = (rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`).slice(0, 120);
    const cleanPayload: Record<string, unknown> = {
      creatorName: String(post.creatorName || '').trim().slice(0, 120),
      handle: normalizedHandle,
      mediaUrl: String(post.mediaUrl || '').trim().slice(0, 200000),
      isVideo: Boolean(post.isVideo),
      featured: post.featured ?? true,
      taggedProductIds: Array.isArray(post.taggedProductIds)
        ? post.taggedProductIds.slice(0, 20)
        : [],
    };
    if (post.avatarUrl) cleanPayload.avatarUrl = String(post.avatarUrl).slice(0, 200000);
    if (post.socialLink !== undefined) cleanPayload.socialLink = String(post.socialLink).slice(0, 500);
    if (post.caption !== undefined) cleanPayload.caption = String(post.caption).slice(0, 1000);

    try {
      let savedId = id;
      if (id) {
        const [firestoreRes] = await Promise.allSettled([
          updateDoc(doc(db, 'creators_club', id), cleanPayload),
          syncCreatorPostToSupabase({
            ...(cleanPayload as unknown as CreatorPost),
            id,
          }),
        ]);
        if (firestoreRes.status === 'rejected') {
          throw firestoreRes.reason;
        }
      } else {
        const docRef = await addDoc(collection(db, 'creators_club'), {
          ...cleanPayload,
          createdAt: serverTimestamp(),
        });
        savedId = docRef.id;
        await syncCreatorPostToSupabase({
          ...(cleanPayload as unknown as CreatorPost),
          id: savedId,
        });
      }
    } catch (error) {
      handleFirestoreError(
        error,
        id ? OperationType.UPDATE : OperationType.CREATE,
        id ? `creators_club/${id}` : 'creators_club'
      );
    }
  };

  const handleDeleteCreatorPost = async (postId: string) => {
    const [firestoreRes] = await Promise.allSettled([
      deleteDoc(doc(db, 'creators_club', postId)),
      deleteCreatorPostFromSupabase(postId),
    ]);
    if (firestoreRes.status === 'rejected') {
      handleFirestoreError(firestoreRes.reason, OperationType.DELETE, `creators_club/${postId}`);
    }
  };

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  if (loading) {
    return <StorefrontPageSkeleton />;
  }

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div
      style={{
        backgroundColor: settings.backgroundColor || '#F8F7F3',
        color: settings.primaryColor || '#1A1815',
      }}
      className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col font-sans transition-colors duration-300 antialiased"
    >
      {/* Universal Navigation Bar */}
      <Navbar
        settings={settings}
        cartCount={totalCartCount}
        onOpenCart={() => setIsCartOpen(true)}
        activeView={view}
        onChangeView={(nextView) => {
          if (nextView === 'admin') {
            try {
              sessionStorage.removeItem('brotherhood_admin_unlocked');
              localStorage.removeItem('brotherhood_admin_unlocked');
            } catch {}
            setIsAdminLoginOpen(true);
            return;
          }
          if (nextView === 'shop') {
            setView('store');
            scrollToSection('collection-section');
            return;
          }
          setView(nextView);
        }}
        onScrollToSection={scrollToSection}
        onRequireAdminAuth={() => setIsAdminLoginOpen(true)}
      />

      {/* Persistent Header Video Banner (Displays in any tab, mobile & desktop view) */}
      <HeaderVideoBanner settings={settings} />

      {/* Main View Router */}
      <main className="flex-grow">
        {view === 'admin' ? (
          (isAdminUnlocked || (authReady && isAuthorizedAdmin)) ? (
            <AdminPanel
              products={products}
              settings={settings}
              creatorPosts={creatorPosts}
              onSaveProduct={handleSaveProduct}
              onDeleteProduct={handleDeleteProduct}
              onSaveSettings={handleSaveSettings}
              onSaveWhatsappNumber={handleSaveWhatsappNumber}
              onSaveApiKeys={handleSaveApiKeys}
              onSaveCreatorPost={handleSaveCreatorPost}
              onDeleteCreatorPost={handleDeleteCreatorPost}
              onBackToStore={() => {
                sessionStorage.removeItem('brotherhood_admin_unlocked');
                localStorage.removeItem('brotherhood_admin_unlocked');
                setIsAdminUnlocked(false);
                window.history.replaceState(null, '', window.location.pathname + window.location.search);
                setView('store');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ) : (
            <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
              <div className="w-12 h-12 bg-black text-white flex items-center justify-center mb-4">
                <Lock size={20} />
              </div>
              <h2 className="text-xl font-black uppercase tracking-tight mb-2">Admin Portal Locked</h2>
              <p className="text-xs text-zinc-500 font-mono uppercase tracking-widest mb-6">
                Enter admin password or sign in with Google to manage storefront.
              </p>
              <button
                onClick={() => setIsAdminLoginOpen(true)}
                className="bg-black text-white px-8 py-3 text-xs font-black uppercase tracking-[0.2em] hover:bg-zinc-800 transition-colors cursor-pointer shadow-md"
              >
                Enter Password / Unlock
              </button>
            </div>
          )
        ) : (
          <Storefront
            settings={settings}
            products={products}
            isLoadingProducts={isLoadingProducts}
            creatorPosts={creatorPosts}
            onAddToCart={(p, s, color, img) => handleAddToCart(p, s, 1, color, img)}
            onQuickView={handleOpenQuickView}
            onNavigateToShop={() => {
              scrollToSection('collection-section');
            }}
            onSubmitPost={handleSaveCreatorPost}
          />
        )}
      </main>

      {/* Editorial Footer */}
      {view !== 'admin' && (
        <Footer
          settings={settings}
          onNavigate={(target) => {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
            setView('store');
            if (target === 'shop') {
              scrollToSection('collection-section');
            } else {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
        />
      )}

      {/* Slide-out Cart Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        settings={settings}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
      />

      {/* Rich Product Detail Modal (PDP) */}
      <ProductDetailModal
        product={quickViewProduct}
        initialColorName={quickViewOptions.initialColorName}
        initialViewSide={quickViewOptions.initialViewSide}
        onClose={() => {
          setQuickViewProduct(null);
          setQuickViewOptions({});
          const params = new URLSearchParams(window.location.search);
          if (params.has('product')) {
            params.delete('product');
            const nextSearch = params.toString();
            const nextUrl =
              window.location.pathname +
              (nextSearch ? `?${nextSearch}` : '') +
              window.location.hash;
            window.history.replaceState(null, '', nextUrl);
          }
        }}
        onAddToCart={(p, s, q, color, img) => handleAddToCart(p, s, q, color, img)}
      />

      {/* Admin Authentication Gate Modal */}
      <AdminLoginModal
        isOpen={isAdminLoginOpen}
        currentUser={authUser}
        isAuthorizedAdmin={isAuthorizedAdmin}
        configuredPassword={settings.adminPassword}
        onClose={() => setIsAdminLoginOpen(false)}
        onSuccess={() => {
          setIsAdminUnlocked(true);
          setIsAdminLoginOpen(false);
          setView('admin');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
}
