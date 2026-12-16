import { Product, ProductColorway } from '../types';

export const SIGNATURE_TEE_COLORWAYS: ProductColorway[] = [
  {
    name: 'Black',
    slug: 'black',
    hex: '#171717',
    frontImage: '/assets/aistudio/7e0f6930-652c-4e49-9fe6-0d4a33a3b510_72c46a0c.webp',
    backImage: '/assets/aistudio/265414e4-ca69-4da4-97d2-2faa59fb59c3_3e03dfe8.webp',
  },
  {
    name: 'White',
    slug: 'white',
    hex: '#FFFFFF',
    frontImage: '/assets/aistudio/1d351c9b-d498-4ae3-b5a9-e39898efd174_a2670ab0.webp',
    backImage: '/assets/aistudio/edd9cc20-97e3-483b-b177-08ec1e677f90_4608abc1.webp',
  },
  {
    name: 'Maroon',
    slug: 'maroon',
    hex: '#7A1E28',
    frontImage: '/assets/aistudio/1bbf5d42-ab38-4f6f-8571-65d59b5ad504_7603f2f8.webp',
    backImage: '/assets/aistudio/c7df63e2-d459-42c1-bb83-4bd4a705f03f_0ab40e65.webp',
  },
  {
    name: 'Gold Yellow',
    slug: 'gold-yellow',
    hex: '#EBB52A',
    frontImage: '/assets/aistudio/a56037ba-e803-4257-852f-26eb96378b62_aede3b07.webp',
    backImage: '/assets/aistudio/353370f9-ea98-4b47-ad38-2d6cd7e03c81_9b28a5b9.webp',
  },
  {
    name: 'Hot Pink',
    slug: 'hot-pink',
    hex: '#F21B91',
    frontImage: '/assets/aistudio/f65ec906-19c8-4b9b-a659-266f570deb55_30d27b40.webp',
    backImage: '/assets/aistudio/5e947811-2140-48cb-9679-bdfd79c9fb43_45cfbdf6.webp',
  },
  {
    name: 'Royal Blue',
    slug: 'royal-blue',
    hex: '#1429A0',
    frontImage: '/assets/aistudio/c9557058-658e-4db4-9ce7-6b2b55e3c4b4_c004f2bc.webp',
    backImage: '/assets/aistudio/c39615d4-0433-4997-aca3-a8c2322887ca_1c58bbf3.webp',
  },
  {
    name: 'Forest Green',
    slug: 'forest-green',
    hex: '#206A2E',
    frontImage: '/assets/aistudio/8da7e413-456e-4790-a91d-5b8dbcc8b62e_20fe07a1.webp',
    backImage: '/assets/aistudio/e465962f-ea88-433b-a7de-e21e27b6bb3e_97af497e.webp',
  },
  {
    name: 'Cream',
    slug: 'cream',
    hex: '#EAE0CA',
    frontImage: '/assets/aistudio/3235b837-4ecd-4db1-bafb-492603ef1a38_75deb61b.webp',
    backImage: '/assets/aistudio/ab7feca0-0951-4a87-8f85-cb39766ce01f_11b7b1a2.webp',
  },
  {
    name: 'Orange',
    slug: 'orange',
    hex: '#FA7921',
    frontImage: '/assets/aistudio/56e0e70e-d3a2-4d28-b881-e0aa4c580ed1_71277a74.webp',
    backImage: '/assets/aistudio/5a522de2-c539-46db-b812-d7051db3cdc0_ad4d501b.webp',
  },
];

export function isSignatureGraphicTee(product?: Partial<Product> | null): boolean {
  if (!product) return false;
  const name = (product.name || '').trim().toLowerCase();
  const category = (product.category || '').trim().toUpperCase();
  return (
    name.includes('signature graphic t-shirt') ||
    name.includes('signature t-shirt') ||
    category === 'STREETWEAR / TOPS'
  );
}

export const SIGNATURE_TEE_PRICE_MWK = 30000;

export function normalizeSignatureTeeProduct(product: Product): Product {
  const name = (product.name || '').trim().toLowerCase();
  const category = (product.category || '').trim().toUpperCase();
  if (isSignatureGraphicTee(product) && Number(product.price) === 20000) {
    return {
      ...product,
      price: SIGNATURE_TEE_PRICE_MWK,
    };
  }
  if (category === 'CAPS' || name.includes('cap')) {
    if (Number(product.price) !== 13000) {
      return {
        ...product,
        price: 13000,
      };
    }
  }
  return product;
}

export function resolveProductColorways(product?: Partial<Product> | null): ProductColorway[] {
  if (!product) return [];
  if (Array.isArray(product.colorways) && product.colorways.length > 0) {
    return product.colorways;
  }
  if (isSignatureGraphicTee(product)) {
    return SIGNATURE_TEE_COLORWAYS;
  }
  return [];
}
