package sync

import (
	"crypto/sha1"
	"encoding/hex"
	"fmt"
	"io"
	"maps"
	"slices"
	"strings"
	"time"

	"github.com/gataky/sync/internal/anki"
	"github.com/gataky/sync/internal/logging"
	"github.com/gataky/sync/internal/mapper"
	"github.com/gataky/sync/internal/verbs"
	"github.com/gataky/sync/pkg/models"
)

// VerbAnkiClient is what the verb sync needs from Anki.
type VerbAnkiClient interface {
	CreateDeck(deckName string) error
	EnsureModel(spec anki.ModelSpec) error
	NotesOfType(modelName string) ([]anki.NoteInfo, error)
	CreateNote(deckName, modelName string, fields map[string]string, tags []string) (int64, error)
	UpdateNote(noteID int64, fields map[string]string, tags []string) error
	StoreAudioFile(filename string, audioData []byte) error
	CardsOfNotes(noteIDs []int64) ([]anki.CardInfo, error)
	SetSuspended(cardIDs []int64, suspend bool) error
}

// AllWeeks releases every week of the study plan, and the verbs it doesn't list.
const AllWeeks = 1 << 20

// VerbPusher pushes the verb deck: a "Greek verb" note for each active verb in the sheet, and a
// "Greek aspect" cloze note for each of its past-tense sentences. The forms and sentences come
// from greek-notes' anki-verbs.json; the sheet decides which verbs are in and gives their meaning.
//
// Notes are matched in Anki on a key field (the present, or verb|sentence), so nothing is written
// back to the sheet. A note is updated only when its fields or group tag differ. Notes whose verb
// or sentence is gone are listed, never deleted, since that would lose their review history.
//
// It follows the study plan's current week: the new cards of weeks 1 to it are unsuspended and
// later weeks' new cards are suspended. Cards that have been reviewed are never touched.
type VerbPusher struct {
	// Week overrides the study plan's current week for this push: 0 to use the plan's, AllWeeks
	// for everything.
	Week int

	sheets SheetsClientInterface
	anki   VerbAnkiClient
	tts    TTSClientInterface
	config *models.Config
	logger *logging.SyncLogger
	media  mediaLibrary
	out    io.Writer

	notices []string
}

// NewVerbPusher creates a VerbPusher. tts may be nil, in which case no new audio is made.
func NewVerbPusher(sheets SheetsClientInterface, ankiClient VerbAnkiClient, tts TTSClientInterface,
	config *models.Config, logger *logging.SyncLogger, out io.Writer) *VerbPusher {
	return &VerbPusher{
		sheets: sheets,
		anki:   ankiClient,
		tts:    tts,
		config: config,
		logger: logger,
		media:  mediaLibrary(ankiMediaDir(config.AnkiProfile)),
		out:    out,
	}
}

// noteCounts tallies what a sync did to one note type's notes.
type noteCounts struct {
	created, updated, unchanged, failed int
}

func (c noteCounts) String() string {
	parts := []string{
		fmt.Sprintf("%d new", c.created),
		fmt.Sprintf("%d updated", c.updated),
		fmt.Sprintf("%d unchanged", c.unchanged),
	}
	if c.failed > 0 {
		parts = append(parts, fmt.Sprintf("%d failed", c.failed))
	}
	return strings.Join(parts, ", ")
}

