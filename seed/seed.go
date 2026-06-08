package main

import (
	"context"
	"fmt"
	"log"
	"math/rand"
	"os"
	"time"

	"github.com/google/uuid"
	"github.com/jmoiron/sqlx"
	_ "github.com/lib/pq"
	"golang.org/x/crypto/bcrypt"
)

func main() {
	// 1. Get DATABASE_URL
	dbURL := os.Getenv("DATABASE_URL")
	if dbURL == "" {
		dbURL = "postgres://postgres:postgres@localhost:5432/taskboard?sslmode=disable"
	}

	log.Printf("Connecting to database at: %s", dbURL)
	db, err := sqlx.Connect("postgres", dbURL)
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}
	defer db.Close()

	// Clean existing data for idempotency
	log.Println("Clearing existing tables...")
	_, err = db.Exec(`TRUNCATE users, workspaces, boards, lists, cards, comments, attachments, labels, card_labels, board_members CASCADE`)
	if err != nil {
		log.Fatalf("Failed to truncate tables: %v", err)
	}
	log.Println("Database cleared successfully.")

	// Pre-hash password ("password123") to avoid massive CPU overhead during seeding
	log.Println("Pre-hashing password 'password123'...")
	startTime := time.Now()
	hash, err := bcrypt.GenerateFromPassword([]byte("password123"), bcrypt.DefaultCost)
	if err != nil {
		log.Fatalf("Failed to hash password: %v", err)
	}
	passwordHash := string(hash)
	log.Printf("Password hashed in %v", time.Since(startTime))

	// Set seed
	rand.Seed(time.Now().UnixNano())

	// 2. Seed Users (100 users)
	log.Println("Seeding 100 users...")
	tx, err := db.BeginTx(context.Background(), nil)
	if err != nil {
		log.Fatalf("Failed to start transaction: %v", err)
	}
	userIDs := make([]string, 100)
	for i := 0; i < 100; i++ {
		id := uuid.New().String()
		userIDs[i] = id
		_, err := tx.Exec(`INSERT INTO users (id, name, email, password_hash) VALUES ($1, $2, $3, $4)`,
			id, fmt.Sprintf("User %d", i), fmt.Sprintf("user%d@example.com", i), passwordHash)
		if err != nil {
			tx.Rollback()
			log.Fatalf("Failed to insert user: %v", err)
		}
	}
	if err := tx.Commit(); err != nil {
		log.Fatalf("Failed to commit users: %v", err)
	}
	log.Println("Users seeded successfully.")

	// 3. Seed Workspaces (5 workspaces)
	log.Println("Seeding 5 workspaces...")
	tx, err = db.BeginTx(context.Background(), nil)
	if err != nil {
		log.Fatalf("Failed to start transaction: %v", err)
	}
	workspaceIDs := []string{
		"00000000-0000-0000-0000-000000000001",
		"00000000-0000-0000-0000-000000000002",
		"00000000-0000-0000-0000-000000000003",
		"00000000-0000-0000-0000-000000000004",
		"00000000-0000-0000-0000-000000000005",
	}
	for i, id := range workspaceIDs {
		ownerID := userIDs[rand.Intn(len(userIDs))]
		_, err := tx.Exec(`INSERT INTO workspaces (id, name, owner_id) VALUES ($1, $2, $3)`,
			id, fmt.Sprintf("Workspace %d", i+1), ownerID)
		if err != nil {
			tx.Rollback()
			log.Fatalf("Failed to insert workspace: %v", err)
		}
	}
	if err := tx.Commit(); err != nil {
		log.Fatalf("Failed to commit workspaces: %v", err)
	}
	log.Println("Workspaces seeded successfully.")

	// 4. Seed Boards (20 boards, 4 per workspace), labels, and board members
	log.Println("Seeding 20 boards, labels, and board members...")
	tx, err = db.BeginTx(context.Background(), nil)
	if err != nil {
		log.Fatalf("Failed to start transaction: %v", err)
	}
	boardIDs := make([]string, 20)
	boardLabels := make(map[string][]string) // map boardID -> labelIDs
	colors := []string{"#EF4444", "#3B82F6", "#10B981", "#F59E0B", "#8B5CF6"}
	labelNames := []string{"Bug", "Feature", "High Priority", "Documentation", "Blocked"}

	boardIdx := 0
	for _, wsID := range workspaceIDs {
		for b := 0; b < 4; b++ {
			boardID := uuid.New().String()
			boardIDs[boardIdx] = boardID
			boardIdx++

			// Create Board
			_, err = tx.Exec(`INSERT INTO boards (id, workspace_id, name, description) VALUES ($1, $2, $3, $4)`,
				boardID, wsID, fmt.Sprintf("Board %s-%d", wsID[:4], b+1), fmt.Sprintf("Description for Board %d", boardIdx))
			if err != nil {
				tx.Rollback()
				log.Fatalf("Failed to insert board: %v", err)
			}

			// Add Board Members (approx 10 per board)
			usedMembers := make(map[string]bool)
			for m := 0; m < 10; m++ {
				uID := userIDs[rand.Intn(len(userIDs))]
				if !usedMembers[uID] {
					usedMembers[uID] = true
					role := "member"
					if m == 0 {
						role = "admin"
					}
					_, err = tx.Exec(`INSERT INTO board_members (board_id, user_id, role) VALUES ($1, $2, $3)`,
						boardID, uID, role)
					if err != nil {
						tx.Rollback()
						log.Fatalf("Failed to insert board member: %v", err)
					}
				}
			}

			// Create 5 labels for this board
			var lblIDs []string
			for lIdx, lName := range labelNames {
				lID := uuid.New().String()
				lblIDs = append(lblIDs, lID)
				_, err = tx.Exec(`INSERT INTO labels (id, board_id, name, color) VALUES ($1, $2, $3, $4)`,
					lID, boardID, lName, colors[lIdx])
				if err != nil {
					tx.Rollback()
					log.Fatalf("Failed to insert label: %v", err)
				}
			}
			boardLabels[boardID] = lblIDs
		}
	}
	if err := tx.Commit(); err != nil {
		log.Fatalf("Failed to commit boards: %v", err)
	}
	log.Println("Boards, members, and labels seeded successfully.")

	// 5. Seed Lists (100 lists, 5 per board)
	log.Println("Seeding 100 lists...")
	tx, err = db.BeginTx(context.Background(), nil)
	if err != nil {
		log.Fatalf("Failed to start transaction: %v", err)
	}
	listIDs := make([]string, 100)
	listIdx := 0
	listNames := []string{"Todo", "In Progress", "In Review", "Done", "Backlog"}
	boardToLists := make(map[string][]string) // map boardID -> listIDs

	for _, bID := range boardIDs {
		for pos, lName := range listNames {
			listID := uuid.New().String()
			listIDs[listIdx] = listID
			listIdx++

			_, err = tx.Exec(`INSERT INTO lists (id, board_id, name, position) VALUES ($1, $2, $3, $4)`,
				listID, bID, lName, pos)
			if err != nil {
				tx.Rollback()
				log.Fatalf("Failed to insert list: %v", err)
			}
			boardToLists[bID] = append(boardToLists[bID], listID)
		}
	}
	if err := tx.Commit(); err != nil {
		log.Fatalf("Failed to commit lists: %v", err)
	}
	log.Println("Lists seeded successfully.")

	// 6. Seed Cards (2,000 cards, 20 per list) & assign labels
	log.Println("Seeding 2,000 cards and card labels...")
	tx, err = db.BeginTx(context.Background(), nil)
	if err != nil {
		log.Fatalf("Failed to start transaction: %v", err)
	}
	cardIDs := make([]string, 0, 2000)
	
	listToBoard := make(map[string]string)
	for bID, lists := range boardToLists {
		for _, lID := range lists {
			listToBoard[lID] = bID
		}
	}

	for _, lID := range listIDs {
		boardID := listToBoard[lID]
		lbls := boardLabels[boardID]

		for c := 0; c < 20; c++ {
			cardID := uuid.New().String()
			cardIDs = append(cardIDs, cardID)

			assigneeID := userIDs[rand.Intn(len(userIDs))]
			daysOffset := rand.Intn(60) - 30 // -30 to +30 days
			dueDate := time.Now().AddDate(0, 0, daysOffset)

			_, err = tx.Exec(`INSERT INTO cards (id, list_id, title, description, assignee_id, due_date, position) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
				cardID, lID, fmt.Sprintf("Card %s-%d: %s task", lID[:4], c+1, lID[:4]), fmt.Sprintf("This is the detailed description for card %d in list %s.", c+1, lID), assigneeID, dueDate.Format("2006-01-02"), c)
			if err != nil {
				tx.Rollback()
				log.Fatalf("Failed to insert card: %v", err)
			}

			// Assign 1 to 3 random labels from board
			numLabels := rand.Intn(3) + 1 // 1 to 3
			shuffledLbls := rand.Perm(len(lbls))
			for i := 0; i < numLabels; i++ {
				_, err = tx.Exec(`INSERT INTO card_labels (card_id, label_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
					cardID, lbls[shuffledLbls[i]])
				if err != nil {
					tx.Rollback()
					log.Fatalf("Failed to insert card label: %v", err)
				}
			}
		}
	}
	if err := tx.Commit(); err != nil {
		log.Fatalf("Failed to commit cards: %v", err)
	}
	log.Println("Cards and card labels seeded successfully.")

	// 7. Seed Comments (20,000 comments, 10 per card)
	log.Println("Seeding 20,000 comments (chunked)...")
	tx, err = db.BeginTx(context.Background(), nil)
	if err != nil {
		log.Fatalf("Failed to start transaction: %v", err)
	}
	commentCount := 0
	for _, cID := range cardIDs {
		for co := 0; co < 10; co++ {
			commentID := uuid.New().String()
			userID := userIDs[rand.Intn(len(userIDs))]
			_, err = tx.Exec(`INSERT INTO comments (id, card_id, user_id, body) VALUES ($1, $2, $3, $4)`,
				commentID, cID, userID, fmt.Sprintf("Comment %d for card %s. This is comment text to test non-indexed LIKE performance. Researching concurrent database load testing strategies.", co+1, cID))
			if err != nil {
				tx.Rollback()
				log.Fatalf("Failed to insert comment: %v", err)
			}
			commentCount++
			
			// Commit and restart transaction every 5000 records to keep memory usage low
			if commentCount%5000 == 0 {
				if err := tx.Commit(); err != nil {
					log.Fatalf("Failed to commit chunk comments: %v", err)
				}
				tx, err = db.BeginTx(context.Background(), nil)
				if err != nil {
					log.Fatalf("Failed to restart transaction: %v", err)
				}
			}
		}
	}
	if err := tx.Commit(); err != nil {
		log.Fatalf("Failed to commit final comments: %v", err)
	}
	log.Printf("Successfully seeded %d comments.", commentCount)

	// 8. Seed attachments (1,000 attachments)
	log.Println("Seeding 1,000 attachment records...")
	tx, err = db.BeginTx(context.Background(), nil)
	if err != nil {
		log.Fatalf("Failed to start transaction: %v", err)
	}
	fileNames := []string{"proposal.pdf", "architecture.png", "mockup.fig", "spreadsheet.xlsx", "code.zip"}
	for i := 0; i < 1000; i++ {
		attID := uuid.New().String()
		cID := cardIDs[rand.Intn(len(cardIDs))]
		fName := fileNames[rand.Intn(len(fileNames))]
		fPath := fmt.Sprintf("/uploads/mock_%s", attID)
		
		var thumbPath *string
		if rand.Float32() < 0.5 {
			tPath := fmt.Sprintf("/uploads/thumbnails/mock_%s_256.png", attID)
			thumbPath = &tPath
		}
		
		_, err = tx.Exec(`INSERT INTO attachments (id, card_id, file_name, file_path, thumbnail_path) VALUES ($1, $2, $3, $4, $5)`,
			attID, cID, fName, fPath, thumbPath)
		if err != nil {
			tx.Rollback()
			log.Fatalf("Failed to insert attachment: %v", err)
		}
	}
	if err := tx.Commit(); err != nil {
		log.Fatalf("Failed to commit attachments: %v", err)
	}
	log.Println("Attachments seeded successfully.")
	log.Printf("🎉 Database seeding completed successfully in %v!", time.Since(startTime))
}
