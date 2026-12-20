# Solutions Path Technology · staging

Node 24, no dependency installation required. Run npm test and then npm start locally. Visit http://localhost:3000/ or use Start.cmd on Windows.

## Deploy

Connect the GitHub repository in Render using the staging branch and render.yaml. Choose the free web service. Render supplies PORT and RENDER_EXTERNAL_URL. Leave APP_ORIGIN unset for the default Render hostname. Add the exact HTTPS origin to the Supabase Auth redirect allow list for account confirmation. Check /healthz and verify sign-in. This branch is marked noindex. It uses the existing Supabase project, so changes made in the CMS and portal affect shared data.

## Daily development

Clone once with git clone --single-branch --branch staging https://github.com/Pradeepshah243/solutionspathtech.git
Run git pull --ff-only before editing. Run npm test, stage the intended files with git add, review git diff --cached, commit and run git push origin staging. After Render is linked, successful builds replace the staging website. Changes to Supabase functions require a separate deployment.

This repository is public. Never commit real client records, credentials, local database files, unpublished profiles or exports. The bundled defaults are public fallback content. The project module uses the Supabase publishable key. Server credentials remain in Supabase.
