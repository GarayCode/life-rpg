import { Link, usePathname } from 'expo-router';
import { Image, Pressable, StyleSheet, useWindowDimensions } from 'react-native';

import { MaxContentWidth, Spacing } from '@/constants/theme';

import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

const ITEMS = [
  { href: '/', label: 'HUD' },
  { href: '/missions', label: 'Missions' },
  { href: '/map', label: 'Map' },
  { href: '/account', label: 'Account' },
] as const;

/**
 * Web top menu. Rendered at the top of each screen's scroll content, so it
 * scrolls away with the page instead of staying pinned.
 */
export function TopNav() {
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const narrow = width < 560;

  return (
    <ThemedView type="backgroundElement" style={[styles.inner, narrow && styles.innerNarrow]}>
      <Image
        source={require('@/assets/images/logo-neon.png')}
        accessibilityLabel="GTA IRL"
        style={[styles.brandLogo, narrow && { display: 'none' }]}
        resizeMode="contain"
      />
      {ITEMS.map(({ href, label }) => {
        const focused = href === '/' ? pathname === '/' : pathname.startsWith(href);
        return (
          <Link key={href} href={href} asChild>
            <Pressable style={({ pressed }) => pressed && styles.pressed}>
              <ThemedView
                type={focused ? 'backgroundSelected' : 'backgroundElement'}
                style={styles.button}>
                <ThemedText type="small" themeColor={focused ? 'text' : 'textSecondary'}>
                  {label}
                </ThemedText>
              </ThemedView>
            </Pressable>
          </Link>
        );
      })}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  inner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.five,
    borderRadius: Spacing.five,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  innerNarrow: { paddingHorizontal: Spacing.two, gap: 0, justifyContent: 'space-between' },
  brandLogo: { marginRight: 'auto', width: 74, height: 48 },
  pressed: { opacity: 0.7 },
  button: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.three,
  },
});
