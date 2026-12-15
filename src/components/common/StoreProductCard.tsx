import React from 'react';
import { Plus } from 'lucide-react';
import { Product } from '../../types';
import { ResolvedImage } from './ResolvedMedia';
import { formatPrice } from '../../utils';
import { resolveProductColorways } from '../../data/signatureTeeColorways';

export interface QuickViewOptions {
  initialColorName?: string;
  initialViewSide?: 'front' | 'back';
}

interface StoreProductCardProps {
  product: Product;
  onAddToCart: (product: Product, size?: string, selectedColor?: string, imageUrlOverride?: string) => void;
  onQuickView: (product: Product, options?: QuickViewOptions) => void;
  onCategoryClick?: (category: string) => void;
  hideColorSwatches?: boolean;
}

function resolveProductCategory(product: Product): string {
  const raw = (product.category || '').trim().toUpperCase();
  if (raw && raw !== 'APPAREL') return raw;
  const name = (product.name || '').toLowerCase();
  if (/\bcap|hat|beanie\b/.test(name)) return 'CAPS';
  if (/\bhoddie|hoodie\b/.test(name)) return 'HOODIES';
  if (/\blong sleeve\b/.test(name)) return 'LONG SLEEVES';
  if (/\bshirt|tee\b/.test(name)) return 'STREETWEAR / TOPS';
  if (/\bshort\b/.test(name)) return 'SHORTS';
  if (/\bpant|trouser|jogger|jean\b/.test(name)) return 'PANTS';
  if (/\bjacket|coat\b/.test(name)) return 'JACKETS';
  return raw || 'APPAREL';
}

