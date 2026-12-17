import { Link, usePathname } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions } from 'react-native';

import { MaxContentWidth, NarrowWidth, Spacing } from '@/constants/theme';

import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

const ITEMS = [
  { href: '/', label: 'HUD' },
  { href: '/missions', label: 'Missions' },
  { href: '/goals', label: 'Goals' },
  { href: '/map', label: 'Map' },
  { href: '/account', label: 'Profile' },
] as const;

/**
 * Web top menu. Rendered at the top of each screen's scroll content, so it
 * scrolls away with the page instead of staying pinned.
 */
export function TopNav() {
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const narrow = width < NarrowWidth;

  return (
    <ThemedView type="backgroundElement" style={[styles.inner, narrow && styles.innerNarrow]}>
      {ITEMS.map(({ href, label }) => {
        const focused = href === '/' ? pathname === '/' : pathname.startsWith(href);
        return (
          <Link key={href} href={href} asChild>
            <Pressable style={({ pressed }) => pressed && styles.pressed}>
              <ThemedView
                type={focused ? 'backgroundSelected' : 'backgroundElement'}
                style={styles.button}>
                <ThemedText type="small" numberOfLines={1} themeColor={focused ? 'text' : 'textSecondary'}>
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
    justifyContent: 'center',
    gap: Spacing.two,
  },
  // Logo left out of the menu for now; the asset stays at assets/images/logo-neon.png.
  innerNarrow: { paddingHorizontal: Spacing.one, gap: 0, justifyContent: 'space-between' },
  pressed: { opacity: 0.7 },
  button: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
    borderRadius: Spacing.three,
  },
});
