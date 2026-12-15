import React, { useState, useEffect, useMemo } from 'react';
import { X, ChevronDown, ChevronUp, ShoppingBag, Check, ShieldCheck, Truck, RefreshCw } from 'lucide-react';
import { Product, ProductVariant } from '../../types';
import { ResolvedImage } from '../common/ResolvedMedia';
import { formatPrice } from '../../utils';
import { Helmet } from '../common/Helmet';
import { resolveProductColorways } from '../../data/signatureTeeColorways';

interface ProductDetailModalProps {
  product: Product | null;
  initialColorName?: string;
  initialViewSide?: 'front' | 'back';
  onClose: () => void;
  onAddToCart: (
    product: Product,
    size: string,
    quantity: number,
    selectedColor?: string,
    imageUrlOverride?: string
  ) => void;
}

const DEFAULT_SIZES: ProductVariant[] = [
  { size: 'S', stock: 15 },
  { size: 'M', stock: 25 },
  { size: 'L', stock: 20 },
  { size: 'XL', stock: 15 },
  { size: 'XXL', stock: 10 },
];

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  initialColorName,
  initialViewSide = 'front',
  onClose,
  onAddToCart,
}) => {
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [selectedColorIndex, setSelectedColorIndex] = useState(0);
  const [viewSide, setViewSide] = useState<'front' | 'back'>('front');
  const [selectedSize, setSelectedSize] = useState<string>('M');
  const [quantity, setQuantity] = useState(1);
  const [addedNotice, setAddedNotice] = useState(false);
  const [openAccordion, setOpenAccordion] = useState<string | null>('details');

  const colorways = useMemo(() => resolveProductColorways(product), [product]);
  const hasColorways = colorways.length > 0;
  const activeColorway = hasColorways ? colorways[selectedColorIndex] || colorways[0] : undefined;

  // Collect all images for the product gallery (or Front & Back for active colorway)
  const allImages: string[] = useMemo(() => {
    if (!product) return [];
    if (hasColorways && activeColorway) {
      return [activeColorway.frontImage, activeColorway.backImage];
    }
    const list: string[] = [];
    if (product.imageUrl) list.push(product.imageUrl);
    if (product.galleryImages && product.galleryImages.length > 0) {
      product.galleryImages.forEach((img) => {
        if (img && !list.includes(img)) list.push(img);
      });
    }
    return list;
  }, [product, hasColorways, activeColorway]);

  // Determine variants
  const variants =
    product?.variants && product.variants.length > 0 ? product.variants : DEFAULT_SIZES;

  useEffect(() => {
    setSelectedImageIndex(initialViewSide === 'back' ? 1 : 0);
    setViewSide(initialViewSide === 'back' ? 'back' : 'front');
    if (hasColorways) {
      const matchedIdx = initialColorName
        ? colorways.findIndex((c) => c.name.toLowerCase() === initialColorName.toLowerCase())
        : 0;
      setSelectedColorIndex(matchedIdx >= 0 ? matchedIdx : 0);
    } else {
      setSelectedColorIndex(0);
    }
    setQuantity(1);
    setAddedNotice(false);
    if (variants.length > 0) {
      const firstInStock = variants.find((v) => v.stock > 0) || variants[0];
      setSelectedSize(firstInStock.size);
    }
  }, [product, initialColorName, initialViewSide, hasColorways]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!product) return null;

  const currentVariant = variants.find((v) => v.size === selectedSize);
  const isOutOfStock = currentVariant ? currentVariant.stock <= 0 : false;

  const displayedImage = hasColorways && activeColorway
    ? viewSide === 'back'
      ? activeColorway.backImage
      : activeColorway.frontImage
    : allImages[selectedImageIndex] || product.imageUrl || '';

  const handleAdd = () => {
    if (isOutOfStock) return;
    onAddToCart(
      product,
      selectedSize,
      quantity,
      activeColorway?.name,
      activeColorway?.frontImage
    );
    setAddedNotice(true);
    setTimeout(() => setAddedNotice(false), 2200);
  };

  const handleSelectViewSide = (side: 'front' | 'back') => {
    setViewSide(side);
    setSelectedImageIndex(side === 'back' ? 1 : 0);
  };

  return (
    <div
      className="fixed inset-0 z-[150] flex items-start sm:items-center justify-center p-3 pt-14 pb-8 sm:p-6 md:p-8 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto"
      style={{
        paddingTop: 'max(3.5rem, calc(env(safe-area-inset-top, 0px) + 1rem))',
        paddingBottom: 'max(1.5rem, calc(env(safe-area-inset-bottom, 0px) + 1rem))',
      }}
      onClick={onClose}
    >
      <Helmet
        title={`${product.name} | Official Brotherhood Garment`}
        description={`${product.description || product.name} - Available now for ${formatPrice(product.price)}.`}
        ogType="product"
        ogImage={activeColorway?.frontImage || product.imageUrl}
        structuredData={{
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: product.name,
          description: product.description,
          image: activeColorway?.frontImage || product.imageUrl,
          offers: {
            '@type': 'Offer',
            price: product.price,
            priceCurrency: 'MWK',
            availability: isOutOfStock
              ? 'https://schema.org/OutOfStock'
              : 'https://schema.org/InStock',
          },
        }}
      />
      <div
        className="relative w-full max-w-4xl max-h-[calc(100dvh-5rem)] sm:max-h-[92vh] my-auto bg-white border border-zinc-200 shadow-2xl overflow-y-auto flex flex-col md:flex-row text-black rounded-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Dismiss Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 sm:top-4 sm:right-4 z-30 p-2 sm:p-2.5 bg-white/95 hover:bg-black hover:text-white transition-colors border border-zinc-200 cursor-pointer shadow-sm rounded-none"
          aria-label="Close Modal"
        >
          <X size={18} />
        </button>

        {/* Left Column: Multi-Angle / Front-Back Image Gallery */}
        <div className="w-full md:w-[48%] p-3 pt-8 sm:p-5 md:p-6 flex flex-col gap-3 bg-zinc-50 border-b md:border-b-0 md:border-r border-zinc-200 shrink-0">
          {/* FRONT / BACK View Toggle directly above the product image - hidden on mobile view so it never crowds the address bar or close button */}
          {hasColorways && (
            <div className="hidden sm:flex items-center justify-between gap-3 pr-10 md:pr-0">
              <span className="text-[10px] font-black uppercase tracking-[0.22em] text-zinc-500">
                Garment View · {activeColorway?.name}
              </span>
              <div
                role="group"
                aria-label="Front and back view toggle"
                className="inline-flex border border-zinc-300 bg-white shrink-0"
              >
                <button
                  type="button"
                  onClick={() => handleSelectViewSide('front')}
                  aria-pressed={viewSide === 'front'}
                  className={`px-3 py-1 text-[10px] font-black uppercase tracking-[0.2em] transition-colors cursor-pointer ${
                    viewSide === 'front'
                      ? 'bg-black text-white'
                      : 'bg-white text-zinc-600 hover:text-black'
                  }`}
                >
                  FRONT
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectViewSide('back')}
                  aria-pressed={viewSide === 'back'}
                  className={`px-3 py-1 text-[10px] font-black uppercase tracking-[0.2em] border-l border-zinc-300 transition-colors cursor-pointer ${
                    viewSide === 'back'
                      ? 'bg-black text-white'
                      : 'bg-white text-zinc-600 hover:text-black'
                  }`}
                >
                  BACK
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col md:flex-row gap-3 flex-1 items-start">
            {/* Thumbnails strip */}
            {allImages.length > 1 && (
              <div className="flex md:flex-col gap-2 order-2 md:order-1 overflow-x-auto md:overflow-y-auto scrollbar-hide shrink-0">
                {allImages.map((imgSrc, idx) => {
                  const isActiveThumb = hasColorways
                    ? (idx === 0 && viewSide === 'front') || (idx === 1 && viewSide === 'back')
                    : selectedImageIndex === idx;
                  return (
                    <button
                      key={`${imgSrc}-${idx}`}
                      type="button"
                      onClick={() => {
                        setSelectedImageIndex(idx);
                        if (hasColorways) {
                          setViewSide(idx === 1 ? 'back' : 'front');
                        }
                      }}
                      className={`relative w-12 h-14 md:w-14 md:h-18 overflow-hidden border transition-all shrink-0 bg-white cursor-pointer ${
                        isActiveThumb
                          ? 'border-black ring-1 ring-black'
                          : 'border-zinc-200 opacity-60 hover:opacity-100'
                      }`}
                    >
                      <ResolvedImage
                        src={imgSrc}
                        alt={
                          hasColorways
                            ? `${product.name} ${activeColorway?.name} ${idx === 0 ? 'Front' : 'Back'}`
                            : `${product.name} angle ${idx + 1}`
                        }
                        skeleton="light"
                        className={`w-full h-full ${hasColorways ? 'object-contain p-1' : 'object-cover'}`}
                      />
                      {hasColorways && (
                        <span className="absolute bottom-0 inset-x-0 bg-black/75 text-white text-[8px] font-black uppercase tracking-widest py-0.5 text-center">
                          {idx === 0 ? 'FRONT' : 'BACK'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Compact Main Viewport */}
            <div className="relative flex-grow w-full aspect-square sm:aspect-[4/5] max-h-[340px] md:max-h-[380px] overflow-hidden bg-white border border-zinc-200 order-1 md:order-2 flex items-center justify-center">
              {displayedImage ? (
                <div className="relative w-full h-full flex items-center justify-center">
                  <ResolvedImage
                    src={displayedImage}
                    alt={
                      hasColorways && activeColorway
                        ? `${product.name} - ${activeColorway.name} (${viewSide})`
                        : product.name
                    }
                    skeleton="light"
                    className={`w-full h-full max-h-[320px] md:max-h-[360px] ${hasColorways ? 'object-contain p-2.5' : 'object-contain'}`}
                  />
                </div>
              ) : (
                <div
                  style={{ backgroundColor: product.imageColor || '#E5E5E5' }}
                  className="w-full h-full flex items-center justify-center text-zinc-400 text-xs font-black uppercase tracking-widest"
                >
                  {product.category || 'Product'}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Contiguous Purchase Module */}
        <div className="w-full md:w-[52%] p-5 sm:p-6 md:p-8 flex flex-col justify-between">
          <div>
            {/* Metadata */}
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.25em] text-zinc-400 mb-2">
              <span>{product.category || 'STREETWEAR / TOPS'}</span>
            </div>

            <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight mb-3">
              {product.name}
            </h1>

            <div className="text-xl font-bold font-mono tabular-nums mb-6 text-black">
              {formatPrice(product.price)}
            </div>

            {/* Colorway Swatches */}
            {hasColorways && activeColorway && (
              <div className="mb-6">
                <div className="flex items-center justify-between mb-2.5">
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-700">
                    Color:{' '}
                    <span className="text-black">{activeColorway.name}</span>
                  </label>
                  <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">
                    {colorways.length} Colorways
                  </span>
                </div>

                <div
                  className="flex flex-wrap items-center gap-2.5"
                  role="radiogroup"
                  aria-label="Select shirt colorway"
                >
                  {colorways.map((cw, idx) => {
                    const isSelected = idx === selectedColorIndex;
                    const needsLightBorder =
                      cw.hex.toUpperCase() === '#FFFFFF' || cw.hex.toUpperCase() === '#EAE0CA';
                    return (
                      <button
                        key={cw.slug}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        aria-label={`Select color ${cw.name}`}
                        title={cw.name}
                        onClick={() => setSelectedColorIndex(idx)}
                        style={{ backgroundColor: cw.hex }}
                        className={`w-7 h-7 rounded-full transition-all cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 ${
                          needsLightBorder ? 'border border-zinc-300' : 'border border-black/15'
                        } ${
                          isSelected
                            ? 'ring-2 ring-black ring-offset-2 scale-105'
                            : 'hover:scale-110'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* Sizing Section */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-2.5">
                <label className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-700">
                  Select Size
                </label>
                <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">
                  {currentVariant && currentVariant.stock > 0
                    ? `${currentVariant.stock} units remaining`
                    : 'Out of Stock'}
                </span>
              </div>

              <div
                className={`grid gap-2 ${
                  variants.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
                }`}
              >
                {variants.map((v) => {
                  const outOfStock = v.stock <= 0;
                  const isSelected = selectedSize === v.size;
                  return (
                    <button
                      key={v.size}
                      type="button"
                      disabled={outOfStock}
                      onClick={() => setSelectedSize(v.size)}
                      className={`h-11 border text-xs font-black uppercase tracking-widest transition-all relative cursor-pointer ${
                        isSelected
                          ? 'border-black bg-black text-white'
                          : outOfStock
                          ? 'border-zinc-200 bg-zinc-100 text-zinc-400 cursor-not-allowed line-through'
                          : 'border-zinc-300 bg-white text-black hover:border-black'
                      }`}
                    >
                      {v.size}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity Stepper & Buy Action */}
            <div className="flex items-center gap-3 mb-6">
              <div className="flex items-center border border-zinc-300 h-12 px-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className="px-2 text-sm font-bold text-zinc-500 hover:text-black cursor-pointer"
                >
                  -
                </button>
                <span className="w-8 text-center text-xs font-bold font-mono tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity(quantity + 1)}
                  className="px-2 text-sm font-bold text-zinc-500 hover:text-black cursor-pointer"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                onClick={handleAdd}
                disabled={isOutOfStock}
                aria-label={
                  addedNotice
                    ? 'Added to Bag'
                    : isOutOfStock
                    ? 'Sold Out'
                    : `Add to Bag · ${formatPrice(product.price * quantity)}`
                }
                title={
                  addedNotice
                    ? 'Added to Bag'
                    : isOutOfStock
                    ? 'Sold Out'
                    : `Add to Bag · ${formatPrice(product.price * quantity)}`
                }
                className={`flex-grow h-12 flex items-center justify-center transition-all shadow-md cursor-pointer ${
                  addedNotice
                    ? 'bg-zinc-800 text-white'
                    : isOutOfStock
                    ? 'bg-zinc-200 text-zinc-400 cursor-not-allowed'
                    : 'bg-black text-white hover:bg-zinc-800'
                }`}
              >
                {addedNotice ? <Check size={18} /> : <ShoppingBag size={18} />}
              </button>
            </div>

            {/* Editorial Accordions */}
            <div className="border-t border-zinc-200 divide-y divide-zinc-200 text-xs">
              {/* Accordion 1: Details */}
              <div>
                <button
                  type="button"
                  onClick={() => setOpenAccordion(openAccordion === 'details' ? null : 'details')}
                  className="w-full py-3.5 flex items-center justify-between text-left font-black uppercase tracking-widest text-[10px] text-zinc-800 hover:text-black cursor-pointer"
                >
                  <span>Fabric & Craftsmanship</span>
                  {openAccordion === 'details' ? (
                    <ChevronUp size={14} />
                  ) : (
                    <ChevronDown size={14} />
                  )}
                </button>
                {openAccordion === 'details' && (
                  <div className="pb-4 text-zinc-600 text-xs leading-relaxed space-y-2">
                    <p>
                      {product.description ||
                        'Crafted from custom heavyweight combed cotton with crisp Brotherhood front chest typography and full MMXXIII manifesto back graphic.'}
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-[11px] text-zinc-500">
                      <li>100% Pre-shrunk compact ring-spun cotton</li>
                      <li>Double-ply ribbed neck collar for shape retention</li>
                      <li>Tailored boxy drape across S, M, L, XL, and XXL</li>
                    </ul>
                  </div>
                )}
              </div>

              {/* Accordion 2: Delivery & Shipping */}
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setOpenAccordion(openAccordion === 'shipping' ? null : 'shipping')
                  }
                  className="w-full py-3.5 flex items-center justify-between text-left font-black uppercase tracking-widest text-[10px] text-zinc-800 hover:text-black cursor-pointer"
                >
                  <span>Complimentary Shipping & Returns</span>
                  {openAccordion === 'shipping' ? (
                    <ChevronUp size={14} />
                  ) : (
                    <ChevronDown size={14} />
                  )}
                </button>
                {openAccordion === 'shipping' && (
                  <div className="pb-4 text-zinc-600 text-xs leading-relaxed space-y-2">
                    <div className="flex items-center gap-2 text-zinc-700 font-bold text-[11px]">
                      <Truck size={14} /> Express carbon-neutral courier delivery
                    </div>
                    <p className="text-[11px] text-zinc-500">
                      Orders dispatched within 24 hours. Worldwide tracking provided upon
                      dispatch. 14-day hassle-free returns on all unworn items with original
                      garment tags attached.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Trust markers */}
          <div className="pt-6 border-t border-zinc-100 flex items-center justify-between text-[9px] font-black uppercase tracking-widest text-zinc-400">
            <span className="flex items-center gap-1.5">
              <ShieldCheck size={12} /> Authentic Garment
            </span>
            <span className="flex items-center gap-1.5">
              <RefreshCw size={12} /> 14-Day Exchanges
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
