import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { Cap, Card, GoButton, Input, Sheet, Text } from '../components';
import { cuesFor } from './cues';
import { ExercisePhoto } from './parts';

// How to (wireframe 10d, render cues.html): tap a lift's name in the workout list. Start and
// end photos when we have them, 3 cues, the common mistake and your own note for the lift,
// which is saved with Got it (or on closing) and shows every time you open it.
export function CuesSheet({ coach, name, note, onNote, onClose }) {
  const t = useTheme();
  const c = t.colors;
  const [text, setText] = useState(note);
  useEffect(() => {
    setText(note);
  }, [name]); // a new lift, not every save
  if (!name) return null;
  const q = cuesFor(name);
  const close = () => {
    if (text.trim() !== note) onNote(text.trim());
    onClose();
  };
  return (
    <Sheet visible onClose={close} title={name} testID="cues-sheet" footer={<GoButton label="Got it" icon={null} size="lg" onPress={close} testID="cues-done" />}>
      {coach.PHOTOS[name] ? (
        <View style={{ alignItems: 'center' }}>
          <ExercisePhoto coach={coach} name={name} size={160} animate />
        </View>
      ) : null}
      {q ? (
        <>
          <Card style={{ backgroundColor: c.surfaceAlt }}>
            <Cap>Cues</Cap>
            {q.cues.map((x, i) => (
              <View key={x} style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
                <Text variant="bodyStrong" tone="muted" style={{ width: 16 }}>{i + 1}</Text>
                <Text variant="body" style={{ flex: 1 }} testID={`cue-${i}`}>{x}</Text>
              </View>
            ))}
          </Card>
          <Card style={{ backgroundColor: c.surfaceAlt }}>
            <Cap tone={c.drop}>Common mistake</Cap>
            <Text variant="body" style={{ marginTop: 8 }} testID="cue-mistake">{q.mistake}</Text>
          </Card>
        </>
      ) : (
        <Text variant="body" tone="muted" testID="cues-none">No cues for this lift yet. Add your own below.</Text>
      )}
      <Input label="Your note" value={text} onChangeText={setText} maxLength={200} multiline placeholder="What to remember on this lift" testID="cues-note" />
    </Sheet>
  );
}
