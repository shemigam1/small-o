-- +goose Up
create extension if not exists pgcrypto;

create table users (
    id            uuid primary key default gen_random_uuid(),
    name          text not null,
    email         text not null unique,
    password_hash text not null,
    is_admin      boolean not null default false,
    created_at    timestamptz not null default now()
);

-- Singleton row holding global event state (open/close). Enforced single-row.
create table event (
    id      boolean primary key default true,
    name    text not null default 'Smallo Event',
    is_open boolean not null default false,
    constraint event_singleton check (id)
);
insert into event (id) values (true) on conflict do nothing;

create table problems (
    id                 uuid primary key default gen_random_uuid(),
    title              text not null,
    statement          text not null default '',
    constraints        text not null default '',
    allowed_languages  text[] not null default '{}',
    correctness_points integer not null default 100,
    complexity_points  integer not null default 0,
    time_limit_ms      integer not null default 2000,
    memory_limit_kb    integer not null default 262144,
    is_open            boolean not null default false,
    created_at         timestamptz not null default now()
);

create table testcases (
    id              uuid primary key default gen_random_uuid(),
    problem_id      uuid not null references problems(id) on delete cascade,
    stdin           text not null default '',
    expected_stdout text not null default '',
    weight          integer not null default 1,
    hidden          boolean not null default true,
    ord             integer not null default 0
);
create index on testcases (problem_id);

-- Scaling cases: same logical test at increasing n, used only for complexity
-- inference (instruction-count growth fit). expected_stdout still checked.
create table scaling_cases (
    id              uuid primary key default gen_random_uuid(),
    problem_id      uuid not null references problems(id) on delete cascade,
    n               integer not null,
    stdin           text not null default '',
    expected_stdout text not null default '',
    ord             integer not null default 0
);
create index on scaling_cases (problem_id);

create type submission_status as enum ('PENDING', 'RUNNING', 'DONE', 'ERROR');

create table submissions (
    id                        uuid primary key default gen_random_uuid(),
    user_id                   uuid not null references users(id) on delete cascade,
    problem_id                uuid not null references problems(id) on delete cascade,
    language                  text not null,
    code                      text not null,
    status                    submission_status not null default 'PENDING',
    correctness_score         double precision not null default 0,
    time_points               double precision not null default 0,
    space_points              double precision not null default 0,
    total_score               double precision not null default 0,
    inferred_time_complexity  text not null default '',
    inferred_space_complexity text not null default '',
    error_message             text not null default '',
    created_at                timestamptz not null default now(),
    graded_at                 timestamptz
);
create index on submissions (user_id);
create index on submissions (problem_id);

create table test_results (
    id            uuid primary key default gen_random_uuid(),
    submission_id uuid not null references submissions(id) on delete cascade,
    testcase_id   uuid not null references testcases(id) on delete cascade,
    passed        boolean not null,
    cpu_time_ms   integer not null default 0,
    memory_kb     integer not null default 0,
    stdout        text not null default '',
    stderr        text not null default ''
);
create index on test_results (submission_id);

-- Deterministic complexity measurements: instruction count (callgrind) and
-- peak heap (massif) per scaling n. See spike/judge.
create table complexity_runs (
    id            uuid primary key default gen_random_uuid(),
    submission_id uuid not null references submissions(id) on delete cascade,
    n             integer not null,
    instr_count   bigint not null default 0,
    peak_heap_kb  bigint not null default 0,
    ord           integer not null default 0
);
create index on complexity_runs (submission_id);

-- +goose Down
drop table if exists complexity_runs;
drop table if exists test_results;
drop table if exists submissions;
drop type if exists submission_status;
drop table if exists scaling_cases;
drop table if exists testcases;
drop table if exists problems;
drop table if exists event;
drop table if exists users;
