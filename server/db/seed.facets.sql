-- Facet definitions (Companies)
insert into app_facet_def(category, facet_key, label, type, is_static, priority, help_text) values
('companies','companyHqGeo','Headquarters Location','multi', true, 10, 'Select countries/cities (HQ).'),
('companies','industryCompanyVertical','Industry','multi', true, 20, 'Company industry vertical(s).'),
('companies','companySize','Company Size','multi', true, 30, 'Employee count buckets.'),
('companies','keywords','Keywords','text', false, 40, 'Free-text keywords (company name hints).')
on conflict (category,facet_key) do nothing;

-- People
insert into app_facet_def(category, facet_key, label, type, is_static, priority, help_text) values
('people','currentCompany','Current Company (IDs)','multi', false, 10, 'Pass IDs from Companies result; not stored.'),
('people','title','Title','multi', true, 20, 'Decision-maker titles (exact match).'),
('people','network','Network','multi', true, 30, 'F=1st, S=2nd, O=3rd+'),
('people','keywords','Keywords','text', false, 40, 'Free-text keywords/headlines.')
on conflict (category,facet_key) do nothing;

-- Jobs
insert into app_facet_def(category, facet_key, label, type, is_static, priority, help_text) values
('jobs','geo','Location','multi', true, 10, 'Job location'),
('jobs','keywords','Keywords','text', false, 20, 'Job keywords')
on conflict (category,facet_key) do nothing;

-- Posts
insert into app_facet_def(category, facet_key, label, type, is_static, priority, help_text) values
('posts','keywords','Keywords','text', false, 10, 'Post keywords')
on conflict (category,facet_key) do nothing;

-- Options for company size buckets (A..H) from linkedin_company_size
insert into app_facet_option(facet_id, code, display_name, sort_order)
select d.id, s.bucket, s.label,
case s.bucket when 'A' then 10 when 'B' then 20 when 'C' then 30 when 'D' then 40 when 'E' then 50 when 'F' then 60 when 'G' then 70 else 80 end
from app_facet_def d
join linkedin_company_size s on d.category='companies' and d.facet_key='companySize'
on conflict (facet_id, code) do update set display_name=excluded.display_name, is_active=true;

-- Options for people network (F,S,O)
insert into app_facet_option(facet_id, code, display_name, sort_order)
select d.id, n.code, n.label, case n.code when 'F' then 10 when 'S' then 20 else 30 end
from app_facet_def d
join linkedin_network n on d.category='people' and d.facet_key='network'
on conflict (facet_id, code) do update set display_name=excluded.display_name, is_active=true;
