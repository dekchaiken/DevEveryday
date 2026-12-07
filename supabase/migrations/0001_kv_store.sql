-- ฐานข้อมูลกลางของ DevEveryday บน Supabase (Postgres) แทน Upstash Redis
--
-- แนวคิด: เก็บข้อมูลแบบเดียวกับที่โค้ดเดิมใช้ (string / hash / list / zset / set)
-- แล้วเปิดให้เรียกผ่านฟังก์ชันเดียวคือ public.redis_exec(cmds)
-- โค้ดฝั่งเว็บจึงเรียกคำสั่งชุดเดิมได้ โดยไม่ต้องแก้ตรรกะทุกไฟล์
--
-- ความปลอดภัย: ตารางอยู่ในสคีมา kv ซึ่ง PostgREST ไม่เปิดให้เรียกจากภายนอก
-- ฟังก์ชัน redis_exec เรียกได้เฉพาะ service_role (ใช้ที่ฝั่งเซิร์ฟเวอร์เท่านั้น)

create schema if not exists kv;

-- ---------- ตารางเก็บข้อมูล ----------
-- exp = เวลาหมดอายุ (null = ไม่มีวันหมดอายุ) การอ่านจะกรองแถวที่หมดอายุออกเสมอ
create table if not exists kv.s (
  k text primary key,
  v text not null,
  exp timestamptz
);

create table if not exists kv.h (
  k text not null,
  f text not null,
  v text not null,
  exp timestamptz,
  primary key (k, f)
);

create table if not exists kv.l (
  id bigint generated always as identity primary key,
  k text not null,
  pos double precision not null,
  v text not null,
  exp timestamptz
);
create index if not exists l_k_pos on kv.l (k, pos);

create table if not exists kv.z (
  k text not null,
  m text not null,
  score numeric not null,
  exp timestamptz,
  primary key (k, m)
);
create index if not exists z_k_score on kv.z (k, score, m);

create table if not exists kv.st (
  k text not null,
  m text not null,
  exp timestamptz,
  primary key (k, m)
);

create index if not exists s_exp on kv.s (exp) where exp is not null;
create index if not exists h_exp on kv.h (exp) where exp is not null;
create index if not exists l_exp on kv.l (exp) where exp is not null;
create index if not exists z_exp on kv.z (exp) where exp is not null;
create index if not exists st_exp on kv.st (exp) where exp is not null;

alter table kv.s enable row level security;
alter table kv.h enable row level security;
alter table kv.l enable row level security;
alter table kv.z enable row level security;
alter table kv.st enable row level security;

-- ---------- ตัวช่วย ----------
-- แปลงค่าใน JSON เป็นข้อความ (ตัวเลขเก็บเป็นข้อความแบบเดียวกับที่ Redis คืนค่า)
create or replace function kv.t(j jsonb) returns text
language sql immutable parallel safe as $$
  select case
    when j is null or jsonb_typeof(j) = 'null' then null
    when jsonb_typeof(j) = 'string' then j #>> '{}'
    else j::text
  end
$$;

-- แปลงเป็นตัวเลข
create or replace function kv.num(j jsonb) returns numeric
language sql immutable parallel safe as $$
  select case
    when j is null or jsonb_typeof(j) = 'null' then null
    else (kv.t(j))::numeric
  end
$$;

-- ขอบเขตคะแนนของ ZRANGEBYSCORE: "-inf" และ "+inf" คืน null = ไม่จำกัด
create or replace function kv.bound(j jsonb) returns numeric
language sql immutable parallel safe as $$
  select case
    when kv.t(j) is null then null
    when lower(kv.t(j)) in ('-inf', '+inf', 'inf', '-infinity', '+infinity', 'infinity') then null
    else (kv.t(j))::numeric
  end
$$;

-- ลบข้อมูลที่หมดอายุทิ้ง (เรียกเป็นครั้งคราว ไม่ได้เรียกทุกคำสั่ง)
create or replace function kv.gc() returns void
language plpgsql security definer set search_path = kv, pg_temp as $$
begin
  delete from kv.s where exp is not null and exp <= now();
  delete from kv.h where exp is not null and exp <= now();
  delete from kv.l where exp is not null and exp <= now();
  delete from kv.z where exp is not null and exp <= now();
  delete from kv.st where exp is not null and exp <= now();
end;
$$;

