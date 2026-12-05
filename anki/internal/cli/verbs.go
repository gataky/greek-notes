package cli

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/gataky/sync/internal/config"
	"github.com/gataky/sync/internal/sync"
	"github.com/gataky/sync/pkg/models"
	"github.com/spf13/cobra"
)

var verbsCmd = &cobra.Command{
	Use:   "verbs",
	Short: "Push the verb deck (forms and aspect cards) to Anki",
	Long: `Push the verb deck to Anki: a "Greek verb" note for each active verb in the sheet
(produce its past continuous, aorist and future, and recognise hard aorists) and a
"Greek aspect" cloze note for each of its past-tense sentences.

The forms, groups and sentences are read from the repo's exports/anki-verbs.json
(--cards, else verbs.cards_path in the config). ` + "`make push-verbs`" + ` at the repo root
rebuilds it and passes its path. Only notes whose content changed are updated, and
nothing is deleted.

--week n follows the study plan in the export: new cards of weeks 1 to n are unsuspended
and later weeks' new cards suspended (--week all releases everything). The week is saved
in ~/.config/sync/verbs-week, so later pushes keep it. Reviewed cards are never touched.`,
	RunE: runVerbs,
}

// cardsPath overrides verbs.cards_path in the config
var cardsPath string

// weekFlag sets and saves the study plan's current week: a number, or "all"
var weekFlag string

// weekFile holds the study plan's current week, between pushes.
const weekFile = "verbs-week"

func init() {
	verbsCmd.Flags().StringVar(&cardsPath, "cards", "", "Path to anki-verbs.json (overrides verbs.cards_path)")
	verbsCmd.Flags().StringVar(&weekFlag, "week", "", `Release the study plan up to this week, a number or "all" (saved for later pushes)`)
	rootCmd.AddCommand(verbsCmd)
}

func runVerbs(cmd *cobra.Command, args []string) error {
	ctx, err := Bootstrap(BootstrapOptions{EnableTTS: true})
	if err != nil {
		return err
	}
	defer ctx.Close()

	if cardsPath != "" {
		if ctx.Config.Verbs == nil {
			ctx.Config.Verbs = &models.VerbsConfig{}
		}
		ctx.Config.Verbs.CardsPath = cardsPath
	}

	week, err := studyWeek(weekFlag, getDryRun())
	if err != nil {
		return printError("%w", err)
	}

	pusher := sync.NewVerbPusher(ctx.SheetsClient, ctx.AnkiClient, ctx.TTSClient, ctx.Config, ctx.Logger, os.Stdout)
	pusher.Week = week
	if err := pusher.Push(getDryRun()); err != nil {
		return printError("verbs push failed: %w", err)
	}
	return nil
}

// studyWeek returns the study plan's week: the flag's, which is saved unless this is a dry run,
// else the saved one, else 0 (not following the plan).
func studyWeek(flag string, dryRun bool) (int, error) {
	dir, err := config.GetConfigDir()
	if err != nil {
		return 0, err
	}
	path := filepath.Join(dir, weekFile)

	value := strings.TrimSpace(flag)
	if value == "" {
		data, err := os.ReadFile(path)
		if errors.Is(err, fs.ErrNotExist) {
			return 0, nil
		}
		if err != nil {
			return 0, fmt.Errorf("failed to read the study week: %w", err)
		}
		value = strings.TrimSpace(string(data))
	}

	week, err := parseWeek(value)
	if err != nil {
		return 0, err
	}
	if flag != "" && !dryRun {
		if err := os.WriteFile(path, []byte(value+"\n"), 0o644); err != nil {
			return 0, fmt.Errorf("failed to save the study week: %w", err)
		}
	}
	return week, nil
}

// parseWeek reads a week: a number from 1, or "all".
func parseWeek(value string) (int, error) {
	if strings.EqualFold(value, "all") {
		return sync.AllWeeks, nil
	}
	week, err := strconv.Atoi(value)
	if err != nil || week < 1 {
		return 0, fmt.Errorf(`--week must be a week number from 1, or "all", not %q`, value)
	}
	return week, nil
}
