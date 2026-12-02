-- Local development only (runs on `pnpm db:reset`, never on the hosted project).
-- Emails allowed to sign up locally. Codes arrive in Mailpit: http://127.0.0.1:54324
insert into private.allowed_emails (email) values
  ('ana@e2e.test'),
  ('ben@e2e.test'),
  ('me@local.test'),
  ('partner@local.test')
on conflict do nothing;
