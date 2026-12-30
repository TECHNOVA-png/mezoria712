import { useCallback,useEffect,useMemo,useState,type FormEvent } from 'react';
import { Link,useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type ProductData={title:string;slug:string;sku:string;description:string;price:number|string;currency:'PKR'|'USD';product_type:'digital'|'physical';inventory:number|null;image_paths:string[];source_type:'own'|'resell'|'dropship';supplier_id:string;supplier_product_url:string;cost_price:number|string};
type Supplier={id:string;name:string;status:string};
type ProductRow={id:string;status:'draft'|'published'|'archived';draft_data:ProductData;published_data:ProductData|null;published_at:string|null;updated_at:string};
type Store={id:string;name:string;status:string};
type Collection={id:string;title:string;slug:string;description:string;product_ids:string[];status:'draft'|'published'|'archived'};
type InventoryMovement={id:string;quantity_change:number;previous_quantity:number;new_quantity:number;reason:string;note:string|null;created_at:string};
type ProductVariant={id:string;sku:string;option_values:Record<string,string>;price_override:number|null;inventory:number;status:'draft'|'published'|'archived'};
const empty:ProductData={title:'',slug:'',sku:'',description:'',price:'',currency:'PKR',product_type:'digital',inventory:null,image_paths:[],source_type:'own',supplier_id:'',supplier_product_url:'',cost_price:''};
const slugify=(value:string)=>value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
const makeSellerSku=(title:string,options:Record<string,string>={})=>{const stem=[title,...Object.values(options)].filter(Boolean).join('-').normalize('NFKD').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').toUpperCase().slice(0,42)||'ITEM';const suffix=typeof crypto!=='undefined'&&'randomUUID'in crypto?crypto.randomUUID().replace(/-/g,'').slice(0,6).toUpperCase():Math.random().toString(36).slice(2,8).toUpperCase();return (stem+'-'+suffix).slice(0,64);};

export function SellerCatalogueManager(){
 const {storeId=''}=useParams();
 const [store,setStore]=useState<Store|null>(null);
 const [role,setRole]=useState('');
 const [products,setProducts]=useState<ProductRow[]>([]);
  const [suppliers,setSuppliers]=useState<Supplier[]>([]);
 const [collections,setCollections]=useState<Collection[]>([]);
 const [collectionId,setCollectionId]=useState<string|null>(null);
 const [collectionTitle,setCollectionTitle]=useState('');
 const [collectionSlug,setCollectionSlug]=useState('');
 const [collectionDescription,setCollectionDescription]=useState('');
 const [collectionProductIds,setCollectionProductIds]=useState<string[]>([]);
 const [selected,setSelected]=useState<string|null>(null);
 const [form,setForm]=useState<ProductData>(empty);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [stockDelta,setStockDelta]=useState('');
 const [stockReason,setStockReason]=useState('restock');
 const [stockNote,setStockNote]=useState('');
 const [stockHistory,setStockHistory]=useState<InventoryMovement[]>([]);
 const [variants,setVariants]=useState<ProductVariant[]>([]);
 const [variantSku,setVariantSku]=useState('');const [variantSize,setVariantSize]=useState('');const [variantColour,setVariantColour]=useState('');const [variantPrice,setVariantPrice]=useState('');const [variantInventory,setVariantInventory]=useState('0');const [variantEditing,setVariantEditing]=useState<string|null>(null);
 const [stockVariantId,setStockVariantId]=useState('');const [stockVariantDelta,setStockVariantDelta]=useState('');const [stockVariantReason,setStockVariantReason]=useState('restock');
 const [stockThreshold,setStockThreshold]=useState('5');const [stockAlertEnabled,setStockAlertEnabled]=useState(true);const [lowStockAlerts,setLowStockAlerts]=useState<Array<{product_id:string;variant_id:string|null;product_title:string;sku:string|null;available_stock:number;low_stock_threshold:number;is_low_stock:boolean}>>([]);
 const [productSearch,setProductSearch]=useState('');
 const [productStatus,setProductStatus]=useState('all');
 const [productSort,setProductSort]=useState('updated');
 const visibleProducts=useMemo(()=>{
  const term=productSearch.trim().toLowerCase();
  return [...products].filter(product=>(productStatus==='all'||product.status===productStatus)&&(!term||[product.draft_data.title,product.draft_data.slug,product.draft_data.description].some(value=>value.toLowerCase().includes(term))))
   .sort((a,b)=>productSort==='title'?a.draft_data.title.localeCompare(b.draft_data.title):productSort==='price-low'?Number(a.draft_data.price)-Number(b.draft_data.price):productSort==='price-high'?Number(b.draft_data.price)-Number(a.draft_data.price):new Date(b.updated_at).getTime()-new Date(a.updated_at).getTime());
 },[products,productSearch,productStatus,productSort]);

 const canEdit=['owner','manager','catalog_editor'].includes(role);
 const canPublish=['owner','manager'].includes(role);
 const selectedProduct=useMemo(()=>products.find(item=>item.id===selected)||null,[products,selected]);

 const load=useCallback(async()=>{
  if(!supabase){setError('Supabase is not configured.');setLoading(false);return;}
  setLoading(true);setError('');
  try{
   const {data:membership,error:membershipError}=await supabase.from('seller_store_memberships').select('role,is_active').eq('store_id',storeId).eq('is_active',true).maybeSingle();
   if(membershipError)throw membershipError;if(!membership)throw new Error('Active store membership is required.');
   if(!['owner','manager','catalog_editor'].includes(membership.role))throw new Error('Your role cannot manage the seller catalogue.');
   const {data:storeData,error:storeError}=await supabase.from('seller_stores').select('id,name,status').eq('id',storeId).maybeSingle();
   if(storeError)throw storeError;if(!storeData)throw new Error('Store not found.');
   if(['suspended','archived'].includes(storeData.status))throw new Error('This store is not available.');
   const {data,error:productsError}=await supabase.from('seller_store_products').select('id,status,draft_data,published_data,published_at,updated_at').eq('store_id',storeId).order('updated_at',{ascending:false}).limit(250);
   if(productsError)throw productsError;
   const {data:collectionData,error:collectionError}=await supabase.from('seller_store_collections').select('id,title,slug,description,product_ids,status').eq('store_id',storeId).order('updated_at',{ascending:false}).limit(100);
   if(collectionError)throw collectionError;
   let supplierRows:Supplier[]=[];if(['owner','manager'].includes(membership.role)){const {data:supplierData}=await supabase.from('seller_store_suppliers').select('id,name,status').eq('store_id',storeId).eq('status','active').order('name').limit(100);supplierRows=(supplierData||[]) as Supplier[];}setStore(storeData as Store);setRole(membership.role);setProducts((data||[]) as ProductRow[]);setCollections((collectionData||[]) as Collection[]);setSuppliers(supplierRows);
  }catch(cause){setError('The requested seller operation could not be completed. Please refresh and try again.');}
  finally{setLoading(false);}
 },[storeId]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{let active=true;async function readHistory(){if(!supabase||!selected){setStockHistory([]);return;}const {data,error}=await supabase.from('seller_store_inventory_movements').select('id,quantity_change,previous_quantity,new_quantity,reason,note,created_at').eq('store_id',storeId).eq('product_id',selected).order('created_at',{ascending:false}).limit(12);if(active)setStockHistory(error?[]:(data||[]) as InventoryMovement[]);}void readHistory();return()=>{active=false;};},[storeId,selected,products]);
 useEffect(()=>{let active=true;async function readVariants(){if(!supabase||!selected){setVariants([]);return;}const {data,error}=await supabase.from('seller_store_product_variants').select('id,sku,option_values,price_override,inventory,status').eq('store_id',storeId).eq('product_id',selected).order('created_at',{ascending:false}).limit(100);if(active)setVariants(error?[]:(data||[]) as ProductVariant[]);}void readVariants();return()=>{active=false;};},[storeId,selected,products]);
 useEffect(()=>{let active=true;async function readAlerts(){if(!supabase||!storeId){setLowStockAlerts([]);return;}const {data,error}=await supabase.rpc('get_my_seller_low_stock_alerts',{p_store_id:storeId});if(active)setLowStockAlerts(error?[]:(data||[]) as typeof lowStockAlerts);}void readAlerts();return()=>{active=false;};},[storeId,products,variants]);


 function chooseCollection(collection:Collection){setCollectionId(collection.id);setCollectionTitle(collection.title);setCollectionSlug(collection.slug);setCollectionDescription(collection.description||'');setCollectionProductIds(collection.product_ids||[]);setError('');setNotice('');}
 function newCollection(){setCollectionId(null);setCollectionTitle('');setCollectionSlug('');setCollectionDescription('');setCollectionProductIds([]);setError('');setNotice('Create a collection and choose products from this store.');}
 async function saveCollection(event:FormEvent){
  event.preventDefault();if(!supabase||!store||busy||!canEdit)return;
  const title=collectionTitle.trim(),slug=slugify(collectionSlug||collectionTitle);
  if(title.length<2||title.length>80||slug.length<3||collectionDescription.length>1000||collectionProductIds.length>250){setError('Collection details or product selection are outside the allowed limits.');return;}
  setBusy(true);setError('');setNotice('');
  try{const {data,error:rpcError}=await supabase.rpc('save_seller_store_collection',{p_store_id:store.id,p_collection_id:collectionId,p_title:title,p_slug:slug,p_description:collectionDescription,p_product_ids:collectionProductIds});if(rpcError)throw rpcError;if(data?.success===false)throw new Error(data.error||'Collection could not be saved.');setCollectionId(data.collection_id);setNotice('Collection draft saved. Public visitors only see the published snapshot.');await load();}
  catch(cause){setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}
 }
 async function publishCollection(collection:Collection){
  if(!supabase||!store||busy||!canPublish)return;if(!window.confirm('Publish this collection and its currently published products?'))return;
  setBusy(true);setError('');setNotice('');
  try{const {data,error:rpcError}=await supabase.rpc('publish_seller_store_collection',{p_store_id:store.id,p_collection_id:collection.id});if(rpcError)throw rpcError;if(data?.success===false)throw new Error(data.error||'Collection could not be published.');setNotice('Collection published.');await load();}
  catch(cause){setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}
 }
 function choose(product:ProductRow){
  setSelected(product.id);setForm({...product.draft_data,image_paths:Array.isArray(product.draft_data.image_paths)?product.draft_data.image_paths:[],source_type:product.draft_data.source_type||'own',supplier_id:product.draft_data.supplier_id||'',supplier_product_url:product.draft_data.supplier_product_url||'',cost_price:product.draft_data.cost_price??'',sku:product.draft_data.sku||makeSellerSku(product.draft_data.title),price:String(product.draft_data.price),inventory:product.draft_data.inventory??null});setError('');setNotice('');
 }
 function newProduct(){setSelected(null);setForm(empty);setError('');setNotice('Create a new product draft.');}
 async function save(event?:FormEvent){
  event?.preventDefault();if(!supabase||!store||busy||!canEdit)return;
  const title=form.title.trim(),slug=slugify(form.slug||form.title);
  const price=Number(form.price),sku=form.sku.trim().toUpperCase();
  if(title.length<2||!slug||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||!/^[A-Z0-9][A-Z0-9._-]{1,63}$/.test(sku)||!Number.isFinite(price)||price<=0){setError('Add a valid title, URL slug and positive finite price.');return;}
  if(form.description.length>5000){setError('Description is limited to 5,000 characters.');return;}
  if(form.inventory!==null&&(!Number.isInteger(form.inventory)||form.inventory<0)){setError('Inventory must be a whole number greater than or equal to zero.');return;}
  if(!['PKR','USD'].includes(form.currency)||!['digital','physical'].includes(form.product_type)){setError('Choose a supported product currency and type.');return;}
  if(!['own','resell','dropship'].includes(form.source_type)){setError('Choose a supported product source.');return;}
  if(form.source_type!=='own'&&(!['owner','manager'].includes(role)||!suppliers.some(item=>item.id===form.supplier_id))){setError('Choose an active supplier from this store. Only owners and managers can configure supplier sourcing.');return;}
  if(form.supplier_product_url.trim()&&(form.supplier_product_url.trim().length>2048||!form.supplier_product_url.trim().toLowerCase().startsWith('https://'))){setError('Supplier product links must use a valid HTTPS URL.');return;}
  const costPrice=form.cost_price===''?null:Number(form.cost_price);if(costPrice!==null&&(!Number.isFinite(costPrice)||costPrice<0||costPrice>999999999.99)){setError('Cost price must be a valid non-negative amount.');return;}
  setBusy(true);setError('');setNotice('');
  try{
   const {data,error:rpcError}=await supabase.rpc('save_seller_store_product',{p_store_id:store.id,p_product_id:selected,p_product:{...form,title,slug,sku,price:String(form.price),inventory:form.inventory===null?'':String(form.inventory),image_paths:form.image_paths,source_type:form.source_type,supplier_id:form.source_type==='own'?'':form.supplier_id,supplier_product_url:form.source_type==='own'?'':form.supplier_product_url.trim(),cost_price:costPrice===null?'':String(costPrice)}});
   if(rpcError)throw rpcError;if(data?.success===false)throw new Error(data.error||'Product draft was not saved.');
   setNotice('Product draft saved. The live product stays unchanged until a manager or owner publishes it.');
   const savedId=data?.product_id;if(savedId)setSelected(savedId);
   await load();
  }catch(cause){setError('The requested seller operation could not be completed. Please refresh and try again.');}
  finally{setBusy(false);}
 }
 async function uploadProductImages(fileList:FileList|null){
  if(!supabase||!store||!selectedProduct||busy||!canEdit)return;
  const files=Array.from(fileList||[]);
  if(!files.length)return;
  const existing=form.image_paths||[];
  if(existing.length+files.length>8){setError('A product can have up to 8 images. Remove an image before adding more.');return;}
  const allowed=new Map([['image/jpeg','jpg'],['image/png','png'],['image/webp','webp']]);
  if(files.some(file=>!allowed.has(file.type)||file.size===0||file.size>2*1024*1024)){setError('Use JPG, PNG or WebP images up to 2 MB each.');return;}
  try{
   for(const file of files){
    const header=new Uint8Array(await file.slice(0,12).arrayBuffer());
    const jpeg=file.type==='image/jpeg'&&header[0]===0xff&&header[1]===0xd8&&header[2]===0xff;
    const png=file.type==='image/png'&&header.length>=8&&header[0]===0x89&&header[1]===0x50&&header[2]===0x4e&&header[3]===0x47&&header[4]===0x0d&&header[5]===0x0a&&header[6]===0x1a&&header[7]===0x0a;
    const webp=file.type==='image/webp'&&header.length>=12&&String.fromCharCode(...header.slice(0,4))==='RIFF'&&String.fromCharCode(...header.slice(8,12))==='WEBP';
    if(!jpeg&&!png&&!webp){setError('An image file does not match its declared JPG, PNG or WebP format.');return;}
   }
  }catch{setError('The selected image files could not be validated. Please choose them again.');return;}
  setBusy(true);setError('');setNotice('');
  const uploaded:string[]=[];
  try{
   for(const file of files){
    const extension=allowed.get(file.type)!;
    const path=store.id+'/products/'+selectedProduct.id+'/'+crypto.randomUUID()+'.'+extension;
    const {error:uploadError}=await supabase.storage.from('seller-store-assets').upload(path,file,{contentType:file.type,cacheControl:'3600',upsert:false});
    if(uploadError)throw uploadError;
    uploaded.push(path);
   }
   setForm(current=>({...current,image_paths:[...(current.image_paths||[]),...uploaded]}));
   setNotice('Images uploaded to this store product. Save the product draft to keep the gallery changes; the public gallery changes only after a manager or owner publishes.');
  }catch{
   if(uploaded.length)setForm(current=>({...current,image_paths:[...(current.image_paths||[]),...uploaded]}));
   setError('Some images could not be uploaded. Any successful uploads are kept in the draft gallery; save the draft before retrying.');
  }finally{setBusy(false);}
 }
 function moveProductImage(index:number,direction:-1|1){
  setForm(current=>{const paths=[...(current.image_paths||[])];const next=index+direction;if(next<0||next>=paths.length)return current;[paths[index],paths[next]]=[paths[next],paths[index]];return {...current,image_paths:paths};});
 }
 function removeProductImage(index:number){
  setForm(current=>({...current,image_paths:(current.image_paths||[]).filter((_,i)=>i!==index)}));
 }
 async function publish(product:ProductRow){
  if(!supabase||!store||busy||!canPublish)return;
  if(product.draft_data.product_type==='digital'){setError('Digital product publishing is paused until secure private-file delivery and buyer download access are implemented. You can keep editing this draft.');return;}
  if(!window.confirm('Publish this saved product version to your public storefront?'))return;
  setBusy(true);setError('');setNotice('');
  try{
   const {data,error:rpcError}=await supabase.rpc('publish_seller_store_product',{p_store_id:store.id,p_product_id:product.id});
   if(rpcError)throw rpcError;if(data?.success===false)throw new Error(data.error||'Product could not be published.');
   setNotice('Product published. Future edits remain drafts until published again.');await load();
  }catch(cause){setError('The requested seller operation could not be completed. Please refresh and try again.');}
  finally{setBusy(false);}
 }
 function editVariant(item:ProductVariant){setVariantEditing(item.id);setVariantSku(item.sku);setVariantSize(item.option_values.Size||'');setVariantColour(item.option_values.Colour||'');setVariantPrice(item.price_override===null?'':String(item.price_override));setVariantInventory(String(item.inventory));}
 function resetVariant(){setVariantEditing(null);setVariantSku('');setVariantSize('');setVariantColour('');setVariantPrice('');setVariantInventory('0');}
 async function saveVariant(event:FormEvent){event.preventDefault();if(!supabase||!store||!selectedProduct||busy||!canEdit)return;const sku=variantSku.trim(),existingVariant=variantEditing?variants.find(item=>item.id===variantEditing):null,stock=variantEditing?(existingVariant?.inventory??-1):Number(variantInventory),price=variantPrice.trim()===''?null:Number(variantPrice);if(!/^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/.test(sku)||!Number.isInteger(stock)||stock<0||stock>100000000||(price!==null&&(!Number.isFinite(price)||price<=0))||(!variantSize.trim()&&!variantColour.trim())){setError('Add a valid SKU, at least one option, non-negative whole stock and optional positive price.');return;}setBusy(true);setError('');setNotice('');try{const {data,error:rpcError}=await supabase.rpc('save_seller_store_product_variant',{p_store_id:store.id,p_product_id:selectedProduct.id,p_variant_id:variantEditing,p_sku:sku,p_options:{...(variantSize.trim()?{Size:variantSize.trim().slice(0,40)}:{}),...(variantColour.trim()?{Colour:variantColour.trim().slice(0,40)}:{})},p_price_override:price,p_inventory:stock});if(rpcError)throw rpcError;if(data?.success===false)throw new Error(data.error||'Variant could not be saved.');resetVariant();setNotice('Variant saved as a draft. Publish it separately when ready.');const {data:rows,error}=await supabase.from('seller_store_product_variants').select('id,sku,option_values,price_override,inventory,status').eq('store_id',store.id).eq('product_id',selectedProduct.id).order('created_at',{ascending:false});if(error)throw error;setVariants((rows||[]) as ProductVariant[]);}catch(cause){setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}}
 async function saveStockAlert(event:FormEvent){event.preventDefault();if(!supabase||!store||!selectedProduct||busy||!canEdit)return;const threshold=Number(stockThreshold);if(!Number.isInteger(threshold)||threshold<0||threshold>100000000){setError('Enter a whole-number low-stock threshold.');return;}setBusy(true);setError('');setNotice('');try{const {data,error}=await supabase.rpc('save_seller_stock_alert_setting',{p_store_id:store.id,p_product_id:selectedProduct.id,p_variant_id:null,p_threshold:threshold,p_enabled:stockAlertEnabled});if(error)throw error;if(data?.success===false)throw new Error(data.error||'Stock alert setting could not be saved.');setNotice('Low-stock threshold saved.');const {data:alerts}=await supabase.rpc('get_my_seller_low_stock_alerts',{p_store_id:store.id});setLowStockAlerts((alerts||[]) as typeof lowStockAlerts);}catch(cause){setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}}
 async function adjustVariantStock(event:FormEvent){event.preventDefault();if(!supabase||!store||!selectedProduct||busy||!canEdit||!stockVariantId)return;const delta=Number(stockVariantDelta);if(!Number.isInteger(delta)||delta===0||Math.abs(delta)>100000){setError('Enter a non-zero whole-number SKU stock adjustment.');return;}setBusy(true);setError('');setNotice('');try{const {data,error}=await supabase.rpc('adjust_seller_store_variant_inventory',{p_store_id:store.id,p_product_id:selectedProduct.id,p_variant_id:stockVariantId,p_delta:delta,p_reason:stockVariantReason,p_note:null});if(error)throw error;if(data?.success===false)throw new Error(data.error||'SKU stock adjustment failed.');setStockVariantDelta('');setNotice('SKU stock updated: '+data.previous_quantity+' → '+data.new_quantity+'.');const {data:rows,error:readError}=await supabase.from('seller_store_product_variants').select('id,sku,option_values,price_override,inventory,status').eq('store_id',store.id).eq('product_id',selectedProduct.id).order('created_at',{ascending:false});if(readError)throw readError;setVariants((rows||[]) as ProductVariant[]);}catch(cause){setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}}
 async function publishVariant(item:ProductVariant,publish=true){if(!supabase||!store||!selectedProduct||busy||!canPublish)return;setBusy(true);setError('');setNotice('');try{const {error}=await supabase.rpc('publish_seller_store_product_variant',{p_store_id:store.id,p_product_id:selectedProduct.id,p_variant_id:item.id,p_publish:publish});if(error)throw error;setNotice(publish?'Variant published.':'Variant returned to draft.');const {data}=await supabase.from('seller_store_product_variants').select('id,sku,option_values,price_override,inventory,status').eq('store_id',store.id).eq('product_id',selectedProduct.id).order('created_at',{ascending:false});setVariants((data||[]) as ProductVariant[]);}catch(cause){setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}}
 async function adjustStock(event:FormEvent){event.preventDefault();if(!supabase||!store||!selectedProduct||busy||!canEdit)return;const delta=Number(stockDelta);if(!Number.isInteger(delta)||delta===0||Math.abs(delta)>100000){setError('Enter a non-zero whole-number adjustment up to 100,000 units.');return;}setBusy(true);setError('');setNotice('');try{const {data,error:rpcError}=await supabase.rpc('adjust_seller_store_product_inventory',{p_store_id:store.id,p_product_id:selectedProduct.id,p_delta:delta,p_reason:stockReason,p_note:stockNote.trim()||null});if(rpcError)throw rpcError;if(data?.success===false)throw new Error(data.error||'Stock adjustment failed.');setStockDelta('');setStockNote('');setNotice('Stock updated. Previous: '+data.previous_quantity+' · Current: '+data.new_quantity+'.');await load();}catch(cause){setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setBusy(false);}}
 if(loading)return <main className="content-section"><p>Loading seller catalogue…</p></main>;
 if(!store)return <main className="content-section"><p className="notice" role="alert">{error||'Store unavailable.'}</p><Link to="/seller-dashboard">Back to stores</Link></main>;
 return <main className="content-section" style={{maxWidth:1180,margin:'0 auto',color:'#24151b'}}>
  <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',alignItems:'center'}}>
   <div><span className="eyebrow">MÉZORIA / SELLER CATALOGUE</span><h1 style={{margin:'8px 0'}}>{store.name} products</h1><p style={{margin:0}}>Drafts and public products for this store only.</p></div>
   <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><Link className="small-button" to="/seller-dashboard">Back to stores</Link><Link className="small-button" to={`/seller-dashboard/${store.id}/editor`}>Storefront editor</Link></div>
  </div>
  {error&&<p className="notice" role="alert">{error}</p>}{notice&&<p className="notice" role="status" aria-live="polite">{notice}</p>}

  <section style={{marginTop:22,background:'#fffaf4',border:'1px solid rgba(75,16,36,.12)',borderRadius:18,padding:18}}>
   <div style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap',alignItems:'center'}}><div><span className="eyebrow">COLLECTIONS</span><h2 style={{margin:'6px 0'}}>Organise your products</h2><small>{collections.length} collections · assign products and publish separately</small></div><button type="button" className="small-button" onClick={newCollection} disabled={!canEdit}>+ New collection</button></div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,260px),1fr))',gap:14,marginTop:14}}>
    <div style={{display:'grid',gap:8,alignContent:'start'}}>{collections.length?collections.map(item=><button type="button" key={item.id} onClick={()=>chooseCollection(item)} aria-pressed={collectionId===item.id} style={{textAlign:'left',padding:12,borderRadius:12,border:collectionId===item.id?'2px solid #4B1024':'1px solid rgba(75,16,36,.15)',background:'#fff',color:'#24151b'}}><strong>{item.title}</strong><small style={{display:'block'}}>{item.status} · {item.product_ids.length} selected products</small></button>):<p>No collections yet. Create one to group products.</p>}</div>
    <form onSubmit={saveCollection} style={{display:'grid',gap:9}}>
     <strong>{collectionId?'Edit collection':'New collection'}</strong>
     <label>Collection name<input required minLength={2} maxLength={80} value={collectionTitle} onChange={e=>{setCollectionTitle(e.target.value);if(!collectionSlug)setCollectionSlug(slugify(e.target.value));}}/></label>
     <label>Collection URL<input required minLength={3} maxLength={80} value={collectionSlug} onChange={e=>setCollectionSlug(slugify(e.target.value))}/></label>
     <label>Description<textarea rows={2} maxLength={1000} value={collectionDescription} onChange={e=>setCollectionDescription(e.target.value)}/></label>
     <fieldset style={{border:'1px solid rgba(75,16,36,.15)',borderRadius:12,padding:10}}><legend>Products in this collection</legend>
      {products.filter(p=>p.status!=='archived').map(product=><label key={product.id} style={{display:'flex',gap:8,alignItems:'center',padding:'4px 0'}}><input type="checkbox" checked={collectionProductIds.includes(product.id)} onChange={e=>setCollectionProductIds(ids=>e.target.checked?[...ids,product.id]:ids.filter(id=>id!==product.id))}/><span>{product.draft_data.title} <small>({product.status})</small></span></label>)}
      {!products.some(p=>p.status!=='archived')&&<small>Create a product draft first.</small>}
     </fieldset>
     <button className="pill-button" type="submit" disabled={busy||!canEdit}>{busy?'Saving…':'Save collection draft'}</button>
     {collectionId&&collections.find(item=>item.id===collectionId)?.status!=='archived'&&<button className="small-button" type="button" disabled={busy||!canPublish||store.status!=='published'} onClick={()=>{const item=collections.find(row=>row.id===collectionId);if(item)void publishCollection(item);}}>Publish collection</button>}
     {collectionId&&<small>Public snapshot includes only products that are already published.</small>}
    </form>
   </div>
  </section>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,320px),1fr))',gap:18,alignItems:'start',marginTop:20}}>
   <aside style={{background:'#fffaf4',border:'1px solid rgba(75,16,36,.12)',borderRadius:18,padding:18}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center'}}><div><h2 style={{fontSize:22}}>Products ({visibleProducts.length}/{products.length})</h2><small>Search and filter your catalogue</small></div><button className="small-button" type="button" onClick={newProduct} disabled={!canEdit}>+ New</button></div>
    <div style={{display:'grid',gap:9,marginTop:12}}>
     <label style={{display:'grid',gap:5}}>Search products<input type="search" value={productSearch} onChange={event=>setProductSearch(event.target.value)} placeholder="Search title, URL or description"/></label>
     <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(120px,1fr))',gap:8}}>
      <label style={{display:'grid',gap:5}}>Status<select value={productStatus} onChange={event=>setProductStatus(event.target.value)}><option value="all">All</option><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
      <label style={{display:'grid',gap:5}}>Sort<select value={productSort} onChange={event=>setProductSort(event.target.value)}><option value="updated">Recently updated</option><option value="title">Title A–Z</option><option value="price-low">Price low–high</option><option value="price-high">Price high–low</option></select></label>
     </div>
    </div>
    {visibleProducts.length?visibleProducts.map(product=><button key={product.id} type="button" onClick={()=>choose(product)} aria-pressed={selected===product.id} style={{display:'block',width:'100%',textAlign:'left',padding:12,marginTop:8,borderRadius:12,border:selected===product.id?'2px solid #4B1024':'1px solid rgba(75,16,36,.12)',background:selected===product.id?'#f5ebdd':'#fff',color:'#24151b'}}>
     <strong>{product.draft_data.title}</strong><br/><small>{product.status} · {product.draft_data.currency} {product.draft_data.price}</small>
     {product.published_data&&<small style={{display:'block',color:'#47704b'}}>Public version available</small>}
    </button>):<div><p>{products.length?'No products match these filters.':'No products yet. Create your first product draft.'}</p>{products.length>0&&<button type="button" className="small-button" onClick={()=>{setProductSearch('');setProductStatus('all');}}>Clear filters</button>}</div>}
    <small style={{display:'block',marginTop:14}}>Maximum 250 products loaded in this view.</small>
   </aside>
   <section style={{background:'#fffaf4',border:'1px solid rgba(75,16,36,.12)',borderRadius:18,padding:20}}>
    <span className="eyebrow">{selectedProduct?'EDIT PRODUCT DRAFT':'NEW PRODUCT'}</span><h2>{selectedProduct?.draft_data.title||'Product details'}</h2>
    <form onSubmit={save} style={{display:'grid',gap:12}}>
     <label>Product title<input required minLength={2} maxLength={120} value={form.title} onChange={e=>setForm(current=>({...current,title:e.target.value,slug:selected?current.slug:slugify(e.target.value),sku:current.sku||makeSellerSku(e.target.value)}))}/></label>
     <label>Product URL<input required minLength={3} maxLength={80} value={form.slug} onChange={e=>setForm(current=>({...current,slug:slugify(e.target.value)}))}/></label>
     <label>Product SKU<div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><input required maxLength={64} value={form.sku} onChange={e=>setForm(current=>({...current,sku:e.target.value.toUpperCase()}))} placeholder="MEZ-PRODUCT-001"/><button type="button" className="small-button" onClick={()=>setForm(current=>({...current,sku:makeSellerSku(current.title)}))}>Generate SKU</button></div><small>Unique store SKU. You can edit it manually; changing it does not alter existing order records.</small></label>
     <label>Description<textarea rows={5} maxLength={5000} value={form.description} onChange={e=>setForm(current=>({...current,description:e.target.value}))}/></label>
     <section style={{border:'1px solid rgba(75,16,36,.15)',borderRadius:12,padding:12,display:'grid',gap:10}}>
      <div><h3 style={{margin:'0 0 4px'}}>Product image gallery</h3><small>Up to 8 JPG, PNG or WebP images · 2 MB max each. Create and save the product draft first, then upload its photos. Uploaded files are public assets by URL; never upload private or personal images. Draft photos appear on the storefront only after publication.</small></div>
      {!selectedProduct?<p role="status">Save this product draft to enable secure store-scoped image uploads.</p>:<>
       <label>Upload product images<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy||!canEdit||(form.image_paths||[]).length>=8} onChange={event=>{void uploadProductImages(event.currentTarget.files);event.currentTarget.value='';}}/></label>
       {(form.image_paths||[]).length>0?<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(110px,1fr))',gap:9}}>
        {(form.image_paths||[]).map((path,index)=>{const prefix=store.id+'/products/'+selectedProduct.id+'/';const valid=path.startsWith(prefix)&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp)$/.test(path.slice(prefix.length));const url=valid?supabase?.storage.from('seller-store-assets').getPublicUrl(path).data.publicUrl||'':'';return <figure key={path} style={{margin:0,border:'1px solid rgba(75,16,36,.14)',borderRadius:10,padding:7}}>
         {url?<img src={url} alt={'Product image '+(index+1)} loading="lazy" decoding="async" referrerPolicy="no-referrer" style={{width:'100%',height:112,objectFit:'cover',borderRadius:7}}/>:<div role="img" aria-label="Invalid product image path" style={{height:112,display:'grid',placeItems:'center'}}>Image unavailable</div>}
         <figcaption style={{fontSize:11,marginTop:6}}>Image {index+1}{index===0?' · Cover':''}</figcaption>
         <div style={{display:'flex',gap:4,flexWrap:'wrap',marginTop:5}}>
          <button type="button" className="small-button" disabled={busy||index===0} onClick={()=>moveProductImage(index,-1)} aria-label={'Move image '+(index+1)+' earlier'}>←</button>
          <button type="button" className="small-button" disabled={busy||index===(form.image_paths||[]).length-1} onClick={()=>moveProductImage(index,1)} aria-label={'Move image '+(index+1)+' later'}>→</button>
          <button type="button" className="small-button" disabled={busy} onClick={()=>removeProductImage(index)} aria-label={'Remove image '+(index+1)+' from draft'}>Remove</button>
         </div>
        </figure>;})}
       </div>:<p>No product images added yet.</p>}
       <small>Removing an image removes it from this draft only. Existing published snapshots keep their image files so a live storefront never loses photos unexpectedly.</small>
       <button type="button" className="small-button" disabled={busy||!canEdit} onClick={()=>void save()}>Save gallery changes with product draft</button>
      </>}
     </section>
     <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:10}}>
      <label>Price<input required type="number" min="0.01" max="999999999.99" step="0.01" value={form.price} onChange={e=>setForm(current=>({...current,price:e.target.value}))}/></label>
      <label>Currency<select value={form.currency} onChange={e=>setForm(current=>({...current,currency:e.target.value as 'PKR'|'USD'}))}><option value="PKR">PKR</option><option value="USD">USD</option></select></label>
      <label>Type<select value={form.product_type} onChange={e=>setForm(current=>({...current,product_type:e.target.value as 'digital'|'physical'}))}><option value="digital">Digital</option><option value="physical">Physical</option></select></label>
     </div>
     <label>Inventory quantity (leave blank if not tracked)<input type="number" min="0" max="999999999" step="1" value={form.inventory??''} onChange={e=>setForm(current=>({...current,inventory:e.target.value===''?null:Number(e.target.value)}))}/></label>
     <button type="submit" className="pill-button" disabled={busy||!canEdit}>{busy?'Saving…':'Save product draft'}</button>
    </form>
    {selectedProduct&&<div style={{borderTop:'1px solid rgba(75,16,36,.15)',marginTop:18,paddingTop:16}}>
     <p><strong>Status:</strong> {selectedProduct.status} · <strong>Last updated:</strong> {new Date(selectedProduct.updated_at).toLocaleString()}</p>
     {selectedProduct.published_data&&<p><strong>Published title:</strong> {selectedProduct.published_data.title} · {selectedProduct.published_data.currency} {selectedProduct.published_data.price}</p>}
     {selectedProduct.draft_data.product_type==='physical'&&<section style={{border:'1px solid rgba(75,16,36,.15)',borderRadius:12,padding:12,marginTop:14}}><h3 style={{marginTop:0}}>Low-stock alert settings</h3><p>Set the stock level that should trigger a warning for this product.</p><form onSubmit={saveStockAlert} style={{display:'flex',gap:10,alignItems:'end',flexWrap:'wrap'}}><label>Alert when stock reaches<input type="number" min="0" max="100000000" step="1" required value={stockThreshold} onChange={e=>setStockThreshold(e.target.value)}/></label><label style={{display:'flex',gap:8,alignItems:'center'}}><input type="checkbox" checked={stockAlertEnabled} onChange={e=>setStockAlertEnabled(e.target.checked)}/> Enable alert</label><button className="small-button" type="submit" disabled={busy||!canEdit}>Save alert threshold</button></form><p><strong>Current low-stock alerts:</strong> {lowStockAlerts.length}</p>{lowStockAlerts.filter(alert=>alert.product_id===selectedProduct.id).map(alert=><p key={alert.variant_id||alert.product_id} role="status">⚠ {alert.sku?alert.sku+' · ':''}{alert.available_stock} units remaining (threshold {alert.low_stock_threshold}).</p>)}</section>}
     {selectedProduct.draft_data.product_type==='physical'&&selectedProduct.draft_data.inventory!==null&&<section style={{border:'1px solid rgba(75,16,36,.15)',borderRadius:12,padding:12,marginTop:14}}>
      <h3 style={{marginTop:0}}>Stock adjustment</h3><p>Current tracked stock: <strong>{selectedProduct.draft_data.inventory}</strong> units. Changes update live stock without publishing other draft edits.</p>
      <form onSubmit={adjustStock} style={{display:'grid',gap:9}}>
       <label>Quantity change (+ add / − remove)<input type="number" step="1" min="-100000" max="100000" required value={stockDelta} onChange={event=>setStockDelta(event.target.value)} placeholder="e.g. 15 or -2"/></label>
       <label>Reason<select value={stockReason} onChange={event=>setStockReason(event.target.value)}><option value="restock">Restock</option><option value="damage">Damaged / lost</option><option value="stocktake">Stocktake correction</option><option value="return">Customer return</option><option value="correction">Other correction</option></select></label>
       <label>Note (optional)<input maxLength={300} value={stockNote} onChange={event=>setStockNote(event.target.value)} placeholder="Short internal note"/></label>
       <button type="submit" className="small-button" disabled={busy||!canEdit}>Save stock adjustment</button>
      </form>
      <h4>Recent stock history</h4>{stockHistory.length===0?<small>No stock adjustments recorded yet.</small>:<div style={{overflowX:'auto'}}><table style={{width:'100%',textAlign:'left',borderCollapse:'collapse'}}><thead><tr><th>Date</th><th>Change</th><th>Before → after</th><th>Reason</th></tr></thead><tbody>{stockHistory.map(item=><tr key={item.id}><td>{new Date(item.created_at).toLocaleDateString()}</td><td>{item.quantity_change>0?'+':''}{item.quantity_change}</td><td>{item.previous_quantity} → {item.new_quantity}</td><td>{item.reason.replaceAll('_',' ')}</td></tr>)}</tbody></table></div>}
     </section>}
     {selectedProduct.draft_data.product_type==='physical'&&<section style={{border:'1px solid rgba(75,16,36,.15)',borderRadius:12,padding:12,marginTop:14}}>
      <h3 style={{marginTop:0}}>Product variants & SKUs</h3><p>Manage sizes, colours, variant-specific prices and stock independently.</p>
      <form onSubmit={saveVariant} style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,180px),1fr))',gap:9}}>
       <label>Variant SKU<div style={{display:'flex',gap:6,flexWrap:'wrap'}}><input required maxLength={64} value={variantSku} onChange={e=>setVariantSku(e.target.value.toUpperCase())} placeholder="TEE-BLK-M"/><button type="button" className="small-button" onClick={()=>setVariantSku(makeSellerSku(selectedProduct.draft_data.title,{Size:variantSize,Colour:variantColour}))}>Generate</button></div></label>
       <label>Size<input maxLength={40} value={variantSize} onChange={e=>setVariantSize(e.target.value)} placeholder="M / XL"/></label>
       <label>Colour<input maxLength={40} value={variantColour} onChange={e=>setVariantColour(e.target.value)} placeholder="Black"/></label>
       <label>Price override (optional)<input type="number" min="0.01" step="0.01" value={variantPrice} onChange={e=>setVariantPrice(e.target.value)} placeholder="Use base product price"/></label>
       <label>Variant stock<input type="number" min="0" max="100000000" step="1" required value={variantInventory} disabled={Boolean(variantEditing)} onChange={e=>setVariantInventory(e.target.value)}/>{variantEditing&&<small>Stock is locked while editing. Use the stock adjustment journal below to change inventory.</small>}</label>
       <div style={{display:'flex',gap:8,alignItems:'end'}}><button className="small-button" type="submit" disabled={busy||!canEdit}>{variantEditing?'Update variant':'Add variant'}</button>{variantEditing&&<button className="small-button" type="button" onClick={resetVariant}>Cancel</button>}</div>
      </form>
      {variants.length===0?<p>No variants created yet.</p>:<div style={{overflowX:'auto',marginTop:12}}><table style={{width:'100%',textAlign:'left',borderCollapse:'collapse'}}><thead><tr><th>SKU</th><th>Options</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead><tbody>{variants.map(item=><tr key={item.id}><td>{item.sku}</td><td>{Object.entries(item.option_values||{}).map(([k,v])=>k+': '+v).join(' · ')}</td><td>{item.price_override??'Base price'}</td><td>{item.inventory}</td><td>{item.status}</td><td><button type="button" className="small-button" onClick={()=>editVariant(item)} disabled={!canEdit||busy}>Edit</button>{item.status!=='archived'&&canPublish&&<button type="button" className="small-button" onClick={()=>void publishVariant(item,item.status!=='published')} disabled={busy||store.status!=='published'}>{item.status==='published'?'Unpublish':'Publish'}</button>}</td></tr>)}</tbody></table></div>}
      {variants.some(item=>item.status!=='archived')&&<form onSubmit={adjustVariantStock} style={{display:'flex',gap:9,alignItems:'end',flexWrap:'wrap',marginTop:14,paddingTop:12,borderTop:'1px solid rgba(75,16,36,.12)'}}>
       <label>Adjust SKU<select required value={stockVariantId} onChange={e=>setStockVariantId(e.target.value)}><option value="">Choose SKU</option>{variants.filter(item=>item.status!=='archived').map(item=><option key={item.id} value={item.id}>{item.sku} · {Object.values(item.option_values||{}).join(' / ')} · stock {item.inventory}</option>)}</select></label>
       <label>Quantity change<input type="number" required step="1" min="-100000" max="100000" value={stockVariantDelta} onChange={e=>setStockVariantDelta(e.target.value)} placeholder="+10 or -2"/></label>
       <label>Reason<select value={stockVariantReason} onChange={e=>setStockVariantReason(e.target.value)}><option value="restock">Restock</option><option value="damage">Damaged / lost</option><option value="stocktake">Stocktake</option><option value="return">Return</option><option value="correction">Correction</option></select></label>
       <button className="small-button" type="submit" disabled={busy||!canEdit}>Adjust SKU stock</button>
      </form>}
     </section>}
     {selectedProduct.draft_data.product_type==='digital'&&<p role="status"><small>Digital products can be saved as drafts. Publishing and checkout stay disabled until private-file delivery and secure buyer downloads are ready.</small></p>}
     {selectedProduct.status!=='archived'&&<button type="button" className="small-button" disabled={busy||!canPublish||store.status!=='published'||selectedProduct.draft_data.product_type==='digital'} onClick={()=>void publish(selectedProduct)}>Publish saved version</button>}
     {(!canPublish||store.status!=='published')&&<small style={{display:'block',marginTop:8}}>Publishing requires an approved store and owner/manager access.</small>}
    </div>}
   </section>
  </div>
  <p style={{marginTop:18}}><small>Seller products are stored separately from MÉZORIA's first-party shop. This initial catalogue does not yet process checkout, digital delivery, shipping, taxes, refunds or seller payouts.</small></p>
 </main>;
}
