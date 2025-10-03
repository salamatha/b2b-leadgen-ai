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