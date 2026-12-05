// Package verbs builds the verb deck: "Greek verb" notes (produce a verb's past and future forms,
// and recognise hard aorists) and "Greek aspect" cloze notes (choose the past continuous or the
// aorist in a sentence).
//
// The forms, groups, highlighted letters and sentences come from the repo's exports/anki-verbs.json
// (`make anki-verbs`), which runs the same JavaScript as the site's verb tables and aspect forks
// pages, so the cards always agree with the site. This package only lays them out as notes.
package verbs

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// Export is the content of anki-verbs.json.
type Export struct {
	Plan   *Plan   `json:"plan"`
	Groups []Group `json:"groups"`
	Verbs  []Verb  `json:"verbs"`
	Cloze  []Cloze `json:"cloze"`
}

// Plan is the study plan's weeks (docs/data/study-plan.json). Every verb and sentence has a week:
// the plan's, or Later for the verbs it doesn't list. The sync tags notes with their week and
// releases weeks 1 to Current, keeping the rest suspended.
type Plan struct {
	Weeks   []PlanWeek `json:"weeks"`
	Later   int        `json:"later"`   // the week after the last, for verbs the plan doesn't list
	Current int        `json:"current"` // the week reached (`make week`), 0 for none; Later releases everything
}

// PlanWeek is one week of the plan.
type PlanWeek struct {
	Week  int    `json:"week"`
	Focus string `json:"focus"`
}

// WeekTag is the tag for a note in the given week: plan::week-3, or plan::later.
func (p *Plan) WeekTag(week int) string {
	if week >= p.Later {
		return PlanTagPrefix + "later"
	}
	return fmt.Sprintf("%sweek-%d", PlanTagPrefix, week)
}

// Focus returns a week's focus, or "" for a week the plan doesn't have.
func (p *Plan) Focus(week int) string {
	for _, w := range p.Weeks {
		if w.Week == week {
			return w.Focus
		}
	}
	return ""
}

// PlanTagPrefix groups the study plan's tags, so the browser can show a week: tag:plan::week-3.
const PlanTagPrefix = "plan::"

// Group is one of the aspect forks page's groups: how the present stem turns into the perfective one.
type Group struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Rule string `json:"rule"`
	Note string `json:"note"`
}

// Verb is a verb with its 1st singular forms: an active verb, or one the study plan lists. Verbs
// are listed in learning order: by study plan week, then regular groups first, irregular last.
type Verb struct {
	Greek     string   `json:"greek"`
	English   string   `json:"english"`
	Group     string   `json:"group"`
	GroupName string   `json:"groupName"`
	GroupRule string   `json:"groupRule"`
	GroupNote string   `json:"groupNote"`
	Week      int      `json:"week"` // in the study plan
	Present   string   `json:"present"`
	Imperfect string   `json:"imperfect"`
	Aorist    string   `json:"aorist"` // empty for verbs with no perfective (έχω)
	Future    string   `json:"future"` // with θα
	Marked    Marked   `json:"marked"`
	Notes     []string `json:"notes"`
	Recognize string   `json:"recognize"` // the past form for the recognition card, or empty for none
	Example   *Example `json:"example"`
}

// Marked holds the forms as HTML, with the augment and changed letters in spans
// (aug, chg, drop, ins, pre) that the note type's CSS colours like the aspect forks page.
type Marked struct {
	Present   string `json:"present"`
	Imperfect string `json:"imperfect"`
	Aorist    string `json:"aorist"`
	Future    string `json:"future"`
}

// Example is a Greek sentence and its translation.
type Example struct {
	El string `json:"el"`
	En string `json:"en"`
}

// Cloze is a past-tense sentence with its verb blanked, from the tense and aspect drill.
type Cloze struct {
	Verb   string `json:"verb"`
	Group  string `json:"group"`
	Week   int    `json:"week"`   // in the study plan: its verb's, or the plan's aspect week if later
	Aspect string `json:"aspect"` // continuous or simple
	Reason string `json:"reason"` // why this aspect, e.g. "a single, finished action"
	El     string `json:"el"`
	En     string `json:"en"`   // the verb is marked: "I *swept* the kitchen"
	Text   string `json:"text"` // El with the answer as {{c1::answer::dictionary form}}
	Note   string `json:"note"`
}

// Load reads anki-verbs.json. A leading ~ in the path is expanded.
func Load(path string) (*Export, error) {
	path, err := expandHome(path)
	if err != nil {
		return nil, err
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("failed to read verb cards (run `make anki-verbs` at the repo root): %w", err)
	}
	var export Export
	if err := json.Unmarshal(data, &export); err != nil {
		return nil, fmt.Errorf("failed to parse %s: %w", path, err)
	}
	if len(export.Verbs) == 0 {
		return nil, fmt.Errorf("%s has no verbs", path)
	}
	return &export, nil
}

func expandHome(path string) (string, error) {
	if path != "~" && !strings.HasPrefix(path, "~/") {
		return path, nil
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return "", fmt.Errorf("failed to find home directory: %w", err)
	}
	return filepath.Join(home, strings.TrimPrefix(path, "~")), nil
}
