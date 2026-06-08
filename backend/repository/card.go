package repository

import (
	"context"
	"backend/model"
	"github.com/jmoiron/sqlx"
)

type CardRepository struct {
	db *sqlx.DB
}

func NewCardRepository(db *sqlx.DB) *CardRepository {
	return &CardRepository{db: db}
}

func (r *CardRepository) Create(ctx context.Context, c *model.Card) error {
	query := `
		INSERT INTO cards (id, list_id, title, description, assignee_id, due_date, position, created_at, updated_at)
		VALUES (COALESCE(NULLIF(:id, ''), gen_random_uuid()), :list_id, :title, :description, NULLIF(:assignee_id, ''), :due_date, :position, COALESCE(:created_at, NOW()), COALESCE(:updated_at, NOW()))
		RETURNING id, created_at, updated_at
	`
	stmt, err := r.db.PrepareNamedContext(ctx, query)
	if err != nil {
		return err
	}
	defer stmt.Close()

	return stmt.QueryRowContext(ctx, c).Scan(&c.ID, &c.CreatedAt, &c.UpdatedAt)
}

func (r *CardRepository) Update(ctx context.Context, cardID string, updates map[string]interface{}) (*model.Card, error) {
	// First fetch the card to ensure it exists and get base values
	var c model.Card
	err := r.db.GetContext(ctx, &c, `SELECT id, list_id, title, description, assignee_id, due_date, position, created_at, updated_at FROM cards WHERE id = $1`, cardID)
	if err != nil {
		return nil, err
	}

	// Update columns if present in updates map
	if title, ok := updates["title"].(string); ok {
		c.Title = title
	}
	if description, ok := updates["description"].(string); ok {
		c.Description = &description
	} else if descriptionPtr, ok := updates["description"].(*string); ok {
		c.Description = descriptionPtr
	}
	if assigneeID, ok := updates["assignee_id"].(string); ok {
		if assigneeID == "" {
			c.AssigneeID = nil
		} else {
			c.AssigneeID = &assigneeID
		}
	} else if assigneeIDPtr, ok := updates["assignee_id"].(*string); ok {
		c.AssigneeID = assigneeIDPtr
	}
	// For simplicity, let's direct-update using sqlx with dynamic columns or a fixed update query
	query := `
		UPDATE cards 
		SET title = $1, description = $2, assignee_id = NULLIF($3, ''), due_date = $4, position = $5, updated_at = NOW()
		WHERE id = $6
		RETURNING id, list_id, title, description, assignee_id, due_date, position, created_at, updated_at
	`
	// Let's extract values
	var titleVal string = c.Title
	if updates["title"] != nil {
		titleVal = updates["title"].(string)
	}
	var descVal *string = c.Description
	if updates["description"] != nil {
		descVal = updates["description"].(*string)
	}
	var assigneeVal *string = c.AssigneeID
	if updates["assignee_id"] != nil {
		assigneeVal = updates["assignee_id"].(*string)
	}
	var dueDateVal interface{} = c.DueDate
	if updates["due_date"] != nil {
		dueDateVal = updates["due_date"]
	}
	var posVal int = c.Position
	if updates["position"] != nil {
		posVal = updates["position"].(int)
	}

	var updatedCard model.Card
	err = r.db.GetContext(ctx, &updatedCard, query, titleVal, descVal, assigneeVal, dueDateVal, posVal, cardID)
	if err != nil {
		return nil, err
	}

	return &updatedCard, nil
}

func (r *CardRepository) Search(ctx context.Context, boardID string, q string) ([]model.Card, error) {
	var cards []model.Card
	query := `
		SELECT DISTINCT c.* FROM cards c
		LEFT JOIN lists l ON c.list_id = l.id
		LEFT JOIN comments cm ON cm.card_id = c.id
		WHERE l.board_id = $1
		AND (
		  c.title LIKE '%' || $2 || '%'
		  OR c.description LIKE '%' || $2 || '%'
		  OR cm.body LIKE '%' || $2 || '%'
		)
	`
	err := r.db.SelectContext(ctx, &cards, query, boardID, q)
	if err != nil {
		return nil, err
	}
	return cards, nil
}

func (r *CardRepository) CreateComment(ctx context.Context, c *model.Comment) error {
	query := `
		INSERT INTO comments (id, card_id, user_id, body, created_at)
		VALUES (COALESCE(NULLIF(:id, ''), gen_random_uuid()), :card_id, :user_id, :body, COALESCE(:created_at, NOW()))
		RETURNING id, created_at
	`
	stmt, err := r.db.PrepareNamedContext(ctx, query)
	if err != nil {
		return err
	}
	defer stmt.Close()

	return stmt.QueryRowContext(ctx, c).Scan(&c.ID, &c.CreatedAt)
}
