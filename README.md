# The Artify — Art Gallery Website

Brand: **The Artify** · Artist: Tanvi Patel (About section)

Cinematic art gallery: Rajasthani blue door reveal, four seasons, cat
statement scene, complete collection of 9 original works, commission
inquiries, and "What do you see?" perspectives. One artwork, many
perspectives — what you see is a reflection of your own aura.

## What it does
- Public gallery with the 9 default artworks embedded (`images.js`), filters,
  artwork story modal, perspective responses saved to the database.
- Commission inquiry form → saved to database, seen in admin.
- Admin dashboard at `/admin.html` (password login, not linked publicly):
  inquiries with status, artwork upload from phone/computer gallery
  (title/category/story), perspective responses.
- Uploaded artwork photos are stored in PostgreSQL, so they survive deploys.
- Security: scrypt password hash, signed HttpOnly session cookie, login and
  form rate limits, CSRF origin check, CSP/security headers, parameterized
  SQL, magic-byte photo validation, secrets only in environment variables.

## Stack
Express + PostgreSQL (`pg`), one service serves website + API + admin.
GSAP + ScrollTrigger + Lenis (local vendor files) for motion.

## Deploy (Tanvi ke steps)
1. **GitHub repo banao** — name: `The-Artify` (public). Muse ko
   GitHub App access do, code push ho jayega. (Assets folder ki JPGs bhi
   repo me jayengi; website embedded `images.js` se bhi chalti hai.)
2. **Neon database** — neon.tech par naya project banao, region
   **AWS Asia Pacific 1 (Singapore)** chuno, connection string copy karo.
   Kisi ko bhejna mat — seedha Render me paste karna hai.
3. **Admin password hash** — apne laptop par repo folder me:
   `npm install` phir `npm run hash-password`, apna password type karo,
   printed hash copy karo. Password kisi ko mat bhejo.
4. **Render Blueprint** — Render Dashboard → New → Blueprint → `The-Artify`
   repo select karo. Jab env vars mange:
   - `DATABASE_URL` = Neon connection string
   - `ADMIN_USERNAME` = `admin` (ya apna chosen username)
   - `ADMIN_PASSWORD_HASH` = step 3 wala hash
   - `SESSION_SECRET` = Render khud generate karega
   - `NODE_ENV` = `production` (pehle se set hai)
5. Deploy ke baad website `https://artify.onrender.com` par live hogi
   (agar `artify` naam pehle se liya hua ho to Render khud suffix jod
   dega, jaise `artify-xxxx.onrender.com`), admin usi address par
   `/admin.html`.
6. Test: inquiry form bharo → admin me dikhna chahiye; ek artwork upload
   karke gallery me check karo; kisi painting par perspective likh kar
   admin me dekho.

Tables pehli baar apne aap ban jate hain (`CREATE TABLE IF NOT EXISTS`);
code deploy se admin data kabhi erase nahi hota.

## Local run / test
```
npm install
npm test
npm start   # http://localhost:3000 (bina DATABASE_URL ke in-memory)
```

## Maintenance
- Neon free database ka mahine me ek baar export/backup le lo.
- Mahine me ek baar `npm outdated` se package updates check karo.
- Custom domain baad me Render se jod sakte hain.

## Aura picker + Perspective wall
- "Your aura" floating picker: 8 curated aura colours shift site accents via CSS variables (ice silver / deep aubergine base stays), remembered in localStorage, reset option.
- Perspective wall (`#wall`): public `GET /api/perspectives` returns latest 60 perspectives (artwork title, message, date — no names/personal data). New "What do you see?" submissions appear on the wall immediately. Empty state invites the first perspective. Admin can still delete perspectives.
