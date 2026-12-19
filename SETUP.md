# Primal AI: accounts and plans setup

Primal AI keeps working the whole time you do this. Accounts turn on once you add
the Supabase settings in Vercel. Plans turn on once you add the Stripe settings.
You can do one part today and the next part tomorrow.

Your site address is **https://primal-ai.vercel.app**. If yours is different, use yours everywhere below.

---

## Part 1: Upload the new files to GitHub

1. Unzip **Primal-AI.zip**.
2. On your Primal-AI GitHub page, click **Add file**, then **Upload files**.
3. Drag in everything from the unzipped folder: `index.html`, `script.js`, `primal-ai.png`,
   the `api` folder, `setup.sql` and this `SETUP.md`.
4. Click **Commit changes**.

---

## Part 2: Supabase (accounts and prompt counting)

### Make the project
1. Go to **supabase.com** and sign in with GitHub.
2. Click **New project**. Name it `primal-ai`, make up a database password (save it somewhere), and click **Create**.
3. Wait about 2 minutes while it builds.

### Make the database
1. Click **SQL Editor** on the left, then **New query**.
2. Open `setup.sql`, copy everything, and paste it in.
3. Click **Run**. You should see "Success".

### Copy your keys
1. Go to **Project Settings**, then **API Keys**.
2. Copy the **Publishable key** (starts with `sb_publishable_`).
3. Copy the **Secret key** (starts with `sb_secret_`). Never share this one.
   - If you only see keys called **anon** and **service_role**, those work too (see Part 5).
4. Copy your **Project URL**. It looks like `https://abcdefgh.supabase.co`. It's on the
   **Data API** page in Project Settings, or under the **Connect** button at the top.

### Tell Supabase your site address
1. Click **Authentication**, then **URL Configuration**.
2. Set **Site URL** to `https://primal-ai.vercel.app`
3. Under **Redirect URLs**, click **Add URL** and add `https://primal-ai.vercel.app/**`
4. Click **Save**.

### Your callback address
Google, GitHub and Apple will each ask for a "callback" or "redirect" address. It is your Project URL plus `/auth/v1/callback`, for example:

`https://abcdefgh.supabase.co/auth/v1/callback`

