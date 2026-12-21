/**
 * How much of a menu link's page is fetched before it is clicked. The schedule is the page dispatch keeps
 * coming back to, so it is fetched in full and opens at once; the others bring only their loading screen.
 * On the schedule itself there is nothing to get ready.
 */
export function navPrefetch(href: string, pathname: string): true | null {
  return href === '/schedule' && pathname !== '/schedule' ? true : null;
}
