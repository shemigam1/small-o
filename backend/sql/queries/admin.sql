-- name: ListRecentSubmissions :many
select
    s.id,
    s.language,
    s.status,
    s.total_score,
    s.correctness_score,
    s.created_at,
    u.name  as user_name,
    p.title as problem_title
from submissions s
join users u on u.id = s.user_id
join problems p on p.id = s.problem_id
order by s.created_at desc
limit 100;

-- name: ListParticipants :many
with best as (
    select distinct on (user_id, problem_id)
        user_id, problem_id, total_score
    from submissions
    where status = 'DONE'
    order by user_id, problem_id, total_score desc
)
select
    u.id,
    u.name,
    u.email,
    u.is_admin,
    (select count(*) from submissions s where s.user_id = u.id)::int as submission_count,
    (coalesce(sum(b.total_score), 0))::float8                       as score,
    (count(b.problem_id) filter (where b.total_score > 0))::int     as solved
from users u
left join best b on b.user_id = u.id
group by u.id, u.name, u.email, u.is_admin
order by score desc, u.name;
