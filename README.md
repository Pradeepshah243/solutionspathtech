# Solutions Path Technology · staging

Node 24, no dependency installation required. Run npm test and then npm start locally. Visit http://localhost:3000/ or use Start.cmd on Windows.

## Deploy

Connect the GitHub repository in Render using the staging branch and render.yaml. Choose the free web service. Render supplies PORT and RENDER_EXTERNAL_URL. Leave APP_ORIGIN unset for the default Render hostname. Add the exact HTTPS origin to the Supabase Auth redirect allow list for account confirmation. Check /healthz and verify sign-in. This branch is marked noindex. It uses the existing Supabase project, so changes made in the CMS and portal affect shared data.

## Daily development

Clone once with git clone --single-branch --branch staging https://github.com/Pradeepshah243/solutionspathtech.git
Run git pull --ff-only before editing. Run npm test, stage the intended files with git add, review git diff --cached, commit and run git push origin staging. After Render is linked, successful builds replace the staging website. Changes to Supabase functions require a separate deployment.

This repository is public. Never commit real client records, credentials, local database files, unpublished profiles or exports. The bundled defaults are public fallback content. The project module uses the Supabase publishable key. Server credentials remain in Supabase.

## Netlify staging

Import this existing GitHub project, choose staging as the production branch for this separate preview site and keep the base directory at the repository root. Use the build and publish settings from netlify.toml. All app state remains in the same Supabase project. Do not add service role keys. Permit the final HTTPS login URL in Supabase Auth redirect settings for confirmation emails.

The build creates a public dist folder and a separate Netlify Edge Function that handles session cookies, protected HTML and streamed API traffic. Run npm test && node build-netlify.mjs && node --test edge-tests.mjs to verify. A static folder upload alone does not deploy the Edge Function.

### Enquiry notifications

The Supabase sp-portal function stores requests in the portal first. For email alerts verify the sender domain solutionspathtechnology.com.np in Resend and set SP_RESEND_KEY (sending only) and SP_EMAIL_ENABLED=true in Edge Function secrets. Never put the key in website files. Leave SP_EMAIL_UPDATES unset to limit email to new requests. With delivery disabled, requests remain in the staff inbox. Confirm receipt with a new test request. Delivery logs omit message content and credentials.
