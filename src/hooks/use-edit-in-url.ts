'use client';

import { usePathname, useSearchParams } from 'next/navigation';

const EDIT_PARAM = 'edit';

/** Pages whose edit step was opened from the page itself, so the page is the entry right behind it. */
const openedFromPage = new Set<string>();

/** The same address with the edit step switched on or off; everything else in it stays. */
export function hrefWithEdit(pathname: string, search: string, isEditing: boolean): string {
  const params = new URLSearchParams(search);
  if (isEditing) params.set(EDIT_PARAM, '1');
  else params.delete(EDIT_PARAM);
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/**
 * An edit form that takes over its page keeps its state in the address (?edit=1), as a step of its own. The
 * browser's Back then leaves the form first, and the page after that, instead of skipping the page.
 */
export function useEditInUrl() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const openEdit = () => {
    openedFromPage.add(pathname);
    window.history.pushState(null, '', hrefWithEdit(pathname, searchParams.toString(), true));
  };

  /** Cancel or Save: the same step back the browser's button takes, so no second copy of the page is left behind. */
  const closeEdit = () => {
    if (openedFromPage.delete(pathname)) window.history.back();
    else window.history.replaceState(null, '', hrefWithEdit(pathname, searchParams.toString(), false));
  };

  return { isEditing: searchParams.get(EDIT_PARAM) === '1', openEdit, closeEdit };
}