(Supabase also shows it inside each sign-in option's settings.)

---

## Part 3: Sign-in buttons

### GitHub (easiest, about 3 minutes)
1. On GitHub, click your picture, then **Settings**, **Developer settings**, **OAuth Apps**, **New OAuth App**.
2. Fill in:
   - **Application name:** Primal AI
   - **Homepage URL:** `https://primal-ai.vercel.app`
   - **Authorization callback URL:** your callback address from Part 2
3. Click **Register application**.
4. Copy the **Client ID**. Click **Generate a new client secret** and copy it.
5. In Supabase, go to **Authentication**, then **Sign In / Providers**, then **GitHub**.
6. Turn it on, paste the Client ID and the secret, and click **Save**.

### Google (about 10 minutes)
1. Go to **console.cloud.google.com** and make a new project called `Primal AI`.
2. Open **Google Auth Platform** (it may also be called **OAuth consent screen**) and click **Get started**.
   - App name: Primal AI. Pick your email. Audience: **External**. Finish the steps.
3. Click **Clients**, then **Create client**, then **Web application**.
   - **Authorized JavaScript origins:** `https://primal-ai.vercel.app`
   - **Authorized redirect URIs:** your callback address from Part 2
4. Click **Create**, then copy the **Client ID** and **Client secret**.
5. Go to **Audience** and click **Publish app**, so anyone can sign in (not just test users).
6. In Supabase, go to **Sign In / Providers**, then **Google**. Turn it on, paste both values, and click **Save**.

### Apple (needs the $99/year Apple Developer Program)
1. Join the Apple Developer Program at developer.apple.com.
2. Follow Supabase's guide: https://supabase.com/docs/guides/auth/social-login/auth-apple
3. Apple makes you create a new secret key every 6 months. Put a reminder in your calendar.

**Until Apple is ready**, hide its button: in Vercel, set `SIGNIN_PROVIDERS` to `google,github`.
When Apple works, change it to `google,github,apple`.

---

## Part 4: Stripe (getting paid)

Start in **test mode** (Stripe calls it a Sandbox) so you can try it with fake cards.

### Make the two plans
1. Go to **stripe.com** and make an account.
2. Go to **Product catalog**, then **Add product**.
   - Name: `Primal AI Basic`. Price: **$10**, **Recurring**, **Monthly**. Click **Save**.
3. Open the product and copy its **Price ID** (starts with `price_`). This is your **Basic price ID**.
4. Do the same for `Primal AI Pro` at **$25 monthly**. Copy that **Price ID** too.
5. Do the same for `Primal AI Ultra` at **$50 monthly** (change the price if you want). Copy that **Price ID** too.

### Copy your secret key
1. Go to **Developers**, then **API keys**.
2. Copy the **Secret key** (starts with `sk_test_`). Never share it.

### Connect Stripe to your site (webhook)
1. Go to **Developers**, then **Webhooks**, then **Add destination** (or **Add endpoint**).
2. Endpoint URL: `https://primal-ai.vercel.app/api/stripe-webhook`
3. Select these 4 events:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
4. Save it, then click **Reveal** under **Signing secret** and copy it (starts with `whsec_`).

### Let people change or cancel their plan
1. Go to **Settings**, then **Billing**, then **Customer portal**.
2. Turn on **Cancel subscriptions** and **Switch plans**, and add all three products (Basic, Pro, Ultra).
3. Click **Save**.

### When you're ready for real money
1. Click **Activate account**. Stripe asks for the account owner's legal name, ID and a bank account.
2. Switch to live mode and do Part 4 again (products, secret key, webhook, customer portal).
3. Replace the 4 Stripe settings in Vercel with the live ones.

---

## Part 5: Put the settings in Vercel

In Vercel, open your project, then **Settings**, then **Environment Variables**. Add each one:

| Name | What to paste |
|---|---|
| `SUPABASE_URL` | Your Supabase Project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (`sb_publishable_...`) |
| `SUPABASE_SECRET_KEY` | Supabase secret key (`sb_secret_...`) |
| `STRIPE_SECRET_KEY` | Stripe secret key (`sk_test_...` or `sk_live_...`) |
| `STRIPE_PRICE_BASIC` | Basic price ID (`price_...`) |
| `STRIPE_PRICE_PRO` | Pro price ID (`price_...`) |
| `STRIPE_PRICE_ULTRA` | Ultra price ID (`price_...`) |
| `STRIPE_WEBHOOK_SECRET` | Webhook signing secret (`whsec_...`) |
| `SIGNIN_PROVIDERS` | `google,github` for now (add `,apple` later) |

You should already have `GROQ_API_KEY` and `OWNER_CODE`.

If Supabase only gave you **anon** and **service_role** keys, use the names `SUPABASE_ANON_KEY`
and `SUPABASE_SERVICE_ROLE_KEY` instead of the publishable and secret ones.

**Optional settings** (only add these if you want to change something):

| Name | Default | What it does |
|---|---|---|
| `FREE_PROMPTS` | `40` | Free prompts per month |
| `BASIC_PROMPTS` | `500` | Basic prompts per month |
| `PRO_PROMPTS` | `unlimited` | Pro prompts per month |
| `ULTRA_PROMPTS` | `unlimited` | Ultra prompts per month |
| `BASIC_PRICE_LABEL` | `$10` | Price shown on the plans window |
| `PRO_PRICE_LABEL` | `$25` | Price shown on the plans window |
| `ULTRA_PRICE_LABEL` | `$50` | Price shown on the plans window |
| `MODEL_SPEEDY_NAME` | `Maple 4.8` | Name of the free "Speedy" mode |
| `MODEL_PLUS_NAME` | `Maple 5.2` | Name of the Pro mode |
| `MODEL_ULTRA_NAME` | `Maple 5.2 Ultra` | Name of the Ultra mode |
| `MODEL_SPEEDY` | `openai/gpt-oss-20b` | AI model behind Speedy |
| `MODEL_PLUS` | `openai/gpt-oss-120b` | AI model behind the Pro mode |
| `MODEL_ULTRA` | `openai/gpt-oss-120b` | AI model behind Ultra (change to a premium model if your Groq plan has one) |
| `MODEL_VISION` | `qwen/qwen3.6-27b` | Model used to read uploaded images |
| `TAVILY_API_KEY` | (none) | Turns on web search (option A). Get a free key at tavily.com |
| `BROWSERBASE_API_KEY` | (none) | Turns on web search AND reading links (option B). Key from browserbase.com |
| `ELEVENLABS_API_KEY` | (none) | Turns on the realistic voice. Free key at elevenlabs.io |
| `ELEVENLABS_VOICE_ID` | (Rachel) | Optional: default realistic voice for everyone |
| `ELEVENLABS_MODEL` | `eleven_turbo_v2_5` | Optional: use `eleven_multilingual_v2` for top quality |
| `OWNER_TITLE` | `KING` | What Primal AI calls you in owner mode |

If you change a price in Stripe, change the label here too.

**Last step:** go to **Deployments**, click the **⋯** next to the newest one, and click **Redeploy**.

---

## Modes (Speedy / Ultra)

Primal AI has a mode picker at the bottom-left of the chat, like Claude's model menu:

- **Maple 4.8 (Speedy)** — fast, for everyone, even Free.
- **Maple 5.2** — smarter, needs the **Pro** plan.
- **Maple 5.2 Ultra** — the most powerful, needs the **Ultra** plan.

A locked mode shows a padlock with the plan it needs. Clicking it opens the plans window. You (the owner) can use every mode for free with your owner code.

**To rename a mode or swap its AI**, add the matching `MODEL_*` variable in Vercel (see the table above) and redeploy. No code change needed. To see which AI models your Groq account can use, open console.groq.com and check the Models page, or your key may need a paid Groq plan for the busier ones.

## Images and files

The paperclip button in the chat box attaches **photos and files**. There are three ways to add them:

- **Click the paperclip** and pick a photo or file.
- **Drag and drop** photos or files anywhere onto the chat — a "Drop to attach" box appears.
- **Paste** — copy an image (or a file) and paste it right into the message box.

What Primal AI does with each:

- **Photos / screenshots** (like a code error): it *reads* the image and replies. Reading an image uses a vision model (`qwen/qwen3.6-27b` by default). If your Groq account can't use it, change `MODEL_VISION` in Vercel to a vision model your account allows. Images are shown in the chat but not saved in the browser history (they're large), so reopening an old chat shows a small "image" note.
- **Text and code files** (`.js`, `.py`, `.html`, `.txt`, `.json`, and many more): the file's contents are sent to Primal AI so it can read and debug your code. You can attach up to 5 files at a time; very long files are trimmed to keep things fast.
- **Other file types** (like `.pdf` or `.docx`): not supported yet — it'll say so. For a PDF, a screenshot of the page works.

