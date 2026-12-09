import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { SymbolView } from 'expo-symbols';
import { Image, Pressable, useWindowDimensions, View, StyleSheet } from 'react-native';

import { MaxContentWidth, NarrowWidth as NARROW_WIDTH, Spacing } from '@/constants/theme';

import { ExternalLink } from './external-link';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="home" href="/" asChild>
            <TabButton>HUD</TabButton>
          </TabTrigger>
          <TabTrigger name="missions" href="/missions" asChild>
            <TabButton>Missions</TabButton>
          </TabTrigger>
          <TabTrigger name="map" href="/map" asChild>
            <TabButton>Map</TabButton>
          </TabTrigger>
          <TabTrigger name="log" href="/log" asChild>
            <TabButton>Log</TabButton>
          </TabTrigger>
          <TabTrigger name="account" href="/account" asChild>
            <TabButton>Account</TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({ children, isFocused, ref: _ref, ...props }: TabTriggerSlotProps) {
  return (
    <Pressable {...props} style={({ pressed }) => pressed && styles.pressed}>
      <ThemedView
        type={isFocused ? 'backgroundSelected' : 'backgroundElement'}
        style={styles.tabButtonView}>
        <ThemedText type="small" numberOfLines={1} themeColor={isFocused ? 'text' : 'textSecondary'}>
          {children}
        </ThemedText>
      </ThemedView>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  const { width } = useWindowDimensions();
  const narrow = width < NARROW_WIDTH;

  const logo = (
    <Image
      source={require('@/assets/images/logo-neon.png')}
      accessibilityLabel="GTA IRL"
      style={narrow ? styles.brandLogoNarrow : styles.brandLogo}
      resizeMode="contain"
    />
  );

  if (narrow) {
    // Phones: logo on its own line, tabs spread across the full width below it.
    return (
      <View {...props} style={[styles.tabListContainer, styles.containerNarrow]}>
        <ThemedView type="backgroundElement" style={[styles.innerContainer, styles.innerNarrow]}>
          {logo}
          <View style={styles.tabRowNarrow}>{props.children}</View>
        </ThemedView>
      </View>
    );
  }

  return (
    <View {...props} style={styles.tabListContainer}>
      <ThemedView type="backgroundElement" style={styles.innerContainer}>
        {logo}
        {props.children}
      </ThemedView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    width: '100%',
    padding: Spacing.three,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  innerContainer: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.five,
    borderRadius: Spacing.five,
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    gap: Spacing.two,
    maxWidth: MaxContentWidth,
  },
  containerNarrow: { paddingHorizontal: Spacing.two, paddingTop: Spacing.two },
  innerNarrow: { flexDirection: 'column', alignItems: 'stretch', paddingHorizontal: Spacing.one, paddingVertical: Spacing.one, gap: 0, borderRadius: Spacing.four },
  tabRowNarrow: { flexDirection: 'row', justifyContent: 'space-between' },
  brandLogoNarrow: { alignSelf: 'center', width: 64, height: 36 },
  brandLogo: {
    marginRight: 'auto',
    width: 74,
    height: 48,
  },
  pressed: {
    opacity: 0.7,
  },
  tabButtonView: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
    borderRadius: Spacing.three,
  },
  externalPressable: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.one,
    marginLeft: Spacing.three,
  },
});
