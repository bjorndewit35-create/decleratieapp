-- Kantooradres: standaard begin- of eindpunt bij kilometerdeclaraties.
-- Leesbaar voor iedereen en alleen te wijzigen door de FC via de bestaande RLS op settings.
alter table public.settings
  add column office_address text not null default 'De Tienden 22, 5674 TB Nuenen';
