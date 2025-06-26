# Voice Samples

This folder contains WAV audio files for the voice demo step in the onboarding flow.

## File Structure

Place your voice sample WAV files here with descriptive names:

```
voice-samples/
├── professional-female.wav
├── professional-male.wav
├── friendly-female.wav
├── friendly-male.wav
├── energetic-female.wav
├── energetic-male.wav
└── ...
```

## Naming Convention

Use descriptive names that match the voice characteristics:
- `{personality}-{gender}.wav`
- Examples: `professional-female.wav`, `casual-male.wav`, `enthusiastic-female.wav`

## Technical Requirements

- **Format**: WAV files
- **Sample Rate**: 44.1 kHz recommended
- **Duration**: 10-30 seconds per sample
- **Content**: Professional greeting or sample conversation

## Usage

These files are referenced in `VoiceDemoStep.tsx` and served directly from the public folder at `/audio/voice-samples/{filename}.wav` 