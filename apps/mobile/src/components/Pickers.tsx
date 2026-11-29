import { StyleSheet, View } from 'react-native';
import { Chip } from './Controls';
import type { Account, Category } from '../data/types';
import { spacing } from '../theme/tokens';

export function CategoryChips({
  categories,
  selectedId,
  onSelect,
}: {
  categories: Category[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <View style={styles.wrap}>
      {categories.map((category) => (
        <Chip
          key={category.id}
          label={category.name}
          leading={category.icon}
          accent={category.color}
          selected={category.id === selectedId}
          onPress={() => onSelect(category.id)}
        />
      ))}
    </View>
  );
}

export function AccountChips({
  accounts,
  selectedId,
  onSelect,
  excludeId,
}: {
  accounts: Account[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  excludeId?: string | null;
}) {
  return (
    <View style={styles.wrap}>
      {accounts
        .filter((account) => account.id !== excludeId)
        .map((account) => (
          <Chip
            key={account.id}
            label={account.name}
            selected={account.id === selectedId}
            onPress={() => onSelect(account.id)}
          />
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
