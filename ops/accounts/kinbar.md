# Kinbar accounts and backup

How Kinbar's login and cloud backup are set up. The app code is `mobile/src/account/`.

## Supabase
- Project "Kinbar", ref `ufbjfehthmminwimdyss` (us-east-2, free plan). The older project in the same organization belongs to the old Lift Log app: leave it alone.
- Tables and rules: `kinbar-schema.sql` (applied as migration `kinbar_accounts_backup`). `kinbar_profiles` holds one row per person, `kinbar_workouts` one row per workout. Row-level security lets people read and write only their own rows. A trigger drops any copy older than the one already stored.
- `delete_my_account()` deletes the caller's login; their rows go with it. The security advisor warns that logged-in people can call it, which is the point.
- Google provider is on, with the web client ID first and the Android one second. No client secret is needed for login inside the app.
- Only the publishable key is in the app. Never add a secret or service key.

## Google
- Google Cloud project `kinbar`, in testing mode: only test users on the Audience page can log in until it is published.
- The Android client is for `com.nheil.kinbar.V2` and the dev signing key. The store app needs its own.

## Checked
- 2026-12-23/24, in the database with two throwaway users, rolled back: one account sees none of the other's rows and can't write as them; without a login nothing is readable; an older copy never replaces a newer one; deleting an account removes only its own rows.
- 2026-12-24, on the live server: no login means no access, and a made-up Google token is refused.
- Not yet checked: a real Google login on a phone.

## Later
- Email codes need our own sender address. A web page to delete an account, Terms and a privacy policy are needed before launch. Free projects pause after a week unused, so move to Pro before real users.
