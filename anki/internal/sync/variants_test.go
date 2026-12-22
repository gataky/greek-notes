package sync

import (
	"errors"
	"os"
	"testing"

	"github.com/gataky/sync/internal/logging"
	"github.com/gataky/sync/internal/mapper"
	"github.com/gataky/sync/internal/testutil"
	"github.com/gataky/sync/pkg/models"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

var variantHeaders = map[string]int{
	"anki id":        0,
	"checksum":       1,
	"english":        2,
	"greek":          3,
	"part of speech": 4,
	"main word":      5,
	"variant type":   6,
}

func variantPusher(rows [][]any) (*Pusher, *testutil.MockSheetsClient, *testutil.MockAnkiClient) {
	headers := make(map[string]int, len(variantHeaders))
	for k, v := range variantHeaders {
		headers[k] = v
	}
	sheetsClient := &testutil.MockSheetsClient{Rows: rows, Headers: headers}
	ankiClient := testutil.NewMockAnkiClient()
	config := &models.Config{GoogleSheetID: "test-sheet", SheetName: "words", AnkiDeck: "Greek"}
	logger := logging.NewSyncLogger(logging.Silent, os.Stdout)
	return NewPusher(sheetsClient, ankiClient, config, logger, nil), sheetsClient, ankiClient
}

// checksumOf is the checksum a row of the test sheet would have with no secondary words.
func checksumOf(english, greek, pos string) string {
	return mapper.CalculateChecksum(&models.VocabCard{English: english, Greek: greek, PartOfSpeech: pos})
}

func TestPush_ExistingVariantIsDeletedAndShownOnMainCard(t *testing.T) {
	rows := [][]any{
		{"Anki ID", "Checksum", "English", "Greek", "Part of Speech", "Main Word", "Variant Type"},
		{float64(111), checksumOf("warm, hot", "ζεστός", "adjective"), "warm, hot", "ζεστός", "adjective", "", ""},
		{float64(222), checksumOf("warm, hot", "θερμός", "adjective"), "warm, hot", "θερμός", "adjective", "ζεστός", "formal"},
	}
	pusher, sheetsClient, ankiClient := variantPusher(rows)

	require.NoError(t, pusher.Push(false))

	// The main card is updated and now carries the secondary word
	require.Contains(t, ankiClient.UpdatedNotes, int64(111))
	main := ankiClient.UpdatedNotes[111]
	require.Len(t, main.Variants, 1)
	assert.Equal(t, "θερμός", main.Variants[0].Card.Greek)

	// The secondary word's own note is deleted and never updated or created
	assert.Equal(t, []int64{222}, ankiClient.DeletedNotes)
	assert.NotContains(t, ankiClient.UpdatedNotes, int64(222))
	assert.Empty(t, ankiClient.CreatedNotes)

	// Its row loses the Anki ID and gets a checksum (row 3 is index 2)
	var cleared, checksummed bool
	for _, u := range sheetsClient.BatchUpdates {
		if u.Row == 2 && u.Column == "A" && u.Value == "" {
			cleared = true
		}
		if u.Row == 2 && u.Column == "B" && u.Value != "" {
			checksummed = true
		}
	}
	assert.True(t, cleared, "the secondary word's Anki ID should be cleared")
	assert.True(t, checksummed, "the secondary word's checksum should be written")
}

func TestPush_SecondPushOfVariantChangesNothing(t *testing.T) {
	variant := &models.VocabCard{English: "warm, hot", Greek: "θερμός", PartOfSpeech: "adjective",
		MainWord: "ζεστός", VariantType: "formal"}
	main := &models.VocabCard{English: "warm, hot", Greek: "ζεστός", PartOfSpeech: "adjective",
		Variants: []*models.Variant{{Card: variant}}}
	rows := [][]any{
		{"Anki ID", "Checksum", "English", "Greek", "Part of Speech", "Main Word", "Variant Type"},
		{float64(111), mapper.CalculateChecksum(main), "warm, hot", "ζεστός", "adjective", "", ""},
		{nil, mapper.CalculateChecksum(variant), "warm, hot", "θερμός", "adjective", "ζεστός", "formal"},
	}
	pusher, sheetsClient, ankiClient := variantPusher(rows)

	require.NoError(t, pusher.Push(false))

	assert.Empty(t, ankiClient.UpdatedNotes)
	assert.Empty(t, ankiClient.CreatedNotes)
	assert.Empty(t, ankiClient.DeletedNotes)
	assert.Empty(t, sheetsClient.BatchUpdates)
}

func TestPush_NewVariantUpdatesMainCardOnly(t *testing.T) {
	rows := [][]any{
		{"Anki ID", "Checksum", "English", "Greek", "Part of Speech", "Main Word", "Variant Type"},
		{float64(111), checksumOf("to hold", "κρατάω", "verb"), "to hold", "κρατάω", "verb", "", ""},
		{nil, "", "to hold, carry", "βαστάω", "verb", "κρατάω", "variant"},
	}
	pusher, sheetsClient, ankiClient := variantPusher(rows)

	require.NoError(t, pusher.Push(false))

	assert.Empty(t, ankiClient.CreatedNotes, "a secondary word gets no note of its own")
	assert.Empty(t, ankiClient.DeletedNotes)
	require.Contains(t, ankiClient.UpdatedNotes, int64(111))
	assert.Len(t, ankiClient.UpdatedNotes[111].Variants, 1)

	var checksummed bool
	for _, u := range sheetsClient.BatchUpdates {
		if u.Row == 2 && u.Column == "B" && u.Value != "" {
			checksummed = true
		}
	}
	assert.True(t, checksummed, "the new secondary word's row should get a checksum, marking it pushed")
}

func TestPush_VariantDryRunDeletesNothing(t *testing.T) {
	rows := [][]any{
		{"Anki ID", "Checksum", "English", "Greek", "Part of Speech", "Main Word", "Variant Type"},
		{float64(111), checksumOf("warm, hot", "ζεστός", "adjective"), "warm, hot", "ζεστός", "adjective", "", ""},
		{float64(222), "x", "warm, hot", "θερμός", "adjective", "ζεστός", "formal"},
	}
	pusher, sheetsClient, ankiClient := variantPusher(rows)

	require.NoError(t, pusher.Push(true))

	assert.Empty(t, ankiClient.DeletedNotes)
	assert.Empty(t, ankiClient.UpdatedNotes)
	assert.Empty(t, sheetsClient.BatchUpdates)
}

func TestPush_UnplaceableVariantStopsBeforeWriting(t *testing.T) {
	for name, mainWord := range map[string]string{
		"misspelled":     "ζεστος",
		"duplicate main": "επόμενος",
		"chained":        "θερμός",
	} {
		t.Run(name, func(t *testing.T) {
			rows := [][]any{
				{"Anki ID", "Checksum", "English", "Greek", "Part of Speech", "Main Word", "Variant Type"},
				{float64(111), "x", "warm, hot", "ζεστός", "adjective", "", ""},
				{float64(222), "x", "warm, hot", "θερμός", "adjective", "ζεστός", "formal"},
				{float64(333), "x", "next", "επόμενος", "adjective", "", ""},
				{float64(444), "x", "the next", "επόμενος", "adjective", "", ""},
				{float64(555), "x", "test", "δοκιμή", "noun", mainWord, "variant"},
			}
			pusher, sheetsClient, ankiClient := variantPusher(rows)

			err := pusher.Push(false)
			require.Error(t, err)
			assert.Contains(t, err.Error(), "row 6")
			assert.Empty(t, ankiClient.UpdatedNotes)
			assert.Empty(t, ankiClient.DeletedNotes)
			assert.Empty(t, sheetsClient.BatchUpdates)
		})
	}
}

func TestPush_FailedDeleteKeepsVariantAnkiID(t *testing.T) {
	rows := [][]any{
		{"Anki ID", "Checksum", "English", "Greek", "Part of Speech", "Main Word", "Variant Type"},
		{float64(111), checksumOf("warm, hot", "ζεστός", "adjective"), "warm, hot", "ζεστός", "adjective", "", ""},
		{float64(222), "x", "warm, hot", "θερμός", "adjective", "ζεστός", "formal"},
	}
	pusher, sheetsClient, ankiClient := variantPusher(rows)
	ankiClient.DeleteErr = errors.New("AnkiConnect is down")

	require.Error(t, pusher.Push(false))

	// The main card's update is still written; the secondary row keeps its ID, so the next push retries
	for _, u := range sheetsClient.BatchUpdates {
		assert.NotEqual(t, 2, u.Row, "row 3 should be left alone when its note couldn't be deleted")
	}
	assert.Contains(t, ankiClient.UpdatedNotes, int64(111))
}

func TestCalculateChecksum_UnchangedWithoutVariants(t *testing.T) {
	// Rows that don't use the new columns keep their old checksums, so nothing is pushed again
	card := &models.VocabCard{English: "hello", Greek: "γεια", PartOfSpeech: "interjection"}
	before := mapper.CalculateChecksum(card)
	card.Variants = nil
	card.MainWord, card.VariantType = "", ""
	assert.Equal(t, before, mapper.CalculateChecksum(card))

	card.Variants = []*models.Variant{{Card: &models.VocabCard{Greek: "χαίρετε", VariantType: "formal"}}}
	withVariant := mapper.CalculateChecksum(card)
	assert.NotEqual(t, before, withVariant)

	// Editing the secondary word's example changes the main card, which shows it
	card.Variants[0].Card.Examples = "Χαίρετε, κύριε! — Hello, sir!"
	assert.NotEqual(t, withVariant, mapper.CalculateChecksum(card))
}
