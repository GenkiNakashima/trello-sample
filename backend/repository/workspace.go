package repository

import (
	"context"
	"backend/model"
	"github.com/jmoiron/sqlx"
)

type WorkspaceRepository struct {
	db *sqlx.DB
}

func NewWorkspaceRepository(db *sqlx.DB) *WorkspaceRepository {
	return &WorkspaceRepository{db: db}
}

func (r *WorkspaceRepository) Create(ctx context.Context, w *model.Workspace) error {
	query := `
		INSERT INTO workspaces (id, name, owner_id, created_at)
		VALUES (COALESCE(NULLIF(:id, ''), gen_random_uuid()), :name, NULLIF(:owner_id, ''), COALESCE(:created_at, NOW()))
		RETURNING id, created_at
	`
	stmt, err := r.db.PrepareNamedContext(ctx, query)
	if err != nil {
		return err
	}
	defer stmt.Close()

	return stmt.QueryRowContext(ctx, w).Scan(&w.ID, &w.CreatedAt)
}

func (r *WorkspaceRepository) GetDashboard(ctx context.Context, workspaceID string) (*model.DashboardResponse, error) {
	var boardCount int
	query1 := `SELECT COUNT(*) FROM boards WHERE workspace_id = $1`
	err := r.db.GetContext(ctx, &boardCount, query1, workspaceID)
	if err != nil {
		return nil, err
	}

	var cardCount int
	query2 := `SELECT COUNT(*) FROM cards c JOIN lists l ON c.list_id = l.id JOIN boards b ON l.board_id = b.id WHERE b.workspace_id = $1`
	err = r.db.GetContext(ctx, &cardCount, query2, workspaceID)
	if err != nil {
		return nil, err
	}

	var overdueCount int
	query3 := `SELECT COUNT(*) FROM cards c JOIN lists l ON c.list_id = l.id JOIN boards b ON l.board_id = b.id WHERE b.workspace_id = $1 AND c.due_date < NOW()`
	err = r.db.GetContext(ctx, &overdueCount, query3, workspaceID)
	if err != nil {
		return nil, err
	}

	var userTaskCounts []model.UserTaskCount
	query4 := `
		SELECT u.id as user_id, u.name, COUNT(c.id) as task_count 
		FROM users u 
		JOIN cards c ON c.assignee_id = u.id 
		JOIN lists l ON c.list_id = l.id 
		JOIN boards b ON l.board_id = b.id 
		WHERE b.workspace_id = $1 
		GROUP BY u.id, u.name 
		ORDER BY task_count DESC
	`
	err = r.db.SelectContext(ctx, &userTaskCounts, query4, workspaceID)
	if err != nil {
		return nil, err
	}

	var labelStats []model.LabelStat
	query5 := `
		SELECT lb.id as label_id, lb.name, lb.color, COUNT(cl.card_id) as card_count 
		FROM labels lb 
		JOIN card_labels cl ON lb.id = cl.label_id 
		JOIN cards c ON cl.card_id = c.id 
		JOIN lists l ON c.list_id = l.id 
		JOIN boards b ON l.board_id = b.id 
		WHERE b.workspace_id = $1 
		GROUP BY lb.id, lb.name, lb.color
	`
	err = r.db.SelectContext(ctx, &labelStats, query5, workspaceID)
	if err != nil {
		return nil, err
	}

	return &model.DashboardResponse{
		BoardCount:     boardCount,
		CardCount:      cardCount,
		OverdueCount:   overdueCount,
		UserTaskCounts: userTaskCounts,
		LabelStats:     labelStats,
	}, nil
}
