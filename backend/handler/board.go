package handler

import (
	"net/http"
	"backend/model"
	"backend/repository"
	"github.com/labstack/echo/v4"
)

type BoardHandler struct {
	boardRepo *repository.BoardRepository
}

func NewBoardHandler(boardRepo *repository.BoardRepository) *BoardHandler {
	return &BoardHandler{
		boardRepo: boardRepo,
	}
}

func (h *BoardHandler) CreateBoard(c echo.Context) error {
	var req model.CreateBoardRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	if req.Name == "" || req.WorkspaceID == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "name and workspace_id are required")
	}

	// For owner_id or security, we could retrieve from jwt, but the table works fine as-is.
	// Since workspaces have owner_id, boards just link to workspaces.
	b := model.Board{
		WorkspaceID: req.WorkspaceID,
		Name:        req.Name,
		Description: req.Description,
	}

	if err := h.boardRepo.Create(c.Request().Context(), &b); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	return c.JSON(http.StatusCreated, b)
}

func (h *BoardHandler) GetBoardDetail(c echo.Context) error {
	boardID := c.Param("id")
	if boardID == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "board ID is required")
	}

	detail, err := h.boardRepo.GetDetail(c.Request().Context(), boardID)
	if err != nil {
		return echo.NewHTTPError(http.StatusNotFound, "board not found or error: "+err.Error())
	}

	return c.JSON(http.StatusOK, detail)
}

// Lists CRUD logic
func (h *BoardHandler) CreateList(c echo.Context) error {
	var req model.CreateListRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	if req.Name == "" || req.BoardID == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "name and board_id are required")
	}

	// We can save directly using the board repo or write custom SQL.
	// Let's execute sql directly or through a helper. Since this is normal CRUD, let's write it cleanly.
	// We'll write to a DB list table.
	list := model.List{
		BoardID:  req.BoardID,
		Name:     req.Name,
		Position: req.Position,
	}

	// Wait, we can define list insertion sql directly in this handler using DB inside repository if exposed,
	// or we can add a method to BoardRepository. Let's add it to BoardRepository or execute here?
	// It's much cleaner to use a method on BoardRepository! Let's edit BoardRepository to add CreateList.
	// Oh, wait! Let's implement `CreateList` in BoardRepository. Let's see if we should write a helper.
	// Wait, can we execute via a new method `CreateList` on BoardRepository? Yes, let's write a database query for lists.
	// Wait, since we are writing `handler/board.go` now, let's assume `BoardRepository` has a `CreateList` method, and we will update `repository/board.go` to add it if it doesn't already have it.
	// Let's check repository/board.go: it does NOT have CreateList yet. We'll add it.
	
	// Let's write handler/board.go assuming BoardRepository has CreateList.
	dbList, err := h.boardRepo.CreateList(c.Request().Context(), &list)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	return c.JSON(http.StatusCreated, dbList)
}
