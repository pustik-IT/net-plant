-- =====================================================================
-- Dinding & material untuk perhitungan redaman coverage
-- =====================================================================
alter type public.floor_environment add value if not exists 'walls';

create table public.walls (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  floor_id uuid not null references public.floors (id) on delete cascade,
  points jsonb not null check (jsonb_typeof(points) = 'array' and jsonb_array_length(points) >= 2),
  material text not null default 'brick' check (material in ('drywall', 'glass', 'wood', 'brick', 'concrete', 'metal')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index walls_floor_idx on public.walls (floor_id);
create index walls_org_idx on public.walls (organization_id);
create trigger trg_walls_org before insert or update of floor_id, organization_id on public.walls
  for each row execute function private.fill_org_from_floor();
create trigger trg_walls_updated before update on public.walls for each row execute function private.set_updated_at();
create trigger trg_audit_walls after insert or update or delete on public.walls for each row execute function private.audit_change();

alter table public.walls enable row level security;
create policy "walls: lihat" on public.walls for select to authenticated using (organization_id = (select private.current_org_id()));
create policy "walls: tambah" on public.walls for insert to authenticated with check (organization_id = (select private.current_org_id()) and (select private.can_write()));
create policy "walls: ubah" on public.walls for update to authenticated using (organization_id = (select private.current_org_id()) and (select private.can_write())) with check (organization_id = (select private.current_org_id()));
create policy "walls: hapus" on public.walls for delete to authenticated using (organization_id = (select private.current_org_id()) and (select private.can_write()));
revoke all on public.walls from anon;

alter publication supabase_realtime add table public.walls;