This is image **reading**, not image **drawing**. Making the AI create pictures needs a separate paid image service.

## Voice chat

There's a microphone button in the chat box. Tapping it opens a call screen where you talk and Primal AI talks back.

- It uses the browser's built-in speech, so there's **no extra cost and no setup**.
- The language defaults to the visitor's device language, and there are pickers for language and voice.
- It works best in **Chrome and Edge**. Firefox can't do voice input (typing still works, and replies can be read aloud). On iPhone, support varies by iOS version.
- The available voices and languages come from each person's own device, so the list differs from phone to phone.

You can also change the spoken voice by typing in the chat box: **/voice list** shows the voices, and **/voice NAME** switches to it. Your choice is saved.

### Realistic voice (recommended — ElevenLabs free tier)

The built-in browser voices sound robotic. For a genuinely realistic voice, add a free ElevenLabs key and Primal AI will use it automatically (it falls back to the browser voice if the key is missing or the monthly free characters run out):

1. Go to **elevenlabs.io**, make a free account.
2. Open your profile menu → **API Keys** → create a key and copy it.
3. In Vercel, add `ELEVENLABS_API_KEY` with that key, and redeploy.

That's it — the voice call now uses the realistic voice. The free tier gives about 10,000 characters a month (plenty for testing).

- **Change the realistic voice:** with ElevenLabs on, `/voice list` shows the realistic voices (Rachel, Adam, Bella, Josh, and more), and `/voice adam` switches to one.
- **Set a default voice for everyone:** add `ELEVENLABS_VOICE_ID` in Vercel (a voice ID from your ElevenLabs "Voices" page).
- **Higher quality vs. speed:** by default it uses the fast `eleven_turbo_v2_5` model. For the most lifelike quality (a bit slower), add `ELEVENLABS_MODEL` = `eleven_multilingual_v2` in Vercel.

When you're in owner mode, Primal AI greets and addresses you as **KING**. To change that word, set `OWNER_TITLE` in Vercel.

## Settings, themes & dark mode

There's a gear icon at the top. It opens Settings, where anyone can pick:

- **Appearance (background):** Cream, Light, Dark, Aurora, Ocean, or Sunset (the last three have a soft glowing background).
- **Accent color:** blue, purple, green, pink, orange, or teal.
- **Font:** Default, System, Rounded, Serif, Mono, or Playful.
- **Text size** and **voice** options.