-- ---------- ฟังก์ชันหลัก ----------
-- cmds = รายการคำสั่ง เช่น [["GET","key"],["INCR","n"]]
-- คืนผลลัพธ์เป็นรายการเรียงตามคำสั่ง รูปแบบเดียวกับที่ Upstash REST เคยคืนมา
-- ทุกคำสั่งในหนึ่งการเรียกอยู่ในธุรกรรมเดียวกัน (สำเร็จทั้งหมดหรือไม่สำเร็จเลย)
create or replace function public.redis_exec(cmds jsonb)
returns jsonb
language plpgsql
security definer
set search_path = kv, pg_temp
as $$
declare
  res jsonb := '[]'::jsonb;
  c jsonb;
  op text;
  a jsonb;            -- อาร์กิวเมนต์ของคำสั่ง (ไม่รวมชื่อคำสั่ง)
  n int;              -- จำนวนอาร์กิวเมนต์
  key text;
  val jsonb;
  cnt bigint;
  num_res numeric;
  txt text;
  arr jsonb;
  i int;
  flag_nx boolean;
  ttl interval;
  st_i bigint;
  en_i bigint;
  total bigint;
  lo numeric;
  hi numeric;
  withscores boolean;
  newpos double precision;
begin
  if jsonb_typeof(cmds) <> 'array' then
    raise exception 'cmds must be an array';
  end if;

  for c in select * from jsonb_array_elements(cmds) loop
    op := upper(kv.t(c -> 0));
    a := c - 0;
    n := jsonb_array_length(a);
    key := kv.t(a -> 0);
    val := null;

    case op

    -- ===== string =====
    when 'GET' then
      select v into txt from kv.s where k = key and (exp is null or exp > now());
      val := to_jsonb(txt);

    when 'MGET' then
      select coalesce(jsonb_agg(to_jsonb(s.v) order by q.ord), '[]'::jsonb) into val
      from jsonb_array_elements(a) with ordinality q(j, ord)
      left join kv.s s on s.k = kv.t(q.j) and (s.exp is null or s.exp > now());

    when 'SET' then
      flag_nx := false;
      ttl := null;
      i := 2;
      while i < n loop
        txt := upper(kv.t(a -> i));
        if txt = 'NX' then
          flag_nx := true;
          i := i + 1;
        elsif txt = 'XX' then
          i := i + 1;
        elsif txt = 'EX' then
          ttl := make_interval(secs => kv.num(a -> (i + 1))::double precision);
          i := i + 2;
        elsif txt = 'PX' then
          ttl := make_interval(secs => kv.num(a -> (i + 1))::double precision / 1000.0);
          i := i + 2;
        else
          i := i + 1;
        end if;
      end loop;
      delete from kv.s where k = key and exp is not null and exp <= now();
      if flag_nx then
        insert into kv.s (k, v, exp)
        values (key, kv.t(a -> 1), case when ttl is null then null else now() + ttl end)
        on conflict (k) do nothing;
        get diagnostics cnt = row_count;
        val := case when cnt = 1 then to_jsonb('OK'::text) else 'null'::jsonb end;
      else
        insert into kv.s (k, v, exp)
        values (key, kv.t(a -> 1), case when ttl is null then null else now() + ttl end)
        on conflict (k) do update set v = excluded.v, exp = excluded.exp;
        val := to_jsonb('OK'::text);
      end if;

    when 'INCR', 'DECR' then
      delete from kv.s where k = key and exp is not null and exp <= now();
      insert into kv.s as t (k, v)
      values (key, case when op = 'INCR' then '1' else '-1' end)
      on conflict (k) do update
        set v = ((t.v)::numeric + case when op = 'INCR' then 1 else -1 end)::text
      returning (t.v)::numeric into num_res;
      val := to_jsonb(num_res);

    -- เพิ่ม/ลดทีละหลายหน่วย (เหรียญเทศกาลและสิทธิ์แขวนใช้คำสั่งนี้)
    when 'INCRBY', 'DECRBY' then
      delete from kv.s where k = key and exp is not null and exp <= now();
      num_res := kv.num(a -> 1) * case when op = 'INCRBY' then 1 else -1 end;
      insert into kv.s as t (k, v)
      values (key, num_res::text)
      on conflict (k) do update
        set v = ((t.v)::numeric + num_res)::text
      returning (t.v)::numeric into num_res;
      val := to_jsonb(num_res);

    when 'DEL' then
      cnt := 0;
      for i in 0 .. n - 1 loop
        txt := kv.t(a -> i);
        if exists (select 1 from kv.s where k = txt)
          or exists (select 1 from kv.h where k = txt)
          or exists (select 1 from kv.l where k = txt)
          or exists (select 1 from kv.z where k = txt)
          or exists (select 1 from kv.st where k = txt) then
          cnt := cnt + 1;
        end if;
        delete from kv.s where k = txt;
        delete from kv.h where k = txt;
        delete from kv.l where k = txt;
        delete from kv.z where k = txt;
        delete from kv.st where k = txt;
      end loop;
      val := to_jsonb(cnt);

    when 'EXPIRE' then
      ttl := make_interval(secs => kv.num(a -> 1)::double precision);
      cnt := 0;
      update kv.s set exp = now() + ttl where k = key;
      get diagnostics i = row_count; cnt := cnt + i;
      update kv.h set exp = now() + ttl where k = key;
      get diagnostics i = row_count; cnt := cnt + i;
      update kv.l set exp = now() + ttl where k = key;
      get diagnostics i = row_count; cnt := cnt + i;
      update kv.z set exp = now() + ttl where k = key;
      get diagnostics i = row_count; cnt := cnt + i;
      update kv.st set exp = now() + ttl where k = key;
      get diagnostics i = row_count; cnt := cnt + i;
      val := to_jsonb(case when cnt > 0 then 1 else 0 end);

    -- ===== hash =====
    when 'HGET' then
      select v into txt from kv.h where k = key and f = kv.t(a -> 1) and (exp is null or exp > now());
      val := to_jsonb(txt);

    when 'HMGET' then
      select coalesce(jsonb_agg(to_jsonb(h.v) order by q.ord), '[]'::jsonb) into val
      from jsonb_array_elements(a - 0) with ordinality q(j, ord)
      left join kv.h h on h.k = key and h.f = kv.t(q.j) and (h.exp is null or h.exp > now());

    when 'HGETALL' then
      select coalesce(jsonb_agg(x order by x_ord), '[]'::jsonb) into val
      from (
        select unnest(array[to_jsonb(f), to_jsonb(v)]) as x, row_number() over (order by f) * 2 + generate_series(0, 1) as x_ord
        from kv.h where k = key and (exp is null or exp > now())
      ) q;

    when 'HSET' then
      cnt := 0;
      i := 1;
      while i + 1 < n loop
        insert into kv.h (k, f, v) values (key, kv.t(a -> i), kv.t(a -> (i + 1)))
        on conflict (k, f) do update set v = excluded.v;
        get diagnostics st_i = row_count;
        cnt := cnt + st_i;
        i := i + 2;
      end loop;
      val := to_jsonb(cnt);

    when 'HSETNX' then
      delete from kv.h where k = key and f = kv.t(a -> 1) and exp is not null and exp <= now();
      insert into kv.h (k, f, v) values (key, kv.t(a -> 1), kv.t(a -> 2))
      on conflict (k, f) do nothing;
      get diagnostics cnt = row_count;
      val := to_jsonb(cnt);

    when 'HINCRBY' then
      delete from kv.h where k = key and f = kv.t(a -> 1) and exp is not null and exp <= now();
      insert into kv.h as t (k, f, v) values (key, kv.t(a -> 1), kv.t(a -> 2))
      on conflict (k, f) do update set v = ((t.v)::numeric + kv.num(a -> 2))::text
      returning (t.v)::numeric into num_res;
      val := to_jsonb(num_res);

    when 'HDEL' then
      select count(*) into cnt from kv.h where k = key and f in (
        select kv.t(j) from jsonb_array_elements(a - 0) j
      );
      delete from kv.h where k = key and f in (select kv.t(j) from jsonb_array_elements(a - 0) j);
      val := to_jsonb(cnt);

    when 'HKEYS' then
      select coalesce(jsonb_agg(to_jsonb(f) order by f), '[]'::jsonb) into val
      from kv.h where k = key and (exp is null or exp > now());

    when 'HLEN' then
      select count(*) into cnt from kv.h where k = key and (exp is null or exp > now());
      val := to_jsonb(cnt);

    -- ===== list (หัวรายการ = pos น้อยสุด) =====
    when 'LPUSH', 'RPUSH' then
      for i in 1 .. n - 1 loop
        if op = 'LPUSH' then
          select coalesce(min(pos), 0) - 1 into newpos from kv.l where k = key;
        else
          select coalesce(max(pos), 0) + 1 into newpos from kv.l where k = key;
        end if;
        insert into kv.l (k, pos, v) values (key, newpos, kv.t(a -> i));
      end loop;
      select count(*) into cnt from kv.l where k = key;
      val := to_jsonb(cnt);

    when 'LLEN' then
      select count(*) into cnt from kv.l where k = key and (exp is null or exp > now());
      val := to_jsonb(cnt);

    when 'LRANGE' then
      select count(*) into total from kv.l where k = key and (exp is null or exp > now());
      st_i := kv.num(a -> 1)::bigint;
      en_i := kv.num(a -> 2)::bigint;
      if st_i < 0 then st_i := total + st_i; end if;
      if en_i < 0 then en_i := total + en_i; end if;
      if st_i < 0 then st_i := 0; end if;
      if en_i > total - 1 then en_i := total - 1; end if;
      if total = 0 or st_i > en_i then
        val := '[]'::jsonb;
      else
        select coalesce(jsonb_agg(to_jsonb(v) order by pos), '[]'::jsonb) into val
        from (
          select pos, v from kv.l where k = key and (exp is null or exp > now())
          order by pos offset st_i limit (en_i - st_i + 1)
        ) q;
      end if;

    when 'LREM' then
      cnt := kv.num(a -> 1)::bigint;
      if cnt <= 0 then cnt := 1; end if;
      with victims as (
        select id from kv.l where k = key and v = kv.t(a -> 2) order by pos limit cnt
      )
      delete from kv.l where id in (select id from victims);
      get diagnostics cnt = row_count;
      val := to_jsonb(cnt);

    when 'LTRIM' then
      select count(*) into total from kv.l where k = key;
      st_i := kv.num(a -> 1)::bigint;
      en_i := kv.num(a -> 2)::bigint;
      if st_i < 0 then st_i := total + st_i; end if;
      if en_i < 0 then en_i := total + en_i; end if;
      if st_i < 0 then st_i := 0; end if;
      if en_i > total - 1 then en_i := total - 1; end if;
      if total > 0 then
        if st_i > en_i then
          delete from kv.l where k = key;
        else
          with keep as (
            select id from kv.l where k = key order by pos offset st_i limit (en_i - st_i + 1)
          )
          delete from kv.l where k = key and id not in (select id from keep);
        end if;
      end if;
      val := to_jsonb('OK'::text);

    -- ===== zset =====
    when 'ZADD' then
      i := 1;
      flag_nx := false;
      while i < n and upper(coalesce(kv.t(a -> i), '')) in ('NX', 'XX', 'GT', 'LT', 'CH') loop
        if upper(kv.t(a -> i)) = 'NX' then flag_nx := true; end if;
        i := i + 1;
      end loop;
      cnt := 0;
      while i + 1 < n loop
        delete from kv.z where k = key and m = kv.t(a -> (i + 1)) and exp is not null and exp <= now();
        if flag_nx then
          insert into kv.z (k, m, score) values (key, kv.t(a -> (i + 1)), kv.num(a -> i))
          on conflict (k, m) do nothing;
        else
          insert into kv.z (k, m, score) values (key, kv.t(a -> (i + 1)), kv.num(a -> i))
          on conflict (k, m) do update set score = excluded.score;
        end if;
        get diagnostics st_i = row_count;
        cnt := cnt + st_i;
        i := i + 2;
      end loop;
      val := to_jsonb(cnt);

    when 'ZCARD' then
      select count(*) into cnt from kv.z where k = key and (exp is null or exp > now());
      val := to_jsonb(cnt);

    when 'ZSCORE' then
      select score into num_res from kv.z where k = key and m = kv.t(a -> 1) and (exp is null or exp > now());
      val := case when num_res is null then 'null'::jsonb else to_jsonb(num_res::text) end;

    when 'ZREM' then
      select count(*) into cnt from kv.z where k = key and m in (select kv.t(j) from jsonb_array_elements(a - 0) j);
      delete from kv.z where k = key and m in (select kv.t(j) from jsonb_array_elements(a - 0) j);
      val := to_jsonb(cnt);

    when 'ZRANGE', 'ZREVRANGE' then
      withscores := exists (
        select 1 from jsonb_array_elements(a) j where upper(coalesce(kv.t(j), '')) = 'WITHSCORES'
      );
      select count(*) into total from kv.z where k = key and (exp is null or exp > now());
      st_i := kv.num(a -> 1)::bigint;
      en_i := kv.num(a -> 2)::bigint;
      if st_i < 0 then st_i := total + st_i; end if;
      if en_i < 0 then en_i := total + en_i; end if;
      if st_i < 0 then st_i := 0; end if;
      if en_i > total - 1 then en_i := total - 1; end if;
      if total = 0 or st_i > en_i then
        val := '[]'::jsonb;
      else
        with page as (
          select m, score, row_number() over () as rn
          from (
            select m, score from kv.z
            where k = key and (exp is null or exp > now())
            order by case when op = 'ZRANGE' then score end asc,
                     case when op = 'ZRANGE' then m end asc,
                     case when op = 'ZREVRANGE' then score end desc,
                     case when op = 'ZREVRANGE' then m end desc
            offset st_i limit (en_i - st_i + 1)
          ) q
        )
        select coalesce(jsonb_agg(x order by ord), '[]'::jsonb) into val
        from page,
        lateral (
          select unnest(case when withscores then array[to_jsonb(m), to_jsonb(score::text)] else array[to_jsonb(m)] end) as x,
                 rn * 2 + generate_series(0, case when withscores then 1 else 0 end) as ord
        ) e;
      end if;

    when 'ZRANGEBYSCORE' then
      lo := kv.bound(a -> 1);
      hi := kv.bound(a -> 2);
      select coalesce(jsonb_agg(to_jsonb(m) order by score, m), '[]'::jsonb) into val
      from kv.z
      where k = key and (exp is null or exp > now())
        and (lo is null or score >= lo) and (hi is null or score <= hi);

    when 'ZREMRANGEBYSCORE' then
      lo := kv.bound(a -> 1);
      hi := kv.bound(a -> 2);
      delete from kv.z
      where k = key and (lo is null or score >= lo) and (hi is null or score <= hi);
      get diagnostics cnt = row_count;
      val := to_jsonb(cnt);

    -- ===== set =====
    when 'SADD' then
      cnt := 0;
      for i in 1 .. n - 1 loop
        delete from kv.st where k = key and m = kv.t(a -> i) and exp is not null and exp <= now();
        insert into kv.st (k, m) values (key, kv.t(a -> i)) on conflict (k, m) do nothing;
        get diagnostics st_i = row_count;
        cnt := cnt + st_i;
      end loop;
      val := to_jsonb(cnt);

    when 'SCARD' then
      select count(*) into cnt from kv.st where k = key and (exp is null or exp > now());
      val := to_jsonb(cnt);

    when 'PING' then
      val := to_jsonb('PONG'::text);

    else
      raise exception 'unsupported command: %', op;
    end case;

    res := res || jsonb_build_array(coalesce(val, 'null'::jsonb));
  end loop;

  -- เก็บกวาดข้อมูลหมดอายุเป็นครั้งคราว (ไม่ทำทุกครั้ง จะได้ไม่หน่วง)
  if random() < 0.005 then
    perform kv.gc();
  end if;

  return res;
