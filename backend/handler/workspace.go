package handler

import (
	"net/http"
	"backend/repository"
	"github.com/labstack/echo/v4"
)

type WorkspaceHandler struct {
	workspaceRepo *repository.WorkspaceRepository
	boardRepo     *repository.BoardRepository
}

func NewWorkspaceHandler(workspaceRepo *repository.WorkspaceRepository, boardRepo *repository.BoardRepository) *WorkspaceHandler {
	return &WorkspaceHandler{
		workspaceRepo: workspaceRepo,
		boardRepo:     boardRepo,
	}
}

func (h *WorkspaceHandler) GetDashboard(c echo.Context) error {
	workspaceID := c.Param("id")
	if workspaceID == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "workspace ID is required")
	}

	dashboard, err := h.workspaceRepo.GetDashboard(c.Request().Context(), workspaceID)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	return c.JSON(http.StatusOK, dashboard)
}

func (h *WorkspaceHandler) GetWorkspaceBoards(c echo.Context) error {
	workspaceID := c.Param("id")
	if workspaceID == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "workspace ID is required")
	}

	boards, err := h.boardRepo.GetByWorkspaceID(c.Request().Context(), workspaceID)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	return c.JSON(http.StatusOK, boards)
}
