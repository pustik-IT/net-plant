-- Saat skala lantai berubah (kalibrasi), hitung ulang panjang semua kabel di lantai tsb.
create or replace function private.recompute_floor_cables()
returns trigger language plpgsql set search_path = '' as $$
declare
  c record;
  v_len numeric;
  i int;
  n int;
begin
  if new.scale_px_per_m is distinct from old.scale_px_per_m and new.scale_px_per_m > 0 then
    for c in select id, path from public.cables where floor_id = new.id loop
      n := jsonb_array_length(c.path);
      v_len := 0;
      if n >= 2 then
        for i in 1 .. n - 1 loop
          v_len := v_len + sqrt(
            power((c.path -> i ->> 'x')::numeric - (c.path -> (i - 1) ->> 'x')::numeric, 2) +
            power((c.path -> i ->> 'y')::numeric - (c.path -> (i - 1) ->> 'y')::numeric, 2));
        end loop;
        update public.cables set length_m = round(v_len / new.scale_px_per_m, 2) where id = c.id;
      end if;
    end loop;
  end if;
  return new;
end $$;

create trigger trg_floors_scale_recompute after update of scale_px_per_m on public.floors
  for each row execute function private.recompute_floor_cables();
