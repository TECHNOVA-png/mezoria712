import { useEffect, useState } from 'react';

type Props = {
  src?: string | null;
  alt: string;
  title: string;
  productType: string;
  fallbackClass?: string;
  loading?: 'lazy' | 'eager';
};

export default function ProductMedia({ src, alt, title, productType, fallbackClass = 'shop-digital-placeholder', loading = 'lazy' }: Props) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [src]);
  if (!src || failed) {
    return <div className={fallbackClass + ' product-media-fallback'} role="img" aria-label={alt}>
      <span>MÉZORIA</span>
      <strong>{title}</strong>
      <small>{productType === 'physical' ? 'HOODIE EDITION' : 'DIGITAL EDITION'}</small>
    </div>;
  }
  return <img src={src} alt={alt} loading={loading} onError={() => setFailed(true)} />;
}
