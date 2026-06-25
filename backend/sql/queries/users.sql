-- name: CreateUser :one
insert into users (name, email, password_hash, is_admin)
values ($1, $2, $3, $4)
returning *;

-- name: GetUserByEmail :one
select * from users where email = $1;

-- name: GetUserByID :one
select * from users where id = $1;

-- name: CountUsers :one
select count(*) from users;
