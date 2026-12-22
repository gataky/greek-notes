package sync

import (
	"fmt"
	"strings"
	"time"

	"github.com/gataky/sync/internal/mapper"
	"github.com/gataky/sync/internal/sheets"
	"github.com/gataky/sync/pkg/models"
)

// attachVariants splits the sheet's cards into main cards and secondary words, and attaches each
// secondary word to the card of the main word it names. A secondary word has no card of its own.
// Returns an error, before anything is written, if a main word can't be found or is ambiguous.
func attachVariants(cards []*models.VocabCard) (mains, variants []*models.VocabCard, err error) {
	byGreek := make(map[string][]*models.VocabCard)
	for _, card := range cards {
		if card.IsVariant() {
			variants = append(variants, card)
			continue
		}
		mains = append(mains, card)
		greek := strings.TrimSpace(card.Greek)
		byGreek[greek] = append(byGreek[greek], card)
	}

	var problems []string
	for _, v := range variants {
		found := byGreek[v.MainWord]
		switch {
		case len(found) == 1:
			found[0].Variants = append(found[0].Variants, &models.Variant{Card: v})
		case len(found) > 1:
			rows := make([]string, len(found))
			for i, m := range found {
				rows[i] = fmt.Sprint(m.RowNumber)
			}
			problems = append(problems, fmt.Sprintf("row %d (%s): main word %q is on more than one row (%s)",
				v.RowNumber, v.Greek, v.MainWord, strings.Join(rows, ", ")))
		default:
			problems = append(problems, fmt.Sprintf("row %d (%s): main word %q isn't the Greek of any main row; "+
				"it may be misspelled, or be a secondary word itself", v.RowNumber, v.Greek, v.MainWord))
		}
	}
	if len(problems) > 0 {
		return nil, nil, fmt.Errorf("secondary words can't be placed:\n  %s", strings.Join(problems, "\n  "))
	}
	return mains, variants, nil
}

// variantNeedsRegen reports whether any of a card's secondary words asks for new audio.
func variantNeedsRegen(card *models.VocabCard) bool {
	for _, v := range card.Variants {
		if strings.TrimSpace(v.Card.RegenTTS) != "" {
			return true
		}
	}
	return false
}

// attachVariantAudio finds or generates the audio of each secondary word on a card and stores any new
// audio in Anki, so the card can play it.
func (p *Pusher) attachVariantAudio(card *models.VocabCard, ttsEnabled bool) error {
	if !ttsEnabled {
		return nil
	}
	for _, v := range card.Variants {
		audioData, filename := p.generateAudioForCard(v.Card)
		if len(audioData) > 0 {
			if err := p.ankiClient.StoreAudioFile(filename, audioData); err != nil {
				return fmt.Errorf("audio for %s: %w", v.Card.Greek, err)
			}
			if p.config.TextToSpeech.RequestDelayMs > 0 {
				time.Sleep(time.Duration(p.config.TextToSpeech.RequestDelayMs) * time.Millisecond)
			}
		}
		v.Audio = filename
	}
	return nil
}

// clearVariantRegen clears the Regen TTS flag of a card's secondary words once the card holding their
// audio has been pushed.
func (p *Pusher) clearVariantRegen(card *models.VocabCard, headers map[string]int, ttsEnabled bool) []sheets.CellUpdate {
	var updates []sheets.CellUpdate
	if !ttsEnabled {
		return updates
	}
	for _, v := range card.Variants {
		if strings.TrimSpace(v.Card.RegenTTS) != "" {
			updates = append(updates, sheets.BuildRegenTTSClearUpdate(v.Card.RowNumber, headers)...)
		}
	}
	return updates
}

// retireVariants deletes the notes that secondary words had when they were cards of their own, and
// marks their rows as pushed: no Anki ID, and a checksum. A row whose word stops being secondary
// (its main word is cleared) has no Anki ID, so the next push creates a card for it again.
func (p *Pusher) retireVariants(variants []*models.VocabCard, dryRun bool) ([]sheets.CellUpdate, error) {
	var updates []sheets.CellUpdate
	var toDelete []*models.VocabCard

	for _, v := range variants {
		if v.AnkiID != 0 {
			toDelete = append(toDelete, v)
			continue
		}
		if mapper.HasChanged(v) && !dryRun {
			mapper.UpdateChecksum(v)
			updates = append(updates, sheets.BuildVariantUpdate(v.RowNumber, v.StoredChecksum)...)
		}
	}

	if len(toDelete) == 0 {
		return updates, nil
	}

	ids := make([]int64, len(toDelete))
	for i, v := range toDelete {
		ids[i] = v.AnkiID
		verb := "Deleting"
		if dryRun {
			verb = "DRY RUN: Would delete"
		}
		p.logger.Info("%s the card for '%s' (%s, Anki ID %d): it's now shown on %s's card as %s",
			verb, v.English, v.Greek, v.AnkiID, v.MainWord, v.VariantType)
	}
	p.logger.AddStat("deleted", len(ids))
	if dryRun {
		return updates, nil
	}

	if err := p.ankiClient.DeleteNotes(ids); err != nil {
		return updates, fmt.Errorf("failed to delete the notes of %d secondary words: %w", len(ids), err)
	}
	for _, v := range toDelete {
		mapper.UpdateChecksum(v)
		updates = append(updates, sheets.BuildVariantUpdate(v.RowNumber, v.StoredChecksum)...)
	}
	return updates, nil
}
