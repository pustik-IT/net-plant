-- =====================================================================
-- NetPlant — fungsi, trigger, RLS, storage, realtime
-- =====================================================================

-- ---------- Helper akses (dipakai di RLS) ----------
create or replace function private.current_org_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select organization_id from public.profiles where id = (select auth.uid())
$$;

create or replace function private.current_user_role()
returns public.user_role language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid())
$$;

create or replace function private.can_write()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select role in ('admin', 'teknisi') from public.profiles where id = (select auth.uid())), false)
$$;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select role = 'admin' from public.profiles where id = (select auth.uid())), false)
$$;

grant usage on schema private to authenticated;
grant execute on function private.current_org_id(), private.current_user_role(), private.can_write(),
  private.is_admin(), private.is_valid_channel(public.wifi_band, int), private.is_valid_width(public.wifi_band, int)
  to authenticated;

-- ---------- Isi organization_id otomatis dari induk ----------
create or replace function private.fill_org_building()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.organization_id is null then
    new.organization_id := private.current_org_id();
  end if;
  return new;
end $$;

create or replace function private.fill_org_floor()
returns trigger language plpgsql set search_path = '' as $$
begin
  select b.organization_id into new.organization_id from public.buildings b where b.id = new.building_id;
  return new;
end $$;

create or replace function private.fill_org_from_floor()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.floor_id is not null then
    select f.organization_id into new.organization_id from public.floors f where f.id = new.floor_id;
  elsif new.organization_id is null then
    new.organization_id := private.current_org_id();
  end if;
  return new;
end $$;

create or replace function private.fill_org_radio()
returns trigger language plpgsql set search_path = '' as $$
declare v_type public.device_type;
begin
  select d.organization_id, d.type into new.organization_id, v_type from public.devices d where d.id = new.device_id;
  if v_type is distinct from 'access_point' then
    raise exception 'Data radio hanya boleh untuk perangkat bertipe access_point';
  end if;
  return new;
end $$;

-- Panjang kabel (meter) dihitung dari polyline path & skala lantai
create or replace function private.compute_cable()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_scale numeric;
  v_len numeric := 0;
  i int;
  n int := jsonb_array_length(new.path);
begin
  select f.organization_id, f.scale_px_per_m into new.organization_id, v_scale
  from public.floors f where f.id = new.floor_id;
  if n >= 2 and v_scale > 0 then
    for i in 1 .. n - 1 loop
      v_len := v_len + sqrt(
        power((new.path -> i ->> 'x')::numeric - (new.path -> (i - 1) ->> 'x')::numeric, 2) +
        power((new.path -> i ->> 'y')::numeric - (new.path -> (i - 1) ->> 'y')::numeric, 2));
    end loop;
    new.length_m := round(v_len / v_scale, 2);
  end if;
  return new;
end $$;

create trigger trg_buildings_org before insert or update of organization_id on public.buildings
  for each row execute function private.fill_org_building();
create trigger trg_floors_org before insert or update of building_id, organization_id on public.floors
  for each row execute function private.fill_org_floor();
create trigger trg_rooms_org before insert or update of floor_id, organization_id on public.rooms
  for each row execute function private.fill_org_from_floor();
create trigger trg_devices_org before insert or update of floor_id, organization_id on public.devices
  for each row execute function private.fill_org_from_floor();
create trigger trg_radios_org before insert or update of device_id, organization_id on public.ap_radios
  for each row execute function private.fill_org_radio();
create trigger trg_cables_compute before insert or update of path, floor_id, organization_id on public.cables
  for each row execute function private.compute_cable();

-- ---------- Audit log ----------
create or replace function private.audit_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into public.change_logs (organization_id, table_name, record_id, action, changed_by, old_data, new_data)
  values (
    (v_row ->> 'organization_id')::uuid,
    tg_table_name,
    (v_row ->> 'id')::uuid,
    tg_op,
    (select auth.uid()),
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end
  );
  return null;
end $$;

create trigger trg_audit_buildings after insert or update or delete on public.buildings for each row execute function private.audit_change();
create trigger trg_audit_floors after insert or update or delete on public.floors for each row execute function private.audit_change();
create trigger trg_audit_devices after insert or update or delete on public.devices for each row execute function private.audit_change();
create trigger trg_audit_radios after insert or update or delete on public.ap_radios for each row execute function private.audit_change();
create trigger trg_audit_cables after insert or update or delete on public.cables for each row execute function private.audit_change();

-- ---------- User baru & organisasi ----------
-- Saat daftar: metadata "join_code" -> gabung organisasi yang ada;
-- jika tidak ada -> buat organisasi baru (metadata "organization_name") dan jadi admin.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_code text := nullif(upper(trim(new.raw_user_meta_data ->> 'join_code')), '');
  v_org uuid;
  v_role public.user_role := 'viewer';
