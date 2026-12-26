export type PageMetadata = {
  title: string;
  description: string;
  index: boolean;
};

const brand = 'MÉZORIA';
const defaults: PageMetadata = {
  title: 'MÉZORIA — Learn, Create, Grow',
  description: 'Explore digital products, practical learning, creative services and independent storefronts with MÉZORIA.',
  index: true,
};

const routes: Array<{ pattern: RegExp; metadata: PageMetadata }> = [
  { pattern: /^\/$/, metadata: { title: 'MÉZORIA — Learn, Create, Grow', description: 'A global creative space for digital products, practical learning, hoodies and services. Learn, create and grow with MÉZORIA.', index: true } },
  { pattern: /^\/shop\/?$/, metadata: { title: 'Shop Digital Products & Hoodies | MÉZORIA', description: 'Discover useful digital downloads, creative resources and the MÉZORIA hoodie collection.', index: true } },
  { pattern: /^\/product\/[^/]+\/?$/, metadata: { title: 'Product Details | MÉZORIA', description: 'Explore product details, pricing and purchase information from MÉZORIA.', index: true } },
  { pattern: /^\/academy\/?$/, metadata: { title: 'MÉZORIA Academy — Practical Online Courses', description: 'Explore practical learning paths, skill-building courses and educational resources at MÉZORIA Academy.', index: true } },
  { pattern: /^\/academy\/[^/]+\/enrol\/?$/, metadata: { title: 'Course Enrolment | MÉZORIA Academy', description: 'Review course enrolment and checkout information for MÉZORIA Academy.', index: false } },
  { pattern: /^\/academy\/[^/]+\/?$/, metadata: { title: 'Course Details | MÉZORIA Academy', description: 'Explore course topics, learning outcomes and enrolment information at MÉZORIA Academy.', index: true } },
  { pattern: /^\/services\/?$/, metadata: { title: 'Creative & Digital Services | MÉZORIA', description: 'Explore web development, e-commerce, branding, design and digital growth services from MÉZORIA.', index: true } },
  { pattern: /^\/blog\/?$/, metadata: { title: 'The MÉZORIA Journal — Ideas, Guides & Insights', description: 'Read practical guides and ideas on creativity, digital business, technology and learning.', index: true } },
  { pattern: /^\/blog\/[^/]+\/?$/, metadata: { title: 'Journal Article | MÉZORIA', description: 'Read insights and practical ideas from the MÉZORIA Journal.', index: true } },
  { pattern: /^\/affiliate\/?$/, metadata: { title: 'MÉZORIA Partner Programme', description: 'Discover the MÉZORIA partner programme, referral guidelines and application information.', index: true } },
  { pattern: /^\/store\/[^/]+\/?$/, metadata: { title: 'Independent Storefront | MÉZORIA', description: 'Explore an independent seller storefront powered by MÉZORIA.', index: true } },
  { pattern: /^\/website-builder\/?$/, metadata: { title: 'Website Studio | MÉZORIA', description: 'Explore the MÉZORIA Website Studio and its storefront creation experience.', index: true } },
  { pattern: /^\/seller-dashboard\/[^/]+\/products\/?$/, metadata: { title: 'Seller Product Catalogue | MÉZORIA', description: 'Manage private product drafts and published catalogue entries for your seller store.', index: false } },
  { pattern: /^\/seller-dashboard\/[^/]+\/work-orders\/?$/, metadata: { title: 'Custom Apparel Orders & Measurements | MÉZORIA', description: 'Manage made-to-order clothing, garment measurements, due dates, advances and outstanding balances.', index: false } },
  { pattern: /^\/seller-dashboard\/[^/]+\/business\/?$/, metadata: { title: 'Seller Business Manager — Sales & Profit | MÉZORIA', description: 'Manage store inventory, POS transactions, customers, expenses, order tracking and profit reports.', index: false } },
  { pattern: /^\/seller-dashboard\/[^/]+\/orders\/?$/, metadata: { title: 'Seller Orders | MÉZORIA', description: 'Review private seller-store orders and payment proof status.', index: false } },
  { pattern: /^\/seller-dashboard\/[^/]+\/editor\/?$/, metadata: { title: 'Storefront Editor | MÉZORIA', description: 'Customize and preview your seller storefront draft before publishing.', index: false } },
  { pattern: /^\/seller-studio\/?$/, metadata: { title: 'Seller Workspace Preview | MÉZORIA', description: 'Preview the MÉZORIA seller workspace. Store creation, billing and payouts are not active in this preview.', index: false } },
  { pattern: /^\/seller-onboarding-preview\/?$/, metadata: { title: 'Seller Onboarding Preview | MÉZORIA', description: 'Preview guided seller onboarding. No application is submitted and no information is saved.', index: false } },
  { pattern: /^\/themes\/?$/, metadata: { title: 'Storefront Theme Market Preview | MÉZORIA', description: 'Explore storefront theme concepts for the MÉZORIA website-building platform. Purchases are not enabled in this preview.', index: true } },
  { pattern: /^\/studio-editor\/?$/, metadata: { title: 'Store Editor Demo | MÉZORIA', description: 'Try the MÉZORIA storefront section editor demo. Changes remain local and are not published.', index: false } },
  { pattern: /^\/community\/?$/, metadata: { title: 'MÉZORIA Community', description: 'Follow MÉZORIA updates, new releases, learning resources and community announcements.', index: true } },
  { pattern: /^\/projects\/?$/, metadata: { title: 'Creative Projects & Portfolio | MÉZORIA', description: 'Explore creative projects, digital experiences and selected work from MÉZORIA.', index: true } },
  { pattern: /^\/work-with-us\/?$/, metadata: { title: 'Work With MÉZORIA | Opportunities', description: 'Share your skills and explore collaboration opportunities with MÉZORIA.', index: true } },
  { pattern: /^\/contact\/?$/, metadata: { title: 'Contact MÉZORIA | Get in Touch', description: 'Contact the MÉZORIA team about products, courses, orders and creative services.', index: true } },
  { pattern: /^\/shipping\/?$/, metadata: { title: 'Shipping & Delivery Policy | MÉZORIA', description: 'Read delivery information for MÉZORIA physical products and digital orders.', index: true } },
  { pattern: /^\/privacy\/?$/, metadata: { title: 'Privacy Policy | MÉZORIA', description: 'Learn how MÉZORIA handles account, order, learning and support information.', index: true } },
  { pattern: /^\/terms\/?$/, metadata: { title: 'Terms & Conditions | MÉZORIA', description: 'Review the terms that apply to MÉZORIA products, courses, services and accounts.', index: true } },
  { pattern: /^\/refund\/?$/, metadata: { title: 'Refund & Cancellation Policy | MÉZORIA', description: 'Read MÉZORIA refund, cancellation and return information.', index: true } },
  { pattern: /^\/cookies\/?$/, metadata: { title: 'Cookie Policy | MÉZORIA', description: 'Learn about browser storage and cookie use on the MÉZORIA website.', index: true } },
  { pattern: /^\/privacy-request\/?$/, metadata: { title: 'Privacy Request Centre | MÉZORIA', description: 'Submit a request about your personal information held by MÉZORIA.', index: false } },
  { pattern: /^\/certificate\/[^/]+\/?$/, metadata: { title: 'Certificate Verification | MÉZORIA Academy', description: 'Verify a MÉZORIA Academy course certificate.', index: true } },
  { pattern: /^\/(login|register|forgot-password)\/?$/, metadata: { title: 'Account Access | MÉZORIA', description: 'Sign in, create an account or recover access to your MÉZORIA account.', index: false } },
  { pattern: /^\/(cart|checkout|dashboard|downloads|orders|membership|notifications|profile|settings|support|my-services)\/?$/, metadata: { title: 'Your Account | MÉZORIA', description: 'Manage your MÉZORIA account, purchases and learning.', index: false } },
  { pattern: /^\/admin(?:\/.*)?$/, metadata: { title: 'Administration | MÉZORIA', description: 'Restricted MÉZORIA administration workspace.', index: false } },
];

