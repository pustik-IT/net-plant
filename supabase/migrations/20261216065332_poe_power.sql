-- =====================================================================
-- PoE: konsumsi daya AP/perangkat, port patch panel dua sisi
-- =====================================================================
alter table public.ap_models add column power_max_w numeric(5,1) check (power_max_w is null or (power_max_w > 0 and power_max_w <= 100));
alter table public.devices add column power_draw_w numeric(5,1) check (power_draw_w is null or (power_draw_w > 0 and power_draw_w <= 100));
comment on column public.ap_models.power_max_w is 'Konsumsi daya maksimum (W) menurut datasheet';
comment on column public.devices.power_draw_w is 'Konsumsi daya PoE perangkat (W); mengganti nilai katalog';

-- Port perangkat pasif (patch panel, LAN port) boleh dipakai 2 kabel: sisi depan & belakang
create or replace function private.validate_cable_ports()
returns trigger language plpgsql set search_path = '' as $$
declare v_dev uuid; v_name text; v_type public.device_type; v_used int;
begin
  if new.from_device_id is null then new.from_port_id := null; end if;
  if new.to_device_id is null then new.to_port_id := null; end if;

  if new.from_port_id is not null and new.to_port_id is not null and new.from_port_id = new.to_port_id then
    raise exception 'Port asal dan tujuan tidak boleh sama';
  end if;

  if new.from_port_id is not null then
    select p.device_id, p.name, d.type into v_dev, v_name, v_type
      from public.device_ports p join public.devices d on d.id = p.device_id where p.id = new.from_port_id;
    if v_dev is null then
      new.from_port_id := null;
    elsif v_dev is distinct from new.from_device_id then
      raise exception 'Port asal bukan milik perangkat asal';
    else
      select count(*) into v_used from public.cables c
       where c.id <> new.id and (c.from_port_id = new.from_port_id or c.to_port_id = new.from_port_id);
      if v_used >= (case when v_type in ('patch_panel', 'lan_port') then 2 else 1 end) then
        raise exception 'Port % sudah dipakai kabel lain', v_name;
      end if;
      new.from_port := v_name;
    end if;
  end if;

  if new.to_port_id is not null then
    select p.device_id, p.name, d.type into v_dev, v_name, v_type
      from public.device_ports p join public.devices d on d.id = p.device_id where p.id = new.to_port_id;
    if v_dev is null then
      new.to_port_id := null;
    elsif v_dev is distinct from new.to_device_id then
      raise exception 'Port tujuan bukan milik perangkat tujuan';
    else
      select count(*) into v_used from public.cables c
       where c.id <> new.id and (c.from_port_id = new.to_port_id or c.to_port_id = new.to_port_id);
      if v_used >= (case when v_type in ('patch_panel', 'lan_port') then 2 else 1 end) then
        raise exception 'Port % sudah dipakai kabel lain', v_name;
      end if;
      new.to_port := v_name;
    end if;
  end if;
  return new;
end $$;
