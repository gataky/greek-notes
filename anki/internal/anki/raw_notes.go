package anki

import (
	"fmt"
	"strconv"
	"strings"
)

// NoteInfo is a note as AnkiConnect's notesInfo returns it, with plain field values.
type NoteInfo struct {
	ID     int64
	Fields map[string]string
	Tags   []string
}

// NotesOfType returns every note of a note type, in any deck.
func (c *AnkiClient) NotesOfType(modelName string) ([]NoteInfo, error) {
	var ids []int64
	if err := c.call("findNotes", map[string]any{"query": fmt.Sprintf(`"note:%s"`, modelName)}, &ids); err != nil {
		return nil, fmt.Errorf("failed to find %s notes: %w", modelName, err)
	}
	if len(ids) == 0 {
		return nil, nil
	}

	var infos []struct {
		NoteID int64 `json:"noteId"`
		Fields map[string]struct {
			Value string `json:"value"`
		} `json:"fields"`
		Tags []string `json:"tags"`
	}
	if err := c.call("notesInfo", map[string]any{"notes": ids}, &infos); err != nil {
		return nil, fmt.Errorf("failed to read %s notes: %w", modelName, err)
	}

	notes := make([]NoteInfo, 0, len(infos))
	for _, info := range infos {
		fields := make(map[string]string, len(info.Fields))
		for name, f := range info.Fields {
			fields[name] = f.Value
		}
		notes = append(notes, NoteInfo{ID: info.NoteID, Fields: fields, Tags: info.Tags})
	}
	return notes, nil
}

// CreateNote adds a note with the given fields and tags and returns its ID. Duplicates of the
// first field are allowed: callers match notes on their own key.
func (c *AnkiClient) CreateNote(deckName, modelName string, fields map[string]string, tags []string) (int64, error) {
	params := map[string]any{"note": map[string]any{
		"deckName":  deckName,
		"modelName": modelName,
		"fields":    fields,
		"tags":      tags,
		"options":   map[string]any{"allowDuplicate": true},
	}}
	var id int64
	if err := c.call("addNote", params, &id); err != nil {
		return 0, fmt.Errorf("failed to add note: %w", err)
	}
	return id, nil
}

// UpdateNote replaces a note's fields and tags. Review history is not affected.
func (c *AnkiClient) UpdateNote(noteID int64, fields map[string]string, tags []string) error {
	params := map[string]any{"note": map[string]any{"id": noteID, "fields": fields, "tags": tags}}
	if err := c.call("updateNote", params, nil); err != nil {
		return fmt.Errorf("failed to update note %d: %w", noteID, err)
	}
	return nil
}

// CardInfo is a card's state, as far as the study plan needs it.
type CardInfo struct {
	ID        int64
	NoteID    int64
	New       bool // never reviewed
	Suspended bool
}

// CardsOfNotes returns the cards of the given notes.
func (c *AnkiClient) CardsOfNotes(noteIDs []int64) ([]CardInfo, error) {
	if len(noteIDs) == 0 {
		return nil, nil
	}
	ids := make([]string, len(noteIDs))
	for i, id := range noteIDs {
		ids[i] = strconv.FormatInt(id, 10)
	}
	var cardIDs []int64
	if err := c.call("findCards", map[string]any{"query": "nid:" + strings.Join(ids, ",")}, &cardIDs); err != nil {
		return nil, fmt.Errorf("failed to find cards: %w", err)
	}
	if len(cardIDs) == 0 {
		return nil, nil
	}
	var infos []struct {
		CardID int64 `json:"cardId"`
		Note   int64 `json:"note"`
		Type   int   `json:"type"`  // 0 new, 1 learning, 2 review, 3 relearning
		Queue  int   `json:"queue"` // -1 suspended
	}
	if err := c.call("cardsInfo", map[string]any{"cards": cardIDs}, &infos); err != nil {
		return nil, fmt.Errorf("failed to read cards: %w", err)
	}
	cards := make([]CardInfo, len(infos))
	for i, info := range infos {
		cards[i] = CardInfo{ID: info.CardID, NoteID: info.Note, New: info.Type == 0, Suspended: info.Queue == -1}
	}
	return cards, nil
}

// SetSuspended suspends or unsuspends cards.
func (c *AnkiClient) SetSuspended(cardIDs []int64, suspend bool) error {
	if len(cardIDs) == 0 {
		return nil
	}
	action := "unsuspend"
	if suspend {
		action = "suspend"
	}
	if err := c.call(action, map[string]any{"cards": cardIDs}, nil); err != nil {
		return fmt.Errorf("failed to %s %d cards: %w", action, len(cardIDs), err)
	}
	return nil
}
