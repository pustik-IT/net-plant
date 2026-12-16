-- =====================================================================
-- Daftar harga untuk estimasi biaya (BOM)
-- =====================================================================
create table public.price_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  item_key text not null check (char_length(item_key) between 1 and 200),
  label text not null check (char_length(label) between 1 and 200),
  unit text not null default 'unit' check (char_length(unit) between 1 and 20),
  unit_price numeric(14,2) not null default 0 check (unit_price >= 0),
  -- untuk item tambahan (jasa, aksesori): jumlah diisi manual; null = dihitung dari data
  quantity numeric(12,2) check (quantity is null or quantity >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index price_items_key_uniq on public.price_items (organization_id, item_key);
create trigger trg_price_items_org before insert on public.price_items for each row execute function private.fill_org_current();
create trigger trg_price_items_updated before update on public.price_items for each row execute function private.set_updated_at();
create trigger trg_audit_price_items after insert or update or delete on public.price_items for each row execute function private.audit_change();

alter table public.price_items enable row level security;
create policy "price_items: lihat" on public.price_items for select to authenticated using (organization_id = (select private.current_org_id()));
create policy "price_items: tambah" on public.price_items for insert to authenticated with check (organization_id = (select private.current_org_id()) and (select private.can_write()));
create policy "price_items: ubah" on public.price_items for update to authenticated using (organization_id = (select private.current_org_id()) and (select private.can_write())) with check (organization_id = (select private.current_org_id()));
create policy "price_items: hapus" on public.price_items for delete to authenticated using (organization_id = (select private.current_org_id()) and (select private.can_write()));
revoke all on public.price_items from anon;
