package handler

import (
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"backend/model"
	"backend/repository"

	"github.com/disintegration/imaging"
	"github.com/google/uuid"
	"github.com/labstack/echo/v4"
)

type AttachmentHandler struct {
	attachmentRepo *repository.AttachmentRepository
}

func NewAttachmentHandler(attachmentRepo *repository.AttachmentRepository) *AttachmentHandler {
	return &AttachmentHandler{
		attachmentRepo: attachmentRepo,
	}
}

func (h *AttachmentHandler) UploadAttachment(c echo.Context) error {
	cardID := c.Param("id")
	if cardID == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "card ID is required")
	}

	// 1. Get the file from request
	file, err := c.FormFile("file")
	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "failed to get file from request: "+err.Error())
	}

	srcFile, err := file.Open()
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	defer srcFile.Close()

	// 2. Prepare upload directories
	uploadDir := "uploads"
	thumbnailDir := filepath.Join(uploadDir, "thumbnails")
	if err := os.MkdirAll(thumbnailDir, 0755); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "failed to create upload directory: "+err.Error())
	}

	// 3. Save original file to disk
	fileUUID := uuid.New().String()
	ext := filepath.Ext(file.Filename)
	originalFileName := fmt.Sprintf("%s%s", fileUUID, ext)
	originalFilePath := filepath.Join(uploadDir, originalFileName)

	dstFile, err := os.Create(originalFilePath)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "failed to save original file: "+err.Error())
	}
	defer dstFile.Close()

	if _, err := io.Copy(dstFile, srcFile); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "failed to write original file: "+err.Error())
	}

	// Make sure we have a valid thumbnail path for the db
	var thumbnailPath string

	// 4. Check if it's an image to generate thumbnails synchronously (Vulnerability D: Synced processing)
	lowerExt := strings.ToLower(ext)
	if lowerExt == ".jpg" || lowerExt == ".jpeg" || lowerExt == ".png" || lowerExt == ".gif" || lowerExt == ".webp" {
		// Reset file seek to decode image if reading from memory/file again,
		// or since we saved it to disk, let's open the saved file!
		imgSrc, err := imaging.Open(originalFilePath)
		if err == nil {
			// Generate 256x256 thumbnail
			img256 := imaging.Thumbnail(imgSrc, 256, 256, imaging.Lanczos)
			thumb256Path := filepath.Join(thumbnailDir, fmt.Sprintf("%s_256%s", fileUUID, ext))
			if err := imaging.Save(img256, thumb256Path); err == nil {
				thumbnailPath = "/" + filepath.ToSlash(thumb256Path)
			}

			// Generate 128x128 thumbnail
			img128 := imaging.Thumbnail(imgSrc, 128, 128, imaging.Lanczos)
			thumb128Path := filepath.Join(thumbnailDir, fmt.Sprintf("%s_128%s", fileUUID, ext))
			_ = imaging.Save(img128, thumb128Path)

			// Generate 64x64 thumbnail
			img64 := imaging.Thumbnail(imgSrc, 64, 64, imaging.Lanczos)
			thumb64Path := filepath.Join(thumbnailDir, fmt.Sprintf("%s_64%s", fileUUID, ext))
			_ = imaging.Save(img64, thumb64Path)
		}
	}

	// 5. Store metadata in database
	var dbThumbnailPath *string
	if thumbnailPath != "" {
		dbThumbnailPath = &thumbnailPath
	}

	attachment := model.Attachment{
		CardID:        cardID,
		FileName:      file.Filename,
		FilePath:      "/" + filepath.ToSlash(originalFilePath),
		ThumbnailPath: dbThumbnailPath,
	}

	if err := h.attachmentRepo.Create(c.Request().Context(), &attachment); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "failed to insert attachment metadata: "+err.Error())
	}

	return c.JSON(http.StatusCreated, model.AttachmentResponse{
		ID:            attachment.ID,
		FileName:      attachment.FileName,
		ThumbnailPath: attachment.ThumbnailPath,
	})
}
