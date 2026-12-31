import {supabase} from '../config/supabase';
import type {Product,ProductCategory} from '../types';
export async function getPublishedProducts():Promise<{products:Product[];categories:ProductCategory[];error:string|null}>{
 if(!supabase)return {products:[],categories:[],error:'Supabase is not configured. Add the VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY values to .env.local.'};
 const [p,c]=await Promise.all([supabase.from('public_products').select('id,title,slug,short_description,description,price,sale_price,currency,image_url,status,product_type,download_object_path,category_id,is_featured,is_bestseller,is_new,label,track_inventory,stock_quantity,low_stock_threshold,created_at').eq('status','published').order('created_at',{ascending:false}),supabase.from('categories').select('id,name').eq('is_active',true).order('name')]);
 if(p.error)return {products:[],categories:c.data??[],error:p.error.message};
 const rows=(p.data??[]) as Product[];
 const physicalIds=rows.filter((product)=>product.product_type==='physical'&&product.track_inventory).map((product)=>product.id);
 let stockError:string|null=null;
 const variantSummaries=new Map<string,{hasVariants:boolean;availableStock:number}>();
 if(physicalIds.length){
  // The public summary RPC intentionally caps each request at 100 IDs.
  // Chunk the catalogue so larger stores never silently fall back to stale base stock.
  for(let offset=0;offset<physicalIds.length;offset+=100){
   const batch=physicalIds.slice(offset,offset+100);
   const {data:summaryRows,error:summaryError}=await supabase.rpc('get_public_product_variant_stock',{p_product_ids:batch});
   if(summaryError){
    stockError=stockError||summaryError.message;
    // Fail closed for this batch until its variant inventory can be verified.
    for(const id of batch)variantSummaries.set(id,{hasVariants:true,availableStock:0});
    continue;
   }
   const returned=new Set<string>();
   for(const summary of summaryRows??[]){
    returned.add(summary.product_id);
    variantSummaries.set(summary.product_id,{hasVariants:Boolean(summary.has_variants),availableStock:Number(summary.available_stock??0)});
   }
   // Missing rows are unexpected for published physical IDs; don't trust base stock.
   for(const id of batch)if(!returned.has(id))variantSummaries.set(id,{hasVariants:true,availableStock:0});
  }
 }
 const products=rows.map((product)=>{
  const summary=variantSummaries.get(product.id);
  return summary?.hasVariants?{...product,has_variant_definitions:true,variant_stock_available:summary.availableStock}:product;
 });
 return {products,categories:c.data??[],error:stockError||c.error?.message||null};
}
export async function getPublishedProductBySlug(slug:string):Promise<{product:Product|null;error:string|null}>{if(!supabase)return {product:null,error:'Supabase is not configured.'};const client=supabase;const bySlug=await client.from('public_products').select('*').eq('slug',slug).eq('status','published').maybeSingle();if(bySlug.error)return {product:null,error:bySlug.error.message};if(bySlug.data)return {product:bySlug.data as Product,error:null};if(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(slug)){const byId=await client.from('public_products').select('*').eq('id',slug).eq('status','published').maybeSingle();return {product:(byId.data as Product|null)??null,error:byId.error?.message??null}}return {product:null,error:null}}
