import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../config/supabase';

type Product = {
  id: string;
  title: string;
  stock_quantity: number;
  low_stock_threshold: number;
  track_inventory: boolean;
};

type Movement = {
  id: string;
  product_id: string;
  reason: string;
  quantity_change: number;
  previous_quantity: number;
  new_quantity: number;
  note: string | null;
  created_at: string;
};

export function InventoryManager() {
  const [products, setProducts] = useState<Product[]>([]);
  const [moves, setMoves] = useState<Movement[]>([]);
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
      const [productResult, movementResult] = await Promise.all([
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
      ]);

      if (productResult.error) throw productResult.error;
      if (movementResult.error) throw movementResult.error;

      const nextProducts = (productResult.data ?? []) as Product[];
      setProducts(nextProducts);
      setMoves((movementResult.data ?? []) as Movement[]);
      setProduct((current) => current || nextProducts[0]?.id || '');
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

  const lowStockProducts = products.filter((item) => item.stock_quantity <= item.low_stock_threshold);
  const outOfStockProducts = products.filter((item) => item.stock_quantity <= 0);

  return (
    <section className="admin-module">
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
            <strong>{products.find((item) => item.id === movement.product_id)?.title || movement.product_id}</strong>
            <p>{movement.reason} · {movement.quantity_change > 0 ? '+' : ''}{movement.quantity_change} · {movement.previous_quantity} → {movement.new_quantity}</p>
            <small>{movement.note || 'No note'} · {new Date(movement.created_at).toLocaleString()}</small>
          </div>
        </article>
      ))}
    </section>
  );
}
