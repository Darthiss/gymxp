# Accounts: the owner's guide

What the owner does by hand for [Phase A](../ROADMAP.md#phase-a-private-accounts) and the people after it, in order. Everything else is code, built on branches as usual. Each section says when it's needed.

**Where this stands:** steps 1 to 5 were done in November 2026. They stay here in case a project ever has to be set up again. Step 6 is next, when she's ready.

**Never paste into chat or commit:** the database passwords, a secret key (`sb_secret_…`) or the Gmail app password. The project URL and the publishable key (`sb_publishable_…`) are public by design. They only work within the database's rules, so they can go in the repo.

## 1. Create the projects

1. Go to [supabase.com](https://supabase.com) and sign up. **Continue with GitHub** is quickest. When it asks for an organization, choose the **Free** plan.
2. Create a **new project** named `Bro`:
   - **GitHub (optional):** leave it empty. The database barely changes, since each person's data is one sealed blob, so a one-time SQL paste beats giving Supabase access to the repo. It can be connected later.
   - **Database password:** generate one, press **Copy** and save it in your password manager before creating. The app never uses it; the nightly backup does (step 4).
   - **Region:** press **Need a specific region?** and choose South America (São Paulo) if it's listed, otherwise **Americas**. It can't be changed later.
   - **Data access:** keep **Enable Data API** on, since the app talks to the database through it. Leave **Grant API access to new tables automatically** off, since the setup file grants only what the app needs. Turn **Enable RLS on new tables automatically** on, so any new table starts locked.
   - Leave **Advanced configuration** as it is. It takes a couple of minutes to start.
3. Create a second project the same way, named `Bro test`, with its own password. Development and rehearsals use it, so real accounts are never touched. The free plan allows exactly two projects.
4. In **each** project, open **Authentication**, then the sign-in settings:
   - **Allow new users to sign up:** off for now. It goes back on in step 3, once the guest list is in place.
   - **Email** sign-in: on. **Confirm email:** off. The guest list replaces it, and confirmation links open in Safari instead of the installed app.
   - Leave the password rules alone. The app checks the real password itself, and Supabase only ever sees a long derived secret.
5. Copy each project's **Project URL** and **publishable key** and send them over. Both are under **Project Settings**: **Data API** for the URL, **API Keys** for the key. The app needs the URL without `/rest/v1`. Both projects are now recorded in `src/lib/supabaseConfig.ts`.

A free project pauses after a week without activity. The nightly backup (step 4) keeps `Bro` awake, but `Bro test` can still pause. That's harmless: press **Restore** in the dashboard when it's needed.

## 2. With A.4: an email sender for password resets

Only **Forgot password** needs this. The reset email has to carry a code typed into the app instead of a link, and on the free plan Supabase only lets you edit its emails when they go through your own mail account.

1. Create a new Gmail account just for Bro. Keeping it separate means its app password can't reach your own mail.
2. In that Google account, open **Security**, turn on **2-Step Verification**, then search for **App passwords** and create one named "Supabase". Copy the 16 characters.
3. In each project, open **Authentication**, then **Emails**, then **SMTP Settings**, and enable custom SMTP:
   - **Sender email:** the new Gmail. **Sender name:** Bro.
   - **Host:** `smtp.gmail.com`. **Port:** `465`.
   - **Username:** the new Gmail. **Password:** the app password.
4. Still in **Emails**, open the **Reset password** template. It shows a code instead of a link:
   - **Subject:** `Your Bro reset code`
   - **Body:**
     ```html
     <h2>Reset your Bro password</h2>
     <p>Type this code in the app:</p>
     <p style="font-size:28px;font-weight:700;letter-spacing:4px">{{ .Token }}</p>
     <p>You'll also need your recovery key. The code works for one hour.</p>
     <p>If you didn't ask for this, ignore this email. Your account is safe.</p>
     ```
5. Save, then try **Forgot password** in the app against `Bro test` first.

## 3. With A.4: database setup and the guest list

Do `Bro test` first. `Bro` follows once the rehearsal works.

1. Open the **SQL Editor**, start a new query, paste all of [`supabase/setup.sql`](../supabase/setup.sql) and press **Run**. It should end with "Success. No rows returned". It's safe to run again later.
2. Open **Authentication**, then **Hooks**, and add a **Before User Created** hook. Choose **Postgres**, schema `public`, function `check_guest_list`, and save.
3. Add yourself to the guest list: **Table Editor**, the `guests` table, **Insert row**, your email in `email`, then save.
4. Turn **Allow new users to sign up** back on.

To check it: creating an account with an email that isn't on the list should fail with "This email isn't on the guest list yet".

## 4. With A.5: run the setup again, and the nightly backup

**Run the setup again,** in `Bro test` and then `Bro`: paste all of [`supabase/setup.sql`](../supabase/setup.sql) into the **SQL Editor** and press **Run**. A.5 adds account deletion to it. Nothing else needs to change.

**The backup,** for `Bro` only:

1. Have the `Bro` database password from step 1 at hand. If it's lost, reset it under **Project Settings**, **Database**, and wait a few minutes before the first run.
2. In your **private** data repo on GitHub, open **Settings**, then **Secrets and variables**, then **Actions**, and add a repository secret named `SUPABASE_DB_PASSWORD` holding just the password, exactly as it is: no brackets, no spaces.
3. Still in that repo, choose **Add file**, then **Create new file**, name it `.github/workflows/backup.yml`, paste all of [`supabase/backup.yml`](../supabase/backup.yml) and commit it.
4. Open the repo's **Actions** tab, choose **Backup Bro accounts**, then **Run workflow**. In about a minute it should finish green, with a `bro-backup-1` artifact at the bottom of the run.

From then on it runs every night and each copy is kept 30 days. Everything in it is sealed, so it's unreadable without each person's key, and the nightly query keeps the project from pausing. Never put this workflow in a public repo: the wrapped keys would be open to slow password guessing.

## 5. With A.6: move your data

The app does the move itself, including your machine photos.

1. Finish any workout in progress.
2. Open **Settings** and find **Move to a Bro account**. Tap **Start the move**.
3. Type your email, which is on the guest list, and let iPhone suggest a new password and save it. Tap **Move my data**. The app creates the account, copies your photos and log, then reads them back from the server to check nothing's missing.
4. **Save the recovery key** it shows: in the Passwords app, and a second copy off the phone, such as on paper at home. Tick the box.
5. Tap **Switch this phone to the account**. The app restarts signed in to it.
6. Check that workouts, weigh-ins, level and stars match what you had. On any other device you use, choose **Remove Bro from this device**, then sign in.

Your GitHub repo isn't touched, and stays as an archive. Use the account for a week or two; after that, the GitHub path comes out of the app (A.7).

## 6. With S.3: add her

1. Add her email to the `guests` table, as in step 3.
2. On her iPhone, open the app's link in **Safari**, tap **Share**, then **Add to Home Screen**.
3. Open Bro **from the Home Screen**, not from Safari, and tap **Create account**. iPhone suggests a strong password and saves it.
4. Save her recovery key in Passwords, and a second copy somewhere else. Without her password and that key, nobody can open her data, you included.
5. **Settings** first: sex, height and birth year, since they pick the formulas. Then a weekly goal she can keep, and her routine.

## 7. With S.6: friends

The same as step 6, one person at a time.

## What to tell people

> Your log is locked on your phone before it's uploaded. I run the server, but all I can see is your email and when you last synced. If you forget your password, your recovery key gets you back in. If you lose both, the data is gone, because nobody else has a key. You can export everything or delete your account from Settings at any time.

## If something goes wrong

- **Supabase emails that a project will pause:** the backup didn't run. Check the **Actions** tab in the data repo. If it already paused, press **Restore**; the data is kept.
- **Someone forgot their password:** **Forgot password** in the app emails them a code. With the code and their recovery key, they set a new one. You can't do it for them, by design.
- **A lost or stolen phone:** they sign in on the new phone and everything comes back from the server. Changing the password signs out other devices.
- **Removing someone:** delete their email from `guests`. They can delete their own account in Settings (Account, Delete account), or you can delete the user under **Authentication**, **Users**, which removes their data with it. Their photos stay in Storage in that case: delete their folder in the `photos` bucket too.
