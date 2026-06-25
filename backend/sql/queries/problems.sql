-- name: CreateProblem :one
insert into problems (
    title, statement, constraints, allowed_languages,
    correctness_points, complexity_points, time_limit_ms, memory_limit_kb, is_open
) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
returning *;

-- name: GetProblem :one
select * from problems where id = $1;

-- name: ListProblems :many
select * from problems order by created_at desc;

-- name: ListOpenProblems :many
select * from problems where is_open = true order by created_at desc;

-- name: ListOpenProblemsForUser :many
with best as (
    select
        problem_id,
        max(total_score)       as best_total,
        max(correctness_score) as best_correctness,
        count(*)               as attempts
    from submissions
    where user_id = $1 and status = 'DONE'
    group by problem_id
)
select
    sqlc.embed(p),
    (coalesce(b.best_total, 0))::float8       as your_best,
    (coalesce(b.best_correctness, 0))::float8 as your_correctness,
    (coalesce(b.attempts, 0))::int            as attempts
from problems p
left join best b on b.problem_id = p.id
where p.is_open = true
order by p.created_at desc;

-- name: UpdateProblem :one
update problems set
    title = $2,
    statement = $3,
    constraints = $4,
    allowed_languages = $5,
    correctness_points = $6,
    complexity_points = $7,
    time_limit_ms = $8,
    memory_limit_kb = $9,
    is_open = $10
where id = $1
returning *;

-- name: DeleteProblem :exec
delete from problems where id = $1;

-- name: CreateTestcase :one
insert into testcases (problem_id, stdin, expected_stdout, weight, hidden, ord)
values ($1, $2, $3, $4, $5, $6)
returning *;

-- name: ListTestcasesByProblem :many
select * from testcases where problem_id = $1 order by ord;

-- name: ListVisibleTestcasesByProblem :many
select * from testcases where problem_id = $1 and hidden = false order by ord;

-- name: DeleteTestcasesByProblem :exec
delete from testcases where problem_id = $1;

-- name: CreateScalingCase :one
insert into scaling_cases (problem_id, n, stdin, expected_stdout, ord)
values ($1, $2, $3, $4, $5)
returning *;

-- name: ListScalingCasesByProblem :many
select * from scaling_cases where problem_id = $1 order by ord, n;
