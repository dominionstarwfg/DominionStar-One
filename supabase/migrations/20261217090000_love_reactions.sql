-- Replace the old Like reaction with Love while preserving existing reactions.
update public.community_reactions set reaction = 'love' where reaction = 'like';

alter table public.community_reactions
  drop constraint if exists community_reactions_reaction_check;
alter table public.community_reactions
  add constraint community_reactions_reaction_check
  check (reaction = any (array['love'::text, 'celebrate'::text, 'support'::text, 'insightful'::text]));

-- Normalize an already-open older client's Like action to Love. The approved
-- member authorization and row ownership behavior are unchanged.
create or replace function public.community_toggle_reaction(
  target_message_id uuid,
  target_reaction text
)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  existing_id uuid;
  remaining_count integer;
begin
  if target_reaction = 'like' then
    target_reaction := 'love';
  end if;

  if target_reaction not in ('love','celebrate','support','insightful') then
    raise exception 'Invalid reaction';
  end if;

  if not exists (
    select 1 from public.member_profiles p
    where p.id = auth.uid()
      and p.verification_status = 'approved'
  ) then
    raise exception 'Approved member access required';
  end if;

  select id into existing_id
  from public.community_reactions
  where message_id = target_message_id
    and user_id = auth.uid()
    and reaction = target_reaction;

  if existing_id is null then
    insert into public.community_reactions(message_id,user_id,reaction)
    values(target_message_id,auth.uid(),target_reaction);
  else
    delete from public.community_reactions where id = existing_id;
  end if;

  select count(*) into remaining_count
  from public.community_reactions
  where message_id = target_message_id
    and reaction = target_reaction;

  return remaining_count;
end;
$function$;