No setup needed — it's built in, and each person's choice is saved on their device.

**Only you (the owner) can tell Primal AI to change the look.** When you're in owner mode, type or say things like "change the background to dark", "make it purple", "use a rounded font", or "bigger text" — and it changes the app for you. (It can change the background, colors, font, and text size. It can't rearrange or move pieces of the layout around.)

Regular users can't ask the AI to restyle it, but they can still use the **Settings** panel to change *their own* screen. Either way, every change is saved only on that person's own device — nobody can change the look for everyone, and no one can change your view.

## Web search & reading links (optional)

By default Primal AI answers from what it knows. Add one key and it can **search the web** (news, prices, latest versions) and **open links you paste** and read the page. It does this on its own when a question needs it.

Pick **one** of these:

**Option A — Browserbase (recommended: does both search AND reading links)**
1. Go to **browserbase.com**, make a free account.
2. Open **Settings → API Keys** and copy your key (starts with `bb_live_`).
3. In Vercel, add `BROWSERBASE_API_KEY` with that key, and redeploy.

Now Primal AI can both search the web and read any link you paste. For the owner, these show up in the owner guide screen.

**Option B — Tavily (search only)**
1. Go to **tavily.com**, copy your API key (starts with `tvly-`). Free tier.
2. In Vercel, add `TAVILY_API_KEY` with that key, and redeploy.

Notes: if you add the Browserbase key, it's used for search (so you don't need Tavily too). Both have free tiers, but searches and page-reads use credits once you pass the free amount. Image reading doesn't use web search. Reading a link works on normal web pages, not PDFs or pages that need a login.

## Part 6: Try it

1. Open your site and click **Sign in**. Sign in with GitHub or Google.
2. Send a message. The top right should say **39 left**.
3. Click it, choose **Get Pro** (or **Get Ultra**), and pay with Stripe's test card:
   - Card: `4242 4242 4242 4242`
   - Any future date, any 3 numbers for the CVC, any ZIP code
4. You come back to your site, and after a few seconds it says **Pro**.

## If something goes wrong

- **The sign-in button does nothing, or shows an error:** check that the provider is turned on in Supabase, and that the callback address is exactly right.
- **After signing in, it goes back to signed out:** check **Site URL** and **Redirect URLs** in Part 2.
- **You paid, but it still says Free:** in Stripe, go to **Webhooks**, open your endpoint, and look for red errors. Check `STRIPE_WEBHOOK_SECRET` and the two price IDs.
- **"Couldn't check your prompts":** run `setup.sql` again and check `SUPABASE_SECRET_KEY`.
- **You're the owner:** type `/owner YOUR_CODE` in the chat to get unlimited prompts with no sign-in.

## Owner guide screen

The first time you enter your owner code, a screen pops up listing everything you can do as the owner. To see it again anytime, click the **crown button** in the top bar (next to the gear), click the **Owner** badge by the title, or just type `/owner` on its own. Only the owner sees this button.

## Showing up on Google

The site now has the tags Google needs (title, description, preview image, `robots.txt`, and `sitemap.xml`). But Google won't find you on its own — you have to tell it your site exists. Do this once:

1. **If your site is NOT at `primal-ai.vercel.app`:** first change that URL in three places (`index.html` SEO tags, `robots.txt`, and `sitemap.xml`), then redeploy.
2. Go to **search.google.com/search-console** and sign in with your Google account.
3. Click **Add property** → choose **URL prefix** → paste your full site link (e.g. `https://primal-ai.vercel.app`) → **Continue**.
4. Verify you own it. The easiest way on Vercel: pick the **HTML tag** method, copy the `<meta name="google-site-verification" ...>` line it gives you, paste it into `index.html` right under the other `<meta>` tags, redeploy, then click **Verify**.
5. Once verified, open **Sitemaps** in the left menu, type `sitemap.xml`, and click **Submit**.
6. Open **URL Inspection** at the top, paste your site link, and click **Request indexing**.

**Honest expectations:** getting indexed takes anywhere from a few days to a few weeks — it's not instant. And ranking #1 for the exact words "Primal AI" is hard, because other things may share that name and a brand-new site has no reputation yet. Two things help the most: a **custom domain** (like `primalai.com` instead of a `vercel.app` link — it looks more official to Google) and **other sites linking to yours** (share the link anywhere you can). Searching your full link or "Primal AI Primal VR" will find you much sooner than the two words alone.