function titleFromSlug(slug: string): string {
  let readableSlug = slug;
  try {
    readableSlug = decodeURIComponent(slug);
  } catch {
    // Keep the original slug when a URL contains malformed percent-encoding.
  }

  return readableSlug
    .replace(/[-_]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function getPageMetadata(pathname: string): PageMetadata {
  const path = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;

  if (path.startsWith('/product/')) {
    const slug = path.split('/')[2] || '';
    return { ...defaults, title: `${titleFromSlug(slug)} | ${brand}`, description: `Discover ${titleFromSlug(slug)} from MÉZORIA. Explore product details and purchase information.` };
  }
  if (path.startsWith('/academy/') && !path.endsWith('/enrol')) {
    const slug = path.split('/')[2] || '';
    return { ...defaults, title: `${titleFromSlug(slug)} Course | MÉZORIA Academy`, description: `Explore the ${titleFromSlug(slug)} course at MÉZORIA Academy, including course information and learning details.` };
  }
  if (path.startsWith('/blog/')) {
    const slug = path.split('/')[2] || '';
    return { ...defaults, title: `${titleFromSlug(slug)} | The MÉZORIA Journal`, description: `Read ${titleFromSlug(slug)} and more practical ideas from the MÉZORIA Journal.` };
  }

  const route = routes.find(({ pattern }) => pattern.test(path));
  return route?.metadata ?? { ...defaults, title: 'Page Not Found | MÉZORIA', index: false };
}

export function applyPageMetadata(pathname: string, origin: string): void {
  const metadata = getPageMetadata(pathname);
  document.title = metadata.title;

  const setMeta = (selector: string, attribute: string, key: string, value: string) => {
    let element = document.head.querySelector<HTMLMetaElement>(selector);
    if (!element) {
      element = document.createElement('meta');
      element.setAttribute(attribute, key);
      document.head.appendChild(element);
    }
    element.content = value;
  };

  setMeta('meta[name="description"]', 'name', 'description', metadata.description);
  setMeta('meta[property="og:title"]', 'property', 'og:title', metadata.title);
  setMeta('meta[property="og:description"]', 'property', 'og:description', metadata.description);
  setMeta('meta[property="og:type"]', 'property', 'og:type', 'website');
  setMeta('meta[property="og:site_name"]', 'property', 'og:site_name', brand);
  setMeta('meta[property="og:image"]', 'property', 'og:image', new URL('/og-cover.svg', origin).toString());
  setMeta('meta[property="og:image:alt"]', 'property', 'og:image:alt', 'MÉZORIA — Learn, Create, Grow');
  setMeta('meta[property="og:url"]', 'property', 'og:url', new URL(pathname, origin).toString());
  setMeta('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
  setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', new URL('/og-cover.svg', origin).toString());
  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', metadata.title);
  setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', metadata.description);
  setMeta('meta[name="robots"]', 'name', 'robots', metadata.index ? 'index, follow, max-image-preview:large' : 'noindex, nofollow');

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.appendChild(canonical);
  }
  canonical.href = new URL(pathname, origin).toString();
}
