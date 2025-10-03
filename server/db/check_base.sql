select 'linkedin_company_size' tbl, to_regclass('public.linkedin_company_size') is not null as exists
union all select 'linkedin_network', to_regclass('public.linkedin_network') is not null
union all select 'linkedin_geo', to_regclass('public.linkedin_geo') is not null
union all select 'linkedin_geo_alias', to_regclass('public.linkedin_geo_alias') is not null
union all select 'linkedin_industry', to_regclass('public.linkedin_industry') is not null
union all select 'linkedin_industry_alias', to_regclass('public.linkedin_industry_alias') is not null
union all select 'linkedin_title', to_regclass('public.linkedin_title') is not null
union all select 'linkedin_title_alias', to_regclass('public.linkedin_title_alias') is not null;