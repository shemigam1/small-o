-- name: CreateSubmission :one
insert into submissions (user_id, problem_id, language, code)
values ($1, $2, $3, $4)
returning *;

-- name: GetSubmission :one
select * from submissions where id = $1;

-- name: ListSubmissionsByUser :many
select * from submissions where user_id = $1 order by created_at desc;

-- name: UserProblemSubmissionStats :one
-- attempts excludes ERROR (infra failures the user didn't cause); cooldown still
-- considers the most recent submission of any status.
select
    (count(*) filter (where status <> 'ERROR'))::int as attempts,
    (max(created_at))::timestamptz                   as last_at
from submissions
where user_id = $1 and problem_id = $2;

-- name: SetSubmissionStatus :exec
update submissions set status = $2, error_message = $3 where id = $1;

-- name: FinalizeSubmission :one
update submissions set
    status = 'DONE',
    correctness_score = $2,
    time_points = $3,
    space_points = $4,
    total_score = $5,
    inferred_time_complexity = $6,
    inferred_space_complexity = $7,
    graded_at = now()
where id = $1
returning *;

-- name: CreateTestResult :one
insert into test_results (submission_id, testcase_id, passed, cpu_time_ms, memory_kb, stdout, stderr)
values ($1, $2, $3, $4, $5, $6, $7)
returning *;

-- name: ListTestResultsBySubmission :many
select tr.*, tc.hidden, tc.ord
from test_results tr
join testcases tc on tc.id = tr.testcase_id
where tr.submission_id = $1
order by tc.ord;

-- name: SetSubmissionComplexity :exec
-- Adds the complexity bonus after the (faster) correctness pass already set DONE.
update submissions set
    time_points = $2,
    space_points = $3,
    total_score = correctness_score + $2 + $3,
    inferred_time_complexity = $4,
    inferred_space_complexity = $5
where id = $1;

-- name: CreateComplexityRun :one
insert into complexity_runs (submission_id, n, instr_count, peak_heap_kb, ord)
values ($1, $2, $3, $4, $5)
returning *;
