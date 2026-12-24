// Kinbar's own Supabase project (accounts and backup, build 22). Both values are public by
// design: the publishable key can do nothing without a login, and row-level security keeps every
// lifter's rows to their own login (ops/accounts/kinbar-schema.sql). The secret key never goes
// in the app or the repo.
export const SUPABASE_URL = 'https://ufbjfehthmminwimdyss.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_TLH2MYVL9OeHYMyp7QTAiw_ITbMRiIp';
// Google Cloud project "Kinbar": the web client. The Android client is matched by Google from the
// app ID and signing key, so it isn't listed here.
export const GOOGLE_WEB_CLIENT_ID = '934391006228-q1uokg1evltlrhdfv5255ot2li4g8911.apps.googleusercontent.com';
