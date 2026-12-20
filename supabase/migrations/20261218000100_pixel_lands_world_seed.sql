-- Початковий світ «main»: карта world 240×96, чанки 40×32 (6×3 = 18 чанків), усі клітинки нічиї.
-- Сервер також створює його сам при першому запиті (ensureWorld), тож цей файл — лише страховка.
insert into public.pl_world_meta (world_id, map_id, w, h, chunk_w, chunk_h)
values ('main', 'world', 240, 96, 40, 32)
on conflict (world_id) do nothing;

insert into public.pl_world_chunks (world_id, chunk_id, owners)
select 'main', g.id,
       replace(encode(decode(repeat('00', 40 * 32 * 2), 'hex'), 'base64'), E'\n', '')
from generate_series(0, 6 * 3 - 1) as g(id)
on conflict (world_id, chunk_id) do nothing;
