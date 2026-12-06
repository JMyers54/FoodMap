-- Una reseña por (usuario, restaurante); permite editar (upsert desde servidor).
create unique index if not exists resena_restaurante_usuario_restaurante_key
    on public.resena_restaurante (usuario_id, restaurante_id);