begin
  if v_code is not null then
    select id into v_org from public.organizations where join_code = v_code;
  end if;

  if v_org is null then
    insert into public.organizations (name)
    values (coalesce(nullif(trim(new.raw_user_meta_data ->> 'organization_name'), ''), 'Organisasi ' || split_part(new.email, '@', 1)))
    returning id into v_org;
    v_role := 'admin';
  elsif not exists (select 1 from public.profiles where organization_id = v_org) then
    v_role := 'admin'; -- anggota pertama organisasi jadi admin
  end if;

  insert into public.profiles (id, organization_id, full_name, email, role)
  values (new.id, v_org, nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), new.email, v_role);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Gabung organisasi lain memakai kode undangan (untuk user yang sudah terdaftar)
create or replace function public.join_organization(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  if (select auth.uid()) is null then raise exception 'Harus login'; end if;
  select id into v_org from public.organizations where join_code = upper(trim(p_code));
  if v_org is null then raise exception 'Kode organisasi tidak ditemukan'; end if;
  update public.profiles
     set organization_id = v_org,
         role = case when exists (select 1 from public.profiles p where p.organization_id = v_org) then 'viewer'::public.user_role else 'admin'::public.user_role end
   where id = (select auth.uid());
  return v_org;
end $$;
revoke execute on function public.join_organization(text) from public, anon;
grant execute on function public.join_organization(text) to authenticated;

-- Cegah eskalasi role / pindah organisasi lewat API
create or replace function private.guard_profile_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new; -- dipanggil dari fungsi security definer / service role
  end if;
  if new.id = (select auth.uid()) then
    if new.role is distinct from old.role or new.organization_id is distinct from old.organization_id then
      raise exception 'Tidak boleh mengubah role atau organisasi sendiri';
    end if;
  else
    if not private.is_admin() or old.organization_id is distinct from private.current_org_id() then
      raise exception 'Hanya admin organisasi yang boleh mengubah anggota';
    end if;
    if new.organization_id is not null and new.organization_id is distinct from old.organization_id then
      raise exception 'Anggota hanya bisa dikeluarkan, tidak dipindah';
    end if;
  end if;
  return new;
end $$;

create trigger trg_profiles_guard before update on public.profiles
  for each row execute function private.guard_profile_update();

-- ---------- RLS ----------
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.buildings enable row level security;
alter table public.floors enable row level security;
alter table public.rooms enable row level security;
alter table public.devices enable row level security;
alter table public.ap_radios enable row level security;
alter table public.cables enable row level security;
alter table public.change_logs enable row level security;

-- Tidak ada akses anonim sama sekali
revoke all on all tables in schema public from anon;

create policy "org: lihat milik sendiri" on public.organizations for select to authenticated
  using (id = (select private.current_org_id()));
create policy "org: admin ubah" on public.organizations for update to authenticated
  using (id = (select private.current_org_id()) and (select private.is_admin()))
  with check (id = (select private.current_org_id()));

create policy "profiles: lihat satu organisasi" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or organization_id = (select private.current_org_id()));
create policy "profiles: ubah diri sendiri / admin" on public.profiles for update to authenticated
  using (id = (select auth.uid()) or ((select private.is_admin()) and organization_id = (select private.current_org_id())))
  with check (true);

-- Policy generik untuk tabel data
do $$
declare t text;
begin
  foreach t in array array['buildings', 'floors', 'rooms', 'devices', 'ap_radios', 'cables'] loop
    execute format('create policy "%1$s: lihat" on public.%1$I for select to authenticated using (organization_id = (select private.current_org_id()))', t);
    execute format('create policy "%1$s: tambah" on public.%1$I for insert to authenticated with check (organization_id = (select private.current_org_id()) and (select private.can_write()))', t);
    execute format('create policy "%1$s: ubah" on public.%1$I for update to authenticated using (organization_id = (select private.current_org_id()) and (select private.can_write())) with check (organization_id = (select private.current_org_id()))', t);
    execute format('create policy "%1$s: hapus" on public.%1$I for delete to authenticated using (organization_id = (select private.current_org_id()) and (select private.is_admin()))', t);
  end loop;
end $$;

create policy "change_logs: lihat" on public.change_logs for select to authenticated
  using (organization_id = (select private.current_org_id()));
revoke insert, update, delete on public.change_logs from authenticated;

-- ---------- Storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('floorplans', 'floorplans', false, 15728640, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']),
  ('device-photos', 'device-photos', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- Path file wajib diawali "<organization_id>/..."
create policy "storage: lihat file organisasi" on storage.objects for select to authenticated
  using (bucket_id in ('floorplans', 'device-photos') and (storage.foldername(name))[1] = (select private.current_org_id())::text);
create policy "storage: unggah file organisasi" on storage.objects for insert to authenticated
  with check (bucket_id in ('floorplans', 'device-photos') and (storage.foldername(name))[1] = (select private.current_org_id())::text and (select private.can_write()));
create policy "storage: ubah file organisasi" on storage.objects for update to authenticated
  using (bucket_id in ('floorplans', 'device-photos') and (storage.foldername(name))[1] = (select private.current_org_id())::text and (select private.can_write()));
create policy "storage: hapus file organisasi" on storage.objects for delete to authenticated
  using (bucket_id in ('floorplans', 'device-photos') and (storage.foldername(name))[1] = (select private.current_org_id())::text and (select private.can_write()));

-- ---------- Realtime ----------
alter publication supabase_realtime add table public.devices, public.cables, public.rooms, public.ap_radios, public.floors;
