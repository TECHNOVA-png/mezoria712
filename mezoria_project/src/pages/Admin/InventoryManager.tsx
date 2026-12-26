import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../config/supabase';
import { recordAdminActivity } from '../../lib/adminActivity';

type Product = {
  id: string;
  title: string;
  stock_quantity: number;
  low_stock_threshold: number;
  track_inventory: boolean;
};

type VariantStock = { id: string; product_id: string; size: string; color: string; sku: string; stock_quantity: number; low_stock_threshold: number; is_active: boolean; products?: { title: string } | { title: string }[] | null };

type Movement = {
  id: string;
  product_id: string;
  variant_id?: string | null;
  reason: string;
  quantity_change: number;
  previous_quantity: number;
  new_quantity: number;
  note: string | null;
  created_at: string;
};

function getVariantProductTitle(variant: VariantStock) {
  return (Array.isArray(variant.products) ? variant.products[0]?.title : variant.products?.title) || 'Hoodie';
}

export function InventoryManager() {
  const [products, setProducts] = useState<Product[]>([]);
  const [moves, setMoves] = useState<Movement[]>([]);
  const [variants, setVariants] = useState<VariantStock[]>([]);
  const [variant, setVariant] = useState('');
  const [variantKind, setVariantKind] = useState('restock');
  const [variantQuantity, setVariantQuantity] = useState('1');
  const [product, setProduct] = useState('');
  const [kind, setKind] = useState('restock');
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!supabase) {
      setError('Supabase is not configured. Inventory could not be loaded.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const [productResult, movementResult, variantResult] = await Promise.all([
        supabase
          .from('products')
          .select('id,title,stock_quantity,low_stock_threshold,track_inventory')
          .eq('product_type', 'physical')
          .eq('track_inventory', true)
          .order('title'),
        supabase
          .from('inventory_movements')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('product_variants')
          .select('id,product_id,size,color,sku,stock_quantity,low_stock_threshold,is_active,products(title)')
          .order('product_id')
          .order('sort_order'),
      ]);

      if (productResult.error) throw productResult.error;
      if (movementResult.error) throw movementResult.error;
      if (variantResult.error && !['42P01', 'PGRST205'].includes(variantResult.error.code || '')) throw variantResult.error;

      const nextProducts = (productResult.data ?? []) as Product[];
      const allVariants = variantResult.error ? [] : (variantResult.data ?? []) as VariantStock[];
      const nextVariants = allVariants.filter((item) => item.is_active);
      const nextVariantProductIds = [...new Set(allVariants.map((item) => item.product_id))];
      setProducts(nextProducts.filter((item) => !nextVariantProductIds.includes(item.id)));
      setVariants(nextVariants);
      setVariant((current) => nextVariants.some((item) => item.id === current) ? current : nextVariants[0]?.id || '');
      setMoves((movementResult.data ?? []) as Movement[]);
      const eligibleProducts = nextProducts.filter((item) => !nextVariantProductIds.includes(item.id));
      setProduct((current) => eligibleProducts.some((item) => item.id === current) ? current : eligibleProducts[0]?.id || '');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load inventory. Please try again.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase.channel('admin-inventory-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory_movements' }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'product_variants' }, () => { void load(); })
      .subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, [load]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;

    const amount = Number(quantity);
    if (!product) {
      setError('Choose a tracked physical product before recording stock.');
      return;
    }
    if (!Number.isSafeInteger(amount) || amount < 1) {
      setError('Enter a whole quantity greater than zero.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const quantityChange = kind === 'damage' ? -amount : amount;
      const { error: movementError } = await supabase.rpc('admin_adjust_product_stock', {
        p_product_id: product,
        p_quantity_change: quantityChange,
        p_movement_type: kind,
        p_note: note.trim() || null,
      });
      if (movementError) throw movementError;
      await recordAdminActivity({action:'inventory_adjusted',entityType:'inventory',entityId:product,summary:'Product stock '+kind,details:{quantity_change:quantityChange,note:note.trim()||null}});

      setNotice('Stock movement recorded successfully.');
      setQuantity('1');
      setNote('');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Stock could not be updated. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function submitVariant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy || !variant) return;
    const amount = Number(variantQuantity);
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000000) {
      setError('Enter a whole variant quantity between 1 and 1,000,000.');
      return;
    }
    setBusy(true); setError(''); setNotice('');
    try {
      const { error: adjustError } = await supabase.rpc('admin_adjust_product_variant_stock', {
        p_variant_id: variant,
        p_quantity_change: variantKind === 'damage' ? -amount : amount,
        p_reason: variantKind === 'damage' ? 'correction' : variantKind,
        p_note: note.trim() || null,
      });
      if (adjustError) throw adjustError;
      await recordAdminActivity({action:'variant_inventory_adjusted',entityType:'inventory',entityId:variant,summary:'Hoodie variant stock '+variantKind,details:{quantity_change:variantKind==='damage'?-amount:amount,note:note.trim()||null}});
      setNotice('Hoodie variant stock updated and movement recorded.');
      setVariantQuantity('1'); setNote('');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Variant stock could not be updated.');
    } finally { setBusy(false); }
  }

  const lowStockProducts = products.filter((item) => item.stock_quantity <= item.low_stock_threshold);
  const outOfStockProducts = products.filter((item) => item.stock_quantity <= 0);
  const lowStockVariants = variants.filter((item) => item.stock_quantity <= item.low_stock_threshold);
  const outOfStockVariants = variants.filter((item) => item.stock_quantity <= 0);

  return (
    <section className="admin-module admin-stock-manager">
      <div className="admin-section-heading">
        <div>
          <span className="blog-kicker">PHYSICAL PRODUCTS</span>
          <h2>Inventory & stock movements</h2>
          <p>Record restocks, returns, damages and manual adjustments. Every change is logged with before/after quantity.</p>
        </div>
        <button type="button" className="small-button" onClick={() => void load()} disabled={busy}>
          {busy ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {error && <p role="alert" className="notice">{error}</p>}
      {notice && <p role="status" className="notice">{notice}</p>}

      <div className="admin-stats-grid">
        <article className="admin-stat-card"><span>Tracked products</span><strong>{products.length}</strong></article>
        <article className="admin-stat-card"><span>Low stock</span><strong>{lowStockProducts.length}</strong></article>
        <article className="admin-stat-card"><span>Out of stock</span><strong>{outOfStockProducts.length}</strong></article>
        <article className="admin-stat-card"><span>Recent movements</span><strong>{moves.length}</strong></article>
        <article className="admin-stat-card"><span>Hoodie variants</span><strong>{variants.length}</strong></article>
        <article className="admin-stat-card"><span>Variant alerts</span><strong>{lowStockVariants.length}</strong></article>
        <article className="admin-stat-card"><span>Sold out variants</span><strong>{outOfStockVariants.length}</strong></article>
      </div>
      {lowStockProducts.length > 0 && <div className="form-panel" role="status"><h3>Restock attention</h3><p>These products are at or below their configured low-stock threshold.</p><ul>{lowStockProducts.map((item) => <li key={item.id}><strong>{item.title}</strong> — {item.stock_quantity <= 0 ? 'Out of stock' : `${item.stock_quantity} left`} (alert at {item.low_stock_threshold})</li>)}</ul></div>}

      <form className="form-panel" onSubmit={submit}>
        <h3>Record stock movement</h3>
        <label>
          Product
          <select required value={product} onChange={(event) => setProduct(event.target.value)} disabled={busy || products.length === 0}>
            {products.length === 0 && <option value="">No tracked physical products available</option>}
            {products.map((item) => (
              <option key={item.id} value={item.id}>{item.title} · {item.stock_quantity} available</option>
            ))}
          </select>
        </label>
        <div className="form-grid">
          <label>
            Movement type
            <select value={kind} onChange={(event) => setKind(event.target.value)} disabled={busy}>
              <option value="restock">Restock (+)</option>
              <option value="return">Return (+)</option>
              <option value="adjustment">Adjustment (+)</option>
              <option value="damage">Damage (-)</option>
            </select>
          </label>
          <label>
            Quantity
            <input type="number" min="1" step="1" inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} disabled={busy} required />
          </label>
        </div>
        <label>
          Note (optional)
          <textarea rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} disabled={busy} />
        </label>
        <button className="pill-button" disabled={busy || !products.length || !product}>
          {busy ? 'Saving…' : 'Record movement'}
        </button>
      </form>

      {lowStockVariants.length > 0 && <div className="form-panel" role="status"><h3>Hoodie variant restock attention</h3><ul>{lowStockVariants.map((item) => <li key={item.id}><strong>{getVariantProductTitle(item)} · {item.size} / {item.color}</strong> — {item.stock_quantity <= 0 ? 'Sold out' : item.stock_quantity + ' left'} · SKU {item.sku}</li>)}</ul></div>}

      <form className="form-panel" onSubmit={submitVariant}>
        <h3>Adjust hoodie size / colour stock</h3>
        <label>Variant<select required value={variant} onChange={(event) => setVariant(event.target.value)} disabled={busy || variants.length === 0}><option value="">Choose hoodie variant</option>{variants.map((item) => <option key={item.id} value={item.id}>{getVariantProductTitle(item)} · {item.size} / {item.color} · {item.stock_quantity} available · {item.sku}</option>)}</select></label>
        <div className="form-grid">
          <label>Movement<select value={variantKind} onChange={(event) => setVariantKind(event.target.value)} disabled={busy}><option value="restock">Restock (+)</option><option value="damage">Damage / correction (-)</option><option value="correction">Correction (+)</option></select></label>
          <label>Quantity<input type="number" min="1" max="1000000" step="1" value={variantQuantity} onChange={(event) => setVariantQuantity(event.target.value)} disabled={busy}/></label>
        </div>
        <button className="pill-button" disabled={busy || !variant}>{busy ? 'Saving…' : 'Update variant stock'}</button>
        {variants.length === 0 && <small>Variant stock tools become available after the hoodie variants migration is applied and variants are configured.</small>}
      </form>

      <h3>Hoodie size / colour stock</h3>
      {variants.length === 0 && !busy && <p>No active hoodie variants are configured.</p>}
      {variants.map((item) => <article className="order-card" key={item.id}><div><strong>{getVariantProductTitle(item)} · {item.size} / {item.color}</strong><p>SKU {item.sku} · {item.stock_quantity} units · Alert at {item.low_stock_threshold}</p></div><strong>{item.stock_quantity <= 0 ? 'SOLD OUT' : item.stock_quantity <= item.low_stock_threshold ? 'LOW STOCK' : 'IN STOCK'}</strong></article>)}

      <h3>Current stock</h3>
      {products.length === 0 && !busy && <p>No tracked physical products are configured yet.</p>}
      {products.map((item) => (
        <article className="order-card" key={item.id}>
          <div>
            <strong>{item.title}</strong>
            <p>{item.stock_quantity} units · Alert at {item.low_stock_threshold}</p>
          </div>
          <strong>{item.stock_quantity <= item.low_stock_threshold ? 'LOW STOCK' : 'IN STOCK'}</strong>
        </article>
      ))}

      <h3>Movement history</h3>
      {moves.length === 0 && !busy && <p>No stock movements have been recorded yet.</p>}
      {moves.map((movement) => (
        <article className="order-card" key={movement.id}>
          <div>
            <strong>{products.find((item) => item.id === movement.product_id)?.title || movement.product_id}{movement.variant_id ? ' · ' + (variants.find((item) => item.id === movement.variant_id)?.size || 'Variant') + ' / ' + (variants.find((item) => item.id === movement.variant_id)?.color || '') : ''}</strong>
            <p>{movement.reason} · {movement.quantity_change > 0 ? '+' : ''}{movement.quantity_change} · {movement.previous_quantity} → {movement.new_quantity}</p>
            <small>{movement.note || 'No note'} · {new Date(movement.created_at).toLocaleString()}</small>
          </div>
        </article>
      ))}
    </section>
  );
}
