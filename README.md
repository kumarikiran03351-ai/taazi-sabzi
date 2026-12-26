# ताज़ी सब्ज़ियाँ • कल्याणपुर

Deploy the extracted folder as a Vercel project on a plan supporting business use. Use the Other preset, Node 24 and the included vercel.json. No build command, API keys or external npm dependencies are needed.

The customer storefront runs on Vercel. The API function uses the existing public shop endpoints for catalogue, quotes, guest checkout and order history. Keep the original site active. Its database, QR and admin authentication remain there. The /admin route checks the session with that worker and /qr.png points to its QR. The original QR still opens the original storefront.

Guest orders are linked to a browser cookie. History created on the old domain remains visible there. Google login uses Supabase Auth with Google Identity Services. Register each production origin with Google. Guest orders follow the Google account on first sign-in from the same browser. Do not publish a new QR until the final domain has been verified.

Before sharing, check the live price and stock, guest cookie and history, admin redirect, and WhatsApp draft to 9236537415. Confirm the order with the customer over WhatsApp.

## Source layout

The root is the Vercel storefront. The backend directory is the separate original Worker source, including the Hindi customer UI, admin panel, SQL migrations and tests. It is excluded from Vercel uploads. Keep the existing worker deployed and do not replay applied migrations. No production data or credentials are included.

For a local check use Node 24 and run `cd backend && bash scripts/build.sh && node scripts/test.mjs`. Production configuration uses the DB binding and SHOP_OWNER_EMAIL, SHOP_PRIMARY_EMAIL plus GOOGLE_CLIENT_ID, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in the worker environment.
