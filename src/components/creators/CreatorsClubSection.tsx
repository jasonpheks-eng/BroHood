import React, { useState } from 'react';
import { Instagram, ShoppingBag, Plus, Sparkles, Tag, Eye } from 'lucide-react';
import { Product, CreatorPost, Settings } from '../../types';
import { ResolvedImage, ResolvedVideo, useResolvedMedia } from '../common/ResolvedMedia';
import { getEmbedVideoInfo } from '../../mediaUrlUtils';
import { formatPrice } from '../../utils';
import { CreatorSubmissionModal } from './CreatorSubmissionModal';

interface CreatorsClubSectionProps {
  settings: Settings;
  products: Product[];
  creatorPosts: CreatorPost[];
  onQuickView: (product: Product) => void;
  onAddToCart: (product: Product, size?: string) => void;
  onNavigateToShop?: (category?: string) => void;
  onSubmitPost: (post: Omit<CreatorPost, 'id' | 'createdAt'>) => Promise<void>;
}

function resolveTaggedProducts(post: CreatorPost, products: Product[]): Product[] {
  const matched: Product[] = [];
  const seenKeys = new Set<string>();

  for (const id of post.taggedProductIds || []) {
    const found = products.find((p) => p.id === id);
    if (found) {
      const key = found.id || found.name;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        matched.push(found);
      }
    }
  }

  // Caption-based name fallback (e.g. if products were re-seeded with new IDs)
  if (matched.length === 0 && post.caption) {
    const lowerCaption = post.caption.toLowerCase();
    for (const product of products) {
      const lowerName = product.name.trim().toLowerCase();
      const key = product.id || product.name;
      if (lowerName && lowerCaption.includes(lowerName) && !seenKeys.has(key)) {
        seenKeys.add(key);
        matched.push(product);
      }
    }
  }

  return matched;
}

