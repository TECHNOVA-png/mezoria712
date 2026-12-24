import { Link } from 'react-router-dom';

type PolicyKind = 'privacy' | 'terms' | 'refund' | 'cookies';

const updated = '24 December 2026';

const policies: Record<PolicyKind, { eyebrow: string; title: string; intro: string; sections: { title: string; body: string[] }[] }> = {
  privacy: {
    eyebrow: 'YOUR INFORMATION',
    title: 'Privacy policy.',
    intro: 'This policy explains how MÉZORIA handles information when you browse the website, create an account, contact us, purchase an item or use our learning and digital services.',
    sections: [
      { title: '1. Who operates MÉZORIA', body: ['MÉZORIA is the name used for this online platform and its products and services. The legal name and registered business address of the operator must be added here before public launch. For privacy questions or requests, use the Contact page.'] },
      { title: '2. Information we may collect', body: ['Account details such as your name, email address, authentication identifiers and account preferences.', 'Order and transaction records such as purchased items, order status, country, currency, payment method, transaction reference and delivery details where a physical order is placed.', 'Payment evidence that you choose to upload, such as a transfer receipt or screenshot. Do not upload card numbers, passwords, PINs or one-time passcodes.', 'Messages and support details that you send through contact, service enquiry, support or refund forms.', 'Learning activity such as course enrolments, lesson progress, quiz attempts and certificate records.', 'Affiliate information such as referral codes, attributed orders and commission records.', 'Basic technical information needed to operate and protect the service, such as browser/device details, security events and server logs. The exact analytics and advertising technologies, if any, must be listed here after the production SDK audit.'] },
      { title: '3. Why we use information', body: ['To create and secure accounts; process orders and manual payment verification; deliver digital files, courses and services; arrange physical delivery in Pakistan; respond to enquiries; maintain learning records and certificates; administer affiliate referrals; prevent fraud and abuse; meet legal/accounting obligations; and maintain, troubleshoot and improve the platform.', 'We do not need your account password, payment-card PIN, bank login or one-time passcode in a message or payment proof. Never send these to MÉZORIA.'] },
      { title: '4. Payments and service providers', body: ['MÉZORIA may use hosting, database, authentication, file-storage, email, payment, analytics, AI and other service providers to operate features. Relevant information is shared only where needed for the feature, security, support or legal obligations. The final production provider list, provider privacy links and data locations must be confirmed before launch.', 'Manual payment methods may require a transaction reference and proof of transfer. Payment proof files are intended for restricted review and are not product downloads.'] },
      { title: '5. International processing', body: ['Some providers may process or store information outside Pakistan or your country. Where this occurs, MÉZORIA will use safeguards required by applicable law and will disclose material providers and transfer arrangements in the final provider register.'] },
      { title: '6. Retention', body: ['We keep information only for as long as reasonably needed for the purpose collected, account and service operation, dispute handling, security and applicable legal/accounting requirements. Financial, order, certificate and audit records may need to be retained after an account is closed. The operator must configure and publish specific retention periods after confirming legal and operational requirements.'] },
      { title: '7. Your choices and rights', body: ['Depending on your location, you may have rights to request access, correction, deletion, restriction, objection or a copy of personal information. You can also ask to close your account or stop optional marketing messages. Some records may need to be retained for legal, fraud-prevention or transaction purposes.', 'To make a request, contact MÉZORIA through the Contact page and select a privacy/data request in your message. We may need to verify your identity before acting.'] },
      { title: '8. Security', body: ['We use access controls and technical measures intended to protect account, order and uploaded information. No internet service can promise absolute security. Keep your password private, use a unique password and notify us promptly if you suspect unauthorised account activity.'] },
      { title: '9. Children', body: ['The platform is not intentionally designed to collect personal information from children without the permissions and safeguards required by applicable law. If you believe a child has provided personal information improperly, contact us so we can review the request. Age and parental-consent controls must be implemented before any child-directed service is offered.'] },
      { title: '10. Changes and contact', body: ['We may update this policy when our services, providers or legal obligations change. The updated date at the top indicates the latest published version. For questions or privacy requests, visit the Contact page.'] },
    ],
  },
  terms: {
    eyebrow: 'USING THE PLATFORM',
    title: 'Terms & conditions.',
    intro: 'These terms govern access to the MÉZORIA website, digital products, learning services, creative services, affiliate programme and physical products.',
    sections: [
      { title: '1. Operator and acceptance', body: ['MÉZORIA is the platform and trading name. The legal operator identity and registered address must be inserted before launch. By using the platform or placing an order, you agree to the applicable terms and policies. If you do not agree, do not use the relevant service.'] },
      { title: '2. Eligibility and accounts', body: ['You must be legally able to enter into the transaction in your location. Provide accurate account and order information, protect your sign-in credentials and notify us if you suspect account misuse. You are responsible for activity carried out through your account, except where applicable law says otherwise.'] },
      { title: '3. Products and orders', body: ['Product descriptions, included features, prices, currency, availability and delivery terms are shown on the relevant listing or checkout. An order request is subject to availability, payment verification and acceptance. We may contact you to clarify an order or correct an obvious listing error before fulfilment.', 'Physical MÉZORIA products are currently intended for delivery within Pakistan only. Digital products and online services may be offered internationally where checkout permits.'] },
      { title: '4. Payments and verification', body: ['Available payment methods are displayed at checkout. Manual transfers may require a transaction reference and proof of payment. Uploading proof does not mean payment has been approved. Digital access and course enrolment are granted only after the relevant payment is verified, unless the listing expressly states otherwise.', 'Never share your bank password, card PIN, one-time passcode or full card security details with MÉZORIA.'] },
      { title: '5. Digital product licence', body: ['Unless a product listing states a different licence, a completed purchase grants the purchaser a limited, non-exclusive, non-transferable licence to use the purchased digital product for their own personal or internal business purposes. You may not resell, redistribute, publicly share, sublicense or claim authorship of the original files. Third-party assets included in a product may have additional licence terms.'] },
      { title: '6. Courses, memberships and certificates', body: ['Course content is educational and may be updated. Access duration, live-session dates, membership renewal terms and included support are defined on the relevant offer. Certificates are issued only when the stated eligibility and completion requirements are met. A certificate records course completion; it is not a professional licence, accreditation or guarantee of employment or income.'] },
      { title: '7. Creative services', body: ['A service engagement begins when scope, deliverables, timeline, price, revisions and payment milestones have been agreed in writing. Work outside the agreed scope may require a separate quote. Client-provided materials must be owned by the client or licensed for the intended use.'] },
      { title: '8. AI features and user content', body: ['AI-assisted tools and learning features can produce inaccurate, incomplete or outdated output. Review important information independently and do not rely on AI output as legal, medical, financial or other regulated professional advice. Do not submit confidential third-party information or unlawful content.'] },
      { title: '9. Affiliate programme', body: ['Affiliate participation is subject to approval and programme rules. Commissions, where offered, are calculated only on eligible, verified transactions under the displayed programme terms. Affiliates must disclose their material connection clearly, must not make misleading claims and must not use spam, impersonation or deceptive traffic methods.'] },
      { title: '10. Prohibited conduct and intellectual property', body: ['Do not attempt to bypass access controls, interfere with platform security, upload malicious files, scrape or misuse personal information, infringe intellectual property, manipulate reviews or engage in fraud. MÉZORIA names, branding and original content are protected by applicable intellectual-property laws.'] },
      { title: '11. Suspension, liability and disputes', body: ['We may restrict access where reasonably necessary to address fraud, security threats, unlawful conduct or material breach, while respecting applicable law. Nothing in these terms excludes consumer rights or liability that cannot lawfully be excluded. Any liability limitations, governing law and dispute process must be reviewed and completed for the operator and markets served before launch.'] },
      { title: '12. Contact and updates', body: ['We may update these terms as services change. Continued use after an update takes effect may constitute acceptance where permitted by law. For questions, use the Contact page.'] },
    ],
  },
  refund: {
    eyebrow: 'PURCHASE SUPPORT',
    title: 'Refund & cancellation policy.',
    intro: 'Refund eligibility depends on what you purchased, whether it has been delivered or started, the reason for the request and mandatory consumer rights in your location.',
    sections: [
      { title: '1. How to request help', body: ['Contact MÉZORIA through the Contact page with your order ID, the item concerned and a clear explanation. For damaged or incorrect physical goods, include photographs of the item and packaging where safe and practical. Do not send payment-card PINs, passwords or one-time passcodes.'] },
      { title: '2. Digital products', body: ['If a download link is broken, the file is corrupted, the delivered item materially differs from its description or access was not provided after verified payment, contact us so we can investigate and provide an appropriate remedy.', 'Because digital content may be made available immediately, a change-of-mind request after access or download may not qualify for a refund where applicable law permits an exclusion. This does not remove any mandatory rights for faulty, misdescribed or undelivered digital content.'] },
      { title: '3. Courses and memberships', body: ['If course access, a scheduled class or a membership feature is unavailable or materially different from what was promised, contact support with the relevant details. Cancellation of future recurring access, where recurring billing is offered, will be handled according to the offer terms and applicable law. Completed sessions, consumed content or issued certificates may affect the available remedy, subject to mandatory rights.'] },
      { title: '4. Creative services', body: ['If you need to cancel a service, contact us as early as possible. Any refund may take account of work already completed, costs already committed and the written project agreement. We will not use this section to remove mandatory consumer rights.'] },
      { title: '5. Physical products and delivery', body: ['Physical products are currently offered for delivery within Pakistan. If an item arrives damaged, defective, incorrect or materially different from its listing, contact us promptly with your order ID and supporting details so we can review a replacement, repair, return or refund as appropriate.', 'Change-of-mind returns, size exchanges, customised items, delivery refusal and cash-on-delivery orders may have separate conditions disclosed at the time of purchase. Any exclusions remain subject to mandatory consumer law.'] },
      { title: '6. Payment verification and refund timing', body: ['A submitted payment screenshot is not proof that a transfer has cleared. We first verify the transaction and order record. Where a refund is approved, the method and expected timing will be confirmed with you; bank or payment-provider processing times may vary. We will not describe a refund as completed until it has actually been issued.'] },
      { title: '7. Order cancellation', body: ['If an order has not entered fulfilment and payment has not been submitted or processed, you may request cancellation through your account where that feature is available. Once payment proof has been submitted, a payment has been approved, or fulfilment has started, contact support rather than placing a duplicate order.'] },
      { title: '8. Policy and contact', body: ['This policy is subject to mandatory consumer rights in the customer’s location. For a request or clarification, use the Contact page and include your order ID.'] },
    ],
  },
  cookies: {
    eyebrow: 'BROWSER STORAGE',
    title: 'Cookie policy.',
    intro: 'This policy describes browser storage and similar technologies used to keep the MÉZORIA website working. The production site must be checked for all third-party tags before this policy is treated as complete.',
    sections: [
      { title: '1. Essential storage', body: ['The website uses browser storage for functions such as keeping a shopping cart, remembering an affiliate referral code, and maintaining authentication/session state through the configured authentication provider. These functions help deliver features you request. Clearing browser storage may sign you out, empty your cart or remove locally stored preferences.'] },
      { title: '2. Analytics and advertising', body: ['This policy does not claim that analytics or advertising cookies are absent. Their presence must be verified against the production build, tag manager, network requests and provider settings. If optional analytics, advertising, social pixels or session-replay tools are enabled, this policy and the consent controls must identify them and obtain consent where required by applicable law.'] },
      { title: '3. Managing browser storage', body: ['You can use your browser settings to block or delete cookies and site storage. Some essential features may not work correctly if you do so. Browser-level controls do not necessarily withdraw consent already stored by a website; a site preference control must be provided if optional tracking is enabled.'] },
      { title: '4. Third-party services', body: ['Embedded content and external services may set their own cookies or collect technical information when used. The actual providers and their purposes must be listed after the third-party SDK and production network audit.'] },
      { title: '5. Updates and contact', body: ['We will update this policy when the technologies used by the site change. For questions, use the Contact page.'] },
    ],
  },
};

export default function LegalPolicyPage({ kind }: { kind: PolicyKind }) {
  const policy = policies[kind];
  return (
    <>
      <section className="page-intro">
        <span className="eyebrow">{policy.eyebrow} · UPDATED {updated.toUpperCase()}</span>
        <h1>{policy.title}</h1>
        <p>{policy.intro}</p>
      </section>
      <section className="content-section">
        <article className="glass-panel info-panel legal-policy">
          <p className="legal-policy-updated">Last updated: {updated}</p>
          {policy.sections.map((section) => (
            <section key={section.title}>
              <h2>{section.title}</h2>
              {section.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </section>
          ))}
          <div className="legal-policy-contact">
            <strong>Need help or want to make a privacy request?</strong>
            <p>Contact the MÉZORIA team through our <Link to="/contact">Contact page</Link> or submit a request in the <Link to="/privacy-request">Privacy Request Centre</Link>.</p>
          </div>
        </article>
      </section>
    </>
  );
}