end;
$$;

-- เรียกได้เฉพาะคีย์ฝั่งเซิร์ฟเวอร์ (service_role) เท่านั้น
revoke all on function public.redis_exec(jsonb) from public;
revoke all on function public.redis_exec(jsonb) from anon;
revoke all on function public.redis_exec(jsonb) from authenticated;
grant execute on function public.redis_exec(jsonb) to service_role;

-- ---------- ล้างข้อมูลตามคำนำหน้าคีย์ (ใช้โดย scripts/reset-christmas-data.mjs) ----------
-- ใช้ตอนต้องการเริ่มเทศกาลใหม่ เช่น prefix = 'xmas:' จะลบเฉพาะข้อมูลของระบบคริสต์มาส
create or replace function public.kv_delete_prefix(prefix text)
returns bigint
language plpgsql
security definer
set search_path = kv, pg_temp
as $$
declare
  total bigint := 0;
  c bigint;
begin
  if prefix is null or length(prefix) < 3 then
    raise exception 'prefix too short';
  end if;
  delete from kv.s where k like prefix || '%';
  get diagnostics c = row_count; total := total + c;
  delete from kv.h where k like prefix || '%';
  get diagnostics c = row_count; total := total + c;
  delete from kv.l where k like prefix || '%';
  get diagnostics c = row_count; total := total + c;
  delete from kv.z where k like prefix || '%';
  get diagnostics c = row_count; total := total + c;
  delete from kv.st where k like prefix || '%';
  get diagnostics c = row_count; total := total + c;
  return total;
end;
$$;

revoke all on function public.kv_delete_prefix(text) from public;
revoke all on function public.kv_delete_prefix(text) from anon;
revoke all on function public.kv_delete_prefix(text) from authenticated;
grant execute on function public.kv_delete_prefix(text) to service_role;
