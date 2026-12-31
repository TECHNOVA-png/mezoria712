import { useEffect,useState } from 'react';
import { Link,useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type Store={id:string;name:string;slug:string};
type Theme={accent:string;background:string;text:string};
type Section={id:string;kind:'hero'|'text'|'products'|'banner';layout?:'standard'|'about'|'faq'|'contact';title:string;body:string;imageUrl?:string};
type Config={version:number;theme:Theme;sections:Section[];navigation?:{id:string;label:string;target:string}[];seo?:{title:string;description:string};brand?:{logoUrl?:string;tagline?:string}};
type PublicCollection={id:string;published_title:string;published_slug:string;published_description:string;published_product_ids:string[]};
type Product={id:string;published_data:{title:string;slug:string;description:string;price:number;currency:string;product_type:string;image_paths?:string[]}};
type CustomPage={id:string;slug:string;title:string;meta_description:string;content:{sections:{id?:string;kind:'text'|'hero'|'faq'|'banner';title:string;body:string;imageUrl?:string;layout?:'standard'|'about'|'faq'|'contact'}[]};status:string};

export function SellerPublicStorefront({domainSlug,domainPage,domainCollectionSlug}:{domainSlug?:string;domainPage?:string;domainCollectionSlug?:string}={}){
 const routeParams=useParams();
 const slug=domainSlug||routeParams.slug||'';
 const page=domainPage??routeParams.page??'';
 const collectionSlug=domainCollectionSlug??routeParams.collectionSlug??'';
 const [store,setStore]=useState<Store|null>(null);
 const [config,setConfig]=useState<Config|null>(null);
 const [products,setProducts]=useState<Product[]>([]);
 const [collections,setCollections]=useState<PublicCollection[]>([]);
 const [activeCollection,setActiveCollection]=useState<PublicCollection|null>(null);
 const [customPage,setCustomPage]=useState<CustomPage|null>(null);
 const [customPages,setCustomPages]=useState<CustomPage[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 useEffect(()=>{
  let active=true;
  async function load(){
   if(!supabase){setError('Storefront is temporarily unavailable.');setLoading(false);return;}
   setLoading(true);setError('');
   try{
    const {data:storeData,error:storeError}=await supabase.from('public_seller_stores').select('id,name,slug').eq('slug',slug).eq('status','published').maybeSingle();
    if(storeError)throw storeError;if(!storeData)throw new Error('This storefront is not available.');
    const {data:configData,error:configError}=await supabase.from('public_seller_storefront_configs').select('published_config').eq('store_id',storeData.id).maybeSingle();
    if(configError)throw configError;if(!configData?.published_config)throw new Error('This storefront has not been published yet.');
    const {data:collectionData,error:collectionError}=await supabase.from('public_seller_store_collections').select('id,published_title,published_slug,published_description,published_product_ids').eq('store_id',storeData.id).eq('status','published').order('published_at',{ascending:false}).limit(100);
    if(collectionError)throw collectionError;
    const collectionList=(collectionData||[]) as PublicCollection[];
    const {data:publicPageData,error:publicPageError}=await supabase.from('public_seller_storefront_pages').select('id,slug,title,meta_description,content,status').eq('store_id',storeData.id).eq('status','published').order('sort_order',{ascending:true}).limit(30);if(publicPageError)throw publicPageError;
    const builtInPages=['about','faq','contact'];let loadedCustomPage:CustomPage|null=null;if(page&&!builtInPages.includes(page.toLowerCase())){const {data:pageData,error:pageError}=await supabase.from('public_seller_storefront_pages').select('id,slug,title,meta_description,content,status').eq('store_id',storeData.id).eq('slug',page).eq('status','published').maybeSingle();if(pageError)throw pageError;if(!pageData)throw new Error('This store page is not available.');loadedCustomPage=pageData as CustomPage;}
    const chosenCollection=collectionSlug?collectionList.find(item=>item.published_slug===collectionSlug):null;
    if(collectionSlug&&!chosenCollection)throw new Error('This collection is not available.');
    let productQuery=supabase.from('public_seller_store_products').select('id,published_data').eq('store_id',storeData.id).eq('status','published').order('published_at',{ascending:false}).limit(100);
    if(chosenCollection)productQuery=productQuery.in('id',chosenCollection.published_product_ids.length?chosenCollection.published_product_ids:['00000000-0000-0000-0000-000000000000']);
    const {data:productData,error:productError}=await productQuery;
    if(productError)throw productError;
    if(active){setStore(storeData as Store);setConfig(configData.published_config as Config);setProducts((productData||[]) as Product[]);setCollections(collectionList);setActiveCollection(chosenCollection||null);setCustomPage(loadedCustomPage);setCustomPages((publicPageData||[]) as CustomPage[]);}
   }catch{if(active)setError('The requested seller operation could not be completed. Please refresh and try again.');}
   finally{if(active)setLoading(false);}
  }
  void load();return()=>{active=false};
 },[slug,collectionSlug,page]);
 useEffect(()=>{
  if(!store||!config)return;
  const script=document.createElement('script');
  script.type='application/ld+json';
  script.id='mezoria-storefront-structured-data';
  const itemList=products.map((product,index)=>({
   '@type':'ListItem',
   position:index+1,
   item:{
    '@type':'Product',
    name:product.published_data.title,
    description:product.published_data.description,
    offers:{
     '@type':'Offer',
     price:product.published_data.price,
     priceCurrency:product.published_data.currency
    }
   }
  }));
  script.textContent=JSON.stringify({
   '@context':'https://schema.org',
   '@type':'ItemList',
   name:store.name+' products',
   numberOfItems:itemList.length,
   itemListElement:itemList
  });
  document.head.querySelector('#mezoria-storefront-structured-data')?.remove();
  document.head.appendChild(script);
  return ()=>script.remove();
 },[store,config,products]);
 useEffect(()=>{
  if(!store||!config)return;
  const title=customPage?customPage.title+' | '+store.name:activeCollection?activeCollection.published_title+' | '+store.name:(config.seo?.title||'').trim()||store.name+' | MÉZORIA';
  const fallback=(config.sections.find(section=>section.kind==='hero')?.body||config.sections[0]?.body||'Explore this independent storefront powered by MÉZORIA.').replace(/\s+/g,' ').trim().slice(0,160);
  const description=customPage?(customPage.meta_description||'Explore '+customPage.title+' at '+store.name+'.').slice(0,160):activeCollection?(activeCollection.published_description||'Explore '+activeCollection.published_title+' at '+store.name+'.').slice(0,160):(config.seo?.description||'').trim()||fallback;
  document.title=title;
  const setMeta=(selector:string,attribute:string,key:string,value:string)=>{
   let element=document.head.querySelector<HTMLMetaElement>(selector);
   if(!element){element=document.createElement('meta');element.setAttribute(attribute,key);document.head.appendChild(element);}
   element.content=value;
  };
  setMeta('meta[name="description"]','name','description',description);
  setMeta('meta[property="og:title"]','property','og:title',title);
  setMeta('meta[property="og:description"]','property','og:description',description);
  setMeta('meta[property="og:type"]','property','og:type','website');
  let canonical=document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if(!canonical){canonical=document.createElement('link');canonical.rel='canonical';document.head.appendChild(canonical);}
  canonical.href=window.location.origin+window.location.pathname;
 },[store,config,activeCollection,customPage]);
 if(loading)return <main className="content-section"><p>Loading storefront…</p></main>;
 if(error||!store||!config)return <main className="content-section"><div className="page-intro"><span className="eyebrow">MÉZORIA STOREFRONT</span><h1>Store unavailable.</h1><p>{error||'This storefront is not currently public.'}</p><Link to="/website-builder">Explore MÉZORIA Website Studio</Link></div></main>;
 const theme=config.theme;
 const storeBasePath=domainSlug?'':'/s/'+store.slug;
 const checkoutPath=domainSlug?'/checkout':'/store/'+store.slug;
 const pageLayouts:Record<string,NonNullable<Section['layout']>>={about:'about',faq:'faq',contact:'contact'};
 const requestedLayout=pageLayouts[page.toLowerCase()];
 const pageSections=requestedLayout?config.sections.filter(section=>section.layout===requestedLayout):config.sections;
 const isPageRoute=Boolean(page);
 const pageMissing=(isPageRoute&&(!requestedLayout||pageSections.length===0)&&!customPage)||(Boolean(collectionSlug)&&!activeCollection);
 const pageSlug=(section:Section)=>section.layout&&['about','faq','contact'].includes(section.layout)?section.layout:'';
 const safeImage=(value?:string)=>{if(!value||value.length>2048)return '';try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.toString():'';}catch{return '';}};
 if(pageMissing)return <main style={{background:theme.background,color:theme.text,minHeight:'70vh',padding:32}}><div style={{maxWidth:900,margin:'0 auto'}}><p>This store page is not available.</p><Link to={storeBasePath||'/' }>Return to storefront</Link></div></main>;
 return <main style={{background:theme.background,color:theme.text,minHeight:'70vh'}}>
  <header style={{maxWidth:1180,margin:'0 auto',padding:'28px 22px',display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap',borderBottom:'1px solid currentColor'}}>
   <div style={{display:'flex',alignItems:'center',gap:12,minWidth:0}}>{safeImage(config.brand?.logoUrl)&&<img src={safeImage(config.brand?.logoUrl)} alt={store.name+' logo'} style={{width:52,height:52,objectFit:'contain',borderRadius:8}}/>}<div><strong style={{fontFamily:'Georgia,serif',fontSize:25}}>{store.name}</strong>{config.brand?.tagline&&<p style={{margin:'3px 0 0',fontSize:12,opacity:.78}}>{config.brand.tagline}</p>}</div></div>
   <nav aria-label="Store navigation" style={{display:'flex',gap:14,alignItems:'center',flexWrap:'wrap'}}>
    {(config.navigation||[]).filter(item=>typeof item.label==='string'&&item.label.trim()&&item.label.length<=24&&config.sections.some(section=>section.id===item.target)).slice(0,8).map(item=>{const target=config.sections.find(section=>section.id===item.target)!;const route=pageSlug(target);const href=route?storeBasePath+'/'+route:storeBasePath+'#'+encodeURIComponent(item.target);return <Link key={item.id} to={href} style={{fontSize:13,color:theme.text,textDecoration:'none'}}>{item.label}</Link>})}
    {customPages.map(item=><Link key={item.id} to={storeBasePath+'/'+encodeURIComponent(item.slug)} style={{fontSize:13,color:theme.text,textDecoration:'none'}}>{item.title}</Link>)}
    <Link to={checkoutPath} style={{fontSize:13,color:theme.accent,textDecoration:"none",fontWeight:600}}>Shop products ↗</Link>
    <span style={{fontSize:10,letterSpacing:2}}>INDEPENDENT STORE</span>
   </nav>
  </header>
  <div style={{maxWidth:1180,margin:'0 auto',padding:'0 22px'}}>
   {isPageRoute&&<p style={{paddingTop:18}}><Link to={'/s/'+store.slug} style={{color:theme.accent}}>← Back to {store.name}</Link></p>}
   {!isPageRoute&&collections.length>0&&<nav aria-label="Product collections" style={{display:'flex',gap:10,flexWrap:'wrap',padding:'18px 0'}}>{collections.map(item=><Link key={item.id} to={storeBasePath+'/collections/'+encodeURIComponent(item.published_slug)} style={{color:theme.accent,border:'1px solid currentColor',borderRadius:999,padding:'8px 13px',textDecoration:'none'}}>{item.published_title}</Link>)}</nav>}
   {activeCollection&&<header style={{padding:'28px 0',borderBottom:'1px solid currentColor'}}><small style={{letterSpacing:2}}>COLLECTION</small><h1 style={{fontFamily:'Georgia,serif',fontSize:'clamp(30px,5vw,48px)'}}>{activeCollection.published_title}</h1><p>{activeCollection.published_description}</p></header>}
   {(customPage?customPage.content.sections:pageSections).map((section,index)=><section id={'id' in section&&section.id?section.id:'custom-page-section-'+index} key={'id' in section&&section.id?section.id:index} style={{scrollMarginTop:24,padding:'clamp(32px,7vw,76px) 0',borderBottom:'1px solid currentColor'}}>
    <small style={{color:theme.accent,letterSpacing:2,textTransform:'uppercase'}}>{'layout' in section&&section.layout?section.layout:section.kind}</small>
    <h1 style={{fontFamily:'Georgia,serif',fontSize:section.kind==='hero'?'clamp(34px,6vw,64px)':'clamp(25px,4vw,40px)',maxWidth:850,lineHeight:1.12,margin:'14px 0'}}>{section.title}</h1>
    {section.kind==='faq'||('layout' in section&&section.layout==='faq')?<div style={{maxWidth:760,display:'grid',gap:10,marginTop:18}}>{section.body.split('\n').filter(line=>line.trim()).map((line,index)=>{const split=line.indexOf('|');const question=split>=0?line.slice(0,split).trim():line.trim();const answer=split>=0?line.slice(split+1).trim():'';return <details key={index} style={{border:'1px solid currentColor',borderRadius:12,padding:14}}><summary style={{cursor:'pointer',fontWeight:600}}>{question}</summary>{answer&&<p style={{lineHeight:1.7,marginBottom:0,whiteSpace:'pre-wrap'}}>{answer}</p>}</details>;})}</div>:<p style={{maxWidth:680,lineHeight:1.8,whiteSpace:'pre-wrap'}}>{section.body}</p>}
    {safeImage(section.imageUrl)&&<img src={safeImage(section.imageUrl)} alt={section.title||'Storefront section image'} loading="lazy" decoding="async" referrerPolicy="no-referrer" style={{display:'block',width:'100%',maxWidth:980,maxHeight:560,objectFit:'cover',borderRadius:16,marginTop:22}}/>}
    {section.kind==='products'&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:12,marginTop:20}}>
     {products.length?products.map(product=><article id={'seller-product-'+product.id} key={product.id} style={{padding:18,border:'1px solid currentColor',borderRadius:14,scrollMarginTop:24}}>
      {(product.published_data.image_paths||[]).slice(0,8).map((path,index)=>{const prefix=store.id+'/products/'+product.id+'/';const valid=path.startsWith(prefix)&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp)$/.test(path.slice(prefix.length));const url=valid?supabase?.storage.from('seller-store-assets').getPublicUrl(path).data.publicUrl||'':'';return url?<img key={path} src={url} alt={product.published_data.title+' · image '+(index+1)} loading="lazy" decoding="async" referrerPolicy="no-referrer" style={{width:'100%',maxHeight:index===0?260:110,objectFit:'cover',borderRadius:10,marginBottom:8}}/>:null;})}
      <strong>{product.published_data.title}</strong><p style={{lineHeight:1.6}}>{product.published_data.description}</p>
      <strong style={{color:theme.accent}}>{product.published_data.currency} {Number(product.published_data.price).toLocaleString()}</strong>
      <small style={{display:'block',marginTop:6,textTransform:'capitalize'}}>{product.published_data.product_type}</small>
      <Link to={checkoutPath+'?product='+encodeURIComponent(product.id)+'#seller-product-'+encodeURIComponent(product.id)} style={{display:'inline-flex',marginTop:14,padding:'10px 15px',borderRadius:999,background:theme.accent,color:'#fff',textDecoration:'none',fontSize:13,fontWeight:600}}>{product.published_data.product_type==='physical'?'Buy / Add to bag':'View store' } ↗</Link>
     </article>):<p>Products will be added to this collection soon.</p>}
    </div>}
   </section>)}
   <footer style={{padding:'24px 0',display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',fontSize:12}}><span>Independent storefront</span><Link to="/website-builder" style={{color:theme.accent,textDecoration:'none'}}>Powered by MÉZORIA</Link></footer>
  </div>
 </main>;
}
