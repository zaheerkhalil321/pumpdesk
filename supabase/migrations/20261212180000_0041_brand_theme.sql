-- 0041_brand_theme: the company's color theme (Settings > Company > Brand theme) is kept in the database, so every
-- user and every computer sees the same colors. Until now it lived in each browser. Owner and admin change it
-- (the existing company_settings_update policy); everyone in the company reads it.

alter table public.company_settings
  add column brand_theme text not null default 'teal' check (brand_theme in ('teal', 'orange', 'slate', 'blue'));

grant update (brand_theme) on public.company_settings to authenticated;
