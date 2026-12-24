import {supabase} from '../config/supabase';
import type {Product,ProductCategory} from '../types';
export async function getPublishedProducts():Promise<{products:Product[];categories:ProductCategory[];error:string|null}>{
 if(!supabase)return {products:[],categories:[],error:'Supabase is not configured. Add the VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY values to .env.local.'};
 const [p,c]=await Promise.all([supabase.from('products').select('id,title,slug,short_description,description,price,sale_price,currency,image_url,status,product_type,download_object_path,category_id,is_featured,track_inventory,stock_quantity,low_stock_threshold,created_at').eq('status','published').order('created_at',{ascending:false}),supabase.from('categories').select('id,name').eq('is_active',true).order('name')]);
 if(p.error)return {products:[],categories:c.data??[],error:p.error.message};return {products:(p.data??[]) as Product[],categories:(c.data??[]) as ProductCategory[],error:c.error?.message??null};
}
export async function getPublishedProductBySlug(slug:string):Promise<{product:Product|null;error:string|null}>{if(!supabase)return {product:null,error:'Supabase is not configured.'};const {data,error}=await supabase.from('products').select('*').eq('slug',slug).eq('status','published').maybeSingle();return {product:(data as Product|null)??null,error:error?.message??null}}
