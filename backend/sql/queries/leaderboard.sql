-- name: Leaderboard :many
-- Best submission per (user, problem) summed per user. Ranked by score desc,
-- tie-broken by the time the user *reached* that score (earliest wins) — i.e.
-- the latest graded_at among their contributing best submissions.
with best as (
    select distinct on (s.user_id, s.problem_id)
        s.user_id,
        s.problem_id,
        s.total_score,
        s.graded_at
    from submissions s
    where s.status = 'DONE'
    order by s.user_id, s.problem_id, s.total_score desc, s.graded_at asc
)
select
    u.id   as user_id,
    u.name as name,
    (coalesce(sum(b.total_score), 0))::float8                       as score,
    (count(*) filter (where b.total_score > 0))::int                as solved,
    (max(b.graded_at) filter (where b.total_score > 0))::timestamptz as last_solve_at,
    (max(b.graded_at))::timestamptz                                 as reached_at
from users u
join best b on b.user_id = u.id
group by u.id, u.name
order by score desc, reached_at asc nulls last
limit 200;

-- name: CountOpenProblems :one
select count(*) from problems where is_open = true;
