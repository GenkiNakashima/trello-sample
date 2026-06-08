package repository

import (
	"context"
	"backend/model"
	"github.com/jmoiron/sqlx"
)

type AttachmentRepository struct {
	db *sqlx.DB
}

func NewAttachmentRepository(db *sqlx.DB) *AttachmentRepository {
	return &AttachmentRepository{db: db}
}

func (r *AttachmentRepository) Create(ctx context.Context, a *model.Attachment) error {
	query := `
		INSERT INTO attachments (id, card_id, file_name, file_path, thumbnail_path, uploaded_at)
		VALUES (COALESCE(NULLIF(:id, ''), gen_random_uuid()), :card_id, :file_name, :file_path, :thumbnail_path, COALESCE(:uploaded_at, NOW()))
		RETURNING id, uploaded_at
	`
	stmt, err := r.db.PrepareNamedContext(ctx, query)
	if err != nil {
		return err
	}
	defer stmt.Close()

	return stmt.QueryRowContext(ctx, a).Scan(&a.ID, &a.UploadedAt)
}
