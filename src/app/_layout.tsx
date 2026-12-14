import { Anton_400Regular, useFonts } from '@expo-google-fonts/anton';
import { DarkTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { GameProvider } from '@/data/store';
import { CelebrationProvider } from '@/hud/celebrate';
import { HUD } from '@/hud/palette';

SplashScreen.preventAutoHideAsync();

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: HUD.bg, card: HUD.panel, text: HUD.text, border: HUD.panelEdge } };

export default function RootLayout() {
  // Keep the splash screen up until the header font is ready (or failed, then fall back to the system font).
  const [fontsLoaded, fontError] = useFonts({ Anton_400Regular });
  if (!fontsLoaded && !fontError) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={theme}>
        <GameProvider>
          <StatusBar style="light" />
          <CelebrationProvider>
            <AnimatedSplashOverlay />
            <AppTabs />
          </CelebrationProvider>
        </GameProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
