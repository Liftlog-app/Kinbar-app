import React from 'react';
import { Image, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Card, Text } from '../components';
import { useTabSpace } from '../navigation/GlassTabBar';

const MARK = {
  dark: require('../../assets/splash-icon.png'),
  light: require('../../assets/splash-icon-light.png'),
};

// Empty tab until its rebuild step lands. children go below the "coming" card.
export function PlaceholderScreen({ tab, children }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  return (
    <ScrollView
      testID={`screen-${tab.name}`}
      style={{ flex: 1, backgroundColor: t.colors.bg }}
      contentContainerStyle={{
        padding: t.space.lg,
        paddingTop: insets.top + t.space.lg,
        paddingBottom: t.space.xxl + tabSpace,
        gap: t.space.lg,
      }}
    >
      <Text variant="title">{tab.title}</Text>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md }}>
          <Image
            source={MARK[t.mode]}
            style={{ width: 56, height: 56 }}
            accessibilityIgnoresInvertColors
            accessible={false}
          />
          <View style={{ flex: 1, gap: t.space.xs }}>
            <Text variant="label" tone="muted">Coming in step {tab.step}</Text>
            <Text>{tab.blurb}</Text>
          </View>
        </View>
      </Card>
      {children}
    </ScrollView>
  );
}
