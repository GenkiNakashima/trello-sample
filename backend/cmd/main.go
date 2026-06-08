package main

import (
	"log"
	"net/http"
	"time"

	"backend/config"
	"backend/handler"
	customMiddleware "backend/middleware"
	"backend/repository"

	"github.com/jmoiron/sqlx"
	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
	_ "github.com/lib/pq"
)

func main() {
	// 1. Load config
	cfg := config.Load()

	// 2. Connect to database with retry
	var db *sqlx.DB
	var err error
	for i := 0; i < 10; i++ {
		db, err = sqlx.Connect("postgres", cfg.DatabaseURL)
		if err == nil {
			break
		}
		log.Printf("Failed to connect to database (attempt %d/10): %v. Retrying in 2 seconds...", i+1, err)
		time.Sleep(2 * time.Second)
	}
	if err != nil {
		log.Fatalf("Failed to connect to database after 10 attempts: %v", err)
	}
	defer db.Close()

	// Set connection pool limits if needed, but defaults are fine
	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(25)

	// 3. Initialize repositories
	userRepo := repository.NewUserRepository(db)
	boardRepo := repository.NewBoardRepository(db)
	cardRepo := repository.NewCardRepository(db)
	workspaceRepo := repository.NewWorkspaceRepository(db)
	attachmentRepo := repository.NewAttachmentRepository(db)

	// 4. Initialize handlers
	authHandler := handler.NewAuthHandler(userRepo, cfg.JWTSecret)
	boardHandler := handler.NewBoardHandler(boardRepo)
	cardHandler := handler.NewCardHandler(cardRepo)
	workspaceHandler := handler.NewWorkspaceHandler(workspaceRepo, boardRepo)
	attachmentHandler := handler.NewAttachmentHandler(attachmentRepo)

	// 5. Initialize Echo
	e := echo.New()

	// Logger & Recover middlewares
	e.Use(middleware.Logger())
	e.Use(middleware.Recover())

	// CORS middleware
	e.Use(middleware.CORSWithConfig(middleware.CORSConfig{
		AllowOrigins: []string{"*"},
		AllowHeaders: []string{echo.HeaderOrigin, echo.HeaderContentType, echo.HeaderAccept, echo.HeaderAuthorization},
		AllowMethods: []string{http.MethodGet, http.MethodHead, http.MethodPut, http.MethodPatch, http.MethodPost, http.MethodDelete},
	}))

	// Static files serving (for original images and thumbnails)
	e.Static("/uploads", "uploads")

	// 6. Define Routes
	// Public routes
	e.POST("/api/auth/register", authHandler.Register)
	e.POST("/api/auth/login", authHandler.Login)

	// Protected routes group
	r := e.Group("/api")
	r.Use(customMiddleware.Auth(cfg.JWTSecret))

	// User endpoints (e.g. for dropdowns)
	r.GET("/users", authHandler.ListUsers)

	// Boards
	r.POST("/boards", boardHandler.CreateBoard)
	r.GET("/boards/:id", boardHandler.GetBoardDetail)

	// Lists
	r.POST("/lists", boardHandler.CreateList)

	// Cards
	r.POST("/cards", cardHandler.CreateCard)
	r.PUT("/cards/:id", cardHandler.UpdateCard)
	r.GET("/boards/:id/cards/search", cardHandler.SearchCards)

	// Comments
	r.POST("/comments", cardHandler.CreateComment)

	// Workspace
	r.GET("/workspaces/:id/dashboard", workspaceHandler.GetDashboard)
	r.GET("/workspaces/:id/boards", workspaceHandler.GetWorkspaceBoards)

	// Attachments
	r.POST("/cards/:id/attachments", attachmentHandler.UploadAttachment)

	// 7. Start Server
	log.Printf("Starting backend server on port %s", cfg.Port)
	if err := e.Start(":" + cfg.Port); err != nil {
		log.Fatalf("Shutting down the server: %v", err)
	}
}
