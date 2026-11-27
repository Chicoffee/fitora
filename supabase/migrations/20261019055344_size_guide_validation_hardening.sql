-- Size guides inherit items RLS; writes remain restricted to the owning shop.
create or replace function private.valid_size_guide(g jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare r jsonb; k text; v jsonb; seen text[] := '{}';
begin
 if g is null then return true; end if;
 if jsonb_typeof(g)<>'object' or not (g ?& array['unit','basis','rows','image_path']) or
   jsonb_typeof(g->'unit')<>'string' or jsonb_typeof(g->'basis')<>'string' or g->>'unit' not in ('cm','in') or g->>'basis' not in ('body','garment') or
   jsonb_typeof(g->'rows')<>'array' then return false; end if;
 if jsonb_array_length(g->'rows')>50 or octet_length(g::text)>32768 then return false; end if;
 if g->'image_path'<>'null'::jsonb and (jsonb_typeof(g->'image_path')<>'string' or length(g->>'image_path')>300) then return false; end if;
 for r in select value from jsonb_array_elements(g->'rows') loop
   if jsonb_typeof(r)<>'object' or not (r ?& array['size','measurements']) or jsonb_typeof(r->'size')<>'string'
     or length(btrim(r->>'size')) not between 1 and 40 or (r->>'size')=any(seen)
     or jsonb_typeof(r->'measurements')<>'object' or r->'measurements'='{}'::jsonb then return false; end if;
   seen:=array_append(seen,r->>'size');
   for k,v in select * from jsonb_each(r->'measurements') loop
     if k not in ('bust','chest','waist','hips','shoulder','sleeve','inseam','length') or jsonb_typeof(v)<>'number' then return false; end if;
     if (v::text)::numeric<=0 or (v::text)::numeric>1000 then return false; end if;
   end loop;
 end loop;
 return true;
end $$;

