package cli

import (
	"fmt"
	"os"
	"strconv"
	"strings"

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

It follows the study plan's current week in the export (` + "`make week WEEK=n`" + ` sets it):
new cards of weeks 1 to n are unsuspended and later weeks' new cards suspended. --week
overrides the week for one push, e.g. to preview with --dry-run. Reviewed cards are never
touched.`,
	RunE: runVerbs,
}

// cardsPath overrides verbs.cards_path in the config
var cardsPath string

// weekFlag overrides the study plan's current week for one push: a number, or "all"
var weekFlag string

func init() {
	verbsCmd.Flags().StringVar(&cardsPath, "cards", "", "Path to anki-verbs.json (overrides verbs.cards_path)")
	verbsCmd.Flags().StringVar(&weekFlag, "week", "", `Release the study plan up to this week instead of its current one: a number, or "all"`)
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

	week := 0
	if weekFlag != "" {
		if week, err = parseWeek(weekFlag); err != nil {
			return printError("%w", err)
		}
	}

	pusher := sync.NewVerbPusher(ctx.SheetsClient, ctx.AnkiClient, ctx.TTSClient, ctx.Config, ctx.Logger, os.Stdout)
	pusher.Week = week
	if err := pusher.Push(getDryRun()); err != nil {
		return printError("verbs push failed: %w", err)
	}
	return nil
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
