-- name: GetEvent :one
select * from event where id = true;

-- name: SetEvent :one
update event set name = $1, is_open = $2 where id = true
returning *;
