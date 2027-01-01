-- "Hittades inte" only once every department the item may be in has been looked in (#308). See
-- docs/beslut/0032-varor-hos-coop.md.

-- How many times in a row the department could not be read, counted at most every ten minutes and
-- from 1 again after a week. 0 once it is read. One that has failed twice is no longer waited for.
ALTER TABLE coop_department ADD COLUMN failed INTEGER NOT NULL DEFAULT 0;
-- Where Claude has looked for the item and found nothing, while another of its departments was still
-- unread: {"/varor/...": "read_at"}. It is not asked again until a department has been read since.
ALTER TABLE coop_choice ADD COLUMN looked TEXT NOT NULL DEFAULT '{}';
