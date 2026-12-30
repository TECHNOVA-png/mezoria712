import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Search, ShoppingBag, SlidersHorizontal } from 'lucide-react';
import { supabase } from '../../config/supabase';
import { getPublishedProducts } from '../../services/productService';
import type { Product, ProductCategory, ProductVariant } from '../../types';
import ProductMedia from '../../components/products/ProductMedia';

type Props = { add: (product: Product, quantity?: number) => number };
const money = (n: number | null | undefined, currency = 'USD') =>
  new Intl.NumberFormat('en-PK', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(n ?? 0));
const cleanTitle = (title: string) => title.replace(/\s*[—-]?\s*mockups?/gi, '').trim();
const secondaryPrice = (amount: number, currency: string, rate: number) =>
  currency.toUpperCase() === 'USD' ? money(amount * rate, 'PKR') : money(amount / rate, 'USD');

export default function Shop({ add }: Props) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>([]);
  const [variantsByProduct, setVariantsByProduct] = useState<Record<string, ProductVariant[]>>({});
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [search, setSearch] = useState(params.get('q') ?? '');
  const [type, setType] = useState(params.get('type') === 'digital' ? 'digital' : params.get('type') === 'physical' ? 'physical' : 'all');
  const [category, setCategory] = useState(params.get('category') ?? 'all');
  const [availability, setAvailability] = useState(['all', 'in-stock', 'sold-out'].includes(params.get('availability') ?? '') ? (params.get('availability') ?? 'all') : 'all');
  const [sort, setSort] = useState(['featured', 'newest', 'price-low', 'price-high'].includes(params.get('sort') ?? '') ? (params.get('sort') ?? 'featured') : 'featured');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [variantsReady, setVariantsReady] = useState(false);
  const [error, setError] = useState('');
  const [added, setAdded] = useState('');
  const [exchangeRate, setExchangeRate] = useState(276.8);
  const refreshSequence = useRef(0);

  // Restore control values when a visitor opens or navigates to a shared URL.
  useEffect(() => {
    setSearch(params.get('q') ?? '');
    setType(['digital', 'physical'].includes(params.get('type') ?? '') ? (params.get('type') ?? 'all') : 'all');
    setCategory(params.get('category') ?? 'all');
    setAvailability(['all', 'in-stock', 'sold-out'].includes(params.get('availability') ?? '') ? (params.get('availability') ?? 'all') : 'all');
    setSort(['featured', 'newest', 'price-low', 'price-high'].includes(params.get('sort') ?? '') ? (params.get('sort') ?? 'featured') : 'featured');
  }, [params]);

  // Keep catalogue controls shareable and restorable with browser back/forward.
  useEffect(() => {
    const next = new URLSearchParams(params);
    const values: Record<string, string> = { q: search.trim(), type, category, availability, sort };
    for (const [key, value] of Object.entries(values)) {
      const defaultValue = key === 'type' || key === 'category' || key === 'availability' ? 'all' : key === 'sort' ? 'featured' : '';
      if (value === defaultValue) next.delete(key);
      else next.set(key, value);
    }
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
  }, [search, type, category, availability, sort, params, setParams]);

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
    const refresh = async () => {
      const requestSequence = ++refreshSequence.current;
      try {
        const result = await getPublishedProducts();
        if (!active || requestSequence !== refreshSequence.current) return;
        setProducts(result.products);
        setCategories(result.categories);
        setVariantsByProduct({});
        setVariantsReady(false);
        const variantProductIds = result.products.filter((product) => product.product_type === 'physical' && product.has_variant_definitions).map((product) => product.id);
        if (variantProductIds.length && supabase) {
          const { data: variantRows, error: variantError } = await supabase.from('product_variants')
            .select('id,product_id,size,color,sku,price,stock_quantity,low_stock_threshold,is_active,sort_order')
            .in('product_id', variantProductIds).eq('is_active', true)
            .order('sort_order', { ascending: true }).order('size', { ascending: true });
          if (active && !variantError) {
            const grouped: Record<string, ProductVariant[]> = {};
            for (const variant of (variantRows ?? []) as ProductVariant[]) (grouped[variant.product_id] ||= []).push(variant);
            setVariantsByProduct(grouped);
          } else if (active && variantError) {
            setError('Hoodie sizes and stock could not be verified. Please refresh before ordering.');
          }
        }
        if (active) setVariantsReady(true);
        if (result.error) setError('The collection could not be fully refreshed. Please try again.');
        setLoading(false);
      } catch {
        if (!active || requestSequence !== refreshSequence.current) return;
        setError('Products could not be loaded. Please refresh and try again.');
        setVariantsReady(true);
        setLoading(false);
      }
    };
    void refresh();
    const productChannel = supabase?.channel('shop-products-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => { void refresh(); })
      .subscribe() ?? null;
    const variantChannel = supabase?.channel('shop-variants-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'product_variants' }, () => { void refresh(); })
      .subscribe() ?? null;
    return () => {
      active = false;
      refreshSequence.current += 1;
      if (productChannel) void supabase?.removeChannel(productChannel);
      if (variantChannel) void supabase?.removeChannel(variantChannel);
    };
  }, []);

  const heroHoodie = useMemo(() => products.filter((product) => product.product_type === 'physical' && Boolean(product.image_url)).sort((a, b) => Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured)) || Number(Boolean(b.is_bestseller)) - Number(Boolean(a.is_bestseller)))[0] ?? null, [products]);

  const filtered = useMemo(() => {
    const list = products.filter((product) => {
      const title = cleanTitle(product.title).toLowerCase();
      const matchesSearch = title.includes(search.trim().toLowerCase()) ||
        (product.short_description ?? '').toLowerCase().includes(search.trim().toLowerCase());
      const availableStock = product.has_variant_definitions ? Number(product.variant_stock_available ?? 0) : Number(product.stock_quantity ?? 0);
      const isAvailable = product.product_type !== 'physical' || (product.has_variant_definitions ? availableStock > 0 : product.track_inventory !== true || availableStock > 0);
      return matchesSearch && (type === 'all' || product.product_type === type) &&
        (category === 'all' || product.category_id === category) &&
        (availability === 'all' || (availability === 'in-stock' ? isAvailable : !isAvailable));
    });
    const comparablePrice = (product: Product) => { const value = Number(product.sale_price ?? product.price ?? 0); return String(product.currency || 'USD').toUpperCase() === 'USD' ? value * exchangeRate : value; };
    if (sort === 'featured') list.sort((a, b) => Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured)) || Number(Boolean(b.is_bestseller)) - Number(Boolean(a.is_bestseller)) || Number(Boolean(b.is_new)) - Number(Boolean(a.is_new)));
    if (sort === 'price-low') list.sort((a, b) => comparablePrice(a) - comparablePrice(b));
    if (sort === 'price-high') list.sort((a, b) => comparablePrice(b) - comparablePrice(a));
    if (sort === 'newest') list.sort((a, b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || ''));
    return list;
  }, [products, search, type, category, availability, sort, exchangeRate]);

  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visibleProducts = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="shop-page">
      <section className="shop-hero">
        <div className="shop-hero-copy">
          <span className="shop-eyebrow">THE MÉZORIA STORE · 01 / SHOP</span>
          <h1>Good things,<br/><em>chosen with care.</em></h1>
          <p>Signature pieces and useful digital essentials for the way you live, learn and create.</p>
          <a href="#shop-products" className="shop-scroll-link">EXPLORE THE EDIT <ArrowRight size={14}/></a>
          <div className="shop-scroll-link" aria-label="Explore more of MÉZORIA" style={{display:"flex",gap:"18px",flexWrap:"wrap",marginTop:"14px"}}><Link to="/academy">EXPLORE ACADEMY <ArrowUpRight size={14}/></Link><Link to="/affiliate">BECOME A PARTNER <ArrowUpRight size={14}/></Link></div>
        </div>
        <div className="shop-hero-visual">
          {heroHoodie ? <Link to={`/product/${encodeURIComponent(heroHoodie.slug || heroHoodie.id)}`} aria-label={`View ${cleanTitle(heroHoodie.title)}`}>
            <ProductMedia src={heroHoodie.image_url} alt={cleanTitle(heroHoodie.title)} title={cleanTitle(heroHoodie.title)} productType="physical" fallbackClass="shop-hero-product-fallback" loading="eager"/>
          </Link> : <div className="shop-hero-product-fallback"><span>MÉZORIA</span><strong>THE HOODIE EDIT</strong><small>STREETWEAR / 001</small></div>}
          <span className="shop-hero-visual-caption">THE HOODIE EDIT <span>01 / MÉZORIA</span></span>
        </div>
        <div className="shop-hero-side">
          <span>THE COLLECTION</span>
          <strong>Made for<br/>your next.</strong>
          <small>PHYSICAL · DIGITAL · MÉZORIA</small>
        </div>
      </section>

      <section className="shop-catalogue" id="shop-products">
        <div className="shop-catalogue-heading">
          <div><span className="shop-eyebrow">CURATED FOR YOU</span><h2>Explore the <em>collection.</em></h2></div>
          <span className="shop-count">{filtered.length.toString().padStart(2, '0')} PRODUCTS</span>
        </div>

        <div className="shop-toolbar">
          <div className="shop-search"><Search size={16}/><input aria-label="Search products" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search the collection"/></div>
          <div className="shop-filter-group" aria-label="Product type">
            {[['all', 'Everything'], ['physical', 'Hoodies'], ['digital', 'Digital']].map(([value, label]) =>
              <button key={value} type="button" className={type === value ? 'shop-filter is-active' : 'shop-filter'} onClick={() => { setType(value); setPage(1); }}>{label}</button>
            )}
          </div>
          <label className="shop-sort"><SlidersHorizontal size={14}/><select aria-label="Sort products" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}><option value="featured">Featured</option><option value="newest">Latest</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label>
        </div>
        <div className="shop-subfilters">
          <span>SHOWING {filtered.length} ITEMS</span>
          <select aria-label="Filter by category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}><option value="all">All categories</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          <select aria-label="Filter by availability" value={availability} onChange={(e) => { setAvailability(e.target.value); setPage(1); }}><option value="all">All availability</option><option value="in-stock">In stock</option><option value="sold-out">Sold out</option></select>
          {(search || type !== 'all' || category !== 'all' || availability !== 'all' || sort !== 'featured') && <button type="button" onClick={() => { setSearch(''); setType('all'); setCategory('all'); setAvailability('all'); setSort('featured'); setPage(1); }}>Clear all filters</button>}
        </div>

        {error && <div className="notice">{error}</div>}
        {loading ? <div className="shop-loading"><span className="shop-loader"/>Preparing the collection…</div> :
          filtered.length ? <><div className="shop-product-grid">{visibleProducts.map((product) => {
            const title = cleanTitle(product.title);
            const isPhysical = product.product_type === 'physical';
            const availableStock = product.has_variant_definitions ? Number(product.variant_stock_available ?? 0) : Number(product.stock_quantity ?? 0);
            const outOfStock = isPhysical && (product.has_variant_definitions ? availableStock < 1 : product.track_inventory === true && availableStock < 1);
            const firstAvailableVariant = product.has_variant_definitions ? (variantsByProduct[product.id] || []).find((variant) => variant.is_active && variant.stock_quantity > 0) : undefined;
            const variantPurchaseBlocked = product.has_variant_definitions && (!variantsReady || !firstAvailableVariant);
            return <article className="shop-product-card" key={product.id}>
              <Link to={`/product/${encodeURIComponent(product.slug || product.id)}`} className={`shop-product-image ${isPhysical ? 'is-hoodie' : 'is-digital'}`} aria-label={`View ${title}`}>
                <ProductMedia src={product.image_url} alt={title} title={title} productType={product.product_type} fallbackClass="shop-digital-placeholder" loading="lazy"/>
{outOfStock && <span className="shop-product-label">SOLD OUT</span>}
                {product.video_object_path && <span className="shop-product-video-badge">PRODUCT FILM</span>}
              </Link>
              <div className="shop-product-meta">
                <Link to={`/product/${encodeURIComponent(product.slug || product.id)}`} className="shop-product-title">{title}</Link>
                <div className="shop-product-buy">
                  <strong>{money(product.sale_price ?? product.price, product.currency)}<small className="shop-price-secondary">{secondaryPrice(Number(product.sale_price ?? product.price ?? 0), String(product.currency || 'USD'), exchangeRate)}</small></strong>
                  {isPhysical && product.has_variant_definitions && <small className="shop-variant-hint">{!variantsReady ? 'Checking hoodie sizes & stock…' : firstAvailableVariant ? 'Sizes & colours available on product page' : 'Currently sold out'}</small>}
                  <div className="shop-product-actions">
                    {outOfStock ? <span className="shop-out-of-stock" role="status">Buy now · Out of stock</span> : <>
                      <button type="button" className="shop-buy-now" disabled={variantPurchaseBlocked} onClick={() => {
                        const firstVariant = firstAvailableVariant;
                        if (product.has_variant_definitions && !firstVariant) return;
                        const cartProduct = firstVariant ? { ...product, selected_variant_id: firstVariant.id, selected_variant_label: firstVariant.size + ' / ' + firstVariant.color, selected_variant_sku: firstVariant.sku, selected_variant_price: firstVariant.price, selected_variant_stock: firstVariant.stock_quantity } : product;
                        const count = add(cartProduct);
                        if (count > 0) navigate('/checkout');
                      }}>Buy now <ArrowUpRight size={14}/></button>
                      <button type="button" className="shop-add-to-bag" disabled={variantPurchaseBlocked} onClick={() => {
                        const firstVariant = firstAvailableVariant;
                        if (product.has_variant_definitions && !firstVariant) return;
                        const cartProduct = firstVariant ? { ...product, selected_variant_id: firstVariant.id, selected_variant_label: firstVariant.size + ' / ' + firstVariant.color, selected_variant_sku: firstVariant.sku, selected_variant_stock: firstVariant.stock_quantity, selected_variant_price: firstVariant.price } : product;
                        const count = add(cartProduct);
                        if (count > 0) {
                          setAdded(product.id);
                          window.setTimeout(() => setAdded((current) => current === product.id ? '' : current), 1800);
                        }
                      }} aria-label={`Add ${title} to cart`}>{added === product.id ? <span>Added</span> : <><ShoppingBag size={15}/><span>Add to cart</span></>}</button>
                    </>}
                  </div>
                </div>
              </div>
            </article>;
          })}</div>{pageCount > 1 && <nav className="shop-pagination" aria-label="Shop pages"><button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={safePage === 1}>Previous</button><span>PAGE {safePage} OF {pageCount}</span><button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={safePage === pageCount}>Next</button></nav>}</> : <div className="shop-empty"><span>THE COLLECTION</span><h3>Nothing here just yet.</h3><p>Try another search or explore a different category.</p><button type="button" onClick={() => { setSearch(''); setType('all'); setCategory('all'); setAvailability('all'); setSort('featured'); setPage(1); }}>Clear filters <ArrowUpRight size={14}/></button></div>}
      </section>
    </div>
  );
}
