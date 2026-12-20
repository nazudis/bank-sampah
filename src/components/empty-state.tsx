import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

export function EmptyState({ message }: { message: string }) {
  return (
    <ThemedView style={styles.wrap}>
      <ThemedText themeColor="textSecondary" style={styles.text}>{message}</ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: Spacing.five, alignItems: 'center' },
  text: { textAlign: 'center' },
});
