import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GameProvider } from '../game/GameProvider';
import { OnlineProvider } from '../game/OnlineProvider';
import { SettingsProvider } from '../game/settings';
import { colors } from '../ui/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <GameProvider>
          <OnlineProvider>
            <StatusBar style="light" />
            <Stack
              screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'fade' }}
            />
          </OnlineProvider>
        </GameProvider>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
