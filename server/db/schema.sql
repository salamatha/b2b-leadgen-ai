-- GEO areas (country/state/city/region)
create table if not exists linkedin_geo (
  code text primary key,                -- LinkedIn geo code (string id)
  name text not null,                   -- canonical display name
  kind text not null check (kind in ('country','state','province','city','region','metro','other')),
  parent_code text references linkedin_geo(code) on delete set null,
  updated_at timestamptz default now()
);
create table if not exists linkedin_geo_alias (
  alias text primary key,
  geo_code text not null references linkedin_geo(code) on delete cascade
);
create index if not exists idx_geo_alias_lower on linkedin_geo_alias (lower(alias));
create index if not exists idx_geo_name_lower on linkedin_geo (lower(name));

-- INDUSTRIES
create table if not exists linkedin_industry (
  code text primary key,                -- LinkedIn industry code
  name text not null,                   -- your display label
  source_label text,                    -- optional: official label
  parent_code text references linkedin_industry(code) on delete set null,
  updated_at timestamptz default now()
);
create table if not exists linkedin_industry_alias (
  alias text primary key,
  industry_code text not null references linkedin_industry(code) on delete cascade
);
create index if not exists idx_ind_alias_lower on linkedin_industry_alias (lower(alias));
create index if not exists idx_ind_name_lower on linkedin_industry (lower(name));

-- TITLES (canonical + aliases)
create table if not exists linkedin_title (
  canonical text primary key
);
create table if not exists linkedin_title_alias (
  alias text primary key,
  canonical text not null references linkedin_title(canonical) on delete cascade
);
create index if not exists idx_title_alias_lower on linkedin_title_alias (lower(alias));

-- SIZE BUCKETS (A..H)
create table if not exists linkedin_company_size (
  bucket text primary key check (bucket in ('A','B','C','D','E','F','G','H')),
  min_employees int,
  max_employees int,
  label text
);
insert into linkedin_company_size(bucket,min_employees,max_employees,label) values
('A',1,10,'1–10'),
('B',11,50,'11–50'),
('C',51,200,'51–200'),
('D',201,500,'201–500'),
('E',501,1000,'501–1K'),
('F',1001,5000,'1K–5K'),
('G',5001,10000,'5K–10K'),
('H',10001,null,'10K+')
on conflict (bucket) do nothing;

-- NETWORK (People facet)
create table if not exists linkedin_network (
  code text primary key check (code in ('F','S','O')),
  label text not null
);
insert into linkedin_network(code,label) values
('F','1st-degree'),('S','2nd-degree'),('O','3rd+')
on conflict (code) do nothing;

-- LOOKUP VIEWS (canonical + alias)
create or replace view vw_linkedin_geo_lookup as
select g.name as name, g.code, g.kind from linkedin_geo g
union all
select a.alias as name, g.code, g.kind
from linkedin_geo_alias a join linkedin_geo g on g.code=a.geo_code;

create or replace view vw_linkedin_industry_lookup as
select i.name as name, i.code from linkedin_industry i
union all
select a.alias as name, i.code
from linkedin_industry_alias a join linkedin_industry i on i.code=a.industry_code;

create or replace view vw_linkedin_title_lookup as
select t.canonical as name, t.canonical from linkedin_title t
union all
select a.alias as name, a.canonical from linkedin_title_alias a;

-- =========================
-- APP FACETS (unified)
-- =========================
-- Categories are 'companies' | 'people' | 'jobs' | 'posts'
create table if not exists app_facet_def (
  id bigserial primary key,
  category text not null check (category in ('companies','people','jobs','posts')),
  facet_key text not null,                         -- e.g., 'companyHqGeo','industryCompanyVertical','companySize','title','network','keywords'
  label text not null,                             -- display label
  type text not null check (type in ('text','single','multi','range','bool')),
  is_static boolean not null default true,         -- static option set lives in DB (true), or free text (false)
  is_active boolean not null default true,
  priority int not null default 100,
  help_text text,
  unique (category, facet_key)
);

-- Options for facets (for type 'single'/'multi')
create table if not exists app_facet_option (
  id bigserial primary key,
  facet_id bigint not null references app_facet_def(id) on delete cascade,
  code text not null,                              -- the value to send to LinkedIn (e.g., '104305776','96','C','F','CTO')
  display_name text not null,                      -- canonical name shown to users
  is_active boolean not null default true,
  sort_order int not null default 100,
  unique (facet_id, code)
);
create index if not exists idx_app_facet_option_name on app_facet_option (lower(display_name));

-- Aliases for options (mapping user words → option)
create table if not exists app_facet_option_alias (
  id bigserial primary key,
  option_id bigint not null references app_facet_option(id) on delete cascade,
  alias text not null,
  unique (option_id, lower(alias))
);
create index if not exists idx_app_facet_alias on app_facet_option_alias (lower(alias));

-- Lookup views (option + alias)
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

-- User search history (for AI suggestions)
create table if not exists app_search_history (
  id bigserial primary key,
  user_id text not null,
  category text not null check (category in ('companies','people','jobs','posts')),
  facets jsonb not null default '{}',              -- normalized facets { facet_key: [codes] | string }
  created_at timestamptz not null default now()
);
create index if not exists idx_app_search_history_user on app_search_history (user_id, created_at desc);
