import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type SectionKind = 'hero' | 'text' | 'products' | 'banner';
type StoreSection = { id: string; kind: SectionKind; layout?: 'standard'|'about'|'faq'|'contact'; title: string; body: string; imageUrl?: string };
type StoreNavItem = { id: string; label: string; target: string };
type StoreSeo = { title: string; description: string };
type StorefrontConfig = { version: 1; theme: { accent: string; background: string; text: string }; sections: StoreSection[]; navigation?: StoreNavItem[]; seo?: StoreSeo; brand?: { logoUrl?: string; tagline?: string } };
type StoreRecord = { id: string; name: string; slug: string; status: string };
type StorefrontVersion = { id: string; version_number: number; created_at: string };
type MarketplaceTheme = { id: string; slug: string; title: string; description: string; category: string; current_version_id: string|null };
type ThemeInstallHistory = {id:string;theme_id:string|null;theme_version_id:string|null;theme_title:string;version_label:string;action:'installed'|'updated'|'removed';created_at:string};
type MarketplaceThemeVersion = { id: string; theme_id: string; version: string; changelog: string; compatibility_min: number; compatibility_max: number; status: string; created_at?: string; manifest: Record<string, unknown> };
type StoreCustomPage={id:string;slug:string;title:string;meta_description:string;content:{sections:{title:string;body:string}[]};status:string;sort_order:number};
const initialConfig: StorefrontConfig = {
  version: 1, theme: { accent: '#4B1024', background: '#F5EBDD', text: '#10090D' },
  brand: { logoUrl: '', tagline: '' },
  seo: { title: '', description: '' },
  navigation: [{ id: 'nav-home', label: 'Home', target: 'hero-1' }, { id: 'nav-collection', label: 'Collection', target: 'collection-1' }],
  sections: [
    { id: 'hero-1', kind: 'hero', title: 'A store with your point of view.', body: 'Introduce your brand and the products you care about.' },
    { id: 'story-1', kind: 'text', title: 'Designed with intention', body: 'Tell visitors what makes your collection different.' },
    { id: 'collection-1', kind: 'products', title: 'Featured collection', body: 'Your selected products will appear here.' },
  ],
};
const kinds: SectionKind[] = ['hero','text','products','banner'];
const themePresets = [
  {id:'mezoria-burgundy',name:'MÉZORIA Burgundy',accent:'#4B1024',background:'#F5EBDD',text:'#10090D'},
  {id:'soft-neutral',name:'Soft Neutral',accent:'#76675C',background:'#F7F3EE',text:'#28231F'},
  {id:'forest-editorial',name:'Forest Editorial',accent:'#34483E',background:'#F1F0E8',text:'#17251E'},
  {id:'midnight',name:'Midnight',accent:'#C5A477',background:'#151216',text:'#F5EBDD'},
  {id:'clean-monochrome',name:'Clean Monochrome',accent:'#252525',background:'#FFFFFF',text:'#171717'},
];

const colour = (value: string) => /^#[0-9a-fA-F]{6}$/.test(value);

