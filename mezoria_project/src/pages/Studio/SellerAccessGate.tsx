import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';
import { useAuth } from '../../hooks/useAuth';

export function SellerAccessGate({ children, allowedRoles }: { children: React.ReactNode; allowedRoles?: string[] }) {
  const { user, loading } = useAuth();
  const { storeId } = useParams<{ storeId: string }>();
  const allowedRoleKey = allowedRoles?.join('|') ?? '';
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    async function verify() {
      if (active) { setChecking(true); setAllowed(false); setMessage(''); }
      if (loading) return;
      if (!user) { setAllowed(false); setMessage('Sign in to access an approved seller workspace.'); setChecking(false); return; }
      if (!supabase) { setAllowed(false); setMessage('Seller access verification is temporarily unavailable.'); setChecking(false); return; }
      setChecking(true);
      try {
        const { data: memberships, error: membershipError } = await supabase
          .from('seller_store_memberships').select('store_id, is_active, role').eq('user_id', user.id).eq('is_active', true);
        if (membershipError) throw membershipError;
        const ids = (memberships || []).map(row => row.store_id);
        const selectedMembership = storeId ? (memberships || []).find(row => row.store_id === storeId) : null;
        if (storeId && !ids.includes(storeId)) {
          if (active) { setAllowed(false); setMessage('You do not have an active membership for this seller store.'); }
          return;
        }
        if (storeId && allowedRoleKey && !allowedRoleKey.split('|').includes(selectedMembership?.role || '')) {
          if (active) { setAllowed(false); setMessage('Your seller role does not include permission to open this workspace.'); }
          return;
        }
        if (!ids.length) {
          if (active) { setAllowed(false); setMessage('Your seller application has not been approved yet. Apply to sell and wait for MÉZORIA review.'); }
          return;
        }
        const { data: stores, error: storeError } = await supabase
          .from('seller_stores').select('id,status').in('id', storeId ? [storeId] : ids);
        if (storeError) throw storeError;
        const accessibleStores = (stores || []).filter(store => store.status === 'draft' || store.status === 'in_review' || store.status === 'published');
        if (active) {
          setAllowed(accessibleStores.length > 0);
          setMessage(accessibleStores.length ? '' : 'No active seller workspace is available. Suspended and archived stores cannot be opened.');
        }
      } catch {
        if (active) { setAllowed(false); setMessage('We could not verify seller approval. Please refresh or contact MÉZORIA support.'); }
      } finally { if (active) setChecking(false); }
    }
    void verify();
    return () => { active = false; };
  }, [user, loading, storeId, allowedRoleKey]);

  if (loading || checking) return <section className="seller-access-state"><span className="eyebrow">MÉZORIA SELLER STUDIO</span><h1>Checking seller access…</h1><p>We’re verifying your approved store permissions.</p></section>;
  if (!allowed) return <section className="seller-access-state"><span className="eyebrow">MÉZORIA SELLER STUDIO</span><h1>Seller workspace access is approval-only.</h1><p>{message}</p><div className="seller-access-actions">{user ? <Link className="pill-button" to="/seller-apply">Apply to become a seller</Link> : <Link className="pill-button" to="/login">Sign in</Link>}{storeId&&<Link className="small-button" to={`/seller-dashboard/${storeId}/billing`}>Open subscription billing</Link>}<Link className="small-button" to="/stores">Explore independent stores</Link></div></section>;
  return <>{children}</>;
}
