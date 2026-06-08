package handler

import (
	"net/http"
	"backend/model"
	"backend/repository"
	"github.com/labstack/echo/v4"
)

type CardHandler struct {
	cardRepo *repository.CardRepository
}

func NewCardHandler(cardRepo *repository.CardRepository) *CardHandler {
	return &CardHandler{
		cardRepo: cardRepo,
	}
}

func (h *CardHandler) SearchCards(c echo.Context) error {
	boardID := c.Param("id")
	q := c.QueryParam("q")

	if boardID == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "board ID is required")
	}

	cards, err := h.cardRepo.Search(c.Request().Context(), boardID, q)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	return c.JSON(http.StatusOK, model.SearchCardsResponse{
		Cards: cards,
	})
}

func (h *CardHandler) CreateCard(c echo.Context) error {
	var req model.CreateCardRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	if req.Title == "" || req.ListID == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "title and list_id are required")
	}

	card := model.Card{
		ListID:      req.ListID,
		Title:       req.Title,
		Description: req.Description,
		AssigneeID:  req.AssigneeID,
		DueDate:     req.DueDate,
		Position:    req.Position,
	}

	if err := h.cardRepo.Create(c.Request().Context(), &card); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	return c.JSON(http.StatusCreated, card)
}

func (h *CardHandler) UpdateCard(c echo.Context) error {
	cardID := c.Param("id")
	if cardID == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "card ID is required")
	}

	var req model.UpdateCardRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	// Build update map
	updates := make(map[string]interface{})
	if req.Title != nil {
		updates["title"] = *req.Title
	}
	if req.Description != nil {
		updates["description"] = req.Description
	}
	if req.AssigneeID != nil {
		updates["assignee_id"] = req.AssigneeID
	}
	if req.DueDate != nil {
		updates["due_date"] = req.DueDate
	}
	if req.Position != nil {
		updates["position"] = *req.Position
	}

	card, err := h.cardRepo.Update(c.Request().Context(), cardID, updates)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	return c.JSON(http.StatusOK, card)
}

func (h *CardHandler) CreateComment(c echo.Context) error {
	var req model.CreateCommentRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	if req.CardID == "" || req.Body == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "card_id and body are required")
	}

	// Retrieve user ID from JWT claims context
	userID, ok := c.Get("user_id").(string)
	if !ok || userID == "" {
		return echo.NewHTTPError(http.StatusUnauthorized, "unauthorized")
	}

	comment := model.Comment{
		CardID: req.CardID,
		UserID: userID,
		Body:   req.Body,
	}

	if err := h.cardRepo.CreateComment(c.Request().Context(), &comment); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	return c.JSON(http.StatusCreated, comment)
}
