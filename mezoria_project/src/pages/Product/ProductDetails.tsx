import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Heart, ShieldCheck, ShoppingBag, Truck } from 'lucide-react';
import { supabase } from '../../config/supabase';
import { getPublishedProductBySlug, getPublishedProducts } from '../../services/productService';
import type { Product, ProductVariant } from '../../types';
import ProductMedia from '../../components/products/ProductMedia';

type Props = { add: (product: Product, quantity?: number) => number };
type GalleryImage = { src: string; alt: string };
const money = (n: number | null | undefined, currency = 'USD') =>
  new Intl.NumberFormat('en-PK', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(n ?? 0));
const cleanTitle = (title: string) => title.replace(/\s*[—-]?\s*mockups?/gi, '').trim();

export default function ProductDetails({ add }: Props) {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<Product[]>([]);
  const [gallery, setGallery] = useState<GalleryImage[]>([]);
  const [activeImage, setActiveImage] = useState(0);
  const [tab, setTab] = useState<'details' | 'delivery' | 'access'>('details');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [added, setAdded] = useState(false);
  const [, setCartMessage] = useState('');
  const [isFavourite, setIsFavourite] = useState(false);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [hasVariantDefinitions, setHasVariantDefinitions] = useState(false);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [exchangeRate, setExchangeRate] = useState(276.8);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.from('site_settings').select('value').eq('key', 'currency_settings').maybeSingle().then(({ data, error }) => {
      if (!active || error) return;
      const rate = Number((data?.value as any)?.usd_to_pkr_rate);
      if (Number.isFinite(rate) && rate >= 1 && rate <= 10000) setExchangeRate(rate);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true); setProduct(null); setGallery([]); setActiveImage(0); setError('');
    setVariants([]); setHasVariantDefinitions(false); setSelectedSize(''); setSelectedColor(''); setQuantity(1);
    if (!slug) { setError('Product link is invalid.'); setLoading(false); return; }
    let variantChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    const channel = supabase?.channel('product-stock-live-' + slug)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products', filter: 'slug=eq.' + slug }, () => {
        void getPublishedProductBySlug(slug).then((result) => {
          if (!active) return;
          setProduct(result.product);
          if (result.error) setError('Product availability could not be refreshed. Please try again.');
        }).catch(() => {
          if (active) setError('Product availability could not be refreshed. Please try again.');
        });
      }).subscribe() ?? null;

    Promise.all([getPublishedProductBySlug(slug), getPublishedProducts()]).then(async ([result, all]) => {
      if (!active) return;
      const current = result.product;
      setProduct(current);
      setRelated((all.products ?? []).filter((item) => item.slug !== slug &&
        (current?.category_id ? item.category_id === current.category_id : item.product_type === current?.product_type)).slice(0, 4));
      if (current) {
        try {
          const stored = JSON.parse(window.localStorage.getItem('mezoria_recently_viewed') || '[]');
          const ids = Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : [];
          setRecentlyViewed(ids.filter((id) => id !== current.id).map((id) => all.products.find((item) => item.id === id)).filter((item): item is Product => Boolean(item)).slice(0, 4));
          window.localStorage.setItem('mezoria_recently_viewed', JSON.stringify([current.id, ...ids.filter((id) => id !== current.id)].slice(0, 12)));
        } catch { setRecentlyViewed([]); }
      }
      if (result.error || all.error) setError('Product details could not be fully loaded. Please refresh and try again.');
      if (current?.product_type === 'physical' && supabase) {
        const [{ data: variantRows, error: variantError }, { data: stockSummary, error: summaryError }] = await Promise.all([
          supabase.from('product_variants')
            .select('id,product_id,size,color,sku,price,stock_quantity,low_stock_threshold,is_active,sort_order')
            .eq('product_id', current.id).order('sort_order', { ascending: true }).order('size'),
          supabase.rpc('get_public_product_variant_stock', { p_product_ids: [current.id] }),
        ]);
        if (!active) return;
        if (variantError) setError('Hoodie size and colour options could not be loaded. Please refresh before ordering.');
        if (summaryError) setError('Hoodie stock could not be verified. Please refresh before ordering.');
        const available = (variantRows ?? []) as ProductVariant[];
        setVariants(available);
        // The public summary detects variant definitions even when every SKU is
        // inactive and therefore hidden by public row-level security. Missing or
        // failed summaries fail closed instead of falling back to base-product stock.
        setHasVariantDefinitions(Boolean(summaryError) || !stockSummary?.length || Boolean(stockSummary[0]?.has_variants) || available.length > 0);
        const firstAvailable = available.find((variant) => variant.is_active && variant.stock_quantity > 0) ?? available.find((variant) => variant.is_active) ?? available[0];
        setSelectedSize(firstAvailable?.size ?? '');
        setSelectedColor(firstAvailable?.color ?? '');
        variantChannel = supabase.channel('product-variants-live-' + current.id)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'product_variants', filter: 'product_id=eq.' + current.id }, () => {
            void Promise.all([
              supabase!.from('product_variants')
                .select('id,product_id,size,color,sku,price,stock_quantity,low_stock_threshold,is_active,sort_order')
                .eq('product_id', current.id).order('sort_order', { ascending: true }).order('size'),
              supabase!.rpc('get_public_product_variant_stock', { p_product_ids: [current.id] }),
            ]).then(([{ data, error: refreshError }, { data: refreshedSummary, error: refreshedSummaryError }]) => {
              if (!active) return;
              if (refreshError) { setError('Hoodie stock could not be refreshed. Please try again.'); return; }
              if (refreshedSummaryError) setError('Hoodie stock could not be verified. Please refresh before ordering.');
              const refreshed = (data ?? []) as ProductVariant[];
              // Keep the shopper's current choice stable. Availability is derived from
              // the refreshed rows below, so a sold-out selection is disabled immediately
              // without silently switching the size/colour they intended to buy.
              setVariants(refreshed);
              setHasVariantDefinitions(Boolean(refreshedSummaryError) || !refreshedSummary?.length || Boolean(refreshedSummary[0]?.has_variants) || refreshed.length > 0);
            });
          }).subscribe();
      } else {
        setVariants([]);
        setHasVariantDefinitions(false);
        setSelectedSize('');
        setSelectedColor('');
      }
      if (current) {
        const images: GalleryImage[] = current.image_url ? [{ src: current.image_url, alt: cleanTitle(current.title) }] : [];
        const client = supabase;
        if (client) {
          const { data, error: galleryError } = await client.from('product_images')
            .select('image_url,object_path,alt_text,sort_order').eq('product_id', current.id).order('sort_order', { ascending: true });
          if (galleryError) setError('Some product images could not be loaded. Please refresh the page.');
          (data ?? []).forEach((image: any) => {
            const src = image.image_url || (image.object_path ? client.storage.from('product-images').getPublicUrl(image.object_path).data.publicUrl : '');
            if (src && !images.some((existing) => existing.src === src)) images.push({ src, alt: image.alt_text || cleanTitle(current.title) });
          });
        }
        if (current.slug === 'skull-roses-hoodie-couple-mockups') {
          const womenImage = '/product-covers/skull-roses-women.jpg';
          if (!images.some((image) => image.src === womenImage)) images.push({ src: womenImage, alt: 'Skull and Roses hoodie — second view' });
        }
        if (active) setGallery(images);
        document.title = `${cleanTitle(current.title)} | MÉZORIA`;
        const description = current.short_description || current.description || 'Shop MÉZORIA.';
        let meta = document.querySelector('meta[name=description]');
        if (!meta) { meta = document.createElement('meta'); meta.setAttribute('name', 'description'); document.head.appendChild(meta); }
        meta.setAttribute('content', description);
      }
      if (active) setLoading(false);
    }).catch(() => {
      if (!active) return;
      setError('Product details could not be loaded. Please refresh and try again.');
      setLoading(false);
    });
    return () => { active = false; if (channel) void supabase?.removeChannel(channel); if (variantChannel) void supabase?.removeChannel(variantChannel); };
  }, [slug]);

  useEffect(() => {
    if (!product?.id) return;
    let active = true;
    const loadFavourite = async () => {
      let saved: string[] = [];
      try {
        const stored = JSON.parse(window.localStorage.getItem('mezoria_wishlist') || '[]');
        saved = Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : [];
      } catch { saved = []; }
      if (supabase) {
        try {
          const { data: { user } } = await supabase.auth.getUser();
          if (user) {
            const { data, error: readError } = await supabase.from('user_product_favorites').select('product_id').eq('user_id', user.id);
            if (!readError) {
              const accountIds = (data || []).map((row: { product_id: string }) => row.product_id);
              if (saved.length) await supabase.from('user_product_favorites').upsert(saved.map((id) => ({ user_id: user.id, product_id: id })), { onConflict: 'user_id,product_id', ignoreDuplicates: true });
              saved = [...new Set([...accountIds, ...saved])];
              try { window.localStorage.setItem('mezoria_wishlist', JSON.stringify(saved)); } catch { /* Account copy remains available. */ }
            }
          }
        } catch { /* Keep the device-local favourites if account sync is unavailable. */ }
      }
      if (active) setIsFavourite(saved.includes(product.id));
    };
    void loadFavourite();
    return () => { active = false; };
  }, [product?.id]);

  const toggleFavourite = async () => {
    if (!product?.id) return;
    try {
      const stored = JSON.parse(window.localStorage.getItem('mezoria_wishlist') || '[]');
      const saved = Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : [];
      const next = saved.includes(product.id) ? saved.filter((id) => id !== product.id) : [...saved, product.id];
      window.localStorage.setItem('mezoria_wishlist', JSON.stringify(next));
      setIsFavourite(next.includes(product.id));
      if (supabase) {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const result = next.includes(product.id)
            ? await supabase.from('user_product_favorites').upsert({ user_id: user.id, product_id: product.id }, { onConflict: 'user_id,product_id', ignoreDuplicates: true })
            : await supabase.from('user_product_favorites').delete().eq('user_id', user.id).eq('product_id', product.id);
          if (result.error) setError('Saved on this device. Account sync will retry when available.');
        }
      }
    } catch { setError('Your favourites could not be saved on this device.'); }
  };

  const isPhysical = product?.product_type === 'physical';
  const hasVariants = isPhysical && (hasVariantDefinitions || variants.length > 0);
  const availableSizes = [...new Set(variants.filter((variant) => variant.is_active).map((variant) => variant.size))];
  const variantsForSize = variants.filter((variant) => variant.is_active && variant.size === selectedSize);
  const availableColors = [...new Set(variantsForSize.map((variant) => variant.color))];
  const selectedVariant = variants.find((variant) => variant.size === selectedSize && variant.color === selectedColor) ?? null;
  const selectedStock = hasVariants ? Number(selectedVariant?.stock_quantity ?? 0) : Number(product?.stock_quantity ?? 0);
  const selectedLowStockThreshold = hasVariants ? Number(selectedVariant?.low_stock_threshold ?? 0) : Number(product?.low_stock_threshold ?? 0);
  const maxQuantity = isPhysical && (hasVariants || product?.track_inventory === true) ? Math.max(0, selectedStock) : 20;
  const variantUnavailable = hasVariants ? !selectedVariant || !selectedVariant.is_active || selectedStock < 1 : false;
  const outOfStock = isPhysical && (hasVariants ? Boolean(selectedSize && selectedColor && variantUnavailable) : product?.track_inventory === true && selectedStock < 1);
  const title = product ? cleanTitle(product.title) : '';
  const priceValue = Number(selectedVariant?.price ?? product?.sale_price ?? product?.price ?? 0);
  const price = product ? money(priceValue, product.currency) : '';
  const secondaryPrice = product ? (String(product.currency || 'USD').toUpperCase() === 'USD' ? money(priceValue * exchangeRate, 'PKR') : money(priceValue / exchangeRate, 'USD')) : '';
  const selectedImage = gallery[activeImage] ?? gallery[0];
  const productVideoUrl = product?.video_object_path && supabase ? supabase.storage.from('product-videos').getPublicUrl(product.video_object_path).data.publicUrl : '';
  const detailCopy = useMemo(() => product?.description || product?.short_description || 'Thoughtfully selected for your everyday.', [product]);

  if (loading) return <section className="content-section"><div className="notice">Loading product…</div></section>;
  if (error || !product) return <section className="content-section"><div className="notice">{error || 'This product is not available or has not been published.'}</div><Link className="small-button" to="/shop">← Back to Shop</Link></section>;

  return <div className="product-page">
    <div className="product-breadcrumb"><Link to="/shop"><ArrowLeft size={14}/> Back to shop</Link><span>COLLECTION / {isPhysical ? 'HOODIES' : 'DIGITAL'}</span></div>
    <section className="product-detail-editorial">
      <div className="product-gallery">
        <div className={`product-gallery-main ${isPhysical ? 'is-physical' : 'is-digital'}`}>
          <ProductMedia src={selectedImage?.src} alt={selectedImage?.alt || title} title={title} productType={product?.product_type || 'digital'} fallbackClass="product-gallery-placeholder" loading="eager"/>
          {product.is_new && <span className="gallery-edition-label">NEW EDITION</span>}
        </div>
        {gallery.length > 1 && <div className="product-gallery-thumbs" aria-label="Product images">{gallery.map((image, index) =>
          <button key={image.src} type="button" className={activeImage === index ? 'is-active' : ''} onClick={() => setActiveImage(index)} aria-label={`View image ${index + 1}`}><ProductMedia src={image.src} alt={image.alt} title={title} productType={product?.product_type || 'digital'} fallbackClass="product-gallery-thumb-fallback" loading="lazy"/></button>
        )}</div>}
        {productVideoUrl && <section className="product-video-panel" aria-label="Product video"><span>THE PRODUCT FILM</span><video src={productVideoUrl} controls playsInline preload="metadata" poster={gallery[0]?.src} aria-label={`${title} product video`}/></section>}
      </div>
      <div className="product-detail-copy">
        <span className="product-detail-kicker">MÉZORIA / {isPhysical ? 'THE HOODIE EDIT' : 'DIGITAL LIBRARY'}</span>
        <h1>{title}</h1>
        <div className="product-price-line"><strong>{price}<small className="product-price-secondary">{secondaryPrice}</small></strong>{product.label && <span>{product.label.replace(/mockups collection/i, 'MÉZORIA COLLECTION')}</span>}<div className="product-price-actions">{outOfStock ? <span className="product-out-of-stock" role="status">Out of stock</span> : <><button type="button" className="product-add-button" disabled={outOfStock || (hasVariants && !selectedVariant) || quantity > maxQuantity} onClick={() => { const cartProduct = selectedVariant ? { ...product, selected_variant_id: selectedVariant.id, selected_variant_label: selectedVariant.size + ' / ' + selectedVariant.color, selected_variant_sku: selectedVariant.sku, selected_variant_price: selectedVariant.price, selected_variant_stock: selectedVariant.stock_quantity } : product; const addedCount = add(cartProduct, quantity); setAdded(addedCount > 0); setCartMessage(addedCount === quantity ? (addedCount === 1 ? 'Added to cart.' : addedCount + ' items added to cart.') : addedCount > 0 ? 'Only ' + addedCount + ' items fit within your cart limits.' : 'Your cart has reached its item or product limit. Remove an item before adding more.'); window.setTimeout(() => { setAdded(false); setCartMessage(''); }, 2800); }}>{added ? <><Check size={16}/> Added to cart</> : <>Add {quantity > 1 ? quantity + ' to cart' : 'to cart'} <ArrowUpRight size={16}/></>}</button><button type="button" className="product-buy-now-button" disabled={outOfStock || (hasVariants && !selectedVariant) || quantity > maxQuantity} onClick={() => { const cartProduct = selectedVariant ? { ...product, selected_variant_id: selectedVariant.id, selected_variant_label: selectedVariant.size + ' / ' + selectedVariant.color, selected_variant_sku: selectedVariant.sku, selected_variant_price: selectedVariant.price, selected_variant_stock: selectedVariant.stock_quantity } : product; const addedCount = add(cartProduct, quantity); if (addedCount === quantity) navigate('/checkout'); else setCartMessage(addedCount > 0 ? 'Only ' + addedCount + ' items could be added. Review your cart before checkout.' : 'Your cart could not accept this item. Review your cart before checkout.'); }}>Buy now</button></>}</div></div>
        {hasVariants && <div className="product-variant-selectors">
          <label>Hoodie size<select value={selectedSize} onChange={(event) => { const size = event.target.value; setSelectedSize(size); setQuantity(1); const next = variants.find((variant) => variant.size === size && variant.is_active && variant.stock_quantity > 0) ?? variants.find((variant) => variant.size === size); setSelectedColor(next?.color ?? ''); }}><option value="">Choose size</option>{availableSizes.map((size) => { const sizeRows = variants.filter((variant) => variant.size === size); const soldOut = !sizeRows.some((variant) => variant.is_active && variant.stock_quantity > 0); return <option key={size} value={size} disabled={soldOut}>{size}{soldOut ? ' — Sold out' : ''}</option>; })}</select></label>
          {availableColors.length > 1 ? <label>Colour<select value={selectedColor} onChange={(event) => { setSelectedColor(event.target.value); setQuantity(1); }} disabled={!selectedSize}><option value="">Choose colour</option>{availableColors.map((color) => { const variant = variantsForSize.find((item) => item.color === color); return <option key={color} value={color} disabled={!variant || !variant.is_active || variant.stock_quantity < 1}>{color}{variant && (!variant.is_active || variant.stock_quantity < 1) ? ' — Sold out' : ''}</option>; })}</select></label> : availableColors.length === 1 ? <div className="product-variant-single-colour"><span>Colour</span><strong>{availableColors[0]}</strong></div> : <p className="product-variant-meta">Choose a size to view available colours.</p>}
          {selectedVariant && <small className="product-variant-meta">{selectedVariant.is_active && selectedVariant.stock_quantity > 0 ? selectedVariant.stock_quantity + ' available · SKU ' + selectedVariant.sku : 'This size and colour are sold out.'}</small>}
        </div>}{isPhysical&&product.track_inventory&&<p className="product-stock-status" role="status">{outOfStock?'Currently sold out':selectedStock<=selectedLowStockThreshold?'Limited stock available':'In stock and ready to ship within Pakistan'}</p>}
        <p className="product-detail-description">{product.short_description || detailCopy}</p>
        <div className="product-detail-actions">{!outOfStock && <label className="product-quantity-control">Quantity<input aria-label="Product quantity" type="number" min="1" max={Math.min(20, maxQuantity || 20)} step="1" value={quantity} onChange={(event) => { const next = Number(event.target.value); if (Number.isInteger(next)) setQuantity(Math.max(1, Math.min(20, maxQuantity || 20, next))); }} disabled={hasVariants && !selectedVariant}/></label>}<button type="button" className="product-wishlist-button" onClick={toggleFavourite} aria-pressed={isFavourite} aria-label={isFavourite ? "Remove from favourites" : "Add to favourites"}><Heart size={18} fill={isFavourite ? "currentColor" : "none"}/><span>{isFavourite ? "Saved" : "Save"}</span></button><Link to="/cart" className="product-bag-link" >View cart <ArrowRight size={15}/></Link><Link to="/wishlist" className="product-bag-link">Saved items <Heart size={14}/></Link></div>
        <div className="product-payment-methods" aria-label="Available payment methods" style={{ margin: '18px 0', padding: '14px 16px', border: '1px solid rgba(75,16,36,.14)', borderRadius: 12, background: 'rgba(245,235,221,.42)' }}>
          <span className="product-payment-heading" style={{ display: 'block', fontSize: 10, letterSpacing: '1.6px', fontWeight: 700, color: '#6B5960', marginBottom: 10 }}>PAYMENT OPTIONS</span>
          <div className="product-payment-logos" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 9 }}>
            <span className="product-payment-logo jazzcash" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 34, padding: '6px 11px', borderRadius: 7, background: '#fff', border: '1px solid #e5ded8', color: '#e31837', fontWeight: 800, fontSize: 13 }}>JazzCash</span>
            <span className="product-payment-logo easypaisa" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 34, padding: '6px 11px', borderRadius: 7, background: '#fff', border: '1px solid #e5ded8', color: '#16864a', fontWeight: 800, fontSize: 13 }}>easypaisa</span>
            <span className="product-payment-logo bank-transfer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 34, padding: '6px 11px', borderRadius: 7, background: '#fff', border: '1px solid #e5ded8', color: '#4B1024', fontWeight: 800, fontSize: 12 }}>▤ BANK TRANSFER</span>
            <span className="product-payment-logo payoneer" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 34, padding: '6px 11px', borderRadius: 7, background: '#fff', border: '1px solid #e5ded8', color: '#ff4800', fontWeight: 800, fontSize: 13 }}>Payoneer</span>
          </div>
          <small style={{ display: 'block', marginTop: 9, color: '#766a6d', fontSize: 11 }}>Manual payment verification · Access after admin approval</small>
        </div>
        <div className="product-service-notes">
          {isPhysical ? <><div><Truck size={17}/><span><strong>Pakistan delivery</strong><small>Physical hoodie orders within Pakistan.</small></span></div><div><ShieldCheck size={17}/><span><strong>Carefully packed</strong><small>Includes a little thank-you from MÉZORIA.</small></span></div></> :
            <><div><ShieldCheck size={17}/><span><strong>Secure checkout</strong><small>Manual payment verification before access.</small></span></div><div><Check size={17}/><span><strong>Digital access</strong><small>Available in your account after approval.</small></span></div></>}
        </div>
        <div className="product-info-tabs">
          <div className="product-tab-buttons" role="tablist" aria-label="Product information">
            <button type="button" className={tab === 'details' ? 'is-active' : ''} onClick={() => setTab('details')}>Details</button>
            <button type="button" className={tab === 'delivery' ? 'is-active' : ''} onClick={() => setTab('delivery')}>Delivery</button>
            <button type="button" className={tab === 'access' ? 'is-active' : ''} onClick={() => setTab('access')}>{isPhysical ? 'Care' : 'Access'}</button>
          </div>
          <div className="product-tab-content">
            {tab === 'details' && <p>{detailCopy}</p>}
            {tab === 'delivery' && <p>{isPhysical ? 'Physical products are currently delivered within Pakistan. Shipping details and any applicable charges are confirmed with your order.' : 'This is a digital product. No physical parcel is shipped. Once payment is approved, your secure download appears in your MÉZORIA account.'}</p>}
            {tab === 'access' && <p>{isPhysical ? 'For the best life from your hoodie, follow the garment care instructions included with your order.' : 'Your download remains connected to your account. Please do not share or redistribute purchased files.'}</p>}
          </div>
        </div>
      </div>
    </section>

    {recentlyViewed.length > 0 && <section className="related-products-editorial recently-viewed-products">
      <div className="related-heading"><div><span className="shop-eyebrow">PICK UP WHERE YOU LEFT OFF</span><h2>Recently <em>viewed.</em></h2></div></div>
      <div className="related-product-grid">{recentlyViewed.map((item) => <article className="related-product-card" key={item.id}>
        <Link to={`/product/${item.slug}`} className="related-product-image"><ProductMedia src={item.image_url} alt={cleanTitle(item.title)} title={cleanTitle(item.title)} productType={item.product_type} fallbackClass="shop-digital-placeholder" loading="lazy"/></Link>
        <div><Link to={`/product/${item.slug}`}>{cleanTitle(item.title)}</Link><strong>{money(item.sale_price ?? item.price, item.currency)}</strong></div>
      </article>)}</div>
    </section>}

    {related.length > 0 && <section className="related-products-editorial">
      <div className="related-heading"><div><span className="shop-eyebrow">MORE TO DISCOVER</span><h2>You may also <em>love.</em></h2></div><Link to="/shop">View all <ArrowUpRight size={15}/></Link></div>
      <div className="related-product-grid">{related.map((item) => <article className="related-product-card" key={item.id}>
        <Link to={`/product/${item.slug}`} className="related-product-image"><ProductMedia src={item.image_url} alt={cleanTitle(item.title)} title={cleanTitle(item.title)} productType={item.product_type} fallbackClass="shop-digital-placeholder" loading="lazy"/></Link>
        <div><Link to={`/product/${item.slug}`}>{cleanTitle(item.title)}</Link><strong>{money(item.sale_price ?? item.price, item.currency)}</strong></div>
      </article>)}</div>
    </section>}
  </div>;
}


