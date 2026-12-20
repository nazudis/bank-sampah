import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

type IconName = keyof typeof Ionicons.glyphMap;

function icon(name: IconName) {
  return function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  };
}

export default function TabsLayout() {
  return (
    <Tabs>
      <Tabs.Screen name="index" options={{ title: 'Beranda', tabBarIcon: icon('home') }} />
      <Tabs.Screen name="nasabah" options={{ title: 'Nasabah', tabBarIcon: icon('people') }} />
      <Tabs.Screen name="transaksi" options={{ title: 'Transaksi', tabBarIcon: icon('receipt') }} />
      <Tabs.Screen name="akun" options={{ title: 'Akun', tabBarIcon: icon('person-circle') }} />
    </Tabs>
  );
}
