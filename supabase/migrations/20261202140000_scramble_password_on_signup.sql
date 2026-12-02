-- Phase 2.5 hardening: passwords are useless from the very first insert.
--
-- rotate_password_on_confirm only fires when email_confirmed_at changes. If an
-- account were ever created already confirmed (email confirmations switched off
-- in the dashboard, or an admin-created user), a password chosen at sign-up
-- would survive. CallMeNow never signs in with a password, so every new auth
-- user gets a random password hash that nobody knows, whatever was sent.

create or replace function private.guard_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null
    or not exists (select 1 from private.allowed_emails where email = lower(new.email)) then
    raise exception 'Sign-up is closed for this email address.'
      using errcode = '42501', hint = 'signup_closed';
  end if;

  new.encrypted_password := extensions.crypt(
    encode(extensions.gen_random_bytes(32), 'hex'),
    extensions.gen_salt('bf')
  );
  return new;
end;
$$;

revoke all on function private.guard_new_auth_user() from public;
