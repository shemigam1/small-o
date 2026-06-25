// Package sqlfs embeds the goose migrations so cmd/migrate can apply them with
// no external files or goose CLI at runtime.
package sqlfs

import "embed"

//go:embed schema/*.sql
var Schema embed.FS