export function WishlistPage({ add }: Props) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const stored = JSON.parse(window.localStorage.getItem('mezoria_wishlist') || '[]');
        let ids = Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : [];
        if (supabase) {
          const { data: { user } } = await supabase.auth.getUser();
          if (user) {
            const { data, error: readError } = await supabase.from('user_product_favorites').select('product_id').eq('user_id', user.id);
            if (!readError) {
              const accountIds = (data || []).map((row: { product_id: string }) => row.product_id);
              if (ids.length) await supabase.from('user_product_favorites').upsert(ids.map((id) => ({ user_id: user.id, product_id: id })), { onConflict: 'user_id,product_id', ignoreDuplicates: true });
              ids = [...new Set([...accountIds, ...ids])];
              try { window.localStorage.setItem('mezoria_wishlist', JSON.stringify(ids)); } catch { /* Account favourites remain available. */ }
            }
          }
        }
        const result = await getPublishedProducts();
        if (!active) return;
        if (result.error) setMessage('Your saved products could not be fully loaded. Please refresh and try again.');
        setProducts(ids.map((id) => result.products.find((product) => product.id === id)).filter((product): product is Product => Boolean(product)));
      } catch (error) {
        if (active) setMessage('Saved products could not be loaded. Please try again.');
      } finally { if (active) setLoading(false); }
    };
    void load();
    return () => { active = false; };
  }, []);
  const remove = async (id: string) => {
    const next = products.filter((product) => product.id !== id);
    setProducts(next);
    try { window.localStorage.setItem('mezoria_wishlist', JSON.stringify(next.map((product) => product.id))); }
    catch { setMessage('Your saved list could not be updated on this device.'); }
    if (supabase) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { error } = await supabase.from('user_product_favorites').delete().eq('user_id', user.id).eq('product_id', id);
        if (error) setMessage('Removed on this device. Account sync could not be updated.');
      }
    }
  };
  return <div className="product-page"><section className="related-products-editorial"><div className="related-heading"><div><span className="shop-eyebrow">YOUR MÉZORIA EDIT</span><h1>Saved <em>favourites.</em></h1></div><Link to="/shop">Continue shopping <ArrowUpRight size={15}/></Link></div>{message && <div className="notice" role="status">{message}</div>}{loading ? <div className="shop-loading">Loading your saved products…</div> : products.length ? <div className="related-product-grid">{products.map((product) => <article className="related-product-card" key={product.id}><Link to={`/product/${product.slug}`} className="related-product-image"><ProductMedia src={product.image_url} alt={cleanTitle(product.title)} title={cleanTitle(product.title)} productType={product.product_type} fallbackClass="shop-digital-placeholder" loading="lazy"/></Link><div><Link to={`/product/${product.slug}`}>{cleanTitle(product.title)}</Link><strong>{money(product.sale_price ?? product.price, product.currency)}</strong></div><div className="wishlist-card-actions"><button type="button" onClick={() => add(product)}><ShoppingBag size={14}/> Add to cart</button><button type="button" onClick={() => remove(product.id)}>Remove</button></div></article>)}</div> : <div className="shop-empty"><span>YOUR SAVED EDIT</span><h2>No favourites saved yet.</h2><p>Save products you love and they’ll be waiting here when you return on this device.</p><Link to="/shop">Explore the collection <ArrowUpRight size={14}/></Link></div>}</section></div>;
}
