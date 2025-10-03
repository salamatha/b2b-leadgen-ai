-- Facets by search category (companies/people/jobs/posts)

-- master defs
create table if not exists app_facet_def (
  id bigserial primary key,
  category text not null,
  facet_key text not null,
  label text not null,
  type text not null,
  is_static boolean not null default true,
  is_active boolean not null default true,
  priority int not null default 100,
  help_text text,
  constraint app_facet_def_category_check check (category in ('companies','people','jobs','posts')),
  constraint app_facet_def_type_check check (type in ('text','single','multi','range','bool')),
  constraint app_facet_def_unique unique (category, facet_key)
);

-- facet options
create table if not exists app_facet_option (
  id bigserial primary key,
  facet_id bigint not null references app_facet_def(id) on delete cascade,
  code text not null,
  display_name text not null,
  is_active boolean not null default true,
  sort_order int not null default 100,
  constraint app_facet_option_unique unique (facet_id, code)
);

create index if not exists idx_app_facet_option_name on app_facet_option (lower(display_name));

-- option aliases
create table if not exists app_facet_option_alias (
  id bigserial primary key,
  option_id bigint not null references app_facet_option(id) on delete cascade,
  alias text not null,
  constraint app_facet_option_alias_unique unique (option_id, alias)
);

create index if not exists idx_app_facet_alias on app_facet_option_alias (lower(alias));

-- user history
create table if not exists app_search_history (
  id bigserial primary key,
  user_id text not null,
  category text not null,
  facets jsonb not null default '{}',
  created_at timestamptz not null default now(),
  constraint app_search_history_category_check check (category in ('companies','people','jobs','posts'))
);

create index if not exists idx_app_search_history_user on app_search_history (user_id, created_at desc);

-- lookup view (options + aliases)
create or replace view vw_app_facet_option_lookup as
select o.id as option_id, d.category, d.facet_key, o.code, o.display_name, lower(o.display_name) as dn_lower
from app_facet_option o join app_facet_def d on d.id=o.facet_id
where o.is_active and d.is_active
union all
select a.option_id, d.category, d.facet_key, o.code, o.display_name, lower(a.alias) as dn_lower
from app_facet_option_alias a
join app_facet_option o on o.id=a.option_id
join app_facet_def d on d.id=o.facet_id
where o.is_active and d.is_active;
