package model

import "time"

// Database Models
type User struct {
	ID           string     `json:"id" db:"id"`
	Name         string     `json:"name" db:"name"`
	Email        string     `json:"email" db:"email"`
	PasswordHash string     `json:"-" db:"password_hash"`
	AvatarURL    *string    `json:"avatar_url" db:"avatar_url"`
	CreatedAt    time.Time  `json:"created_at" db:"created_at"`
}

type Workspace struct {
	ID        string    `json:"id" db:"id"`
	Name      string    `json:"name" db:"name"`
	OwnerID   string    `json:"owner_id" db:"owner_id"`
	CreatedAt time.Time `json:"created_at" db:"created_at"`
}

type Board struct {
	ID          string    `json:"id" db:"id"`
	WorkspaceID string    `json:"workspace_id" db:"workspace_id"`
	Name        string    `json:"name" db:"name"`
	Description *string   `json:"description" db:"description"`
	CreatedAt   time.Time `json:"created_at" db:"created_at"`
}

type List struct {
	ID        string    `json:"id" db:"id"`
	BoardID   string    `json:"board_id" db:"board_id"`
	Name      string    `json:"name" db:"name"`
	Position  int       `json:"position" db:"position"`
	CreatedAt time.Time `json:"created_at" db:"created_at"`
}

type Card struct {
	ID          string     `json:"id" db:"id"`
	ListID      string     `json:"list_id" db:"list_id"`
	Title       string     `json:"title" db:"title"`
	Description *string    `json:"description" db:"description"`
	AssigneeID  *string    `json:"assignee_id" db:"assignee_id"`
	DueDate     *time.Time `json:"due_date" db:"due_date"`
	Position    int        `json:"position" db:"position"`
	CreatedAt   time.Time  `json:"created_at" db:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at" db:"updated_at"`
}

type Comment struct {
	ID        string    `json:"id" db:"id"`
	CardID    string    `json:"card_id" db:"card_id"`
	UserID    string    `json:"user_id" db:"user_id"`
	Body      string    `json:"body" db:"body"`
	CreatedAt time.Time `json:"created_at" db:"created_at"`
}

type Attachment struct {
	ID            string    `json:"id" db:"id"`
	CardID        string    `json:"card_id" db:"card_id"`
	FileName      string    `json:"file_name" db:"file_name"`
	FilePath      string    `json:"file_path" db:"file_path"`
	ThumbnailPath *string   `json:"thumbnail_path" db:"thumbnail_path"`
	UploadedAt    time.Time `json:"uploaded_at" db:"uploaded_at"`
}

type Label struct {
	ID      string `json:"id" db:"id"`
	BoardID string `json:"board_id" db:"board_id"`
	Name    string `json:"name" db:"name"`
	Color   string `json:"color" db:"color"`
}

// Request & Response DTOs
type RegisterRequest struct {
	Name     string `json:"name" validate:"required"`
	Email    string `json:"email" validate:"required,email"`
	Password string `json:"password" validate:"required,min=6"`
}

type LoginRequest struct {
	Email    string `json:"email" validate:"required,email"`
	Password string `json:"password" validate:"required"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type CreateBoardRequest struct {
	WorkspaceID string  `json:"workspace_id" validate:"required"`
	Name        string  `json:"name" validate:"required"`
	Description *string `json:"description"`
}

type CreateListRequest struct {
	BoardID  string `json:"board_id" validate:"required"`
	Name     string `json:"name" validate:"required"`
	Position int    `json:"position"`
}

type CreateCardRequest struct {
	ListID      string     `json:"list_id" validate:"required"`
	Title       string     `json:"title" validate:"required"`
	Description *string    `json:"description"`
	AssigneeID  *string    `json:"assignee_id"`
	DueDate     *time.Time `json:"due_date"`
	Position    int        `json:"position"`
}

type UpdateCardRequest struct {
	Title       *string    `json:"title"`
	Description *string    `json:"description"`
	AssigneeID  *string    `json:"assignee_id"`
	DueDate     *time.Time `json:"due_date"`
	Position    *int       `json:"position"`
}

type CreateCommentRequest struct {
	CardID string `json:"card_id" validate:"required"`
	Body   string `json:"body" validate:"required"`
}

type AssigneeInfo struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type LabelInfo struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Color string `json:"color"`
}

type CardDetailResponse struct {
	ID           string        `json:"id"`
	Title        string        `json:"title"`
	Description  *string       `json:"description"`
	Assignee     *AssigneeInfo `json:"assignee"`
	CommentCount int           `json:"comment_count"`
	Labels       []LabelInfo   `json:"labels"`
	DueDate      *time.Time    `json:"due_date"`
	Position     int           `json:"position"`
}

type ListDetailResponse struct {
	ID    string               `json:"id"`
	Name  string               `json:"name"`
	Cards []CardDetailResponse `json:"cards"`
}

type BoardDetailResponse struct {
	ID    string               `json:"id"`
	Name  string               `json:"name"`
	Lists []ListDetailResponse `json:"lists"`
}

type SearchCardsResponse struct {
	Cards []Card `json:"cards"`
}

type UserTaskCount struct {
	UserID    string `json:"user_id" db:"user_id"`
	Name      string `json:"name" db:"name"`
	TaskCount int    `json:"task_count" db:"task_count"`
}

type LabelStat struct {
	LabelID   string `json:"label_id" db:"label_id"`
	Name      string `json:"name" db:"name"`
	Color     string `json:"color" db:"color"`
	CardCount int    `json:"card_count" db:"card_count"`
}

type DashboardResponse struct {
	BoardCount     int             `json:"board_count"`
	CardCount      int             `json:"card_count"`
	OverdueCount   int             `json:"overdue_count"`
	UserTaskCounts []UserTaskCount `json:"user_task_counts"`
	LabelStats     []LabelStat     `json:"label_stats"`
}

type AttachmentResponse struct {
	ID            string  `json:"id"`
	FileName      string  `json:"file_name"`
	ThumbnailPath *string `json:"thumbnail_path"`
}
