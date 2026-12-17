
DELETE FROM "#__content_types" WHERE "type_alias" IN ('com_weblinks.weblink', 'com_weblinks.category');
DELETE FROM "#__action_logs_extensions" WHERE "extension" = 'com_weblinks';
DELETE FROM "#__action_log_config" WHERE "type_alias" IN ('com_weblinks.weblink', 'com_weblinks.form');
DELETE FROM "#__contentitem_tag_map" WHERE "type_alias" like '%com_weblinks%';
DELETE FROM "#__ucm_content" WHERE "core_type_alias" like '%com_weblinks%';
DROP TABLE IF EXISTS "#__weblinks";
