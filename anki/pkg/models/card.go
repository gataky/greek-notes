package models

import "time"

// VocabCard represents a vocabulary card with all its fields.
// This is the core domain model that bridges Google Sheets and Anki.
type VocabCard struct {
	// RowNumber is the row number in the Google Sheet (1-indexed, excluding header)
	RowNumber int

	// AnkiID is the 13-digit Anki note ID (0 if not yet created)
	AnkiID int64

	// StoredChecksum is the SHA256 checksum from the Sheet column (for comparison)
	StoredChecksum string

	// English is the primary English word(s) - Required field
	English string

	// Greek is the primary Greek word(s) - Required field
	Greek string

	// PartOfSpeech is the grammatical category (Noun, Verb, Adjective, etc.) - Required field
	PartOfSpeech string

	// Attributes contains gender for nouns (Masculine/Feminine/Neuter) or class for verbs - Optional
	Attributes string

	// Examples contains usage examples (raw text, will be converted to HTML) - Optional
	// Each line is one example, written as "Greek sentence — English translation"
	Examples string

	// Notes contains usage notes shown below the examples - Optional
	Notes string

	// Tag is the top-level category - Optional
	Tag string

	// SubTag1 is the second-level category - Optional
	SubTag1 string

	// SubTag2 is the third-level category - Optional
	SubTag2 string

	// Voice is the verb voice (active, passive, deponent) - Optional
	Voice string

	// ActiveForm is the active form of a passive verb, if one exists - Optional
	ActiveForm string

	// FutureSimple is the perfective future stem of a verb, without θα (e.g. γράψω) - Optional
	FutureSimple string

	// Aorist is the simple past of a verb (e.g. έγραψα) - Optional
	Aorist string

	// MainWord is set on a secondary word: the Greek of the main word whose card shows it - Optional.
	// A secondary word has no card of its own.
	MainWord string

	// VariantType says how a secondary word relates to its main word: formal or variant - Optional
	VariantType string

	// Variants are the secondary words shown on this card, filled in by the pusher (not a sheet column)
	Variants []*Variant

	// RegenTTS indicates whether to force audio regeneration
	// Any non-empty value triggers regeneration, automatically cleared after success
	RegenTTS string

	// ModifiedAt is the last modification timestamp
	ModifiedAt time.Time
}

// Variant types accepted in the sheet's "variant type" column.
const (
	VariantFormal = "formal"
	VariantOther  = "variant"
)

// Variant is a secondary word shown on its main word's card.
type Variant struct {
	// Card is the secondary word's own sheet row
	Card *VocabCard

	// Audio is the filename of the secondary word's audio, if any
	Audio string
}

// IsVariant reports whether the card is a secondary word, shown on another card instead of its own.
func (c *VocabCard) IsVariant() bool {
	return c.MainWord != ""
}
