-- 0054_pumping_steps_enum: two more operator steps between arriving on site and leaving it, so the
-- schedule can show when a crew is actually pumping. On its own because Postgres cannot use a new
-- enum value in the same transaction that adds it; 0055 puts them to work.

alter type public.job_step add value if not exists 'started_pumping' after 'arrived_site';
alter type public.job_step add value if not exists 'finished_pumping' after 'started_pumping';