// Media Card Component for Masonry Grid / Horizontal Rail
const CreatorPostCard: React.FC<{
  post: CreatorPost;
  products: Product[];
  onQuickView: (product: Product) => void;
  onAddToCart: (product: Product, size?: string) => void;
  onNavigateToShop?: (category?: string) => void;
  cardClassName?: string;
}> = ({ post, products, onQuickView, onAddToCart, onNavigateToShop, cardClassName = '' }) => {
  const [showShopPopover, setShowShopPopover] = useState(false);
  const embedInfo = getEmbedVideoInfo(post.mediaUrl);
  const resolvedMedia = useResolvedMedia(embedInfo.isEmbed ? '' : post.mediaUrl);
  const isVideo =
    embedInfo.isEmbed ||
    post.isVideo ||
    (post.mediaUrl && post.mediaUrl.startsWith('idb://vid_')) ||
    Boolean(resolvedMedia && (resolvedMedia.endsWith('.mp4') || resolvedMedia.includes('data:video/')));

  const taggedProducts = resolveTaggedProducts(post, products);

  const inferFallbackCategory = (): string => {
    const text = `${post.caption || ''} ${post.creatorName || ''}`.toLowerCase();
    if (/\bcap|hat|trucker|beanie\b/.test(text)) return 'CAPS';
    if (/\bshirt|tee|fit|top\b/.test(text)) return 'SHIRTS';
    return 'all';
  };

  return (
    <div className={`relative group overflow-hidden bg-zinc-900 border border-white/10 transition-all duration-300 hover:border-white/30 ${cardClassName}`}>
      {/* Background Media */}
      <div className="relative w-full aspect-[3/4] overflow-hidden bg-black">
        {isVideo ? (
          <ResolvedVideo
            src={post.mediaUrl}
            muted
            loop
            playsInline
            autoPlay
            className="w-full h-full object-cover pointer-events-none transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <ResolvedImage
            src={post.mediaUrl}
            alt={post.creatorName || post.handle}
            skeleton="dark"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        )}

        {/* Gradient Overlay for text readability */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-80 group-hover:opacity-95 transition-opacity" />

        {/* Content Callout */}
        <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-5 flex flex-col justify-end text-white z-10">
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-black tracking-wider uppercase text-white line-clamp-1">
                {post.creatorName}
              </span>
              <span className="text-[10px] font-mono text-white/60">{post.handle}</span>
            </div>

            {post.socialLink && (
              <a
                href={post.socialLink}
                target="_blank"
                rel="noopener noreferrer"
                className="text-white/50 hover:text-white transition-colors p-1"
                title={`Visit ${post.handle}`}
              >
                <Instagram size={14} />
              </a>
            )}
          </div>

          {post.caption && (
            <p className="text-[11px] text-white/70 line-clamp-2 font-light mb-3">
              "{post.caption}"
            </p>
          )}

          {/* Action Row */}
          <div className="flex items-center justify-between pt-2 border-t border-white/10 gap-2">
            {taggedProducts.length === 1 ? (
              <div className="flex items-center gap-1.5 w-full">
                <button
                  type="button"
                  onClick={() => onQuickView(taggedProducts[0])}
                  className="flex-1 min-w-0 bg-white/15 hover:bg-white text-white hover:text-black py-2 px-3 text-[9px] font-black uppercase tracking-widest transition-all flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Tag size={12} className="shrink-0" />
                    <span className="truncate">Explore {taggedProducts[0].name}</span>
                  </span>
                  <span className="font-mono shrink-0">{formatPrice(taggedProducts[0].price)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddToCart(taggedProducts[0])}
                  className="bg-white/15 hover:bg-white text-white hover:text-black p-2 transition-all shrink-0 cursor-pointer"
                  title={`Add ${taggedProducts[0].name} to Bag`}
                  aria-label={`Add ${taggedProducts[0].name} to Bag`}
                >
                  <ShoppingBag size={13} />
                </button>
              </div>
            ) : taggedProducts.length > 1 ? (
              <div className="relative w-full">
                <button
                  type="button"
                  onClick={() => setShowShopPopover(!showShopPopover)}
                  className="w-full bg-white/15 hover:bg-white text-white hover:text-black py-2 px-3 text-[9px] font-black uppercase tracking-widest transition-all flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Tag size={12} className="shrink-0" />
                    <span className="truncate">Explore Garments ({taggedProducts.length})</span>
                  </span>
                  <span className="font-mono">{showShopPopover ? '▲' : '▼'}</span>
                </button>

                {/* Tagged Garments Popover */}
                {showShopPopover && (
                  <div className="absolute bottom-full left-0 right-0 mb-2 bg-white text-black p-3 shadow-2xl border border-zinc-200 z-30 space-y-2 animate-in fade-in zoom-in-95 duration-150">
                    <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400 border-b pb-1">
                      Garments Tagged in Fit
                    </p>
                    {taggedProducts.map((product) => (
                      <div
                        key={product.id}
                        className="flex items-center justify-between gap-2 p-1.5 hover:bg-zinc-100 transition-colors"
                      >
                        <div className="truncate cursor-pointer flex-1" onClick={() => onQuickView(product)}>
                          <p className="text-[10px] font-bold uppercase truncate">{product.name}</p>
                          <p className="text-[9px] font-mono text-zinc-500">{formatPrice(product.price)}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onQuickView(product)}
                            className="p-1 text-zinc-600 hover:text-black cursor-pointer"
                            title={`Explore ${product.name}`}
                          >
                            <Eye size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onAddToCart(product)}
                            className="bg-black text-white p-1 text-[9px] font-bold uppercase hover:bg-zinc-800 cursor-pointer"
                            title="Add to Bag"
                          >
                            <ShoppingBag size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateToShop?.(inferFallbackCategory())}
                className="w-full bg-white/10 hover:bg-white text-white/90 hover:text-black py-2 px-3 text-[9px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <ShoppingBag size={12} /> Explore Garment
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const CreatorsClubSection: React.FC<CreatorsClubSectionProps> = ({
  settings,
  products,
  creatorPosts,
  onQuickView,
  onAddToCart,
  onNavigateToShop,
  onSubmitPost,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'video' | 'photo'>('all');

  const filteredPosts = creatorPosts.filter((post) => {
    if (filter === 'video') return post.isVideo;
    if (filter === 'photo') return !post.isVideo;
    return true;
  });

  return (
    <section
      id="lookbook-section"
      className="relative w-full bg-[#121212] text-white py-20 px-6 lg:px-12 overflow-hidden border-t border-b border-zinc-900"
    >
      <div className="max-w-[1600px] mx-auto">
        {/* Header Contract */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 pb-6 border-b border-white/10 gap-6">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.3em] text-white/50 mb-2">
              <span>BROTHERHOOD</span>
              <span aria-hidden="true">·</span>
              <span>CREATORS CLUB</span>
            </div>
            <h2 className="text-3xl md:text-5xl font-serif italic font-semibold tracking-tight text-white">
              Community Fits & Model Archive
            </h2>
          </div>

          {/* Action Row & Filter */}
          <div className="flex flex-wrap items-center gap-4">
            {/* Filter segmented buttons */}
            <div className="flex items-center gap-1 p-1 bg-white/5 border border-white/10">
              <button
                onClick={() => setFilter('all')}
                className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-widest transition-all ${
                  filter === 'all' ? 'bg-white text-black' : 'text-white/60 hover:text-white'
                }`}
              >
                All Fits ({creatorPosts.length})
              </button>
              <button
                onClick={() => setFilter('video')}
                className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-widest transition-all ${
                  filter === 'video' ? 'bg-white text-black' : 'text-white/60 hover:text-white'
                }`}
              >
                Clips
              </button>
              <button
                onClick={() => setFilter('photo')}
                className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-widest transition-all ${
                  filter === 'photo' ? 'bg-white text-black' : 'text-white/60 hover:text-white'
                }`}
              >
                Stills
              </button>
            </div>

            {/* Join CTA */}
            <button
              onClick={() => setIsModalOpen(true)}
              className="bg-white text-black px-6 py-2.5 text-[10px] font-black uppercase tracking-[0.2em] hover:bg-zinc-200 transition-all shadow-lg flex items-center gap-2 shrink-0"
            >
              <Plus size={14} /> Join Creators Club
            </button>
          </div>
        </div>

        {/* Responsive Community Fits Grid — shows all uploaded fits on main page */}
        {filteredPosts.length === 0 ? (
          <div className="text-center py-20 border border-dashed border-white/10 space-y-4">
            <Sparkles size={36} className="mx-auto text-white/30" />
            <p className="text-xs font-black uppercase tracking-widest text-white/50">
              No creator fits found in this view. Be the first to share your fit!
            </p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="bg-white text-black px-6 py-2.5 text-[10px] font-black uppercase tracking-widest hover:bg-zinc-200 transition-colors"
            >
              Submit Your Fit
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5">
            {filteredPosts.map((post) => (
              <CreatorPostCard
                key={post.id}
                post={post}
                products={products}
                onQuickView={onQuickView}
                onAddToCart={onAddToCart}
                onNavigateToShop={onNavigateToShop}
                cardClassName="w-full"
              />
            ))}
          </div>
        )}
      </div>

      {/* Customer Submission Modal */}
      <CreatorSubmissionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        products={products}
        settings={settings}
        onSubmitPost={onSubmitPost}
      />
    </section>
  );
};
