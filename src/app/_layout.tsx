import { DarkTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { GameProvider } from '@/data/store';
import { HUD } from '@/hud/palette';

SplashScreen.preventAutoHideAsync();

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: HUD.bg, card: HUD.panel, text: HUD.text, border: HUD.panelEdge } };

export default function RootLayout() {
  return (
    <ThemeProvider value={theme}>
      <GameProvider>
        <StatusBar style="light" />
        <AnimatedSplashOverlay />
        <AppTabs />
      </GameProvider>
    </ThemeProvider>
  );
}
