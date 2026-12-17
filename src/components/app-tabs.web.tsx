import { Tabs, TabList, TabTrigger, TabSlot } from 'expo-router/ui';

/**
 * Web navigator. The tab list only declares the routes and stays hidden;
 * the visible menu is <TopNav />, rendered inside each screen so it scrolls
 * with the page.
 */
export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList style={{ display: 'none' }}>
        <TabTrigger name="home" href="/" />
        <TabTrigger name="missions" href="/missions" />
        <TabTrigger name="goals" href="/goals" />
        <TabTrigger name="map" href="/map" />
        <TabTrigger name="account" href="/account" />
      </TabList>
    </Tabs>
  );
}