// Push syncs the verb deck. With dryRun, it reports what would change and writes nothing.
func (p *VerbPusher) Push(dryRun bool) error {
	if p.config.Verbs == nil || strings.TrimSpace(p.config.Verbs.CardsPath) == "" {
		return fmt.Errorf("no verb cards file: pass --cards or set verbs.cards_path to the repo's exports/anki-verbs.json (make push-verbs does this)")
	}
	cfg := p.config.Verbs.WithDefaults()

	export, err := verbs.Load(cfg.CardsPath)
	if err != nil {
		return err
	}
	sheetVerbs, err := p.readSheetVerbs()
	if err != nil {
		return err
	}

	verbNotes, clozeNotes := p.buildNotes(export, sheetVerbs)

	if !dryRun {
		for _, deck := range []string{cfg.Deck, cfg.ClozeDeck} {
			if err := p.anki.CreateDeck(deck); err != nil {
				return fmt.Errorf("failed to create deck %s: %w", deck, err)
			}
		}
		for _, spec := range []anki.ModelSpec{verbs.VerbModel(), verbs.ClozeModel()} {
			if err := p.anki.EnsureModel(spec); err != nil {
				return err
			}
		}
	}

	noteWeeks := make(map[int64]int)
	verbCounts, err := p.syncNotes(verbs.VerbModelName, cfg.Deck, verbNotes, noteWeeks, dryRun)
	if err != nil {
		return err
	}
	clozeCounts, err := p.syncNotes(verbs.ClozeModelName, cfg.ClozeDeck, clozeNotes, noteWeeks, dryRun)
	if err != nil {
		return err
	}
	planLine, err := p.release(export.Plan, noteWeeks, dryRun)
	if err != nil {
		return err
	}

	prefix := ""
	if dryRun {
		prefix = "Dry run, nothing written. "
	}
	fmt.Fprintf(p.out, "%sVerbs (%s): %s\n", prefix, cfg.Deck, verbCounts)
	fmt.Fprintf(p.out, "%sAspect sentences (%s): %s\n", prefix, cfg.ClozeDeck, clozeCounts)
	if planLine != "" {
		fmt.Fprintf(p.out, "%s%s\n", prefix, planLine)
	}
	for _, n := range p.notices {
		fmt.Fprintf(p.out, "  ! %s\n", n)
	}
	if verbCounts.failed+clozeCounts.failed > 0 {
		return fmt.Errorf("%d notes failed; run with -v for details", verbCounts.failed+clozeCounts.failed)
	}
	return nil
}

func (p *VerbPusher) notice(format string, args ...any) {
	msg := fmt.Sprintf(format, args...)
	p.notices = append(p.notices, msg)
	p.logger.Warn("%s", msg)
}

// sheetVerb is a verb in the sheet, with whether it's active.
type sheetVerb struct {
	verbs.SheetVerb
	active bool
}

// readSheetVerbs returns the sheet's verbs by their Greek. A verb on several rows gets its
// meanings joined, as greek-notes' verbs.json does, and the first examples given.
func (p *VerbPusher) readSheetVerbs() (map[string]sheetVerb, error) {
	rows, err := p.sheets.ReadSheet(p.config.GoogleSheetID, p.config.SheetName)
	if err != nil {
		return nil, fmt.Errorf("failed to read sheet: %w", err)
	}
	headers, err := p.sheets.ParseHeaders(rows)
	if err != nil {
		return nil, fmt.Errorf("failed to parse headers: %w", err)
	}
	if err := p.sheets.ValidateRequiredColumns(headers, []string{"English", "Greek", "Part of Speech", "Voice"}); err != nil {
		return nil, fmt.Errorf("sheet validation failed: %w", err)
	}

	out := make(map[string]sheetVerb)
	for i := 1; i < len(rows); i++ {
		if len(rows[i]) == 0 {
			continue
		}
		card, err := mapper.RowToCard(rows[i], headers, i+1)
		if err != nil {
			return nil, err
		}
		if !strings.EqualFold(strings.TrimSpace(card.PartOfSpeech), "verb") {
			continue
		}
		greek := strings.TrimSpace(card.Greek)
		english := strings.TrimSpace(card.English)
		v, seen := out[greek]
		switch {
		case !seen:
			v.English = english
		case english != "" && !slices.Contains(strings.Split(v.English, "; "), english):
			v.English += "; " + english
		}
		if v.Examples == "" {
			v.Examples = card.Examples
		}
		if strings.EqualFold(strings.TrimSpace(card.Voice), "active") {
			v.active = true
		}
		out[greek] = v
	}
	return out, nil
}

// buildNotes joins the export with the sheet: a verb gets notes only if the sheet has it. The
// export has the sheet's active verbs, and the study plan's other verbs (είμαι).
func (p *VerbPusher) buildNotes(export *verbs.Export, sheetVerbs map[string]sheetVerb) (verbNotes, clozeNotes []verbs.Note) {
	kept := make(map[string]bool)
	for _, v := range export.Verbs {
		sv, ok := sheetVerbs[v.Greek]
		if !ok {
			p.notice("%s is in anki-verbs.json but isn't a verb in the sheet, so it's skipped (run `make sync` in greek-notes)", v.Greek)
			continue
		}
		kept[v.Greek] = true
		verbNotes = append(verbNotes, withWeekTag(export.Plan, verbs.VerbNote(v, sv.SheetVerb)))
	}
	for _, greek := range slices.Sorted(maps.Keys(sheetVerbs)) {
		if sheetVerbs[greek].active && !kept[greek] {
			p.notice("%s is an active verb in the sheet but not in anki-verbs.json yet (run `make sync` in greek-notes)", greek)
		}
	}
	for _, c := range export.Cloze {
		if kept[c.Verb] {
			clozeNotes = append(clozeNotes, withWeekTag(export.Plan, verbs.ClozeNote(c)))
		}
	}
	return verbNotes, clozeNotes
}

