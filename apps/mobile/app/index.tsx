import { formatAmount } from '@mizan/shared';
import { StyleSheet, Text, View } from 'react-native';

export default function Index() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>ميزان</Text>
      <Text style={styles.amount}>{formatAmount(1250, 'LYD', { unit: 'symbol' })}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  title: { fontSize: 36, fontWeight: '700' },
  amount: { fontSize: 20 },
});