export function SellerStorefrontEditor() {
  const { storeId = '' } = useParams();
  const [store,setStore] = useState<StoreRecord|null>(null);
  const [config,setConfig] = useState<StorefrontConfig>(initialConfig);
  const [selected,setSelected] = useState('hero-1');
  const [role,setRole] = useState('');
  const [publishedAt,setPublishedAt] = useState<string|null>(null);
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [previewMode,setPreviewMode] = useState<'desktop'|'tablet'|'mobile'>('desktop');
  const [versions,setVersions] = useState<StorefrontVersion[]>([]);
  const [historyError,setHistoryError] = useState('');
  const [marketplaceThemes,setMarketplaceThemes] = useState<MarketplaceTheme[]>([]);
  const [marketplaceVersions,setMarketplaceVersions] = useState<MarketplaceThemeVersion[]>([]);
  const [activeTheme,setActiveTheme] = useState<{theme_id:string;theme_version_id:string;installed_at:string}|null>(null);
  const [themeError,setThemeError] = useState('');
  const [previewThemeVersionId,setPreviewThemeVersionId] = useState<string|null>(null);
  const [themeHistory,setThemeHistory] = useState<ThemeInstallHistory[]>([]);
  const [themeHistoryError,setThemeHistoryError] = useState('');
  const [reviewRating,setReviewRating]=useState(5);
  const [reviewTitle,setReviewTitle]=useState('');
  const [reviewBody,setReviewBody]=useState('');
  const [reviewNotice,setReviewNotice]=useState('');
  const [reviewBusy,setReviewBusy]=useState(false);
  const [customPages,setCustomPages]=useState<StoreCustomPage[]>([]);const [newPageTitle,setNewPageTitle]=useState('');const [newPageSlug,setNewPageSlug]=useState('');const [newPageDescription,setNewPageDescription]=useState('');const [newPageBody,setNewPageBody]=useState('');const [editingPageId,setEditingPageId]=useState<string|null>(null);const [pageBusy,setPageBusy]=useState(false);const [logoUploadBusy,setLogoUploadBusy]=useState(false);

  const load = useCallback(async () => {
    if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return; }
    if (!storeId) { setError('A store ID is required.'); setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const {data:membership,error:membershipError}=await supabase.from('seller_store_memberships')
        .select('role,is_active').eq('store_id',storeId).eq('is_active',true).maybeSingle();
      if(membershipError) throw membershipError;
      if(!membership) throw new Error('You do not have active access to this store.');
      if(!['owner','manager','designer'].includes(membership.role)) throw new Error('Your store role cannot edit storefront design.');
      const {data:storeData,error:storeError}=await supabase.from('seller_stores')
        .select('id,name,slug,status').eq('id',storeId).maybeSingle();
      if(storeError) throw storeError;
      if(!storeData) throw new Error('Store not found or access is unavailable.');
      if(['suspended','archived'].includes(storeData.status)) throw new Error('This store is not available for editing.');
      const {data:configData,error:configError}=await supabase.from('seller_storefront_configs')
        .select('draft_config,published_at').eq('store_id',storeId).maybeSingle();
      if(configError) throw configError;
      const [{data:themeRows,error:themeRowsError},{data:versionRowsForThemes,error:themeVersionsError},{data:installedTheme,error:installedThemeError}] = await Promise.all([
        supabase.from('marketplace_themes').select('id,slug,title,description,category,current_version_id').eq('status','published').order('title').limit(100),
        supabase.from('marketplace_theme_versions').select('id,theme_id,version,changelog,compatibility_min,compatibility_max,status,created_at,manifest').eq('status','published').order('created_at',{ascending:false}).limit(250),
        supabase.from('seller_store_theme_installs').select('theme_id,theme_version_id,installed_at').eq('store_id',storeId).maybeSingle(),
      ]);
      if(themeRowsError||themeVersionsError||installedThemeError) setThemeError('Theme marketplace is not available yet. Apply the staged theme marketplace migration after review.');
      else {setMarketplaceThemes((themeRows||[]) as MarketplaceTheme[]);setMarketplaceVersions((versionRowsForThemes||[]) as MarketplaceThemeVersion[]);setActiveTheme(installedTheme||null);setThemeError('');}
      const {data:themeHistoryRows,error:themeHistoryLoadError}=await supabase.from('seller_store_theme_install_history')
        .select('id,theme_id,theme_version_id,theme_title,version_label,action,created_at').eq('store_id',storeId).order('created_at',{ascending:false}).limit(20);
      if(themeHistoryLoadError){setThemeHistory([]);setThemeHistoryError('Theme backup history becomes available after the theme history migration is applied.');}
      else{setThemeHistory((themeHistoryRows||[]) as ThemeInstallHistory[]);setThemeHistoryError('');}
      setStore(storeData as StoreRecord);setRole(membership.role);
      const {data:pageRows,error:pageRowsError}=await supabase.from('seller_storefront_pages').select('id,slug,title,meta_description,content,status,sort_order').eq('store_id',storeId).order('sort_order',{ascending:true}).limit(30);if(pageRowsError){setCustomPages([]);}else setCustomPages((pageRows||[]) as StoreCustomPage[]);
      setPublishedAt(configData?.published_at||null);
      const {data:versionRows,error:versionError}=await supabase.from('seller_storefront_versions')
        .select('id,version_number,created_at').eq('store_id',storeId).order('version_number',{ascending:false}).limit(20);
      if(versionError){setVersions([]);setHistoryError('Version history becomes available after the storefront history migration is applied.');}
      else{setVersions((versionRows||[]) as StorefrontVersion[]);setHistoryError('');}
      if(configData?.draft_config){
        const saved=configData.draft_config as StorefrontConfig;
        if(saved.version===1 && saved.theme && colour(saved.theme.accent) && colour(saved.theme.background) && colour(saved.theme.text) && Array.isArray(saved.sections) && saved.sections.length>=1 && saved.sections.length<=40 && saved.sections.every(section=>section && typeof section.id==='string' && kinds.includes(section.kind) && typeof section.title==='string' && typeof section.body==='string' && (section.imageUrl===undefined || (typeof section.imageUrl==='string' && section.imageUrl.length<=2048 && /^https:\/\//i.test(section.imageUrl))))){
          setConfig({...saved,brand:saved.brand&&typeof saved.brand==='object'?{logoUrl:String(saved.brand.logoUrl||''),tagline:String(saved.brand.tagline||'')}:{logoUrl:'',tagline:''},navigation:Array.isArray(saved.navigation)?saved.navigation:[],seo:saved.seo&&typeof saved.seo==='object'?{title:String(saved.seo.title||''),description:String(saved.seo.description||'')}:{title:'',description:''}});setSelected(saved.sections[0]?.id||'');
        }else throw new Error('The saved draft has an unsupported format. Contact MÉZORIA support before editing it.');
      }
    }catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}
    finally{setLoading(false);}
  },[storeId]);

  useEffect(()=>{let active=true;void Promise.resolve().then(()=>{if(active)return load();});return()=>{active=false;};},[load]);
  const active=useMemo(()=>config.sections.find(section=>section.id===selected)||config.sections[0],[config.sections,selected]);
  async function createCustomPage(){if(!supabase||!store||pageBusy)return;const title=newPageTitle.trim(),slug=newPageSlug.trim().toLowerCase(),body=newPageBody.trim();if(title.length<2||title.length>100||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||body.length<1||body.length>3000){setError('Enter a valid page title, URL slug and page content.');return;}setPageBusy(true);setError('');setNotice('');try{const {error}=await supabase.rpc('save_seller_storefront_page',{p_store_id:store.id,p_page_id:editingPageId,p_slug:slug,p_title:title,p_description:newPageDescription.trim(),p_content:{sections:[{id:'page-content',kind:'text',title,body}]},p_sort_order:customPages.length});if(error)throw error;setNewPageTitle('');setNewPageSlug('');setNewPageDescription('');setNewPageBody('');setEditingPageId(null);setNotice('Page saved as draft. Publish it when it is ready.');await load();}catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setPageBusy(false);}}
  function editCustomPage(page:StoreCustomPage){setEditingPageId(page.id);setNewPageTitle(page.title);setNewPageSlug(page.slug);setNewPageDescription(page.meta_description||'');setNewPageBody(page.content?.sections?.[0]?.body||'');setError('');setNotice('Editing '+page.title+'. Saving keeps the page in draft until you publish it again.');window.scrollTo({top:0,behavior:'smooth'});}
  async function publishCustomPage(page:StoreCustomPage,publish:boolean){if(!supabase||!store||pageBusy)return;setPageBusy(true);setError('');try{const {error}=await supabase.rpc('publish_seller_storefront_page',{p_store_id:store.id,p_page_id:page.id,p_publish:publish});if(error)throw error;setNotice(publish?'Custom page published.':'Custom page returned to draft.');await load();}catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setPageBusy(false);}}
  async function archiveCustomPage(page:StoreCustomPage,archive:boolean){if(!supabase||!store||pageBusy)return;setPageBusy(true);setError('');try{const {error}=await supabase.rpc('archive_seller_storefront_page',{p_store_id:store.id,p_page_id:page.id,p_archive:archive});if(error)throw error;setNotice(archive?'Page archived and removed from public navigation.':'Page restored as a draft. Review and publish it when ready.');if(editingPageId===page.id){setEditingPageId(null);setNewPageTitle('');setNewPageSlug('');setNewPageDescription('');setNewPageBody('');}await load();}catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}finally{setPageBusy(false);}}
  async function uploadBrandLogo(file:File){
    if(!supabase||!store||logoUploadBusy)return;
    const allowed=new Set(['image/png','image/jpeg','image/webp']);
    if(!allowed.has(file.type)){setError('Upload a PNG, JPG or WebP logo.');return;}
    if(file.size>2*1024*1024){setError('Logo file must be 2 MB or smaller.');return;}
    setLogoUploadBusy(true);setError('');setNotice('');
    try{
      const extension=file.type==='image/png'?'png':file.type==='image/jpeg'?'jpg':'webp';
      const path=store.id+'/'+crypto.randomUUID()+'.'+extension;
      const {error:uploadError}=await supabase.storage.from('seller-store-assets').upload(path,file,{contentType:file.type,cacheControl:'3600',upsert:false});
      if(uploadError)throw uploadError;
      const {data}=supabase.storage.from('seller-store-assets').getPublicUrl(path);
      if(!data?.publicUrl||!data.publicUrl.startsWith('https://'))throw new Error('Uploaded logo URL could not be generated.');
      setConfig(current=>({...current,brand:{...current.brand,logoUrl:data.publicUrl}}));
      setNotice('Logo uploaded. Save your storefront draft to publish the change.');
    }catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}
    finally{setLogoUploadBusy(false);}
  }
  const canPublish=role==='owner' && store?.status==='published';

  function updateSection(patch:Partial<StoreSection>){
    if(!active)return;
    setConfig(current=>({...current,sections:current.sections.map(section=>section.id===active.id?{...section,...patch}:section)}));
    setNotice('Unsaved changes. Save your draft before leaving.');
  }
  function addSection(kind:SectionKind,layout:StoreSection['layout']='standard'){
    if(config.sections.length>=40){setError('A storefront can contain up to 40 sections.');return;}
    const id=kind+'-'+crypto.randomUUID().slice(0,8);
    const defaults:Record<SectionKind,[string,string]>={hero:['Your brand headline','A short introduction to your store.'],text:['Tell your story','Share more about your brand.'],products:['Featured collection','Your selected products will appear here.'],banner:['A note for your visitors','Add an announcement or offer.']};
    const [defaultTitle,defaultBody]=defaults[kind];
    const templates:Record<'about'|'faq'|'contact',[string,string]>={about:['About the brand','Share your story, values and what makes your products different.'],faq:['Frequently asked questions','What is your delivery time? | Add your answer here.\nHow can I contact you? | Add your answer here.'],contact:['Get in touch','Add your business email, support hours and preferred contact method.']};
    const [title,body]=layout!=='standard'&&layout in templates?templates[layout as keyof typeof templates]:[defaultTitle,defaultBody];
    setConfig(current=>({...current,sections:[...current.sections,{id,kind,title,body,imageUrl:'',layout}]}));setSelected(id);setError('');setNotice('New section added. Save your draft to keep it.');
  }
  function moveSection(index:number,direction:-1|1){
    setConfig(current=>{const next=[...current.sections];const target=index+direction;if(target<0||target>=next.length)return current;[next[index],next[target]]=[next[target],next[index]];return {...current,sections:next};});
    setNotice('Section order changed. Save your draft to keep it.');
  }
  function duplicateSection(){
    if(!active)return;
    if(config.sections.length>=40){setError('A storefront can contain up to 40 sections.');return;}
    const copy={...active,id:active.kind+'-'+crypto.randomUUID().slice(0,8),title:(active.title||'Section')+' (copy)'};
    setConfig(current=>({...current,sections:[...current.sections,copy]}));
    setSelected(copy.id);setNotice('Section duplicated. Save your draft to keep it.');
  }
  function removeSection(){
    if(!active||config.sections.length===1){setError('Keep at least one section in your storefront.');return;}
    const next=config.sections.filter(section=>section.id!==active.id);
    setConfig(current=>({...current,sections:next}));setSelected(next[0].id);setNotice('Section removed. Save your draft to keep it.');
  }
  async function installTheme(theme:MarketplaceTheme,version:MarketplaceThemeVersion){
    if(!supabase||!store||busy)return;
    if(!window.confirm('Install '+theme.title+' version '+version.version+' as this store’s active theme? Your saved storefront content remains available.'))return;
    setBusy(true);setError('');setNotice('');setThemeError('');
    try{
      const {data,error:rpcError}=await supabase.rpc('install_seller_store_theme',{p_store_id:store.id,p_theme_id:theme.id,p_version_id:version.id});
      if(rpcError)throw rpcError;
      if(data?.success===false)throw new Error(data.error||'Theme could not be installed.');
      setActiveTheme({theme_id:theme.id,theme_version_id:version.id,installed_at:new Date().toISOString()});
      setNotice(theme.title+' installed. Review your storefront draft before publishing.');
    }catch{setThemeError('Theme could not be installed. Please try again.');}
    finally{setBusy(false);}
  }
  async function restoreThemeHistory(item:ThemeInstallHistory){
    if(!supabase||!store||busy||!item.theme_version_id)return;
    if(!window.confirm('Restore '+item.theme_title+' version '+item.version_label+' as this store’s active theme? Your storefront draft and published page will remain unchanged.'))return;
    setBusy(true);setThemeError('');setNotice('');
    try{
      const {data,error:rpcError}=await supabase.rpc('restore_seller_store_theme_install',{p_history_id:item.id});
      if(rpcError)throw rpcError;
      if(data?.success===false)throw new Error(data.error||'Theme backup could not be restored.');
      setNotice('Theme installation restored. Review the storefront draft before applying or publishing any layout changes.');
      await load();
    }catch{setThemeError('Theme backup could not be restored. Please try again.');}
    finally{setBusy(false);}
  }

  async function submitThemeReview(){
    if(!supabase||!store||!activeTheme||!['owner','manager'].includes(role)||reviewBusy)return;
    setReviewBusy(true);setReviewNotice('');
    try{
      const {error}=await supabase.rpc('submit_marketplace_theme_review',{p_theme_id:activeTheme.theme_id,p_store_id:store.id,p_rating:reviewRating,p_title:reviewTitle.trim(),p_body:reviewBody.trim()});
      if(error)throw error;
      setReviewTitle('');setReviewBody('');setReviewNotice('Review submitted for moderation. It will appear publicly only after approval.');
    }catch{setReviewNotice('Could not submit your review. Please try again.');}
    finally{setReviewBusy(false);}
  }

  function applyInstalledThemeLayout(){
    if(!activeTheme){setThemeError('Install a theme before applying its layout.');return;}
    const version=marketplaceVersions.find(item=>item.id===activeTheme.theme_version_id);
    const manifest=version?.manifest;
    const rawSections=manifest?.sections;
    if(!manifest||manifest.schema_version!=='1'||!Array.isArray(rawSections)||rawSections.length<1||rawSections.length>40){
      setThemeError('This theme version has an invalid or unsupported layout manifest.');return;
    }
    const nextSections:StoreSection[]=[];
    for(const [index,item] of rawSections.entries()){
      if(!item||typeof item!=='object'){setThemeError('Theme section data is invalid.');return;}
      const row=item as Record<string,unknown>;
      if(!['hero','text','products','banner'].includes(String(row.kind))||typeof row.title!=='string'||!row.title.trim()||row.title.length>100||typeof row.body!=='string'||row.body.length>500){
        setThemeError('Theme section contains unsupported content.');return;
      }
      const imageUrl=typeof row.imageUrl==='string'?row.imageUrl:'';
      if(imageUrl){try{const url=new URL(imageUrl);if(url.protocol!=='https:'||url.username||url.password)throw new Error();}catch{setThemeError('Theme includes an invalid image URL.');return;}}
      nextSections.push({id:String(row.id||'theme-'+index+'-'+crypto.randomUUID().slice(0,6)),kind:row.kind as SectionKind,title:row.title,body:row.body,imageUrl});
    }
    const rawTheme=manifest.theme&&typeof manifest.theme==='object'?manifest.theme as Record<string,unknown>:{};
    const nextTheme={accent:typeof rawTheme.accent==='string'&&colour(rawTheme.accent)?rawTheme.accent:config.theme.accent,background:typeof rawTheme.background==='string'&&colour(rawTheme.background)?rawTheme.background:config.theme.background,text:typeof rawTheme.text==='string'&&colour(rawTheme.text)?rawTheme.text:config.theme.text};
    setConfig(current=>({...current,theme:nextTheme,sections:nextSections,navigation:(current.navigation||[]).filter(item=>nextSections.some(section=>section.id===item.target))}));
    setSelected(nextSections[0]?.id||'');setThemeError('');setNotice('Theme layout applied to your editor draft only. Save draft to keep it; publish when ready.');
  }

  async function removeTheme(){
    if(!supabase||!store||busy||!activeTheme)return;
    if(!window.confirm('Remove the active marketplace theme? Your existing storefront draft will remain unchanged.'))return;
    setBusy(true);setThemeError('');
    try{
      const {data,error:rpcError}=await supabase.rpc('remove_seller_store_theme',{p_store_id:store.id});
      if(rpcError)throw rpcError;
      if(data?.success===false)throw new Error(data.error||'Theme could not be removed.');
      setActiveTheme(null);setNotice('Marketplace theme removed. Your storefront content remains intact.');
    }catch{setThemeError('Theme could not be removed. Please try again.');}
    finally{setBusy(false);}
  }

  async function saveDraft(){
    if(!supabase||!store||busy)return;
    const sectionIds=config.sections.map(section=>section.id);
    if(config.sections.length<1||config.sections.length>40||new Set(sectionIds).size!==sectionIds.length||config.sections.some(section=>!section.id||section.id.length>80||!kinds.includes(section.kind)||!section.title.trim()||section.title.length>100||section.body.length>500||(section.layout!==undefined&&!['standard','about','faq','contact'].includes(section.layout)))){setError('Keep 1–40 uniquely identified sections. Each section needs a valid type, heading and text within the limits.');return;}
    if(!colour(config.theme.accent)||!colour(config.theme.background)||!colour(config.theme.text)){setError('Use valid six-digit hex colours.');return;}
    const nav=config.navigation||[];
    if(nav.length>8||new Set(nav.map(item=>item.id)).size!==nav.length||nav.some(item=>!item.id||item.id.length>80||!item.label.trim()||item.label.length>24||!config.sections.some(section=>section.id===item.target))){setError('Navigation supports up to 8 uniquely identified links. Each label must be 1–24 characters and point to an existing section.');return;}
    if((config.seo?.title||'').length>60||(config.seo?.description||'').length>160){setError('SEO title is limited to 60 characters and description to 160 characters.');return;}
    if((config.brand?.tagline||'').length>120){setError('Brand tagline is limited to 120 characters.');return;}
    const logoUrl=(config.brand?.logoUrl||'').trim();if(logoUrl){try{const parsed=new URL(logoUrl);if(parsed.protocol!=='https:'||parsed.username||parsed.password){setError('Brand logo must use a valid HTTPS URL without embedded credentials.');return;}}catch{setError('Enter a valid HTTPS logo URL or leave it blank.');return;}}
    for(const section of config.sections){
      const image=section.imageUrl?.trim();
      if(image){
        try{const parsed=new URL(image);if(parsed.protocol!=='https:'||parsed.username||parsed.password){setError('Section images must use a valid HTTPS URL without embedded credentials.');return;}}
        catch{setError('Enter a valid HTTPS image URL or leave the field blank.');return;}
      }
    }
    setBusy(true);setError('');setNotice('');
    try{
      const {data,error:rpcError}=await supabase.rpc('save_seller_storefront_draft',{p_store_id:store.id,p_config:config});
      if(rpcError)throw rpcError;if(data?.success===false)throw new Error(data.error||'Draft was not saved.');
      setNotice('Draft saved securely to your MÉZORIA seller account.');
    }catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}
    finally{setBusy(false);}
  }
  async function publish(){
    if(!supabase||!store||busy||!canPublish)return;
    if(!window.confirm('Publish the latest saved storefront draft? Visitors will see the saved version.'))return;
    setBusy(true);setError('');setNotice('');
    try{
      const {data,error:rpcError}=await supabase.rpc('publish_seller_storefront',{p_store_id:store.id});
      if(rpcError)throw rpcError;if(data?.success===false)throw new Error(data.error||'Storefront was not published.');
      setPublishedAt(data.published_at||new Date().toISOString());setNotice('Your saved storefront draft is now published.');
    }catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}
    finally{setBusy(false);}
  }

  async function restoreVersion(version:StorefrontVersion){
    if(!supabase||!store||busy)return;
    if(!window.confirm('Restore version '+version.version_number+' as your current draft? Your published storefront will not change until you publish again.'))return;
    setBusy(true);setError('');setNotice('');
    try{
      const {data,error:rpcError}=await supabase.rpc('restore_seller_storefront_version',{p_store_id:store.id,p_version_id:version.id});
      if(rpcError)throw rpcError;
      if(data?.success===false)throw new Error(data.error||'Version could not be restored.');
      setNotice('Version '+version.version_number+' restored as a draft. Review it, then publish when ready.');
      await load();
    }catch{setError('The requested seller operation could not be completed. Please refresh and try again.');}
    finally{setBusy(false);}
  }

  if(loading)return <main className="content-section"><p>Loading your storefront editor…</p></main>;
  if(!store)return <main className="content-section"><div className="notice" role="alert">{error||'Store not available.'}</div><Link to="/seller-dashboard">Back to seller dashboard</Link></main>;
  return <main className="content-section" style={{maxWidth:1240,margin:'0 auto',color:'#24151b'}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}>
      <div><span className="eyebrow">MÉZORIA / STOREFRONT EDITOR</span><h1 style={{margin:'8px 0'}}> {store.name}</h1><p style={{margin:0}}>/{store.slug} · {store.status.replaceAll('_',' ')}</p></div>
      <Link className="small-button" to="/seller-dashboard">Back to stores</Link>
    </div>
    {error&&<p className="notice" role="alert">{error}</p>}
    {notice&&<p className="notice" role="status" aria-live="polite">{notice}</p>}
    <nav aria-label="Storefront editor actions" style={{position:'sticky',top:10,zIndex:20,display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap',padding:'10px 12px',marginTop:16,border:'1px solid rgba(75,16,36,.16)',borderRadius:14,background:'rgba(255,250,244,.96)',backdropFilter:'blur(12px)',boxShadow:'0 8px 24px rgba(16,9,13,.08)'}}>
      <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap',minWidth:0}}>
        <span style={{fontSize:12,fontWeight:750,color:'#4B1024'}}>EDITOR</span>
        <span style={{fontSize:12,color:'#786970'}}>Draft changes stay private until published.</span>
      </div>
      <div style={{display:'flex',gap:7,alignItems:'center',flexWrap:'wrap'}}>
        <Link className="small-button" to={'/s/'+store.slug} target="_blank" rel="noreferrer">Open storefront ↗</Link>
        <button type="button" className="small-button" onClick={()=>void saveDraft()} disabled={busy}>{busy?'Saving…':'Save draft'}</button>
        <button type="button" className="pill-button" onClick={()=>void publish()} disabled={busy||!canPublish}>Publish</button>
      </div>
    </nav>
    <section style={{marginTop:22,padding:20,border:'1px solid #eadfda',borderRadius:16,background:'#fffaf4'}}>
      <h2 style={{marginTop:0}}>Custom storefront pages</h2><p style={{color:'#786970'}}>Create independent pages such as FAQ, size guide, policies or brand story. Each page has its own public URL and publication status.</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:12}}>
       <label style={{display:'grid',gap:5}}>Page title<input value={newPageTitle} maxLength={100} onChange={e=>setNewPageTitle(e.target.value)} placeholder="Size guide"/></label>
       <label style={{display:'grid',gap:5}}>URL slug<input value={newPageSlug} maxLength={64} onChange={e=>setNewPageSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g,'-'))} placeholder="size-guide"/></label>
       <label style={{display:'grid',gap:5}}>Meta description<input value={newPageDescription} maxLength={160} onChange={e=>setNewPageDescription(e.target.value)} placeholder="Find your perfect fit."/></label>
      </div>
      <label style={{display:'grid',gap:5,marginTop:12}}>Page content<textarea rows={4} maxLength={3000} value={newPageBody} onChange={e=>setNewPageBody(e.target.value)} placeholder="Write useful page information…"/></label>
      <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button type="button" className="pill-button" disabled={pageBusy||!['owner','manager','designer'].includes(role)} onClick={()=>void createCustomPage()}>{pageBusy?'Saving…':editingPageId?'Update page draft':'Save page draft'}</button>{editingPageId&&<button type="button" className="small-button" onClick={()=>{setEditingPageId(null);setNewPageTitle('');setNewPageSlug('');setNewPageDescription('');setNewPageBody('');}}>Cancel edit</button>}</div>
      <div style={{display:'grid',gap:8,marginTop:18}}>{customPages.map(page=><div key={page.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap',padding:'10px 0',borderTop:'1px solid #eadfda',opacity:page.status==='archived'?.68:1}}><div><strong>{page.title}</strong><p style={{margin:'3px 0',color:'#786970',fontSize:13}}>/s/{store.slug}/{page.slug} · {page.status}</p></div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{page.status==='archived'?<button type="button" className="small-button" disabled={pageBusy||!['owner','manager'].includes(role)} onClick={()=>void archiveCustomPage(page,false)}>Restore draft</button>:<><button type="button" className="small-button" disabled={pageBusy} onClick={()=>editCustomPage(page)}>Edit</button>{page.status==='published'?<><Link className="small-button" to={'/s/'+store.slug+'/'+page.slug} target="_blank">View page</Link>{['owner','manager'].includes(role)&&<button type="button" className="small-button" disabled={pageBusy} onClick={()=>void publishCustomPage(page,false)}>Unpublish</button>}</>:<button type="button" className="small-button" disabled={pageBusy||!['owner','manager'].includes(role)} onClick={()=>void publishCustomPage(page,true)}>Publish page</button>}{['owner','manager'].includes(role)&&<button type="button" className="small-button" disabled={pageBusy} onClick={()=>void archiveCustomPage(page,true)}>Archive</button>}</>}</div></div>)}</div>
    </section>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,320px),1fr))',gap:18,alignItems:'start',marginTop:20}}>
      <aside style={{background:'#fffaf4',border:'1px solid rgba(75,16,36,.12)',borderRadius:18,padding:18,display:'grid',gap:12}}>
        <strong>Page sections · {config.sections.length}/40</strong>
        {config.sections.map((section,index)=><div key={section.id} style={{display:'flex',gap:6,alignItems:'center'}}>
          <button type="button" className="small-button" aria-pressed={selected===section.id} onClick={()=>setSelected(section.id)} style={{flex:1,textAlign:'left',background:selected===section.id?'#4B1024':'#fff',color:selected===section.id?'#fff':'#4B1024'}}>{index+1}. {section.kind} · {section.title||'Untitled'}</button>
          <button type="button" className="small-button" disabled={index===0} aria-label={'Move section '+(index+1)+' up'} onClick={()=>moveSection(index,-1)}>↑</button>
          <button type="button" className="small-button" disabled={index===config.sections.length-1} aria-label={'Move section '+(index+1)+' down'} onClick={()=>moveSection(index,1)}>↓</button>
        </div>)}
        <section style={{borderTop:'1px solid rgba(75,16,36,.14)',paddingTop:14,display:'grid',gap:8}}>
          <strong>Theme marketplace</strong>
          <small style={{opacity:.75}}>Install a reviewed theme version for this store. Your existing page content is not deleted.</small>
          {themeError&&<small role="alert">{themeError}</small>}
          {activeTheme?<div style={{border:'1px solid rgba(75,16,36,.18)',borderRadius:10,padding:10,display:'grid',gap:8}}>
            <strong>Active theme</strong><small>{marketplaceThemes.find(theme=>theme.id===activeTheme.theme_id)?.title||'Installed theme'} · {marketplaceVersions.find(version=>version.id===activeTheme.theme_version_id)?.version||'version'}</small>
            {(()=>{const theme=marketplaceThemes.find(item=>item.id===activeTheme.theme_id);const latest=marketplaceVersions.filter(version=>version.theme_id===activeTheme.theme_id&&version.compatibility_min<=1&&version.compatibility_max>=1).sort((left,right)=>Date.parse(right.created_at||'')-Date.parse(left.created_at||''))[0];return latest&&latest.id!==activeTheme.theme_version_id&&theme?<div role="status" style={{padding:10,borderRadius:9,background:'#f5ebdd',display:'grid',gap:5}}><strong>Theme update available · v{latest.version}</strong><small>{latest.changelog||'A newer compatible release is ready.'}</small><button type="button" className="small-button" disabled={busy} onClick={()=>void installTheme(theme,latest)}>Update theme</button></div>:null;})()}
            <div style={{display:'flex',gap:6,flexWrap:'wrap'}}><button type="button" className="small-button" disabled={busy} onClick={applyInstalledThemeLayout}>Apply theme layout to draft</button><button type="button" className="small-button" disabled={busy} onClick={()=>void removeTheme()}>Remove active theme</button></div>
            {['owner','manager'].includes(role)&&<div style={{borderTop:'1px solid rgba(75,16,36,.12)',paddingTop:10,display:'grid',gap:8}}><strong>Review this installed theme</strong><small>One review per store. Your feedback is sent to moderation before it can appear publicly.</small><label style={{display:'grid',gap:5,fontSize:13}}>Rating<select value={reviewRating} onChange={event=>setReviewRating(Number(event.target.value))}><option value={5}>5 · Excellent</option><option value={4}>4 · Good</option><option value={3}>3 · Average</option><option value={2}>2 · Needs improvement</option><option value={1}>1 · Poor</option></select></label><label style={{display:'grid',gap:5,fontSize:13}}>Review title<input value={reviewTitle} minLength={3} maxLength={100} onChange={event=>setReviewTitle(event.target.value)} placeholder="What stood out?"/></label><label style={{display:'grid',gap:5,fontSize:13}}>Your review<textarea value={reviewBody} minLength={20} maxLength={2000} rows={3} onChange={event=>setReviewBody(event.target.value)} placeholder="Share your experience using this theme…"/></label><button type="button" className="small-button" disabled={reviewBusy||reviewTitle.trim().length<3||reviewBody.trim().length<20} onClick={()=>void submitThemeReview()}>{reviewBusy?'Submitting…':'Submit review'}</button>{reviewNotice&&<small role="status" aria-live="polite">{reviewNotice}</small>}</div>}
          </div>:<small>No marketplace theme installed. Your current custom storefront design remains active.</small>}
          {marketplaceThemes.length===0&&!themeError&&<small>No approved theme listings yet. The marketplace will show themes after editorial review.</small>}
          {marketplaceThemes.map(theme=>{
            const versionsForTheme=marketplaceVersions.filter(version=>version.theme_id===theme.id&&version.compatibility_min<=1&&version.compatibility_max>=1);
            return <div key={theme.id} style={{border:'1px solid rgba(75,16,36,.12)',borderRadius:10,padding:10,display:'grid',gap:8}}>
              <strong>{theme.title}</strong><small>{theme.category} · {theme.description||'Curated storefront theme'}</small>
              {versionsForTheme.length?versionsForTheme.map(version=><div key={version.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'}}>
                <small>v{version.version}{version.changelog?' · '+version.changelog:''}</small>
                <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
                  <button type="button" className="small-button" aria-pressed={previewThemeVersionId===version.id} onClick={()=>setPreviewThemeVersionId(current=>current===version.id?null:version.id)}>{previewThemeVersionId===version.id?'Hide preview':'Preview'}</button>
                  <button type="button" className="small-button" disabled={busy||activeTheme?.theme_id===theme.id&&activeTheme?.theme_version_id===version.id} onClick={()=>void installTheme(theme,version)}>{activeTheme?.theme_id===theme.id&&activeTheme?.theme_version_id===version.id?'Installed':'Install version'}</button>
                </div>
              </div>):<small>No compatible published versions.</small>}
              {versionsForTheme.filter(version=>version.id===previewThemeVersionId).map(version=>{
                const sections=Array.isArray(version.manifest?.sections)?version.manifest.sections:[];
                const rawTheme=version.manifest?.theme&&typeof version.manifest.theme==='object'?version.manifest.theme as Record<string,unknown>:{};
                const accent=typeof rawTheme.accent==='string'&&colour(rawTheme.accent)?rawTheme.accent:'#4B1024';
                const background=typeof rawTheme.background==='string'&&colour(rawTheme.background)?rawTheme.background:'#F5EBDD';
                const foreground=typeof rawTheme.text==='string'&&colour(rawTheme.text)?rawTheme.text:'#10090D';
                return <div key={version.id} aria-label={'Preview of '+theme.title+' version '+version.version} style={{border:'1px solid rgba(75,16,36,.16)',borderRadius:12,overflow:'hidden',background,color:foreground}}>
                  <div style={{background:accent,color:'#fff',padding:'12px 14px'}}><small style={{letterSpacing:1.5}}>STORE THEME PREVIEW · v{version.version}</small><strong style={{display:'block',fontSize:20,marginTop:5}}>{theme.title}</strong></div>
                  <div style={{padding:12,display:'grid',gap:8}}>
                    {sections.map((section,index)=><article key={section.id||index} style={{padding:12,borderRadius:9,border:'1px solid rgba(75,16,36,.12)',background:'rgba(255,255,255,.62)'}}>
                      <small style={{textTransform:'uppercase',letterSpacing:1}}>{section.kind||'section'}</small>
                      <strong style={{display:'block',fontSize:16,margin:'4px 0'}}>{section.title||'Untitled section'}</strong>
                      <p style={{margin:0,fontSize:13,lineHeight:1.5}}>{section.body||''}</p>
                    </article>)}
                    {sections.length===0&&<small>This release has no previewable sections.</small>}
                    <small>Preview only. Installing will not publish or replace your saved storefront until you apply, save and publish changes.</small>
                  </div>
                </div>;
              })}
            </div>;
          })}
        </section>
        <section style={{borderTop:'1px solid rgba(75,16,36,.14)',paddingTop:14,display:'grid',gap:8}}>
          <strong>Theme installation history · backups</strong>
          <small style={{opacity:.75}}>Recent installed, updated and removed theme states. Restoring changes the active theme selection only; it does not replace your storefront draft or published page.</small>
          {themeHistoryError&&<small role="status">{themeHistoryError}</small>}
          {!themeHistoryError&&themeHistory.length===0&&<small>No theme installation backups yet. A backup is recorded when a theme is installed, updated or removed.</small>}
          {themeHistory.map(item=><div key={item.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap',border:'1px solid rgba(75,16,36,.12)',borderRadius:10,padding:9}}>
            <span><strong>{item.theme_title} · {item.action}</strong><small style={{display:'block'}}>v{item.version_label||'—'} · {new Date(item.created_at).toLocaleString()}</small></span>
            <button type="button" className="small-button" disabled={busy||!item.theme_version_id||(activeTheme?.theme_version_id===item.theme_version_id)} onClick={()=>void restoreThemeHistory(item)}>{activeTheme?.theme_version_id===item.theme_version_id?'Active':'Restore theme'}</button>
          </div>)}
        </section>
        <section style={{borderTop:'1px solid rgba(75,16,36,.14)',paddingTop:14,display:'grid',gap:8}}>
          <div><strong>Version history</strong><p style={{fontSize:12,margin:'4px 0',opacity:.75}}>Latest 20 saved draft snapshots. Restoring never changes the live storefront.</p></div>
          {historyError&&<small role="status">{historyError}</small>}
          {!historyError&&versions.length===0&&<small>No saved versions yet. Save a draft to create the first snapshot.</small>}
          {versions.map(version=><div key={version.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,border:'1px solid rgba(75,16,36,.12)',borderRadius:10,padding:9}}>
            <span><strong>Version {version.version_number}</strong><small style={{display:'block'}}>{new Date(version.created_at).toLocaleString()}</small></span>
            <button type="button" className="small-button" disabled={busy||!!historyError} onClick={()=>void restoreVersion(version)}>Restore draft</button>
          </div>)}
        </section>
        <section style={{borderTop:'1px solid rgba(75,16,36,.14)',paddingTop:14,display:'grid',gap:8}}>
          <strong>Store navigation · {(config.navigation||[]).length}/8</strong>
          <small style={{opacity:.75}}>Create a compact menu that jumps visitors to sections on your published storefront.</small>
          {(config.navigation||[]).map((item,index)=><div key={item.id} style={{display:'grid',gridTemplateColumns:'minmax(90px,1fr) minmax(110px,1fr) auto',gap:6,alignItems:'center'}}>
            <input aria-label={'Navigation label '+(index+1)} value={item.label} maxLength={24} placeholder="Link label" onChange={event=>setConfig(current=>({...current,navigation:(current.navigation||[]).map(entry=>entry.id===item.id?{...entry,label:event.target.value}:entry)}))}/>
            <select aria-label={'Navigation target '+(index+1)} value={item.target} onChange={event=>setConfig(current=>({...current,navigation:(current.navigation||[]).map(entry=>entry.id===item.id?{...entry,target:event.target.value}:entry)}))}>
              {config.sections.map(section=><option key={section.id} value={section.id}>{section.title||section.kind}</option>)}
            </select>
            <button type="button" className="small-button" aria-label={'Remove navigation link '+(index+1)} onClick={()=>setConfig(current=>({...current,navigation:(current.navigation||[]).filter(entry=>entry.id!==item.id)}))}>×</button>
          </div>)}
          <button type="button" className="small-button" disabled={(config.navigation||[]).length>=8||config.sections.length===0} onClick={()=>{const target=config.sections[0];setConfig(current=>({...current,navigation:[...(current.navigation||[]),{id:'nav-'+crypto.randomUUID().slice(0,8),label:'New link',target:target.id}]}));setNotice('Navigation link added. Save your draft to keep it.');}}>+ Add menu link</button>
        </section>
        <section style={{borderTop:'1px solid rgba(75,16,36,.14)',paddingTop:14,display:'grid',gap:9}}>
          <strong>Search appearance · SEO</strong>
          <small style={{opacity:.75}}>Set how your published storefront appears in search results and link previews.</small>
          <label style={{display:'grid',gap:5}}>SEO title <small>{(config.seo?.title||'').length}/60</small>
            <input maxLength={60} value={config.seo?.title||''} placeholder={store.name+' | Official Store'} onChange={event=>setConfig(current=>({...current,seo:{title:event.target.value,description:current.seo?.description||''}}))}/>
          </label>
          <label style={{display:'grid',gap:5}}>Meta description <small>{(config.seo?.description||'').length}/160</small>
            <textarea rows={3} maxLength={160} value={config.seo?.description||''} placeholder="Describe your store in a clear sentence for search visitors." onChange={event=>setConfig(current=>({...current,seo:{title:current.seo?.title||'',description:event.target.value}}))}/>
          </label>
          <small style={{opacity:.7}}>Preview: {(config.seo?.title||store.name+' | MÉZORIA')} — {(config.seo?.description||'Your storefront description will appear here.')}</small>
        </section>
        <strong>Add section</strong>
        <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>{kinds.map(kind=><button type="button" key={kind} className="small-button" disabled={config.sections.length>=40} onClick={()=>addSection(kind)}>+ {kind}</button>)}</div>
        <strong>Quick page templates</strong>
        <p style={{margin:0,fontSize:12,color:'#786970'}}>Add ready-to-edit About, FAQ or Contact sections to your storefront.</p>
        <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>{(['about','faq','contact'] as const).map(layout=><button type="button" key={layout} className="small-button" disabled={config.sections.length>=40} onClick={()=>addSection('text',layout)}>+ {layout==='faq'?'FAQ':layout[0].toUpperCase()+layout.slice(1)} template</button>)}</div>
        <div style={{display:'flex',gap:7,flexWrap:'wrap'}}><button type="button" className="small-button" onClick={duplicateSection} disabled={!active||config.sections.length>=40}>Duplicate selected</button><button type="button" className="small-button" onClick={removeSection} disabled={config.sections.length===1}>Remove selected</button></div>
        <hr/>
        <strong>Store theme presets</strong>
        <p style={{margin:0,fontSize:12,color:'#786970'}}>Choose a starting palette. You can customise every colour below.</p>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(135px,1fr))',gap:8}}>
          {themePresets.map(preset=><button key={preset.id} type="button" className="small-button" aria-pressed={config.theme.accent===preset.accent&&config.theme.background===preset.background&&config.theme.text===preset.text} onClick={()=>{setConfig(current=>({...current,theme:{accent:preset.accent,background:preset.background,text:preset.text}}));setNotice(preset.name+' palette applied. Save your draft to keep it.');}} style={{display:'grid',gap:7,textAlign:'left',padding:10}}>
            <span style={{display:'flex',height:24,borderRadius:6,overflow:'hidden',border:'1px solid rgba(0,0,0,.12)'}}><span style={{background:preset.accent,flex:1}}/><span style={{background:preset.background,flex:1}}/><span style={{background:preset.text,flex:1}}/></span>
            <span>{preset.name}</span>
          </button>)}
        </div>
        <strong>Store identity</strong>
        <label style={{display:'grid',gap:5,fontSize:13}}>Upload logo (PNG, JPG or WebP · max 2 MB)<input type="file" accept="image/png,image/jpeg,image/webp" disabled={logoUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadBrandLogo(file);event.currentTarget.value='';}}/></label>
        {logoUploadBusy&&<small>Uploading logo…</small>}
        {config.brand?.logoUrl&&<div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}><img src={config.brand.logoUrl} alt="Store logo preview" style={{width:64,height:64,objectFit:'contain',borderRadius:10,border:'1px solid rgba(75,16,36,.16)',background:'#fff',padding:5}}/><button type="button" className="small-button" onClick={()=>setConfig(current=>({...current,brand:{...current.brand,logoUrl:''}}))}>Remove logo from draft</button></div>}
        <label style={{display:'grid',gap:5,fontSize:13}}>Or logo image URL (HTTPS)<input type="url" inputMode="url" maxLength={2048} placeholder="https://yourbrand.com/logo.png" value={config.brand?.logoUrl||''} onChange={event=>setConfig(current=>({...current,brand:{...current.brand,logoUrl:event.target.value.trim()}}))}/></label>
        <label style={{display:'grid',gap:5,fontSize:13}}>Brand tagline (optional)<input type="text" maxLength={120} placeholder="A short line about your brand" value={config.brand?.tagline||''} onChange={event=>setConfig(current=>({...current,brand:{...current.brand,tagline:event.target.value}}))}/></label>
        <small>Uploaded logos are stored in the seller asset bucket. Save your storefront draft after uploading. Only store owners, managers and designers with access can upload assets.</small>
        <strong>Brand colours</strong>
        {(['accent','background','text'] as const).map(key=><label key={key} style={{display:'grid',gap:5,fontSize:13,textTransform:'capitalize'}}>{key}<input type="text" value={config.theme[key]} maxLength={7} pattern="#[0-9A-Fa-f]{6}" onChange={event=>setConfig(current=>({...current,theme:{...current.theme,[key]:event.target.value}}))}/></label>)}
        <small>Enter six-digit HEX values, e.g. #4B1024.</small>
      </aside>
      <div style={{display:'grid',gap:14,minWidth:0}}>
        {active&&<article style={{background:'#fffaf4',border:'1px solid rgba(75,16,36,.12)',borderRadius:18,padding:20}}>
          <span className="eyebrow">SECTION SETTINGS</span><h2>Edit section</h2>
          <label style={{display:'grid',gap:6,marginTop:12}}>Heading<input value={active.title} maxLength={100} onChange={event=>updateSection({title:event.target.value})}/></label>
          <label style={{display:'grid',gap:6,marginTop:12}}>{active.layout==='faq'?'Questions and answers (one per line, separate each with |)':'Description'}<textarea rows={active.layout==='faq'?7:3} value={active.body} maxLength={500} placeholder={active.layout==='faq'?'Question? | Answer\nAnother question? | Answer':undefined} onChange={event=>updateSection({body:event.target.value})}/></label>
          <label style={{display:'grid',gap:6,marginTop:12}}>Image URL (optional, HTTPS only)<input type="url" inputMode="url" placeholder="https://…" value={active.imageUrl||''} maxLength={2048} onChange={event=>updateSection({imageUrl:event.target.value.trim()})}/></label>
          <small>Use an image URL you own or are licensed to use. Leave blank for a text-only section.</small>{active.imageUrl&&<button type="button" className="small-button" onClick={()=>updateSection({imageUrl:''})}>Remove section image</button>}
        </article>}
        <div style={{display:'flex',gap:7,alignItems:'center',justifyContent:'space-between',flexWrap:'wrap'}}>
          <strong>Preview viewport</strong>
          <div style={{display:'flex',gap:6}}>{(['desktop','tablet','mobile'] as const).map(mode=><button key={mode} type="button" className="small-button" aria-pressed={previewMode===mode} onClick={()=>setPreviewMode(mode)}>{mode}</button>)}</div>
        </div>
        <article style={{background:config.theme.background,color:config.theme.text,borderRadius:18,padding:'clamp(20px,4vw,44px)',border:'1px solid rgba(0,0,0,.08)',width:previewMode==='mobile'?'min(100%,390px)':previewMode==='tablet'?'min(100%,760px)':'100%',margin:'0 auto',transition:'width .2s ease'}}>
          <small style={{letterSpacing:2}}>STOREFRONT PREVIEW · {store.name.toUpperCase()}</small>
          {config.sections.map(section=><section key={section.id} style={{padding:'28px 0',borderBottom:'1px solid currentColor',opacity:.94}}>
            <small style={{color:config.theme.accent,textTransform:'uppercase',letterSpacing:2}}>{section.layout||section.kind}</small>
            <h2 style={{fontFamily:'Georgia,serif',fontSize:section.kind==='hero'?36:26,margin:'10px 0'}}>{section.title}</h2>
            <p style={{lineHeight:1.7,maxWidth:620}}>{section.body}</p>
            {section.imageUrl&&/^https:\/\//i.test(section.imageUrl)&&<img src={section.imageUrl} alt={section.title||'Storefront section'} loading="lazy" referrerPolicy="no-referrer" style={{display:'block',width:'100%',maxWidth:760,maxHeight:420,objectFit:'cover',borderRadius:14,marginTop:16}}/>}
            {section.kind==='products'&&<div style={{display:'flex',gap:8,flexWrap:'wrap'}}><span style={{border:'1px solid currentColor',padding:'9px 12px'}}>Product collection preview</span><span style={{border:'1px solid currentColor',padding:'9px 12px'}}>Product collection preview</span></div>}
          </section>)}
          <strong style={{display:'block',marginTop:18,color:config.theme.accent}}>Powered by MÉZORIA</strong>
        </article>
        <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'}}>
          <button type="button" className="pill-button" onClick={()=>void saveDraft()} disabled={busy}>{busy?'Saving…':'Save draft'}</button>
          <button type="button" className="small-button" onClick={()=>void publish()} disabled={busy||!canPublish}>Publish saved draft</button>
          {!canPublish&&<small>Publishing unlocks after store approval; only the owner can publish.</small>}
        </div>
        <small>{publishedAt?<>Last published: {new Date(publishedAt).toLocaleString()} · <Link to={'/s/'+store.slug}>View public storefront ↗</Link></>:'This store has no published storefront snapshot yet.'} · Changes are drafts until the owner publishes.</small>
      </div>
    </div>
  </main>;
}
