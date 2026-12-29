import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../config/supabase';

type DownloadItem = { id: string; title: string; url: string; file_name?: string; file_type?: string; expires_in?: number };
function fileName(item: DownloadItem) { if (item.file_name) return item.file_name; try { return decodeURIComponent(new URL(item.url).pathname.split('/').pop() || 'download'); } catch { return 'download'; } }
function extension(name: string) { return name.split('.').pop()?.toLowerCase() || ''; }

export function DownloadsLibrary() {
  const [items, setItems] = useState<DownloadItem[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [userReady, setUserReady] = useState(false);

  async function load() {
    if (!supabase) { setError('MÉZORIA storage is not configured.'); setLoading(false); return; }
    setRefreshing(true); setError('');
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) { setUserReady(false); setLoading(false); return; }
      setUserReady(true);
      const { data, error: invokeError } = await supabase.functions.invoke('get-my-downloads');
      if (invokeError) throw invokeError;
      const next = Array.isArray(data?.downloads) ? data.downloads as DownloadItem[] : [];
      setItems(next);
      setSelected(current => current && next.some(item => item.id === current) ? current : null);
    } catch (e) {
      setError('Your download library could not be loaded. Please refresh and try again.');
    } finally { setLoading(false); setRefreshing(false); }
  }

  useEffect(() => { void load(); }, []);
  const active = items.find(item => item.id === selected) || null;
  const activeFileName = active ? fileName(active) : '';
  const ext = active ? extension(activeFileName) : '';
  const isPdf = ext === 'pdf' || active?.file_type === 'application/pdf';
  const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext);
  const isVideo = ['mp4', 'webm', 'ogg'].includes(ext);
  const isAudio = ['mp3', 'wav', 'm4a', 'aac'].includes(ext);

  return <main className="content-section" style={{ minHeight: '65vh' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 16, flexWrap: 'wrap', marginBottom: 22 }}>
      <div><span className="eyebrow">YOUR MÉZORIA ACCOUNT</span><h1 style={{ color: '#4B1024', margin: '0 0 8px' }}>Your digital library.</h1><p style={{ margin: 0, color: '#786970' }}>Open your purchased files here, preview supported formats and download a fresh secure copy anytime.</p></div>
      <button className="small-button" type="button" onClick={() => void load()} disabled={refreshing}>{refreshing ? 'Refreshing…' : 'Refresh library'}</button>
    </div>
    {!userReady && !loading && !error && <div className="glass-panel info-panel"><p>Sign in to access your purchased files.</p><Link className="pill-button" to="/login">Sign in</Link></div>}
    {error && <div className="notice" role="alert">{error}<button className="small-button" type="button" onClick={() => void load()}>Try again</button></div>}
    {loading ? <div className="glass-panel info-panel"><p>Loading your secure library…</p></div> : userReady && !error && <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginBottom: 18 }}>
        <article className="glass-panel" style={{ padding: 18 }}><small>Available files</small><strong style={{ display: 'block', fontSize: 30, color: '#4B1024' }}>{items.length}</strong></article>
        <article className="glass-panel" style={{ padding: 18 }}><small>Secure access</small><strong style={{ display: 'block', fontSize: 17, color: '#4B1024', marginTop: 8 }}>Private links</strong></article>
        <article className="glass-panel" style={{ padding: 18 }}><small>Link duration</small><strong style={{ display: 'block', fontSize: 17, color: '#4B1024', marginTop: 8 }}>5 minutes</strong></article>
      </div>
      {items.length === 0 ? <div className="glass-panel info-panel"><h2>Your library is waiting.</h2><p>Approved digital purchases appear here after the MÉZORIA team verifies the payment and attaches the product file.</p><Link className="pill-button" to="/shop">Explore digital products</Link></div> :
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,320px),1fr))', gap: 18, alignItems: 'start' }}>
        <section className="glass-panel info-panel" style={{ padding: 14 }}>
          <h2 style={{ fontSize: 25, marginBottom: 12 }}>My files</h2>
          {items.map(item => <article className="order-card" key={item.id} style={{ display: 'grid', gap: 10, border: selected === item.id ? '1px solid #4B1024' : undefined }}>
            <div><strong>{item.title}</strong><small style={{ display: 'block', marginTop: 5, opacity: .7 }}>{fileName(item)} · Secure file</small></div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="small-button" type="button" onClick={() => setSelected(item.id)}>{selected === item.id ? 'Currently open' : 'Open here'}</button>
              <a className="small-button" href={item.url} download={fileName(item)}>Download</a>
            </div>
          </article>)}
        </section>
        <section className="glass-panel info-panel" style={{ minWidth: 0, padding: 14 }}>
          {active ? <>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
              <div><span className="eyebrow">NOW OPEN</span><h2 style={{ fontSize: 25 }}>{active.title}</h2><small>{activeFileName}</small></div>
              <a className="pill-button" href={active.url} download={activeFileName}>Download file</a>
            </div>
            {isPdf ? <iframe title={active.title} src={active.url} style={{ width: '100%', height: 'min(78vh,850px)', border: '1px solid #e5d9d0', borderRadius: 12, background: 'white' }} /> :
              isImage ? <img src={active.url} alt={active.title} style={{ display: 'block', maxWidth: '100%', maxHeight: '75vh', margin: 'auto', objectFit: 'contain' }} /> :
              isVideo ? <video controls playsInline src={active.url} style={{ width: '100%', maxHeight: '70vh' }} /> :
              isAudio ? <audio controls src={active.url} style={{ width: '100%' }} /> :
              <div><p>Preview is not available for this file type. Download it to open it with the appropriate app.</p><a className="pill-button" href={active.url} download={active.file_name || true}>Download {activeFileName}</a></div>}
            <p style={{ color: '#786970', fontSize: 12 }}>This private link expires after 5 minutes. If the preview stops working, select Refresh library to create a new link.</p>
          </> : <div style={{ minHeight: 260, display: 'grid', placeContent: 'center', textAlign: 'center' }}><h2>Choose a file to open.</h2><p>Select any item from My files and it will open in this panel.</p></div>}
        </section>
      </div>}
    </>}
  </main>;
}