// withWeekTag adds the study plan's week tag to a note. An export without a plan adds none.
func withWeekTag(plan *verbs.Plan, note verbs.Note) verbs.Note {
	if plan != nil && note.Week > 0 {
		note.Tags = append(note.Tags, plan.WeekTag(note.Week))
	} else {
		note.Week = 0
	}
	return note
}

// pendingAudio is a sound file a note refers to that isn't in Anki's media folder yet.
type pendingAudio struct {
	field, filename, text string
}

// syncNotes creates and updates one note type's notes, in the given order (which becomes Anki's
// new-card order for created notes). It records each note's study plan week in noteWeeks.
func (p *VerbPusher) syncNotes(model, deck string, notes []verbs.Note, noteWeeks map[int64]int, dryRun bool) (noteCounts, error) {
	var counts noteCounts
	existing, err := p.anki.NotesOfType(model)
	if err != nil {
		return counts, err
	}
	keyField := verbs.KeyField(model)
	byKey := make(map[string]anki.NoteInfo, len(existing))
	for _, n := range existing {
		byKey[n.Fields[keyField]] = n
	}

	seen := make(map[string]bool, len(notes))
	for _, note := range notes {
		key := note.Fields[keyField]
		seen[key] = true
		current, exists := byKey[key]

		fields := maps.Clone(note.Fields)
		var pending []pendingAudio
		for _, a := range note.Audio {
			filename, missing := p.audioFile(a)
			switch {
			case filename == "" && exists:
				fields[a.Field] = current.Fields[a.Field] // no TTS: keep whatever the note has
			case filename == "":
				fields[a.Field] = ""
			default:
				fields[a.Field] = "[sound:" + filename + "]"
				if missing {
					pending = append(pending, pendingAudio{a.Field, filename, a.Text})
				}
			}
		}
		tags := mergeTags(current.Tags, note.Tags)
		if exists && note.Week > 0 {
			noteWeeks[current.ID] = note.Week
		}

		if exists && len(pending) == 0 && fieldsMatch(current.Fields, fields) && tagsMatch(current.Tags, tags) {
			counts.unchanged++
			continue
		}

		if dryRun {
			verb := "create"
			if exists {
				verb = "update"
			}
			p.logger.Info("DRY RUN: would %s %s %q (%d audio files to generate)", verb, model, note.Label, len(pending))
			if exists {
				counts.updated++
			} else {
				counts.created++
			}
			continue
		}

		for _, a := range pending {
			if err := p.makeAudio(a); err != nil {
				p.logger.Error("audio for %q: %v", a.text, err)
				fields[a.field] = ""
				if exists {
					fields[a.field] = current.Fields[a.field]
				}
			}
		}

		if exists {
			if err := p.anki.UpdateNote(current.ID, fields, tags); err != nil {
				p.logger.Error("%s %q: %v", model, note.Label, err)
				counts.failed++
				continue
			}
			p.logger.Info("Updated %s %q", model, note.Label)
			counts.updated++
		} else {
			id, err := p.anki.CreateNote(deck, model, fields, tags)
			if err != nil {
				p.logger.Error("%s %q: %v", model, note.Label, err)
				counts.failed++
				continue
			}
			if note.Week > 0 {
				noteWeeks[id] = note.Week
			}
			p.logger.Info("Created %s %q", model, note.Label)
			counts.created++
		}
	}

	var gone []string
	for key := range byKey {
		if !seen[key] {
			gone = append(gone, key)
		}
	}
	if len(gone) > 0 {
		slices.Sort(gone)
		p.notice("%d %s notes in Anki are no longer in the export, left as they are: %s", len(gone), model, strings.Join(gone, ", "))
	}
	return counts, nil
}

