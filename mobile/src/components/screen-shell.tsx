import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { steadTheme } from '../theme';

export const ScreenShell = ({
  title,
  children,
  scroll = true,
  canvas = 'default',
  hideTitle = false,
}: {
  title: string;
  children: React.ReactNode;
  /** When false, the shell does not wrap children in a ScrollView (e.g. screens with their own RefreshControl). */
  scroll?: boolean;
  canvas?: 'default' | 'paper';
  hideTitle?: boolean;
}) => {
  const paper = canvas === 'paper';
  return (
    <SafeAreaView style={[styles.safe, paper && styles.paper]}>
      {scroll ? (
        <ScrollView
          testID="screen-shell-scroll"
          contentContainerStyle={styles.scrollContent}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
        >
          {hideTitle ? null : (
            <Text
              style={[styles.title, paper && styles.paperTitle]}
              accessibilityRole="header"
            >
              {title}
            </Text>
          )}
          <View style={styles.body}>{children}</View>
        </ScrollView>
      ) : (
        <View testID="screen-shell-static" style={styles.staticWrap}>
          {hideTitle ? null : (
            <Text
              style={[styles.title, paper && styles.paperTitle]}
              accessibilityRole="header"
            >
              {title}
            </Text>
          )}
          <View style={[styles.body, styles.bodyFlex]}>{children}</View>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: steadTheme.paper },
  paper: { backgroundColor: steadTheme.paper },
  // Do not put flex:1 on ScrollView content — that prevents scrolling past the viewport.
  scrollContent: { padding: 18, gap: 16, paddingBottom: 112 },
  staticWrap: { flex: 1, padding: 18, gap: 16 },
  title: { fontSize: 28, fontWeight: '800', color: '#0f1c2f' },
  paperTitle: {
    fontSize: 30,
    letterSpacing: -0.4,
    color: steadTheme.navyDeep,
  },
  body: { gap: 12 },
  bodyFlex: { flex: 1 },
});
