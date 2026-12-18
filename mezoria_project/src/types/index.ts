export type Product = { id:string; title:string; slug:string; short_description:string|null; description:string|null; price:number|null; sale_price:number|null; currency:string; image_url:string|null; status:string; product_type:string; download_object_path:string|null; category_id:string|null; is_featured:boolean };
export type ProductCategory = {id:string;name:string};
