-- SQL owned by this test fixture. The adapter never generates query files.

-- name: CreateWidget :one
INSERT INTO public.sqlc_widgets (display_name, active) VALUES ($1, $2)
RETURNING widget_id, display_name, note, active;

-- name: GetWidget :one
SELECT widget_id, display_name, note, active
FROM public.sqlc_widgets WHERE widget_id = $1;

-- name: UpdateWidget :execrows
UPDATE public.sqlc_widgets
SET display_name = sqlc.arg(name), note = sqlc.narg(note), active = sqlc.arg(active)
WHERE widget_id = sqlc.arg(id);

-- name: DeleteWidget :execrows
DELETE FROM public.sqlc_widgets WHERE widget_id = $1;