// audioFile returns the file an audio field should play and whether it still has to be made.
// It returns "" when there's no file and no TTS to make one.
//
// A word's audio is shared with the vocabulary deck ({word}.mp3 or {word}-{source}-{n}.mp3), so
// the present reuses the file its vocabulary card already has. Other audio is named after a hash
// of its text, so a changed sentence or form gets a new file.
func (p *VerbPusher) audioFile(a verbs.Audio) (string, bool) {
	source := providerSource(p.config.TextToSpeech)
	canMake := p.tts != nil && source != "" && p.config.TextToSpeech != nil && p.config.TextToSpeech.Enabled

	if a.Word {
		if existing := p.media.wordAudio(a.Text, source); existing != "" {
			return existing, false
		}
		if !canMake {
			return "", false
		}
		_, version := p.media.latestWordAudio(a.Text, source)
		return wordAudioFilename(a.Text, source, version+1), true
	}

	if source == "" {
		return "", false
	}
	filename := hashedAudioFilename(a.Text, source)
	if p.media.exists(filename) {
		return filename, false
	}
	if !canMake {
		return "", false
	}
	return filename, true
}

// hashedAudioFilename names the audio for a phrase or sentence: verbs-{hash}-{source}.mp3.
func hashedAudioFilename(text, source string) string {
	sum := sha1.Sum([]byte(text))
	return fmt.Sprintf("verbs-%s-%s.mp3", hex.EncodeToString(sum[:])[:12], source)
}

func (p *VerbPusher) makeAudio(a pendingAudio) error {
	data, err := p.tts.GenerateAudio(a.text)
	if err != nil {
		return err
	}
	if err := p.anki.StoreAudioFile(a.filename, data); err != nil {
		return err
	}
	p.logger.Info("Generated audio %s for %q", a.filename, a.text)
	if delay := p.config.TextToSpeech.RequestDelayMs; delay > 0 {
		time.Sleep(time.Duration(delay) * time.Millisecond)
	}
	return nil
}

// fieldsMatch reports whether a note already has every field value we'd write.
func fieldsMatch(current, want map[string]string) bool {
	for name, value := range want {
		if current[name] != value {
			return false
		}
	}
	return true
}

// mergeTags keeps a note's own tags (marked, leech, anything added by hand) and replaces its
// aspect:: and plan:: tags with ours.
func mergeTags(current, ours []string) []string {
	var out []string
	for _, t := range current {
		lower := strings.ToLower(t)
		if !strings.HasPrefix(lower, "aspect::") && !strings.HasPrefix(lower, verbs.PlanTagPrefix) {
			out = append(out, t)
		}
	}
	return append(out, ours...)
}

// release follows the study plan: it unsuspends the new cards of weeks 1 to the current week (or
// p.Week) and suspends the new cards of later weeks. Cards that have been reviewed are left as they
// are, so going back a week never hides one, and neither does a card suspended by hand once it has
// been reviewed (a leech). It returns a line for the summary.
func (p *VerbPusher) release(plan *verbs.Plan, noteWeeks map[int64]int, dryRun bool) (string, error) {
	if plan == nil || len(noteWeeks) == 0 {
		return "", nil
	}
	week := p.Week
	if week <= 0 {
		week = plan.Current
	}
	if week <= 0 {
		return "Study plan: no week chosen, so nothing is suspended. Start with `make week WEEK=1`.", nil
	}

	cards, err := p.anki.CardsOfNotes(slices.Sorted(maps.Keys(noteWeeks)))
	if err != nil {
		return "", err
	}
	var suspend, unsuspend []int64
	toLearn, held := 0, 0
	for _, c := range cards {
		if !c.New || noteWeeks[c.NoteID] == 0 {
			continue
		}
		if noteWeek := noteWeeks[c.NoteID]; noteWeek <= week {
			toLearn++
			if c.Suspended {
				unsuspend = append(unsuspend, c.ID)
			}
		} else {
			held++
			if !c.Suspended {
				suspend = append(suspend, c.ID)
			}
		}
	}
	if !dryRun {
		if err := p.anki.SetSuspended(unsuspend, false); err != nil {
			return "", err
		}
		if err := p.anki.SetSuspended(suspend, true); err != nil {
			return "", err
		}
	}

	where := "all weeks"
	if week < plan.Later {
		where = fmt.Sprintf("week %d", week)
		if focus := plan.Focus(week); focus != "" {
			where += " (" + focus + ")"
		}
	}
	return fmt.Sprintf("Study plan, %s: %d new cards released, %d held back; %d unsuspended, %d suspended.",
		where, toLearn, held, len(unsuspend), len(suspend)), nil
}

// tagsMatch compares tags as sets, ignoring case as Anki does.
func tagsMatch(a, b []string) bool {
	set := func(tags []string) map[string]bool {
		m := make(map[string]bool, len(tags))
		for _, t := range tags {
			m[strings.ToLower(t)] = true
		}
		return m
	}
	return maps.Equal(set(a), set(b))
}
