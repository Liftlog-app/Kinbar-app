import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, useColorScheme } from 'react-native';

// S0 placeholder. Theme and components arrive in S1, tabs in S2.
const COLORS = {
  dark: { bg: '#0B0C0E', fg: '#FFFFFF', sub: '#7C838D' },
  light: { bg: '#FFFFFF', fg: '#0B0C0E', sub: '#2B2F36' },
};

export default function App() {
  const scheme = useColorScheme() === 'light' ? 'light' : 'dark';
  const c = COLORS[scheme];
  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: c.fg }]}>
        Kinbar
      </Text>
      <Text style={[styles.sub, { color: c.sub }]}>Dev build: setup works.</Text>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  title: { fontSize: 40, fontWeight: '800', letterSpacing: 1 },
  sub: { fontSize: 16, marginTop: 8 },
});
