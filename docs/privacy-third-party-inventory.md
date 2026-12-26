# MÉZORIA third-party SDK and tracking inventory

Last reviewed: 2026-12-24  
Scope: repository source and dependency manifest review. This is not a live network scan.

## Declared application dependencies

| Package / service | Purpose | Tracking classification | Consent gate |
|---|---|---|---|
| React / React DOM | UI runtime | Essential | Not applicable |
| React Router | Client-side routing | Essential | Not applicable |
| Supabase JS | Authentication, database and storage | Essential service provider | Disclose in privacy policy |
| Framer Motion | UI animation | Functional | Not applicable |
| Lucide React | Local icon components | Functional | Not applicable |
| Tailwind CSS / Vite | Build and styling | Development/build | Not applicable |

## Known external destinations

- WhatsApp support link: user-initiated navigation only.
- Instagram footer link: user-initiated navigation only.
- No embedded third-party analytics or marketing pixels are authorized by the current cookie banner.

## Consent implementation boundary

The cookie preference component records a visitor's choices, but it does not load analytics or advertising SDKs. Do not add optional tracking until:
1. The exact provider, data collected, purpose, retention, international transfer and opt-out mechanism are documented.
2. The SDK is loaded only after the corresponding consent category is granted.
3. Rejecting optional cookies leaves the SDK unloaded.
4. Withdrawal removes or disables optional tracking as far as the provider supports.
5. The privacy and cookie notices are updated and the implementation is tested.

## Review before launch

Run a source/dependency scan and browser network inspection on production. Update this inventory whenever a new SDK, pixel, embedded widget, payment provider or marketing integration is added. Dependency presence alone does not prove that a package sends tracking data.
