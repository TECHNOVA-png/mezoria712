import {supabase} from '../config/supabase';
import type {Product,ProductCategory} from '../types';
export async function getPublishedProducts():Promise<{products:Product[];categories:ProductCategory[];error:string|null}>{
 if(!supabase)return {products:[],categories:[],error:'Supabase is not configured. Add the VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY values to .env.local.'};
 const [p,c]=await Promise.all([supabase.from('products').select('id,title,slug,short_description,description,price,sale_price,currency,image_url,status,product_type,download_object_path,category_id,is_featured,track_inventory,stock_quantity,low_stock_threshold,created_at').eq('status','published').order('created_at',{ascending:false}),supabase.from('categories').select('id,name').eq('is_active',true).order('name')]);
 if(p.error)return {products:[],categories:c.data??[],error:p.error.message};
 const rows=(p.data??[]) as Product[];
 const physicalIds=rows.filter((product)=>product.product_type==='physical'&&product.track_inventory).map((product)=>product.id);
 let stockError:string|null=null;
 const variantTotals=new Map<string,number>();
 const variantProducts=new Set<string>();
 if(physicalIds.length){
  const {data:variantRows,error:variantError}=await supabase.from('product_variants').select('product_id,stock_quantity').in('product_id',physicalIds).eq('is_active',true);
  if(variantError)stockError=variantError.message;
  else for(const variant of variantRows??[]){variantProducts.add(variant.product_id);variantTotals.set(variant.product_id,(variantTotals.get(variant.product_id)||0)+Number(variant.stock_quantity||0));}
 }
 const products=rows.map((product)=>variantProducts.has(product.id)?{...product,has_active_variants:true,variant_stock_available:variantTotals.get(product.id)||0}:product);
 return {products,categories:c.data??[],error:stockError||c.error?.message||null};
}
export async function getPublishedProductBySlug(slug:string):Promise<{product:Product|null;error:string|null}>{if(!supabase)return {product:null,error:'Supabase is not configured.'};const {data,error}=await supabase.from('products').select('*').eq('slug',slug).eq('status','published').maybeSingle();return {product:(data as Product|null)??null,error:error?.message??null}}
