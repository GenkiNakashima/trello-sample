package repository

import (
	"context"
	"database/sql"
	"backend/model"
	"github.com/jmoiron/sqlx"
)

type BoardRepository struct {
	db *sqlx.DB
}

func NewBoardRepository(db *sqlx.DB) *BoardRepository {
	return &BoardRepository{db: db}
}

func (r *BoardRepository) Create(ctx context.Context, b *model.Board) error {
	query := `
		INSERT INTO boards (id, workspace_id, name, description, created_at)
		VALUES (COALESCE(NULLIF(:id, ''), gen_random_uuid()), :workspace_id, :name, :description, COALESCE(:created_at, NOW()))
		RETURNING id, created_at
	`
	stmt, err := r.db.PrepareNamedContext(ctx, query)
	if err != nil {
		return err
	}
	defer stmt.Close()

	return stmt.QueryRowContext(ctx, b).Scan(&b.ID, &b.CreatedAt)
}

func (r *BoardRepository) GetByWorkspaceID(ctx context.Context, workspaceID string) ([]model.Board, error) {
	var boards []model.Board
	query := `SELECT id, workspace_id, name, description, created_at FROM boards WHERE workspace_id = $1 ORDER BY created_at DESC`
	err := r.db.SelectContext(ctx, &boards, query, workspaceID)
	return boards, err
}

func (r *BoardRepository) GetDetail(ctx context.Context, boardID string) (*model.BoardDetailResponse, error) {
	var board model.Board
	queryBoard := `SELECT id, name FROM boards WHERE id = $1`
	err := r.db.GetContext(ctx, &board, queryBoard, boardID)
	if err != nil {
		return nil, err
	}

	var lists []model.List
	queryLists := `SELECT id, name, position FROM lists WHERE board_id = $1 ORDER BY position ASC`
	err = r.db.SelectContext(ctx, &lists, queryLists, boardID)
	if err != nil {
		return nil, err
	}

	listResponses := make([]model.ListDetailResponse, 0, len(lists))

	for _, list := range lists {
		var cards []model.Card
		queryCards := `SELECT id, list_id, title, description, assignee_id, due_date, position, created_at, updated_at FROM cards WHERE list_id = $1 ORDER BY position ASC`
		err = r.db.SelectContext(ctx, &cards, queryCards, list.ID)
		if err != nil {
			return nil, err
		}

		cardResponses := make([]model.CardDetailResponse, 0, len(cards))

		for _, card := range cards {
			var commentCount int
			queryCommentCount := `SELECT COUNT(*) FROM comments WHERE card_id = $1`
			err = r.db.GetContext(ctx, &commentCount, queryCommentCount, card.ID)
			if err != nil {
				return nil, err
			}

			var assignee *model.AssigneeInfo
			if card.AssigneeID != nil && *card.AssigneeID != "" {
				var u model.User
				queryAssignee := `SELECT id, name FROM users WHERE id = $1`
				err = r.db.GetContext(ctx, &u, queryAssignee, *card.AssigneeID)
				if err != nil && err != sql.ErrNoRows {
					return nil, err
				}
				if err == nil {
					assignee = &model.AssigneeInfo{
						ID:   u.ID,
						Name: u.Name,
					}
				}
			}

			var labels []model.LabelInfo
			queryLabels := `
				SELECT l.id, l.name, l.color 
				FROM labels l 
				JOIN card_labels cl ON l.id = cl.label_id 
				WHERE cl.card_id = $1
			`
			err = r.db.SelectContext(ctx, &labels, queryLabels, card.ID)
			if err != nil {
				return nil, err
			}

			cardResponses = append(cardResponses, model.CardDetailResponse{
				ID:           card.ID,
				Title:        card.Title,
				Description:  card.Description,
				Assignee:     assignee,
				CommentCount: commentCount,
				Labels:       labels,
				DueDate:      card.DueDate,
				Position:     card.Position,
			})
		}

		listResponses = append(listResponses, model.ListDetailResponse{
			ID:    list.ID,
			Name:  list.Name,
			Cards: cardResponses,
		})
	}

	return &model.BoardDetailResponse{
		ID:    board.ID,
		Name:  board.Name,
		Lists: listResponses,
	}, nil
}

func (r *BoardRepository) CreateList(ctx context.Context, l *model.List) (*model.List, error) {
	query := `
		INSERT INTO lists (id, board_id, name, position, created_at)
		VALUES (COALESCE(NULLIF(:id, ''), gen_random_uuid()), :board_id, :name, :position, COALESCE(:created_at, NOW()))
		RETURNING id, created_at
	`
	stmt, err := r.db.PrepareNamedContext(ctx, query)
	if err != nil {
		return nil, err
	}
	defer stmt.Close()

	err = stmt.QueryRowContext(ctx, l).Scan(&l.ID, &l.CreatedAt)
	if err != nil {
		return nil, err
	}
	return l, nil
}

