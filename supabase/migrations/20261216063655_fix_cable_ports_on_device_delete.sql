-- Perbaikan: saat perangkat/port dihapus, kaitan port pada kabel ikut dilepas (sebelumnya menolak penghapusan)
create or replace function private.validate_cable_ports()
returns trigger language plpgsql set search_path = '' as $$
declare v_dev uuid; v_name text;
begin
  -- Ujung kabel dilepas (mis. perangkat dihapus) → lepas juga port-nya
  if new.from_device_id is null then new.from_port_id := null; end if;
  if new.to_device_id is null then new.to_port_id := null; end if;

  if new.from_port_id is not null and new.to_port_id is not null and new.from_port_id = new.to_port_id then
    raise exception 'Port asal dan tujuan tidak boleh sama';
  end if;

  if new.from_port_id is not null then
    select device_id, name into v_dev, v_name from public.device_ports where id = new.from_port_id;
    if v_dev is null then
      new.from_port_id := null; -- port sedang dihapus
    elsif v_dev is distinct from new.from_device_id then
      raise exception 'Port asal bukan milik perangkat asal';
    elsif exists (select 1 from public.cables c where c.id <> new.id
               and (c.from_port_id = new.from_port_id or c.to_port_id = new.from_port_id)) then
      raise exception 'Port % sudah dipakai kabel lain', v_name;
    else
      new.from_port := v_name;
    end if;
  end if;

  if new.to_port_id is not null then
    select device_id, name into v_dev, v_name from public.device_ports where id = new.to_port_id;
    if v_dev is null then
      new.to_port_id := null;
    elsif v_dev is distinct from new.to_device_id then
      raise exception 'Port tujuan bukan milik perangkat tujuan';
    elsif exists (select 1 from public.cables c where c.id <> new.id
               and (c.from_port_id = new.to_port_id or c.to_port_id = new.to_port_id)) then
      raise exception 'Port % sudah dipakai kabel lain', v_name;
    else
      new.to_port := v_name;
    end if;
  end if;
  return new;
end $$;