export const StoreProductCard: React.FC<StoreProductCardProps> = ({
  product,
  onAddToCart,
  onQuickView,
  onCategoryClick,
  hideColorSwatches = false,
}) => {
  const [activeImageIdx, setActiveImageIdx] = React.useState(0);
  const [isHovered, setIsHovered] = React.useState(false);
  const [selectedColorIndex, setSelectedColorIndex] = React.useState(0);
  const [viewSide, setViewSide] = React.useState<'front' | 'back'>('front');

  const colorways = React.useMemo(() => resolveProductColorways(product), [product]);
  const hasColorways = colorways.length > 0;
  const activeColorway = hasColorways ? colorways[selectedColorIndex] || colorways[0] : undefined;

  const cardImages = React.useMemo(() => {
    const list: string[] = [];
    if (product.imageUrl) list.push(product.imageUrl);
    if (Array.isArray(product.galleryImages)) {
      for (const img of product.galleryImages) {
        if (img && !list.includes(img)) list.push(img);
      }
    }
    return list;
  }, [product.imageUrl, product.galleryImages]);

  React.useEffect(() => {
    setActiveImageIdx(0);
    setSelectedColorIndex(0);
    setViewSide('front');
  }, [product.id, product.imageUrl]);

  const handleColorSelect = (idx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedColorIndex(idx);
  };

  const hasMultipleAngles = !hasColorways && cardImages.length > 1;
  const displayedIdx =
    isHovered && hasMultipleAngles && activeImageIdx === 0
      ? 1
      : Math.min(activeImageIdx, Math.max(0, cardImages.length - 1));

  const displayedImage = hasColorways
    ? viewSide === 'back'
      ? activeColorway?.backImage || activeColorway?.frontImage || product.imageUrl || ''
      : activeColorway?.frontImage || product.imageUrl || ''
    : cardImages[displayedIdx] || product.imageUrl || '';

  const hasVariants = product.variants && product.variants.length > 0;
  const isOutOfStock = product.totalStock !== undefined && product.totalStock <= 0;
  const targetCategory = resolveProductCategory(product);

  const openQuickView = () => {
    onQuickView(
      product,
      hasColorways && activeColorway
        ? { initialColorName: activeColorway.name, initialViewSide: viewSide }
        : undefined
    );
  };

  return (
    <div className="group relative flex flex-col h-full bg-white border border-zinc-200/80 transition-all duration-300">
      {/* Front / Back Toggle above the product image */}
      {hasColorways && (
        <div
          className="flex items-center justify-between px-2.5 py-2 bg-zinc-50 border-b border-zinc-200/80"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="text-[9px] font-black uppercase tracking-[0.2em] text-zinc-400">
            View
          </span>
          <div
            role="group"
            aria-label={`${product.name} view toggle`}
            className="inline-flex border border-zinc-300 bg-white"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setViewSide('front');
              }}
              aria-pressed={viewSide === 'front'}
              className={`px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.18em] transition-colors cursor-pointer ${
                viewSide === 'front'
                  ? 'bg-black text-white'
                  : 'bg-white text-zinc-600 hover:text-black'
              }`}
            >
              FRONT
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setViewSide('back');
              }}
              aria-pressed={viewSide === 'back'}
              className={`px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.18em] border-l border-zinc-300 transition-colors cursor-pointer ${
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

      {/* Product Image Stage */}
      <div
        onClick={openQuickView}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`relative aspect-[3/4] w-full overflow-hidden cursor-pointer flex items-center justify-center border-b border-zinc-100 ${
          hasColorways ? 'bg-white' : 'bg-[#F4F4F4]'
        }`}
      >
        {displayedImage ? (
          <ResolvedImage
            src={displayedImage}
            alt={
              hasColorways && activeColorway
                ? `${product.name} - ${activeColorway.name} (${viewSide})`
                : product.name
            }
            skeleton="light"
            className={`w-full h-full transition-transform duration-500 ease-out group-hover:scale-105 ${
              hasColorways ? 'object-contain p-2' : 'object-cover'
            }`}
          />
        ) : (
          <div
            style={{ backgroundColor: product.imageColor || '#E5E5E5' }}
            className="w-full h-full flex items-center justify-center text-zinc-400 text-xs font-black uppercase tracking-widest"
          >
            {product.category || 'Garment'}
          </div>
        )}

        {/* Out of Stock Ribbon / Limited Tag */}
        {isOutOfStock ? (
          <div className="absolute top-3 left-3 bg-black text-white px-2.5 py-1 text-[9px] font-black uppercase tracking-widest">
            Sold Out
          </div>
        ) : null}

        {/* Multi-angle switcher for products with extra uploaded views (e.g. cap angles) */}
        {hasMultipleAngles && (
          <div
            className="absolute bottom-2.5 right-2.5 z-20 flex items-center gap-1 bg-black/70 backdrop-blur-sm p-1"
            onClick={(e) => e.stopPropagation()}
          >
            {cardImages.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveImageIdx(idx);
                }}
                aria-label={`View ${product.name} angle ${idx + 1}`}
                className={`px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider transition-colors cursor-pointer ${
                  displayedIdx === idx
                    ? 'bg-white text-black'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Product Information */}
      <div className="p-3 sm:p-4 flex flex-col flex-grow justify-between bg-white min-w-0 overflow-hidden">
        <div className="min-w-0">
          {/* Metadata */}
          <div className="flex items-center justify-between gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400 mb-1.5">
            <span
              onClick={
                onCategoryClick
                  ? (e) => {
                      e.stopPropagation();
                      onCategoryClick(targetCategory);
                    }
                  : undefined
              }
              className={
                onCategoryClick
                  ? 'cursor-pointer hover:text-black hover:underline underline-offset-4 transition-colors truncate'
                  : 'truncate'
              }
              title={onCategoryClick ? `Show all ${targetCategory.toLowerCase()}` : undefined}
            >
              {product.category || 'Apparel'}
            </span>
          </div>

          <h3
            onClick={openQuickView}
            style={{ fontFamily: 'Verdana, sans-serif' }}
            className="text-[13px] sm:text-[15px] font-bold text-black uppercase tracking-wide leading-snug mb-2 cursor-pointer hover:underline underline-offset-4 line-clamp-2 break-words"
          >
            {product.name}
          </h3>

          {/* Interactive 9-Colorway Swatches */}
          {!hideColorSwatches && hasColorways && activeColorway && (
            <div className="mt-2 mb-1 space-y-1.5" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                <span className="truncate">
                  Color: <span className="text-black font-black">{activeColorway.name}</span>
                </span>
              </div>
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="radiogroup"
                aria-label={`${product.name} colors`}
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
                      onClick={(e) => handleColorSelect(idx, e)}
                      style={{ backgroundColor: cw.hex }}
                      className={`w-4 h-4 sm:w-[18px] sm:h-[18px] rounded-full transition-all cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-1 ${
                        needsLightBorder ? 'border border-zinc-300' : 'border border-black/15'
                      } ${isSelected ? 'ring-2 ring-black ring-offset-2 scale-105' : 'hover:scale-110'}`}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 pt-2.5 sm:pt-3 border-t border-zinc-100 mt-2 min-w-0">
          <span
            style={{ fontFamily: 'Verdana, sans-serif' }}
            className="text-xs sm:text-sm font-bold text-black tabular-nums whitespace-nowrap shrink-0"
          >
            {formatPrice(product.price)}
          </span>

          <button
            type="button"
            onClick={() => {
              if (hasVariants || hasColorways) {
                openQuickView();
              } else {
                onAddToCart(product);
              }
            }}
            disabled={isOutOfStock}
            className={`w-full sm:w-auto justify-center whitespace-nowrap shrink-0 text-[9px] font-black uppercase tracking-[0.14em] sm:tracking-[0.18em] px-2.5 sm:px-3 py-2 sm:py-1.5 transition-all flex items-center gap-1.5 ${
              isOutOfStock
                ? 'bg-zinc-200 text-zinc-400 cursor-not-allowed'
                : 'bg-black text-white hover:bg-zinc-800'
            }`}
          >
            <Plus size={12} className="shrink-0" />
            <span>{hasVariants ? 'Select Size' : 'Add'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
