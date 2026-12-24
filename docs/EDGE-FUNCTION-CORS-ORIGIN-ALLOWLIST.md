# MÉZORIA Edge Function CORS allowlist

All 12 browser-facing Supabase Edge Functions in this change use `supabase/functions/_shared/cors.ts`.

## Required Supabase Edge Function secret

Configure `ALLOWED_ORIGINS` as comma-separated exact origins (scheme + hostname + optional port; no paths or trailing slash), for example:

```text
ALLOWED_ORIGINS=https://your-real-domain.example,https://www.your-real-domain.example
```

Add the exact local Vite origin only in the development project, commonly `http://localhost:5173`. Do not use wildcards or arbitrary preview host patterns. Add only trusted, controlled preview origins if preview browser testing is required.

## Runtime behaviour

- Configured HTTPS origins are reflected exactly; `Vary: Origin` is set.
- HTTP is accepted only for localhost / 127.0.0.1 development.
- Unlisted, malformed, opaque (`null`), and wildcard origins receive HTTP 403 before the endpoint handler runs.
- Requests without an `Origin` header remain usable for server-to-server tools but receive no browser CORS permission.
- Existing preflight methods and allowed headers are preserved. Cookie credentials are not enabled; bearer-token authentication remains in place.
- CORS is not authorization. Keep endpoint authentication, ownership checks, role checks, RLS and service-role protections.

## Safe rollout

1. Confirm MÉZORIA's real production and trusted preview origins.
2. Configure the `ALLOWED_ORIGINS` Supabase Edge Function secret before deploying these updated functions.
3. Include the local Vite origin only in the development environment.
4. Run `deno test --allow-env supabase/functions/_shared/cors_test.ts` and the complete CI suite.
5. Deploy Edge Functions only after review and explicit release approval. This branch change does not modify live Supabase.
