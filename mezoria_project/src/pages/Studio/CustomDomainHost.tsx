import { useEffect,useState,type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { supabase } from '../../config/supabase';
import { SellerPublicStorefront } from './SellerPublicStorefront';
import { SellerStoreBuyerCheckout } from './SellerStoreBuyerCheckout';

type ResolverState='checking'|'platform'|'custom';
export function CustomDomainHost({children}:{children:ReactNode}){
 const {pathname}=useLocation();
 const [state,setState]=useState<ResolverState>('checking');
 const [slug,setSlug]=useState('');
 useEffect(()=>{
  let active=true;
  const host=window.location.hostname.toLowerCase();
  const platformHost=host==='localhost'||host==='127.0.0.1'||host.endsWith('.vercel.app')||host.endsWith('.netlify.app')||host==='mezoria.com'||host.endsWith('.mezoria.com')||host==='mezoria.store'||host.endsWith('.mezoria.store');
  if(platformHost||!supabase){setState('platform');return()=>{active=false};}
  void supabase.functions.invoke('resolve-seller-store-domain',{body:{hostname:host}})
   .then(({data,error})=>{if(!active)return;if(!error&&data?.matched&&typeof data.slug==='string'&&data.slug){setSlug(data.slug);setState('custom');}else setState('platform');})
   .catch(()=>{if(active)setState('platform')});
  return()=>{active=false};
 },[]);
 if(state==='checking')return <main className="content-section" aria-live="polite"><p>Loading storefront…</p></main>;
 if(state==='custom'){
  const parts=pathname.split('/').filter(Boolean);
  if(parts[0]==='checkout')return <SellerStoreBuyerCheckout storeSlug={slug}/>;
  const collection=parts[0]==='collections'?parts[1]||'':'';
  const page=parts[0]&&parts[0]!=='collections'?parts[0]:'';
  return <SellerPublicStorefront domainSlug={slug} domainPage={page} domainCollectionSlug={collection}/>;
 }
 return <>{children}</>;
}
